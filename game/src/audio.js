// Synthesised sound effects only: no audio files, no network. Everything is a
// short oscillator blip through a gain envelope, so a missing AudioContext (or a
// muted tab) just means silence — the game never waits on sound.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      context = null;
    }
    return context;
  }

  /** A single note: frequency slides from `from` to `to` over `seconds`. */
  function blip(from, to, seconds, volume, shape) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = shape ?? 'sine';
      osc.frequency.setValueAtTime(from, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), now + seconds);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + seconds + 0.02);
    } catch {
      // Sound is garnish: a failed blip never stops the game.
    }
  }

  return {
    /** M toggles this; the HUD shows the state. */
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Called on the first gesture so later blips are allowed to sound. */
    unlock() {
      ensure();
    },
    fire() {
      blip(880, 1320, 0.07, 0.08, 'square');
    },
    /** A burst: higher as the chain runs deeper. */
    pop(depth) {
      const base = 320 + Math.min(depth, 12) * 55;
      blip(base, base * 1.9, 0.12, 0.14, 'triangle');
    },
    breach() {
      blip(180, 55, 0.3, 0.22, 'sawtooth');
    },
    wave() {
      blip(523, 523, 0.09, 0.1, 'sine');
      setTimeout(() => blip(784, 784, 0.12, 0.1, 'sine'), 90);
    },
    powerup() {
      blip(660, 990, 0.1, 0.12, 'sine');
      setTimeout(() => blip(990, 1320, 0.14, 0.12, 'sine'), 80);
    },
    over() {
      blip(392, 392, 0.16, 0.14, 'triangle');
      setTimeout(() => blip(311, 311, 0.16, 0.14, 'triangle'), 150);
      setTimeout(() => blip(233, 180, 0.3, 0.16, 'triangle'), 300);
    },
  };
}
