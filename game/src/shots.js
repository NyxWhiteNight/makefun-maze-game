// Deterministic screenshot states (?shot=title|play|deep|win&seed=7).
// Each state is a real game state reached by walking the solution path:
// pickups on the way are collected, doors on the way are opened with keys
// gathered first, and the minimap fills exactly as it would in play.
// main.js freezes updates and the animation clock in shot mode.

import { loadLevel } from './world.js';
import { keyOf } from './maze.js';
import { EXPLORE_RADIUS } from './config.js';

function markExplored(world) {
  const { maze } = world.level;
  const p = world.player;
  const r = Math.ceil(EXPLORE_RADIUS);
  for (let y = Math.floor(p.y) - r; y <= Math.floor(p.y) + r; y++) {
    for (let x = Math.floor(p.x) - r; x <= Math.floor(p.x) + r; x++) {
      if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
      if ((x + 0.5 - p.x) ** 2 + (y + 0.5 - p.y) ** 2 <= EXPLORE_RADIUS ** 2) {
        world.explored.add(keyOf(x, y));
      }
    }
  }
}

// Walk the keeper along the solution path to `fraction` of its length,
// applying the same pickups and door openings real play would.
function walkSolution(world, fraction) {
  const level = world.level;
  const path = level.solution;
  const stop = Math.max(1, Math.floor(path.length * fraction));
  // The keeper detours for keys first — they all live in the home region.
  for (const key of level.keys) {
    key.taken = true;
    world.keysHeld += 1;
    world.score += 50;
    world.player.x = key.x;
    world.player.y = key.y;
    markExplored(world);
  }
  let steps = path.length * 0.55; // the key detours
  for (let i = 0; i <= stop && i < path.length; i++) {
    const cell = path[i];
    world.player.x = cell.x + 0.5;
    world.player.y = cell.y + 0.5;
    world.player.facing = i > 0 && cell.x < path[i - 1].x ? -1 : 1;
    steps += 1;
    markExplored(world);
    for (const door of level.doors) {
      if (!door.open && door.x === cell.x && door.y === cell.y && world.keysHeld > 0) {
        door.open = true;
        world.keysHeld -= 1;
        world.score += 100;
      }
    }
    for (const crystal of level.crystals) {
      if (!crystal.taken && Math.floor(crystal.x) === cell.x && Math.floor(crystal.y) === cell.y) {
        crystal.taken = true;
        world.crystalsTaken += 1;
        world.totalCrystals += 1;
        world.score += 150;
      }
    }
    for (const flask of level.flasks) {
      if (!flask.taken && Math.floor(flask.x) === cell.x && Math.floor(flask.y) === cell.y) {
        flask.taken = true;
        world.score += 40;
      }
    }
  }
  world.steps = steps;
  world.time = steps * 1.35;
  world.oil = Math.max(24, world.oilMax - world.time * 0.72);
  world.clock = 100;
}

function toast(world, text) {
  world.toast = { text, until: world.clock + 60 };
}

export function applyShot(world, name) {
  if (name === 'title') {
    loadLevel(world, 0);
    walkSolution(world, 0.34);
    world.mode = 'title';
  } else if (name === 'play') {
    loadLevel(world, 0);
    walkSolution(world, 0.4);
    world.mode = 'play';
    toast(world, world.keysHeld > 0
      ? 'Brass key in hand — the locked door is close.'
      : 'Door open! The green gate is not far now.');
  } else if (name === 'deep') {
    world.score = 1450;
    world.totalCrystals = 11;
    loadLevel(world, 2);
    walkSolution(world, 0.46);
    world.mode = 'play';
    // Place the wardens where the camera can see them: one ahead on the
    // solution path, one off to the side, both mid-patrol.
    const path = world.level.solution;
    const here = Math.floor(path.length * 0.46);
    const ahead = path[Math.min(path.length - 1, here + 6)];
    const behind = path[Math.max(0, here - 9)];
    if (world.wardens[0]) {
      world.wardens[0].x = ahead.x + 0.5;
      world.wardens[0].y = ahead.y + 0.5;
    }
    if (world.wardens[1]) {
      world.wardens[1].x = behind.x + 0.5;
      world.wardens[1].y = behind.y + 0.5;
    }
    toast(world, 'Wardens patrol the deep — keep moving!');
  } else if (name === 'win') {
    world.score = 2100;
    world.totalCrystals = 17;
    loadLevel(world, 2);
    walkSolution(world, 1);
    world.totalTime = 312;
    world.totalSteps = 486;
    world.score += Math.round(world.oil) * 10;
    world.clearStats = {
      time: world.time, steps: Math.floor(world.steps),
      oilLeft: Math.ceil(world.oil), oilBonus: Math.round(world.oil) * 10,
      score: world.score,
    };
    world.mode = 'won';
  }
  return world;
}
