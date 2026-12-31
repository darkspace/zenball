// Butterflies with simple minds, drifting petals, fireflies, mist and spray.
import * as THREE from 'three';
import { U, tex } from './materials.js';
import { LITE } from './lite.js';
import L from './layout.json' with { type: 'json' };
const V = THREE.Vector3, rnd = (a, b) => a + Math.random() * (b - a);

// Highest solid point over each patch of the table, so butterflies stand on things and never fly through them.
export class Heights {
  constructor(meshes, cell = .08) { this.c = cell; this.w = Math.ceil(10.4 / cell); this.d = Math.ceil(21 / cell); this.h = new Float32Array(this.w * this.d); const p = new V();
    for (const m of meshes) { m.updateWorldMatrix(true, false); const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); const k = this.at(p.x, p.z); if (k >= 0 && p.y > this.h[k]) this.h[k] = p.y; } } }
  at(x, z) { const i = Math.floor((x + 5.2) / this.c), j = Math.floor((z + 10.5) / this.c); return i < 0 || j < 0 || i >= this.w || j >= this.d ? -1 : j * this.w + i; }
  top(x, z, r = 0) { let o = 0; for (let a = -r; a <= r + 1e-6; a += this.c) for (let b = -r; b <= r + 1e-6; b += this.c) { const k = this.at(x + a, z + b); if (k >= 0 && this.h[k] > o) o = this.h[k]; } return o; }
}
export class Butterflies {
  constructor(scene, perches, heights, max = 18) {
    this.scene = scene; this.hm = heights; this.perches = perches; this.list = []; this.max = max; this.lit = { value: new THREE.Color(1, 1, 1) };
    this.geos = [0, 1, 2, 3].map((s) => { const g = new THREE.PlaneGeometry(1, 1, 3, 1); g.translate(.5, 0, 0); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * .985 + .006 + (s % 2)) / 2, (uv.getY(i) * .985 + .006 + (s >> 1)) / 2); return g; });
    this.mat = new THREE.MeshBasicMaterial({ map: tex.butterflies, alphaTest: .45, side: THREE.DoubleSide }); // coloured per frame from the scene light
    this.shadowMat = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .22, depthWrite: false, alphaMap: null });
  }
  add(species = Math.floor(Math.random() * 4), from) {
    if (this.list.length >= this.max) return null; const g = new THREE.Group(), geo = this.geos[species]; const r = new THREE.Mesh(geo, this.mat), l = new THREE.Mesh(geo, this.mat); l.scale.x = -1; g.add(r, l); const s = [.52, .56, .46, .34][species] * rnd(.85, 1.1); g.scale.setScalar(s);
    const b = { g, r, l, s, species, p: from ? from.clone() : new V(rnd(-4, 4), rnd(2, 4), rnd(-8, 6)), v: new V(), ph: rnd(0, 9), state: 'fly', t: rnd(3, 9), goal: new V(), yaw: rnd(0, 6), glide: 0, perch: null }; this.pick(b); this.scene.add(g); this.list.push(b); return b;
  }
  reset(n) { while (this.list.length > n) { const b = this.list.pop(); if (b.perch) b.perch.used = false; this.scene.remove(b.g); } while (this.list.length < n) this.add(this.list.length % 4); }
  pick(b) { b.goal.set(rnd(-4.4, 4.4), rnd(1.1, 3.1), rnd(-8.2, 8.4)); b.goal.y = Math.max(b.goal.y, this.hm.top(b.goal.x, b.goal.z, .24) + .45); }
  startle(pos, r = 1.6) { for (const b of this.list) if (b.p.distanceTo(pos) < r) { this.onFlap?.(b.p, true); if (b.perch) { b.perch.used = false; b.perch = null; } b.state = 'fly'; b.t = rnd(4, 9); b.v.add(b.p.clone().sub(pos).setY(0).normalize().multiplyScalar(2.2)).setY(2.4); this.pick(b); b.goal.y = 3; } }
  update(dt, t) {
    for (const b of this.list) {
      b.t -= dt;
      if (b.state === 'fly') {
        if (b.t < 0 && !b.perch) { const free = this.perches.filter((p) => !p.used); if (free.length) { b.perch = free[Math.floor(Math.random() * free.length)]; b.perch.used = true; b.state = 'land'; } else { b.t = 5; } }
        else if (b.p.distanceTo(b.goal) < .7) this.pick(b);
      }
      if (b.state === 'rest') { b.p.lerp(b.perch.pos, 1 - Math.exp(-8 * dt)); if (b.t < 0) { this.onFlap?.(b.p, false); b.perch.used = false; b.perch = null; b.state = 'fly'; b.t = rnd(6, 16); b.v.set(rnd(-.5, .5), 1.6, rnd(-.5, .5)); this.pick(b); } }
      else {
        if (b.state === 'land') { const q = b.perch.pos; b.goal.copy(q); b.goal.y += Math.min(1.1, Math.max(0, Math.hypot(q.x - b.p.x, q.z - b.p.z) - .05) * 1.6); } // come down from above
        const d = b.goal.clone().sub(b.p), ds = d.length(); const want = d.multiplyScalar((b.state === 'land' ? Math.min(1.5, ds * 1.6 + .15) : 1.5) / (ds + 1e-4)); const wob = b.state === 'land' ? Math.min(1, ds) : 1;
        want.x += (Math.sin(t * 1.7 + b.ph) + Math.sin(t * 3.9 + b.ph * 2)) * .55 * wob; want.z += Math.cos(t * 1.9 + b.ph * 1.3) * .7 * wob; want.y += Math.sin(t * 3.1 + b.ph) * .75 * wob; b.v.lerp(want, 1 - Math.exp(-2.6 * dt)); b.p.addScaledVector(b.v, dt); const near = b.perch ? Math.hypot(b.perch.pos.x - b.p.x, b.perch.pos.z - b.p.z) : 9, floor = near < .35 ? b.perch.pos.y : Math.max(this.hm.top(b.p.x, b.p.z, .24), this.hm.top(b.p.x + b.v.x * .35, b.p.z + b.v.z * .35, .24)) + .3; if (b.p.y < floor) { b.p.y += (floor - b.p.y) * (1 - Math.exp(-7 * dt)); b.v.y = Math.max(b.v.y, .4); } // rise over whatever is ahead
        if (b.state === 'land' && b.p.distanceTo(b.perch.pos) < .09) { b.state = 'rest'; b.t = rnd(5, 14); }
      }
      const resting = b.state === 'rest'; b.fold = (b.fold ?? 0) + ((resting || (b.perch && b.p.distanceTo(b.perch.pos) < .75) ? 1 : 0) - (b.fold ?? 0)) * Math.min(1, dt * 6); /* wings stay above the body while it stands or touches down */ const target = resting ? .8 + .5 * Math.sin(t * 1.4 + b.ph) + (Math.sin(t * .7 + b.ph) > .8 ? Math.abs(Math.sin(t * 9)) * .2 : 0) : .25 + .65 * b.fold + (.95 - .4 * b.fold) * Math.sin(t * (15 + b.species) + b.ph) * (.75 + .25 * Math.sin(t * 1.3 + b.ph)); b.r.rotation.z = target; b.l.rotation.z = -target;
      if (!resting) { const y = Math.atan2(-b.v.x, -b.v.z); let dy = y - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * Math.min(1, dt * 3.5); }
      b.g.position.copy(b.p); if (!resting) b.g.position.y += Math.sin(t * (15 + b.species) + b.ph) * -.035; b.g.rotation.set(resting ? .15 : .38, b.yaw, 0, 'YXZ');
    }
  }
}
const softTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
export { softTex };

export function makePetals(scene, n = LITE ? 70 : 130) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.5, .34, .1, -.05, .16, .04, .5, -.16, .04, .5, -.34, .1, -.05], 3)); g.setIndex([0, 4, 1, 4, 3, 1, 3, 2, 1]); const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uKey: { value: new THREE.Color() } }, vertexShader: /* glsl */`attribute vec4 seed; uniform float uTime; varying float vL; varying float vT;
    mat3 rot(vec3 a){ vec3 s=sin(a), c=cos(a); return mat3(c.z,s.z,0.,-s.z,c.z,0.,0.,0.,1.)*mat3(c.y,0.,-s.y,0.,1.,0.,s.y,0.,c.y)*mat3(1.,0.,0.,0.,c.x,s.x,0.,-s.x,c.x); }
    void main(){ float life = 9.+seed.x*8.; float t = uTime/life+seed.y*7.; float k = fract(t); float id = floor(t); vec2 h = fract(sin(vec2(id*12.9+seed.z*78.2, id*39.3+seed.w*11.1))*43758.5); vec3 a = vec3(uTime*(1.+seed.x), uTime*(.7+seed.y), seed.z*6.28+uTime*.8);
      vec3 c = vec3(-5.6+h.x*10., 5.4*(1.-k)-.05, -9.2+h.y*12.); c.x += k*2.6 + sin(uTime*.9+seed.z*9.)*.4; c.z += k*2.5+cos(uTime*.7+seed.w*9.)*.35; float land = smoothstep(.0,.25,c.y); vec3 n = rot(a)*vec3(0.,1.,0.); vL = .55+.45*abs(n.y); vT = seed.w; vec3 p = c + rot(a*land)*position*(.10+.05*seed.x)*smoothstep(0.,.05,k)*smoothstep(1.,.97,k); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform vec3 uSky,uGlow,uKey; varying float vL; varying float vT; void main(){ vec3 c = mix(vec3(.90,.42,.52), vec3(.98,.80,.84), vT); gl_FragColor = vec4(c*(uSky*.8+uKey*.35*vL+uGlow*.12), 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); return m;
}
export function makeFireflies(scene, n = LITE ? 40 : 70) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = rnd(-4.8, 4.8); p[i * 3 + 1] = rnd(.5, 2.8); p[i * 3 + 2] = rnd(-9, 9); s[i] = Math.random(); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uAmt: { value: 0 }, uPx: { value: 1 } }, vertexShader: 'attribute float seed; uniform float uTime,uPx; varying float vA; void main(){ vec3 p = position; float t = uTime*.35+seed*50.; p += vec3(sin(t*1.3)+sin(t*2.1+seed*9.), .5*sin(t*1.7+seed*4.), cos(t*1.1)+sin(t*1.9))*.7; vA = pow(max(0.,sin(uTime*(.7+seed)+seed*40.)),3.); vec4 v = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*v; gl_PointSize = uPx*150./-v.z; }', fragmentShader: `uniform float uAmt; varying float vA; void main(){ float r = length(gl_PointCoord-.5)*2.; float a = exp(-r*r*18.)*2.5+exp(-r*r*4.)*.22*(1.-smoothstep(.8,1.,r)); gl_FragColor = vec4(vec3(.85,1.,.35)*a*vA*uAmt, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.visible = false; scene.add(pts); m.pts = pts; return m;
}
export function makeMist(scene) {
  const grp = new THREE.Group(), mats = []; const place = LITE ? [[5.15, .15, 1.0, 5], [6.2, 1.05, .8, 3], [7.05, 2.1, .6, 2], [4.6, .1, 1.2, 2]] : [[5.15, .15, 1.0, 9], [6.2, 1.05, .8, 5], [7.05, 2.1, .6, 4], [4.6, .1, 1.2, 4]];
  for (const [y, h, w, n] of place) for (let i = 0; i < n; i++) { const m = new THREE.SpriteMaterial({ map: softTex, transparent: true, depthWrite: false, opacity: .1 }); const s = new THREE.Sprite(m); s.userData = { x: L.cx + rnd(-w, w), y: h, z: -y + rnd(-.1, .25), ph: Math.random(), sp: rnd(.12, .22), s: rnd(.7, 1.3) * (LITE ? 1.15 : 1) }; s.renderOrder = 5; grp.add(s); mats.push(m); }
  scene.add(grp);
  const n = LITE ? 130 : 260, g = new THREE.BufferGeometry(), sd = new Float32Array(n * 4); for (let i = 0; i < sd.length; i++) sd[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(sd, 4));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uKey: { value: new THREE.Color() }, uPx: { value: 1 } }, vertexShader: 'attribute vec4 seed; uniform float uTime,uPx; varying float vA; void main(){ float t = fract(uTime*(.9+seed.x*.6)+seed.y*9.); float tier = floor(seed.z*3.); vec3 o = tier<.5?vec3(0.,.02,-5.2):tier<1.5?vec3(0.,.98,-6.15):vec3(0.,2.02,-7.05); float w = tier<.5?.9:tier<1.5?.7:.5; vec3 v = vec3((seed.x-.5)*1.2, 1.2+seed.w*1.3, .35+seed.y*.7); vec3 p = o+vec3(-.35+(seed.w*2.-1.)*w,0.,0.)+v*t*.55+vec3(0.,-2.6*t*t*.55,0.); vA = 1.-t; vec4 q = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*q; gl_PointSize = uPx*(10.+seed.x*16.)/-q.z*2.; }', fragmentShader: `uniform vec3 uSky,uKey; varying float vA; void main(){ float r = length(gl_PointCoord-.5)*2.; if(r>1.) discard; gl_FragColor = vec4((uSky+uKey*.5)*1.1, vA*.55*(1.-r));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const pts = new THREE.Points(g, pm); pts.frustumCulled = false; pts.renderOrder = 4; scene.add(pts);
  return { pm, update(t, col) { for (const s of grp.children) { const u = s.userData, k = (t * u.sp + u.ph) % 1; s.position.set(u.x + Math.sin(t * .4 + u.ph * 9) * .15, u.y + k * .75, u.z + k * .5); s.scale.setScalar(u.s * (.45 + k * 1.1)); s.material.opacity = Math.sin(k * Math.PI) * (LITE ? .15 : .13); s.material.color.copy(col); } } };
}
