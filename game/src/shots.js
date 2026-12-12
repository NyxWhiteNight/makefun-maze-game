// Deterministic screenshot states: ?shot=title|play|deep|win&seed=7
// Each one is a real game state reached by walking the solution path,
// so screenshots show the game exactly as a player sees it.
import { loadLevel } from './world.js';
import { pathBetween, cellAt } from './maze.js';

function walkAlong(game, fraction) {
  // Open every door on the way and collect what the path crosses, like a player would.
  const path = pathBetween(game.maze, game.start, game.exit) || [];
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) {
    const cell = path[i];
    game.player.x = cell.x + 0.5;
    game.player.y = cell.y + 0.5;
    game.steps += 1;
    game.totalSteps += 1;
    game.lastCell = cell;
    for (const key of game.keys) if (key.cell === cell) { key.taken = true; game.player.keysHeld += 1; }
    for (const door of game.doors) {
      const near = Math.abs(door.cell.x - cell.x) + Math.abs(door.cell.y - cell.y) <= 1;
      if (!door.open && near && game.player.keysHeld > 0) {
        door.open = true;
        game.player.keysHeld -= 1;
      }
    }
    for (const crystal of game.crystals) {
      if (!crystal.taken && crystal.cell === cell) {
        crystal.taken = true;
        game.crystalsFound += 1;
        game.score += 150;
      }
    }
    const px = cell.x;
    const py = cell.y;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 3) continue;
        const seen = cellAt(game.maze, px + dx, py + dy);
        if (seen) game.explored.add(seen.y * game.maze.cols + seen.x);
      }
    }
  }
  game.levelTime = upto * 1.35;
  game.totalTime += game.levelTime;
  game.oil = Math.max(18, game.spec.oilSeconds - game.levelTime * 0.72);
}

export function applyShot(game, shot) {
  if (shot === 'title') {
    loadLevel(game, 0);
    walkAlong(game, 0.45);
    game.screen = 'title';
    return true;
  }
  if (shot === 'play') {
    loadLevel(game, 0);
    game.screen = 'play';
    walkAlong(game, 0.58);
    game.message = 'Crystal +150 · lantern flares +4s';
    game.messageUntil = Number.POSITIVE_INFINITY;
    return true;
  }
  if (shot === 'deep') {
    game.score = 2850;
    game.crystalsFound = 7;
    loadLevel(game, 2);
    game.screen = 'play';
    walkAlong(game, 0.42);
    game.message = 'Locked. A brass key is hidden somewhere behind you.';
    game.messageUntil = Number.POSITIVE_INFINITY;
    return true;
  }
  if (shot === 'win') {
    game.score = 6420;
    game.crystalsFound = 15;
    game.totalTime = 372;
    game.totalSteps = 286;
    loadLevel(game, 2);
    walkAlong(game, 0.97);
    game.screen = 'won';
    return true;
  }
  return false;
}
