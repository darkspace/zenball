// The living garden: birds by day, a dove and first crickets at dusk, crickets and a frog at night, wind in the bamboo, butterfly wings.
// Hours: 0 dawn, 1 noon, 2 dusk, 3 night. Everything has a place, like the rest of the sound.
const FAR = { ref: 16, roll: .6 }, CLOSE = { ref: 2.5, roll: 1.1 }, P = (x, y, z) => ({ x, y, z }), rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const TREES = [P(-10, 5, -8), P(9, 6, -11), P(11, 4, 2), P(-11, 4, 3), P(2, 7, -14)], GROVE = [P(-4.6, 2, -8), P(4.4, 2, -7.5), P(4.6, 1.5, -2)], POND = [P(-1.5, .1, 3.4), P(.9, .1, 5.8)];
const CICADA = [0, 1, .25, 0], CRICKET = [0, 0, .45, 1], GAP = { bird: [[3, 8], [7, 15], null, null], dove: [null, null, [8, 17], null], frog: [null, null, null, [8, 18]] };
export class Life {
  constructor(sound) { this.s = sound; this.t = { bird: 2.5, dove: 4, frog: 5, wind: 6 }; }
  start() {
    const s = this.s, c = s.c; this.on = true;
    this.cicadas = [P(-9, 4, -5), P(9, 4, -3)].map((p, i) => { const n = s.panner(p, FAR), g = c.createGain(), am = c.createGain(), f = c.createBiquadFilter(), src = c.createBufferSource(), o = c.createOscillator(), og = c.createGain(), sw = c.createOscillator(), sg = c.createGain(); src.buffer = s.noise; src.loop = true; f.type = 'bandpass'; f.frequency.value = 3300 + i * 350; f.Q.value = 9; am.gain.value = .5; o.frequency.value = 38 + i * 7; og.gain.value = .32; sw.frequency.value = .09 + i * .04; sg.gain.value = .18; o.connect(og).connect(am.gain); sw.connect(sg).connect(am.gain); src.connect(f).connect(am).connect(g).connect(n).connect(s.out); g.gain.value = 0; src.start(0, i); o.start(); sw.start(); return g; });
    this.crickets = [P(-4.4, .3, 8.6), P(4.3, .4, -1.5), P(-4.2, .6, -5)].map((p, i) => { const n = s.panner(p, { ref: 6, roll: .8 }), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 2550 + i * 270; g.gain.value = 0; o.connect(g).connect(n).connect(s.out); g.connect(s.rev); o.start(); return { g, next: 1 + i * 1.7, left: 0, gap: .62 + i * .09 }; });
    this.winds = [-1, 1].map((k) => { const n = s.panner(P(k * 9, 4, -3), FAR), f = c.createBiquadFilter(), g = c.createGain(), src = c.createBufferSource(); src.buffer = s.noise; src.loop = true; src.playbackRate.value = .7 + k * .07; f.type = 'bandpass'; f.Q.value = .8; f.frequency.value = 320; g.gain.value = .02; src.connect(f).connect(g).connect(n).connect(s.out); src.start(0, 1 + k); return { f, g }; });
  }
  update(dt, hour) {
    const s = this.s; if (s.off) return; if (!this.on) this.start(); const T = s.c.currentTime, due = (k, lo, hi) => (this.t[k] -= dt) <= 0 && (this.t[k] = rnd(lo, hi));
    this.cicadas.forEach((g) => g.gain.setTargetAtTime(CICADA[hour] * .22, T, 2.5));
    for (const k of ['bird', 'dove', 'frog']) { const g = GAP[k][hour]; if (g && due(k, ...g)) this[k](); }
    for (const c of this.crickets) if (CRICKET[hour] && (c.next -= dt) <= 0) { if (c.left <= 0) c.left = Math.floor(rnd(5, 14)); this.chirp(c.g.gain, T, CRICKET[hour] * .058); c.next = --c.left > 0 ? c.gap * rnd(.95, 1.05) : rnd(2, 6); }
    if (due('wind', 14, 28)) this.gust();
  }
  chirp(g, T, v) { for (let i = 0; i < 3; i++) { const t = T + .01 + i * .048; g.setValueAtTime(0, t); g.linearRampToValueAtTime(v, t + .010); g.linearRampToValueAtTime(0, t + .034); } }
  whistle(s, pts, g, t = 0, soft = .02) { // pts: [seconds, pitch] pairs
    if (s.off) return; const c = s.c, o = c.createOscillator(), a = c.createGain(), T = c.currentTime + t, end = pts.at(-1)[0]; o.frequency.setValueAtTime(pts[0][1], T); for (const [q, f] of pts.slice(1)) o.frequency.exponentialRampToValueAtTime(f, T + q); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(g, T + soft); a.gain.setValueAtTime(g, T + Math.max(soft, end - .05)); a.gain.linearRampToValueAtTime(0, T + end + .02); o.connect(a); s.send(a); o.start(T); o.stop(T + end + .05);
  }
  bird(kind = pick(['warbler', 'tweet', 'tweet', 'trill'])) {
    if (this.s.off) return; const s = this.s.at(pick(TREES), FAR), k = rnd(.94, 1.06);
    if (kind === 'warbler') { this.whistle(s, [[0, 1120 * k], [.85, 1135 * k]], .026, 0, .5); [[.98, [[0, 1500], [.07, 2150]]], [1.09, [[0, 2300], [.09, 1750]]], [1.22, [[0, 1700], [.10, 2050], [.24, 1450]]]].forEach(([t, p]) => this.whistle(s, p.map(([a, f]) => [a, f * k]), .034, t)); } // the Japanese bush warbler: "hooo, hokekyo"
    else if (kind === 'tweet') { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) this.whistle(s, [[0, 2100 * k], [.05, 2750 * k], [.12, 2250 * k]], .032, i * .19); }
    else for (let i = 0; i < 7; i++) this.whistle(s, [[0, (2500 - i * 95) * k], [.05, (2200 - i * 95) * k]], .05, i * .085);
  }
  dove() { if (this.s.off) return; const s = this.s.at(pick(TREES), FAR); [[0, .22, 430], [.34, .20, 455], [.68, .6, 415]].forEach(([t, d, f]) => { this.whistle(s, [[0, f * .94], [d * .3, f], [d, f * .92]], .036, t, .07); }); }
  frog(p = pick(POND)) { // two soft croaks: a pulsed reed through a round throat
    if (this.s.off) return; const s = this.s.at(p, { ref: 6, roll: .8 }), c = s.c; for (const t0 of [0, .52]) { const T = c.currentTime + t0, o = c.createOscillator(), f = c.createBiquadFilter(), a = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(92, T); o.frequency.linearRampToValueAtTime(112, T + .3); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(420, T); f.frequency.linearRampToValueAtTime(640, T + .3); a.gain.setValueAtTime(0, T); for (let i = 0; i < 9; i++) { a.gain.linearRampToValueAtTime(.25 * Math.sin((i + 1) / 10 * Math.PI), T + i * .034 + .012); a.gain.linearRampToValueAtTime(.01, T + i * .034 + .032); } a.gain.linearRampToValueAtTime(0, T + .34); o.connect(f).connect(a); s.send(a); o.start(T); o.stop(T + .36); }
  }
  gust() { // wind crosses the garden from one side to the other, and the bamboo answers
    if (this.s.off || !this.on) return; const c = this.s.c, T = c.currentTime, v = rnd(.09, .14), way = Math.random() < .5 ? 0 : 1; this.winds.forEach(({ f, g }, i) => { const t = T + (i === way ? 0 : 1.3); g.gain.setTargetAtTime(v, t, .9); g.gain.setTargetAtTime(.02, t + 2.8, 1.7); f.frequency.setTargetAtTime(rnd(480, 620), t, 1.1); f.frequency.setTargetAtTime(320, t + 2.8, 1.6); });
    const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) this.creak(pick(GROVE), 1.4 + i * rnd(.8, 1.3)); if (Math.random() < .6) { const s = this.s.at(pick(GROVE)); s.tone(rnd(300, 420), .07, .12, 'triangle', rnd(2, 3.2), true, 260); }
  }
  creak(p, t = 0) { if (this.s.off) return; const s = this.s.at(p), c = s.c, T = c.currentTime + t, d = rnd(.35, .6), o = c.createOscillator(), f = c.createBiquadFilter(), a = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(rnd(24, 30), T); o.frequency.linearRampToValueAtTime(rnd(44, 58), T + d); f.type = 'bandpass'; f.Q.value = 7; f.frequency.setValueAtTime(rnd(420, 520), T); f.frequency.linearRampToValueAtTime(rnd(620, 760), T + d); a.gain.setValueAtTime(0, T); a.gain.linearRampToValueAtTime(.42, T + d * .4); a.gain.linearRampToValueAtTime(0, T + d); o.connect(f).connect(a); s.send(a); o.start(T); o.stop(T + d + .05); }
  wings(p, startled) { // a startled flurry carries across the table; an ordinary take-off is only heard up close
    if (!this.s.gate(startled ? 'flurry' : 'wings', 120)) return; const s = this.s.at(p, startled ? undefined : CLOSE), n = startled ? 11 : 7; for (let i = 0; i < n; i++) s.burst(rnd(620, 900), .9, (startled ? .45 : .38) * (1 - i / n * .75), .045, 'bandpass', i * (.052 + i * .0015), 420, .012);
  }
}
