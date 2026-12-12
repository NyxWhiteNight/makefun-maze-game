// Game state and rules: movement with wall sliding, lantern oil, keys and
// doors, crystals, traps, teleport pads, wardens, levels, win and lose.
import { LEVELS, TUNING } from './config.js';
import { generateLevel, cellAt, pathBetween, DIRS } from './maze.js';
import { makeRng } from './random.js';

export function createGame(seed) {
  const game = {
    seed,
    screen: 'title', // title | play | levelclear | won | lost | paused
    levelIndex: 0,
    score: 0,
    totalTime: 0,
    totalSteps: 0,
    crystalsFound: 0,
    message: '',
    messageUntil: 0,
    shake: 0,
    particles: [],
    muted: false,
    events: [],
  };
  loadLevel(game, 0);
  return game;
}

export function loadLevel(game, index) {
  const spec = LEVELS[index];
  const rng = makeRng(game.seed + index * 7919);
  const built = generateLevel(spec, rng);
  game.levelIndex = index;
  game.spec = spec;
  game.maze = built.maze;
  game.start = built.start;
  game.exit = built.exit;
  game.doors = built.doors;
  game.keys = built.keys;
  game.crystals = built.crystals;
  game.traps = built.traps;
  game.flasks = built.flasks;
  game.pads = built.pads;
  game.player = {
    x: built.start.x + 0.5,
    y: built.start.y + 0.5,
    facing: 1,
    keysHeld: 0,
    stun: 0,
    padCooldown: 0,
  };
  game.wardens = [];
  for (let i = 0; i < spec.wardens; i++) {
    const cell = built.solution[Math.floor(built.solution.length * (0.55 + 0.2 * i))] || built.exit;
    game.wardens.push({ x: cell.x + 0.5, y: cell.y + 0.5, path: [], repath: i * 1.7, rng: makeRng(game.seed + 31337 + i) });
  }
  game.oil = spec.oilSeconds;
  game.levelTime = 0;
  game.steps = 0;
  game.lastCell = built.start;
  game.explored = new Set();
  markExplored(game);
}

function markExplored(game) {
  // The minimap fills with every cell the lantern light has reached.
  const px = Math.floor(game.player.x);
  const py = Math.floor(game.player.y);
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > 3) continue;
      const cell = cellAt(game.maze, px + dx, py + dy);
      if (cell) game.explored.add(cell.y * game.maze.cols + cell.x);
    }
  }
}

function doorAt(game, x, y) {
  return game.doors.find((d) => !d.open && d.cell.x === x && d.cell.y === y) || null;
}

function blockedCells(game) {
  return new Set(game.doors.filter((d) => !d.open).map((d) => d.cell.y * game.maze.cols + d.cell.x));
}

// Circle-vs-walls: try each axis separately so the keeper slides along walls.
function tryMove(game, dx, dy) {
  const p = game.player;
  const r = TUNING.playerRadius;
  const solid = (x, y) => {
    const cell = cellAt(game.maze, Math.floor(x), Math.floor(y));
    if (!cell) return true;
    if (doorAt(game, cell.x, cell.y)) return true;
    const lx = x - cell.x;
    const ly = y - cell.y;
    if (lx < r && cell.walls.w) return true;
    if (lx > 1 - r && cell.walls.e) return true;
    if (ly < r && cell.walls.n) return true;
    if (ly > 1 - r && cell.walls.s) return true;
    // Corners of neighbouring cells can still bite when hugging a wall end.
    for (const d of DIRS) {
      const n = cellAt(game.maze, cell.x + d.dx, cell.y + d.dy);
      if (!n) continue;
      if (d.wall === 'w' && lx < r && n.walls.e) return true;
      if (d.wall === 'e' && lx > 1 - r && n.walls.w) return true;
      if (d.wall === 'n' && ly < r && n.walls.s) return true;
      if (d.wall === 's' && ly > 1 - r && n.walls.n) return true;
    }
    return false;
  };
  if (!solid(p.x + dx, p.y)) p.x += dx;
  if (!solid(p.x, p.y + dy)) p.y += dy;
}

function say(game, text, now) {
  game.message = text;
  game.messageUntil = now + 2.6;
}

function burst(game, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 1.8;
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.6,
      life: 0.55 + Math.random() * 0.4,
      color,
    });
  }
}

function updateWardens(game, dt, now) {
  const blocked = blockedCells(game);
  for (const warden of game.wardens) {
    warden.repath -= dt;
    if (warden.repath <= 0 || warden.path.length === 0) {
      warden.repath = 3.5;
      const here = cellAt(game.maze, Math.floor(warden.x), Math.floor(warden.y));
      const target = game.maze.cells[Math.floor(warden.rng() * game.maze.cells.length)];
      const path = here && target ? pathBetween(game.maze, here, target, blocked) : null;
      warden.path = path ? path.slice(1) : [];
    }
    const next = warden.path[0];
    if (next) {
      const tx = next.x + 0.5;
      const ty = next.y + 0.5;
      const dx = tx - warden.x;
      const dy = ty - warden.y;
      const dist = Math.hypot(dx, dy);
      const step = TUNING.wardenSpeed * dt;
      if (dist <= step) {
        warden.x = tx;
        warden.y = ty;
        warden.path.shift();
      } else {
        warden.x += (dx / dist) * step;
        warden.y += (dy / dist) * step;
      }
    }
    const caught = Math.hypot(warden.x - game.player.x, warden.y - game.player.y) < 0.55;
    if (caught && game.player.stun <= 0) {
      game.player.x = game.start.x + 0.5;
      game.player.y = game.start.y + 0.5;
      game.player.stun = 1.2;
      game.oil = Math.max(0, game.oil - TUNING.wardenOilCost);
      game.shake = 0.45;
      say(game, `The warden sends you back! -${TUNING.wardenOilCost}s of oil`, now);
      game.events.push('warden');
      burst(game, game.player.x, game.player.y, '#9d4edd', 22);
    }
  }
}

export function updateGame(game, input, dt, now, pointerVector) {
  game.events = [];
  for (const particle of game.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 2.4 * dt;
    particle.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  game.shake = Math.max(0, game.shake - dt);
  if (game.screen !== 'play') return;

  game.levelTime += dt;
  game.totalTime += dt;
  const oilBefore = game.oil;
  game.oil -= dt;
  if (oilBefore > 20 && game.oil <= 20) {
    say(game, 'The lantern sputters — 20 seconds of oil left!', now);
    game.events.push('trap');
  }
  game.player.stun = Math.max(0, game.player.stun - dt);
  game.player.padCooldown = Math.max(0, game.player.padCooldown - dt);
  if (game.oil <= 0) {
    game.oil = 0;
    game.screen = 'lost';
    game.events.push('lost');
    return;
  }

  let vx = input.axisX;
  let vy = input.axisY;
  if (vx === 0 && vy === 0 && pointerVector) {
    vx = pointerVector.x;
    vy = pointerVector.y;
  }
  const length = Math.hypot(vx, vy);
  if (length > 0 && game.player.stun <= 0) {
    const speed = TUNING.playerSpeed * dt;
    tryMove(game, (vx / length) * speed, (vy / length) * speed);
    if (vx !== 0) game.player.facing = vx > 0 ? 1 : -1;
    if (Math.random() < 0.35) {
      game.particles.push({
        x: game.player.x, y: game.player.y + 0.3,
        vx: (Math.random() - 0.5) * 0.4, vy: -0.5 - Math.random() * 0.5,
        life: 0.4, color: '#ffd166',
      });
    }
  }

  const cell = cellAt(game.maze, Math.floor(game.player.x), Math.floor(game.player.y));
  if (cell && cell !== game.lastCell) {
    game.steps += 1;
    game.totalSteps += 1;
    game.lastCell = cell;
  }
  markExplored(game);
  if (!cell) return;

  for (const key of game.keys) {
    if (!key.taken && key.cell === cell) {
      key.taken = true;
      game.player.keysHeld += 1;
      say(game, 'Brass key taken. Find the locked door.', now);
      game.events.push('key');
      burst(game, cell.x + 0.5, cell.y + 0.5, '#ffd60a', 16);
    }
  }
  for (const crystal of game.crystals) {
    if (!crystal.taken && crystal.cell === cell) {
      crystal.taken = true;
      game.crystalsFound += 1;
      game.score += TUNING.crystalScore;
      game.oil += TUNING.crystalOilGain;
      say(game, `Crystal +${TUNING.crystalScore} · lantern flares +${TUNING.crystalOilGain}s`, now);
      game.events.push('crystal');
      burst(game, cell.x + 0.5, cell.y + 0.5, '#4cc9f0', 18);
    }
  }
  for (const flask of game.flasks) {
    if (!flask.taken && flask.cell === cell) {
      flask.taken = true;
      game.oil += TUNING.flaskOilGain;
      say(game, `Oil flask +${TUNING.flaskOilGain}s`, now);
      game.events.push('flask');
      burst(game, cell.x + 0.5, cell.y + 0.5, '#f4a261', 14);
    }
  }
  for (const trap of game.traps) {
    if (!trap.sprung && trap.cell === cell) {
      trap.sprung = true;
      game.oil = Math.max(0, game.oil - TUNING.trapOilCost);
      game.player.stun = 0.55;
      game.shake = 0.35;
      say(game, `Spike trap! -${TUNING.trapOilCost}s of oil`, now);
      game.events.push('trap');
      burst(game, cell.x + 0.5, cell.y + 0.5, '#e63946', 16);
    }
  }
  // Standing next to a locked door with a key opens it.
  for (const door of game.doors) {
    if (door.open) continue;
    const near = Math.abs(door.cell.x - cell.x) + Math.abs(door.cell.y - cell.y) <= 1;
    if (near && game.player.keysHeld > 0) {
      door.open = true;
      game.player.keysHeld -= 1;
      say(game, 'The brass key turns. Door open!', now);
      game.events.push('door');
      burst(game, door.cell.x + 0.5, door.cell.y + 0.5, '#ffd60a', 20);
    } else if (near && game.player.keysHeld === 0 && now > game.messageUntil) {
      say(game, 'Locked. A brass key is hidden somewhere behind you.', now);
    }
  }
  if (game.pads.length === 2 && game.player.padCooldown <= 0) {
    const pad = game.pads.find((p) => p.cell === cell);
    if (pad) {
      const other = game.pads.find((p) => p !== pad);
      game.player.x = other.cell.x + 0.5;
      game.player.y = other.cell.y + 0.5;
      game.player.padCooldown = 1.5;
      game.lastCell = other.cell;
      say(game, 'The rune pad folds the labyrinth.', now);
      game.events.push('pad');
      burst(game, game.player.x, game.player.y, '#4cc9f0', 24);
    }
  }

  updateWardens(game, dt, now);

  if (cell === game.exit) {
    const oilBonus = Math.round(game.oil) * TUNING.oilBonusPerSecond;
    game.score += TUNING.levelClearScore + oilBonus;
    game.lastClear = { oilBonus, time: game.levelTime, steps: game.steps };
    game.screen = game.levelIndex + 1 >= LEVELS.length ? 'won' : 'levelclear';
    game.events.push(game.screen === 'won' ? 'won' : 'clear');
    burst(game, cell.x + 0.5, cell.y + 0.5, '#06d6a0', 42);
  }
}

export function advance(game) {
  if (game.screen === 'title') {
    loadLevel(game, 0);
    game.score = 0;
    game.totalTime = 0;
    game.totalSteps = 0;
    game.crystalsFound = 0;
    game.screen = 'play';
  } else if (game.screen === 'levelclear') {
    loadLevel(game, game.levelIndex + 1);
    game.screen = 'play';
  } else if (game.screen === 'lost') {
    loadLevel(game, game.levelIndex);
    game.screen = 'play';
  } else if (game.screen === 'won') {
    game.screen = 'title';
    loadLevel(game, 0);
  }
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, '0');
  return `${minutes}:${rest}`;
}
