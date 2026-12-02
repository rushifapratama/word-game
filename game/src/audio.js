// Synthesised sound effects for LETTER LOOM: plain WebAudio oscillators, no
// audio files, no network. Everything is created on the first user gesture
// (browsers block audio before that) and the mute toggle silences it all.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Create the audio context lazily, on a real gesture. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** One short tone: frequency, duration, shape, volume, and when to start. */
  tone(freq, duration = 0.12, type = 'sine', volume = 0.15, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  /** A tile is picked up. */
  select() {
    this.tone(520, 0.07, 'triangle', 0.1);
  }

  /** Two tiles swap. */
  swap() {
    this.tone(340, 0.08, 'triangle', 0.12);
    this.tone(430, 0.08, 'triangle', 0.12, 0.06);
  }

  /** A word is woven: a rising chime, higher for longer words. */
  weave(wordLength) {
    const base = [523, 659, 784, 1047, 1319];
    const notes = base.slice(0, Math.min(3 + Math.floor(wordLength / 2), base.length));
    notes.forEach((freq, i) => this.tone(freq, 0.16, 'sine', 0.14, i * 0.07));
  }

  /** A swap weaves nothing: a low dull buzz. */
  invalid() {
    this.tone(140, 0.18, 'sawtooth', 0.08);
    this.tone(110, 0.2, 'sawtooth', 0.08, 0.08);
  }

  /** The loom word is woven: a golden arpeggio. */
  loomBonus() {
    [784, 988, 1175, 1568].forEach((freq, i) => this.tone(freq, 0.2, 'triangle', 0.13, i * 0.08));
  }

  /** Level cleared: a short fanfare. */
  levelUp() {
    [523, 659, 784, 1047].forEach((freq, i) => this.tone(freq, 0.18, 'triangle', 0.14, i * 0.09));
  }

  /** The game is over: a gentle descending line. */
  gameOver() {
    [392, 330, 262, 196].forEach((freq, i) => this.tone(freq, 0.25, 'sine', 0.12, i * 0.14));
  }
}
