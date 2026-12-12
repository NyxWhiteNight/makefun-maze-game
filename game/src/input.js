// Keyboard and pointer input. Arrows/WASD move, holding the mouse steers
// the keeper toward the pointer, P pauses, M mutes, Enter/Space confirms.

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas, hooks) {
  const held = new Set();
  const input = {
    x: 0,
    y: 0,
    pointer: null, // {x, y} in canvas pixels while the mouse is held
    // Called once per frame with the player's screen position so mouse
    // steering can be expressed as a direction from the keeper.
    poll(playerScreen) {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = KEY_DIRS[code];
        if (dir) { x += dir[0]; y += dir[1]; }
      }
      if (x === 0 && y === 0 && input.pointer && playerScreen) {
        const dx = input.pointer.x - playerScreen.x;
        const dy = input.pointer.y - playerScreen.y;
        const d = Math.hypot(dx, dy);
        if (d > 14) { x = dx / d; y = dy / d; }
      }
      input.x = x;
      input.y = y;
      return input;
    },
  };

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS[event.code]) {
      held.add(event.code);
      event.preventDefault();
    } else if (event.code === 'Enter' || event.code === 'Space') {
      hooks.onConfirm();
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      hooks.onPause();
    } else if (event.code === 'KeyM') {
      hooks.onMute();
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => { held.clear(); input.pointer = null; });

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('pointerdown', (event) => {
    input.pointer = toCanvas(event);
    hooks.onConfirm();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (input.pointer) input.pointer = toCanvas(event);
  });
  const release = () => { input.pointer = null; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', release);

  return input;
}
