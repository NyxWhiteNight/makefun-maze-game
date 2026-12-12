// Lantern Labyrinth entry point: canvas setup, fixed-step loop, screen flow.
import { VIEW } from './config.js';
import { createInput } from './input.js';
import { createGame, updateGame, advance } from './world.js';
import { render, mazeGeometry } from './render.js';
import { playSound } from './sound.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const game = createGame(seed);
const shotMode = applyShot(game, params.get('shot'));
const input = createInput(canvas);

function pointerVector() {
  if (!input.pointer || game.screen !== 'play') return null;
  const geo = mazeGeometry(game);
  const px = geo.x + game.player.x * geo.cell;
  const py = geo.y + game.player.y * geo.cell;
  const dx = input.pointer.x - px;
  const dy = input.pointer.y - py;
  if (Math.hypot(dx, dy) < geo.cell * 0.35) return null;
  return { x: dx, y: dy };
}

let last = performance.now();
let announced = '';
function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const pressed = input.poll();

  if (pressed.has('KeyM')) game.muted = !game.muted;
  if (pressed.has('KeyP') && (game.screen === 'play' || game.screen === 'paused')) {
    game.screen = game.screen === 'play' ? 'paused' : 'play';
  }
  const confirm = pressed.has('Enter') || pressed.has('Space') || pressed.has('Pointer');
  if (confirm && !shotMode && ['title', 'levelclear', 'won', 'lost'].includes(game.screen)) {
    advance(game);
  }

  if (!shotMode) {
    updateGame(game, input, dt, now, pointerVector());
    for (const event of game.events) playSound(event, game.muted);
  }
  render(ctx, game, shotMode ? 2.4 : now);

  const line = `${game.screen} level ${game.levelIndex + 1} score ${game.score}`;
  if (line !== announced) {
    announced = line;
    status.textContent = line;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
