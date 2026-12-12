# Lantern Depths

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/owlvans/best-maze-game-20261212-1200/rank.svg)](https://make.fun/c/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/owlvans/best-maze-game-20261212-1200/reward.svg)](https://make.fun/c/best-maze-game-20261212-1200)

A top-down maze explorer played by lantern light. Chart each seeded depth
as you explore, spend brass keys on locked doors, gather embers to keep
the oil burning, dodge hunting wisps and spike traps, and reach the teal
EXIT portal. Every run is timed, stepped and scored; six depths grow
larger and darker, then the Endless Deep continues.

Play locally: `node serve.ts`, then open http://localhost:8080.
Controls: WASD/arrows or click a corridor to walk there, C chalk-marks a
junction, Shift hurries (and burns oil faster), P pause, H help, M mute.

Source layout: `game/src/maze-gen.js` (seeded generation, provably
solvable key/door placement), `lantern.js` (fog of war), `minimap.js`
(the chart that fills as you go), `player.js`, `wisps.js`, `render.js`,
`hud.js`, `audio.js` (synthesised sound, no assets), `levels.js`,
`main.js` (state and loop).
