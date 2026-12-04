// Tiny WebAudio synthesizer. No sample files: every cue is oscillators and filtered noise
// shaped by short envelopes through one master gain.

const MASTER_LEVEL = 0.34;

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  resume() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : MASTER_LEVEL;
        this.master.connect(this.ctx.destination);
        this.buildNoise();
      } catch {
        this.ctx = null;
        this.master = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER_LEVEL, this.ctx.currentTime, 0.02);
    }
  }

  buildNoise() {
    const frames = Math.floor(this.ctx.sampleRate * 0.4);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  ready() {
    if (this.muted) return null;
    if (!this.ctx || !this.master) {
      this.resume();
      if (!this.ctx || !this.master) return null;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  tone(type, from, to, duration, volume, delay = 0, cutoff = 0) {
    const ctx = this.ctx;
    const start = ctx.currentTime + 0.001 + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    let tail = osc;
    if (cutoff > 0) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      osc.connect(filter);
      tail = filter;
    }
    tail.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  noise(duration, volume, cutoff, delay = 0) {
    if (!this.noiseBuffer) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + 0.001 + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(80, cutoff), start);
    filter.frequency.exponentialRampToValueAtTime(120, start + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  guard(fn) {
    if (!this.ready()) return;
    try {
      fn();
    } catch {
      /* audio is decorative */
    }
  }

  // Short scanner blip; played while the survey beam sweeps.
  scanTick() {
    this.guard(() => {
      const pitch = 1080 + Math.random() * 260;
      this.tone('triangle', pitch, pitch + 340, 0.055, 0.05);
    });
  }

  // Scanner lock-on confirmation.
  scanDone() {
    this.guard(() => {
      this.tone('sine', 660, 660, 0.1, 0.09);
      this.tone('sine', 990, 990, 0.16, 0.08, 0.07);
    });
  }

  // Discovery fanfare: rising four-note arpeggio with a soft pad underneath.
  discovery() {
    this.guard(() => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((note, i) => this.tone('sine', note, note, 0.5, 0.12, i * 0.085));
      this.tone('triangle', 130.81, 130.81, 0.9, 0.06, 0);
      this.tone('sine', 1318.5, 1318.5, 0.6, 0.045, 0.34);
    });
  }

  // Canister hauled aboard: two quick rising chirps.
  pickup() {
    this.guard(() => {
      this.tone('triangle', 620, 700, 0.1, 0.1);
      this.tone('triangle', 850, 1120, 0.14, 0.09, 0.09);
      this.noise(0.12, 0.05, 900, 0.02);
    });
  }

  // Warning klaxon for hull hits and empty tanks.
  alarm() {
    this.guard(() => {
      this.tone('sawtooth', 240, 220, 0.12, 0.07, 0, 1100);
      this.tone('sawtooth', 170, 150, 0.16, 0.07, 0.15, 900);
    });
  }

  // Rock strike: low body thump plus grit.
  thud() {
    this.guard(() => {
      this.noise(0.32, 0.22, 520);
      this.tone('sine', 130, 44, 0.34, 0.2);
    });
  }

  // Generic interface click.
  click() {
    this.guard(() => {
      this.tone('square', 900, 760, 0.035, 0.035, 0, 2400);
    });
  }

  // Docking clamp.
  dock() {
    this.guard(() => {
      this.tone('sine', 392, 392, 0.3, 0.09);
      this.tone('sine', 587.33, 587.33, 0.5, 0.08, 0.16);
      this.noise(0.18, 0.08, 600);
    });
  }

  // Aliases for callers that may reach for them.
  scan() {
    this.scanTick();
  }

  tick() {
    this.scanTick();
  }

  cache() {
    this.pickup();
  }

  warn() {
    this.alarm();
  }
}
