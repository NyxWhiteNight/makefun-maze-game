// Tiny WebAudio synth: every cue is an oscillator blip, so the game ships
// with no audio files and makes no network requests. The context is created
// lazily on the first user gesture, as browsers require.

const CUES = {
  start: [523, 784],
  key: [988, 1319],
  crystal: [1319, 1760],
  flask: [659, 880],
  door: [392, 587, 784],
  locked: [196, 185],
  trap: [220, 147],
  pad: [784, 1175, 1568],
  warden: [311, 233, 155],
  warn: [880, 880],
  win: [523, 659, 784, 1047],
  lost: [392, 330, 262, 196],
};

export function createSound() {
  let context = null;
  let muted = false;
  return {
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    play(name) {
      if (muted || !CUES[name]) return;
      try {
        if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
        if (context.state === 'suspended') context.resume();
        const notes = CUES[name];
        notes.forEach((freq, i) => {
          const osc = context.createOscillator();
          const gain = context.createGain();
          const t0 = context.currentTime + i * 0.09;
          osc.type = name === 'trap' || name === 'warden' ? 'sawtooth' : 'triangle';
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
          osc.connect(gain).connect(context.destination);
          osc.start(t0);
          osc.stop(t0 + 0.25);
        });
      } catch {
        // Audio is decoration; never let it break the game.
      }
    },
  };
}
