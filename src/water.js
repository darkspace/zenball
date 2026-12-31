// Stream, ripples and waterfall. The bed is a Cycles render refracted by the surface; ripples are a small GPU wave simulation.
import * as THREE from 'three';
import { U, tex, lit } from './materials.js';
import { LITE } from './lite.js';
import L from './layout.json' with { type: 'json' };

const X0 = -2.45, X1 = 1.75, Y0 = -10.4, Y1 = 5.8;      // must match blender/bed.py
const FSQ = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
class Ripples {
  constructor(renderer) {
    this.r = renderer; this.w = 192; this.h = 740; const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(this.w, this.h, o); this.b = this.a.clone(); this.drops = []; this.acc = 0;
    this.mat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new THREE.Vector2(1 / this.w, 1 / this.h) }, d: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) } }, vertexShader: FSQ, fragmentShader: `
      uniform sampler2D t; uniform vec2 px; uniform vec4 d[6]; varying vec2 vUv;
      void main(){ vec2 u = vUv + vec2(0., px.y*.35); vec2 c = texture2D(t,u).xy; float n = texture2D(t,u+vec2(px.x,0.)).x+texture2D(t,u-vec2(px.x,0.)).x+texture2D(t,u+vec2(0.,px.y)).x+texture2D(t,u-vec2(0.,px.y)).x;
        float v = c.y + (n*.25 - c.x)*1.6; v *= .972; float h = (c.x + v)*.996; vec2 p = vec2(${X0.toFixed(2)}+vUv.x*${(X1 - X0).toFixed(2)}, ${Y0.toFixed(2)}+vUv.y*${(Y1 - Y0).toFixed(2)});
        for(int i=0;i<6;i++){ float r = distance(p, d[i].xy); h += d[i].z*exp(-r*r/(d[i].w*d[i].w+1e-5)); } gl_FragColor = vec4(clamp(h,-2.,2.), clamp(v,-2.,2.), 0., 1.); }` });
    this.scene = new THREE.Scene(); this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat)); this.cam = new THREE.Camera();
  }
  drop(x, y, amp, rad = .12) { if (this.drops.length < 12) this.drops.push([x, y, amp, rad]); }
  update(dt) {
    this.acc = Math.min(this.acc + dt, 1 / 20); const st = 1 / 60;
    while (this.acc >= st) { this.acc -= st; this.mat.uniforms.t.value = this.a.texture; for (let i = 0; i < 6; i++) { const q = this.drops.shift(); q ? this.mat.uniforms.d.value[i].set(...q) : this.mat.uniforms.d.value[i].set(0, 0, 0, 1); } const old = this.r.getRenderTarget(); this.r.setRenderTarget(this.b); this.r.render(this.scene, this.cam); this.r.setRenderTarget(old); [this.a, this.b] = [this.b, this.a]; }
  }
}
export function makeWater(renderer, scene) {
  const rip = new Ripples(renderer);
  const W = { tBed: { value: tex.riverbed }, tN: { value: tex.water_n }, tFoam: { value: tex.foam }, tM: { value: tex.playfield_m }, tRip: { value: null }, uKoi: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, -50, 0, 0)) }, uPool: { value: 0 }, uKoiGlow: { value: 0 } };
  const mat = lit(new THREE.MeshStandardMaterial({ transparent: true, roughness: .07, metalness: 0, depthWrite: false }), {
    noBake: 1, bake: 'pfBake(vWP)', key: 'water', env: .95, uniforms: W,
    head: /* glsl */`
      uniform sampler2D tBed, tN, tFoam, tM, tRip; uniform vec4 uKoi[5]; uniform float uPool, uKoiGlow; vec3 wN; float wFoam, wD;
      vec2 bedUV(vec2 p){ return (p - vec2(${X0.toFixed(2)},${Y0.toFixed(2)}))/vec2(${(X1 - X0).toFixed(2)},${(Y1 - Y0).toFixed(2)}); }
      vec4 koi(vec2 p){ vec4 o = vec4(0.); for(int i=0;i<5;i++){ float fi=float(i); vec2 d = p-uKoi[i].xy; if(dot(d,d)>.3) continue; float c=cos(uKoi[i].z), s=sin(uKoi[i].z); vec2 q = vec2(d.x*c+d.y*s, -d.x*s+d.y*c)/.36; q.y += sin(q.x*3.2 + uTime*6.+fi*2.)*.10*(.55-q.x*.6);
          float w = .20*sqrt(max(0.,1.-pow(abs(q.x-.15)/.82,2.2)))*(q.x<0.?mix(1.,.55,-q.x/.7):1.); float body = smoothstep(.02,-.02,abs(q.y)-w); float tl = smoothstep(.02,-.03,abs(q.y)-(-q.x-.55)*.55)*step(q.x,-.55)*step(-1.05,q.x); float fin = smoothstep(.03,-.03,length((q-vec2(.28,sign(q.y)*.24))*vec2(1.,1.5))-.13);
          float a = max(body, max(tl,fin)*.7); float n = texture2D(tFoam, q*.13+fi*.31).g; vec3 cc = mix(vec3(.93,.88,.80), fi<1.5||fi>3.5?vec3(.90,.20,.035):vec3(.95,.52,.08), smoothstep(.42,.56,n+(fi==2.?.25:0.))); if(fi==3.) cc = mix(cc, vec3(.05,.05,.06), smoothstep(.62,.68,texture2D(tFoam,q*.21).g)); cc *= .75+.45*smoothstep(.22,0.,abs(q.y)); o = mix(o, vec4(cc,1.), a); } return o; }
      float koiA(vec2 p){ float o = 0.; for(int i=0;i<5;i++){ float fi=float(i); vec2 d = p-uKoi[i].xy; if(dot(d,d)>.3) continue; float c=cos(uKoi[i].z), s=sin(uKoi[i].z); vec2 q = vec2(d.x*c+d.y*s, -d.x*s+d.y*c)/.36; q.y += sin(q.x*3.2 + uTime*6.+fi*2.)*.10*(.55-q.x*.6);
          float w = .20*sqrt(max(0.,1.-pow(abs(q.x-.15)/.82,2.2)))*(q.x<0.?mix(1.,.55,-q.x/.7):1.); float body = smoothstep(.02,-.02,abs(q.y)-w); float tl = smoothstep(.02,-.03,abs(q.y)-(-q.x-.55)*.55)*step(q.x,-.55)*step(-1.05,q.x); float fin = smoothstep(.03,-.03,length((q-vec2(.28,sign(q.y)*.24))*vec2(1.,1.5))-.13);
          o = max(o, max(body, max(tl,fin)*.7)); } return o; }
      float koiHalo(vec2 p){ float h = 0.; for(int i=0;i<5;i++){ vec2 d = p-uKoi[i].xy; h += exp(-dot(d,d)*9.)*(.88+.12*sin(uTime*1.1+float(i)*2.)); } return h; } // light the fish give to the water round them at night`,
    map: /* glsl */`
      { vec2 p = vec2(vWP.x, -vWP.z); float sd = (.5 - texture2D(tM, pfUV(vWP)).r)*2.; float ins = -sd; float shore = smoothstep(-.012,.03,ins); if (shore < .001) discard; wD = smoothstep(0.,.5,ins); float t = uTime;
        float rush = exp(-max(5.25-p.y,0.)*1.1); float sp = mix(.16,.62,wD)*(1.+rush); vec2 dir = vec2(sin(p.y*.9+1.)*.16, -1.); vec2 q = p;
        float a = fract(t*.42), b = fract(t*.42+.5); float k = abs(a*2.-1.); vec2 fa = q-dir*sp*a*2.2, fb = q-dir*sp*b*2.2+.37;
        vec2 n1 = mix(texture2D(tN,fa*vec2(.42,.30)).xy, texture2D(tN,fb*vec2(.42,.30)).xy, k)*2.-1.; ${LITE ? 'vec2 nn = n1;' : 'vec2 n2 = mix(texture2D(tN,fa*vec2(1.25,.8)+.5).xy, texture2D(tN,fb*vec2(1.25,.8)+.5).xy, k)*2.-1.; vec2 nn = n1*.62+n2*.38;'}
        vec2 ru = bedUV(p); vec2 e = vec2(1./192.,1./740.); float h0 = texture2D(tRip,ru).x; vec2 rg = vec2(texture2D(tRip,ru+vec2(e.x,0.)).x-h0, texture2D(tRip,ru+vec2(0.,e.y)).x-h0)*2.;
        vec2 g = nn*mix(.07,.15,wD)*(1.+rush*1.6) - rg*2.6; wN = normalize(vec3(g.x, 1., -g.y));
        vec3 V = normalize(cameraPosition - vWP); float depth = .07 + .42*wD; vec2 off = -V.xz/max(V.y,.3)*depth*.62; vec2 bp = p + vec2(off.x,-off.y) + g*(.10+.35*depth);
        vec3 bed = texture2D(tBed, bedUV(bp)).rgb; float lum = dot(bed, vec3(.3,.5,.2)); bed = mix(vec3(lum), bed, .5)*vec3(1.02,1.02,.92);
        vec4 kf = koi(bp + g*.05); bed *= 1.-.45*koiA(bp + vec2(-.10,.12)); bed = mix(bed, kf.rgb*.8, kf.a*.92);
        float ca = texture2D(uCaustic, bp*.42+g*.3+vec2(t*.012,-t*.03)).r * texture2D(uCaustic, bp*.33-g*.2+vec2(-t*.017,t*.021)+.3).r; bed *= .42 + ca*1.35;
        vec3 absorb = exp(-depth*vec3(2.7,.85,.95)); vec3 deep = vec3(.010,.072,.074); vec3 col = bed*absorb + deep*(1.-absorb.r)*1.05;
        float f1 = mix(texture2D(tFoam, fa*vec2(.55,.34)).b, texture2D(tFoam, fb*vec2(.55,.34)).b, k); ${LITE ? 'float fm = f1*1.12;' : 'float f2 = mix(texture2D(tFoam, fa*vec2(1.3,.9)).b, texture2D(tFoam, fb*vec2(1.3,.9)).b, k); float fm = f1*.75+f2*.45;'}
        float fall = smoothstep(.72,0.,abs(p.y-5.12-.06*sin(p.x*9.+t*2.)))*smoothstep(1.15,.8,abs(p.x+.35)); float trail = exp(-max(5.1-p.y,0.)*1.25)*.62; float bank = smoothstep(.13,.02,ins)*.33;
        wFoam = clamp(smoothstep(.42,.78, fm + fall*.85 + trail*.55 + bank*.5 - .32), 0., 1.)*clamp(fall*1.4+trail+bank+abs(h0)*.5,0.,1.); wFoam = max(wFoam, smoothstep(.10,.30,length(rg))*.35);
        col = mix(col, vec3(.86,.92,.90), wFoam*.88);
        vec2 pp = p - vec2(${L.pool.x},${L.pool.y}); float pr = length(pp); float sw = smoothstep(${(L.pool.r + .06).toFixed(2)}, ${(L.pool.r - .14).toFixed(2)}, pr); col = mix(col, vec3(.004,.03,.034), sw*.85); if (pr < .65) { float an = atan(pp.y,pp.x), spiral = smoothstep(.55,.95, sin(an*2.+pr*16.-t*5.)*.5+.5)*smoothstep(.6,.34,pr)*smoothstep(.06,.2,pr); col += vec3(.45,.62,.58)*spiral*.28; }
        vec2 dv = p - vec2(${L.drain.x},${L.drain.y}); float dr = length(dv), R = ${L.drain.r.toFixed(2)}; float hole = smoothstep(R*1.12, R*.42, dr); col = mix(col, vec3(.004,.03,.034), hole*.94); // the drain: a whirlpool that pulls foam in from the stream
        if (dr < R*1.75) { float da = atan(dv.y,dv.x), tw = log(dr+.04)*4.6+t*3.4, frz = texture2D(tFoam, vec2(da*.4775+tw*.16, dr*1.5+t*.22)).b; float arm = smoothstep(.30,1., sin(da*3.+tw)*.5+.5)*.8 + smoothstep(.72,1., sin(da*2.+tw*1.5+1.7)*.5+.5)*.5; arm *= smoothstep(R*1.7,R*.9,dr)*smoothstep(R*.26,R*.80,dr)*smoothstep(.12,.62,frz+.12); col = mix(col, vec3(.62,.80,.76), min(arm,1.)*.52); }
        diffuseColor.rgb = col; diffuseColor.a = shore*mix(.86,1.,wD);
        if(uKoiGlow > .001) totalEmissiveRadiance += uKoiGlow*(1.-.6*wFoam)*(1.-hole)*shore*(kf.rgb*vec3(1.,.72,.44)*kf.a*.36 + vec3(1.,.50,.20)*koiHalo(bp)*.11);
        totalEmissiveRadiance += uPool*vec3(1.,.62,.22)*(smoothstep(.10,0.,abs(pr-${(L.pool.r + .05).toFixed(2)}))*1.5 + sw*.5)*(.75+.25*sin(t*4.)); }`,
    normal2: 'normal = normalize((viewMatrix*vec4(wN,0.)).xyz);', rough: 'roughnessFactor = mix(.06,.85,wFoam);',
  });
  // map_fragment runs before totalEmissiveRadiance users but after its declaration, so writing to it is valid.
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Y1 - Y0, 1, 1).rotateX(-Math.PI / 2), mat); plane.position.set((X0 + X1) / 2, .012, -(Y0 + Y1) / 2); plane.receiveShadow = true; plane.renderOrder = 2; scene.add(plane);
  return { rip, W, plane, update(dt) { rip.update(dt); W.tRip.value = rip.a.texture; } };
}
export function makeFalls(mesh) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, tFoam: { value: tex.foam }, uKey: { value: new THREE.Color() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 color; varying vec2 vUv; varying float vS; varying vec3 vP; uniform float uTime; void main(){ vUv = uv; vS = color.a; vec4 w = modelMatrix*vec4(position,1.); w.z += vS*(sin(uv.x*23.+uTime*4.+uv.y*3.)*.018+sin(uv.x*9.-uTime*2.7)*.02); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`uniform sampler2D tFoam; uniform float uTime; uniform vec3 uSky, uGlow, uKey; varying vec2 vUv; varying float vS; varying vec3 vP;
      void main(){ float sp = mix(.35,1.25,vS); vec2 u = vec2(vUv.x*1.15, vUv.y*.34); float a = texture2D(tFoam, u*vec2(1.3,.8)-vec2(0.,uTime*sp*.36)).r; float b = texture2D(tFoam, u*vec2(2.6,1.1)+vec2(.37,-uTime*sp*.55)).r; float c = texture2D(tFoam, u*vec2(.8,.45)+vec2(.1,-uTime*sp*.24)).g; float bub = texture2D(tFoam, vec2(vUv.x*1.5,vUv.y*.6)-vec2(0.,uTime*.12)).b;
        float st = a*.5+b*.45+c*.35; float f = mix(smoothstep(.45,.95,bub)*.35+.08, smoothstep(.28,1.0,st), vS); vec3 lt = uSky*1.15 + uKey*.42 + uGlow*.22; vec3 deep = vec3(.13,.25,.25); vec3 col = mix(deep, vec3(.90,.96,.96), f)*lt;
        float e = smoothstep(0.,.09,vUv.x+.05*(c-.5))*smoothstep(1.,.91,vUv.x+.05*(c-.5)); float al = mix(.72, .30+.68*f, vS)*e; gl_FragColor = vec4(col, al);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  mesh.material = m; mesh.renderOrder = 3; return m;
}
