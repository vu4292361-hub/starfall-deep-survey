// STARFALL — Deep Survey: the pure game state machine.
// No DOM, no canvas, no Math.random here: everything flows from the seeded
// RNG and the inputs, so the same seed + inputs always give the same game.
// The browser UI (main.js) and the headless self-test both drive this file.
//
// Two modes: SPACE (fly the survey skiff between planets) and SURFACE
// (drive the rover on a planet, collect its nodes, take off again).
// Win: survey all 5 planets AND recover the lost Wayfinder probe.
// Lose: hull 0 (asteroids) or fuel 0 with the 4 s emergency reserve spent.

import {
  STEP, WORLD, SHIP, STATION, PLANETS, PLANET, NODES, ROVER, SURFACE,
  ASTEROIDS, SCORE, LOG_MAX,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1 << 0;
export const EVENT_HIT = 1 << 1;
export const EVENT_LAND = 1 << 2;
export const EVENT_TAKEOFF = 1 << 3;
export const EVENT_SURVEYED = 1 << 4;
export const EVENT_PROBE = 1 << 5;
export const EVENT_DOCKED = 1 << 6;
export const EVENT_ROVER_LOST = 1 << 7;
export const EVENT_WON = 1 << 8;
export const EVENT_LOST = 1 << 9;
export const EVENT_LOWFUEL = 1 << 10;

const TAU = Math.PI * 2;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

/** Terrain height (surface y) of a planet's strip at rover position x. */
export function terrainY(planet, x) {
  const t = planet.terrain;
  return t.base + t.a1 * Math.sin(x * t.f1 + t.p1) + t.a2 * Math.sin(x * t.f2 + t.p2);
}

function makePlanets(random) {
  return PLANETS.map((def, i) => {
    const angle = (i / PLANETS.length) * TAU + (random() - 0.5) * 0.5;
    const orbit = PLANET.orbitMin + random() * (PLANET.orbitMax - PLANET.orbitMin);
    const r = PLANET.minRadius + random() * (PLANET.maxRadius - PLANET.minRadius);
    return {
      ...def,
      x: WORLD.centerX + Math.cos(angle) * orbit,
      y: WORLD.centerY + Math.sin(angle) * orbit * 0.72,
      r,
      surveyed: false,
      landed: false,
      terrain: {
        base: 560,
        a1: 26 + random() * 22, f1: 0.004 + random() * 0.003, p1: random() * TAU,
        a2: 10 + random() * 12, f2: 0.011 + random() * 0.006, p2: random() * TAU,
      },
      nodes: [],
      spires: [],
    };
  });
}

function placeNodes(planets, probePlanet, random) {
  for (let i = 0; i < planets.length; i++) {
    const p = planets[i];
    const types = i === probePlanet
      ? ['ferrite', 'xeno', 'fuelcell', 'probe']
      : ['ferrite', 'xeno', 'data', 'fuelcell'];
    const xs = [];
    for (let k = 0; k < PLANET.nodesPerPlanet; k++) {
      let x = SURFACE.width * (0.1 + SURFACE.nodeSpread * random());
      let tries = 0;
      while (xs.some((v) => Math.abs(v - x) < 190) && tries < 12) {
        x = SURFACE.width * (0.1 + SURFACE.nodeSpread * random());
        tries++;
      }
      xs.push(x);
      p.nodes.push({ id: `${p.id}-${k}`, type: types[k], x, y: 0, taken: false });
    }
    for (let k = 0; k < 3; k++) {
      const x = SURFACE.width * (0.15 + 0.7 * random());
      p.spires.push({ x, h: 34 + random() * 30 });
    }
    for (const n of p.nodes) n.y = terrainY(p, n.x) - 14;
  }
}

export function createWorld(random, seed = 1) {
  const world = {
    seed,
    state: null,
    random,
    reset() { this.state = freshState(this.random, this.seed); },
  };
  world.reset();
  return world;
}

function freshState(random, seed) {
  const planets = makePlanets(random);
  const probePlanet = Math.floor(random() * planets.length);
  placeNodes(planets, probePlanet, random);
  const asteroids = [];
  for (let i = 0; i < ASTEROIDS.count; i++) {
    const a = random() * TAU;
    const sp = ASTEROIDS.minSpeed + random() * (ASTEROIDS.maxSpeed - ASTEROIDS.minSpeed);
    asteroids.push({
      x: 150 + random() * (WORLD.width - 300),
      y: 150 + random() * (WORLD.height - 300),
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      r: ASTEROIDS.minR + random() * (ASTEROIDS.maxR - ASTEROIDS.minR),
      rot: random() * TAU, vr: (random() - 0.5) * 0.8,
    });
  }
  return {
    seed,
    time: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    lostReason: null,
    mode: 'space', // 'space' | 'surface'
    ship: {
      x: STATION.x, y: STATION.y - STATION.radius - 30,
      vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: SHIP.maxFuel, hull: SHIP.maxHull, invuln: 0,
    },
    station: { x: STATION.x, y: STATION.y },
    planets,
    probePlanet,
    probeRecovered: false,
    asteroids,
    resources: { ferrite: 0, xeno: 0, data: 0 },
    score: 0,
    log: [],
    navTarget: null,
    docked: true,
    fuelGrace: null, // seconds left of the emergency reserve once fuel hits 0
    lowFuelWarned: false,
    surface: null,
    stats: { landings: 0, nodesCollected: 0, distance: 0, takeoffs: 0 },
  };
}

export function surveyedCount(state) {
  return state.planets.filter((p) => p.surveyed).length;
}

export function liveScore(state) {
  return (
    state.resources.ferrite * NODES.ferrite.points +
    state.resources.xeno * NODES.xeno.points +
    state.resources.data * NODES.data.points +
    surveyedCount(state) * SCORE.perSurvey +
    (state.probeRecovered ? SCORE.probe : 0)
  );
}

function addLog(state, text) {
  state.log.push({ t: state.time, text });
  if (state.log.length > LOG_MAX) state.log.splice(0, state.log.length - LOG_MAX);
}

function bankSurface(state, keepFraction) {
  const s = state.surface;
  if (!s) return;
  const kept = {
    ferrite: Math.floor(s.banked.ferrite * keepFraction),
    xeno: Math.floor(s.banked.xeno * keepFraction),
    data: Math.floor(s.banked.data * keepFraction),
  };
  state.resources.ferrite += kept.ferrite;
  state.resources.xeno += kept.xeno;
  state.resources.data += kept.data;
  if (s.banked.fuel > 0) state.ship.fuel = clamp(state.ship.fuel + s.banked.fuel * keepFraction, 0, SHIP.maxFuel);
  state.score = liveScore(state);
}

/**
 * Advance the world one fixed step.
 * `input`: { turn: -1|0|1, thrust, brake, land, takeoff } — land/takeoff are
 * edge-triggered (true only on the frame the key was pressed).
 * `attract`: title-screen mode — the world idles, nothing can be lost.
 * Returns an event bitmask.
 */
export function stepWorld(world, dt, input, attract = false) {
  const s = world.state;
  if (s.status !== 'playing') return EVENT_NONE;
  let events = EVENT_NONE;
  s.time += dt;

  // Asteroids always drift (also behind the title screen).
  for (const a of s.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.vr * dt;
    if (a.x < -40) a.x = WORLD.width + 40;
    if (a.x > WORLD.width + 40) a.x = -40;
    if (a.y < -40) a.y = WORLD.height + 40;
    if (a.y > WORLD.height + 40) a.y = -40;
  }
  if (attract) return EVENT_NONE;
  if (s.ship.invuln > 0) s.ship.invuln -= dt;

  if (s.mode === 'space') {
    events |= stepSpace(world, dt, input);
  } else {
    events |= stepSurface(world, dt, input);
  }

  // Win check: every planet surveyed and the probe recovered.
  if (s.status === 'playing' && surveyedCount(s) === s.planets.length && s.probeRecovered) {
    s.status = 'won';
    s.score = liveScore(s)
      + Math.floor(s.ship.fuel) * SCORE.fuelLeft
      + Math.max(0, SCORE.timeBonusCap - Math.floor(s.time)) * SCORE.timeBonus;
    addLog(s, 'Survey complete — the Kestrel Reach is charted. Mission accomplished.');
    events |= EVENT_WON;
  }
  return events;
}

function stepSpace(world, dt, input) {
  const s = world.state;
  const ship = s.ship;
  let events = EVENT_NONE;
  const prevX = ship.x, prevY = ship.y;

  // Steering.
  if (input.turn) ship.angle += input.turn * SHIP.turnRate * dt;
  const canThrust = ship.fuel > 0;
  if (input.thrust && canThrust) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
  }
  if (input.brake && canThrust) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 1) {
      const nx = ship.vx / sp, ny = ship.vy / sp;
      const dec = Math.min(sp, 320 * dt);
      ship.vx -= nx * dec;
      ship.vy -= ny * dec;
      ship.fuel = Math.max(0, ship.fuel - SHIP.brakeBurn * dt);
    }
  }
  // Drag + speed cap + integrate.
  const damp = Math.exp(-SHIP.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > SHIP.maxSpeed) { ship.vx *= SHIP.maxSpeed / sp; ship.vy *= SHIP.maxSpeed / sp; }
  ship.x = clamp(ship.x + ship.vx * dt, 20, WORLD.width - 20);
  ship.y = clamp(ship.y + ship.vy * dt, 20, WORLD.height - 20);
  s.stats.distance += dist(prevX, prevY, ship.x, ship.y);

  // Low-fuel warning (once per dip below 20).
  if (ship.fuel < 20 && !s.lowFuelWarned) {
    s.lowFuelWarned = true;
    addLog(s, 'Warning — fuel below 20. Return to the station or find a fuel cell.');
    events |= EVENT_LOWFUEL;
  }
  if (ship.fuel >= 25) s.lowFuelWarned = false;

  // Emergency reserve once fuel hits zero.
  if (ship.fuel <= 0 && s.fuelGrace === null) {
    s.fuelGrace = 4;
    addLog(s, 'Fuel empty — emergency reserve: 4 seconds to reach the station.');
  }
  if (s.fuelGrace !== null) {
    s.fuelGrace -= dt;
    if (s.fuelGrace <= 0) {
      s.status = 'lost';
      s.lostReason = 'fuel';
      addLog(s, 'Out of fuel — adrift in the Reach. Rescue beacon sent.');
      return events | EVENT_LOST;
    }
  }

  // Docking: slow + close to the station refuels and repairs.
  const dStation = dist(ship.x, ship.y, s.station.x, s.station.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dStation < STATION.dockRadius && speed < STATION.dockSpeed) {
    if (!s.docked) {
      s.docked = true;
      addLog(s, 'Docked at home station — tanks full, hull patched.');
      events |= EVENT_DOCKED;
    }
    ship.fuel = SHIP.maxFuel;
    ship.hull = SHIP.maxHull;
    s.fuelGrace = null;
  } else if (dStation > STATION.dockRadius + 40) {
    s.docked = false;
  }

  // Asteroid collisions.
  if (ship.invuln <= 0) {
    for (const a of s.asteroids) {
      if (dist(ship.x, ship.y, a.x, a.y) < a.r + SHIP.radius) {
        ship.hull -= SHIP.asteroidDamage;
        ship.invuln = SHIP.invulnerable;
        events |= EVENT_HIT;
        // Shove the asteroid away so one hit cannot chain into many.
        const d = Math.max(1, dist(ship.x, ship.y, a.x, a.y));
        a.vx = ((a.x - ship.x) / d) * 60;
        a.vy = ((a.y - ship.y) / d) * 60;
        addLog(s, `Asteroid strike — hull ${Math.max(0, Math.round(ship.hull))}.`);
        if (ship.hull <= 0) {
          ship.hull = 0;
          s.status = 'lost';
          s.lostReason = 'hull';
          addLog(s, 'Hull breach — the Starfall is lost.');
          return events | EVENT_LOST;
        }
        break;
      }
    }
  }

  // Landing: close + slow + E.
  if (input.land) {
    for (const p of s.planets) {
      const d = dist(ship.x, ship.y, p.x, p.y);
      if (d < p.r + PLANET.landRadius && speed < PLANET.landMaxSpeed) {
        enterSurface(world, p);
        return events | EVENT_LAND;
      }
    }
  }
  return events;
}

function enterSurface(world, planet) {
  const s = world.state;
  s.mode = 'surface';
  s.stats.landings += 1;
  s.surface = {
    planetId: planet.id,
    rover: { x: SURFACE.width / 2, vx: 0, integrity: ROVER.maxIntegrity, invuln: 0 },
    banked: { ferrite: 0, xeno: 0, data: 0, fuel: 0 },
    landedAt: { x: s.ship.x, y: s.ship.y, angle: s.ship.angle },
  };
  if (!planet.landed) {
    planet.landed = true;
    addLog(s, `First landing on ${planet.name} — ${planet.biome}. Survey its nodes.`);
  }
}

function stepSurface(world, dt, input) {
  const s = world.state;
  const surf = s.surface;
  const planet = s.planets.find((p) => p.id === surf.planetId);
  const rover = surf.rover;
  let events = EVENT_NONE;
  if (rover.invuln > 0) rover.invuln -= dt;

  // Drive: turn input doubles as rover steering on the surface.
  if (input.turn) rover.vx += input.turn * ROVER.accel * dt;
  rover.vx *= Math.exp(-ROVER.drag * dt);
  rover.vx = clamp(rover.vx, -ROVER.maxSpeed, ROVER.maxSpeed);
  rover.x = clamp(rover.x + rover.vx * dt, 24, SURFACE.width - 24);

  // Collect nodes by driving over them.
  for (const n of planet.nodes) {
    if (n.taken) continue;
    if (Math.abs(rover.x - n.x) < ROVER.collectRadius) {
      n.taken = true;
      s.stats.nodesCollected += 1;
      events |= EVENT_PICKUP;
      if (n.type === 'fuelcell') {
        surf.banked.fuel += NODES.fuelcell.fuel;
        addLog(s, `Fuel cell secured on ${planet.name} (+${NODES.fuelcell.fuel} fuel on takeoff).`);
      } else if (n.type === 'probe') {
        s.probeRecovered = true;
        surf.banked.data += 0;
        s.score = liveScore(s);
        addLog(s, 'Wayfinder probe recovered — its data core is intact. Bring it home.');
        events |= EVENT_PROBE;
      } else {
        surf.banked[n.type] += NODES[n.type].amount;
        addLog(s, `${NODES[n.type].label} secured on ${planet.name} (+${NODES[n.type].amount}).`);
      }
      // Planet surveyed when every node is taken.
      if (!planet.surveyed && planet.nodes.every((m) => m.taken)) {
        planet.surveyed = true;
        s.score = liveScore(s);
        addLog(s, `${planet.name} surveyed — 100%. ${surveyedCount(s)} of ${s.planets.length} planets charted.`);
        events |= EVENT_SURVEYED;
      }
    }
  }

  // Rock spires damage the rover.
  if (rover.invuln <= 0) {
    for (const sp of planet.spires) {
      if (Math.abs(rover.x - sp.x) < 18) {
        rover.integrity -= ROVER.spireDamage;
        rover.invuln = 1;
        events |= EVENT_HIT;
        addLog(s, `Rover struck a rock spire — integrity ${Math.max(0, rover.integrity)}.`);
        if (rover.integrity <= 0) {
          // Wrecked: back to orbit, keep only half of this landing's haul.
          bankSurface(s, 0.5);
          s.mode = 'space';
          s.surface = null;
          const at = surf.landedAt;
          s.ship.x = at.x; s.ship.y = at.y; s.ship.angle = at.angle;
          s.ship.vx = 0; s.ship.vy = 0;
          addLog(s, 'Rover wrecked — returned to orbit with half the haul.');
          return events | EVENT_ROVER_LOST | EVENT_TAKEOFF;
        }
        break;
      }
    }
  }

  // Takeoff: bank the haul and return to orbit.
  if (input.takeoff) {
    const cost = Math.min(SHIP.takeoffCost, s.ship.fuel);
    s.ship.fuel -= cost;
    bankSurface(s, 1);
    s.mode = 'space';
    s.surface = null;
    s.stats.takeoffs += 1;
    const at = surf.landedAt;
    s.ship.x = at.x; s.ship.y = at.y; s.ship.angle = at.angle;
    s.ship.vx = Math.cos(at.angle) * 40;
    s.ship.vy = Math.sin(at.angle) * 40;
    addLog(s, `Lifted off from ${planet.name} — haul banked.`);
    events |= EVENT_TAKEOFF;
  }
  return events;
}

/** Distance from the ship to the nearest unsurveyed planet (or the station). */
export function nearestTarget(state) {
  let best = null;
  for (const p of state.planets) {
    if (p.surveyed) continue;
    const d = dist(state.ship.x, state.ship.y, p.x, p.y);
    if (!best || d < best.d) best = { kind: 'planet', planet: p, d };
  }
  return best;
}

export { STEP };
