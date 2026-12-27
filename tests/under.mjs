// node tests/under.mjs – the ball rolls beneath the water wheel and both bridges without touching them; the wheel notices each pass once.
import assert from 'node:assert/strict'; import { Table, STEP, LAYOUT as L } from '../src/physics.js';
const W = L.wheel; for (const [x, y, vx, vy] of [[W.x, W.y + 1, 0, -6], [W.x, W.y - 1, 0, 12], [W.x + 1, W.y, -8, 2], [W.x - .8, W.y, 8, 2]]) {
  const t = new Table(), b = Object.assign(t.addBall(), { mode: 'free', x, y, vx, vy, z: 0 }), dir = Math.atan2(vy, vx); let n = 0; const vx0 = vx;
  for (let i = 0; i < .22 / STEP; i++) { t.step(STEP); for (const e of t.drainEvents()) { assert.equal(e.type, 'wheel', `hit ${e.type} beside the wheel`); n++; } }
  assert.equal(n, 1, `wheel counted ${n} passes`); assert(Math.abs(b.vx - vx0) < Math.abs(vx0) * .03 + 1e-6, 'the wheel pushed the ball'); }
assert(W.h - W.r - .03 >= 2 * L.ballR, 'wheel hangs too low'); console.log('under the wheel: ok');
