// FARLIGHT SURVEY — synthesized sound effects.
// No audio files: every sound is a short WebAudio oscillator envelope,
// built when the player first interacts (browsers block audio before
// a gesture). Mute is a single master gain the game can flip.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  // Create (or unlock) the audio context. Safe to call repeatedly.
  resume() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch (err) {
      // Sound is garnish: a game with no audio still plays.
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    }
  }

  // One short tone: frequency glide from f0 to f1 over `dur` seconds.
  blip(f0, f1, dur, type = 'sine', vol = 0.22) {
    if (!this.ctx || !this.master || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (err) {
      // Ignore audio glitches.
    }
  }

  // Scan progress tick.
  tick() { this.blip(880, 880, 0.05, 'square', 0.07); }

  // A discovery lands: rising three-note arpeggio.
  discovery() {
    this.blip(523, 523, 0.12, 'sine', 0.2);
    setTimeout(() => this.blip(659, 659, 0.12, 'sine', 0.2), 90);
    setTimeout(() => this.blip(784, 784, 0.22, 'sine', 0.22), 180);
  }

  // Small chime for a completed scan or a recovered canister.
  pickup() { this.blip(660, 990, 0.14, 'sine', 0.2); }

  // Warning: low two-tone alarm.
  alarm() {
    this.blip(220, 220, 0.16, 'sawtooth', 0.12);
    setTimeout(() => this.blip(185, 185, 0.16, 'sawtooth', 0.12), 160);
  }

  // Hull impact: dull low thud.
  thud() { this.blip(140, 55, 0.18, 'triangle', 0.3); }

  // Docking: a calm resolved chord, note by note.
  dock() {
    this.blip(392, 392, 0.2, 'sine', 0.18);
    setTimeout(() => this.blip(494, 494, 0.2, 'sine', 0.18), 140);
    setTimeout(() => this.blip(587, 587, 0.34, 'sine', 0.2), 280);
  }
}
