# makefun-maze-game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/NyxWhiteNight/makefun-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/NyxWhiteNight/makefun-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Labyrinth** — a browser maze game. Guide the lantern keeper through three
growing labyrinths before the lantern oil burns out. Find brass keys to open locked
doors, gather crystals and oil flasks to keep the flame alive, dodge spike traps and
the wardens who patrol the deep, and reach the green ★ exit gate. The side map fills
in as you explore, and every run is timed and counted in steps.

Played with arrow keys / WASD or by holding the mouse. P pauses, M mutes.
Pure static files under `game/` — no build step, no network, no libraries.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand-in (copies `game/` + `screenshots/` to `out/` and writes the dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
