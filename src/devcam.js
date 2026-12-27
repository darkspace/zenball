// Developer free-fly camera. Loaded only on the dev server or with ?debug in the address.
// F on/off, click to capture the mouse, WASD move, E/Q up/down, Shift fast, Alt slow, wheel sets speed.
const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight', 'AltLeft']);
export class DevCam {
  constructor(camera, canvas) {
    this.camera = camera; this.canvas = canvas; this.on = false; this.keys = new Set(); this.yaw = this.pitch = 0; this.speed = 4; this.v = [0, 0, 0]; this.pos = camera.position.clone();
    const st = document.createElement('style'); st.textContent = 'body.flying #cover,body.flying #hud,body.flying #tools,body.flying #msg{display:none!important}#fly{position:fixed;left:14px;bottom:12px;font:500 14px/1.5 ui-monospace,monospace;color:#fff;text-shadow:0 1px 3px #000,0 0 8px #000;white-space:pre;pointer-events:none}'; document.head.append(st);
    this.info = document.createElement('div'); this.info.id = 'fly'; this.info.hidden = true; document.body.append(this.info);
    const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey) return; if (e.code === 'KeyF') { stop(e); if (!e.repeat) this.toggle(); return; } if (!this.on) return; if (e.code === 'Escape') { stop(e); this.toggle(false); } else if (KEYS.has(e.code)) { stop(e); this.keys.add(e.code); } }, true);
    addEventListener('keyup', (e) => { if (this.keys.delete(e.code)) stop(e); }, true);
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (e) => { if (!this.on) return; stop(e); canvas.requestPointerLock?.()?.catch?.(() => {}); }, true);
    addEventListener('mousemove', (e) => { if (!this.on || !(document.pointerLockElement === canvas || e.buttons & 1)) return; this.yaw -= e.movementX * .0022; this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - e.movementY * .0022)); });
    canvas.addEventListener('wheel', (e) => { if (!this.on) return; stop(e); this.speed = Math.max(.3, Math.min(40, this.speed * Math.exp(-e.deltaY * .0012))); }, { passive: false });
  }
  toggle(on = !this.on) {
    this.on = on; this.keys.clear(); this.v.fill(0); document.body.classList.toggle('flying', on); this.info.hidden = !on;
    if (on) { const m = this.camera.matrixWorld.elements; this.pos.copy(this.camera.position); this.yaw = Math.atan2(m[8], m[10]); this.pitch = Math.asin(Math.max(-1, Math.min(1, -m[9]))); } // carry on from the current view
    else if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }
  update(dt) {
    if (!this.on) return; const k = (c) => (this.keys.has(c) ? 1 : 0), f = k('KeyW') - k('KeyS'), r = k('KeyD') - k('KeyA'), u = k('KeyE') - k('KeyQ'), l = Math.hypot(f, r, u) || 1;
    const s = this.speed * (k('ShiftLeft') || k('ShiftRight') ? 4 : 1) * (k('AltLeft') ? .2 : 1) / l, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch), a = 1 - Math.exp(-dt * 12);
    [(-sy * cp * f + cy * r) * s, (sp * f + u) * s, (-cy * cp * f - sy * r) * s].forEach((t, i) => (this.v[i] += (t - this.v[i]) * a));
    this.pos.x += this.v[0] * dt; this.pos.y += this.v[1] * dt; this.pos.z += this.v[2] * dt;
    const c = this.camera; c.position.copy(this.pos); c.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); c.fov = 55; c.near = .03; c.updateProjectionMatrix();
    this.info.textContent = `x ${this.pos.x.toFixed(2)}  y ${(-this.pos.z).toFixed(2)}  h ${this.pos.y.toFixed(2)}   speed ${this.speed.toFixed(1)}\nClick: mouse look   WASD move   E/Q up/down   Shift fast   Alt slow   Wheel speed   P freeze   F exit`;
  }
}
