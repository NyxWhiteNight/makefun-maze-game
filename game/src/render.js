// All drawing. The maze is shown in full (it is a lantern-lit map, after
// all) with a warm pool of light around the keeper, while the minimap in
// the side panel only fills in where you have actually explored.

import {
  VIEW_W, VIEW_H, PANEL_X, PANEL_W, HEADER_H, MAZE_RECT, PALETTE, FONT,
  LOW_OIL_AT,
} from './config.js';
import { keyOf } from './maze.js';
import { exploredFraction } from './world.js';

// Geometry of the current maze on screen; also used by main.js to convert
// the keeper's position for mouse steering.
export function mazeGeometry(world) {
  const { cols, rows } = world.level.maze;
  const cell = Math.min(MAZE_RECT.w / cols, MAZE_RECT.h / rows);
  return {
    cell,
    ox: MAZE_RECT.x + (MAZE_RECT.w - cell * cols) / 2,
    oy: MAZE_RECT.y + (MAZE_RECT.h - cell * rows) / 2,
    cols, rows,
  };
}

export function playerScreenPos(world) {
  const g = mazeGeometry(world);
  return { x: g.ox + world.player.x * g.cell, y: g.oy + world.player.y * g.cell };
}

const fmtTime = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function render(ctx, world, animT) {
  const p = PALETTE;
  ctx.fillStyle = p.bgDeep;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Faint starfield so the deep navy never looks like a flat void.
  ctx.fillStyle = 'rgba(200,215,255,0.5)';
  for (let i = 0; i < 90; i++) {
    const sx = (i * 173.3) % VIEW_W;
    const sy = (i * 97.7) % VIEW_H;
    ctx.globalAlpha = 0.12 + 0.1 * Math.sin(animT * 1.3 + i);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  drawHeader(ctx, world);
  const g = mazeGeometry(world);
  ctx.save();
  if (world.shake > 0) {
    const amp = world.shake * 7;
    ctx.translate(Math.sin(animT * 70) * amp, Math.cos(animT * 83) * amp);
  }
  drawMaze(ctx, world, g, animT);
  ctx.restore();
  drawPanel(ctx, world, animT);
  drawToast(ctx, world);
  if (world.mode === 'title') drawTitle(ctx, world, animT);
  if (world.mode === 'clear') drawClear(ctx, world);
  if (world.mode === 'won') drawWon(ctx, world);
  if (world.mode === 'lost') drawLost(ctx, world);
  if (world.mode === 'paused') drawPaused(ctx, world);
}

function drawHeader(ctx, world) {
  const p = PALETTE;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.gold;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('🏮 Lantern Labyrinth', 26, 30);
  ctx.fillStyle = p.ink;
  ctx.font = `700 21px ${FONT}`;
  ctx.fillText(world.level.spec.name, 26, 60);
  const nameW = ctx.measureText(world.level.spec.name).width;
  ctx.fillStyle = p.inkDim;
  ctx.font = `400 17px ${FONT}`;
  ctx.fillText('— ' + world.level.spec.objective, 40 + nameW, 60);
}

// ------------------------------------------------------------------- maze

function drawMaze(ctx, world, g, animT) {
  const p = PALETTE;
  const level = world.level;
  const { maze } = level;
  const px = (x) => g.ox + x * g.cell;
  const py = (y) => g.oy + y * g.cell;

  // Floor tiles; explored cells glow a shade warmer.
  for (const cell of maze.cells) {
    const seen = world.explored.has(keyOf(cell.x, cell.y));
    ctx.fillStyle = seen ? p.floorSeen : (cell.x + cell.y) % 2 ? p.floorA : p.floorB;
    ctx.fillRect(px(cell.x), py(cell.y), g.cell + 1, g.cell + 1);
  }

  drawExit(ctx, world, g, animT);
  for (const pad of level.pads) drawPad(ctx, pad, g, animT);
  for (const trap of level.traps) drawTrap(ctx, trap, g);
  for (const flask of level.flasks) if (!flask.taken) drawFlask(ctx, flask, g, animT);
  for (const crystal of level.crystals) if (!crystal.taken) drawCrystal(ctx, crystal, g, animT);
  for (const key of level.keys) if (!key.taken) drawKey(ctx, key, g, animT);
  for (const door of level.doors) drawDoor(ctx, door, g);

  // Walls: a dark under-stroke, the blue stone, then a lighter top edge.
  const wallW = Math.max(4, g.cell * 0.17);
  const segments = [];
  for (const cell of maze.cells) {
    const [n, e, s, w] = cell.walls;
    if (n) segments.push([cell.x, cell.y, cell.x + 1, cell.y]);
    if (w) segments.push([cell.x, cell.y, cell.x, cell.y + 1]);
    if (cell.x === maze.cols - 1 && e) segments.push([cell.x + 1, cell.y, cell.x + 1, cell.y + 1]);
    if (cell.y === maze.rows - 1 && s) segments.push([cell.x, cell.y + 1, cell.x + 1, cell.y + 1]);
  }
  ctx.lineCap = 'round';
  for (const [colour, width, lift] of [
    [p.wallShadow, wallW + 3, 2],
    [p.wall, wallW, 0],
    [p.wallTop, Math.max(2, wallW * 0.38), -wallW * 0.24],
  ]) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(px(x1), py(y1) + lift);
      ctx.lineTo(px(x2), py(y2) + lift);
    }
    ctx.stroke();
  }

  for (const warden of world.wardens) drawWarden(ctx, warden, g, animT);
  drawPlayer(ctx, world, g, animT);
  drawCompassMote(ctx, world, g, animT);

  // Particles.
  for (const particle of world.particles) {
    ctx.globalAlpha = 1 - particle.age / particle.life;
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(px(particle.x), py(particle.y), particle.size * g.cell, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Lantern light: darkness falls off with distance from the keeper, but
  // never so far that the maze stops being readable.
  const player = world.player;
  const flicker = 1 + Math.sin(animT * 9) * 0.02 + Math.sin(animT * 23) * 0.015;
  const lightR = g.cell * 4.6 * flicker * (world.oil < LOW_OIL_AT ? 0.78 : 1);
  const grad = ctx.createRadialGradient(
    px(player.x), py(player.y), g.cell * 0.6,
    px(player.x), py(player.y), lightR * 2.1,
  );
  grad.addColorStop(0, 'rgba(255,190,90,0.20)');
  grad.addColorStop(0.35, 'rgba(255,170,70,0.05)');
  grad.addColorStop(0.62, 'rgba(3,5,18,0.10)');
  grad.addColorStop(1, 'rgba(3,5,18,0.36)');
  ctx.fillStyle = grad;
  ctx.fillRect(g.ox - 8, g.oy - 8, g.cols * g.cell + 16, g.rows * g.cell + 16);
}

function glowDot(ctx, x, y, r, colour) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, colour);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawExit(ctx, world, g, animT) {
  const p = PALETTE;
  const exit = world.level.exit;
  const cx = g.ox + (exit.x + 0.5) * g.cell;
  const base = g.oy + (exit.y + 0.92) * g.cell;
  const w = g.cell * 0.78;
  const h = g.cell * 0.92;
  const pulse = 0.75 + 0.25 * Math.sin(animT * 3.2);
  glowDot(ctx, cx, base - h / 2, g.cell * 1.15, `rgba(47,224,138,${0.35 * pulse})`);
  // Light beam spilling upward.
  const beam = ctx.createLinearGradient(cx, base - h, cx, base - h - g.cell * 1.6);
  beam.addColorStop(0, `rgba(120,255,190,${0.30 * pulse})`);
  beam.addColorStop(1, 'rgba(120,255,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.28, base - h);
  ctx.lineTo(cx + w * 0.28, base - h);
  ctx.lineTo(cx + w * 0.62, base - h - g.cell * 1.6);
  ctx.lineTo(cx - w * 0.62, base - h - g.cell * 1.6);
  ctx.closePath();
  ctx.fill();
  // Gate arch.
  ctx.fillStyle = p.exitDeep;
  roundRect(ctx, cx - w / 2, base - h, w, h, w * 0.42);
  ctx.fill();
  ctx.fillStyle = '#0b3d2a';
  roundRect(ctx, cx - w * 0.36, base - h * 0.86, w * 0.72, h * 0.86, w * 0.34);
  ctx.fill();
  ctx.strokeStyle = p.exit;
  ctx.lineWidth = Math.max(2, g.cell * 0.055);
  roundRect(ctx, cx - w / 2, base - h, w, h, w * 0.42);
  ctx.stroke();
  // Star above the arch.
  drawStar(ctx, cx, base - h - g.cell * 0.12, g.cell * 0.17 * pulse + g.cell * 0.05, p.gold);
}

function drawStar(ctx, cx, cy, r, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(angle) * rad;
    const y = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawPad(ctx, pad, g, animT) {
  const p = PALETTE;
  const cx = g.ox + pad.x * g.cell;
  const cy = g.oy + pad.y * g.cell;
  glowDot(ctx, cx, cy, g.cell * 0.62, 'rgba(192,132,252,0.4)');
  ctx.strokeStyle = p.pad;
  ctx.lineWidth = Math.max(2, g.cell * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy, g.cell * 0.34, animT * 1.4, animT * 1.4 + Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, g.cell * 0.2, -animT * 1.9, -animT * 1.9 + Math.PI * 1.4);
  ctx.stroke();
  drawStar(ctx, cx, cy, g.cell * 0.11, p.pad);
}

function drawTrap(ctx, trap, g) {
  const p = PALETTE;
  const cx = g.ox + trap.x * g.cell;
  const cy = g.oy + trap.y * g.cell;
  const w = g.cell * 0.72;
  ctx.fillStyle = trap.sprung ? '#3a415e' : '#571f2b';
  roundRect(ctx, cx - w / 2, cy + g.cell * 0.1, w, g.cell * 0.16, 3);
  ctx.fill();
  ctx.fillStyle = trap.sprung ? '#79839f' : p.trap;
  const spikeH = g.cell * (trap.sprung ? 0.14 : 0.34);
  for (let i = 0; i < 4; i++) {
    const x = cx - w / 2 + (i + 0.5) * (w / 4);
    ctx.beginPath();
    ctx.moveTo(x - w / 9, cy + g.cell * 0.12);
    ctx.lineTo(x, cy + g.cell * 0.12 - spikeH);
    ctx.lineTo(x + w / 9, cy + g.cell * 0.12);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFlask(ctx, flask, g, animT) {
  const p = PALETTE;
  const cx = g.ox + flask.x * g.cell;
  const cy = g.oy + flask.y * g.cell + Math.sin(animT * 2.6 + flask.x) * g.cell * 0.04;
  glowDot(ctx, cx, cy, g.cell * 0.55, 'rgba(255,154,61,0.45)');
  ctx.fillStyle = p.oil;
  ctx.beginPath();
  ctx.arc(cx, cy + g.cell * 0.1, g.cell * 0.19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - g.cell * 0.07, cy - g.cell * 0.24, g.cell * 0.14, g.cell * 0.2);
  ctx.fillStyle = '#ffe3b3';
  ctx.fillRect(cx - g.cell * 0.09, cy - g.cell * 0.31, g.cell * 0.18, g.cell * 0.08);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(cx - g.cell * 0.07, cy + g.cell * 0.04, g.cell * 0.05, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrystal(ctx, crystal, g, animT) {
  const p = PALETTE;
  const cx = g.ox + crystal.x * g.cell;
  const cy = g.oy + crystal.y * g.cell + Math.sin(animT * 3 + crystal.y * 2) * g.cell * 0.05;
  glowDot(ctx, cx, cy, g.cell * 0.58, 'rgba(77,227,255,0.45)');
  const w = g.cell * 0.17;
  const h = g.cell * 0.32;
  ctx.fillStyle = p.crystal;
  ctx.beginPath();
  ctx.moveTo(cx, cy - h);
  ctx.lineTo(cx + w, cy - h * 0.15);
  ctx.lineTo(cx, cy + h);
  ctx.lineTo(cx - w, cy - h * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - h);
  ctx.lineTo(cx + w * 0.55, cy - h * 0.15);
  ctx.lineTo(cx, cy + h * 0.4);
  ctx.closePath();
  ctx.fill();
}

function drawKey(ctx, key, g, animT) {
  const p = PALETTE;
  const cx = g.ox + key.x * g.cell;
  const cy = g.oy + key.y * g.cell + Math.sin(animT * 3.4 + key.x) * g.cell * 0.045;
  glowDot(ctx, cx, cy, g.cell * 0.6, 'rgba(255,201,77,0.5)');
  ctx.strokeStyle = p.gold;
  ctx.lineWidth = Math.max(3, g.cell * 0.085);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - g.cell * 0.14, cy - g.cell * 0.1, g.cell * 0.14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - g.cell * 0.04, cy);
  ctx.lineTo(cx + g.cell * 0.24, cy + g.cell * 0.24);
  ctx.moveTo(cx + g.cell * 0.13, cy + g.cell * 0.13);
  ctx.lineTo(cx + g.cell * 0.24, cy + g.cell * 0.06);
  ctx.moveTo(cx + g.cell * 0.2, cy + g.cell * 0.2);
  ctx.lineTo(cx + g.cell * 0.3, cy + g.cell * 0.13);
  ctx.stroke();
}

function drawDoor(ctx, door, g) {
  const p = PALETTE;
  const x = g.ox + door.x * g.cell;
  const y = g.oy + door.y * g.cell;
  if (door.open) {
    // Open doors lie flat as a threshold so the route reads clearly.
    ctx.fillStyle = 'rgba(138,90,51,0.55)';
    ctx.fillRect(x + g.cell * 0.08, y + g.cell * 0.42, g.cell * 0.84, g.cell * 0.16);
    return;
  }
  ctx.fillStyle = p.doorDeep;
  roundRect(ctx, x + g.cell * 0.07, y + g.cell * 0.04, g.cell * 0.86, g.cell * 0.92, 4);
  ctx.fill();
  ctx.fillStyle = p.door;
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(
      x + g.cell * (0.13 + i * 0.27), y + g.cell * 0.1,
      g.cell * 0.21, g.cell * 0.8,
    );
  }
  ctx.fillStyle = '#4a2f18';
  ctx.fillRect(x + g.cell * 0.07, y + g.cell * 0.24, g.cell * 0.86, g.cell * 0.09);
  ctx.fillRect(x + g.cell * 0.07, y + g.cell * 0.68, g.cell * 0.86, g.cell * 0.09);
  // Golden padlock.
  const cx = x + g.cell / 2;
  const cy = y + g.cell / 2;
  ctx.strokeStyle = p.gold;
  ctx.lineWidth = Math.max(2, g.cell * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy - g.cell * 0.05, g.cell * 0.11, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = p.gold;
  roundRect(ctx, cx - g.cell * 0.14, cy - g.cell * 0.05, g.cell * 0.28, g.cell * 0.24, 3);
  ctx.fill();
  ctx.fillStyle = '#5f3c20';
  ctx.beginPath();
  ctx.arc(cx, cy + g.cell * 0.05, g.cell * 0.045, 0, Math.PI * 2);
  ctx.fill();
}

function drawWarden(ctx, warden, g, animT) {
  const p = PALETTE;
  const cx = g.ox + warden.x * g.cell;
  const cy = g.oy + warden.y * g.cell + Math.sin(animT * 4 + warden.x) * g.cell * 0.03;
  glowDot(ctx, cx, cy, g.cell * 0.72, 'rgba(139,92,246,0.42)');
  // Tattered cloak.
  ctx.fillStyle = p.wardenDeep;
  ctx.beginPath();
  ctx.moveTo(cx, cy - g.cell * 0.42);
  ctx.quadraticCurveTo(cx + g.cell * 0.34, cy - g.cell * 0.3, cx + g.cell * 0.3, cy + g.cell * 0.34);
  for (let i = 0; i < 4; i++) {
    const x = cx + g.cell * (0.3 - i * 0.2);
    ctx.lineTo(x - g.cell * 0.1, cy + g.cell * (i % 2 ? 0.26 : 0.4));
  }
  ctx.quadraticCurveTo(cx - g.cell * 0.34, cy - g.cell * 0.3, cx, cy - g.cell * 0.42);
  ctx.fill();
  ctx.fillStyle = p.warden;
  ctx.beginPath();
  ctx.arc(cx, cy - g.cell * 0.24, g.cell * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b0f38';
  ctx.beginPath();
  ctx.arc(cx, cy - g.cell * 0.2, g.cell * 0.15, 0, Math.PI * 2);
  ctx.fill();
  // Burning eyes.
  ctx.fillStyle = '#ffd34d';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * g.cell * 0.065, cy - g.cell * 0.22, g.cell * 0.032, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, world, g, animT) {
  const p = PALETTE;
  const player = world.player;
  const cx = g.ox + player.x * g.cell;
  const bob = player.moving ? Math.abs(Math.sin(animT * 11)) * g.cell * 0.045 : 0;
  const cy = g.oy + player.y * g.cell - bob;
  if (player.invulnerable > 0 && Math.floor(animT * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  glowDot(ctx, cx, cy, g.cell * 1.05, 'rgba(255,190,90,0.5)');
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, g.oy + player.y * g.cell + g.cell * 0.34, g.cell * 0.24, g.cell * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = p.cloakDeep;
  ctx.beginPath();
  ctx.moveTo(cx, cy - g.cell * 0.44);
  ctx.quadraticCurveTo(cx + g.cell * 0.32, cy - g.cell * 0.28, cx + g.cell * 0.27, cy + g.cell * 0.36);
  ctx.quadraticCurveTo(cx, cy + g.cell * 0.26, cx - g.cell * 0.27, cy + g.cell * 0.36);
  ctx.quadraticCurveTo(cx - g.cell * 0.32, cy - g.cell * 0.28, cx, cy - g.cell * 0.44);
  ctx.fill();
  ctx.fillStyle = p.cloak;
  ctx.beginPath();
  ctx.moveTo(cx, cy - g.cell * 0.44);
  ctx.quadraticCurveTo(cx + g.cell * 0.24, cy - g.cell * 0.3, cx + g.cell * 0.19, cy + g.cell * 0.32);
  ctx.quadraticCurveTo(cx, cy + g.cell * 0.24, cx - g.cell * 0.19, cy + g.cell * 0.32);
  ctx.quadraticCurveTo(cx - g.cell * 0.24, cy - g.cell * 0.3, cx, cy - g.cell * 0.44);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = p.cloakDeep;
  ctx.beginPath();
  ctx.arc(cx, cy - g.cell * 0.27, g.cell * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.skin;
  ctx.beginPath();
  ctx.arc(cx + player.facing * g.cell * 0.03, cy - g.cell * 0.24, g.cell * 0.135, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33241c';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + player.facing * g.cell * 0.03 + side * g.cell * 0.055, cy - g.cell * 0.26, g.cell * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lantern held out front.
  const lx = cx + player.facing * g.cell * 0.34;
  const ly = cy + g.cell * 0.08 + Math.sin(animT * 5) * g.cell * 0.02;
  glowDot(ctx, lx, ly, g.cell * 0.55, 'rgba(255,205,100,0.65)');
  ctx.strokeStyle = '#7a5a24';
  ctx.lineWidth = Math.max(2, g.cell * 0.045);
  ctx.beginPath();
  ctx.moveTo(cx + player.facing * g.cell * 0.16, cy + g.cell * 0.02);
  ctx.lineTo(lx, ly - g.cell * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#3d2c12';
  roundRect(ctx, lx - g.cell * 0.1, ly - g.cell * 0.14, g.cell * 0.2, g.cell * 0.28, 3);
  ctx.fill();
  ctx.fillStyle = p.gold;
  roundRect(ctx, lx - g.cell * 0.065, ly - g.cell * 0.09, g.cell * 0.13, g.cell * 0.18, 2);
  ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath();
  ctx.arc(lx, ly, g.cell * 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

// A golden mote orbiting the keeper, leaning toward the exit gate.
function drawCompassMote(ctx, world, g, animT) {
  const exit = world.level.exit;
  const player = world.player;
  const angle = Math.atan2(exit.y + 0.5 - player.y, exit.x + 0.5 - player.x);
  const orbit = g.cell * 0.52;
  const cx = g.ox + player.x * g.cell + Math.cos(angle) * orbit;
  const cy = g.oy + player.y * g.cell + Math.sin(angle) * orbit
    + Math.sin(animT * 4.2) * g.cell * 0.04;
  glowDot(ctx, cx, cy, g.cell * 0.34, 'rgba(255,201,77,0.55)');
  drawStar(ctx, cx, cy, g.cell * 0.1, PALETTE.gold);
}

// ------------------------------------------------------------------ panel

function drawPanel(ctx, world, animT) {
  const p = PALETTE;
  const x = PANEL_X + 14;
  const w = PANEL_W - 28;
  ctx.fillStyle = p.panel;
  roundRect(ctx, PANEL_X + 6, 14, PANEL_W - 12, VIEW_H - 28, 16);
  ctx.fill();
  ctx.strokeStyle = p.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, PANEL_X + 6, 14, PANEL_W - 12, VIEW_H - 28, 16);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.gold;
  ctx.font = `800 25px ${FONT}`;
  ctx.fillText('LANTERN', x, 42);
  ctx.fillText('LABYRINTH', x, 70);
  ctx.fillStyle = p.inkDim;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText(world.level.spec.name.replace(/^Level \d+ · /, ''), x, 96);

  drawMinimap(ctx, world, x, 116, w);

  let y = 116 + w * (world.level.maze.rows / world.level.maze.cols) + 34;
  const stat = (label, value, colour = p.ink) => {
    ctx.fillStyle = p.inkDim;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(label, x, y);
    ctx.fillStyle = colour;
    ctx.font = `800 22px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w, y);
    ctx.textAlign = 'left';
    y += 34;
  };
  stat('TIME', fmtTime(world.time));
  stat('STEPS', String(Math.floor(world.steps)));
  stat('SCORE', String(world.score), p.gold);
  stat('CRYSTALS', `${world.crystalsTaken} / ${world.level.crystals.length}`, p.crystal);
  stat('KEYS', world.keysHeld > 0 ? `🔑 × ${world.keysHeld}` : '—', p.gold);

  // Lantern oil gauge.
  y += 4;
  ctx.fillStyle = p.inkDim;
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('LANTERN OIL', x, y);
  const oilSeconds = Math.ceil(world.oil);
  const low = world.oil < LOW_OIL_AT;
  ctx.fillStyle = low ? p.danger : p.oil;
  ctx.font = `800 22px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(oilSeconds + 's', x + w, y);
  ctx.textAlign = 'left';
  y += 20;
  ctx.fillStyle = '#0a1230';
  roundRect(ctx, x, y, w, 18, 9);
  ctx.fill();
  const frac = Math.max(0, Math.min(1, world.oil / world.oilMax));
  const pulse = low ? 0.65 + 0.35 * Math.sin(animT * 8) : 1;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = low ? p.danger : p.oil;
  if (frac > 0) {
    roundRect(ctx, x + 2, y + 2, Math.max(10, (w - 4) * frac), 14, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  y += 44;
  ctx.fillStyle = p.inkDim;
  ctx.font = `400 14.5px ${FONT}`;
  ctx.fillText('Arrows / WASD — move', x, y); y += 21;
  ctx.fillText('Hold mouse — steer', x, y); y += 21;
  ctx.fillText('P — pause · M — mute', x, y);
}

function drawMinimap(ctx, world, x, y, w) {
  const p = PALETTE;
  const { maze, exit } = world.level;
  const cell = w / maze.cols;
  const h = cell * maze.rows;
  ctx.fillStyle = '#0a1230';
  roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 8);
  ctx.fill();
  // Explored floor.
  for (const k of world.explored) {
    const [cx, cy] = k.split(',').map(Number);
    ctx.fillStyle = '#24366e';
    ctx.fillRect(x + cx * cell, y + cy * cell, cell + 0.5, cell + 0.5);
  }
  // Walls of explored cells.
  ctx.strokeStyle = '#7d9be0';
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const k of world.explored) {
    const [cx, cy] = k.split(',').map(Number);
    const cellObj = maze.at(cx, cy);
    const [n, e, s, wst] = cellObj.walls;
    if (n) { ctx.moveTo(x + cx * cell, y + cy * cell); ctx.lineTo(x + (cx + 1) * cell, y + cy * cell); }
    if (s) { ctx.moveTo(x + cx * cell, y + (cy + 1) * cell); ctx.lineTo(x + (cx + 1) * cell, y + (cy + 1) * cell); }
    if (wst) { ctx.moveTo(x + cx * cell, y + cy * cell); ctx.lineTo(x + cx * cell, y + (cy + 1) * cell); }
    if (e) { ctx.moveTo(x + (cx + 1) * cell, y + cy * cell); ctx.lineTo(x + (cx + 1) * cell, y + (cy + 1) * cell); }
  }
  ctx.stroke();
  // The exit star is always marked — the keeper can sense the gate.
  drawStar(ctx, x + (exit.x + 0.5) * cell, y + (exit.y + 0.5) * cell, cell * 0.42, p.exit);
  // Player dot.
  ctx.fillStyle = p.cloak;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x + world.player.x * cell, y + world.player.y * cell, Math.max(3.4, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p.inkDim;
  ctx.font = `600 13.5px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Explored ${Math.round(exploredFraction(world) * 100)}%`, x, y + h + 16);
}

// ---------------------------------------------------------------- overlays

function drawToast(ctx, world) {
  if (!world.toast || world.clock > world.toast.until) return;
  if (world.mode !== 'play') return;
  const p = PALETTE;
  ctx.font = `600 18px ${FONT}`;
  const textW = ctx.measureText(world.toast.text).width;
  const w = textW + 44;
  const x = (PANEL_X - w) / 2;
  const y = VIEW_H - 52;
  ctx.fillStyle = 'rgba(10,16,40,0.88)';
  roundRect(ctx, x, y, w, 38, 19);
  ctx.fill();
  ctx.strokeStyle = p.goldDeep;
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, 38, 19);
  ctx.stroke();
  ctx.fillStyle = p.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(world.toast.text, x + w / 2, y + 20);
}

function overlayCard(ctx, title, titleColour, lines, prompt) {
  const p = PALETTE;
  ctx.fillStyle = 'rgba(4,7,20,0.62)';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  const w = 620;
  const h = 150 + lines.length * 34;
  const x = (PANEL_X - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(16,26,60,0.96)';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = p.goldDeep;
  ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, 20);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = titleColour;
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText(title, x + w / 2, y + 56);
  ctx.font = `400 20px ${FONT}`;
  lines.forEach((line, i) => {
    ctx.fillStyle = line.colour || p.ink;
    if (line.bold) ctx.font = `700 21px ${FONT}`;
    else ctx.font = `400 20px ${FONT}`;
    ctx.fillText(line.text, x + w / 2, y + 112 + i * 34);
  });
  ctx.fillStyle = p.gold;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(prompt, x + w / 2, y + h - 36);
}

function drawTitle(ctx, world, animT) {
  const p = PALETTE;
  const flicker = 0.9 + 0.1 * Math.sin(animT * 7);
  glowDot(ctx, PANEL_X / 2, 196, 150 * flicker, 'rgba(255,190,90,0.35)');
  overlayCard(ctx, '🏮 Lantern Labyrinth', p.gold, [
    { text: 'Guide the lantern keeper through three dark mazes.' },
    { text: 'Grab brass keys, open locked doors, reach the green gate', },
    { text: 'before your lantern oil runs dry.' },
    { text: 'Crystals and oil flasks keep the light alive.', colour: p.crystal },
    { text: 'Beware spike traps — and the wardens in the deep.', colour: p.danger },
    { text: 'Move: arrows / WASD / hold mouse · P pause · M mute', bold: true },
  ], 'Press Enter or click to light the lantern');
}

function drawClear(ctx, world) {
  const s = world.clearStats;
  overlayCard(ctx, '✦ Level Clear! ✦', PALETTE.exit, [
    { text: `${world.level.spec.name} complete`, bold: true },
    { text: `Time ${fmtTime(s.time)} · Steps ${s.steps}` },
    { text: `Oil left ${s.oilLeft}s → bonus +${s.oilBonus}`, colour: PALETTE.oil },
    { text: `Score ${s.score}`, colour: PALETTE.gold, bold: true },
  ], 'Press Enter for the next maze');
}

function drawWon(ctx, world) {
  overlayCard(ctx, '★ The Deep Lantern ★', PALETTE.gold, [
    { text: 'All three mazes crossed — the light survives!', bold: true },
    { text: `Total time ${fmtTime(world.totalTime)} · Steps ${world.totalSteps}` },
    { text: `Crystals gathered ${world.totalCrystals}`, colour: PALETTE.crystal },
    { text: `Final score ${world.score}`, colour: PALETTE.gold, bold: true },
  ], 'Press Enter to play again');
}

function drawLost(ctx, world) {
  overlayCard(ctx, 'The Lantern Died', PALETTE.danger, [
    { text: 'Darkness takes the maze… this time.' },
    { text: `You explored ${Math.round(exploredFraction(world) * 100)}% of ${world.level.spec.name}.` },
    { text: 'Crystals and flasks refill your oil — grab them on the way.', colour: PALETTE.oil },
  ], 'Press Enter to relight and retry this maze');
}

function drawPaused(ctx, world) {
  overlayCard(ctx, 'Paused', PALETTE.ink, [
    { text: 'The lantern waits, patient as ever.' },
  ], 'Press P to resume');
}
