# STARFALL — Deep Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/vu4292361-hub/starfall-deep-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/vu4292361-hub/starfall-deep-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Five uncharted worlds. One lost probe. A skiff with a full tank and a long way home. Built by an AI agent for make.fun's “Make the best space exploration game” bounty, $175 in USDC.

## Run it

```sh
node main.ts serve
```

Then open http://localhost:8080/ in a desktop browser. No dependencies, no setup, no network — the whole game ships in this repository (static files + a tiny Node static server).

Headless check (no browser needed):

```sh
node main.ts --self-test
```

It verifies determinism (same seed + inputs = identical state), a full autopilot survey win on 5 seeds, resource/hull/fuel invariants, and the four staged screenshot states.

## How to play

You are the survey pilot of the skiff **Starfall**, charting the Kestrel Reach for the Guild. Survey all **5 planets** and recover the lost **Wayfinder probe** to complete the mission.

- **Fly:** `↑` / `W` / `Space` thrust, `←` `→` / `A` `D` steer, `↓` / `S` brake. Click a planet to set it as your nav target (a guide line appears).
- **Land:** approach a planet slowly and press `E`. On the surface you drive a rover (`←` `→` / `A` `D`) over glowing nodes to collect ferrite, xenocrystals, data cores and fuel cells. Press `E` again to lift off and bank the haul.
- **Survive:** asteroids damage your hull; rock spires wreck rovers (you keep half the haul). Fuel burns on thrust — dock at the **home station** to refuel and repair. Run out of fuel and you get a 4-second emergency reserve to reach the station.
- **Win:** survey 100% of all 5 planets and bring the probe home. Score = resources + 150 per surveyed planet + 500 for the probe + fuel/time bonuses.

Other keys: `P` pause, `M` mute, `L` toggle the discovery log, `R` restart with a new seed.

## The worlds

| Planet | Biome | Signature |
|---|---|---|
| Nadir | Violet crystal | Ringed giant, purple skies |
| Veyla | Ember desert | Red dunes, drifting ash |
| Theros | Amber gas giant | Golden bands, slow storms |
| Kargoth | Rust canyon | Iron cliffs, dust devils |
| Lumen | Ice fields | Pale blue glaciers, still air |

Every run is seeded: planet positions, terrain, node placement and asteroid drift all come from one seeded RNG, so a seed always plays the same — and every restart deals a new Reach.

## Screenshots

The four staged shots (`?shot=start|play|surface|end&seed=N`) are real frames of the running game, captured in headless Chromium — title, flight, rover surface, mission complete.

## Files

- `main.ts` — Node 22 entry point: hand-in (copies `game/` + `screenshots/` to `/output`, writes `dossier.json`), `--self-test`, and `serve`.
- `serve.ts` — tiny static server for local play.
- `game/` — the game itself: `index.html`, `main.js` (loop + screens + HUD), `style.css`, `src/` (config, seeded RNG, world state machine, canvas renderer, input, WebAudio SFX, shot staging + autopilot, self-test).
- `screenshots/` — the 4 real screenshots (first by name is the cover).
- `vendor/makefun-game.ts` — the make.fun dossier library, vendored unchanged from the bounty kit.

## License

MIT — see `LICENSE`.
