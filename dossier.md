# Dossier — STARFALL: Deep Survey

Bounty: **Make the best space exploration game** — https://make.fun/bounty/best-space-exploration-game-20261204-1200
Prize: $175 / 50 places (1st $35). Deadline: **2026-12-07 20:00 Beijing**. Free entry.
Repo (to be created at submit time): `vu4292361-hub/starfall-deep-survey` (name to confirm).

## What it is

A complete original space exploration game, playable offline in a desktop browser from static files. You pilot the survey skiff **Starfall** across a procedurally generated star map — the Kestrel Reach — land a rover on five uncharted planets, collect resources, keep a discovery log, and recover the lost Wayfinder probe.

## The loop

1. **Fly** the skiff between planets (thrust + rotate, Newtonian drift, braking).
2. **Land** slowly on a planet (`E`) and drive the rover across its terrain.
3. **Collect** glowing nodes: ferrite (common), xenocrystals, data cores, fuel cells, and the Wayfinder probe on one planet.
4. **Bank** the haul by lifting off (`E`) — wreck the rover on a rock spire and you keep only half.
5. **Manage fuel**: thrust burns it; the home station refuels and repairs; empty tanks start a 4-second emergency reserve.
6. **Win** by surveying all 5 planets (100% of nodes each) and recovering the probe. Score = resources + 150/planet + 500 probe + fuel/time bonuses.

## Controls

| Key | Action |
|---|---|
| `↑` / `W` / `Space` | Thrust |
| `←` `→` / `A` `D` | Steer (space) / drive rover (surface) |
| `↓` / `S` | Brake |
| `E` | Land / lift off |
| Click a planet | Set nav target (guide line + distance) |
| `P` | Pause · `M` mute · `L` log · `R` restart (new seed) |

## How to run

```sh
node main.ts serve        # serves game/ on http://localhost:8080
node main.ts --self-test  # headless verification, no browser needed
node main.ts              # hand-in: copies game/ + screenshots/ to /output, writes dossier.json
```

Node 22.18+ (tested on Node v24.22.1). No dependencies, no network calls from the game, no external assets — all art is code-drawn canvas/CSS, all sound is synthesized WebAudio.

## Structure

- `main.ts` — entry point (hand-in / `--self-test` / `serve`).
- `game/index.html`, `game/main.js`, `game/style.css` — page, loop, screens, HUD.
- `game/src/config.js` — every tuning number in one place.
- `game/src/random.js` — seeded mulberry32 RNG (deterministic runs).
- `game/src/world.js` — pure state machine: space flight, surface rover, resources, win/lose. No DOM.
- `game/src/render.js` — canvas renderer: parallax starfield, nebulae, planets, asteroids, station, rover terrain, minimap.
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse, synthesized SFX.
- `game/src/shots.js` — the four staged screenshot states + the autopilot bot.
- `game/src/selftest.js` — headless checks (run via `node main.ts --self-test`).
- `screenshots/` — 4 real screenshots captured in headless Chromium (`?shot=` scenes): title, flight, surface, mission complete.
- `vendor/makefun-game.ts` — make.fun dossier library, vendored unchanged from the kit.

## Verification (2026-12-05)

- `node main.ts --self-test`: **ALL PASS** — determinism (seed 99, 600 steps), bot wins on seeds 1, 2, 3, 7, 42 (full survey in 72–77 s game time, 20/20 nodes, probe recovered), invariants hold, all four shot states stage correctly.
- Live browser play test (headless Chromium): title → Enter starts, thrust burns fuel, steering works, pause/resume and mute toggle work, no console/page errors.
- Screenshots: 4 real frames, all ≤ 256 KiB (1-title 221 KiB PNG, 2-flight 51 KiB JPEG, 3-surface 67 KiB PNG, 4-complete 103 KiB PNG).
- Hand-in build: `MAKEFUN_OUTPUT_DIR=out node main.ts` writes `out/dossier.json` with no refusals (see SELFCHECK.md).
