// Gentle generative background music, synthesised with Web Audio (no audio files).
// A soft tanpura-like drone, slow warm pad chords, a sparse plucked melody on a
// Bhupali-style pentatonic scale with a soft echo, and the odd bird call outdoors.

const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);
const SA = 62; // D4
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // Sa Re Ga Pa Dha Sa' Re' Ga'
const CHORDS = [[0, 4, 7, 14], [-3, 4, 9, 12], [-5, 2, 7, 11], [-3, 0, 4, 9]]; // D add9, Bm7, G maj7, Bm/D

export class Music {
  constructor(ctx) {
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(ctx.destination);
    // a soft echo shared by the melody and the birds
    this.echo = ctx.createDelay(1.5); this.echo.delayTime.value = 0.42;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 1800;
    this.echo.connect(tone); tone.connect(fb); fb.connect(this.echo); tone.connect(this.out);
    this.padBus = ctx.createBiquadFilter(); this.padBus.type = 'lowpass'; this.padBus.frequency.value = 900; this.padBus.Q.value = 0.3; this.padBus.connect(this.out);
    this.drone();
    this.next = ctx.currentTime + 0.2; this.chordAt = this.next; this.chord = 0; this.birdAt = this.next + 3;
    this.outdoors = true;
    this.timer = setInterval(() => this.schedule(), 200);
  }

  /** tanpura-style drone on Sa and Pa, breathing slowly */
  drone() {
    const c = this.ctx, g = c.createGain(); g.gain.value = 0.05; g.connect(this.padBus);
    const lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = 0.13; depth.gain.value = 0.02; lfo.connect(depth); depth.connect(g.gain); lfo.start();
    for (const [m, d] of [[SA - 24, 0], [SA - 17, 3], [SA - 12, -4]]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = NOTE(m); o.detune.value = d;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
      o.connect(f); f.connect(g); o.start();
    }
  }

  pad(t, notes, len) {
    const c = this.ctx;
    for (const n of notes) for (const det of [-6, 6]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = NOTE(SA + n - 12); o.detune.value = det;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.018, t + 2.2); g.gain.setValueAtTime(0.018, t + len - 2); g.gain.linearRampToValueAtTime(0, t + len + 0.5);
      o.connect(g); g.connect(this.padBus); o.start(t); o.stop(t + len + 0.6);
    }
  }

  pluck(t, m, vel) {
    const c = this.ctx, g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 * vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + 2.4);
    for (const [mul, amp] of [[1, 1], [2, 0.3], [3, 0.12]]) {
      const o = c.createOscillator(), a = c.createGain(); o.type = 'sine'; o.frequency.value = NOTE(m) * mul; a.gain.value = amp;
      o.connect(a); a.connect(g); o.start(t); o.stop(t + 2.5);
    }
    const send = c.createGain(); send.gain.value = 0.5; g.connect(send); send.connect(this.echo);
    g.connect(this.out);
  }

  bird(t) {
    const c = this.ctx, n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1400;
    for (let i = 0; i < n; i++) {
      const s = t + i * (0.11 + Math.random() * 0.05), o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(base, s); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), s + 0.06);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.025, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0003, s + 0.09);
      o.connect(g); g.connect(this.out); g.connect(this.echo); o.start(s); o.stop(s + 0.1);
    }
  }

  schedule() {
    const c = this.ctx; if (c.state !== 'running' || this.level === 0) return;
    const ahead = c.currentTime + 0.6;
    while (this.chordAt < ahead) { this.pad(this.chordAt, CHORDS[this.chord % CHORDS.length], 8); this.chordAt += 8; this.chord++; }
    while (this.next < ahead) {
      if (Math.random() < 0.62) {
        const chord = CHORDS[(this.chord + CHORDS.length - 1) % CHORDS.length];
        // lean on chord tones, wander through the pentatonic scale otherwise
        const m = Math.random() < 0.45 ? SA + chord[Math.floor(Math.random() * chord.length)] % 12 + 12 : SA + SCALE[Math.floor(Math.random() * SCALE.length)];
        this.pluck(this.next, m, 0.6 + Math.random() * 0.4);
        if (Math.random() < 0.2) this.pluck(this.next + 0.2, m + (Math.random() < 0.5 ? 2 : -3), 0.45);
      }
      this.next += [0.6, 0.9, 1.2, 0.6][Math.floor(Math.random() * 4)];
    }
    if (this.outdoors && this.birdAt < ahead) { this.bird(this.birdAt); this.birdAt += 4 + Math.random() * 7; }
  }

  /** level 0..1 fades the whole mix; outdoors adds birdsong */
  set(level, outdoors) {
    this.outdoors = outdoors;
    if (level === this.level) return;
    this.level = level;
    this.out.gain.setTargetAtTime(level, this.ctx.currentTime, 0.8);
  }

  dispose() { clearInterval(this.timer); this.out.disconnect(); }
}
