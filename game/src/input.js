// Keyboard (arrows / WASD) plus mouse-or-touch steering: hold and the
// lantern keeper walks toward the pointer. Enter/Space confirms, P pauses, M mutes.
export function createInput(canvas) {
  const held = new Set();
  const input = {
    axisX: 0,
    axisY: 0,
    pointer: null,
    pressed: new Set(),
    anyKey: false,
  };

  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
  };

  window.addEventListener('keydown', (event) => {
    if (KEYMAP[event.code]) {
      held.add(KEYMAP[event.code]);
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(event.code);
    input.anyKey = true;
  });
  window.addEventListener('keyup', (event) => {
    if (KEYMAP[event.code]) held.delete(KEYMAP[event.code]);
  });
  window.addEventListener('blur', () => held.clear());

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('pointerdown', (event) => {
    input.pointer = toCanvas(event);
    input.pressed.add('Pointer');
    input.anyKey = true;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (input.pointer) input.pointer = toCanvas(event);
  });
  const release = () => { input.pointer = null; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointerleave', release);
  canvas.addEventListener('pointercancel', release);

  input.poll = () => {
    input.axisX = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    input.axisY = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
    const pressed = new Set(input.pressed);
    input.pressed.clear();
    return pressed;
  };
  return input;
}
