// Game state and rules: level construction, movement with wall sliding,
// pickups, locked doors, traps, rune pads, wardens and the lantern clock.
// No DOM here — main.js feeds input in and render.js draws the result,
// which also lets validate.mjs prove every generated level is solvable.

import {
  LEVELS, PLAYER_RADIUS, PLAYER_SPEED, WARDEN_SPEED, EXPLORE_RADIUS,
  SCORE_CRYSTAL, SCORE_KEY, SCORE_DOOR, SCORE_FLASK,
  OIL_PER_CRYSTAL, OIL_PER_FLASK, OIL_TRAP_PENALTY, OIL_WARDEN_PENALTY,
  LOW_OIL_AT,
} from './config.js';
import { makeRng, hashSeed } from './random.js';
import { generateMaze, bfsPath, reachable, farthestCell, keyOf } from './maze.js';

const centre = (cell) => ({ x: cell.x + 0.5, y: cell.y + 0.5 });
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

// ---------------------------------------------------------------- level gen

// Build one level. The fairness invariant: every brass key sits in the
// region reachable from the start with ALL doors still locked, so a key
// can never be stranded behind the door it is meant to open.
export function generateLevel(seed, levelIndex) {
  const spec = LEVELS[levelIndex];
  const rng = makeRng(hashSeed(seed + ':level:' + levelIndex));
  const maze = generateMaze(spec.cols, spec.rows, rng);
  const start = maze.at(0, spec.rows - 1);
  const exit = farthestCell(maze, start);
  const solution = bfsPath(maze, start, exit);

  // Doors sit on the solution path, spread along its length.
  const doors = [];
  for (let i = 0; i < spec.doors; i++) {
    const at = Math.floor(((i + 1) / (spec.doors + 1)) * (solution.length - 2)) + 1;
    let cell = solution[Math.min(at, solution.length - 2)];
    while (doors.some((d) => Math.abs(d.x - cell.x) + Math.abs(d.y - cell.y) < 4)) {
      const idx = solution.indexOf(cell);
      if (idx >= solution.length - 2) break;
      cell = solution[idx + 1];
    }
    doors.push({ x: cell.x, y: cell.y, open: false });
  }
  const doorCells = new Set(doors.map((d) => keyOf(d.x, d.y)));
  const homeRegion = reachable(maze, start, doorCells);

  const taken = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y), ...doorCells]);
  const freeCells = (filter) => rng.shuffle(
    maze.cells.filter((c) => !taken.has(keyOf(c.x, c.y)) && filter(c)),
  );
  const claim = (cell) => { taken.add(keyOf(cell.x, cell.y)); return cell; };

  // Keys: inside the home region, preferring cells a walk from the start.
  const keyPool = freeCells((c) => homeRegion.has(keyOf(c.x, c.y)))
    .sort((a, b) => (homeRegion.get(keyOf(b.x, b.y)) || 0) - (homeRegion.get(keyOf(a.x, a.y)) || 0));
  const keys = [];
  for (let i = 0; i < spec.doors && keyPool.length > 0; i++) {
    const pickFrom = keyPool.splice(0, Math.max(1, Math.floor(keyPool.length / 3)));
    keys.push({ ...centre(claim(rng.pick(pickFrom))), taken: false });
  }

  const scatter = (count, filter = () => true) => {
    const pool = freeCells(filter);
    const out = [];
    for (let i = 0; i < count && pool.length > 0; i++) out.push(claim(pool.pop()));
    return out;
  };
  const onSolution = new Set(solution.map((c) => keyOf(c.x, c.y)));
  const crystals = scatter(spec.crystals).map((c) => ({ ...centre(c), taken: false }));
  const flasks = scatter(spec.flasks).map((c) => ({ ...centre(c), taken: false }));
  // Traps favour side corridors, so the obvious route is not a minefield.
  const traps = scatter(spec.traps, (c) => !onSolution.has(keyOf(c.x, c.y)))
    .concat(scatter(0)).map((c) => ({ ...centre(c), sprung: false }));
  while (traps.length < spec.traps) {
    const extra = scatter(1);
    if (extra.length === 0) break;
    traps.push({ ...centre(extra[0]), sprung: false });
  }
  let pads = [];
  if (spec.pads) {
    const spots = scatter(2);
    if (spots.length === 2) pads = spots.map((c) => ({ ...centre(c) }));
  }
  const wardenSpawns = scatter(spec.wardens, (c) => {
    const d = Math.abs(c.x - start.x) + Math.abs(c.y - start.y);
    return d > spec.cols * 0.6;
  });

  return {
    spec, maze, start, exit, solution, doors, keys, crystals, flasks,
    traps, pads, wardenSpawns, rng,
  };
}

// ---------------------------------------------------------------- world

export function createWorld(seed) {
  const world = {
    seed,
    mode: 'title', // title | play | paused | clear | won | lost
    levelIndex: 0,
    score: 0,
    totalTime: 0,
    totalSteps: 0,
    totalCrystals: 0,
    clock: 0,
    events: [], // sound cues drained by main.js
    toast: null,
    shake: 0,
    level: null,
  };
  loadLevel(world, 0, true);
  return world;
}

export function loadLevel(world, levelIndex, fresh = false) {
  const level = generateLevel(world.seed, levelIndex);
  world.levelIndex = levelIndex;
  world.level = level;
  world.player = {
    ...centre(level.start),
    facing: 1, moving: false, stun: 0, invulnerable: 0, padCooldown: 0,
  };
  world.wardens = level.wardenSpawns.map((cell) => ({
    ...centre(cell), path: [], step: 0, repath: 0,
  }));
  world.oil = level.spec.oil;
  world.oilMax = level.spec.oil;
  world.time = 0;
  world.steps = 0;
  world.keysHeld = 0;
  world.crystalsTaken = 0;
  world.explored = new Set();
  world.particles = [];
  world.lowOilWarned = false;
  world.lockedHintAt = -10;
  world.levelStartScore = world.score;
  world.clearStats = null;
  if (fresh) world.mode = 'title';
  markExplored(world);
  return world;
}

function toast(world, text) {
  world.toast = { text, until: world.clock + 3.2 };
}

function burst(world, x, y, colour, count = 14, speed = 1.6) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    world.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.5,
      life: 0.55 + Math.random() * 0.5, age: 0, colour,
      size: 0.035 + Math.random() * 0.05,
    });
  }
}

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

// ------------------------------------------------------------- collision

// Distance from point to segment, for circle-vs-wall tests.
function segmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// Would a circle at (x, y) overlap a wall or a locked door?
function collides(world, x, y) {
  const { maze, doors } = world.level;
  const r = PLAYER_RADIUS;
  if (x < r || y < r || x > maze.cols - r || y > maze.rows - r) return true;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let gy = cy - 1; gy <= cy + 1; gy++) {
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      if (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows) continue;
      const cell = maze.at(gx, gy);
      const [n, e, s, w] = cell.walls;
      if (n && segmentDistance(x, y, gx, gy, gx + 1, gy) < r) return true;
      if (s && segmentDistance(x, y, gx, gy + 1, gx + 1, gy + 1) < r) return true;
      if (w && segmentDistance(x, y, gx, gy, gx, gy + 1) < r) return true;
      if (e && segmentDistance(x, y, gx + 1, gy, gx + 1, gy + 1) < r) return true;
    }
  }
  for (const door of doors) {
    if (door.open) continue;
    const nearX = Math.max(door.x, Math.min(x, door.x + 1));
    const nearY = Math.max(door.y, Math.min(y, door.y + 1));
    if (Math.hypot(x - nearX, y - nearY) < r) return true;
  }
  return false;
}

// ---------------------------------------------------------------- update

export function confirm(world) {
  if (world.mode === 'title') {
    world.mode = 'play';
    toast(world, 'Follow the golden mote — it leans toward the gate.');
    world.events.push('start');
  } else if (world.mode === 'clear') {
    loadLevel(world, world.levelIndex + 1);
    world.mode = 'play';
    toast(world, world.level.spec.objective);
    world.events.push('start');
  } else if (world.mode === 'lost') {
    world.score = world.levelStartScore;
    loadLevel(world, world.levelIndex);
    world.mode = 'play';
    toast(world, 'The lantern is lit again. Same maze, fresh oil.');
    world.events.push('start');
  } else if (world.mode === 'won') {
    world.score = 0;
    world.totalTime = 0;
    world.totalSteps = 0;
    world.totalCrystals = 0;
    loadLevel(world, 0);
    world.mode = 'play';
    world.events.push('start');
  }
}

export function togglePause(world) {
  if (world.mode === 'play') world.mode = 'paused';
  else if (world.mode === 'paused') world.mode = 'play';
}

export function update(world, dt, input) {
  world.clock += dt;
  world.shake = Math.max(0, world.shake - dt * 2.4);
  for (const particle of world.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 2.2 * dt;
  }
  world.particles = world.particles.filter((p) => p.age < p.life);
  if (world.mode !== 'play') return;

  const level = world.level;
  const player = world.player;
  world.time += dt;
  world.oil -= dt;
  if (world.oil <= LOW_OIL_AT && !world.lowOilWarned) {
    world.lowOilWarned = true;
    toast(world, 'The lantern is guttering — find oil or hurry!');
    world.events.push('warn');
  }
  if (world.oil <= 0) {
    world.oil = 0;
    world.mode = 'lost';
    world.events.push('lost');
    return;
  }

  player.stun = Math.max(0, player.stun - dt);
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  player.padCooldown = Math.max(0, player.padCooldown - dt);

  // Movement: resolve each axis separately so the keeper slides along walls.
  let mx = input.x;
  let my = input.y;
  const magnitude = Math.hypot(mx, my);
  if (magnitude > 1) { mx /= magnitude; my /= magnitude; }
  player.moving = magnitude > 0.05 && player.stun === 0;
  if (player.moving) {
    if (Math.abs(mx) > 0.05) player.facing = Math.sign(mx);
    const stepX = mx * PLAYER_SPEED * dt;
    const stepY = my * PLAYER_SPEED * dt;
    const beforeX = player.x;
    const beforeY = player.y;
    if (!collides(world, player.x + stepX, player.y)) player.x += stepX;
    if (!collides(world, player.x, player.y + stepY)) player.y += stepY;
    const travelled = Math.hypot(player.x - beforeX, player.y - beforeY);
    world.steps += travelled;
    if (travelled > 0 && Math.random() < dt * 9) {
      world.particles.push({
        x: player.x, y: player.y + 0.24, vx: -mx * 0.3, vy: 0.25,
        life: 0.4, age: 0, colour: '#ffd98a', size: 0.03,
      });
    }
  }
  markExplored(world);

  collectPickups(world);
  interactDoors(world);
  checkTraps(world);
  checkPads(world);
  updateWardens(world, dt);

  // Reaching the gate ends the level; leftover oil becomes bonus score.
  const gate = centre(level.exit);
  if (dist2(player, gate) < 0.45 ** 2) {
    const oilBonus = Math.round(world.oil) * 10;
    world.score += oilBonus;
    world.totalTime += world.time;
    world.totalSteps += Math.floor(world.steps);
    world.clearStats = {
      time: world.time, steps: Math.floor(world.steps),
      oilLeft: Math.ceil(world.oil), oilBonus, score: world.score,
    };
    burst(world, gate.x, gate.y, '#2fe08a', 42, 2.6);
    burst(world, gate.x, gate.y, '#ffc94d', 24, 1.8);
    world.mode = world.levelIndex >= LEVELS.length - 1 ? 'won' : 'clear';
    world.events.push('win');
  }
}

function collectPickups(world) {
  const { keys, crystals, flasks } = world.level;
  const player = world.player;
  for (const key of keys) {
    if (key.taken || dist2(player, key) > 0.45 ** 2) continue;
    key.taken = true;
    world.keysHeld += 1;
    world.score += SCORE_KEY;
    toast(world, 'Brass key taken. It will open one locked door.');
    burst(world, key.x, key.y, '#ffc94d', 16);
    world.events.push('key');
  }
  for (const crystal of crystals) {
    if (crystal.taken || dist2(player, crystal) > 0.45 ** 2) continue;
    crystal.taken = true;
    world.crystalsTaken += 1;
    world.totalCrystals += 1;
    world.score += SCORE_CRYSTAL;
    world.oil = Math.min(world.oilMax + 30, world.oil + OIL_PER_CRYSTAL);
    toast(world, `Crystal +${SCORE_CRYSTAL} · lantern +${OIL_PER_CRYSTAL}s`);
    burst(world, crystal.x, crystal.y, '#4de3ff', 18);
    world.events.push('crystal');
  }
  for (const flask of flasks) {
    if (flask.taken || dist2(player, flask) > 0.45 ** 2) continue;
    flask.taken = true;
    world.score += SCORE_FLASK;
    world.oil = Math.min(world.oilMax + 30, world.oil + OIL_PER_FLASK);
    toast(world, `Oil flask! Lantern +${OIL_PER_FLASK} seconds.`);
    burst(world, flask.x, flask.y, '#ff9a3d', 16);
    world.events.push('flask');
  }
}

function interactDoors(world) {
  const player = world.player;
  for (const door of world.level.doors) {
    if (door.open) continue;
    const doorCentre = centre(door);
    if (dist2(player, doorCentre) > 1.18 ** 2) continue;
    if (world.keysHeld > 0) {
      door.open = true;
      world.keysHeld -= 1;
      world.score += SCORE_DOOR;
      toast(world, 'The brass key turns. Door open!');
      burst(world, doorCentre.x, doorCentre.y, '#ffc94d', 22, 2);
      world.events.push('door');
    } else if (world.clock - world.lockedHintAt > 3) {
      world.lockedHintAt = world.clock;
      toast(world, 'Locked. A brass key must be hiding in the maze.');
      world.events.push('locked');
    }
  }
}

function checkTraps(world) {
  const player = world.player;
  for (const trap of world.level.traps) {
    if (trap.sprung || dist2(player, trap) > 0.34 ** 2) continue;
    trap.sprung = true;
    world.oil = Math.max(0.01, world.oil - OIL_TRAP_PENALTY);
    player.stun = 0.55;
    world.shake = 1;
    toast(world, `Spike trap! Lantern oil −${OIL_TRAP_PENALTY}s.`);
    burst(world, trap.x, trap.y, '#ff5252', 18, 2.2);
    world.events.push('trap');
  }
}

function checkPads(world) {
  const { pads } = world.level;
  const player = world.player;
  if (pads.length !== 2 || player.padCooldown > 0) return;
  for (let i = 0; i < 2; i++) {
    if (dist2(player, pads[i]) > 0.4 ** 2) continue;
    const other = pads[1 - i];
    burst(world, player.x, player.y, '#c084fc', 20, 2);
    player.x = other.x;
    player.y = other.y;
    player.padCooldown = 1.2;
    markExplored(world);
    burst(world, other.x, other.y, '#c084fc', 20, 2);
    toast(world, 'The rune pad folds the maze in two.');
    world.events.push('pad');
    return;
  }
}

function updateWardens(world, dt) {
  const { maze, doors, rng } = world.level;
  const player = world.player;
  const blocked = new Set(doors.filter((d) => !d.open).map((d) => keyOf(d.x, d.y)));
  for (const warden of world.wardens) {
    warden.repath -= dt;
    if (warden.path.length === 0 || warden.repath <= 0) {
      // Patrol toward a random reachable cell, pathing around locked doors.
      const here = { x: Math.floor(warden.x), y: Math.floor(warden.y) };
      for (let tries = 0; tries < 12; tries++) {
        const goal = { x: rng.int(maze.cols), y: rng.int(maze.rows) };
        const path = bfsPath(maze, here, goal, blocked);
        if (path && path.length > 4) {
          warden.path = path.slice(1).map(centre);
          break;
        }
      }
      warden.repath = 6 + rng.next() * 5;
    }
    const target = warden.path[0];
    if (target) {
      const dx = target.x - warden.x;
      const dy = target.y - warden.y;
      const d = Math.hypot(dx, dy);
      const step = WARDEN_SPEED * dt;
      if (d <= step) {
        warden.x = target.x;
        warden.y = target.y;
        warden.path.shift();
      } else {
        warden.x += (dx / d) * step;
        warden.y += (dy / d) * step;
      }
    }
    if (player.invulnerable === 0 && dist2(player, warden) < 0.48 ** 2) {
      world.oil = Math.max(0.01, world.oil - OIL_WARDEN_PENALTY);
      world.shake = 1;
      burst(world, player.x, player.y, '#8b5cf6', 26, 2.4);
      const home = centre(world.level.start);
      player.x = home.x;
      player.y = home.y;
      player.invulnerable = 2.5;
      markExplored(world);
      toast(world, `A warden caught you! Back to the start, oil −${OIL_WARDEN_PENALTY}s.`);
      world.events.push('warden');
    }
  }
}

// Explored fraction for the HUD, 0..1.
export function exploredFraction(world) {
  const { cols, rows } = world.level.maze;
  return world.explored.size / (cols * rows);
}
