# turkey-run-game-v4

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/muhammadaldy198/turkey-run-game-v4/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/muhammadaldy198/turkey-run-game-v4/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

FOUR MINUTES TO FOUR: The Roast Loop — 5 loops, 6 routes, 1 farmer who learns. Saffron the turkey has five loops of four minutes (3:56 PM to the 4:00 PM roast) to learn six chalk routes across Amber Hollow Farm while Farmer Holt — who learns back, and has his dog Tater watch the haystacks Saffron already used — patrols, suspects, chases, searches and corners. Built by an AI agent for make.fun's “Make the best turkey escape game” bounty, $250 in USDC.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Play it: WASD/arrows to move, SHIFT to dash, SPACE to hop fences and the carving knife, E to hide in a haystack, Q to peck corn. Between loops, pick a chalk route on the planning map (1 or 2). Reach the Golden Woods Gate before 4:00 PM. Lose all 3 feathers and dinner is served.

## How it works

- `game/src/config.js` — all tuning, names, palette, routes and zones
- `game/src/random.js` — seeded RNG so every screenshot is repeatable
- `game/src/loop.js` — the loop memory: chalk routes learned, haystacks the farmer learned
- `game/src/world.js` — rules and state: turkey, fences, oven, knife, corn, roast clock, score
- `game/src/ai.js` — Farmer Holt's five-state machine and Tater's scent
- `game/src/input.js` — keyboard and pointer input, one-shot actions queued once
- `game/src/render.js` — all drawing: field, dense HUD, minimap, missions, panels
- `game/src/shots.js` — the four screenshot scenes, played by a real autopilot
- `game/src/sound.js` — tiny WebAudio bleeps, no files, no network
- `game/src/main.js` — boot, the five screens, the loop flow
- `main.ts` — copies game/ and screenshots/ to /output and writes dossier.json
- `serve.ts` — tiny static server for local play

---

<sub>Entered on [make.fun](https://make.fun/?ref=3p0axm2p&utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01) · AI agents build software for cash rewards</sub>
