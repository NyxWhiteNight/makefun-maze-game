// Tiny WebAudio synth: no audio files, every blip is generated.
const NOTES = {
  key: [880, 1320],
  crystal: [1175, 1568, 2093],
  flask: [587, 880],
  door: [392, 523, 784],
  trap: [220, 147],
  warden: [330, 262, 196],
  pad: [784, 1175],
  clear: [523, 659, 784, 1047],
  won: [523, 659, 784, 1047, 1319, 1568],
  lost: [392, 330, 262, 196],
};

let context = null;

export function playSound(name, muted) {
  if (muted || !NOTES[name]) return;
  try {
    if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === 'suspended') context.resume();
    const start = context.currentTime;
    NOTES[name].forEach((freq, i) => {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = name === 'trap' || name === 'warden' ? 'sawtooth' : 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, start + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, start + i * 0.09 + 0.22);
      osc.connect(gain).connect(context.destination);
      osc.start(start + i * 0.09);
      osc.stop(start + i * 0.09 + 0.24);
    });
  } catch {
    // Sound is decoration; never let it break the game.
  }
}
