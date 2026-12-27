// node tests/game.mjs [games] – bot plays full games through the real rules; asserts every game ends cleanly.
import assert from 'node:assert/strict'; import { Table, STEP } from '../src/physics.js'; import { Game } from '../src/rules.js';
let seed = 1; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const N = +(process.argv[2] || 16), scores = [], times = [], seen = {}; let capped = 0;
for (let n = 0; n < N; n++) {
  seed = 4321 + n * 991; const t = new Table(); let over = false; const g = new Game(t, (k, d) => { const s = k === 'msg' ? 'msg:' + d.big.replace(/[×\d]+/g, '#') : k; seen[s] = (seen[s] || 0) + 1; if (k === 'over') over = true; }); g.start(); let tm = 0, wait = 0; const hold = { L: 0, R: 0 }, off = { L: .6, R: .6 };
  while (!over && tm < 1500) {
    for (let i = 0; i < 8; i++) t.step(STEP); const dt = 8 * STEP; tm += dt; for (const e of t.drainEvents()) g.on(e); g.update(dt); g.tick(dt);
    if (t.inLane() && !g.pending && (wait += dt) > .5) { wait = 0; t.launch(18.5 + Math.random() * 7); }
    for (const f of t.flippers) { if (tm > hold[f.id]) { g.flip(f.id, false); const b = t.balls.find((q) => { const d = (q.x - f.x) * f.dir; return q.mode === 'free' && q.vy < 1 && d > off[f.id] && d < 1.95 && q.y < f.y + .45 - d * .5 && q.y > f.y - 1.3; }); if (b && tm > hold[f.id] + .2 && Math.random() < .5) { g.flip(f.id, true); hold[f.id] = tm + .18; off[f.id] = .45 + Math.random() * .9; } } }
    assert(t.balls.length <= 3, 'too many balls'); assert(Number.isFinite(g.score)); assert(g.harmony >= 0 && g.harmony < 100); if (g.state === 'play' && !t.balls.length) assert(g.pending > 0 || over, 'play with no ball');
  }
  if (!over) capped++; scores.push(g.score); times.push(tm);
}
scores.sort((a, b) => a - b); times.sort((a, b) => a - b); console.log({ games: N, capped, medianScore: scores[N >> 1], best: scores.at(-1), medianMinutes: +(times[N >> 1] / 60).toFixed(1), longest: +(times.at(-1) / 60).toFixed(1) }); console.log(seen);
// a flipper held while a ball drains must drop, for every ball and at game over, and work again in the next game
for (const release of [false, true]) {
  let over = false; const t = new Table(), g = new Game(t, (k) => { if (k === 'over') over = true; }); const run = () => { t.update(1 / 60); for (const e of t.drainEvents()) g.on(e); g.update(1 / 60); g.tick(1 / 60); }, rest = () => t.flippers.every((f) => !f.on && f.a === f.a0); g.start(); let ends = 0;
  for (let i = 0; i < 60 * 900 && !over; i++) { const was = g.state; if (g.state === 'play') { g.flip('L', true); g.flip('R', true); if (t.inLane()) t.launch(22); } else if (release) { g.flip('L', false); g.flip('R', false); } run(); if (was === 'play' && g.state === 'bonus') { ends++; for (let k = 0; k < 60; k++) run(); assert(rest(), 'flipper stuck up after the ball drained'); } }
  assert(over && ends >= 3, 'held-flipper game did not finish'); assert(rest(), 'flipper stuck up at game over'); g.start(); g.flip('L', true); for (let k = 0; k < 20; k++) run(); assert(t.flippers.find((f) => f.id === 'L').on, 'flipper dead in the next game'); g.flip('L', false); for (let k = 0; k < 20; k++) run(); assert(rest());
} console.log('held flippers drop: ok');
