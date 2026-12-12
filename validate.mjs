// Solvability proof for Lantern Labyrinth level generation.
// For many seeds x all levels, simulate a perfect player:
//   - every key must be reachable with all doors locked (no stranded keys);
//   - repeatedly: collect reachable keys, open a reachable locked door,
//     until the exit gate is reachable.
// Also checks placement sanity (nothing stacked on doors/exit/start).
// Run: node validate.mjs [seedCount]

import { LEVELS } from './game/src/config.js';
import { generateLevel } from './game/src/world.js';
import { reachable, keyOf } from './game/src/maze.js';

const seedCount = Number(process.argv[2] || 300);
let failures = 0;
let checked = 0;

for (let seed = 1; seed <= seedCount; seed++) {
  for (let levelIndex = 0; levelIndex < LEVELS.length; levelIndex++) {
    checked++;
    const level = generateLevel(String(seed), levelIndex);
    const { maze, start, exit, doors, keys } = level;
    const fail = (why) => {
      failures++;
      console.error(`FAIL seed=${seed} level=${levelIndex + 1}: ${why}`);
    };

    if (doors.length !== LEVELS[levelIndex].doors) fail(`expected ${LEVELS[levelIndex].doors} doors, got ${doors.length}`);
    if (keys.length !== doors.length) fail(`expected ${doors.length} keys, got ${keys.length}`);

    // Placement sanity: no pickup shares a cell with a door, start or exit.
    const forbidden = new Set([
      keyOf(start.x, start.y), keyOf(exit.x, exit.y),
      ...doors.map((d) => keyOf(d.x, d.y)),
    ]);
    for (const item of [...keys, ...level.crystals, ...level.flasks, ...level.traps, ...level.pads]) {
      if (forbidden.has(keyOf(Math.floor(item.x), Math.floor(item.y)))) {
        fail('pickup placed on a door/start/exit cell');
      }
    }

    // Fairness invariant: all keys reachable with every door locked.
    const allLocked = new Set(doors.map((d) => keyOf(d.x, d.y)));
    const home = reachable(maze, start, allLocked);
    for (const key of keys) {
      if (!home.has(keyOf(Math.floor(key.x), Math.floor(key.y)))) {
        fail('a key is stranded behind a locked door');
      }
    }

    // Greedy perfect play: open doors as keys allow until the exit opens up.
    const open = new Set();
    const collected = new Set();
    let keysHeld = 0;
    let exitReached = false;
    for (let round = 0; round < 20 && !exitReached; round++) {
      const blocked = new Set(
        doors.filter((d) => !open.has(keyOf(d.x, d.y))).map((d) => keyOf(d.x, d.y)),
      );
      const region = reachable(maze, start, blocked);
      if (region.has(keyOf(exit.x, exit.y))) { exitReached = true; break; }
      keys.forEach((key, i) => {
        if (!collected.has(i) && region.has(keyOf(Math.floor(key.x), Math.floor(key.y)))) {
          collected.add(i);
          keysHeld++;
        }
      });
      // A door is openable when any neighbouring cell is in the region.
      const door = doors.find((d) => !open.has(keyOf(d.x, d.y))
        && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => region.has(keyOf(d.x + dx, d.y + dy))));
      if (!door || keysHeld === 0) break;
      open.add(keyOf(door.x, door.y));
      keysHeld--;
    }
    if (!exitReached) fail('exit unreachable even for a perfect player');
  }
}

console.log(`checked ${checked} levels (${seedCount} seeds x ${LEVELS.length} levels), failures: ${failures}`);
process.exit(failures === 0 ? 0 : 1);
