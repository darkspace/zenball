// node tests/falls.mjs – every full trip up the torii ramp comes out through the waterfall once, and only once; the bamboo ramp never does.
import assert from 'node:assert/strict'; import { Table, STEP, LAYOUT as L } from '../src/physics.js';
for (const id of ['left', 'right']) for (const v of [12, 16, 20, 26]) {
  const t = new Table(), b = t.addBall(id); b.sv = v; const got = {}; let at; for (let i = 0; i < 8 / STEP && b.mode === 'rail'; i++) { t.step(STEP); for (const e of t.drainEvents()) { got[e.type] = (got[e.type] || 0) + 1; if (e.type === 'falls') at = e; } }
  assert.equal(got.falls || 0, id === 'right' && got.railExit ? 1 : 0, `${id} at ${v}: ${JSON.stringify(got)}`); if (at) assert(at.y < 7.25 && at.y > 7.1 && Math.abs(at.x - L.cx) < .6, 'splash is not at the waterfall'); console.log(id, v, JSON.stringify(got), at ? [at.x, at.y, at.h, at.v].map((q) => q.toFixed(2)).join(' ') : '');
}
