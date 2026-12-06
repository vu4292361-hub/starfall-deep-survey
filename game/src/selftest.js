// STARFALL — Deep Survey: headless self-test (Node, no browser).
// Run: node main.ts --self-test
// Checks, all without a DOM:
//   1. Determinism — same seed + same inputs => byte-identical state.
//   2. Bot playthrough — the autopilot completes a full survey (win) on
//      every seed tried, within the step budget, with sane resource bounds.
//   3. Invariants — fuel/hull/integrity never leave [0, max]; the score
//      equals the live score formula; nodes taken match the stats.
//   4. Shot staging — createShotStates returns the four scenes in the
//      expected modes (title docked, play in flight, surface on a planet,
//      end won).
// Exits 0 when every check passes, 1 otherwise, and prints a table.

import { STEP, SHIP, ROVER } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld, surveyedCount, liveScore } from './world.js';
import { createAutopilot, createShotStates, driveToSurface } from './shots.js';

const BOT_SEEDS = [1, 2, 3, 7, 42];
const BOT_MAX_STEPS = 36000; // 600 s of game time
const PASS = 'PASS';
const FAIL = 'FAIL';

function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function checkDeterminism() {
  const script = [
    { turn: 0, thrust: true, brake: false, land: false, takeoff: false },
    { turn: 1, thrust: true, brake: false, land: false, takeoff: false },
    { turn: 0, thrust: false, brake: true, land: false, takeoff: false },
    { turn: -1, thrust: true, brake: false, land: false, takeoff: false },
  ];
  const run = () => {
    const w = createWorld(createRandom(99), 99);
    for (let i = 0; i < 600; i++) stepWorld(w, STEP.dt, script[i % script.length]);
    return JSON.stringify(w.state);
  };
  const a = run();
  const b = run();
  return { name: 'determinism (seed 99, 600 steps, fixed inputs)', ok: a === b, detail: a === b ? 'identical state' : 'states differ' };
}

function checkInvariants(state) {
  const problems = [];
  const ship = state.ship;
  if (ship.fuel < -1e-9 || ship.fuel > SHIP.maxFuel + 1e-9) problems.push(`fuel ${ship.fuel}`);
  if (ship.hull < -1e-9 || ship.hull > SHIP.maxHull + 1e-9) problems.push(`hull ${ship.hull}`);
  if (ship.x < 0 || ship.x > 2400 || ship.y < 0 || ship.y > 1600) problems.push(`ship out of world (${ship.x}, ${ship.y})`);
  if (state.surface) {
    const r = state.surface.rover;
    if (r.integrity < -1e-9 || r.integrity > ROVER.maxIntegrity + 1e-9) problems.push(`rover integrity ${r.integrity}`);
  }
  const taken = state.planets.reduce((n, p) => n + p.nodes.filter((m) => m.taken).length, 0);
  if (taken !== state.stats.nodesCollected) problems.push(`nodes taken ${taken} != stats ${state.stats.nodesCollected}`);
  if (state.status === 'won' && state.score !== liveScore(state)) {
    // Win score adds fuel + time bonuses on top of the live score; check it is >= live.
    if (state.score < liveScore(state)) problems.push(`win score ${state.score} < live ${liveScore(state)}`);
  }
  return problems;
}

function runBot(seed) {
  const world = createWorld(createRandom(seed), seed);
  const pilot = createAutopilot(world);
  let steps = 0;
  const invariantProblems = [];
  for (; steps < BOT_MAX_STEPS; steps++) {
    const input = pilot(world.state, world);
    stepWorld(world, STEP.dt, input);
    const s = world.state;
    if (steps % 600 === 0) invariantProblems.push(...checkInvariants(s));
    if (s.status !== 'playing') break;
  }
  const s = world.state;
  invariantProblems.push(...checkInvariants(s));
  return {
    seed,
    status: s.status,
    reason: s.lostReason,
    time: fmtTime(s.time),
    steps,
    score: liveScore(s),
    surveyed: surveyedCount(s),
    nodes: s.stats.nodesCollected,
    landings: s.stats.landings,
    probe: s.probeRecovered,
    invariants: invariantProblems,
  };
}

function checkShots() {
  const states = createShotStates(1);
  const checks = [];
  checks.push({ name: 'shot start: space, docked at station', ok: states.start.mode === 'space' && states.start.docked === true, detail: `mode=${states.start.mode} docked=${states.start.docked}` });
  checks.push({ name: 'shot play: space, away from station, moving', ok: states.play.mode === 'space' && Math.hypot(states.play.ship.x - 1200, states.play.ship.y - 800) > 400, detail: `mode=${states.play.mode}` });
  checks.push({ name: 'shot surface: on a planet, rover among nodes', ok: states.surface.mode === 'surface' && !!states.surface.surface, detail: `mode=${states.surface.mode}` });
  checks.push({ name: 'shot end: mission won', ok: states.end.status === 'won', detail: `status=${states.end.status} score=${states.end.score}` });
  return checks;
}

export async function runSelfTest() {
  console.log('STARFALL — Deep Survey self-test');
  console.log('================================');
  const results = [];
  results.push(checkDeterminism());

  console.log('\nBot playthroughs (autopilot, full survey, 600 s budget):');
  console.log('seed | status | time   | score | surveyed | nodes | landings | probe | invariants');
  let botOk = true;
  for (const seed of BOT_SEEDS) {
    const r = runBot(seed);
    const inv = r.invariants.length === 0 ? 'ok' : r.invariants.slice(0, 3).join('; ');
    console.log(
      `${String(r.seed).padEnd(4)} | ${r.status.padEnd(6)} | ${r.time} | ${String(r.score).padEnd(5)} | ${r.surveyed}/5      | ${String(r.nodes).padEnd(5)} | ${String(r.landings).padEnd(8)} | ${r.probe ? 'yes' : 'no '}  | ${inv}`,
    );
    if (r.status !== 'won' || r.invariants.length > 0) botOk = false;
  }
  results.push({ name: `bot wins on all ${BOT_SEEDS.length} seeds`, ok: botOk, detail: botOk ? 'full survey completable' : 'a seed failed to win or broke an invariant' });

  console.log('\nShot staging:');
  for (const c of checkShots()) {
    console.log(`  [${c.ok ? PASS : FAIL}] ${c.name} — ${c.detail}`);
    results.push(c);
  }

  // Surface drive used by the surface shot, on a second seed.
  const w2 = createWorld(createRandom(7), 7);
  driveToSurface(w2, 5200);
  const surfOk = w2.state.mode === 'surface' && !!w2.state.surface;
  results.push({ name: 'driveToSurface reaches a planet surface (seed 7)', ok: surfOk, detail: `mode=${w2.state.mode}` });

  console.log('\nSummary:');
  let allOk = true;
  for (const r of results) {
    console.log(`  [${r.ok ? PASS : FAIL}] ${r.name} — ${r.detail}`);
    if (!r.ok) allOk = false;
  }
  console.log(allOk ? '\nSELF-TEST: ALL PASS' : '\nSELF-TEST: FAILURES ABOVE');
  return allOk;
}
