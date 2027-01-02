import '@fontsource/yuji-boku/latin-400.css'; import '@fontsource/shippori-mincho/latin-500.css'; import '@fontsource/shippori-mincho/latin-600.css'; import '@fontsource/shippori-mincho/latin-700.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'; import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'; import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'; import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'; import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { U, tex, loadTextures, makeMaterials, lit } from './materials.js'; import { makeWater, makeFalls } from './water.js'; import { Butterflies, Heights, makePetals, makeFireflies, makeMist, softTex } from './creatures.js';
import { Table, LAYOUT as L } from './physics.js'; import { Game, HOURS } from './rules.js'; import { Sound } from './audio.js'; import { Life } from './life.js'; import { Follow, PITCH } from './follow.js'; import { Flight } from './flight.js'; import { Pads } from './gamepad.js'; import { VR } from './vr.js'; import { LITE } from './lite.js';

const $ = (id) => document.getElementById(id), V = THREE.Vector3, C = (r, g, b) => new THREE.Color(r, g, b), at = (x, y, h = 0) => new V(x, h, -y);
const q = new URLSearchParams(location.search), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const glOpts = { alpha: true, depth: true, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
const gl2 = $('view').getContext('webgl2', { ...glOpts, xrCompatible: true }) || $('view').getContext('webgl2', glOpts);
if (gl2) { const get = gl2.getContextAttributes.bind(gl2); gl2.getContextAttributes = () => ({ ...get(), antialias: true }); } // the page smooths edges in its own passes; three.js reads this only to decide whether a headset's picture gets smooth edges
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), ...(gl2 && { context: gl2 }), antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.22;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 1, 120), table = new Table(), sound = new Sound(), life = new Life(sound);
const key = new THREE.DirectionalLight(0xffffff, 3); key.position.set(-7.5, 17, -8.5); key.target.position.set(0, 0, 0); key.castShadow = true; Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 44 }); key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .025; key.shadow.radius = 2.2; key.shadow.autoUpdate = false; scene.add(key, key.target);

// ---------- pace: slows the whole table together (ball, flippers, launch, timers), so every shot still goes where it always did ----------
const PACES = [{ name: 'Drifting Petal', k: .5 }, { name: 'Winding Stream', k: .72 }, { name: 'Waterfall', k: 1 }]; let paceI = Math.max(0, Math.min(2, Math.floor(+(q.get('pace') ?? localStorage.getItem('zenball.pace') ?? 1)))) || 0, pace = PACES[paceI].k, tip = '';

// ---------- time of day ----------
const DAY = [
  { sky: C(1.42, 1.28, 1.20), key: C(1, .79, .54), ki: 3.3, glow: C(1, .56, .22), gi: 1.5, env: C(1.0, .90, .78), bg: C(.36, .32, .26), glass: 1.0, fire: 0, lamp: 2.4 },
  { sky: C(1.62, 1.70, 1.66), key: C(1, .95, .84), ki: 4.0, glow: C(1, .58, .25), gi: .9, env: C(1.1, 1.12, 1.1), bg: C(.40, .42, .37), glass: 1.12, fire: 0, lamp: 1.7 },
  { sky: C(.98, .70, .84), key: C(1, .47, .22), ki: 3.0, glow: C(1, .52, .19), gi: 2.7, env: C(1.0, .66, .62), bg: C(.30, .17, .16), glass: .82, fire: .35, lamp: 3.4 },
  { sky: C(.30, .44, .80), key: C(.46, .64, 1), ki: 1.35, glow: C(1, .50, .17), gi: 4.6, env: C(.42, .56, .88), bg: C(.05, .085, .15), glass: .5, fire: 1, lamp: 4.6 }];
const now = { ...DAY[0], sky: DAY[0].sky.clone(), key: DAY[0].key.clone(), glow: DAY[0].glow.clone(), env: DAY[0].env.clone(), bg: DAY[0].bg.clone() }; let hour = +(q.get('hour') || 0) % 4;
function daylight(dt, jump) { const k = jump ? 1 : 1 - Math.exp(-dt * .8), d = DAY[hour]; for (const c of ['sky', 'key', 'glow', 'env', 'bg']) now[c].lerp(d[c], k); for (const n of ['ki', 'gi', 'glass', 'fire', 'lamp']) now[n] += (d[n] - now[n]) * k; U.uSky.value.copy(now.sky); U.uGlow.value.copy(now.glow).multiplyScalar(now.gi); U.uEnv.value.copy(now.env); key.color.copy(now.key); key.intensity = now.ki; }

let G = {}, game, comp, bloom, grade, water, flies, fx = {}, M, inserts = {}, glass; const ballMeshes = [], perches = []; let shake = 0, view = +(q.get('view') ?? localStorage.getItem('zenball.view') ?? 0) % 3 || 0, power = 0, charging = false, paused = false, ready = false;

// ---------- loading ----------
async function boot() {
  let n = 0; const total = 26, step = (t) => { n++; $('bar').style.width = Math.min(100, n / total * 100) + '%'; if (t) $('loadText').textContent = t; };
  const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
  const [glb] = await Promise.all([gl.loadAsync(import.meta.env.BASE_URL + 'assets/garden.glb').then((g) => (step('Filling the stream'), g)), loadTextures(() => step()), document.fonts.load('60px "Yuji Boku"', 'Zenball').then(() => step())]);
  build(glb.scene); $('loadText').textContent = 'Waking the butterflies'; await new Promise((r) => setTimeout(r, 30)); resize(); daylight(0, true); probes(); key.shadow.needsUpdate = true; frame(performance.now()); $('load').hidden = true; $('menu').hidden = false; $('cover').classList.add('title'); ready = true; document.body.dataset.ready = '1'; if (vrReady) vr.warm(); sound.start(); /* music on the title screen: at once where the browser allows it, otherwise from the first click or key */ if (q.has('play')) { $('cover').style.display = 'none'; begin(); }
}
function build(root) {
  const SH = LITE ? 2 : 5; M = makeMaterials(SH); envMap(); skybox();
  // the glTF optimiser merges look-alike materials, so shading is chosen by object name
  const matOf = (n) => { const m = n.match(/^static_(\w+)/); if (m) return m[1]; return { playfield: 'playfield', flipper_top: 'bamboo', flipper_cap: 'brass', flipper: 'black', lantern: 'granite', tile: 'tile', wheel: 'cypress', shishi: 'bamboo', kicker: 'bamboo', lotus: 'petal', plunger: 'steel', spring: 'steel' }[Object.keys({ playfield: 1, flipper_top: 1, flipper_cap: 1, flipper: 1, lantern: 1, tile: 1, wheel: 1, shishi: 1, kicker: 1, lotus: 1, plunger: 1, spring: 1 }).find((k) => n.startsWith(k))]; };
  const meshes = []; root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh) meshes.push(o); G[o.name] = o; });
  for (const o of meshes) {
    const uv = o.geometry.attributes.uv; if (uv && !uv.done) { for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); uv.done = true; } // glTF v runs down, our textures run up
    o.material = M[matOf(o.name)] || o.material; o.receiveShadow = !/^static_(leaf|petal)/.test(o.name); o.castShadow = !/^(playfield|static_moss|waterfall|mural|backglass|flipper|plunger|spring|lotus|static_brass_x)/.test(o.name) && !/glow/.test(o.name); if (!/^(flipper|plunger|spring|wheel|shishi|kicker|tile|lantern|lotus)/.test(o.name)) { o.matrixAutoUpdate = false; }
  }
  scene.add(root);
  const mo = G.static_moss, sh = new THREE.InstancedMesh(mo.geometry, M.shell, SH); const I = new THREE.Matrix4(); for (let i = 0; i < SH; i++) sh.setMatrixAt(i, I); sh.matrixAutoUpdate = false; sh.matrix.copy(mo.matrixWorld); sh.matrixWorld.copy(mo.matrixWorld); sh.frustumCulled = false; sh.receiveShadow = false; scene.add(sh); fx.moss = sh;
  water = makeWater(renderer, scene); fx.falls = makeFalls(G.waterfall); fx.petals = makePetals(scene); fx.fire = makeFireflies(scene); fx.mist = makeMist(scene);
  G.mural.material = new THREE.MeshBasicMaterial({ map: tex.mural }); makeGlass();
  L.lanterns.forEach((l) => { const g = G['lantern_glow_' + l.id]; g.material = new THREE.MeshBasicMaterial({ color: 0xffffff }); const p = new THREE.PointLight(0xffa04a, 0, 5, 1.8); p.position.copy(at(l.x, l.y, .75)); scene.add(p); fx['L' + l.id] = { g, p, flash: 0, body: G['lantern_' + l.id] }; });
  // give the falling water something to glow against at night
  { const o = G.shishi, g = new THREE.Group(); g.position.copy(o.position); g.position.x += .1; scene.add(g); g.attach(o); G.shishi = g; } // tip about the axle, not the middle of the pipe
  for (const k of L.kickers) { const o = G['kicker_' + k.id], g = new THREE.Group(); g.position.copy(at(k.x, k.y - .94, .6)); scene.add(g); g.attach(o); fx['K' + k.id] = { g, a: .5, v: 0, hit: 0 }; } // turns about its axle
  makeInserts(); makeBalls();
  const lots = meshes.filter((o) => /^lotus_/.test(o.name)), hm = new Heights(meshes.filter((o) => !/^lotus_|playfield/.test(o.name))); fx.lotus = lots.map((o) => ({ o, k: 0 }));
  const seat = (x, y, pos = at(x, y, hm.top(x, -y, .08) + .05)) => { if (hm.top(pos.x, pos.z, .32) < pos.y + .25) { const p = { pos }; perches.push(p); return p; } }; // only places with room for wings
  for (const [x, y] of [[-3.05, .35], [1.98, -1.72], [.9, 3.6], [2.3, 3.25], [-2.86, -5.75], [2.2, -5.75], [3.3, -9.15]]) seat(x, y); // lanterns, torii, slings, corner moss
  for (const b of L.bridges) for (const k of [-1, 0, 1]) for (const e of [-1, 1]) { const x = b.x + b.half * k / 3, y = b.y + e * b.depth / 2; if (hm.top(x, -y, .24) < 1.03 + b.rise) seat(x, y); } // on the post caps, unless a ball track passes over
  fx.lotus.forEach((l) => { const q = new THREE.Box3(), a = l.o.geometry.attributes.position; for (let i = 0; i < a.count; i++) q.expandByPoint(new V().fromBufferAttribute(a, i).applyMatrix4(l.o.matrixWorld)); /* the closed flower only */ const o = q.getCenter(new V()), s = (q.max.y - q.min.y) / .34; o.y = l.y = q.min.y; l.s = s; o.y += .36 * s; l.seat = seat(0, 0, o); });
  flies = new Butterflies(scene, perches, hm); flies.reset(6); flies.onFlap = (p, startled) => life.wings(p, startled);
  composer();
}
function envMap() { // soft-box sky with warm lantern accents, blurred into a PMREM
  const s = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 p; float box(vec3 d, vec2 s){ vec3 q = normalize(p); float k = max(0.,dot(q,normalize(d))); return smoothstep(s.x,s.y,k); } void main(){ vec3 q = normalize(p); float y = q.y; vec3 c = mix(vec3(.10,.13,.08), vec3(.16,.13,.09), smoothstep(-.3,-.05,y)); c = mix(c, vec3(1.0,.82,.58)*.75, smoothstep(-.06,.10,y)*(1.-smoothstep(.10,.55,y))); c = mix(c, vec3(.55,.68,.70)*.55, smoothstep(.2,.9,y)); c += vec3(1.,.9,.72)*3.6*box(vec3(-.42,.95,-.48),vec2(.955,.975)); c += vec3(.8,.9,1.)*2.2*box(vec3(.8,.75,.35),vec2(.90,.96)); float t = atan(q.x,q.z); c *= 1. - .55*smoothstep(.35,.0,y)*smoothstep(-.05,.02,y)*(.5+.5*sin(t*9.+sin(t*23.))); gl_FragColor = vec4(c,1.); }` }));
  s.add(dome); const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(s, .01).texture; p.dispose();
}
function skybox() { // a lake garden all the way round, out of focus (blender/skybox.py): daylight and lantern light are separate pictures, mixed by the hour
  for (const k of ['sky_day', 'sky_glow']) { tex[k].wrapS = THREE.RepeatWrapping; tex[k].generateMipmaps = false; tex[k].minFilter = THREE.LinearFilter; tex[k].needsUpdate = true; }
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tDay: { value: tex.sky_day }, tGlow: { value: tex.sky_glow }, uTint: { value: C(1, 1, 1) }, uLamp: { value: C(1, 1, 1) }, uNight: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', // always centred on the camera, always behind everything
    fragmentShader: `uniform sampler2D tDay, tGlow; uniform vec3 uTint, uLamp; uniform float uNight; varying vec3 d;
      void main(){ vec3 q = normalize(d); vec2 uv = vec2(.5 + atan(q.x, -q.z) / 6.2831853, .5 + asin(clamp(q.y, -1., 1.)) / 3.14159265);
        vec3 c = texture2D(tDay, uv).rgb * uTint; float k = distance(q, normalize(vec3(-.62, .34, -.72))); c += uNight * vec3(.62, .72, .95) * (.55 * smoothstep(.075, .045, k) + .10 * exp(-k * 5.)); // a soft moon
        c += texture2D(tGlow, uv).rgb * uLamp; c *= mix(.05, .68, smoothstep(-.82, -.16, q.y)); gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }); // falls away to dark underneath, so the table and the score stand out
  fx.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m); fx.sky.frustumCulled = false; fx.sky.renderOrder = 1; scene.add(fx.sky); }

// ---------- backglass with title and seven-segment score ----------
function makeGlass() {
  const c = document.createElement('canvas'); c.width = 1920; c.height = 708; const x = c.getContext('2d'); const im = tex.backglass.image; x.drawImage(im, 0, 0, 1920, 708); let g = x.createLinearGradient(0, 380, 0, 708); g.addColorStop(0, 'rgba(14,20,14,0)'); g.addColorStop(1, 'rgba(14,20,14,.62)'); x.fillStyle = g; x.fillRect(0, 0, 1920, 708);
  x.font = '230px "Yuji Boku"'; x.textAlign = 'center'; const px = 708 / 4.3, edge = 8, gap = 46, sh = .703 * px, ink = x.measureText('Zenball'), up = ink.actualBoundingBoxAscent + edge, down = ink.actualBoundingBoxDescent + edge, top = (708 - up - down - gap - sh) / 2; /* title and score display sit in the middle of the glass as one block */ const tx = 960, ty = top + up; x.lineJoin = 'round'; x.shadowColor = 'rgba(20,10,0,.75)'; x.shadowBlur = 34; x.shadowOffsetY = 10; x.lineWidth = 16; x.strokeStyle = '#3b210c'; x.strokeText('Zenball', tx, ty); x.shadowColor = 'transparent'; g = x.createLinearGradient(0, ty - 190, 0, ty + 30); g.addColorStop(0, '#fff3c4'); g.addColorStop(.45, '#f2c565'); g.addColorStop(.55, '#d3933a'); g.addColorStop(1, '#ffe09a'); x.fillStyle = g; x.fillText('Zenball', tx, ty);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; G.backglass.material = new THREE.MeshBasicMaterial({ map: t });
  const s = document.createElement('canvas'); s.width = 960; s.height = 150; const st = new THREE.CanvasTexture(s); st.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(4.5, .703), new THREE.MeshBasicMaterial({ map: st, transparent: true })); const b = new THREE.Box3().setFromObject(G.backglass), w = G.backglass; const s0 = (top + sh / 2) / px; /* height of its middle, measured up the leaning glass */ m.position.set(0, b.min.y + s0 * Math.cos(.1), b.max.z - s0 * Math.sin(.1) + .05); m.rotation.x = -.10; m.renderOrder = 3; scene.add(m); glass = { x: s.getContext('2d'), t: st, m, shown: -1, val: 0 }; drawScore(0);
}
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const digits = {}; function digit(ch) { // one glowing figure, drawn once and then stamped: the glow is far too slow to redraw while the score runs up
  if (digits[ch]) return digits[ch]; const c = document.createElement('canvas'), w = 62, h = 92, on = SEG[ch] || ''; c.width = w + 60; c.height = 150; const x = c.getContext('2d'), P = { a: [8, 0, w - 8, 0], b: [w, 5, w, h / 2 - 5], c: [w, h / 2 + 5, w, h - 5], d: [8, h, w - 8, h], e: [0, h / 2 + 5, 0, h - 5], f: [0, 5, 0, h / 2 - 5], g: [8, h / 2, w - 8, h / 2] };
  x.lineCap = 'round'; x.transform(1, 0, -.09, 1, 39, 29); for (const k in P) { const l = on.includes(k); x.strokeStyle = l ? '#ff9a2e' : '#2b170b'; x.lineWidth = l ? 10 : 9; x.shadowColor = '#ff7a10'; x.shadowBlur = l ? 16 : 0; x.beginPath(); x.moveTo(P[k][0], P[k][1]); x.lineTo(P[k][2], P[k][3]); x.stroke(); if (l) { x.shadowBlur = 0; x.strokeStyle = '#ffd98a'; x.lineWidth = 4; x.stroke(); } } return (digits[ch] = c);
}
function drawScore(v) {
  const x = glass.x; glass.shown = v; x.clearRect(0, 0, 960, 150); x.fillStyle = '#b78b3c'; x.beginPath(); x.roundRect(4, 4, 952, 142, 26); x.fill(); x.fillStyle = '#120a06'; x.beginPath(); x.roundRect(12, 12, 936, 126, 20); x.fill();
  const s = String(v).padStart(8, ' '), w = 62; let cx = 116; const lead = s.search(/\d/);
  for (let i = 0; i < 8; i++) { x.drawImage(digit(s[i]), cx - 30, 0); cx += w + 28; if (i === 1 || i === 4) { x.fillStyle = i >= lead ? '#ffb350' : '#2b170b'; x.beginPath(); x.arc(cx - 11, 124, 6, 0, 7); x.fill(); } } glass.t.needsUpdate = true;
}

// ---------- playfield inserts ----------
function icon(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'); x.translate(80, 80); x.lineWidth = 5; x.lineJoin = 'round'; x.strokeStyle = '#4b2c14'; const disc = kind !== 'arrow'; const path = new Path2D(); if (disc) path.arc(0, 0, 70, 0, 7); else { path.moveTo(0, -68); path.lineTo(62, 46); path.quadraticCurveTo(0, 66, -62, 46); path.closePath(); }
  x.fillStyle = '#c99a5e'; x.fill(path); x.stroke(path); x.lineWidth = 3; x.save(); x.scale(.86, .86); x.stroke(path); x.restore(); x.fillStyle = '#efd4a0'; x.lineWidth = 3.4;
  if (disc) { for (const [n, r, w] of [[8, 52, 15], [6, 34, 11]]) for (let i = 0; i < n; i++) { x.save(); x.rotate(i / n * 6.283 + (n === 6 ? .3 : 0)); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-w, -r * .62, 0, -r); x.quadraticCurveTo(w, -r * .62, 0, 0); x.fill(); x.stroke(); x.restore(); } x.beginPath(); x.arc(0, 0, 8, 0, 7); x.fill(); x.stroke(); } else for (const s of [1, .6]) { x.beginPath(); x.moveTo(-24 * s, 30 - 26 * (1 - s)); x.quadraticCurveTo(0, -40 * s, 0, -44 * s); x.quadraticCurveTo(0, -40 * s, 24 * s, 30 - 26 * (1 - s)); x.fill(); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function makeInserts() {
  const T = { lotus: icon('lotus'), arrow: icon('arrow') }, geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const add = (id, kind, x, y, s, rot, col) => { const m = lit(new THREE.MeshStandardMaterial({ map: T[kind], emissiveMap: T[kind], emissive: col, emissiveIntensity: 0, transparent: true, alphaTest: .02, roughness: .45, depthWrite: false }), { noBake: 1, bake: 'pfBake(vWP)', env: .5 }); const o = new THREE.Mesh(geo, m); o.position.copy(at(x, y, .008)); o.scale.setScalar(s); o.rotation.y = rot; o.receiveShadow = true; o.renderOrder = 1; const g = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: softTex, color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); g.position.copy(at(x, y, .014)); g.scale.setScalar(s * 2.7); g.renderOrder = 1; scene.add(o, g); inserts[id] = { m, g, v: 0, want: 0 }; };
  const amber = 0xffa53c, rose = 0xff7f9c, jade = 0x7fe0a0;
  for (const b of L.banks) { const dx = b.to[0] - b.from[0], dy = b.to[1] - b.from[1], l = Math.hypot(dx, dy), s = b.id === 'L' ? 1 : -1, nx = dy / l * s, ny = -dx / l * s; for (let i = 0; i < b.n; i++) { const t = (i + .5) / b.n; add(b.id + i, 'lotus', b.from[0] + dx * t + nx * .46, b.from[1] + dy * t + ny * .46, .42, 0, b.id === 'L' ? amber : jade); } }
  for (const r of L.rollovers) add(r.id, 'lotus', r.x, r.y + .05, .44, 0, rose);
  for (const k of L.kickers) add('k' + k.id, 'arrow', k.x, k.y + .46, .54, 0, jade); // lit while its bamboo pipe is ready
  for (const [k, x, y, r] of [['left', -2.27, 1.53, .33], ['left2', -2.03, .82, .33], ['right', 2.195, 2.35, -.12], ['right2', 2.185, 1.75, -.12]]) add(k, 'arrow', x, y, .5, r, amber);
}

// ---------- chrome balls: cube-map probes + analytic floor reflection ----------
const PR = [[-2.6, -5.2], [2, -5.2], [-.35, -8.2], [-.35, -3], [-2.2, .4], [1.6, .6], [-.35, 3.3], [4.4, -3.5], [-3.6, 4], [2.6, 5.4]]; let probeRT = [], probing = -1; const probeCam = new THREE.CubeCamera(.15, 60, new THREE.WebGLCubeRenderTarget(16)), probeAt = (i) => at(...PR[i], i > 7 ? 1.6 : .45);
function probes() { const cam = probeCam; const hide = ballMeshes.map((b) => b.g); hide.forEach((o) => (o.visible = false)); const sm = renderer.shadowMap.needsUpdate; key.shadow.needsUpdate = true; const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  PR.forEach((_, i) => { probeRT[i] ||= new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); cam.renderTarget = probeRT[i]; cam.position.copy(probeAt(i)); cam.update(renderer, scene); }); renderer.toneMapping = tm; }
function probeStep() { // when the light changes: one side of one probe each frame, so that play never halts for it
  const i = Math.floor(probing / 6), side = probing % 6, rt = probeRT[i], old = renderer.getRenderTarget(), xr = renderer.xr.enabled, hide = [...ballMeshes.flatMap((b) => [b.g, b.s]), fx.moss, G.static_leaf, G.static_petal].filter((o) => o.visible); hide.forEach((o) => (o.visible = false));
  probeCam.position.copy(probeAt(i)); probeCam.updateMatrixWorld(true); renderer.xr.enabled = false; rt.texture.generateMipmaps = side === 5; renderer.setRenderTarget(rt, side); renderer.render(scene, probeCam.children[side]); renderer.setRenderTarget(old); rt.texture.generateMipmaps = true; renderer.xr.enabled = xr; hide.forEach((o) => (o.visible = true)); if (++probing >= PR.length * 6) probing = -1;
}
function makeBalls() {
  const geo = new THREE.SphereGeometry(L.ballR, 28, 20), sg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, eA: { value: null }, eB: { value: null }, uMix: { value: 0 }, tPF: { value: tex.playfield_c }, tPM: { value: tex.playfield_m }, uC: { value: new V() }, uKeyC: { value: new THREE.Color() }, uKeyD: { value: key.position.clone().normalize() } }, vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`uniform samplerCube eA, eB; uniform float uMix; uniform sampler2D tPF, tPM, uLM; uniform vec3 uC, uKeyC, uKeyD, uSky, uGlow; varying vec3 vN; varying vec3 vP;
        void main(){ vec3 N = normalize(vN), I = normalize(vP-cameraPosition), R = reflect(I,N); vec3 e = mix(textureCube(eA, vec3(-R.x,R.yz)).rgb, textureCube(eB, vec3(-R.x,R.yz)).rgb, uMix);
          if(R.y < -.02){ float t = vP.y/-R.y; vec3 h = vP+R*t; vec2 u = vec2(h.x/10.+.5, -h.z/20.+.5); float ed = smoothstep(4.6,3.4,t); if(u.x>.02&&u.x<.98&&u.y>.01&&u.y<.80){ vec4 lm = texture2D(uLM,u); vec3 a = texture2D(tPF,u).rgb; float sd = (.5-texture2D(tPM,u).r)*2.; a = mix(vec3(.05,.16,.15), a, smoothstep(-.05,.03,sd)); float r = length(h.xz-uC.xz); float occ = smoothstep(.02,.62,r+max(0.,uC.y-.24)*2.); vec3 fl = a*(uSky*lm.r*1.2+uGlow*lm.g*lm.g*8.+uKeyC*.55)*.3183*occ; e = mix(e, fl, ed*smoothstep(-.02,-.14,R.y)); } }
          float up = smoothstep(.05,.95,R.y); vec3 skyC = uSky*.62+uKeyC*.24+vec3(.16); e = mix(e, skyC*(.75+.5*smoothstep(.55,.95,dot(R,normalize(vec3(-.35,1.,.25))))), up*.82); e = max(e, vec3(.05)); float f = pow(1.-max(0.,dot(-I,N)),5.); vec3 c = e*mix(vec3(.90,.91,.92), vec3(1.), f); float s = pow(max(0.,dot(R,uKeyD)), 900.); c += uKeyC*s*7.; c *= mix(.72,1.,smoothstep(-1.,.1,N.y)); gl_FragColor = vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    const g = new THREE.Mesh(geo, m); const s = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: softTex, color: 0, transparent: true, opacity: .6, depthWrite: false })); s.renderOrder = 3; g.visible = s.visible = false; scene.add(g, s); ballMeshes.push({ g, s, m, a: -1, b: -1, mix: 0, px: 0, py: 0 });
  }
}
let sunk = null;
function drawBalls(dt) {
  if (sunk && (sunk.t += dt) > .55) sunk = null; if (sunk) { const k = 1 - Math.exp(-dt * 7), a = sunk.t * 13; sunk.cx += (L.drain.x - sunk.cx) * k; sunk.cy += (L.drain.y - sunk.cy) * k; const r = .16 * (1 - sunk.t / .55); sunk.x = sunk.cx + Math.cos(a) * r; sunk.y = sunk.cy + Math.sin(a) * r; } // a lost ball circles down the whirlpool
  ballMeshes.forEach((bm, i) => {
    const b = table.balls[i] || (i === table.balls.length ? sunk : null); bm.g.visible = bm.s.visible = !!b; if (!b) { sound.roll(i); U.uBalls.value[i].set(0, -99, 0, 0); return; }
    let h = b.z + L.ballR, x = b.x, y = b.y; if (b.mode === 'rail' && b.lat) { const p = b.rail.at(b.s), n = Math.hypot(p.tx, p.ty) || 1; x += p.ty / n * -b.lat; y -= p.tx / n * -b.lat; h += Math.abs(b.lat) * .3; } if (b.mode === 'held' && !b.cup) { b.sink = b.deep ? 1.7 - 1.1 * THREE.MathUtils.smoothstep(b.age, .75, 1.45) : Math.min(1, (b.sink || 0) + dt * (b === sunk ? 1.9 : 6)); /* a returned ball starts out of sight and rises */ h -= b.sink * (b === sunk ? .5 : .34); x += Math.sin(clock * 5) * .03; y += Math.cos(clock * 5) * .03; } else { b.sink = 0; b.deep = false; }
    bm.g.position.copy(at(x, y, h)); bm.m.uniforms.uC.value.copy(bm.g.position); bm.m.uniforms.uKeyC.value.copy(key.color).multiplyScalar(key.intensity); U.uBalls.value[i].set(x, -y, b.z, 0);
    const up = Math.min(1, b.z / 2.4), sx = .02 + b.z * .42, sz = .05 + b.z * .5; bm.s.position.copy(at(x + sx, y - sz, Math.max(.017, b.mode === 'rail' && b.rail.name !== 'shooter' && b.s < b.rail.wire ? b.z + .03 : .017))); bm.s.scale.setScalar(.68 + up * .5); bm.s.material.opacity = b.mode === 'held' && !b.cup ? 0 : .72 * (1 - up * .8);
    let d0 = 1e9, d1 = 1e9, a = 0, c = 0; PR.forEach(([px, py], k) => { const d = (px - x) ** 2 + (py - y) ** 2; if (d < d0) { d1 = d0; c = a; d0 = d; a = k; } else if (d < d1) { d1 = d; c = k; } }); const lo = Math.min(a, c), hi = Math.max(a, c); const w = lo === a ? d0 / (d0 + d1) : d1 / (d0 + d1); bm.mix += (w - bm.mix) * (bm.a === lo && bm.b === hi ? Math.min(1, dt * 14) : 1); bm.a = lo; bm.b = hi; bm.m.uniforms.eA.value = probeRT[lo]?.texture; bm.m.uniforms.eB.value = probeRT[hi]?.texture; bm.m.uniforms.uMix.value = bm.mix;
    const sp = Math.hypot(b.vx, b.vy); { const R = b.rail, rail = b.mode === 'rail', on = paused ? '' : rail ? (b.s < R.wire || R.name === 'shooter' ? 'bamboo' : 'wire') : b.cup ? '' : b.mode === 'held' ? 'pool' : b.z < .1 ? 'sand' : ''; sound.roll(i, on, rail ? Math.abs(b.sv) : sp, bm.g.position, { dt, gone: b.s, veil: rail && R.veil && b.s > R.veil && b.s < R.falls }); } if (b.mode === 'free' && b.z < .15 && Math.abs(x + .35) < 1.7 && sp > .4) { const st = Math.hypot(x - bm.px, y - bm.py); if (st > .07) { water.rip.drop(x, y, -Math.min(.16, .03 + sp * .009), .17); bm.px = x; bm.py = y; } }
  });
}

// ---------- post ----------
function composer() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .26, .5, 1.45); comp.addPass(bloom); comp.addPass(new OutputPass());
  grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uA: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform sampler2D tDiffuse; uniform float uA; varying vec2 vUv; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} void main(){ vec3 c = texture2D(tDiffuse,vUv).rgb; float l = dot(c,vec3(.3,.59,.11)); c = mix(vec3(l),c,1.22); c = mix(c, c*c*(3.-2.*c), .34); vec2 q = (vUv-.5)*vec2(mix(1.,uA,.55),1.); c *= 1.-.42*smoothstep(.42,1.02,length(q)); c += (h(vUv*917.)-.5)/255.; gl_FragColor = vec4(c,1.); }' }); comp.addPass(grade);
}

// ---------- camera ----------
const VIEWS = [{ name: 'Following the ball', follow: true, pitch: 43, fov: 45, top: 6.2 }, { name: 'Table view', pitch: 43, fov: 45, top: 6.7 }, { name: 'Low view', score: true, pitch: 23, fov: 50, top: 7.4 }]; let devcam = null; const cam = { d: 30, up: 0, tx: 0, tz: 0 }; const look = new V(), camP = new V(), fLook = new V(), fPos = new V(), glide = { o: Array(7).fill(0), v: Array(7).fill(0), p: null, pv: Array(7).fill(0), go: false }, follow = new Follow(), flight = new Flight(); let viewT = 0, flyT = 0, fly = calm ? 0 : 1, onTitle = true; // the title screen flies; reduced-motion visitors get the still table
function fit() { // pull back until cabinet and score display are both in frame
  const v = VIEWS[view], a = innerWidth / innerHeight, port = a < .8; camera.fov = v.fov; camera.aspect = a; camera.updateProjectionMatrix(); const p = v.pitch * Math.PI / 180, th = Math.tan(v.fov * Math.PI / 360), dir = new V(0, Math.sin(p), Math.cos(p)), upv = new V(0, Math.cos(p), -Math.sin(p)); const pts = [[-5.3, .4, 10.3], [5.3, .4, 10.3], [-(port ? 5.2 : 6.0), v.top, -10.6], [port ? 5.2 : 6.0, v.top, -10.6]].map((q) => new V(...q)); let best = 60, off = 0;
  for (let d = 14; d < 70; d += .25) { let lo = -1e9, hi = 1e9, ok = true; for (const q of pts) { const dz = d - q.dot(dir), y = q.dot(upv), h = th * dz; if (dz < 1 || Math.abs(q.x) > h * a * .99) { ok = false; break; } lo = Math.max(lo, y - h); hi = Math.min(hi, y + h); } if (ok && lo <= hi) { best = d; off = (lo + hi) / 2; break; } } cam.d = best; cam.up = off; cam.dir = dir; cam.upv = upv;
}
function moveCam(dt) { const b = table.balls.filter((q) => q.mode !== 'held' || q.cup).sort((a, c) => a.y - c.y)[0]; const live = game?.state === 'play' && b && !calm; const k = 1 - Math.exp(-dt * 2.2); cam.tx += ((live ? b.x * .07 : Math.sin(clock * .13) * (calm ? 0 : .5)) - cam.tx) * k; cam.tz += ((live ? -b.y * .045 : 0) - cam.tz) * k; shake *= Math.exp(-dt * 9); look.copy(cam.upv).multiplyScalar(cam.up); look.x += cam.tx * .55; look.z += cam.tz; camP.copy(cam.dir).multiplyScalar(cam.d).add(look); camP.x += cam.tx * .9; const F = follow; F.update(table.balls, dt * pace, camera.aspect, !!VIEWS[view].follow); const fp = [F.x * .86, F.h + Math.sin(PITCH) * F.d, -F.y + Math.cos(PITCH) * F.d, F.x, F.h, -F.y, VIEWS[view].fov], fv = fp.map((x, i) => (glide.fp && dt > 0 && i < 6 ? (x - glide.fp[i]) / dt : 0)); glide.fp = fp; if (VIEWS[view].follow) {
    look.set(F.x, F.h, -F.y); camP.set(F.x * .86, F.h + Math.sin(PITCH) * F.d, -F.y + Math.cos(PITCH) * F.d); }
  const g = glide, tgt = [...camP.toArray(), ...look.toArray(), VIEWS[view].fov]; // on a view change, keep the camera's place and speed and let the difference die away
  if (g.go && g.p && !calm) { const tv = tgt.map((_, i) => (VIEWS[view].follow ? fv[i] : 0)); g.o = tgt.map((x, i) => g.p[i] - (x - tv[i] * dt)); g.v = g.pv.map((x, i) => x - tv[i]); } g.go = false;
  { const w = 4.6, x = w * dt, e = Math.exp(-x); for (let i = 0; i < 7; i++) { const c = g.v[i] + w * g.o[i], o = (g.o[i] + c * dt) * e; g.v[i] = (g.v[i] - w * c * dt) * e; g.o[i] = Math.abs(o) < 1e-5 ? 0 : o; } }
  const cur = tgt.map((x, i) => x + g.o[i]); if (g.p && dt > 0) g.pv = cur.map((x, i) => (x - g.p[i]) / dt); g.p = cur; camP.fromArray(cur, 0); look.fromArray(cur, 3);
  fly = Math.max(0, Math.min(1, fly + (onTitle && !calm ? dt / 2.4 : -dt / 1.5))); let roll = 0, near = 1, fov = cur[6]; if (fly > 0) { flyT += dt; const f = flight.sample(flyT), k = fly * fly * fly * (fly * (fly * 6 - 15) + 10); fPos.set(f.pos[0], f.pos[2] + Math.sin(flyT * 2.1) * .025, -f.pos[1]); fLook.set(f.look[0], f.look[2], -f.look[1]); camP.lerp(fPos, k); look.lerp(fLook, k); roll = f.roll * k; near = .12; fov += ((camera.aspect < .8 ? 72 : 56) - fov) * k; }
  if (camera.fov !== fov || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
  camera.position.copy(camP); camera.position.x += Math.sin(clock * 47) * shake; camera.position.y += Math.sin(clock * 39) * shake * .5; camera.lookAt(look); if (roll) camera.rotateZ(roll); if (cam.free) { camera.position.copy(cam.free[0]); camera.lookAt(cam.free[1]); } devcam?.update(dt); }
let scale = 1; function resize() { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 1.2) * scale; renderer.setPixelRatio(r); renderer.setSize(w, h, false); comp?.setPixelRatio(r); comp?.setSize(w, h); bloom?.setSize(w * r / 2, h * r / 2); if (grade) grade.uniforms.uA.value = w / h; fx.fire.uniforms.uPx.value = fx.mist.pm.uniforms.uPx.value = h * r / 900; fit(); }
addEventListener('resize', () => ready && !vr.on && resize());

// ---------- messages from the rules ----------
let msgT = 0; const msgs = []; function message(m) { const e = $('msg'); if (msgT > .9 && m.tone !== 'hour' && msgs.length < 2) { msgs.push(m); return; } e.className = ''; void e.offsetWidth; e.dataset.tone = m.tone || ''; e.children[0].textContent = m.big; e.children[1].textContent = m.small || ''; e.className = 'on'; msgT = m.hold || 1.9; }
const bankAt = (id, i) => { const b = L.banks.find((k) => k.id === id), t = i === undefined ? .5 : (i + .5) / b.n; return at(b.from[0] + (b.to[0] - b.from[0]) * t, b.from[1] + (b.to[1] - b.from[1]) * t, .4); }; // where each sound comes from
const SPOT = { pool: at(L.pool.x, L.pool.y, .1), drain: at(L.drain.x, L.drain.y, .1), sky: at(0, 9, 4), plunger: at(4.53, -7.4, .3), front: at(-.35, -8, .3) };
function say(type, d) {
  if (type === 'msg') message(d); else if (type === 'tile') { sound.at(bankAt(d.id, d.i)).hit('tile'); } else if (type === 'bank') sound.at(bankAt(d.id)).run([5, 7, 8, 10, 12], .08, .2); else if (type === 'butterfly') { const b = flies.add(undefined, at(d.id === 'left' ? -2.5 : .5, d.id === 'left' ? 7 : 7.5, 2.6)); if (b) b.t = 6; sound.at(at(d.id === 'left' ? -2.5 : .5, 7.2, 2.4))[d.combo > 1 ? 'flow' : 'ramp'](d.combo); } else if (type === 'hour') { hour = d.hour; const s = sound.at(SPOT.sky); s.bell(196, .2); s.run([2, 5, 7, 9, 10, 12], .14, .2); relight = 4.2; } else if (type === 'multi') { const s = sound.at(SPOT.pool); s.bell(147, .22); s.run([0, 2, 5, 7, 10, 12, 13], .11, .22); } else if (type === 'saved') sound.at(SPOT.drain).run([4, 7], .12, .16); else if (type === 'roll') { const r = L.rollovers.find((k) => k.id === d.id); sound.at(at(r.x, r.y, .1)).pluck(440, .12); }
  else if (type === 'ballEnd') { sound.at(SPOT.drain).drain(); message({ big: d.total ? `+${d.total.toLocaleString('en-US')}` : 'Rest', small: d.total ? `${d.flock} butterflies and ${d.blooms} blooms, ×${d.x}` : 'The garden is still', hold: 2.7 }); } else if (type === 'over') { over(d); } else if (type === 'start') { hour = 0; relight = 3; flies.reset(4); }
}
const gong = () => sound.at(SPOT.sky).bell(147, .2); // opens and closes every game
function over(d) { gong(); $('menuSub').textContent = d.best && d.score ? `A new best: ${d.score.toLocaleString('en-US')}` : `You scored ${d.score.toLocaleString('en-US')}`; $('play').textContent = 'Play again'; setTimeout(() => { $('cover').classList.remove('gone'); $('cover').classList.add('title'); onTitle = true; $('hud').hidden = true; $('play').focus(); }, 1400); }
function begin() { sound.start(); paused = false; onTitle = false; $('cover').classList.add('gone'); $('hud').hidden = false; $('play').blur(); if (game.state === 'play' && game.wasPaused) { game.wasPaused = false; return; } if (game.state === 'attract' || game.state === 'over') { gong(); game.start(); } }
function pause() { if (game.state !== 'play' && game.state !== 'bonus') return; if (paused) { paused = false; $('cover').classList.add('gone'); sound.pause(false); } else { paused = true; dropInput(); sound.pause(true); $('cover').classList.remove('title'); $('menuSub').textContent = 'Paused. Take your time.'; $('play').textContent = 'Continue'; $('cover').classList.remove('gone'); } }
$('play').onclick = () => { if (paused) pause(); else begin(); };

// ---------- physical reactions ----------
let relight = 0, wheelV = .9, sh = { a: 0, t: 0 };
function react(e) {
  const p = e.x !== undefined ? at(e.x, e.y, e.h ?? .3) : null, here = (q = p) => sound.at(q);
  switch (e.type) {
    case 'lantern': { const l = fx['L' + e.id]; l.flash = 1; here().hit('lantern'); flies.startle(p, 1.5); shake = Math.max(shake, .02); break; }
    case 'sling': fx.sl = { id: e.id, t: 1 }; here().hit('sling', e.v); shake = Math.max(shake, .025); flies.startle(p, 1.2); break;
    case 'wheel': wheelV += 5 + e.v * .5; here().splash(.7); break;
    case 'tile': { const t = G[`tile_${e.id}_${e.i}`]; if (t) t.userData.kick = 1; here().hit('wall', 9); break; }
    case 'flip': { const f = L.flippers.find((k) => k.id === e.id); here(at(f.x, f.y, .3)).flip(e.on); } break; case 'flipHit': here().hit('flipHit', e.v * .8); break;
    case 'wall': case 'post': case 'guide': case 'clack': here().hit(e.type, e.v); break;
    case 'cup': fx['K' + e.id].hit = 1; here().wood(.45, 300); break;
    case 'kick': { fx['K' + e.id].v = 26; const s = here(); s.wood(1, 330); s.wood(.6, 165); s.thud(.7); shake = Math.max(shake, .02); flies.startle(p, 1.2); } break;
    case 'arm': if (e.on) here(at(L.kickers.find((k) => k.id === e.id).x, -8, .6)).wood(.3, 420); break;
    case 'falls': here().plunge(.8 + .2 * Math.min(1, e.v / 9)); break;
    case 'pool': water.rip.drop(L.pool.x, L.pool.y, -1.0, .3); here(SPOT.pool).splash(1.6); break; case 'eject': water.rip.drop(L.pool.x, L.pool.y, .8, .3); { const s = here(SPOT.pool); s.splash(1); s.wood(.7, 260); } break;
    case 'land': if (Math.abs(e.x + .35) < 1) { water.rip.drop(e.x, e.y, -.3, .2); here().splash(.7); } else here().hit('wall', 8); break;
    case 'launch': { const s = here(SPOT.plunger); s.wood(.8, 200); s.burst(500, .7, .12, .5); } break; case 'rampEnter': { const r = table.rails[e.id].at(0); here(at(r.x, r.y, .3)).wood(.4, 520); }; break; case 'drain': sunk = { id: -1, mode: 'held', t: 0, cx: e.x, cy: e.y, x: e.x, y: e.y, z: 0, vx: 0, vy: 0 }; water.rip.drop(L.drain.x, L.drain.y, -.9, .3); here(SPOT.drain).splash(1.4); break;
  }
}
function animate(dt, t) {
  wheelV += (.9 - wheelV) * Math.min(1, dt * .9); G.wheel.rotation.x -= wheelV * dt; /* paddles in the water move downstream */ if (Math.random() < dt * 5) water.rip.drop(L.wheel.x + .1, L.wheel.y - .35 + Math.random() * .5, -.09 - Math.random() * .06, .12); if (Math.random() < dt * 22) water.rip.drop(L.cx + (Math.random() - .5) * 1.7, 5.1 + Math.random() * .2, (Math.random() - .5) * .5, .14);
  sh.t += dt; const S = sh.t % 7.5; const a = S < 6 ? -.30 : S < 6.45 ? -.30 + (S - 6) / .45 * .85 : S < 6.8 ? .55 : .55 - (S - 6.8) / .16 * .85; const na = Math.max(-.30, a); if (sh.a > -.15 && na <= -.29) { sound.at(G.shishi.position).wood(.35, 340); sh.a = na; } sh.a = na; G.shishi.rotation.z = na;
  for (const k of table.kickers) { const o = fx['K' + k.id], down = k.ready || k.ball; o.hit *= Math.exp(-dt * 9); /* low behind the ball while ready, up and out of the way once used */ const goal = down ? -.46 - o.hit * .1 : .5; for (let i = 0; i < 4; i++) { const h = Math.min(dt, .05) / 4; o.v += ((goal - o.a) * (down ? 90 : 160) - o.v * (down ? 13 : 15)) * h; o.a += o.v * h; } if (o.a > .72) { o.a = .72; o.v *= -.3; } if (o.a < -.6) { o.a = -.6; o.v = 0; } o.g.rotation.x = o.a; }
  table.flippers.forEach((f) => { G['flipper_' + f.id].rotation.set(0, f.a, 0); /* set all three: glTF angles past 90° load as (π, y, π) */ }); const pu = G.plunger, sp = G.spring; pu.userData.z ??= pu.position.z; sp.userData.z ??= sp.position.z; sp.userData.s ??= sp.scale.z; // compressed meshes load with a re-centring offset: always move relative to it
  pu.position.z = pu.userData.z + power * .55; sp.scale.z = sp.userData.s * (1 - power * .5); sp.position.z = sp.userData.z + power * .25;
  for (const l of L.lanterns) { const o = fx['L' + l.id]; o.flash *= Math.exp(-dt * 4.5); const f = .92 + .08 * Math.sin(t * 7 + l.x * 9) * Math.sin(t * 3.1 + l.y); o.g.material.color.setRGB(1, .60, .25).multiplyScalar((now.lamp * f + o.flash * 9)); o.p.intensity = o.flash * 26 + now.gi * .5; const w = 1 + o.flash * .05 * Math.sin(t * 60); o.body.userData.s ||= o.body.scale.clone(); o.body.scale.copy(o.body.userData.s).multiplyScalar(w); }
  for (const b of L.banks) for (let i = 0; i < b.n; i++) { const o = G[`tile_${b.id}_${i}`], u = o.userData; u.y0 ??= o.position.y; u.d ??= 0; u.kick = (u.kick || 0) * Math.exp(-dt * 7); u.d += ((game.tiles[b.id][i] ? .2 : 0) - u.d) * Math.min(1, dt * 9); o.position.y = u.y0 - u.d; o.rotation.x = -u.kick * .12 * Math.cos(t * 30); }
  const bloomN = game.state === 'play' || game.state === 'bonus' ? 1 + game.blooms : 8; fx.lotus.forEach((l, i) => { l.k += ((i < bloomN ? 1 : .06) - l.k) * Math.min(1, dt * .9); if (l.o.morphTargetInfluences) l.o.morphTargetInfluences[0] = l.k + Math.sin(t * .8 + i) * .025; if (l.seat) l.seat.pos.y = l.y + l.s * (.37 - .16 * l.k) + .04; });
  const play = game.state === 'play', bl = Math.sin(t * 6) > -.2 ? 1 : .1, att = (i) => (Math.sin(t * 1.6 - i * .7) > .55 ? .8 : .05); let n = 0;
  for (const k in inserts) { const s = inserts[k]; n++; let w; if (!play) w = att(n); else if (/^[LR]\d/.test(k)) w = game.tiles[k[0]][+k[1]] ? 1 : .0; else if (k[0] === 'k') w = table.kickers.find((q) => 'k' + q.id === k).ready ? 1.9 + .5 * Math.sin(t * 2.6) : 0; else if (k in game.lanes) w = game.lanes[k] ? 1 : 0; else { const side = k.startsWith('left') ? 'left' : 'right'; const hot = game.multi || game.comboT > 0; w = hot ? (Math.sin(t * 9 + (k.endsWith('2') ? 1.6 : 0)) > 0 ? 1 : .1) : (Math.sin(t * 2.4 + (k.endsWith('2') ? 1.2 : 0) + (side === 'left' ? 0 : 1.5)) * .35 + .4); } s.v += (w - s.v) * Math.min(1, dt * 14); s.m.emissiveIntensity = s.v * 1.7; s.g.material.opacity = s.v * (vr.on ? .09 : .30); /* added light looks stronger without the finishing passes */ }
  water.W.uPool.value += (((play && (game.lock || game.skill > 0 || game.multi)) ? 1 : 0) - water.W.uPool.value) * Math.min(1, dt * 4);
  water.W.uKoi.value.forEach((k, i) => { const T = t * (.10 + i * .017) + i * 2.1; const f = (T) => { const y = -2.6 + Math.sin(T) * 5.6 + i * .25; return [L.cx + Math.sin(T * 3.1 + i) * .42, Math.max(-8.4, Math.min(4.1, y))]; }; const a = f(T), b = f(T + .02); const an = Math.atan2(b[1] - a[1], b[0] - a[0]); k.set(a[0], a[1], an, 0); });
  if (fx.sl) { fx.sl.t -= dt * 6; if (fx.sl.t <= 0) fx.sl = null; }
  flies.update(dt, t); flies.mat.color.copy(now.sky).multiplyScalar(.42).add(tmpC.copy(now.key).multiplyScalar(now.ki * .13)).add(tmpC.setRGB(1, .6, .3).multiplyScalar(now.gi * .02)); fx.mist.update(t, tmpC.copy(now.sky).multiplyScalar(.62).add(tmpD.copy(now.key).multiplyScalar(now.ki * .10)));
  for (const m of [fx.falls, fx.petals, fx.mist.pm]) m.uniforms.uKey.value.copy(now.key).multiplyScalar(now.ki * .3); fx.fire.uniforms.uAmt.value = now.fire; fx.fire.pts.visible = now.fire > .001; tmpC.copy(now.sky).multiplyScalar(1 / 1.6).lerp(tmpD.setRGB(1, 1, 1), .35).multiplyScalar(now.glass); G.mural.material.color.copy(tmpC).multiplyScalar(.95); G.backglass.material.color.copy(tmpC).multiplyScalar(1.12); skyTint();
  if (relight > 0 && (relight -= dt) <= 0) probing = 0; if (probing >= 0) probeStep();
}
const tmpC = new THREE.Color(), tmpD = new THREE.Color(); function skyTint() { const u = fx.sky.material.uniforms, b = now.bg, m = (b.r + b.g + b.b) / 3; u.uTint.value.copy(b).multiplyScalar(.7 / m).addScalar(.3).multiplyScalar(m * 2.6); u.uLamp.value.setScalar(now.gi * .55); u.uNight.value = water.W.uKoiGlow.value = Math.max(0, now.fire * 1.6 - .6); }

// ---------- HUD ----------
const hud = {}; const set = (id, v, fn) => { if (hud[id] !== v) { hud[id] = v; fn ? fn(v) : ($(id).textContent = v); } };
function drawHud(dt) {
  set('hourName', HOURS[game.hour]); set('harm', Math.floor(game.harmony)); set('ring', Math.floor(game.harmony), (v) => ($('ring').style.strokeDasharray = `${v} 100`)); set('bonus', '×' + game.bonusX); set('flock', game.flock); set('best', Math.max(game.high, game.score).toLocaleString('en-US')); set('balls', game.ball + '.' + game.extra, () => [...$('balls').children].forEach((e, i) => e.classList.toggle('off', i > 3 - game.ball)));
  set('score', game.score.toLocaleString('en-US')); set('scoreOn', !!(VIEWS[view].follow || VIEWS[view].score), (v) => $('score').classList.toggle('on', v)); // the backglass score is out of sight in these views
  const lane = table.inLane(), hint = (viewT -= dt) > 0 ? tip : game.state !== 'play' ? '' : lane && !game.pending ? (document.body.classList.contains('pad') ? `Hold ${pads.sony ? 'Cross' : 'A'}, then release to launch` : matchMedia('(hover:none)').matches ? 'Hold, then release to launch' : 'Hold Space, then release to launch') : game.save > 0 && game.ballT < 40 ? 'Ball protected' : game.lock ? 'Shoot the moon pool' : ''; set('hint', hint, (v) => { if (v) $('hint').textContent = v; $('hint').classList.toggle('on', !!v); });
  if (msgT > 0 && (msgT -= dt) <= 0) { $('msg').className = 'off'; if (msgs.length) { const m = msgs.shift(); setTimeout(() => message(m), 160); } }
  if (glass.val !== game.score) { const d = game.score - glass.val; glass.val = Math.abs(d) < 12 ? game.score : glass.val + Math.trunc(d * Math.min(1, dt * 9)) + Math.sign(d); if (d < 0) glass.val = game.score; drawScore(glass.val); }
}

// ---------- input ----------
const down = new Set(), touch = new Map(); const L_ = ['ArrowLeft', 'ShiftLeft'], R_ = ['ArrowRight', 'ShiftRight']; const charge = (on) => { if (on && table.inLane() && game.state === 'play') charging = true; if (!on && charging) { charging = false; const p = power; table.launch(17.4 + p * 8.8); } };
const pads = new Pads((k, on) => { // a controller does just what the keys do
  if (on && vr.on && k === 'view') return vr.recentre();
  if (on) { document.body.classList.add('pad'); document.body.classList.toggle('sony', pads.sony); const menu = !$('cover').classList.contains('gone'); if (k === 'view') return $('bView').click(); if (k === 'pace') return setPace((paceI + 1) % 3, true); if (k === 'pause') return pause(); if (k === 'go' && menu) return $('play').click(); if (paused) return; if (k === 'go') charge(true); if (k === 'nudge') bump(0); }
  if (k === 'L' || k === 'R') syncFlip(); if (k === 'go' && !on) charge(false);
});
const flipHeld = (id) => (id === 'L' ? L_ : R_).some((k) => down.has(k)) || [...touch.values()].some((t) => t.k === id) || !!pads.held[id];
const syncFlip = () => { if (!game) return; for (const id of ['L', 'R']) { const want = !paused && flipHeld(id), f = table.flippers.find((q) => q.id === id); if (f && f.on !== want) game.flip(id, want); } };
const clearShift = (e) => { if (!e.shiftKey && (down.has('ShiftLeft') || down.has('ShiftRight'))) { down.delete('ShiftLeft'); down.delete('ShiftRight'); syncFlip(); } }; // Windows drops one Shift keyup when both Shifts are pressed together
const dropInput = () => { down.clear(); touch.clear(); charging = false; syncFlip(); };
addEventListener('keydown', (e) => { if (!ready || e.metaKey || e.ctrlKey || e.altKey) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); clearShift(e); if (e.repeat || down.has(e.code)) return; down.add(e.code); if (e.code === 'KeyM') return $('bMute').click(); if (e.code === 'KeyC') return $('bView').click(); if (e.code === 'KeyS') return setPace((paceI + 1) % 3, true); if (e.code === 'KeyP' || e.code === 'Escape') return pause(); if ((e.code === 'Space' || e.code === 'Enter') && !$('cover').classList.contains('gone')) { if (e.target.closest?.('#pace')) { down.delete(e.code); return; } e.preventDefault(); down.delete(e.code); $('play').click(); return; } if (paused) return; if (L_.includes(e.code) || R_.includes(e.code)) syncFlip(); if (e.code === 'Space' || e.code === 'ArrowDown') charge(true); if (e.code === 'ArrowUp' || e.code === 'KeyZ') bump(0); });
addEventListener('keyup', (e) => { down.delete(e.code); if (e.key === 'Meta') down.clear(); if (!e.shiftKey) { down.delete('ShiftLeft'); down.delete('ShiftRight'); } if (!ready) return; syncFlip(); if (e.code === 'Space' || e.code === 'ArrowDown') charge(false); });
addEventListener('gamepaddisconnected', () => { pads.read([]); if (document.body.classList.contains('pad') && !paused) pause(); }); // a flat battery should not cost a ball
const wake = () => { if (!paused && !document.hidden) sound.wake(); }; // browsers hold the sound back until a key or click
for (const n of ['keydown', 'pointerdown']) addEventListener(n, (e) => { document.body.classList.remove('pad'); clearShift(e); wake(); }, true); addEventListener('pointerup', (e) => { clearShift(e); wake(); }, true); // a finger or VR pointer counts only once lifted
document.addEventListener('visibilitychange', () => { if (vr.on) return; if (document.hidden) { dropInput(); sound.pause(true); } else if (!paused) sound.pause(false); }); // no music from a tab nobody is looking at
function bump(s) { if (game.state !== 'play') return; if (!game.nudge(s || (Math.random() - .5) * 3, 3.2)) return; shake = .12; sound.at(SPOT.front).wood(.5, 110); }
addEventListener('blur', () => { dropInput(); if (ready && game.state === 'play' && !paused && !q.has('play') && !vr.on) pause(); });
const cv = $('view'), endTouch = (id) => { const t = touch.get(id); if (!t) return; touch.delete(id); t.k === 'c' ? charge(false) : syncFlip(); };
cv.addEventListener('pointerdown', (e) => { if (!ready || paused || (e.pointerType === 'mouse' && e.button)) return; cv.setPointerCapture(e.pointerId); if (table.inLane()) { charge(true); touch.set(e.pointerId, { k: 'c' }); return; } const id = e.clientX < innerWidth / 2 ? 'L' : 'R'; touch.set(e.pointerId, { k: id, y: e.clientY }); syncFlip(); });
cv.addEventListener('pointermove', (e) => { const t = touch.get(e.pointerId); if (!t) return; if (e.pointerType === 'mouse' && !e.buttons) return endTouch(e.pointerId); if (t.y && t.y - e.clientY > 90) { t.y = 0; bump(0); } });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, (e) => endTouch(e.pointerId));
addEventListener('contextmenu', () => { if (touch.size) { touch.clear(); charging = false; syncFlip(); } });
$('bMute').onclick = () => { $('bMute').classList.toggle('off', sound.toggle()); $('bMute').blur(); }; $('bMute').classList.toggle('off', sound.muted); $('bView').onclick = () => { view = (view + 1) % VIEWS.length; localStorage.setItem('zenball.view', view); viewT = 1.6; tip = VIEWS[view].name; glide.go = true; fit(); $('bView').blur(); }; 
function setPace(i, show) { paceI = i; localStorage.setItem('zenball.pace', i); if (show) { viewT = 1.8; tip = PACES[i].name; } paceUI(); } function paceUI() { [...$('pace').querySelectorAll('button')].forEach((b, i) => b.setAttribute('aria-pressed', i === paceI)); } paceUI();
$('pace').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; setPace([...$('pace').querySelectorAll('button')].indexOf(b)); if (e.detail) $('play').focus({ focusVisible: false }); }; // after a mouse click, Space starts the game again
$('bPause').onclick = () => { pause(); $('bPause').blur(); };

// ---------- VR ----------
const vr = new VR(renderer, scene, camera, {
  start() { shake = 0; fpsN = fpsT = 0; $('vr').textContent = 'Leave VR'; }, hide() { if (!paused) pause(); },
  end() { $('vr').textContent = 'Enter VR'; pads.read([]); frames = 0; fpsN = fpsT = 0; if (!paused) pause(); resize(); } });
let vrReady = false; async function vrCheck() { vrReady = await VR.ready(); $('vr').hidden = !vrReady && !vr.on; if (vrReady && ready) vr.warm(); } vrCheck(); navigator.xr?.addEventListener?.('devicechange', vrCheck);
$('vr').onclick = async () => { $('vr').blur(); if (vr.on) return vr.leave(); sound.start(); try { await vr.enter(); } catch (e) { console.warn('VR', e); $('menuSub').textContent = 'VR could not start. Check that the headset is on and ready.'; } };
function vrFrame(f) { const pad = vr.update(f); if (!pad) return; pads.read([pad]); fx.fire.uniforms.uPx.value = fx.mist.pm.uniforms.uPx.value = vr.lens;
  const lane = table.inLane() && !game.pending, help = 'Triggers: flippers\nGrip: move table   Y: bring it back';
  if (paused) vr.say('Press A to continue', help); else if (game.state === 'attract') vr.say('Press A to begin', help); else if (game.state === 'over') vr.say('Press A to play again', `You scored ${game.score.toLocaleString('en-US')}`); else if (viewT > 0) vr.say(tip); else if (lane) vr.say('Hold A, then let go', game.ball === 1 ? 'Stick up: nudge\nX: speed   B: pause' : ''); else vr.say(''); }

// ---------- loop ----------
let last = 0, clock = 0, slow = 0, frames = 0, ft = 16, fpsN = 0, fpsT = 0; game = new Game(table, say);
function advance(dt) { table.update(dt); for (const e of table.drainEvents()) { game.on(e); react(e); } game.update(dt); }
function frame(ts) {
  const raw = (ts - last) / 1000; const dt = Math.min(.05, Math.max(0, raw)); last = ts; const run = !paused; if (run) { clock += dt; U.uTime.value = clock; pace += (PACES[paceI].k - pace) * Math.min(1, dt * 5); if (charging) power = Math.min(1, power + dt * 1.05); else power *= Math.exp(-dt * 30); if (game.state === 'play' || game.state === 'bonus') { advance(dt * pace); game.tick(dt); } daylight(dt); animate(dt, clock); life.update(dt, hour); }
  if (run) { const x = renderer.xr.enabled; renderer.xr.enabled = false; water.update(dt); renderer.xr.enabled = x; } drawBalls(dt); drawHud(dt); if (vr.on) shake = 0; else { moveCam(dt); camera.updateMatrixWorld(); } sound.listen(camera.matrixWorld.elements); if (vr.on) renderer.render(scene, camera); else comp.render(dt); ft += (raw * 1000 - ft) * .05; // drop resolution if the GPU can't keep up
  if (ready && !vr.on) { if (!fpsT || ts - fpsT > 2000) { fpsT = ts; fpsN = 0; } else if (++fpsN && ts - fpsT >= 500) { set('fps', Math.round(fpsN * 1000 / (ts - fpsT)) + ' fps'); fpsT = ts; fpsN = 0; } }
  if (ready && !vr.on && ++frames > 90 && document.visibilityState === 'visible' && !q.has('fixed')) { slow = ft > 20 ? slow + 1 : ft < 17.5 ? Math.max(0, slow - 1) : slow; if (slow > 60 && scale > .5) { scale *= .85; slow = 0; frames = 0; resize(); } }
}
renderer.setAnimationLoop((t, f) => { if (!ready) return; if (vr.on) { vrFrame(f); return frame(t); } pads.read(document.hasFocus() ? navigator.getGamepads?.() : []); frame(t); });
if (import.meta.env.DEV || q.has('debug')) import('./devcam.js').then((m) => { devcam = new m.DevCam(camera, cv); });
if (import.meta.env.DEV || q.has('debug')) window.Z = { vr, sound, life, Sound, get pace() { return pace; }, get devcam() { return devcam; }, table, get game() { return game; }, renderer, scene, camera, cam, G, fx, U, now, flight, get fly() { return fly; }, flyTo: (t) => { flyT = t; }, step: (s) => { for (let i = 0; i < s * 60; i++) advance(1 / 60); }, hour: (h) => { hour = h; daylight(0, true); probes(); }, follow, get flies() { return flies; }, perches, get ft() { return ft; }, get scale() { return scale; }, run: (sec, each) => { let t = last; for (let i = 0; i < sec * 60; i++) { t += 16.667; each?.(i); const c = comp.render; if (i < sec * 60 - 1) comp.render = () => {}; frame(t); comp.render = c; } const gl = renderer.getContext(); const p = new Uint8Array(4); const T = performance.now(); for (let i = 0; i < 5; i++) { t += 16.667; frame(t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); } last = t; return { ms: +((performance.now() - T) / 5).toFixed(1), score: game.score, state: game.state, balls: table.balls.map((b) => [b.mode, +b.x.toFixed(2), +b.y.toFixed(2), +b.z.toFixed(2)]) }; }, look: (x, y, h, d, p = 45) => { Z.free = true; const a = p * Math.PI / 180; cam.free = [at(x, y, h).add(new V(0, Math.sin(a) * d, Math.cos(a) * d)), at(x, y, h)]; } };
boot().catch((e) => { console.error(e); $('loadText').textContent = 'The garden could not load. Your browser needs WebGL 2; try reloading the page.'; });
