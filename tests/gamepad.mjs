// node tests/gamepad.mjs – controller buttons: each press and release is reported once, from any connected pad.
import assert from 'node:assert/strict'; import { Pads } from '../src/gamepad.js';
let log = []; const p = new Pads((k, on) => log.push(k + (on ? '+' : '-')));
const pad = (vals = {}, id = 'Xbox Wireless Controller') => ({ id, connected: true, buttons: Array.from({ length: 17 }, (_, i) => ({ value: vals[i] || 0, pressed: (vals[i] || 0) > .5 })) });
const see = (want, ...pads) => { log = []; p.read(pads); assert.deepEqual(log, want); };
see([], null, null); see([], pad());
for (const [i, k] of [[4, 'L'], [6, 'L'], [5, 'R'], [7, 'R'], [0, 'go'], [12, 'nudge'], [3, 'view'], [2, 'pace'], [9, 'pause']]) { see([k + '+'], pad({ [i]: 1 })); see([], pad({ [i]: 1 })); see([k + '-'], pad()); }
see(['L+'], pad({ 4: 1 })); see([], pad({ 4: 1, 6: 1 })); see([], pad({ 6: 1 })); see(['L-'], pad()); // shoulder and trigger share a flipper
see([], pad({ 7: .3 })); see(['R+'], pad({ 7: .4 })); see([], pad({ 7: .25 })); see(['R-'], pad({ 7: .1 })); // a half-pulled trigger
see(['L+', 'R+'], pad({ 4: 1 }), null, pad({ 5: 1 })); log = []; p.read([]); assert.deepEqual(log, ['L-', 'R-'], 'unplugging must let go');
assert(!p.sony); see(['go+'], pad({ 0: 1 }, 'DualSense Wireless Controller (Vendor: 054c Product: 0ce6)')); assert(p.sony);
p.read(undefined); p.read([{ id: 'odd', connected: true, buttons: [] }]); console.log('gamepad: ok');
