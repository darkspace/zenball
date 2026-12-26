// All sound is synthesised: water, a pentatonic koto, temple bell, bamboo and wood.
const SC = [146.83, 164.81, 196, 220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33, 659.26, 783.99, 880]; // D E G A B
export class Sound {
  constructor() { this.muted = localStorage.getItem('zenball.mute') === '1'; this.last = {}; this.deg = 5; }
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const ir = c.createBuffer(2, c.sampleRate * 2.8, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2.8; } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .32; this.rev.connect(rg).connect(this.out);
    const nb = this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), nd = nb.getChannelData(0); let b = 0; for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b = b * .96 + w * .04; nd[i] = w * .35 + b * 2.2; }
    this.amb = c.createGain(); this.amb.gain.value = 0; this.amb.gain.linearRampToValueAtTime(1, c.currentTime + 3); this.amb.connect(this.out);
    for (const [f, q, g, rate, type] of [[900, .5, .055, 1, 'bandpass'], [2600, .7, .022, .8, 'bandpass'], [260, .6, .085, .6, 'lowpass']]) { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = rate; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = c.createGain(); gn.gain.value = g; const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .07 + Math.random() * .1; lg.gain.value = f * .22; lfo.connect(lg).connect(fl.frequency); lfo.start(); s.connect(fl).connect(gn).connect(this.amb); s.start(); }
    this.nextNote = c.currentTime + 2; this.timer = setInterval(() => this.music(), 200);
  }
  toggle() { this.muted = !this.muted; localStorage.setItem('zenball.mute', this.muted ? '1' : '0'); if (this.c) this.out.gain.setTargetAtTime(this.muted ? 0 : .8, this.c.currentTime, .05); return this.muted; }
  pause(p) { if (this.c) p ? this.c.suspend() : this.c.resume(); }
  gate(k, ms) { const n = performance.now(); if (n - (this.last[k] || 0) < ms) return false; this.last[k] = n; return !!this.c; }
  pluck(f, g = .2, t = 0, bright = .5) { // Karplus–Strong rendered to a buffer, cached per pitch
    const c = this.c; if (!c) return; const key = f.toFixed(1); this.kb ||= {}; if (!this.kb[key]) { const sr = c.sampleRate, n = Math.floor(sr * 2.4), buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0), N = Math.round(sr / f); const r = new Float32Array(N); let lp = 0; for (let i = 0; i < N; i++) { lp = lp * bright + (Math.random() * 2 - 1) * (1 - bright); r[i] = lp * 1.6; } let j = 0; for (let i = 0; i < n; i++) { const k = (j + 1) % N; d[i] = r[j]; r[j] = (r[j] * .52 + r[k] * .48) * .9965; j = k; } this.kb[key] = buf; }
    const s = c.createBufferSource(); s.buffer = this.kb[key]; const a = c.createGain(); a.gain.value = g; s.connect(a); a.connect(this.out); a.connect(this.rev); s.start(c.currentTime + t);
  }
  tone(f, g, dur, type = 'sine', t = 0, rev = true, f2) { const c = this.c; if (!c) return; const o = c.createOscillator(), a = c.createGain(), T = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, T); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + dur); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + .004); a.gain.exponentialRampToValueAtTime(.0001, T + dur); o.connect(a); a.connect(this.out); if (rev) a.connect(this.rev); o.start(T); o.stop(T + dur + .05); }
  burst(f, q, g, dur, type = 'bandpass', t = 0) { const c = this.c; if (!c) return; const s = c.createBufferSource(), fl = c.createBiquadFilter(), a = c.createGain(), T = c.currentTime + t; s.buffer = this.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q; a.gain.setValueAtTime(g, T); a.gain.exponentialRampToValueAtTime(.0001, T + dur); s.connect(fl).connect(a); a.connect(this.out); a.connect(this.rev); s.start(T, Math.random() * 3); s.stop(T + dur + .05); }
  bell(f = 330, g = .16) { [[1, 1, 3.4], [2.01, .5, 2.4], [2.76, .42, 1.8], [4.07, .2, 1.1], [5.43, .14, .7]].forEach(([m, a, d]) => this.tone(f * m, g * a, d)); }
  wood(v = 1, f = 620) { this.tone(f, .22 * v, .09, 'triangle', 0, true, f * .7); this.burst(f * 2.2, 3, .22 * v, .04); }
  splash(v = .5) { if (!this.gate('spl', 90)) return; this.burst(1300, .8, .10 * v, .28); this.tone(520 + Math.random() * 300, .05 * v, .16, 'sine', .02, true, 1100); }
  flip(on) { if (!this.c) return; this.wood(on ? .42 : .16, on ? 300 : 240); }
  note(up = 1) { this.deg = Math.max(2, Math.min(SC.length - 1, this.deg + (Math.random() < .62 ? up : -up) * (1 + (Math.random() < .3)))); if (this.deg >= SC.length - 1) this.deg = 6; return SC[this.deg]; }
  hit(kind, v = 1) {
    if (!this.gate(kind, 45)) return;
    if (kind === 'lantern') { this.bell([392, 440, 587.33][Math.floor(Math.random() * 3)], .11); } else if (kind === 'sling') { this.pluck(this.note(), .28); this.wood(.3, 180); } else if (kind === 'tile') { this.wood(.9, 880); this.pluck(this.note(1) * 2, .16, .02); } else if (kind === 'wheel') { this.wood(.5, 420); this.wood(.3, 500); } else if (kind === 'wall' || kind === 'post' || kind === 'guide') { const k = Math.min(1, v / 14); if (k > .12) this.wood(.35 * k, 210 + Math.random() * 60); } else if (kind === 'clack') { this.tone(2100, .08, .08, 'sine'); this.tone(3300, .05, .05); }
  }
  run(notes, gap = .09, g = .2) { notes.forEach((n, i) => this.pluck(SC[n], g, i * gap)); }
  drain() { this.tone(300, .12, 1.4, 'sine', 0, true, 90); this.run([7, 5, 4, 2, 0], .16, .16); }
  roll(speed) { // ball-on-sand rumble, fed every frame
    if (!this.c) return; if (!this.rn) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; this.rf = this.c.createBiquadFilter(); this.rf.type = 'bandpass'; this.rf.Q.value = .9; this.rn = this.c.createGain(); this.rn.gain.value = 0; s.connect(this.rf).connect(this.rn).connect(this.out); s.start(); }
    const T = this.c.currentTime; this.rn.gain.setTargetAtTime(Math.min(.05, speed * .0022), T, .06); this.rf.frequency.setTargetAtTime(170 + speed * 24, T, .06);
  }
  music() { const c = this.c; if (c.state !== 'running') return; while (this.nextNote < c.currentTime + .4) { const t = Math.max(0, this.nextNote - c.currentTime); if (Math.random() < .8) { this.pluck(SC[Math.floor(Math.random() * 9)], .055 + Math.random() * .03, t, .6); if (Math.random() < .3) this.pluck(SC[Math.floor(Math.random() * 5)] / 2, .06, t + .03, .7); } if (Math.random() < .12) { const f = SC[5 + Math.floor(Math.random() * 5)]; this.tone(f, .022, 3.2, 'sine', t); this.tone(f * 1.004, .016, 3.2, 'triangle', t + .04); } this.nextNote += [.6, .9, 1.2, 1.8, 2.7][Math.floor(Math.random() * 5)]; } }
}
