// STARFALL — Deep Survey: the canvas renderer.
// Code-drawn art only (gradients, polygons, glow): no images, no network.
// Deterministic: stars, craters and asteroid shapes come from the seed, and
// every animation is a function of state.time, so the same seed + scene
// always paints the same frame. Module top level touches no DOM, so the
// screenshot stager can import the screen constants in Node.

import { WORLD, SHIP, STATION, PLANET, ROVER, SURFACE, PALETTE, FONT } from './config.js';
import { terrainY } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

const VIEW_W = 1280;
const VIEW_H = 720;

function hash(n) {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h / 4294967296;
}

export function createRenderer(canvas, seed = 1) {
  const ctx = canvas.getContext('2d');
  const rng = createRandom(seed * 7919 + 13);
  // Parallax starfield, three layers, fixed for the seed.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 90; i++) {
      stars.push({
        x: rng() * WORLD.width, y: rng() * WORLD.height,
        r: 0.6 + rng() * (layer === 2 ? 1.6 : 1.0),
        tw: rng() * Math.PI * 2, layer,
        warm: rng() < 0.25,
      });
    }
  }
  // Nebula blobs, fixed for the seed.
  const nebulae = [];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: rng() * WORLD.width, y: rng() * WORLD.height,
      r: 220 + rng() * 320,
      hue: [265, 210, 320, 190][i % 4],
    });
  }

  function drawShip(x, y, angle, thrusting, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (thrusting) {
      const flick = 14 + Math.sin(time * 40) * 5 + Math.sin(time * 97) * 3;
      const g = ctx.createLinearGradient(-14, 0, -14 - flick - 12, 0);
      g.addColorStop(0, 'rgba(255, 210, 90, 0.95)');
      g.addColorStop(0.5, 'rgba(255, 120, 40, 0.7)');
      g.addColorStop(1, 'rgba(255, 60, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-12, -5); ctx.lineTo(-14 - flick - 12, 0); ctx.lineTo(-12, 5);
      ctx.closePath(); ctx.fill();
    }
    // Hull: a swept dart with a cockpit and wing fins.
    const hull = ctx.createLinearGradient(-14, 0, 16, 0);
    hull.addColorStop(0, '#8fa8c9'); hull.addColorStop(0.55, '#dfe9f5'); hull.addColorStop(1, '#7fa8d8');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-8, -9); ctx.lineTo(-14, -13); ctx.lineTo(-11, -4);
    ctx.lineTo(-13, 0); ctx.lineTo(-11, 4); ctx.lineTo(-14, 13); ctx.lineTo(-8, 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#20344f';
    ctx.beginPath(); ctx.ellipse(4, 0, 6, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(140, 220, 255, 0.9)';
    ctx.beginPath(); ctx.ellipse(4, 0, 4, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawPlanet(p, time) {
    const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
    g.addColorStop(0, p.color);
    g.addColorStop(0.75, p.dark);
    g.addColorStop(1, '#0a0d1a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    // Surface detail: shaded bands + craters, fixed per planet.
    ctx.save();
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 3; i++) {
      const yy = p.y - p.r * 0.5 + i * p.r * 0.45 + Math.sin(p.x * 0.01 + i) * 4;
      ctx.fillRect(p.x - p.r, yy, p.r * 2, p.r * 0.12);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 5; i++) {
      const cx = p.x + (hash(i * 7 + p.r) - 0.5) * p.r * 1.3;
      const cy = p.y + (hash(i * 13 + p.r) - 0.5) * p.r * 1.3;
      ctx.beginPath(); ctx.arc(cx, cy, 3 + hash(i * 3 + p.r) * 6, 0, Math.PI * 2); ctx.fill();
    }
    if (p.id === 'nadir') {
      ctx.strokeStyle = 'rgba(220,180,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.45, p.r * 0.32, -0.25, 0, Math.PI * 2); ctx.stroke();
    }
    if (p.surveyed) {
      ctx.strokeStyle = 'rgba(127,232,127,0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 9, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    // Name label.
    ctx.fillStyle = 'rgba(238,241,245,0.9)';
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(p.name + (p.surveyed ? ' ✓' : ''), p.x, p.y - p.r - 12);
  }

  function drawAsteroid(a) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.fillStyle = '#6a6258';
    ctx.strokeStyle = '#3d382f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const n = 9;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const rr = a.r * (0.72 + hash(i * 31 + Math.floor(a.r)) * 0.5);
      const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.arc(-a.r * 0.25, -a.r * 0.2, a.r * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawStation(x, y, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#c9d6ea';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, STATION.radius, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#5a6a8a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, STATION.radius - 10, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.beginPath(); ctx.arc(0, 0, 6 + Math.sin(time * 3) * 1.5, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + time * 0.2;
      ctx.fillStyle = (Math.sin(time * 2 + i * 1.7) > 0) ? '#7fe87f' : '#2a4a3a';
      ctx.beginPath(); ctx.arc(Math.cos(a) * STATION.radius, Math.sin(a) * STATION.radius, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(238,241,245,0.9)';
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('HOME STATION', x, y - STATION.radius - 12);
  }

  function drawMinimap(state) {
    const mw = 190, mh = 128, mx = VIEW_W - mw - 16, my = 16;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,28,0.72)';
    ctx.strokeStyle = 'rgba(120,140,180,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 8); ctx.fill(); ctx.stroke();
    const sx = mw / WORLD.width, sy = mh / WORLD.height;
    const dot = (x, y, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(mx + x * sx, my + y * sy, r, 0, Math.PI * 2); ctx.fill();
    };
    dot(state.station.x, state.station.y, 3, '#ffd75e');
    for (const p of state.planets) {
      dot(p.x, p.y, p.surveyed ? 4 : 5, p.color);
      if (p.surveyed) {
        ctx.strokeStyle = '#7fe87f'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(mx + p.x * sx, my + p.y * sy, 7, 0, Math.PI * 2); ctx.stroke();
      }
    }
    for (const a of state.asteroids) dot(a.x, a.y, 1.5, '#8a8272');
    // Ship: white triangle pointing along its angle.
    const px = mx + state.ship.x * sx, py = my + state.ship.y * sy;
    ctx.save();
    ctx.translate(px, py); ctx.rotate(state.ship.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -4.5); ctx.lineTo(-5, 4.5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(154,163,184,0.9)';
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('KESTREL REACH', mx + 6, my + mh - 7);
    ctx.restore();
  }

  function drawSpace(state, screen, time, thrustingNow = false) {
    const ship = state.ship;
    // Camera follows the ship, clamped to the world.
    const camX = Math.max(0, Math.min(WORLD.width - VIEW_W, ship.x - VIEW_W / 2));
    const camY = Math.max(0, Math.min(WORLD.height - VIEW_H, ship.y - VIEW_H / 2));
    ctx.save();
    ctx.translate(-camX, -camY);

    // Backdrop: deep gradient + nebulae + parallax stars.
    const bg = ctx.createLinearGradient(camX, camY, camX, camY + VIEW_H);
    bg.addColorStop(0, '#070a18'); bg.addColorStop(1, '#0d1230');
    ctx.fillStyle = bg;
    ctx.fillRect(camX, camY, VIEW_W, VIEW_H);
    for (const n of nebulae) {
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      g.addColorStop(0, `hsla(${n.hue}, 70%, 45%, 0.16)`);
      g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    }
    for (const st of stars) {
      const par = st.layer === 0 ? 0.35 : st.layer === 1 ? 0.6 : 1;
      const x = camX + ((st.x - camX * par) % VIEW_W + VIEW_W) % VIEW_W;
      const y = camY + ((st.y - camY * par) % VIEW_H + VIEW_H) % VIEW_H;
      const a = 0.45 + 0.4 * Math.sin(time * 1.5 + st.tw);
      ctx.fillStyle = st.warm ? `rgba(255, 220, 170, ${a})` : `rgba(220, 230, 255, ${a})`;
      ctx.beginPath(); ctx.arc(x, y, st.r, 0, Math.PI * 2); ctx.fill();
    }
    // Distant sun.
    const sunX = 220, sunY = 190;
    const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 260);
    sg.addColorStop(0, 'rgba(255, 200, 90, 0.5)');
    sg.addColorStop(0.25, 'rgba(255, 160, 60, 0.14)');
    sg.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sunX, sunY, 260, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffdf8a';
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();

    drawStation(state.station.x, state.station.y, time);
    for (const p of state.planets) drawPlanet(p, time);
    for (const a of state.asteroids) drawAsteroid(a);

    // Nav target guide line.
    if (state.navTarget) {
      const p = state.planets.find((q) => q.id === state.navTarget);
      if (p && !p.surveyed) {
        ctx.strokeStyle = 'rgba(255, 215, 94, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(ship.x, ship.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        ctx.setLineDash([]);
        const d = Math.hypot(p.x - ship.x, p.y - ship.y);
        ctx.fillStyle = 'rgba(255, 215, 94, 0.9)';
        ctx.font = `600 14px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(`${p.name} — ${Math.round(d)}m`, (ship.x + p.x) / 2, (ship.y + p.y) / 2 - 10);
      }
    }

    const thrusting = screen === SCREEN_PLAY && !!thrustingNow;
    drawShip(ship.x, ship.y, ship.angle, thrusting, time);
    if (ship.invuln > 0 && Math.sin(time * 30) > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ship.x, ship.y, SHIP.radius + 8, 0, Math.PI * 2); ctx.stroke();
    }

    // Landing prompt.
    if (screen === SCREEN_PLAY && state.mode === 'space') {
      for (const p of state.planets) {
        const d = Math.hypot(ship.x - p.x, ship.y - p.y);
        const speed = Math.hypot(ship.vx, ship.vy);
        if (d < p.r + PLANET.landRadius + 60) {
          ctx.fillStyle = speed < PLANET.landMaxSpeed ? '#7fe87f' : '#ffb35e';
          ctx.font = `600 17px ${FONT}`;
          ctx.textAlign = 'center';
          const msg = speed < PLANET.landMaxSpeed
            ? `Press E to land on ${p.name}`
            : `Slow down to land on ${p.name}`;
          ctx.fillText(msg, ship.x, ship.y - 34);
          break;
        }
      }
    }
    ctx.restore();

    drawMinimap(state);
    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_COMPLETE) {
      ctx.fillStyle = 'rgba(4, 6, 16, 0.45)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function drawSurface(state, screen, time) {
    const surf = state.surface;
    const planet = state.planets.find((p) => p.id === surf.planetId);
    const rover = surf.rover;
    const camX = Math.max(0, Math.min(SURFACE.width - VIEW_W, rover.x - VIEW_W * 0.42));
    const groundAtRover = terrainY(planet, rover.x);
    const camY = Math.max(0, groundAtRover - 360);
    ctx.save();
    ctx.translate(-camX, -camY);

    // Sky: biome gradient + stars + a big planet in the sky.
    const sky = ctx.createLinearGradient(camX, camY, camX, camY + VIEW_H);
    sky.addColorStop(0, planet.sky[0]);
    sky.addColorStop(1, planet.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(camX, camY, VIEW_W, VIEW_H);
    for (let i = 0; i < 60; i++) {
      const sx = camX + ((i * 197.3) % VIEW_W);
      const sy = camY + ((i * 89.7) % 260);
      ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.35 * Math.abs(Math.sin(i * 1.3))})`;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.fillStyle = planet.color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(camX + VIEW_W - 180, camY + 110, 52, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.arc(camX + VIEW_W - 200, camY + 95, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(camX + VIEW_W - 160, camY + 125, 8, 0, Math.PI * 2); ctx.fill();

    // Distant mountains.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.moveTo(camX, camY + VIEW_H);
    for (let x = camX - 40; x <= camX + VIEW_W + 40; x += 40) {
      ctx.lineTo(x, camY + 360 + Math.sin(x * 0.006 + planet.terrain.p1) * 46);
    }
    ctx.lineTo(camX + VIEW_W, camY + VIEW_H);
    ctx.closePath(); ctx.fill();

    // Terrain.
    ctx.fillStyle = planet.ground;
    ctx.beginPath();
    ctx.moveTo(camX - 20, camY + VIEW_H + 40);
    for (let x = camX - 20; x <= camX + VIEW_W + 20; x += 12) {
      ctx.lineTo(x, terrainY(planet, x));
    }
    ctx.lineTo(camX + VIEW_W + 20, camY + VIEW_H + 40);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = camX - 20; x <= camX + VIEW_W + 20; x += 12) {
      const y = terrainY(planet, x);
      if (x === camX - 20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Rock spires.
    for (const sp of planet.spires) {
      if (sp.x < camX - 80 || sp.x > camX + VIEW_W + 80) continue;
      const base = terrainY(planet, sp.x);
      ctx.fillStyle = '#241d18';
      ctx.beginPath();
      ctx.moveTo(sp.x - 16, base);
      ctx.lineTo(sp.x - 4, base - sp.h);
      ctx.lineTo(sp.x + 5, base - sp.h * 0.7);
      ctx.lineTo(sp.x + 16, base);
      ctx.closePath(); ctx.fill();
    }

    // Nodes: glowing crystals / orbs, bobbing gently.
    for (const n of planet.nodes) {
      if (n.taken) continue;
      if (n.x < camX - 60 || n.x > camX + VIEW_W + 60) continue;
      const bob = Math.sin(time * 2 + n.x * 0.01) * 3;
      const col = { ferrite: '#e8a33d', xeno: '#7fe8d8', data: '#8fb8ff', fuelcell: '#7fe87f', probe: '#ffd75e' }[n.type];
      const glow = ctx.createRadialGradient(n.x, n.y + bob, 0, n.x, n.y + bob, 26);
      glow.addColorStop(0, col);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(n.x, n.y + bob, 26, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.save();
      ctx.translate(n.x, n.y + bob);
      ctx.rotate(Math.PI / 4);
      const s = n.type === 'probe' ? 13 : 9;
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(n.x - 6, n.y + bob - 6, 12, 12);
    }

    // Rover.
    const ry = terrainY(planet, rover.x);
    const slope = (terrainY(planet, rover.x + 10) - terrainY(planet, rover.x - 10)) / 20;
    ctx.save();
    ctx.translate(rover.x, ry);
    ctx.rotate(Math.atan(slope) * 0.6);
    if (Math.abs(rover.vx) > 20) {
      ctx.fillStyle = 'rgba(200,180,150,0.35)';
      for (let i = 0; i < 3; i++) {
        const px = -Math.sign(rover.vx) * (14 + i * 8 + ((time * 60 + i * 17) % 24));
        ctx.beginPath(); ctx.arc(px, -2 - i * 2, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#dfe9f5';
    ctx.beginPath(); ctx.roundRect(-ROVER.width / 2, -ROVER.height - 4, ROVER.width, ROVER.height, 5); ctx.fill();
    ctx.fillStyle = '#20344f';
    ctx.beginPath(); ctx.roundRect(-8, -ROVER.height - 12, 18, 10, 3); ctx.fill();
    ctx.fillStyle = 'rgba(140,220,255,0.9)';
    ctx.beginPath(); ctx.roundRect(-5, -ROVER.height - 10, 12, 6, 2); ctx.fill();
    ctx.strokeStyle = '#20344f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, -ROVER.height - 4); ctx.lineTo(16, -ROVER.height - 18); ctx.stroke();
    ctx.fillStyle = (Math.sin(time * 4) > 0) ? '#ff5b4d' : '#7a1f18';
    ctx.beginPath(); ctx.arc(16, -ROVER.height - 19, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a2233';
    for (const wx of [-11, 11]) {
      ctx.beginPath(); ctx.arc(wx, -2, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a6a8a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(wx, -2, 6, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    // Takeoff hint, below the DOM HUD (the rover integrity lives in the
    // HUD objective line instead of overlapping the fuel bar).
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(238,241,245,0.85)';
      ctx.font = `15px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('E — lift off and bank the haul', camX + 24, camY + 76);
    }
    ctx.restore();

    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER || screen === SCREEN_COMPLETE) {
      ctx.fillStyle = 'rgba(4, 6, 16, 0.45)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function draw(state, screen, thrusting = false) {
    const time = state.time;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    if (state.mode === 'surface' && state.surface) drawSurface(state, screen, time);
    else drawSpace(state, screen, time, thrusting);
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(4, 6, 16, 0.35)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  return { draw, VIEW_W, VIEW_H };
}
