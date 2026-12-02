# makefun-arcade-game-r2

[![make.fun competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![make.fun rank](https://make.fun/badge/best-arcade-game-20261201-2000/JackEasons/makefun-arcade-game-r2/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![make.fun reward](https://make.fun/badge/best-arcade-game-20261201-2000/JackEasons/makefun-arcade-game-r2/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**EMBERCORE** is a one-screen arcade defence game. You pilot a lantern-ship around the Ember Core — the last fire in the void — while waves of geometric void-shapes converge on it from every edge. Fly with WASD or the arrow keys, aim with the mouse, and hold click (or space) to fire. Every shape that reaches the core burns its integrity down, and every shape that hits your ship costs one of your three ships; lose either and the run ends. Chain kills without taking damage to raise the score multiplier up to ×8, and gather the embers dropped by shattered shapes — they extend your combo and, five at a time, mend the core. Shattered brutes, splitters and every fourteenth kill drop lettered power-up orbs: **S** triples your streams, **R** doubles your fire rate, **O** wraps the ship in a shield that absorbs one hit, and **N** fires a NOVA shockwave that shatters shapes and burns away enemy bullets around your ship. The waves escalate through six enemy types — fast mites, sine-strafing weavers, armoured brutes, darters that telegraph a dash before lunging, splitters that burst into three mites, and stingers that hold a firing ring around the core and shoot it from range — and every fifth wave the **Warden of the Void**, a giant octagonal siege engine, takes up orbit around the core, ringing the arena with radial bullet bursts, fanning aimed shots at your ship and summoning mites until you shatter it for 5,000 points times your multiplier; below a third of its health it enrages into a second phase of twin spiral bullet arms and splitter summons. Instant restart with R keeps the loop tight.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game is plain static files under `game/` (canvas, ES modules, WebAudio synths — no build step and no network requests). `main.ts` hands the game in by copying `game/` and `screenshots/` to the output directory and writing `dossier.json`; outside the grader, `MAKEFUN_OUTPUT_DIR` stands in for `/output`.

Built for the [make.fun best-arcade-game bounty](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000). New to make.fun? Start here: https://make.fun/?ref=gbg9q3ye&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000
