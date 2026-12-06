// STARFALL — Deep Survey: game loop, screens, HUD, and ?shot= staging.
// Runs the fixed-step simulation, routes input, plays sounds, and keeps the
// DOM HUD in sync with the world. Also serves the four staged screenshot
// scenes (?shot=start|play|surface|end&seed=N) the bounty requires.

import { WORLD, SHIP, STATION, PLANET, STEP, SHOT_SEED } from './src/config.js';
import { createRandom } from './src/random.js';
import {
  createWorld, stepWorld, surveyedCount, liveScore,
  EVENT_PICKUP, EVENT_HIT, EVENT_LAND, EVENT_TAKEOFF, EVENT_SURVEYED,
  EVENT_PROBE, EVENT_DOCKED, EVENT_ROVER_LOST, EVENT_WON, EVENT_LOST, EVENT_LOWFUEL,
} from './src/world.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_COMPLETE } from './src/render.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE, ACTION_RESTART, ACTION_LOG } from './src/input.js';
import { createAudio } from './src/audio.js';
import { createShotStates } from './src/shots.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || String(SHOT_SEED), 10) || SHOT_SEED;
const shotName = params.get('shot');

const renderer = createRenderer(canvas, seed);
const input = createInput(canvas);
const audio = createAudio();

let world = createWorld(createRandom(seed), seed);
let screen = SCREEN_TITLE;
let lastLogCount = 0;
let muted = false;
let best = 0;
try { best = parseInt(localStorage.getItem('starfall-best') || '0', 10) || 0; } catch { best = 0; }

// --- HUD helpers -----------------------------------------------------------

function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function setBar(el, fillEl, value, max, lowAt) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  fillEl.style.width = `${pct}%`;
  el.classList.toggle('low', value <= lowAt);
}

function updateHud() {
  const s = world.state;
  const ship = s.ship;
  setBar($('fuel-bar'), $('fuel-fill'), ship.fuel, SHIP.maxFuel, 20);
  $('fuel-text').textContent = `${Math.ceil(ship.fuel)} / ${SHIP.maxFuel}`;
  setBar($('hull-bar'), $('hull-fill'), ship.hull, SHIP.maxHull, 30);
  $('hull-text').textContent = `${Math.ceil(ship.hull)} / ${SHIP.maxHull}`;
  $('res-ferrite').textContent = s.resources.ferrite;
  $('res-xeno').textContent = s.resources.xeno;
  $('res-data').textContent = s.resources.data;
  $('score').textContent = s.status === 'won' ? s.score : liveScore(s);
  $('time').textContent = fmtTime(s.time);
  const surveyed = surveyedCount(s);
  if (s.status === 'won') {
    $('objective').textContent = 'Survey complete — all 5 planets charted ✓';
  } else if (s.mode === 'surface' && s.surface) {
    const planet = s.planets.find((p) => p.id === s.surface.planetId);
    $('objective').textContent = `${planet.name} — ${planet.nodes.filter((n) => !n.taken).length} nodes left · Rover ${Math.round(s.surface.rover.integrity)} · E to lift off`;
  } else {
    $('objective').textContent = `Survey ${surveyed}/5 planets · Probe ${s.probeRecovered ? 'recovered ✓' : 'missing'}`;
  }
  $('objective').classList.toggle('done', surveyed === 5 && s.probeRecovered);
  if (s.fuelGrace !== null) {
    $('fuel-warn').textContent = `EMERGENCY RESERVE ${s.fuelGrace.toFixed(1)}s — reach the station!`;
    $('fuel-warn').hidden = false;
  } else {
    $('fuel-warn').hidden = true;
  }
  // Append only new log lines.
  const logEl = $('log');
  while (lastLogCount < s.log.length) {
    const entry = s.log[lastLogCount];
    const div = document.createElement('div');
    div.className = 'log-line';
    div.textContent = `[${fmtTime(entry.t)}] ${entry.text}`;
    logEl.appendChild(div);
    lastLogCount += 1;
  }
  while (logEl.children.length > 40) logEl.removeChild(logEl.firstChild);
  logEl.scrollTop = logEl.scrollHeight;
}

function showOverlay(id) {
  for (const o of ['title-screen', 'pause-screen', 'over-screen', 'complete-screen']) {
    $(o).classList.toggle('hidden', o !== id);
  }
  $('hud').classList.toggle('hidden', id === 'title-screen');
}

function setScreen(next) {
  screen = next;
  if (next !== SCREEN_PLAY) audio.thrust(false); // never leave the engine hum running
  if (next === SCREEN_TITLE) {
    $('best-score').textContent = best > 0 ? `Best survey score: ${best}` : 'First flight — chart the Reach.';
    showOverlay('title-screen');
  } else if (next === SCREEN_PAUSED) {
    showOverlay('pause-screen');
  } else if (next === SCREEN_OVER) {
    const s = world.state;
    $('over-reason').textContent = s.lostReason === 'fuel'
      ? 'Out of fuel — the Starfall drifted silent in the dark.'
      : 'Hull breach — the Starfall broke apart on an asteroid.';
    $('over-stats').textContent = `Score ${liveScore(s)} · ${surveyedCount(s)}/5 planets surveyed · ${s.stats.nodesCollected} nodes collected · ${fmtTime(s.time)}`;
    showOverlay('over-screen');
  } else if (next === SCREEN_COMPLETE) {
    const s = world.state;
    $('complete-stats').textContent = `Final score ${s.score} · ${surveyedCount(s)}/5 planets · probe recovered · ${fmtTime(s.time)} · ${s.stats.landings} landings`;
    showOverlay('complete-screen');
  } else {
    showOverlay(null);
  }
}

function startGame(newSeed) {
  const useSeed = newSeed ?? Math.floor(Math.random() * 1e9) + 1;
  world = createWorld(createRandom(useSeed), useSeed);
  lastLogCount = 0;
  $('log').innerHTML = '';
  world.state.log.push({ t: 0, text: 'Mission started — survey 5 planets, recover the Wayfinder probe.' });
  setScreen(SCREEN_PLAY);
}

function saveBest() {
  const s = world.state;
  const score = liveScore(s);
  if (score > best) {
    best = score;
    try { localStorage.setItem('starfall-best', String(best)); } catch { /* private mode */ }
  }
}

// --- Screenshot staging (?shot=...) ----------------------------------------

if (shotName) {
  const states = createShotStates(seed);
  const shotState = states[shotName];
  if (shotState) {
    world.state = shotState;
    lastLogCount = 0;
    $('log').innerHTML = '';
    if (shotName === 'start') setScreen(SCREEN_TITLE);
    else if (shotState.status === 'won') setScreen(SCREEN_COMPLETE);
    else if (shotState.status === 'lost') setScreen(SCREEN_OVER);
    else setScreen(SCREEN_PLAY);
    updateHud();
    // One deterministic frame, then signal the capture script.
    requestAnimationFrame(() => {
      renderer.draw(world.state, screen, false);
      document.body.dataset.ready = `shot-${shotName}`;
    });
  }
}

// --- Normal game loop ------------------------------------------------------

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (shotName) return; // staged shot: frozen frame, drawn once above.
  const dtMs = Math.min(100, now - last);
  last = now;

  const actions = input.takeActions();
  if (actions & ACTION_MUTE) {
    muted = !muted;
    audio.setMuted(muted);
    $('mute-btn').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
  }
  if (actions & ACTION_LOG) $('log-panel').classList.toggle('collapsed');
  if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_COMPLETE || screen === SCREEN_PLAY)) {
    audio.click();
    startGame();
    return;
  }

  if (screen === SCREEN_TITLE) {
    if (actions & ACTION_CONFIRM) { audio.unlock(); audio.click(); startGame(); }
    stepWorld(world, STEP.dt, { turn: 0, thrust: false, brake: false, land: false, takeoff: false }, true);
    renderer.draw(world.state, SCREEN_TITLE, false);
    return;
  }
  if (screen === SCREEN_PAUSED) {
    if ((actions & ACTION_PAUSE) || (actions & ACTION_CONFIRM)) { audio.click(); setScreen(SCREEN_PLAY); }
    renderer.draw(world.state, SCREEN_PAUSED, false);
    return;
  }
  if (screen === SCREEN_OVER || screen === SCREEN_COMPLETE) {
    if (actions & ACTION_CONFIRM) { audio.click(); startGame(); }
    renderer.draw(world.state, screen, false);
    return;
  }

  // Playing.
  if (actions & ACTION_PAUSE) { setScreen(SCREEN_PAUSED); return; }
  audio.unlock();
  const click = input.takeClick();
  if (click && world.state.mode === 'space') {
    // Screen -> world coords (same camera as the renderer).
    const s = world.state;
    const camX = Math.max(0, Math.min(WORLD.width - 1280, s.ship.x - 640));
    const camY = Math.max(0, Math.min(WORLD.height - 720, s.ship.y - 360));
    const wx = click.x + camX, wy = click.y + camY;
    let hit = null;
    for (const p of s.planets) {
      if (Math.hypot(wx - p.x, wy - p.y) < p.r + 24) { hit = p; break; }
    }
    s.navTarget = hit ? hit.id : null;
    if (hit) audio.click();
  }

  acc += dtMs / 1000;
  let steps = 0;
  while (acc >= STEP.dt && steps < 5) {
    acc -= STEP.dt;
    steps += 1;
    const inp = {
      turn: input.direction(),
      thrust: input.thrust(),
      brake: input.brake(),
      land: input.takeLand(),
      takeoff: input.takeTakeoff(),
    };
    const events = stepWorld(world, STEP.dt, inp);
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_LAND) audio.land();
    if (events & EVENT_TAKEOFF) audio.takeoff();
    if (events & EVENT_SURVEYED) audio.surveyed();
    if (events & EVENT_PROBE) audio.surveyed();
    if (events & EVENT_DOCKED) audio.dock();
    if (events & EVENT_WON) { audio.win(); saveBest(); setScreen(SCREEN_COMPLETE); }
    if (events & EVENT_LOST) { audio.lose(); saveBest(); setScreen(SCREEN_OVER); }
    if (events & EVENT_ROVER_LOST) audio.hit();
    audio.thrust(inp.thrust && world.state.mode === 'space' && world.state.status === 'playing');
    if (world.state.status !== 'playing') break;
  }
  if (steps === 5) acc = 0; // drop backlog rather than spiral

  updateHud();
  renderer.draw(world.state, SCREEN_PLAY, input.thrust() && world.state.mode === 'space');
}

$('pause-btn').addEventListener('click', () => {
  if (screen === SCREEN_PLAY) setScreen(SCREEN_PAUSED);
  else if (screen === SCREEN_PAUSED) setScreen(SCREEN_PLAY);
});
$('mute-btn').addEventListener('click', () => {
  muted = !muted;
  audio.setMuted(muted);
  $('mute-btn').textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
});
$('log-btn').addEventListener('click', () => $('log-panel').classList.toggle('collapsed'));

if (!shotName) {
  setScreen(SCREEN_TITLE);
  requestAnimationFrame(frame);
}
