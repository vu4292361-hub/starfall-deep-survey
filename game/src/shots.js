// STARFALL — Deep Survey: staged screenshots and the autopilot bot.
//
// A "shot" is a named game state used both by the dossier screenshots and by
// the headless self-test. `createShotStates(world, seed)` returns the four
// states the bounty wants to see:
//   start — title screen, ship docked at the home station
//   play  — mid-flight between planets, HUD live, nav line drawn
//   surface — rover on a planet among glowing resource nodes
//   end   — mission complete (or game over) with the final score
//
// The same scenes are reachable from the URL (?shot=start|play|surface|end)
// so a browser (or Playwright) can capture them as real screenshots.
// Nothing here touches the DOM: the autopilot is also used by the Node
// self-test to prove a full survey run is completable.

import { WORLD, PLANET, SHIP, STATION, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld, surveyedCount, EVENT_SURVEYED, EVENT_PROBE } from './world.js';

export const SHOT_NAMES = ['start', 'play', 'surface', 'end'];

/** Drive a fresh world to a staged scene. `steps` = fixed steps of autopilot. */
function drive(world, steps, attract = false) {
  const pilot = createAutopilot(world);
  for (let i = 0; i < steps; i++) {
    const input = pilot(world.state, world);
    stepWorld(world, STEP.dt, input, attract);
    if (world.state.status !== 'playing') break;
  }
  return world.state;
}

/**
 * Build the four staged states for a seed. Pure and repeatable: same seed,
 * same four scenes. Used by main.js (?shot=...) and by main.ts --self-test.
 */
export function createShotStates(seed = 1) {
  const random = createRandom(seed);
  const world = createWorld(random, seed);
  const states = {};

  // start: title screen, ship docked, a few seconds of idle drift.
  drive(world, 240, true);
  states.start = snapshot(world.state);

  // play: fly until the ship is well out in space, mid-leg to a planet.
  const worldPlay = createWorld(createRandom(seed), seed);
  const pilotPlay = createAutopilot(worldPlay);
  for (let i = 0; i < 3600; i++) {
    const input = pilotPlay(worldPlay.state, worldPlay);
    stepWorld(worldPlay, STEP.dt, input);
    const s = worldPlay.state;
    if (s.mode === 'space' && s.time > 14 &&
        Math.hypot(s.ship.x - STATION.x, s.ship.y - STATION.y) > 500 &&
        Math.hypot(s.ship.vx, s.ship.vy) > 80) break;
    if (s.status !== 'playing') break;
  }
  states.play = snapshot(worldPlay.state);

  // surface: land on the nearest planet, drive to a node, pause mid-tour.
  const worldSurf = createWorld(createRandom(seed), seed);
  driveToSurface(worldSurf, 5200);
  states.surface = snapshot(worldSurf.state);

  // end: full autopilot survey to the win (or the loss, if it cannot win).
  const worldEnd = createWorld(createRandom(seed), seed);
  drive(worldEnd, 36000);
  states.end = snapshot(worldEnd.state);
  return states;
}

/** Cheap deep copy of the parts the renderer/HUD read. */
function snapshot(state) {
  return JSON.parse(JSON.stringify(state));
}

/**
 * Autopilot: a simple deterministic pilot that plays the whole game.
 * Space: steer toward the nearest unsurveyed planet (or the station when
 * fuel is low), thrust in bursts, brake near the target, land when slow and
 * close. Surface: drive to the nearest untaken node, take off when done.
 * Returns the input object the world expects each step.
 */
export function createAutopilot(world) {
  let phase = 'toPlanet';
  let targetId = null;
  let lastMode = 'space';
  let stuckTimer = 0;
  let lastX = 0, lastY = 0;

  function nearestUnsurveyed(s) {
    let best = null;
    for (const p of s.planets) {
      if (p.surveyed) continue;
      const d = Math.hypot(s.ship.x - p.x, s.ship.y - p.y);
      if (!best || d < best.d) best = { p, d };
    }
    return best;
  }

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function pilot(s) {
    if (s.status !== 'playing') return { turn: 0, thrust: false, brake: false, land: false, takeoff: false };

    // Mode change resets the phase machine.
    if (s.mode !== lastMode) {
      lastMode = s.mode;
      phase = s.mode === 'space' ? 'toPlanet' : 'collect';
      stuckTimer = 0;
    }

    if (s.mode === 'surface') {
      const surf = s.surface;
      const planet = s.planets.find((p) => p.id === surf.planetId);
      const rover = surf.rover;
      const remaining = planet.nodes.filter((n) => !n.taken);
      if (remaining.length === 0) return { turn: 0, thrust: false, brake: false, land: false, takeoff: true };
      // Nearest node, steering around spires: prefer the node on the side
      // with no spire between rover and node.
      let target = remaining[0];
      let bestScore = Infinity;
      for (const n of remaining) {
        const d = Math.abs(n.x - rover.x);
        let blocked = 0;
        for (const sp of planet.spires) {
          if ((sp.x - rover.x) * (n.x - rover.x) > 0 && Math.abs(sp.x - rover.x) < d) blocked += 1;
        }
        const score = d + blocked * 400;
        if (score < bestScore) { bestScore = score; target = n; }
      }
      const dx = target.x - rover.x;
      const dir = dx > 24 ? 1 : dx < -24 ? -1 : 0;
      const slow = Math.abs(dx) < 120 && Math.abs(rover.vx) > 60;
      const turn = slow ? -Math.sign(rover.vx) : dir;
      return { turn, thrust: false, brake: false, land: false, takeoff: false };
    }

    // --- Space mode ---
    const ship = s.ship;
    const speed = Math.hypot(ship.vx, ship.vy);

    // Refuel at the station when fuel is low and we are not already docked.
    const needFuel = ship.fuel < 42 && !s.docked;
    const station = { x: STATION.x, y: STATION.y };
    let goal = null;
    if (phase === 'toPlanet') {
      const best = nearestUnsurveyed(s);
      if (!best) return { turn: 0, thrust: false, brake: false, land: false, takeoff: false };
      targetId = best.p.id;
      goal = { x: best.p.x, y: best.p.y, r: best.p.r, planet: best.p };
      if (needFuel) { phase = 'toStation'; goal = { x: station.x, y: station.y, r: 0, planet: null }; }
    } else if (phase === 'toStation') {
      goal = { x: station.x, y: station.y, r: 0, planet: null };
      if (s.docked) phase = 'toPlanet';
    }

    // Stuck detection: if we barely moved for a while, re-aim.
    stuckTimer += STEP.dt;
    if (stuckTimer > 1) {
      const moved = Math.hypot(ship.x - lastX, ship.y - lastY);
      if (moved < 12 && speed < 30) phase = phase === 'toPlanet' ? 'toStation' : 'toPlanet';
      lastX = ship.x; lastY = ship.y;
      stuckTimer = 0;
    }

    const dx = goal.x - ship.x, dy = goal.y - ship.y;
    const d = Math.hypot(dx, dy);
    const desired = Math.atan2(dy, dx);
    const diff = angleDiff(ship.angle, desired);
    const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;

    // Approach: thrust only while roughly facing the goal; brake when the
    // stopping distance exceeds the remaining distance.
    const stopDist = (speed * speed) / (2 * 300);
    const arriveR = goal.planet ? goal.r + PLANET.landRadius * 0.5 : STATION.dockRadius;
    let thrust = false, brake = false;
    if (Math.abs(diff) < 0.5 && d > arriveR + 20) thrust = true;
    if (d < stopDist + arriveR + 30 && speed > 60) { thrust = false; brake = true; }
    if (goal.planet && d < goal.r + PLANET.landRadius && speed < PLANET.landMaxSpeed - 10) {
      return { turn: 0, thrust: false, brake: false, land: true, takeoff: false };
    }
    return { turn, thrust, brake, land: false, takeoff: false };
  }

  return pilot;
}

/**
 * Drive a world until it is on a surface with at least one node collected,
 * for the `surface` screenshot. Returns the world (state may still be
 * mid-surface or back in space if the rover was wrecked — the caller checks).
 */
export function driveToSurface(world, maxSteps) {
  const pilot = createAutopilot(world);
  for (let i = 0; i < maxSteps; i++) {
    const input = pilot(world.state, world);
    const events = stepWorld(world, STEP.dt, input);
    const s = world.state;
    if (s.mode === 'surface' && s.surface && s.planets.find((p) => p.id === s.surface.planetId).nodes.some((n) => n.taken)) {
      // Drive a little longer so the rover is visibly among the nodes
      // (short window: a full planet takes far longer than 1.5 s to clear).
      for (let j = 0; j < 90; j++) {
        const inp = pilot(world.state, world);
        stepWorld(world, STEP.dt, inp);
        if (world.state.mode !== 'surface') break;
      }
      return world;
    }
    if (s.status !== 'playing') return world;
    if (events & EVENT_SURVEYED) return world;
  }
  return world;
}

export { surveyedCount, EVENT_SURVEYED, EVENT_PROBE };
