// fan of shots per flipper: ball exit angle -> first thing hit. Shows the width (deg) of each shot window.
import { Table, STEP, LAYOUT as L } from '../src/physics.js';
for (const [id, x, y] of [['L', -0.95, -8.35], ['R', 0.25, -8.35]]) { let prev = null, start = 0; const out = [];
  for (let a = 40; a <= 140; a += 0.5) { const t = new Table(); const b = t.addBall(); Object.assign(b, { mode: 'free', x, y, z: 0, vx: Math.cos(a * Math.PI / 180) * 27, vy: Math.sin(a * Math.PI / 180) * 27 }); let f = null;
    for (let i = 0; i < 2 / STEP && !f; i++) { t.step(STEP); for (const e of t.drainEvents()) { if (e.type === 'rampEnter') continue; f = e.type + (e.id ? ':' + e.id : '') + (e.i ?? '') + (e.type === 'wall' ? `(${e.x.toFixed(1)},${e.y.toFixed(1)})` : ''); break; } }
    const key = String(f).replace(/\(.*/, (m) => m); if (key.split('(')[0] !== (prev || '').split('(')[0]) { if (prev) out.push(`${start}-${a - 0.5} ${prev}`); prev = key; start = a; } }
  out.push(`${start}-140 ${prev}`); console.log(id + '\n  ' + out.join('\n  ')); }
