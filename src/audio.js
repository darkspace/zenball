// All sound is synthesised in the browser, there are no sound files: water, a pentatonic koto, temple bell, bamboo and wood.
// The water and the koto notes are worked out once, just after the start, and then only played back. Effects are made as they happen.
// Every effect has a place in the garden: sound.at(position).splash() is heard from there, louder and wider as the camera
// comes near. Positions are three.js coordinates (x, height, -y). Only the quiet background koto has no place.
import { LITE } from './lite.js';
const SC = [146.83, 164.81, 196, 220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33, 659.26, 783.99, 880]; // D E G A B
const NEAR = { ref: 8, roll: .8, gain: 1.7 }, WATER = { ref: 3.5, roll: .9 }; // how fast a sound fades with distance: water much faster than the ball
const FALLS = [[-.35, 2.8, -7.15, .9], [-.35, 1.5, -6.3, .9], [-.35, .35, -5.3, 1.4]], STREAM = [[-.4, 0, -2.2, .5], [-.3, 0, 2.6, .5], [-.35, 0, 7.6, .5]]; // x, height, z, level: one source per step of the falls, three down the stream
export class Sound {
  constructor() { this.muted = localStorage.getItem('zenball.mute') === '1'; this.paused = false; this.started = false; this.last = {}; this.kb = {}; this.rolls = []; this.mel = { deg: 5 }; }
  get off() { return !this.c || this.muted; }
  start(ctx) { // ctx: an OfflineAudioContext when measuring levels
    if (!ctx) { this.started = true; if (this.muted || this.paused) return; }
    if (this.c) { this.resume(); return; } const c = this.c = ctx || new (window.AudioContext || window.webkitAudioContext)(LITE ? { latencyHint: .05 } : {}); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : .8; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const wet = c.sampleRate * 2, ir = c.createBuffer(2, wet, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < wet; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / wet / 1.4) ** 2.8 * Math.min(1, (1 - i / wet) * 8); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .32; this.rev.connect(rg).connect(this.out);
    const nb = this.noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), nd = nb.getChannelData(0); let b = 0; for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b = b * .96 + w * .04; nd[i] = w * .35 + b * 2.2; }
    this.amb = c.createGain(); this.amb.gain.value = 0; this.amb.connect(this.out); this.ready = this.waters().catch((e) => console.warn('water sound', e));
    this.bus = { dry: this.out, wet: this.rev };
    if (ctx) return;
    this.nextNote = c.currentTime + 2; this._notes = [...SC, ...SC.slice(0, 5).map((f) => f / 2), ...SC.slice(5).map((f) => f * 2)]; this.startMusic();
  }
  startMusic() {
    if (this.off || this.paused) return;
    if (!this.timer) this.timer = setInterval(() => this.music(), 200);
    if (!this._tune && this._notes?.length) { const tune = () => { this._tune = 0; if (this.off || this.paused) return; const f = this._notes.shift(); if (f) { this.string(f); if (this._notes.length) this._tune = setTimeout(tune, 120); } }; this._tune = setTimeout(tune, 300); } // so that no note has to be made in the middle of a rally
  }
  stopMusic() { clearInterval(this.timer); this.timer = 0; clearTimeout(this._tune); this._tune = 0; }
  quiet() { // silence rolling voices before suspending, so stale surface loops don't bleed back on unmute
    const c = this.c; if (!c) return; const T = c.currentTime;
    for (const r of this.rolls) { if (!r) continue; for (const k in r.g) { if (r.live[k]) { r.live[k] = 0; r.f[k].forEach(({ f }) => r.src.disconnect(f)); } r.g[k].gain.cancelScheduledValues(T); r.g[k].gain.setValueAtTime(0, T); } r.was = ''; r.put = 0; r.held = r.turn = 0; }
  }
  resume() {
    const c = this.c; if (this.off || this.paused) return; clearTimeout(this._susp); this.heard = 0;
    this.out.gain.setTargetAtTime(.8, c.currentTime, .05); if (this.nextNote < c.currentTime) this.nextNote = c.currentTime + .4;
    c.resume(); this.startMusic();
  }
  wake() { if (!this.off && !this.paused && this.c.state === 'suspended') this.resume(); }
  async waters() { // each stretch of water is mixed once into a loop, its end faded into its beginning. Lengths differ, so together they never repeat
    const c = this.c, sr = c.sampleRate, all = [...FALLS.map((w, i) => [w, [[1000 - i * 120, .5, .13, 1, 'bandpass'], [2900 - i * 250, .7, .055, .8, 'bandpass'], [300 - i * 40, .6, .17, .6, 'lowpass']]]), ...STREAM.map((w) => [w, [[620, 1.6, .16, .7, 'bandpass'], [1700, 1.8, .05, .5, 'bandpass']]])];
    const o = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(all.length, Math.ceil(sr * 13), sr), mix = o.createChannelMerger(all.length); mix.connect(o.destination);
    all.forEach(([w, bands], i) => { for (const [f, q, k, rate, type] of bands) { const s = o.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate; const fl = o.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = o.createGain(); gn.gain.value = k * w[3] * 1.2; const lfo = o.createOscillator(), lg = o.createGain(); lfo.frequency.value = .07 + Math.random() * .1; lg.gain.value = f * .22; lfo.connect(lg).connect(fl.frequency); lfo.start(); s.connect(fl).connect(gn).connect(mix, 0, i); s.start(0, Math.random() * 3); } });
    const r = await o.startRendering();
    all.forEach(([[x, y, z]], i) => { const d = r.getChannelData(i), n = Math.floor(sr * (9 + i * .57)), b = c.createBuffer(1, n, sr), e = b.getChannelData(0); e.set(d.subarray(0, n)); for (let k = 0; k < sr; k++) { const a = k / sr * Math.PI / 2; e[k] = d[k] * Math.sin(a) + d[n + k] * Math.cos(a); }
      const s = c.createBufferSource(), p = this.panner({ x, y, z }, WATER); s.buffer = b; s.loop = true; s.connect(p).connect(this.amb); s.start(); });
    this.amb.gain.setValueAtTime(0, c.currentTime); this.amb.gain.linearRampToValueAtTime(1, c.currentTime + 3);
  }
  panner(p, k = NEAR) { const n = this.c.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = k.ref; n.rolloffFactor = k.roll; this.put(n, p); return n; }
  put(n, p) { if (n.positionX) { n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; } else n.setPosition(p.x, p.y, p.z); }
  at(p, k = NEAR) { // the same instrument, played at a place in the garden
    if (this.off || !p) return this; const s = Object.create(this), g = this.c.createGain(), n = this.panner(p, k), w = this.c.createGain(); g.gain.value = NEAR.gain; w.gain.value = .45; g.connect(n).connect(this.out); n.connect(this.rev); g.connect(w).connect(this.rev); s.bus = { dry: g }; return s;
  }
  listen(m) { // m: the camera's world matrix. High above the table the ears sit part of the way down towards it, so left and right stay audible.
    if (this.off || (this.heard && this.c.currentTime - this.heard < .032)) return; /* about 30 times a second: every change makes the browser place every sound again */ const l = this.c.listener, fx = -m[8], fy = -m[9], fz = -m[10], d = Math.max(0, m[13] - 3) * .62, P = [m[12] + fx * d, m[13] + fy * d, m[14] + fz * d];
    if (l.positionX) [l.positionX, l.positionY, l.positionZ, l.forwardX, l.forwardY, l.forwardZ, l.upX, l.upY, l.upZ].forEach((a, i) => { const v = [...P, fx, fy, fz, m[4], m[5], m[6]][i]; if (Math.abs(a.value - v) > (i < 3 ? .04 : .008)) a.value = v; }); else { l.setPosition(...P); l.setOrientation(fx, fy, fz, m[4], m[5], m[6]); } this.heard = this.c.currentTime || 1e-6;
  }
  toggle() {
    this.muted = !this.muted; localStorage.setItem('zenball.mute', this.muted ? '1' : '0'); clearTimeout(this._susp);
    if (this.muted) {
      this.stopMusic();
      if (this.c) { const T = this.c.currentTime; if (this.c.state === 'running') { this.out.gain.setTargetAtTime(0, T, .03); this._susp = setTimeout(() => { if (this.muted && this.c) { this.quiet(); this.out.gain.setValueAtTime(0, this.c.currentTime); this.c.suspend(); } }, 180); } else { this.quiet(); this.out.gain.setValueAtTime(0, T); this.c.suspend(); } }
    } else if (this.started && !this.paused) { if (!this.c) this.start(); else this.resume(); }
    return this.muted;
  }
  pause(p) {
    this.paused = !!p; clearTimeout(this._susp);
    if (p) { this.stopMusic(); if (this.c) { if (this.muted) { this.quiet(); this.out.gain.setValueAtTime(0, this.c.currentTime); } this.c.suspend(); } }
    else if (this.started && !this.muted) { if (!this.c) this.start(); else this.resume(); }
  }
  gate(k, ms) { if (this.off) return false; const n = performance.now(); if (n - (this.last[k] || 0) < ms) return false; this.last[k] = n; return true; }
  pluck(f, g = .2, t = 0) { // Karplus–Strong rendered to a buffer, cached per pitch
    if (this.off) return; const c = this.c;
    const s = c.createBufferSource(); s.buffer = this.string(f); const a = c.createGain(); a.gain.value = g; s.connect(a); this.send(a); s.start(c.currentTime + t);
  }
  string(f, bright = f < SC[0] ? .7 : .55) { const c = this.c, key = f.toFixed(1); if (!this.kb[key]) { const sr = c.sampleRate, n = Math.floor(sr * 2.4), buf = c.createBuffer(1, n, sr), d = buf.getChannelData(0), N = Math.round(sr / f); const r = new Float32Array(N); let lp = 0; for (let i = 0; i < N; i++) { lp = lp * bright + (Math.random() * 2 - 1) * (1 - bright); r[i] = lp * 1.6; } let j = 0; for (let i = 0; i < n; i++) { const k = (j + 1) % N; d[i] = r[j]; r[j] = (r[j] * .52 + r[k] * .48) * .9965; j = k; } this.kb[key] = buf; } return this.kb[key]; }
  tone(f, g, dur, type = 'sine', t = 0, rev = true, f2) { if (this.off) return; const c = this.c, o = c.createOscillator(), a = c.createGain(), T = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, T); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + dur); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + .004); a.gain.exponentialRampToValueAtTime(.0001, T + dur); o.connect(a); this.send(a, rev); o.start(T); o.stop(T + dur + .05); }
  burst(f, q, g, dur, type = 'bandpass', t = 0, f2, rise = 0) { if (this.off) return; const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), a = c.createGain(), T = c.currentTime + t; s.buffer = this.noise; fl.type = type; fl.frequency.setValueAtTime(f, T); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, T + dur); fl.Q.value = q; if (rise) { a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + rise); } else a.gain.setValueAtTime(g, T); a.gain.exponentialRampToValueAtTime(.0001, T + dur); s.connect(fl).connect(a); this.send(a); s.start(T, Math.random() * 3); s.stop(T + dur + .05); }
  send(a, rev = true) { a.connect(this.bus.dry); if (rev && this.bus.wet) a.connect(this.bus.wet); }
  bell(f = 330, g = .16) { [[1, 1, 3.4], [2.01, .5, 2.4], [2.76, .42, 1.8], [4.07, .2, 1.1], [5.43, .14, .7]].forEach(([m, a, d]) => this.tone(f * m, g * a, d)); }
  wood(v = 1, f = 620) { this.tone(f, .22 * v, .09, 'triangle', 0, true, f * .7); this.burst(f * 2.2, 3, .22 * v, .04); }
  splash(v = .5) { if (!this.gate('spl', 90)) return; this.burst(1300, .8, .10 * v, .28); this.tone(520 + Math.random() * 300, .05 * v, .16, 'sine', .02, true, 1100); }
  thud(v = 1) { // a padded mallet on a hollow log: a low push, a little body that small speakers can play, no click
    this.tone(118, .34 * v, .24, 'sine', 0, true, 54); this.tone(225, .20 * v, .13, 'sine', 0, true, 128); this.burst(320, .7, .22 * v, .07, 'lowpass');
  }
  plunge(v = 1) { // through the waterfall: a rush, the sheet closing behind the ball, then drops ringing as they fall
    if (!this.gate('plunge', 250)) return; this.burst(420, .7, .34 * v, .34, 'bandpass', 0, 2100, .09); this.burst(2600, .5, .17 * v, .75, 'bandpass', .09, 700, .03); this.burst(260, .6, .30 * v, .4, 'lowpass', .07); this.tone(210, .16 * v, .26, 'sine', .07, true, 92);
    for (let i = 0, t = .2; i < 11; i++) { const f = SC[3 + Math.floor(Math.random() * 8)] * (i % 3 ? 4 : 2); this.tone(f, .14 * v * .86 ** i, .10 + Math.random() * .09, 'sine', t, true, f * 1.22); t += .035 + i * .011 + Math.random() * .03; }
  }
  flip(on) { if (this.off) return; this.wood(on ? .42 : .16, on ? 300 : 240); }
  note(up = 1) { const m = this.mel; m.deg = Math.max(2, Math.min(SC.length - 1, m.deg + (Math.random() < .62 ? up : -up) * (1 + (Math.random() < .3)))); if (m.deg >= SC.length - 1) m.deg = 6; return SC[m.deg]; }
  hit(kind, v = 1) {
    if (!this.gate(kind, 45)) return;
    if (kind === 'lantern') { this.bell([392, 440, 587.33][Math.floor(Math.random() * 3)], .11); } else if (kind === 'sling') { this.pluck(this.note(), .19); this.thud(.75 + .25 * Math.min(1, v / 12)); } else if (kind === 'post') { const k = Math.min(1, v / 13); if (k > .12) this.thud(.75 * k); } else if (kind === 'tile') { this.wood(.9, 880); this.pluck(this.note(1) * 2, .16, .02); } else if (kind === 'wheel') { this.wood(.5, 420); this.wood(.3, 500); } else if (kind === 'wall' || kind === 'flipHit' || kind === 'guide') { const k = Math.min(1, v / 14); if (k > .12) this.wood(.35 * k, 210 + Math.random() * 60); } else if (kind === 'clack') { this.tone(2100, .08, .08, 'sine'); this.tone(3300, .05, .05); }
  }
  run(notes, gap = .09, g = .2) { notes.forEach((n, i) => this.pluck(SC[n], g, i * gap)); }
  ramp() { this.run([7, 8, 10, 12], .07, .18); }
  flow(n) { // Flow ×n: two koto notes lift into a glass wind bell, one step up the scale for every link in the chain. From ×6, the most it can multiply, a second bell joins in.
    const d = Math.min(SC.length - 1, 5 + n), glass = (f, g, t) => [[1, 1, 2.2], [2, .32, 1.4], [3.01, .14, .8]].forEach(([m, a, s]) => this.tone(f * m, g * a, s, 'sine', t)); this.pluck(SC[d - 2], .15); this.pluck(SC[d - 1], .16, .08); this.pluck(SC[d], .18, .16); glass(SC[d] * 2, .12, .16); if (n >= 6) glass(SC[d - 2] * 2, .07, .30);
  }
  drain() { this.tone(300, .12, 1.4, 'sine', 0, true, 90); this.run([7, 5, 4, 2, 0], .16, .16); }
  roll(i, on, speed = 0, p, o = {}) { // each ball's own voice, fed every frame. on: what it rolls on (sand, bamboo, wire, pool) or nothing; o: { gone: distance along the ramp, veil: behind the waterfall }
    if (this.off) return; const c = this.c; let r = this.rolls[i];
    if (!r) { if (!on) return; r = this.rolls[i] = { g: {}, f: {}, lp: c.createBiquadFilter(), n: this.panner(p), held: 0, tick: 0, src: c.createBufferSource(), live: {} }; const s = r.src; s.buffer = this.noise; s.loop = true; r.lp.type = 'lowpass'; r.lp.frequency.value = 16000; if (r.lp.frequency.automationRate) r.lp.frequency.automationRate = 'k-rate'; r.lp.Q.value = .4; r.lp.connect(r.n).connect(this.out);
      for (const [k, q, h] of [['sand', .9], ['bamboo', 5, 2.55], ['wire', 16, 1.52], ['pool', 3.5]]) { const g = r.g[k] = c.createGain(); g.gain.value = 0; g.connect(r.lp); r.f[k] = [1, h].filter(Boolean).map((m) => { const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q; if (f.frequency.automationRate) f.frequency.automationRate = 'k-rate'; f.connect(g); return { f, m }; }); }
      s.start(0, i); r.voice = Object.create(this); r.voice.bus = { dry: r.lp }; }
    const T = c.currentTime, G = NEAR.gain, v = Math.min(1, speed / 16); let level = 0, pitch = 0;
    if (on === 'sand') { level = Math.min(.05, speed * .0022) * G; pitch = 170 + speed * 24; } else if (on === 'bamboo') { level = .17 * v ** .8 * G; pitch = 250 + speed * 7; } else if (on === 'wire') { level = .60 * v ** .8 * G; pitch = 1250 + speed * 22; }
    if (on === 'pool') { r.held += o.dt || 0; const q = r.held; r.turn = (r.turn || 0) + (o.dt || 0) * (8 + q * 7); level = Math.min(1, q * 4) * (.17 + .09 * Math.sin(r.turn)) * G; pitch = 380 + q * 130 + 150 * Math.sin(r.turn); } else r.held = r.turn = 0; // the moon pool swirls faster and higher until it lets go
    for (const k in r.g) { // only the surface under the ball is worked out; the one it left fades, then rests
      if (k === on) { if (!r.live[k]) r.f[k].forEach(({ f }) => r.src.connect(f)); r.live[k] = T; r.g[k].gain.setTargetAtTime(level, T, .04); } else if (r.live[k]) { if (r.was === k) r.g[k].gain.setTargetAtTime(0, T, .06); if (T - r.live[k] > .5) { r.live[k] = 0; r.f[k].forEach(({ f }) => r.src.disconnect(f)); } }
    }
    r.was = on; if (!on) return;
    if (pitch) r.f[on].forEach(({ f, m }) => f.frequency.setTargetAtTime(pitch * m, T, .05)); if (!(T - r.put < .032)) { this.put(r.n, p); r.put = T; } r.lp.frequency.setTargetAtTime(o.veil ? 420 : 16000, T, o.veil ? .07 : .02);
    if (on === 'bamboo' || on === 'wire') { const n = Math.floor(o.gone / (on === 'wire' ? .85 : .5)); if (n !== r.tick && speed > .6) { const w = .4 + .6 * v; if (on === 'wire') { const f = 1500 + (n * 7 % 5) * 90; r.voice.tone(f, .055 * w, .16, 'sine', 0, false); r.voice.tone(f * 2.7, .018 * w, .07, 'sine', 0, false); } else { const f = 300 + (n * 7 % 5) * 26; r.voice.tone(f, .15 * w, .06, 'triangle', 0, false, f * .8); r.voice.burst(f * 2.4, 4, .10 * w, .03); } } r.tick = n; } // knots in the bamboo, rings on the wire
  }
  music() { if (this.off || this.c.state !== 'running') return; const c = this.c; while (this.nextNote < c.currentTime + .4) { const t = Math.max(0, this.nextNote - c.currentTime); if (Math.random() < .8) { this.pluck(SC[Math.floor(Math.random() * 9)], .055 + Math.random() * .03, t); if (Math.random() < .3) this.pluck(SC[Math.floor(Math.random() * 5)] / 2, .06, t + .03); } if (Math.random() < .12) { const f = SC[5 + Math.floor(Math.random() * 5)]; this.tone(f, .022, 3.2, 'sine', t); this.tone(f * 1.004, .016, 3.2, 'triangle', t + .04); } this.nextNote += [.6, .9, 1.2, 1.8, 2.7][Math.floor(Math.random() * 5)]; } }
}
