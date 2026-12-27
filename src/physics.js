// Table physics. Balls roll on a tilted plane (2D + a little height) and switch to 1D motion
// along a 3D curve when they enter a bamboo chute or wireform. No DOM, so it runs in Node tests.
import L from './layout.json' with { type: 'json' };
import RAILS from './rails.json' with { type: 'json' };

export const STEP = 1 / 960;
export const T = {            // tuning
  g: 13.5, gRamp: 20, drag: 0.10, railDrag: 0.16, wall: 0.42, post: 0.62, target: 0.4,
  flipUp: 19, flipDown: 13, flipE: 0.30, sling: 10.5, lantern: 10, maxV: 34, zFall: 70, kick: 17,
};
const RAD = Math.PI / 180, R = L.ballR;

function buildRail(name, { pts, split }) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const len = s.at(-1);
  const at = (q) => {
    q = Math.min(Math.max(q, 0), len);
    let a = 0, b = s.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= q) a = m; else b = m; }
    const d = s[b] - s[a] || 1, t = (q - s[a]) / d, P = pts[a], Q = pts[b];
    return { x: P[0] + (Q[0] - P[0]) * t, y: P[1] + (Q[1] - P[1]) * t, h: P[2] + (Q[2] - P[2]) * t, tx: (Q[0] - P[0]) / d, ty: (Q[1] - P[1]) / d, th: (Q[2] - P[2]) / d };
  };
  return { name, pts, len, wire: s[Math.min(split, s.length - 1)], at };
}

export class Table {
  constructor() {
    this.balls = []; this.events = []; this.time = 0; this.segs = []; this.circles = []; this.nextId = 1; this.poolLock = 0;
    this.rails = Object.fromEntries(Object.entries(RAILS).map(([k, v]) => [k, buildRail(k, v)]));
    const line = (pts, o, closed) => { for (let i = 0; i + 1 < pts.length + (closed ? 1 : 0); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], r: 0.03, e: T.wall, tag: 'wall', ...o }); } };
    const bankSeg = (a, b) => L.banks.some((k) => Math.hypot(a[0] - k.from[0], a[1] - k.from[1]) < 0.01 && Math.hypot(b[0] - k.to[0], b[1] - k.to[1]) < 0.01);
    for (const pts of Object.values(L.walls)) for (let i = 0; i + 1 < pts.length; i++) if (!bankSeg(pts[i], pts[i + 1])) line([pts[i], pts[i + 1]], {});
    line([L.walls.left.at(-1), L.walls.top[0]], {}); line([L.walls.top.at(-1), L.walls.right.at(-1)], {});
    L.guides.forEach((g) => line(g.pts, { r: g.r, tag: 'guide', e: 0.3 }));
    L.slings.forEach((s) => { const [a, b, c] = s.pts; line([a, b, c], { r: s.r, tag: 'post', e: T.post }); line([a, c], { r: s.r, tag: 'sling', id: s.id, e: T.post }); });
    L.stones.forEach((q) => line([[q.x, q.y - .01], [q.x, q.y + .01]], { r: q.r, tag: 'guide', e: 0.3 })); // mossy stones that narrow the gutter mouths
    this.kickers = L.kickers.map((k) => ({ ...k, ready: false, ball: null, t: 0 }));
    L.bridges.forEach((b) => b.posts.forEach((p) => line([[p[0], p[1]], [p[2], p[3]]], { r: 0.09, tag: 'bridge', e: 0.5 })));
    L.banks.forEach((k) => {
      for (let i = 0; i < k.n; i++) {
        const f = (t) => [k.from[0] + (k.to[0] - k.from[0]) * t, k.from[1] + (k.to[1] - k.from[1]) * t];
        line([f(i / k.n), f((i + 1) / k.n)], { tag: 'tile', id: k.id, i, e: T.target });
      }
    });
    L.lanterns.forEach((l) => this.circles.push({ x: l.x, y: l.y, r: l.r, id: l.id, cool: 0 }));
    this.flippers = L.flippers.map((f) => ({ ...f, a: f.rest * RAD, w: 0, on: false, dir: Math.sign(f.up - f.rest), a0: f.rest * RAD, a1: f.up * RAD }));
    this.rolls = L.rollovers; { const r = this.rails.right; let q = 0; while (q < r.len && !(r.at(q).th <= 0.02 && r.at(q).y < 7.2)) q += 0.01; r.falls = q; q = 0; while (q < r.falls && !(r.at(q).y > 7.5 && r.at(q).x < L.cx + 0.95)) q += 0.01; r.veil = q; } // where the torii ramp takes the ball behind the waterfall (veil) and out through it (falls)
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  addBall(rail = 'shooter') {
    const b = { id: this.nextId++, x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, mode: 'rail', rail: this.rails[rail], s: 0, sv: 0, lat: 0, still: 0, over: null, age: 0, ground: true };
    this.balls.push(b); this.place(b); return b;
  }
  place(b) { const p = b.rail.at(b.s); b.x = p.x; b.y = p.y; b.z = p.h; b.vx = p.tx * b.sv; b.vy = p.ty * b.sv; return p; }
  rise() { const b = this.addBall('shooter'); Object.assign(b, { mode: 'held', x: L.pool.x, y: L.pool.y, z: 0, vx: 0, vy: 0, deep: true }); return b; } // a ball carried back by the stream, waiting under the moon pool
  inLane() { return this.balls.find((b) => b.mode === 'rail' && b.rail.name === 'shooter' && b.s < 0.05 && Math.abs(b.sv) < 0.5); }
  launch(speed) { const b = this.inLane(); if (b) { b.sv = speed; b.fresh = true; this.emit('launch', { speed }); } return b; }
  setFlipper(id, on) { const f = this.flippers.find((q) => q.id === id); if (f && f.on !== on) { f.on = on; this.emit('flip', { id, on }); } }
  nudge(dx, dy) { for (const b of this.balls) if (b.mode === 'free') { b.vx += dx; b.vy += dy; } }
  arm(id, on = true) { const k = this.kickers.find((q) => q.id === id); if (k.ready !== on) { k.ready = on; this.emit('arm', { id, on }); } } // a ready bamboo pipe catches one ball at the foot of its gutter and tips it back up
  release(b, vx, vy) { b.mode = 'free'; b.vx = vx; b.vy = vy; b.z = 0; b.vz = 0; this.poolLock = this.time + 0.7; this.emit('eject', { x: b.x, y: b.y }); }

  update(dt) { this.acc = Math.min((this.acc || 0) + dt, 0.05); while (this.acc >= STEP) { this.step(STEP); this.acc -= STEP; } }
  step(h) {
    this.time += h;
    for (const f of this.flippers) {
      const goal = f.on ? f.a1 : f.a0, dir = f.on ? f.dir : -f.dir, sp = f.on ? T.flipUp : T.flipDown;
      if ((goal - f.a) * dir > 1e-6) { f.w += Math.sign(dir * sp - f.w) * 2600 * h; if (Math.abs(f.w) > sp) f.w = Math.sign(f.w) * sp; f.a += f.w * h; if ((goal - f.a) * dir <= 0) { f.a = goal; f.w = 0; } } else { f.a = goal; f.w = 0; }
    }
    for (const k of this.kickers) if (k.ball && (k.t -= h) <= 0) { const b = k.ball; k.ball = null; if (this.balls.includes(b)) { b.mode = 'free'; b.cup = null; b.vx = (Math.random() - .5) * .6; b.vy = T.kick + Math.random() * 2; this.emit('kick', { id: k.id, x: b.x, y: b.y, ball: b }); } }
    for (let i = this.balls.length - 1; i >= 0; i--) { const b = this.balls[i]; b.age += h; if (b.mode === 'rail') this.stepRail(b, h); else if (b.mode === 'free') this.stepFree(b, h); }
    for (let i = 0; i < this.balls.length; i++) for (let j = i + 1; j < this.balls.length; j++) this.pair(this.balls[i], this.balls[j]);
  }
  stepRail(b, h) {
    const r = b.rail, p = r.at(b.s), shooter = r.name === 'shooter';
    b.sv += (-T.g * p.ty - T.gRamp * p.th) * h; b.sv *= 1 - T.railDrag * h; if (!shooter && b.s > r.wire && b.sv > 8.5) b.sv -= (b.sv - 8.5) * 2.2 * h;
    b.s += b.sv * h;
    const q = r.at(b.s + 0.25), turn = p.tx * q.ty - p.ty * q.tx; b.lat += ((Math.max(-1, Math.min(1, turn * b.sv * b.sv * 0.012))) * 0.10 - b.lat) * 8 * h;
    if (!b.mid && b.s > r.wire * 0.93 && !shooter) { b.mid = true; this.emit('ramp', { id: r.name, ball: b }); }
    if (r.falls && !b.wet && b.s >= r.falls) { b.wet = true; this.emit('falls', { x: p.x, y: p.y, h: p.h, v: b.sv }); }
    if (b.s <= 0 && b.sv < 0) {
      if (shooter) { b.s = 0; b.sv = b.sv < -1.5 ? -b.sv * 0.22 : 0; this.place(b); return; }
      b.mode = 'free'; b.s = 0; this.place(b); b.z = 0; b.vz = 0; b.lat = 0; b.railCool = this.time + 0.12; b.y -= 0.02; this.emit('rampFail', { id: r.name }); return;
    }
    if (b.s >= r.len) { b.s = r.len; this.place(b); const v = Math.hypot(b.vx, b.vy), k = shooter ? Math.min(1, 11 / v) : Math.min(1, 6.5 / v); b.vx *= k; b.vy *= k; b.mode = 'free'; b.vz = 0; b.lat = 0; b.mid = false; b.ground = false; this.emit('railExit', { id: r.name, ball: b }); return; }
    this.place(b);
  }
  stepFree(b, h) {
    b.vy -= T.g * h; const d = 1 - T.drag * h; b.vx *= d; b.vy *= d;
    let v = Math.hypot(b.vx, b.vy); if (v > T.maxV) { b.vx *= T.maxV / v; b.vy *= T.maxV / v; v = T.maxV; }
    b.x += b.vx * h; b.y += b.vy * h;
    if (b.z > 0 || b.vz) { b.vz -= T.zFall * h; b.z += b.vz * h; if (b.z <= 0) { b.z = 0; if (b.vz < -2) { this.emit('land', { x: b.x, y: b.y, v: -b.vz }); b.vz *= -0.28; } else b.vz = 0; } }
    if (b.z < 0.4) {
      for (const s of this.segs) {
        const ex = s.bx - s.ax, ey = s.by - s.ay, px = b.x - s.ax, py = b.y - s.ay; const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey))); const nx = px - ex * t, ny = py - ey * t, dd = nx * nx + ny * ny, m = R + s.r;
        if (dd < m * m) this.hit(b, nx, ny, Math.sqrt(dd) || 1e-6, m, s, t);
      }
      for (const c of this.circles) {
        const nx = b.x - c.x, ny = b.y - c.y, dd = Math.hypot(nx, ny), m = R + c.r;
        if (dd < m) { const ux = nx / dd, uy = ny / dd, vn = b.vx * ux + b.vy * uy; b.x = c.x + ux * m; b.y = c.y + uy * m; const out = Math.max(T.lantern, -vn * 0.7); if (vn < 0.01) { b.vx += (out - vn) * ux; b.vy += (out - vn) * uy; } if (this.time > c.cool) { c.cool = this.time + 0.08; this.emit('lantern', { id: c.id, x: c.x + ux * c.r, y: c.y + uy * c.r }); } }
      }
      for (const f of this.flippers) this.flip(b, f);
    }
    // sensors
    if (b.z < 0.1) {
      for (const k of ['left', 'right']) {
        const r = this.rails[k], p = r.at(0), n = Math.hypot(p.tx, p.ty), tx = p.tx / n, ty = p.ty / n, dx = b.x - p.x, dy = b.y - p.y, al = dx * tx + dy * ty, la = dx * ty - dy * tx, vt = b.vx * tx + b.vy * ty;
        if (al > 0 && al < 0.7 && Math.abs(la) < 0.52 && vt > 0.3 && this.time > (b.railCool || 0)) { b.mode = 'rail'; b.rail = r; b.s = al; b.sv = Math.hypot(b.vx, b.vy) * (0.35 + 0.65 * vt / Math.max(Math.hypot(b.vx, b.vy), 1e-3)); b.lat = 0; b.mid = b.wet = false; this.emit('rampEnter', { id: k, v: b.sv }); this.place(b); return; }
      }
      const P = L.pool, dp = Math.hypot(b.x - P.x, b.y - P.y);
      if (dp < P.r && this.time > this.poolLock) { const sp = Math.hypot(b.vx, b.vy); if (sp < 20 || dp < 0.2) { b.mode = 'held'; b.x = P.x; b.y = P.y; b.vx = b.vy = 0; this.emit('pool', { ball: b, v: sp }); return; } }
    }
    for (const k of this.kickers) if (k.ready && !k.ball && Math.abs(b.x - k.x) < 0.36 && b.y < k.y && b.y > k.y - .3 && b.vy <= 0) { k.ready = false; k.ball = b; k.t = 0.4; Object.assign(b, { mode: 'held', cup: k.id, x: k.x, y: k.y, vx: 0, vy: 0, over: null }); this.emit('cup', { id: k.id, x: b.x, y: b.y }); return; }
    const W = L.wheel, under = Math.abs(b.x - W.x) < W.w / 2 + 0.1 && Math.abs(b.y - W.y) < 0.42; if (under && !b.under) this.emit('wheel', { x: b.x, y: b.y, v }); b.under = under; // rolls beneath the water wheel and sets it spinning, without touching it
    let on = null; for (const r of this.rolls) if (Math.abs(b.x - r.x) < 0.33 && Math.abs(b.y - r.y) < 0.3) on = r.id; if (on && on !== b.over) this.emit('roll', { id: on }); b.over = on;
    if (b.y < L.drain.end || Math.hypot(b.x - L.drain.x, b.y - L.drain.y) < 0.24) { // into the whirlpool, or past it
      this.balls.splice(this.balls.indexOf(b), 1); this.emit('drain', { ball: b, x: b.x, y: b.y }); return; }
    if (b.x < -5.2 || b.x > 5.2 || b.y > 6.5 || !Number.isFinite(b.x + b.y)) { Object.assign(b, { mode: 'rail', rail: this.rails.shooter, s: 0, sv: 0, z: 0, vz: 0 }); this.place(b); this.emit('lost', { ball: b }); return; }
    if (v < 0.35 && !this.flippers.some((f) => f.on)) { b.still += h; if (b.still > 2.5) { b.still = 0; b.vx += (Math.random() - 0.5) * 7; b.vy += 3 + Math.random() * 3; this.emit('unstick', { x: b.x, y: b.y }); } } else b.still = 0;
  }
  hit(b, nx, ny, d, m, s) {
    nx /= d; ny /= d; b.x += nx * (m - d); b.y += ny * (m - d); const vn = b.vx * nx + b.vy * ny; if (vn >= 0) return; const imp = -vn;
    let e = imp < 1.2 ? 0 : s.e; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
    const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty, fr = Math.min(0.04 * imp, Math.abs(vt)) * Math.sign(vt); b.vx -= fr * tx; b.vy -= fr * ty;
    if (s.tag === 'sling' && imp > 1.6) { const k = T.sling - Math.min(imp * s.e, 4); b.vx += nx * k; b.vy += ny * k; this.emit('sling', { id: s.id, v: imp, x: b.x - nx * R, y: b.y - ny * R }); } else if (imp > 1.0) this.emit(s.tag, { id: s.id, i: s.i, v: imp, x: b.x - nx * R, y: b.y - ny * R, vy: b.vy });
  }
  flip(b, f) {
    const cx = Math.cos(f.a), cy = Math.sin(f.a), px = b.x - f.x, py = b.y - f.y; let t = px * cx + py * cy; const lat = -px * cy + py * cx; const k = (f.r0 - f.r1) / f.len; t = Math.max(0, Math.min(f.len, t + Math.abs(lat) * k * 0.9)); // project onto the taper, not the axis
    const qx = f.x + cx * t, qy = f.y + cy * t, nx0 = b.x - qx, ny0 = b.y - qy, d = Math.hypot(nx0, ny0) || 1e-6, m = R + f.r0 + (f.r1 - f.r0) * (t / f.len); if (d >= m) return;
    const nx = nx0 / d, ny = ny0 / d; b.x += nx * (m - d); b.y += ny * (m - d); const sx = -(qy - f.y) * f.w, sy = (qx - f.x) * f.w; const vn = (b.vx - sx) * nx + (b.vy - sy) * ny; if (vn >= 0) return;
    const e = -vn < 2 ? 0 : f.w ? T.flipE : 0.34; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; if (-vn > 3.5) this.emit('flipHit', { v: -vn, x: qx, y: qy });
  }
  pair(a, b) {
    if (a.mode === 'held' || b.mode === 'held') return;
    if (a.mode === 'rail' && b.mode === 'rail' && a.rail === b.rail) { const d = b.s - a.s; if (Math.abs(d) < 2 * R) { const s = Math.sign(d) || 1, o = (2 * R - Math.abs(d)) / 2; a.s = Math.max(0, a.s - s * o); b.s = Math.max(0, b.s + s * o); if ((b.sv - a.sv) * s < 0) [a.sv, b.sv] = [b.sv * 0.9, a.sv * 0.9]; } return; }
    if (a.mode !== 'free' || b.mode !== 'free') return;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d >= 2 * R || d === 0) return; const nx = dx / d, ny = dy / d, o = (2 * R - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o; const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (vn >= 0) return; const j = -(1.85) * vn / 2; a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny; if (-vn > 1) this.emit('clack', { v: -vn, x: a.x, y: a.y });
  }
  drainEvents() { const e = this.events; this.events = []; return e; }
}
export { L as LAYOUT };
