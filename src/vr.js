// VR trial: the same garden at the size of a real table, seen from the player's own head.
// The game's units stay as they are. Head and hand positions, which come in metres, are scaled up instead, so light, water and physics need no changes.
import * as THREE from 'three'; import { LITE } from './lite.js';
export const UNIT = 17.78, EDGE = 10.3; // units to a metre (a .24 ball is then 27 mm across, like a real one); where the table's front edge is
const DROP = .72, BACK = .25;           // metres: the table lies this far below the eyes, and starts this far in front of them. Fits standing and sitting

export function facing(m) { // which way a head is turned, from its matrix; still right when it looks steeply down
  const x = -m[8] + m[4] * m[9], z = -m[10] + m[6] * m[9]; return Math.atan2(-x, -z);
}
export function seatAt(head, yaw) { // where the tracking origin must go so that this head stands at the table, looking along it. head is in units
  const c = Math.cos(-yaw), s = Math.sin(-yaw); return { yaw: -yaw, x: -(c * head.x + s * head.z), y: DROP * UNIT - head.y, z: EDGE + BACK * UNIT - (-s * head.x + c * head.z) };
}
export function vrPad(sources) { // both VR controllers as one ordinary gamepad, for Pads
  const v = Array(17).fill(0), val = (b) => (b ? Math.max(b.value, b.pressed ? 1 : 0) : 0), put = (i, x) => { v[i] = Math.max(v[i], x); };
  for (const s of sources) { const g = s.gamepad; if (!g) continue; const b = g.buttons, left = s.handedness === 'left';
    put(left ? 6 : 7, val(b[0])); put(left ? 2 : 0, val(b[4])); put(left ? 3 : 9, val(b[5])); put(0, val(b[2])); // trigger flips; A launches, X speed; B pauses, Y brings the table back; an old wand's touchpad launches too
    put(12, Math.max(0, -(g.axes[3] ?? 0) - .3)); } // stick well up: nudge
  return { id: 'vr', connected: true, buttons: v.map((value) => ({ value, pressed: value > .5 })) };
}

export class VR {
  constructor(renderer, scene, camera, on) { // on: { start, end, hide }
    Object.assign(this, { r: renderer, scene, camera, cb: on, on: false, placed: false }); this.rig = new THREE.Group(); this.hands = []; this.lens = 1;
    renderer.xr.setReferenceSpaceType('local'); renderer.xr.setFramebufferScaleFactor?.(.8); renderer.xr.setFoveation?.(1); renderer.xr.addEventListener('sessionstart', () => this.begin()); renderer.xr.addEventListener('sessionend', () => this.finish());
  }
  static async ready() { try { return !!(await navigator.xr?.isSessionSupported('immersive-vr')); } catch { return false; } }
  warm() { // pre-compile AgX + sRGB shaders asynchronously for VR's direct render target so the first XR frame never stalls
    if (!this.warmed) { const old = this.r.getRenderTarget(); this.r.setRenderTarget(null); this.warmed = this.r.compileAsync(this.scene, this.camera).catch(() => {}); this.r.setRenderTarget(old); }
    return this.warmed;
  }
  async enter() { // must be called straight from a click
    const s = await navigator.xr.requestSession('immersive-vr'); this.s = s;
    s.addEventListener('visibilitychange', () => { if (s.visibilityState !== 'visible') this.cb.hide(); });
    if (LITE) { const r = [...(s.supportedFrameRates || [])].filter((f) => f >= 72); if (r.length) s.updateTargetFrameRate?.(Math.min(...r))?.catch(() => {}); } // a steady 72 pictures a second beats an uneven 90
    try { await this.warm(); this.r.xr.enabled = true; await this.r.xr.setSession(s); } catch (e) { this.r.xr.enabled = false; this.s = null; s.end().catch(() => {}); throw e; }
  }
  leave() { return this.s?.end(); }
  begin() {
    this.on = true; this.placed = false; this.was = this.camera.near; this.scene.add(this.rig); this.rig.add(this.camera); this.camera.near = .5;
    this.r.xr.getReferenceSpace()?.addEventListener?.('reset', () => { this.placed = false; }); if (!this.sign) this.makeSign(); this.sign.visible = true; this.cb.start();
  }
  finish() {
    this.on = false; this.s = null; this.r.xr.enabled = false; this.rig.remove(this.camera); this.scene.remove(this.rig); this.camera.near = this.was; this.sign.visible = false; this.cb.end();
  }
  recentre() { this.placed = false; }
  update(frame) { // every VR frame, before drawing
    const cx = this.r.xr.getCamera(), cams = cx.cameras; if (!cams.length) return null;
    for (const c of [cx, ...cams]) for (let i = 12; i < 15; i++) c.matrix.elements[i] *= UNIT; // three.js reads these afresh each frame
    const at = new THREE.Vector3(); for (const c of cams) at.add(new THREE.Vector3().setFromMatrixPosition(c.matrix)); at.divideScalar(cams.length);
    if (!this.placed) { const p = seatAt(at, facing(cams[0].matrix.elements)); this.rig.position.set(p.x, p.y, p.z); this.rig.rotation.y = p.yaw; this.placed = true; for (const h of this.hands) h.p = null; }
    const src = [...(this.s?.inputSources || [])], space = this.r.xr.getReferenceSpace(); let n = 0; const pull = new THREE.Vector3();
    src.slice(0, 2).forEach((s, i) => { const h = this.hands[i] ||= this.hand(), pose = s.gripSpace && frame?.getPose(s.gripSpace, space); h.m.visible = !!pose; if (!pose) { h.p = null; return; }
      h.m.matrix.fromArray(pose.transform.matrix); for (let k = 12; k < 15; k++) h.m.matrix.elements[k] *= UNIT; const p = new THREE.Vector3().setFromMatrixPosition(h.m.matrix), hold = s.gamepad?.buttons[1]?.pressed;
      if (hold && h.p) { pull.add(p).sub(h.p); n++; } h.p = hold ? p : null; });
    for (let i = src.length; i < this.hands.length; i++) { this.hands[i].m.visible = false; this.hands[i].p = null; }
    if (n) this.rig.position.sub(pull.divideScalar(n).applyQuaternion(this.rig.quaternion)); // hold a grip and the table comes along with the hand
    this.rig.updateMatrixWorld(true); this.r.xr.updateCamera(this.camera); this.lens = (cams[0].viewport.w / 900) * cams[0].projectionMatrix.elements[5] / 2.414; // size of drawn points, against the ordinary 45° view
    return vrPad(src);
  }
  hand() { const m = new THREE.Mesh(new THREE.CapsuleGeometry(.014 * UNIT, .09 * UNIT, 6, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a7a45, roughness: .55 })); m.matrixAutoUpdate = false; m.visible = false; this.rig.add(m); return { m, p: null }; }
  makeSign() { // page text cannot be seen in VR, so prompts hang above the scoreboard
    const c = document.createElement('canvas'); c.width = 1536; c.height = 480; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 3.3125), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); this.sign.position.set(0, 9.25, -10.2); this.sign.rotation.x = -.2; this.sign.renderOrder = 9; this.scene.add(this.sign); this.sg = { c, t, x: c.getContext('2d'), text: null };
  }
  say(big, small = '') {
    const g = this.sg, k = big + '|' + small; if (g.text === k) return; g.text = k; const x = g.x; x.clearRect(0, 0, 1536, 480); g.t.needsUpdate = true; this.sign.visible = !!big; if (!big) return;
    const rows = small ? small.split('\n') : [], h = 170 + rows.length * 96, top = 480 - h; x.fillStyle = 'rgba(16,22,14,.8)'; x.beginPath(); x.roundRect(8, top, 1520, h - 8, 60); x.fill(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff3d6'; x.font = '600 116px "Shippori Mincho",serif'; x.fillText(big, 768, top + 86, 1440); x.font = '600 80px "Shippori Mincho",serif'; x.fillStyle = '#eadfc0'; rows.forEach((r, k) => x.fillText(r, 768, top + 196 + k * 96, 1440));
  }
}
