// Canvas rendering: lantern-lit maze, fog minimap that fills as you explore,
// HUD with timer / steps / oil, and title, clear, win and lose screens.
import { VIEW, PALETTE } from './config.js';
import { formatTime } from './world.js';

const PANEL_X = 952;
const MAZE_BOX = { x: 28, y: 84, w: 896, h: 604 };

export function mazeGeometry(game) {
  const cell = Math.min(MAZE_BOX.w / game.maze.cols, MAZE_BOX.h / game.maze.rows);
  const w = cell * game.maze.cols;
  const h = cell * game.maze.rows;
  return { cell, x: MAZE_BOX.x + (MAZE_BOX.w - w) / 2, y: MAZE_BOX.y + (MAZE_BOX.h - h) / 2, w, h };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloorAndWalls(ctx, game, geo, now) {
  const { maze } = game;
  for (const cell of maze.cells) {
    const x = geo.x + cell.x * geo.cell;
    const y = geo.y + cell.y * geo.cell;
    ctx.fillStyle = (cell.x + cell.y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt;
    ctx.fillRect(x, y, geo.cell + 1, geo.cell + 1);
  }
  // Start and exit floors glow so the goal reads at a glance.
  ctx.fillStyle = 'rgba(76, 201, 240, 0.35)';
  ctx.fillRect(geo.x + game.start.x * geo.cell, geo.y + game.start.y * geo.cell, geo.cell, geo.cell);
  const pulse = 0.55 + 0.3 * Math.sin(now * 3.2);
  ctx.fillStyle = `rgba(6, 214, 160, ${pulse})`;
  ctx.fillRect(geo.x + game.exit.x * geo.cell, geo.y + game.exit.y * geo.cell, geo.cell, geo.cell);

  ctx.lineCap = 'round';
  for (const cell of maze.cells) {
    const x = geo.x + cell.x * geo.cell;
    const y = geo.y + cell.y * geo.cell;
    const c = geo.cell;
    const segments = [];
    if (cell.walls.n) segments.push([x, y, x + c, y]);
    if (cell.walls.s) segments.push([x, y + c, x + c, y + c]);
    if (cell.walls.w) segments.push([x, y, x, y + c]);
    if (cell.walls.e) segments.push([x + c, y, x + c, y + c]);
    for (const [x1, y1, x2, y2] of segments) {
      ctx.strokeStyle = PALETTE.wallEdge;
      ctx.lineWidth = Math.max(5, c * 0.24);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = PALETTE.wall;
      ctx.lineWidth = Math.max(3, c * 0.15);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = PALETTE.wallTop;
      ctx.lineWidth = Math.max(1.4, c * 0.055);
      ctx.beginPath(); ctx.moveTo(x1, y1 - c * 0.035); ctx.lineTo(x2, y2 - c * 0.035); ctx.stroke();
    }
  }
}

function drawItems(ctx, game, geo, now) {
  const at = (cell) => ({
    x: geo.x + (cell.x + 0.5) * geo.cell,
    y: geo.y + (cell.y + 0.5) * geo.cell,
  });
  const c = geo.cell;

  // Exit gate: arch, star and a beacon of light.
  const exit = at(game.exit);
  const beam = ctx.createLinearGradient(exit.x, exit.y - c * 1.6, exit.x, exit.y + c * 0.5);
  beam.addColorStop(0, 'rgba(6, 214, 160, 0)');
  beam.addColorStop(1, 'rgba(6, 214, 160, 0.5)');
  ctx.fillStyle = beam;
  ctx.fillRect(exit.x - c * 0.3, exit.y - c * 1.6, c * 0.6, c * 2.1);
  ctx.strokeStyle = PALETTE.exit;
  ctx.lineWidth = Math.max(3, c * 0.1);
  ctx.beginPath();
  ctx.arc(exit.x, exit.y + c * 0.32, c * 0.34, Math.PI, 0);
  ctx.lineTo(exit.x + c * 0.34, exit.y + c * 0.42);
  ctx.moveTo(exit.x - c * 0.34, exit.y + c * 0.42);
  ctx.lineTo(exit.x - c * 0.34, exit.y + c * 0.32);
  ctx.stroke();
  ctx.fillStyle = '#eafff6';
  ctx.font = `700 ${Math.max(13, c * 0.42)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', exit.x, exit.y - c * 0.05);

  for (const door of game.doors) {
    const p = at(door.cell);
    ctx.fillStyle = door.open ? 'rgba(176, 137, 104, 0.25)' : PALETTE.door;
    roundRect(ctx, p.x - c * 0.36, p.y - c * 0.42, c * 0.72, c * 0.84, c * 0.1);
    ctx.fill();
    if (!door.open) {
      ctx.strokeStyle = '#5f4632';
      ctx.lineWidth = Math.max(2, c * 0.06);
      for (const off of [-0.18, 0, 0.18]) {
        ctx.beginPath();
        ctx.moveTo(p.x + off * c, p.y - c * 0.4);
        ctx.lineTo(p.x + off * c, p.y + c * 0.4);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.key;
      ctx.beginPath();
      ctx.arc(p.x, p.y - c * 0.05, c * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(p.x - c * 0.035, p.y, c * 0.07, c * 0.2);
    }
  }

  for (const key of game.keys) {
    if (key.taken) continue;
    const p = at(key.cell);
    const bob = Math.sin(now * 4 + key.cell.x) * c * 0.05;
    ctx.strokeStyle = PALETTE.key;
    ctx.lineWidth = Math.max(2.5, c * 0.09);
    ctx.beginPath();
    ctx.arc(p.x - c * 0.14, p.y + bob, c * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + bob);
    ctx.lineTo(p.x + c * 0.3, p.y + bob);
    ctx.moveTo(p.x + c * 0.2, p.y + bob);
    ctx.lineTo(p.x + c * 0.2, p.y + bob + c * 0.14);
    ctx.moveTo(p.x + c * 0.3, p.y + bob);
    ctx.lineTo(p.x + c * 0.3, p.y + bob + c * 0.16);
    ctx.stroke();
  }

  for (const crystal of game.crystals) {
    if (crystal.taken) continue;
    const p = at(crystal.cell);
    const bob = Math.sin(now * 3.4 + crystal.cell.y * 1.7) * c * 0.06;
    ctx.fillStyle = PALETTE.crystal;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - c * 0.3 + bob);
    ctx.lineTo(p.x + c * 0.17, p.y + bob);
    ctx.lineTo(p.x, p.y + c * 0.3 + bob);
    ctx.lineTo(p.x - c * 0.17, p.y + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - c * 0.3 + bob);
    ctx.lineTo(p.x + c * 0.08, p.y - c * 0.02 + bob);
    ctx.lineTo(p.x - c * 0.08, p.y - c * 0.02 + bob);
    ctx.closePath();
    ctx.fill();
  }

  for (const flask of game.flasks) {
    if (flask.taken) continue;
    const p = at(flask.cell);
    ctx.fillStyle = PALETTE.oil;
    roundRect(ctx, p.x - c * 0.13, p.y - c * 0.05, c * 0.26, c * 0.34, c * 0.08);
    ctx.fill();
    ctx.fillRect(p.x - c * 0.06, p.y - c * 0.22, c * 0.12, c * 0.18);
    ctx.fillStyle = '#fff3e0';
    ctx.beginPath();
    ctx.arc(p.x, p.y + c * 0.12, c * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const trap of game.traps) {
    const p = at(trap.cell);
    ctx.fillStyle = trap.sprung ? 'rgba(230, 57, 70, 0.25)' : PALETTE.trap;
    for (const off of [-0.22, 0, 0.22]) {
      ctx.beginPath();
      ctx.moveTo(p.x + (off - 0.09) * c, p.y + c * 0.26);
      ctx.lineTo(p.x + off * c, p.y - c * (trap.sprung ? 0.05 : 0.26));
      ctx.lineTo(p.x + (off + 0.09) * c, p.y + c * 0.26);
      ctx.closePath();
      ctx.fill();
    }
  }

  for (const pad of game.pads) {
    const p = at(pad.cell);
    ctx.strokeStyle = PALETTE.crystal;
    ctx.lineWidth = Math.max(2, c * 0.07);
    ctx.beginPath();
    ctx.arc(p.x, p.y, c * (0.3 + 0.04 * Math.sin(now * 5)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, c * 0.16, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawKeeper(ctx, game, geo, now) {
  const p = game.player;
  const x = geo.x + p.x * geo.cell;
  const y = geo.y + p.y * geo.cell;
  const c = geo.cell;
  const flicker = 1 + Math.sin(now * 11) * 0.04 + Math.sin(now * 23) * 0.03;
  const glow = ctx.createRadialGradient(x, y, c * 0.2, x, y, c * 3.4 * flicker);
  glow.addColorStop(0, 'rgba(255, 209, 102, 0.34)');
  glow.addColorStop(0.55, 'rgba(255, 170, 60, 0.13)');
  glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - c * 3.6, y - c * 3.6, c * 7.2, c * 7.2);

  // Cloak, hood and the lantern held out front.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + c * 0.3, c * 0.26, c * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.moveTo(x, y - c * 0.34);
  ctx.quadraticCurveTo(x + c * 0.3, y - c * 0.05, x + c * 0.24, y + c * 0.32);
  ctx.lineTo(x - c * 0.24, y + c * 0.32);
  ctx.quadraticCurveTo(x - c * 0.3, y - c * 0.05, x, y - c * 0.34);
  ctx.fill();
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(x, y - c * 0.14, c * 0.15, 0, Math.PI * 2);
  ctx.fill();
  // A small compass mote orbits the keeper, leaning toward the exit gate:
  // the way out is always hinted, the route through the walls is not.
  const exitAngle = Math.atan2(
    game.exit.y + 0.5 - p.y,
    game.exit.x + 0.5 - p.x,
  );
  const moteX = x + Math.cos(exitAngle) * c * 0.52;
  const moteY = y + Math.sin(exitAngle) * c * 0.52 + Math.sin(now * 4) * c * 0.03;
  ctx.fillStyle = PALETTE.exit;
  ctx.save();
  ctx.translate(moteX, moteY);
  ctx.rotate(exitAngle);
  ctx.beginPath();
  ctx.moveTo(c * 0.13, 0);
  ctx.lineTo(-c * 0.08, -c * 0.08);
  ctx.lineTo(-c * 0.08, c * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const lx = x + p.facing * c * 0.34;
  const ly = y + c * 0.08 + Math.sin(now * 6) * c * 0.02;
  ctx.strokeStyle = '#8a6d3b';
  ctx.lineWidth = Math.max(2, c * 0.05);
  ctx.strokeRect(lx - c * 0.09, ly - c * 0.12, c * 0.18, c * 0.24);
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(lx, ly, c * 0.075, 0, Math.PI * 2);
  ctx.fill();
}

function drawWardens(ctx, game, geo, now) {
  const c = geo.cell;
  for (const warden of game.wardens) {
    const x = geo.x + warden.x * c;
    const y = geo.y + warden.y * c + Math.sin(now * 5 + warden.x) * c * 0.04;
    const glow = ctx.createRadialGradient(x, y, c * 0.1, x, y, c * 1.5);
    glow.addColorStop(0, 'rgba(157, 78, 221, 0.4)');
    glow.addColorStop(1, 'rgba(157, 78, 221, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - c * 1.6, y - c * 1.6, c * 3.2, c * 3.2);
    ctx.fillStyle = PALETTE.warden;
    ctx.beginPath();
    ctx.moveTo(x, y - c * 0.4);
    ctx.quadraticCurveTo(x + c * 0.34, y, x + c * 0.26, y + c * 0.36);
    ctx.lineTo(x + c * 0.12, y + c * 0.24);
    ctx.lineTo(x, y + c * 0.38);
    ctx.lineTo(x - c * 0.12, y + c * 0.24);
    ctx.lineTo(x - c * 0.26, y + c * 0.36);
    ctx.quadraticCurveTo(x - c * 0.34, y, x, y - c * 0.4);
    ctx.fill();
    ctx.fillStyle = '#f3e8ff';
    for (const off of [-0.11, 0.11]) {
      ctx.beginPath();
      ctx.arc(x + off * c, y - c * 0.12, c * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, game, geo) {
  for (const particle of game.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, particle.life * 1.8));
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(geo.x + particle.x * geo.cell, geo.y + particle.y * geo.cell, Math.max(2, geo.cell * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMinimap(ctx, game) {
  const box = { x: PANEL_X + 18, y: 150, w: 264, h: 196 };
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAP — fills as you explore', box.x, box.y - 12);
  ctx.fillStyle = '#0d1526';
  roundRect(ctx, box.x - 6, box.y - 6, box.w + 12, box.h + 12, 10);
  ctx.fill();
  const cell = Math.min(box.w / game.maze.cols, box.h / game.maze.rows);
  const ox = box.x + (box.w - cell * game.maze.cols) / 2;
  const oy = box.y + (box.h - cell * game.maze.rows) / 2;
  for (const mazeCell of game.maze.cells) {
    const seen = game.explored.has(mazeCell.y * game.maze.cols + mazeCell.x);
    if (!seen) continue;
    const x = ox + mazeCell.x * cell;
    const y = oy + mazeCell.y * cell;
    ctx.fillStyle = '#2c4470';
    ctx.fillRect(x, y, cell, cell);
    ctx.strokeStyle = '#7ea6d8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (mazeCell.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (mazeCell.walls.s) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
    if (mazeCell.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (mazeCell.walls.e) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
    ctx.stroke();
  }
  for (const door of game.doors) {
    if (door.open) continue;
    ctx.fillStyle = PALETTE.door;
    ctx.fillRect(ox + door.cell.x * cell + 1, oy + door.cell.y * cell + 1, cell - 2, cell - 2);
  }
  // The exit beacon is always marked; the way to it is not.
  const ex = ox + (game.exit.x + 0.5) * cell;
  const ey = oy + (game.exit.y + 0.5) * cell;
  ctx.fillStyle = PALETTE.exit;
  ctx.font = `700 ${Math.max(12, cell * 1.1)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('★', ex, ey + 1);
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.arc(ox + game.player.x * cell, oy + game.player.y * cell, Math.max(3.5, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const exploredPct = Math.round((game.explored.size / game.maze.cells.length) * 100);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Explored ${exploredPct}%`, box.x, box.y + box.h + 26);
}

function drawPanel(ctx, game, now) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, PANEL_X, 24, 304, VIEW.height - 48, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(126, 166, 216, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.lantern;
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText('LANTERN', PANEL_X + 18, 58);
  ctx.fillText('LABYRINTH', PANEL_X + 18, 86);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`Level ${game.levelIndex + 1} · ${game.spec.name}`, PANEL_X + 18, 112);

  drawMinimap(ctx, game);

  const statsY = 392;
  const row = (label, value, y, color = PALETTE.ink) => {
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, PANEL_X + 18, y);
    ctx.fillStyle = color;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, PANEL_X + 286, y);
  };
  row('TIME', formatTime(game.levelTime), statsY);
  row('STEPS', String(game.steps), statsY + 34);
  row('SCORE', String(game.score), statsY + 68);
  const crystalsLeft = game.crystals.filter((c) => !c.taken).length;
  row('CRYSTALS', `${game.crystals.length - crystalsLeft}/${game.crystals.length}`, statsY + 102, PALETTE.crystal);
  row('KEYS', String(game.player.keysHeld), statsY + 136, PALETTE.key);

  // Lantern oil: the run's clock. Wrong turns burn it.
  const oilY = statsY + 168;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LANTERN OIL', PANEL_X + 18, oilY);
  ctx.textAlign = 'right';
  ctx.fillStyle = game.oil < 20 ? PALETTE.trap : PALETTE.oil;
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText(`${Math.ceil(game.oil)}s`, PANEL_X + 286, oilY);
  ctx.fillStyle = '#16213c';
  roundRect(ctx, PANEL_X + 18, oilY + 10, 268, 14, 7);
  ctx.fill();
  const fraction = Math.max(0, Math.min(1, game.oil / game.spec.oilSeconds));
  ctx.fillStyle = game.oil < 20 && Math.sin(now * 8) > 0 ? PALETTE.trap : PALETTE.oil;
  if (fraction > 0) {
    roundRect(ctx, PANEL_X + 18, oilY + 10, 268 * fraction, 14, 7);
    ctx.fill();
  }

  ctx.fillStyle = PALETTE.dim;
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Arrows / WASD or hold mouse to walk', PANEL_X + 18, VIEW.height - 58);
  ctx.fillText('P pause · M mute · reach the ★ gate', PANEL_X + 18, VIEW.height - 36);
}

function drawHeader(ctx, game) {
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`Level ${game.levelIndex + 1} — ${game.spec.name}`, 28, 48);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Find the brass key, open the door, reach the green ★ gate before the lantern dies.', 28, 72);
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 640;
  const h = 150 + lines.length * 34;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(title, VIEW.width / 2, y + 72);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '600 20px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 122 + i * 34));
}

export function render(ctx, game, now) {
  ctx.fillStyle = PALETTE.void;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const geo = mazeGeometry(game);
  ctx.save();
  if (game.shake > 0) {
    const mag = game.shake * 14;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  drawFloorAndWalls(ctx, game, geo, now);
  drawItems(ctx, game, geo, now);
  drawWardens(ctx, game, geo, now);
  drawKeeper(ctx, game, geo, now);
  drawParticles(ctx, game, geo);
  ctx.restore();

  // Soft darkness at the maze edges; the lantern pool stays bright.
  const px = geo.x + game.player.x * geo.cell;
  const py = geo.y + game.player.y * geo.cell;
  const shade = ctx.createRadialGradient(px, py, geo.cell * 2.6, px, py, geo.cell * 9);
  shade.addColorStop(0, 'rgba(4, 6, 14, 0)');
  shade.addColorStop(1, 'rgba(4, 6, 14, 0.42)');
  ctx.fillStyle = shade;
  ctx.fillRect(geo.x - 8, geo.y - 8, geo.w + 16, geo.h + 16);

  drawHeader(ctx, game);
  drawPanel(ctx, game, now);

  if (game.message && now < game.messageUntil && game.screen === 'play') {
    ctx.font = '700 19px system-ui, sans-serif';
    const w = ctx.measureText(game.message).width + 44;
    ctx.fillStyle = 'rgba(8, 13, 28, 0.9)';
    roundRect(ctx, (952 - w) / 2, VIEW.height - 52, w, 38, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.lantern;
    ctx.textAlign = 'center';
    ctx.fillText(game.message, 476, VIEW.height - 27);
  }

  if (game.screen === 'title') {
    overlay(ctx, 'LANTERN LABYRINTH', [
      'Three mazes. One lantern. Oil is always burning.',
      'Grab brass keys, open doors, dodge spike traps',
      'and the wardens who patrol the deep.',
      'Crystals and oil flasks keep the flame alive.',
      '',
      'Press Enter or click to light the lantern',
    ], PALETTE.lantern);
  } else if (game.screen === 'levelclear') {
    overlay(ctx, 'LEVEL CLEAR!', [
      `${game.spec.name} escaped in ${formatTime(game.lastClear.time)} · ${game.lastClear.steps} steps`,
      `Oil bonus +${game.lastClear.oilBonus} · Score ${game.score}`,
      '',
      'Press Enter for the next maze',
    ], PALETTE.exit);
  } else if (game.screen === 'won') {
    overlay(ctx, 'YOU ESCAPED!', [
      `All three labyrinths cleared in ${formatTime(game.totalTime)}`,
      `${game.totalSteps} steps · ${game.crystalsFound} crystals · Score ${game.score}`,
      'The lantern keeper walks free at dawn.',
      '',
      'Press Enter to play again',
    ], PALETTE.exit);
  } else if (game.screen === 'lost') {
    overlay(ctx, 'THE LANTERN DIED', [
      `Darkness took ${game.spec.name} at ${formatTime(game.levelTime)}.`,
      `Score so far ${game.score} · ${game.steps} steps this maze`,
      '',
      'Press Enter to relight and retry this maze',
    ], PALETTE.trap);
  } else if (game.screen === 'paused') {
    overlay(ctx, 'PAUSED', ['Press P to keep walking'], PALETTE.crystal);
  }
}
