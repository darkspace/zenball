// node tests/kick.mjs – the bamboo pipes at the foot of the gutters: each tips one ball back into play, then rests until it is earned again.
import assert from 'node:assert/strict'; import { Table, STEP, LAYOUT as L } from '../src/physics.js'; import { Game } from '../src/rules.js';
let seed = 7; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const setup = (save = 0) => { const t = new Table(), said = [], g = new Game(t, (k, d) => said.push(k === 'msg' ? d.big : k)); g.start(); t.balls.length = 0; g.fresh = false; g.save = save; return { t, g, said }; };
const drop = (t, k) => Object.assign(t.addBall(), { mode: 'free', x: k.x, y: -5.6, vy: -4, z: 0 }), ready = (t, id) => t.kickers.find((q) => q.id === id).ready;
const run = (t, g, sec, each) => { const got = {}; for (let i = 0; i < sec / STEP; i++) { t.step(STEP); for (const e of t.drainEvents()) { got[e.type] = (got[e.type] || 0) + 1; g.on(e); } g.update(STEP); g.tick(STEP); if (each?.(got)) break; } return got; };
for (const k of L.kickers) {
  let back = 0; const N = 40; for (let n = 0; n < N; n++) { const { t, g } = setup(); assert(ready(t, 'L') && ready(t, 'R'), 'pipes not ready at the start of a ball'); const b = drop(t, k); b.vy = -2 - n * .3; let left = false; const got = run(t, g, 3, (q) => { if (q.kick) { left ||= b.y > -4.8 && Math.abs(b.x - k.x) > .5; } return left || q.drain; }); assert.equal(got.kick, 1, 'ball was not kicked'); assert(!ready(t, k.id), 'pipe still ready after use'); back += left; }
  assert(back >= N * .85, `${k.id}: only ${back} of ${N} got back into play`); console.log(k.id, `${back} of ${N} back in play`);
  { const { t, g } = setup(); t.arm(k.id, false); drop(t, k); const got = run(t, g, 4, (q) => q.drain); assert(got.drain && !got.kick, 'a used pipe must let the ball through'); }
  { const { t, g } = setup(); t.arm('L', false); t.arm('R', false); const n = L.banks.find((b) => b.id === k.id).n; for (let i = 0; i < n; i++) { assert(!ready(t, k.id)); g.on({ type: 'tile', id: k.id, i }); } assert(ready(t, k.id) && !ready(t, k.id === 'L' ? 'R' : 'L'), 'a bank must relight only its own pipe'); }
  { const { t, g } = setup(14); drop(t, k); run(t, g, 2, (q) => q.kick); assert(ready(t, k.id), 'a protected ball must not use the pipe up'); }
  { const { t, g } = setup(); for (let i = 0; i < 6; i++) g.nudge(0, 0); assert(g.tilt && !ready(t, k.id), 'tilt must rest the pipes'); drop(t, k); const got = run(t, g, 4, (q) => q.drain); assert(got.drain && !got.kick); run(t, g, 5, () => g.state === 'play'); assert(g.ball === 2 && ready(t, k.id), 'pipes not ready for the next ball'); }
}
console.log('pipes: ok');
