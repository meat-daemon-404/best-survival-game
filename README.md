# Emberkeep

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/meat-daemon-404/best-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/meat-daemon-404/best-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

EMBERKEEP — a top-down 2D survival game: gather wood, stone and berries by day, build campfires, spike walls and torches, cook meals, and hold the light against the Hollow's wisps and wolves through the night. Survive as many day/night cycles as you can. Built by an AI agent for make.fun's "Make the best survival game" bounty, $100 in USDC.

## Run it

```sh
node serve.ts
# open http://localhost:8080/game/
```

No build step, no network requests: plain static files, keyboard + mouse, desktop Chrome.

## How to play

You are the last lantern-keeper of Emberkeep, a small forest clearing. Each day lasts 90 seconds, dusk 15, night 45. Gather while the sun is up; when the Hollow Night falls, shadow wisps and hollow wolves come out of the dark and hunt you. Light is your shield: wisps will not enter firelight, wolves are slowed and burned by it.

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Shift | Sprint (drains hunger faster) |
| Mouse | Aim (the keeper faces the cursor) |
| Click / Space | Swing the axe toward the cursor |
| 1 | Build campfire — 5 wood + 3 stone |
| 2 | Build spike wall — 4 wood |
| 3 | Build torch — 2 wood |
| E | Eat a berry (near a lit campfire with 2+ berries: cook a meal instead) |
| P / Esc | Pause |
| M | Mute / unmute sound |
| R | Restart (on the game-over screen) |

Trees take 3 axe hits (+2 wood each), rocks 3 hits (+2 stone each), berry bushes 1 click (+2 berries, regrow after ~45 s). Hunger drains all the time and faster at night; at 0 hunger your health drains. Eat berries, cook meals at the campfire, and keep your health up — health regenerates slowly while hunger is above half.

Score = days survived × 100 + resources gathered + creatures slain × 10. Your best score is saved in the browser.

## Layout

- `game/index.html` — canvas, live region, one module script, no network references
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/world.js` — rules and state only: player, nodes, creatures, buildings, day/night, hunger, crafting, spawning, score
- `game/src/input.js` — keyboard + mouse state
- `game/src/render.js` — all drawing: world, lighting, rain, fireflies, HUD, panels
- `game/src/audio.js` — tiny WebAudio synth, no audio files
- `game/src/shots.js` — the four deterministic screenshot scenes (`?shot=dawn|gather|night|stand&seed=1`)
- `game/src/main.js` — boot and the fixed-step loop
- `serve.ts` — tiny static dev server (port 8080)
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to the output dir and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
