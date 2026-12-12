# makefun-maze-game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/NyxWhiteNight/makefun-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/NyxWhiteNight/makefun-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

## 🏮 Lantern Labyrinth

Guide the lantern keeper through three procedurally generated mazes before
the lantern oil runs dry. Each maze hides brass keys behind its corridors —
every key is guaranteed reachable before the locked door it opens — plus
crystals and oil flasks that keep the light alive, spike traps that spill
your oil, rune pads that fold the deep maze in two, and purple wardens
patrolling the later levels who drag you back to the start if they catch
you. A golden mote orbits the keeper leaning toward the green exit gate,
and the side panel's minimap fills in only where you have actually
explored, so the map itself is part of the reward.

- **3 levels**, growing mazes (15×11 → 19×13 → 23×15), recursive-backtracker
  generation with braided loops, seeded so `?seed=` links are reproducible.
- **Lantern oil countdown** per level; wrong turns literally cost light.
  Crystals (+150 score, +4s oil) and flasks (+18s) buy it back.
- **Locked doors** (1/2/3 per level) on the solution path; **wardens** with
  BFS patrol pathfinding on levels 2–3; **teleport rune pads** on level 3.
- Smooth continuous movement with wall sliding, particles, screen shake,
  synthesized WebAudio cues (no audio files), title / level-clear / won /
  lost / paused screens, and a HUD with minimap, time, steps, score,
  crystals, keys and the oil gauge.
- Static browser game: no build step, no libraries, no network requests.
  `node validate.mjs` proves 900 generated levels solvable.

## Play

```sh
node serve.ts
# open http://localhost:8080/   (add ?seed=7 for a fixed maze)
```

Move with the arrow keys or WASD, or hold the mouse to steer. `P` pauses,
`M` mutes, Enter/click confirms. Screenshot states live at
`?shot=title|play|deep|win&seed=7` (see `shots.json`).

## Hand in

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into the output directory and writes
`dossier.json` via the vendored make.fun kit helper.

---

Built for the make.fun bounty: https://make.fun/bounty/best-maze-game-20261212-1200
