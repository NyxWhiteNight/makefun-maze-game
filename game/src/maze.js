// Maze generation (recursive backtracker + light braiding) and BFS
// pathfinding over the cell graph. Pure data, no DOM — the validator
// imports this module directly under Node.
//
// A cell is { x, y, walls: [north, east, south, west] } where a true wall
// blocks movement across that edge. Walls are always mirrored on the
// neighbour, so either side can be consulted.

export const DIRS = [
  { dx: 0, dy: -1, wall: 0, opposite: 2 }, // north
  { dx: 1, dy: 0, wall: 1, opposite: 3 }, // east
  { dx: 0, dy: 1, wall: 2, opposite: 0 }, // south
  { dx: -1, dy: 0, wall: 3, opposite: 1 }, // west
];

export const keyOf = (x, y) => x + ',' + y;

export function generateMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true] });
    }
  }
  const at = (x, y) => cells[y * cols + x];
  const visited = new Set([keyOf(0, 0)]);
  const stack = [at(0, 0)];

  // Iterative recursive backtracker: carve a spanning tree of corridors.
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited.has(keyOf(nx, ny))) options.push({ dir, cell: at(nx, ny) });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, cell } = rng.pick(options);
    current.walls[dir.wall] = false;
    cell.walls[dir.opposite] = false;
    visited.add(keyOf(cell.x, cell.y));
    stack.push(cell);
  }

  // Braiding: knock through a few dead-end walls so the maze has loops.
  // Loops make chases fair (you can circle a warden) and wrong turns less
  // punishing, while most of the maze stays a tree.
  for (const cell of cells) {
    const open = cell.walls.filter((w) => !w).length;
    if (open !== 1 || rng.next() > 0.35) continue;
    const walled = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return cell.walls[dir.wall] && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
    });
    if (walled.length === 0) continue;
    const dir = rng.pick(walled);
    cell.walls[dir.wall] = false;
    at(cell.x + dir.dx, cell.y + dir.dy).walls[dir.opposite] = false;
  }

  return { cols, rows, cells, at };
}

// Cells reachable from `start` without crossing a wall or entering a
// blocked cell (a locked door). Returns a Map key -> distance in cells.
export function reachable(maze, start, blocked = new Set()) {
  const dist = new Map([[keyOf(start.x, start.y), 0]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist.get(keyOf(cell.x, cell.y));
    for (const dir of DIRS) {
      if (cell.walls[dir.wall]) continue;
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      const k = keyOf(nx, ny);
      if (dist.has(k) || blocked.has(k)) continue;
      dist.set(k, d + 1);
      queue.push(maze.at(nx, ny));
    }
  }
  return dist;
}

// Shortest cell path from start to goal (inclusive), or null when the goal
// cannot be reached. Blocked cells are treated as solid.
export function bfsPath(maze, start, goal, blocked = new Set()) {
  const startKey = keyOf(start.x, start.y);
  const goalKey = keyOf(goal.x, goal.y);
  if (blocked.has(goalKey)) return null;
  const cameFrom = new Map([[startKey, null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (keyOf(cell.x, cell.y) === goalKey) break;
    for (const dir of DIRS) {
      if (cell.walls[dir.wall]) continue;
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      const k = keyOf(nx, ny);
      if (cameFrom.has(k) || blocked.has(k)) continue;
      cameFrom.set(k, cell);
      queue.push(maze.at(nx, ny));
    }
  }
  if (!cameFrom.has(goalKey)) return null;
  const path = [];
  let cursor = maze.at(goal.x, goal.y);
  while (cursor) {
    path.push(cursor);
    cursor = cameFrom.get(keyOf(cursor.x, cursor.y));
  }
  return path.reverse();
}

// The cell farthest (by corridor distance) from `start` — where the exit
// gate goes, so every level asks for a real journey across the maze.
export function farthestCell(maze, start) {
  const dist = reachable(maze, start);
  let best = start;
  let bestDist = -1;
  for (const [k, d] of dist) {
    if (d > bestDist) {
      bestDist = d;
      const [x, y] = k.split(',').map(Number);
      best = maze.at(x, y);
    }
  }
  return best;
}
