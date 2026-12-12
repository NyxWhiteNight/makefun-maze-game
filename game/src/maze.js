// Maze generation: recursive backtracker, a little braiding for loops,
// then keys, doors, crystals, traps and oil placed against the solution path.
import { shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[y * maze.cols + x];
}

function carvePassages(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const maze = { cols, rows, cells };
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: cellAt(maze, current.x + d.dx, current.y + d.dy) }))
      .filter((o) => o.next && !o.next.visited);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { d, next } = options[Math.floor(rng() * options.length)];
    current.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  return maze;
}

function braidLoops(maze, rng, fraction) {
  // Knock down a few interior walls so wrong turns can loop back instead of dead-ending.
  for (const cell of maze.cells) {
    if (rng() > fraction) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall] && cellAt(maze, cell.x + d.dx, cell.y + d.dy));
    if (closed.length === 0) continue;
    const d = closed[Math.floor(rng() * closed.length)];
    cell.walls[d.wall] = false;
    cellAt(maze, cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
  }
}

// Breadth-first distances over open passages; blocked cells (locked doors) are skipped.
export function distancesFrom(maze, start, blocked) {
  const dist = new Map();
  const queue = [start];
  dist.set(start.y * maze.cols + start.x, 0);
  while (queue.length > 0) {
    const cell = queue.shift();
    const d0 = dist.get(cell.y * maze.cols + cell.x);
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const next = cellAt(maze, cell.x + d.dx, cell.y + d.dy);
      if (!next || dist.has(next.y * maze.cols + next.x)) continue;
      if (blocked && blocked.has(next.y * maze.cols + next.x)) continue;
      dist.set(next.y * maze.cols + next.x, d0 + 1);
      queue.push(next);
    }
  }
  return dist;
}

export function pathBetween(maze, start, goal, blocked) {
  const dist = distancesFrom(maze, goal, blocked);
  if (!dist.has(start.y * maze.cols + start.x)) return null;
  const path = [start];
  let current = start;
  while (current !== goal) {
    const d0 = dist.get(current.y * maze.cols + current.x);
    const step = DIRS
      .filter((d) => !current.walls[d.wall])
      .map((d) => cellAt(maze, current.x + d.dx, current.y + d.dy))
      .find((next) => next && dist.get(next.y * maze.cols + next.x) === d0 - 1);
    if (!step) return null;
    path.push(step);
    current = step;
  }
  return path;
}

function farthestCell(maze, dist) {
  let best = maze.cells[0];
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist.get(cell.y * maze.cols + cell.x) ?? -1;
    if (d > bestDist) {
      bestDist = d;
      best = cell;
    }
  }
  return best;
}

export function generateLevel(spec, rng) {
  const maze = carvePassages(spec.cols, spec.rows, rng);
  braidLoops(maze, rng, spec.braid);
  const start = cellAt(maze, 0, spec.rows - 1);
  const exit = farthestCell(maze, distancesFrom(maze, start));
  const solution = pathBetween(maze, start, exit) || [start, exit];
  const taken = new Set([start, exit].map((c) => c.y * maze.cols + c.x));
  const claim = (cell) => taken.add(cell.y * maze.cols + cell.x);
  const free = (cell) => !taken.has(cell.y * maze.cols + cell.x);

  // Doors sit on the solution path. Every key hides in the region reachable
  // with all doors still locked, so a later door can never strand a key and
  // the exit always opens once the keys are gathered.
  const doors = [];
  const keys = [];
  const blocked = new Set();
  for (let i = 0; i < spec.keys; i++) {
    const at = Math.floor(solution.length * (0.35 + 0.55 * (i / Math.max(1, spec.keys))));
    let doorCell = solution[Math.min(solution.length - 2, Math.max(2, at))];
    while (doorCell && !free(doorCell)) doorCell = solution[solution.indexOf(doorCell) + 1];
    if (!doorCell || doorCell === exit) break;
    claim(doorCell);
    doors.push({ cell: doorCell, open: false });
    blocked.add(doorCell.y * maze.cols + doorCell.x);
  }
  const reach = distancesFrom(maze, start, blocked);
  for (let i = 0; i < doors.length; i++) {
    let keySpots = maze.cells.filter(
      (c) => free(c) && reach.has(c.y * maze.cols + c.x) && reach.get(c.y * maze.cols + c.x) > 3,
    );
    if (keySpots.length === 0) {
      keySpots = maze.cells.filter((c) => free(c) && reach.has(c.y * maze.cols + c.x));
    }
    if (keySpots.length === 0) break;
    const keyCell = keySpots[Math.floor(rng() * keySpots.length)];
    claim(keyCell);
    keys.push({ cell: keyCell, taken: false });
  }
  while (doors.length > keys.length) {
    // Fewer hiding places than doors: drop the extra door, never lock the exit away.
    const extra = doors.pop();
    blocked.delete(extra.cell.y * maze.cols + extra.cell.x);
    taken.delete(extra.cell.y * maze.cols + extra.cell.x);
  }

  const scatter = (count) => {
    const spots = shuffle(rng, maze.cells.filter(free));
    const chosen = spots.slice(0, count);
    chosen.forEach(claim);
    return chosen;
  };
  const crystals = scatter(spec.crystals).map((cell) => ({ cell, taken: false }));
  const traps = scatter(spec.traps).map((cell) => ({ cell, sprung: false }));
  const flasks = scatter(spec.oilFlasks).map((cell) => ({ cell, taken: false }));

  let pads = [];
  if (spec.pads > 0) {
    const pair = scatter(2);
    if (pair.length === 2) pads = pair.map((cell) => ({ cell }));
  }

  return { maze, start, exit, solution, doors, keys, crystals, traps, flasks, pads };
}
