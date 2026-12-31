// Shared lighting model: Cycles-baked occlusion (R) and lantern glow (G) per vertex, recoloured live for
// each time of day, plus one realtime key light with shadows. x→x, y(up-table)→-z, h→y.
import * as THREE from 'three'; import { LITE } from './lite.js';

export const U = {
  uTime: { value: 0 }, uSky: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uEnv: { value: new THREE.Color(1, 1, 1) },
  uWind: { value: 1 }, uPulse: { value: 0 }, uLM: { value: null }, uCaustic: { value: null },
  uBalls: { value: [new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0)] },
};
const loader = new THREE.TextureLoader();
export const tex = {};
const BASE = import.meta.env.BASE_URL + 'assets/';
export function loadTextures(onStep) {
  const list = { rock_c: 1, rock_n: 0, moss_c: 1, moss_n: 0, fuzz: 0, bamboo_c: 1, bamboo_n: 0, walnut_c: 1, walnut_n: 0, cypress_c: 1, cypress_n: 0, water_n: 0, caustic: 0, foam: 0, butterflies: 1, playfield_c: 1, playfield_n: 0, playfield_l: 0, playfield_m: 0, riverbed: 1, backglass: 1, mural: 1, sky_day: 1, sky_glow: 1 };
  return Promise.all(Object.entries(list).map(async ([k, srgb]) => {
    const t = await loader.loadAsync(`${BASE}${k}.webp`); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = !LITE ? 8 : /playfield|riverbed|backglass|mural/.test(k) ? 4 : 2;
    if (!/playfield|riverbed|backglass|mural|butter/.test(k)) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    tex[k] = t; onStep?.();
  })).then(() => { U.uLM.value = tex.playfield_l; U.uCaustic.value = tex.caustic; });
}

const VHEAD = /* glsl */`
#ifndef NO_BAKE
attribute vec4 color_1;
#endif
uniform float uTime, uWind; uniform vec4 uBalls[3]; varying vec4 vBake; varying vec3 vWP; varying vec3 vWN;
#ifdef SHELL
varying float vLayer; varying float vFuzz;
#endif
`;
const FHEAD = /* glsl */`
uniform float uTime, uPulse; uniform vec3 uSky, uGlow, uEnv; uniform sampler2D uLM, uCaustic; varying vec4 vBake; varying vec3 vWP; varying vec3 vWN;
#ifdef TRI
uniform sampler2D tC; uniform float uTri;
#endif
#ifdef TRI_N
uniform sampler2D tN; uniform float uTriN;
#endif
#ifdef SHELL
uniform sampler2D tFuzz; varying float vLayer; varying float vFuzz;
#ifndef TRI
uniform sampler2D tC;
#endif
#endif
vec2 pfUV(vec3 p){ return vec2(p.x/10.+.5, -p.z/20.+.5); }
vec4 pfBake(vec3 p){ vec4 l = texture2D(uLM, pfUV(p)); return vec4(l.r, l.g, 0., 1.); }
vec3 bakeLight(vec4 b){ return uSky*(b.r*1.2) + uGlow*(b.g*b.g*8.); }
`;
const VBODY = /* glsl */`#include <begin_vertex>
#ifndef NO_BAKE
vBake = color_1;
#else
vBake = vec4(.75,.12,0.,1.);
#endif
#ifdef SWAY
{ vec3 w0 = (modelMatrix*vec4(position,1.)).xyz; float ms = length(modelMatrix[0].xyz); float a = color.a*uWind;
  float g = sin(uTime*1.1 + w0.x*.55 + w0.z*.4)*.6 + sin(uTime*2.3 + w0.x*1.7 - w0.z*1.1)*.3 + sin(uTime*5.1 + w0.x*6. + w0.z*5.)*.12;
  vec3 o = vec3(g*.055, g*.012, cos(uTime*1.3+w0.z*.7)*.03)*a;
  transformed += o/ms; }
#endif
#ifdef SHELL
{ vLayer = (float(gl_InstanceID)+1.)/SHELLS; vFuzz = color.a; float ms = length(modelMatrix[0].xyz); vec3 up = normalize(objectNormal+vec3(0.,.55,0.)); vec3 w0 = (modelMatrix*vec4(position,1.)).xyz;
  vec3 o = up*vLayer*.115*vFuzz; o.xz += vec2(sin(uTime*1.2+w0.x*2.+w0.z), cos(uTime*1.+w0.z*2.))*.006*vLayer*vLayer*uWind;
  for(int i=0;i<3;i++){ vec2 d = w0.xz-uBalls[i].xy; float r = length(d); float k = smoothstep(.34,.10,r)*step(uBalls[i].z,.1); o.y *= 1.-.8*k; }
  transformed += o/ms; }
#endif
`;
const NOISE_TRI = /* glsl */`
vec3 tw = pow(abs(normalize(vWN)), vec3(4.)); tw /= tw.x+tw.y+tw.z; vec3 tp = vWP*uTri;
`;
export function lit(m, o = {}) {
  const triN = o.tri && o.normal !== 0;
  m.defines = { ...(m.defines || {}), ...(o.tri ? { TRI: 1 } : {}), ...(triN ? { TRI_N: 1 } : {}), ...(o.sway ? { SWAY: 1 } : {}), ...(o.shell ? { SHELL: 1, SHELLS: o.shell.toFixed(1) } : {}), ...(o.noBake ? { NO_BAKE: 1 } : {}) };
  m.customProgramCacheKey = () => JSON.stringify([m.defines, o.key || '']);
  const own = { ...(o.tri ? { tC: { value: tex[o.tri + '_c'] }, ...(triN ? { tN: { value: tex[o.tri + '_n'] }, uTriN: { value: o.normal ?? 1 } } : {}), uTri: { value: o.scale || .4 } } : {}), ...(o.shell ? { tFuzz: { value: tex.fuzz }, tC: { value: tex.moss_c } } : {}), ...(o.uniforms || {}) };
  m.userData.uniforms = own;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VHEAD + (o.vhead || '')).replace('#include <begin_vertex>', VBODY + (o.vbody || ''))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix*vec4(transformed,1.)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FHEAD + (o.head || ''));
    let mapC = '#include <map_fragment>\n';
    if (o.tri) mapC += NOISE_TRI + `vec3 tcol = texture2D(tC,tp.zy).rgb*tw.x + texture2D(tC,tp.xz).rgb*tw.y + texture2D(tC,tp.xy).rgb*tw.z; diffuseColor.rgb *= tcol*1.15;\n`;
    if (o.shell) mapC += /* glsl */`
      if (vFuzz < .05) discard;
      vec3 fz = texture2D(tFuzz, vWP.xz*.42).rgb; float fh = mix(fz.r, fz.g, .45)*(.72+.5*fz.b); if (fh*1.18 < vLayer*(.55+.45*vLayer)+.02) discard;
      vec3 mc = texture2D(tC, vWP.xz*.21+.3).rgb; diffuseColor.rgb = vColor.rgb*mix(mc*.42, mc*vec3(1.35,1.3,1.05), vLayer*vLayer)*(.8+.5*fz.b);\n`;
    f = f.replace('#include <map_fragment>', mapC + (o.map || ''));
    if (triN) f = f.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
      { vec3 nx = texture2D(tN,tp.zy).xyz*2.-1., ny = texture2D(tN,tp.xz).xyz*2.-1., nz = texture2D(tN,tp.xy).xyz*2.-1.; vec3 wn = normalize(vWN);
        vec3 b = vec3(0.,nx.y,nx.x)*tw.x + vec3(ny.x,0.,ny.y)*tw.y + vec3(nz.x,nz.y,0.)*tw.z; wn = normalize(wn + b*uTriN); normal = normalize((viewMatrix*vec4(wn,0.)).xyz); }`);
    if (o.normal2) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.normal2);
    f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 ds = reflectedLight.directSpecular; float m = max(ds.r, max(ds.g, ds.b)), c = %s; reflectedLight.directSpecular = ds * (m > c ? c / m : 1.); } // sun glints sparkle but never flood the bloom'.replace('%s', o.key === 'water' ? '1.1' : '2.4'));
    if (o.rough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.rough);
    f = f.replace('#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
      vec4 bk = ${o.bake || 'vBake'}; irradiance = bakeLight(bk); radiance *= uEnv*mix(.18, 1., bk.r)*${(o.env ?? 1).toFixed(2)};
      ${o.trans ? `{ float bl = pow(saturate(dot(-directionalLights[0].direction, geometryViewDir)*.5+.5), 2.) ; float th = saturate(-dot(normal, directionalLights[0].direction)); irradiance += directionalLights[0].color*(th*.55+bl*.25)*bk.r*vec3(${o.trans}); }` : ''}`);
    if (o.end) f = f.replace('#include <opaque_fragment>', o.end + '\n#include <opaque_fragment>');
    s.fragmentShader = f;
  };
  return m;
}
const std = (p) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, ...p });
export function makeMaterials(shells) {
  const M = {}; const v2 = (x) => new THREE.Vector2(x, x);
  M.rock = lit(std({ roughness: .82 }), { tri: 'rock', scale: .42, normal: .85, env: .8 });
  M.granite = lit(std({ roughness: .88 }), { tri: 'rock', scale: .9, normal: .8, env: .6 });
  M.bark = lit(std({ roughness: .95 }), { tri: 'rock', scale: 1.2, normal: LITE ? 0 : 1.2, env: .5 });
  M.moss = lit(std({ roughness: 1 }), { tri: 'moss', scale: .30, normal: LITE ? 0 : .8, env: .25 });
  M.shell = lit(std({ roughness: 1 }), { shell: shells, env: .15 });
  M.bamboo = lit(std({ map: tex.bamboo_c, normalMap: tex.bamboo_n, normalScale: v2(.7), roughness: .38, side: THREE.DoubleSide }), { env: .9 });
  M.walnut = lit(std({ map: tex.walnut_c, normalMap: tex.walnut_n, normalScale: v2(.22), roughness: .5 }), { env: .5 });
  M.cypress = lit(std({ map: tex.cypress_c, normalMap: tex.cypress_n, normalScale: v2(.7), roughness: .6 }), { env: .6, map: 'diffuseColor.rgb *= 1.35;' });
  M.tile = M.cypress.clone(); M.tile.roughness = .5; lit(M.tile, { env: .7, map: 'diffuseColor.rgb *= 1.25;' });
  M.darkwood = lit(std({ map: tex.cypress_c, normalMap: tex.cypress_n, normalScale: v2(.8), roughness: .6 }), { env: .6, map: 'diffuseColor.rgb *= 1.7;' });
  M.red = lit(std({ roughness: .34 }), { env: .7 });
  M.black = lit(std({ roughness: .36 }), { env: .8 });
  M.rubber = lit(std({ roughness: .55 }), { env: .5 });
  M.brass = lit(std({ roughness: .26, metalness: 1 }), { env: 1.5 });
  M.steel = lit(std({ roughness: .22, metalness: 1 }), { env: 1.3 });
  M.leaf = lit(std({ roughness: .55, side: THREE.DoubleSide }), { sway: 1, env: .45, bake: 'vec4(mix(vBake.r,1.,.18), vBake.gba)', trans: '.75,1.,.35' });
  M.petal = lit(std({ roughness: .6, side: THREE.DoubleSide }), { sway: 1, env: .3, trans: '1.,.72,.75', bake: 'vec4(max(vBake.r,.55), vBake.gba)', map: 'diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.82))*vec3(1.12,1.,1.02);' });
  M.playfield = lit(new THREE.MeshStandardMaterial({ map: tex.playfield_c, normalMap: tex.playfield_n, normalScale: v2(1), roughness: 1 }), { noBake: 1, bake: 'pfBake(vWP)', env: .7, map: 'diffuseColor.rgb *= .84;', head: 'uniform sampler2D tM;', uniforms: { tM: { value: tex.playfield_m } }, rough: 'roughnessFactor = texture2D(tM, pfUV(vWP)).b;', key: 'pf' });
  return M;
}
