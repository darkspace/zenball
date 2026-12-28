// node tests/vr.mjs – VR: the player is placed at the table whichever way they face, and controllers map to the right actions.
import assert from 'node:assert/strict'; import * as THREE from 'three'; import { UNIT, EDGE, facing, seatAt, vrPad } from '../src/vr.js'; import { Pads } from '../src/gamepad.js'; import L from '../src/layout.json' with { type: 'json' };
assert(Math.abs(L.ballR * 2 / UNIT - .027) < .0005, 'a ball should be 27 mm across');
for (const yaw of [0, .7, -2, 3.1]) for (const pitch of [0, -.6, -1.3, -1.6, .8]) for (const y of [1.15, 1.7]) {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')), a = facing(m.elements); assert(Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw))) < 1e-6, `facing ${yaw} ${pitch}`);
  const head = new THREE.Vector3(.8, y, -.4).multiplyScalar(UNIT), s = seatAt(head, a), w = head.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw).add(new THREE.Vector3(s.x, s.y, s.z));
  assert(Math.abs(w.x) < 1e-6 && w.z > EDGE && w.z < EDGE + .5 * UNIT && w.y > .6 * UNIT && w.y < .85 * UNIT, 'not standing at the table'); const f = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), a + s.yaw); assert(f.z < -.999, 'not looking along the table');
}
const src = (handedness) => ({ handedness, gamepad: { buttons: Array.from({ length: 6 }, () => ({ value: 0, pressed: false })), axes: [0, 0, 0, 0] } }), l = src('left'), r = src('right'); let log = []; const p = new Pads((k, on) => log.push(k + (on ? '+' : '-')));
const see = (want) => { log = []; p.read([vrPad([l, r])]); assert.deepEqual(log, want); }, hit = (s, i, k) => { s.gamepad.buttons[i] = { value: 1, pressed: true }; see([k + '+']); s.gamepad.buttons[i] = { value: 0, pressed: false }; see([k + '-']); };
see([]); hit(l, 0, 'L'); hit(r, 0, 'R'); hit(r, 4, 'go'); hit(l, 4, 'pace'); hit(r, 5, 'pause'); hit(l, 5, 'view');
for (const s of [l, r]) { s.gamepad.axes[3] = -1; see(['nudge+']); s.gamepad.axes[3] = 1; see(['nudge-']); s.gamepad.axes[3] = 0; } l.gamepad.buttons[1] = { value: 1, pressed: true }; see([]); // a grip only moves the table
p.read([vrPad([{ handedness: 'none' }, { handedness: 'right', gamepad: { buttons: [{ value: 0, pressed: false }], axes: [] } }])]);
assert(/c, 1\.22/.test(THREE.ShaderChunk.tonemapping_pars_fragment), 'the VR colour grade is missing: three.js changed its tone mapping code'); console.log('vr: ok');
