// Takes triangles nobody can see out of the exported garden: node blender/slim.mjs in.glb out.glb
// Curved shapes lose triangles only while their outline moves by less than a hair (ERR, in table units: a ball is .48 across) and their
// shading and baked light stay put. Pine needles and blossoms cannot be simplified that way, so there are fewer, wider needles and simpler petals.
import { NodeIO } from '@gltf-transform/core'; import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
const [, , IN, OUT] = process.argv, KEEP = .55, WIDE = 1.5, ERR = { static_rock: .012, static_moss: .006, static_brass: .006, static_bamboo: .006, static_bark: .012, static_darkwood: .005, static_walnut: .005, static_red: .005 };
await S.ready; const io = new NodeIO(), doc = await io.read(IN); let before = 0, after = 0;
const hash = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); }; // the same choice on every build
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const name = mesh.getName(), n0 = p.getIndices().getCount() / 3; before += n0;
  if (name === 'static_leaf') needles(p); else if (name === 'static_petal') blossoms(p); else if (ERR[name]) simplify(p, ERR[name]);
  const n1 = p.getIndices().getCount() / 3; after += n1; if (n1 !== n0) console.log(name.padEnd(18), String(n0).padStart(7), '→', String(n1).padStart(6));
}
console.log('all triangles     ', String(before).padStart(7), '→', String(after).padStart(6)); await io.write(OUT, doc);

function put(p, index, verts) { // keep only the listed vertices, in that order
  for (const s of p.listSemantics()) { const a = p.getAttribute(s), k = a.getElementSize(), src = a.getArray(), out = new src.constructor(verts.length * k); verts.forEach((v, i) => { for (let j = 0; j < k; j++) out[i * k + j] = src[v * k + j]; }); a.setArray(out); }
  p.getIndices().setArray(verts.length > 65535 ? new Uint32Array(index) : new Uint16Array(index));
}
function compact(p, index) { const at = new Map(), verts = []; put(p, Array.from(index, (v) => { let k = at.get(v); if (k === undefined) { at.set(v, k = verts.length); verts.push(v); } return k; }), verts); }
function simplify(p, err) {
  const P = p.getAttribute('POSITION'), n = P.getCount(), parts = [['NORMAL', 3, .008], ['COLOR_0', p.getAttribute('COLOR_0')?.getElementSize(), .02], ['COLOR_1', 2, .03], ['TEXCOORD_0', 2, .01]].filter(([s]) => p.getAttribute(s)), w = parts.flatMap(([, k, x]) => Array(k).fill(x)), at = new Float32Array(n * w.length); let o = 0; const e = [];
  for (const [s, k] of parts) { const a = p.getAttribute(s); for (let i = 0; i < n; i++) { a.getElement(i, e); for (let j = 0; j < k; j++) at[i * w.length + o + j] = e[j]; } o += k; }
  const [index] = S.simplifyWithAttributes(new Uint32Array(p.getIndices().getArray()), new Float32Array(P.getArray()), 3, at, w.length, w, null, 0, err, ['ErrorAbsolute']); compact(p, index);
}
function loose(p) { // which triangles touch no other
  const a = p.getAttribute('POSITION').getArray(), I = p.getIndices().getArray(), at = new Map(), n = [], id = Array.from(I, (v) => { const k = a[v * 3] + ',' + a[v * 3 + 1] + ',' + a[v * 3 + 2]; let u = at.get(k); if (u === undefined) { at.set(k, u = n.length); n.push(0); } n[u]++; return u; });
  return (t) => n[id[t]] === 1 && n[id[t + 1]] === 1 && n[id[t + 2]] === 1;
}
function needles(p) {
  const P = p.getAttribute('POSITION').getArray(), I = p.getIndices().getArray(), single = loose(p), index = [], V = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], d = (a, b) => Math.hypot(...V(a).map((x, i) => x - V(b)[i]));
  for (let t = 0; t < I.length; t += 3) { const v = [I[t], I[t + 1], I[t + 2]]; if (single(t)) { if (hash(t) > KEEP) continue;
      const [a, b] = [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]].sort((x, y) => d(...x) - d(...y))[0]; for (let j = 0; j < 3; j++) { const m = (P[a * 3 + j] + P[b * 3 + j]) / 2; for (const q of [a, b]) P[q * 3 + j] = m + (P[q * 3 + j] - m) * WIDE; } } // the short side is the foot of the needle
    index.push(...v); }
  compact(p, index);
}
function blossoms(p) { // five petals, each a fan of three triangles (middle, 1, 2) (middle, 2, 3) (middle, 3, 4): two will do, with the tip in one point
  const P = p.getAttribute('POSITION').getArray(), N = p.getAttribute('NORMAL').getArray(), I = p.getIndices().getArray(), index = [];
  for (let t = 0; t < I.length; t += 9) { const [m, a, b, , , c, , , d] = I.subarray(t, t + 9), nn = [0, 1, 2].map((j) => N[I[t] * 3 + j] + N[I[t + 3] * 3 + j] + N[I[t + 6] * 3 + j]), l = Math.hypot(...nn) || 1;
    for (let j = 0; j < 3; j++) { if (P[m * 3 + j] !== P[I[t + 3] * 3 + j] || P[m * 3 + j] !== P[I[t + 6] * 3 + j] || P[c * 3 + j] !== P[I[t + 7] * 3 + j]) throw new Error('petals are not laid out as expected'); P[b * 3 + j] = (P[b * 3 + j] + P[c * 3 + j]) / 2; for (const v of [m, a, b, d]) N[v * 3 + j] = nn[j] / l; }
    index.push(m, a, b, m, b, d); }
  compact(p, index);
}
