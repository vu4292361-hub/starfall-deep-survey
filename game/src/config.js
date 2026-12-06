// STARFALL — Deep Survey: every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical view; the world itself is a
// 2400x1600 star map, and the renderer follows the ship, so no rule below
// depends on the window size.

export const STEP = { dt: 1 / 60 }; // fixed simulation step, seconds

/** Default seed for the staged screenshots (?shot=...&seed=N). */
export const SHOT_SEED = 1;

export const WORLD = { width: 2400, height: 1600, centerX: 1200, centerY: 800 };

export const SHIP = {
  radius: 14,
  thrust: 300, // px/s^2
  turnRate: 3.6, // rad/s
  drag: 0.35, // velocity damping per second
  maxSpeed: 430,
  fuelBurn: 1.1, // per second of thrust
  brakeBurn: 0.6, // per second of braking
  landCost: 0, // landing is free; takeoff costs fuel (see below)
  takeoffCost: 5, // capped at current fuel, so takeoff can never soft-lock
  maxFuel: 100,
  maxHull: 100,
  asteroidDamage: 12,
  invulnerable: 1.0, // seconds after a hit
};

export const STATION = { x: 1200, y: 800, radius: 34, dockRadius: 90, dockSpeed: 70 };

export const PLANETS = [
  { id: 'theros', name: 'Theros', color: '#e8a33d', dark: '#8a5a1d', biome: 'amber desert', sky: ['#2b1d3a', '#7a4a22'], ground: '#b97f2e' },
  { id: 'veyla', name: 'Veyla', color: '#3fc7c0', dark: '#1d6a66', biome: 'teal ocean world', sky: ['#0c2233', '#1f6a66'], ground: '#2e8f88' },
  { id: 'kargoth', name: 'Kargoth', color: '#d95b43', dark: '#7a2a1c', biome: 'rust volcanic', sky: ['#2a0f14', '#7a2a1c'], ground: '#a03d2a' },
  { id: 'lumen', name: 'Lumen', color: '#cfe8ff', dark: '#7fa8c9', biome: 'pale ice', sky: ['#101c2e', '#3d6a8f'], ground: '#a8c8e0' },
  { id: 'nadir', name: 'Nadir', color: '#b07fe8', dark: '#5a3490', biome: 'violet crystal', sky: ['#1d1030', '#5a3490'], ground: '#8a5fc0' },
];

export const PLANET = {
  minRadius: 48,
  maxRadius: 68,
  orbitMin: 520, // distance from map centre
  orbitMax: 820,
  landRadius: 30, // extra reach beyond the planet's edge for landing
  landMaxSpeed: 95,
  nodesPerPlanet: 4,
};

export const NODES = {
  ferrite: { label: 'Ferrite', color: '#e8a33d', points: 5, amount: 6 },
  xeno: { label: 'Xenocrystal', color: '#7fe8d8', points: 25, amount: 2 },
  data: { label: 'Data core', color: '#8fb8ff', points: 50, amount: 1 },
  fuelcell: { label: 'Fuel cell', color: '#7fe87f', points: 10, fuel: 35 },
  probe: { label: 'Wayfinder probe', color: '#ffd75e', points: 500, amount: 1 },
};

export const ROVER = {
  width: 34,
  height: 16,
  accel: 520,
  drag: 1.6,
  maxSpeed: 280,
  maxIntegrity: 100,
  spireDamage: 25,
  collectRadius: 30,
};

export const SURFACE = {
  width: 2200, // drivable strip per planet
  nodeSpread: 0.8, // nodes spread across the central 80% of the strip
};

export const ASTEROIDS = { count: 14, minR: 12, maxR: 30, minSpeed: 12, maxSpeed: 42 };

export const SCORE = {
  perSurvey: 150,
  probe: 500,
  fuelLeft: 2, // per unit of fuel left at the win
  timeBonus: 2, // per second under the cap at the win
  timeBonusCap: 300, // a 5-minute survey still earns a small speed bonus
};

export const LOG_MAX = 30;

export const PALETTE = {
  backdrop: '#070a18',
  panel: '#12172a',
  panelEdge: '#2a3352',
  text: '#eef1f5',
  muted: '#9aa3b8',
  accent: '#ffd75e',
  fuel: '#7fe87f',
  hull: '#ff7f6e',
  danger: '#ff5b4d',
  ok: '#7fe87f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starfall.best';
