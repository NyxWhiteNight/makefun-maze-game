// Bootstrap and game loop. Reads ?seed= for a reproducible run and
// ?shot=title|play|deep|win for the deterministic screenshot states
// (frozen updates, fixed animation clock).

import { VIEW_W, VIEW_H } from './config.js';
import { createWorld, update, confirm, togglePause } from './world.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { render, playerScreenPos } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || String(Math.floor(Math.random() * 1e9));
const shot = params.get('shot');

const world = createWorld(seed);
if (shot) applyShot(world, shot);

const sound = createSound();
const input = createInput(canvas, {
  onConfirm: () => { if (!shot) confirm(world); },
  onPause: () => { if (!shot) togglePause(world); },
  onMute: () => {
    const muted = sound.toggleMute();
    status.textContent = muted ? 'Sound muted.' : 'Sound on.';
  },
});

let last = performance.now();
let lastStatus = '';
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    input.poll(playerScreenPos(world));
    update(world, dt, input);
    for (const event of world.events.splice(0)) sound.play(event);
    const line = `${world.level.spec.name}. Score ${world.score}. `
      + `Lantern oil ${Math.ceil(world.oil)} seconds.`;
    if (line !== lastStatus) {
      lastStatus = line;
      status.textContent = line;
    }
  }
  render(ctx, world, shot ? 12.34 : now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
