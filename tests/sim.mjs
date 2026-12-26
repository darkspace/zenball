// node tests/sim.mjs  – shot map + bot games: are all shots makeable, are balls ever stuck, how long is a ball?
import { Table, STEP, LAYOUT as L, T } from '../src/physics.js';
let seed = 1; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const arg = process.argv[2];
if (!arg || arg === 'shots') {
  for (const id of ['L', 'R']) {
    const got = {}; const f0 = L.flippers.find((f) => f.id === id), s = id === 'L' ? 1 : -1; let maxV = 0;
    for (let k = 0; k < 46; k++) { // ball rolls down the raised->lowered flipper; flip at varying moments
      const t = new Table(); const b = t.addBall(); b.mode = 'free'; b.x = f0.x - s * 0.1; b.y = f0.y + 0.62; b.vx = s * 1.2; b.vy = 0; b.z = 0; let first = null, tm = 0;
      while (tm < 0.22 + k * 0.012) { t.step(STEP); tm += STEP; if (!t.balls.length) break; } t.drainEvents(); if (!t.balls.length) continue; t.setFlipper(id, true);
      for (let i = 0; i < 2.4 / STEP && !first; i++) { t.step(STEP); if (t.balls[0]) maxV = Math.max(maxV, Math.hypot(b.vx, b.vy)); for (const e of t.drainEvents()) if (['tile', 'lantern', 'pool', 'ramp', 'rampFail', 'wheel', 'sling', 'bridge', 'wall', 'drain', 'guide'].includes(e.type)) { if (e.type === 'wall' && e.y < -4) continue; first = e.type + (e.id ? ':' + e.id : '') + (e.i ?? ''); break; } }
      got[first] = (got[first] || 0) + 1; if (process.argv[3]) console.log(id, k, t.flippers.find(f=>f.id===id) && first);
    }
    console.log(id, 'vmax', maxV.toFixed(1), JSON.stringify(got));
  }
  for (const sp of [14, 16, 17, 18, 19, 20, 22, 24, 26]) { const t = new Table(); t.addBall(); t.launch(sp); let out = []; for (let i = 0; i < 5 / STEP; i++) { t.step(STEP); for (const e of t.drainEvents()) if (!['wall', 'land', 'launch'].includes(e.type)) out.push(e.type + (e.id ? ':' + e.id : '')); if (out.length > 5) break; } console.log('launch', sp, out.slice(0, 6).join(' > ')); }
}
if (!arg || arg === 'bot') {
  const N = +(process.argv[3] || 60), ct = {}, lens = [], stuck = []; let lost = 0, long = 0;
  for (let n = 0; n < N; n++) {
    seed = 1000 + n * 77; const t = new Table(); t.addBall(); t.launch(18.5 + Math.random() * 6); let tm = 0; const hold = { L: 0, R: 0 }; let react = 0.02 + Math.random() * 0.05;
    while (t.balls.length && tm < 240) {
      t.step(STEP); tm += STEP; const b = t.balls[0]; if (!b) break; if (b.mode === 'held' && !b.t) b.t = tm; if (b.mode === 'held' && tm - b.t > 1) { b.t = 0; t.release(b, (Math.random() - 0.5) * 2, -7); }
      if (t.inLane()) t.launch(20);
      for (const f of t.flippers) { const s = f.dir, d = (b.x - f.x) * s; if (tm > hold[f.id]) { t.setFlipper(f.id, false); if (b.mode === 'free' && b.y < f.y + 0.35 - d * 0.5 + 0.1 && b.y > f.y - 1.3 && d > 0.45 + Math.random() * 0.02 * 0 + (n % 7) * 0.11 && d < 1.95 && b.vy < 1 && tm > hold[f.id] + 0.2) { t.setFlipper(f.id, true); hold[f.id] = tm + 0.18; } } }
      for (const e of t.drainEvents()) { const k = e.type + (['tile', 'ramp', 'rampFail', 'lantern', 'roll'].includes(e.type) ? ':' + e.id : ''); ct[k] = (ct[k] || 0) + 1; if (e.type === 'unstick') stuck.push([e.x.toFixed(2), e.y.toFixed(2)]); if (e.type === 'lost') lost++; }
    }
    lens.push(tm); if (tm >= 239) { long++; console.log('long', n, t.balls.map((b) => [b.mode, b.x.toFixed(2), b.y.toFixed(2), b.vx.toFixed(2), b.vy.toFixed(2)])); }
  }
  lens.sort((a, b) => a - b); console.log('balls', N, 'median s', lens[N >> 1].toFixed(1), 'p10', lens[(N * 0.1) | 0].toFixed(1), 'p90', lens[(N * 0.9) | 0].toFixed(1), 'lost', lost, 'long', long, 'stuck', stuck.length, JSON.stringify(stuck.slice(0, 12))); console.log(JSON.stringify(ct));
}
