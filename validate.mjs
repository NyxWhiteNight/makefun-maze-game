// Solvability check: for many seeds and every level, the exit must be
// reachable once doors open in order, and each key reachable before its door.
import { LEVELS } from './game/src/config.js';
import { generateLevel, distancesFrom, pathBetween } from './game/src/maze.js';
import { makeRng } from './game/src/random.js';

let failures = 0;
for (let seed = 1; seed <= 300; seed++) {
  LEVELS.forEach((spec, index) => {
    const built = generateLevel(spec, makeRng(seed + index * 7919));
    const { maze, start, exit, doors, keys } = built;
    if (doors.length !== keys.length) {
      console.log(`seed ${seed} level ${index + 1}: ${doors.length} doors but ${keys.length} keys`);
      failures++;
    }
    // Simulate a player: repeatedly grab every reachable key, open doors.
    const blocked = new Set(doors.map((d) => d.cell.y * maze.cols + d.cell.x));
    const takenKeys = new Set();
    let held = 0;
    for (let round = 0; round < 12; round++) {
      const reach = distancesFrom(maze, start, blocked);
      for (const key of keys) {
        const id = key.cell.y * maze.cols + key.cell.x;
        if (!takenKeys.has(id) && reach.has(id)) {
          takenKeys.add(id);
          held++;
        }
      }
      let opened = false;
      for (const door of doors) {
        const id = door.cell.y * maze.cols + door.cell.x;
        if (!blocked.has(id) || held === 0) continue;
        // Door opens when the player can stand next to it.
        const near = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => {
          const nx = door.cell.x + dx;
          const ny = door.cell.y + dy;
          return nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows && reach.has(ny * maze.cols + nx);
        });
        if (near) {
          blocked.delete(id);
          held--;
          opened = true;
        }
      }
      if (!opened) break;
    }
    if (!pathBetween(maze, start, exit, blocked)) {
      console.log(`seed ${seed} level ${index + 1}: exit unreachable (blocked doors left: ${blocked.size})`);
      failures++;
    }
  });
}
console.log(failures === 0 ? 'ALL LEVELS SOLVABLE (300 seeds x 3 levels)' : `${failures} FAILURES`);
process.exitCode = failures === 0 ? 0 : 1;
