"""The world around the table: a 360° lake garden seen from a raised terrace, rendered with Cycles and thrown far out of focus.
Writes sky_day.webp (daylight only) and sky_glow.webp (lanterns and windows only); the game mixes the two by time of day.
usage: blender/run.sh skybox.py [width]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; from plants import *; reset(); R = np.random.default_rng(11); S = {k: MB() for k in MATS}; EYE = 11.0; BLUR = .8  # degrees
W_ = int(sys.argv[sys.argv.index('--') + 1]) if '--' in sys.argv and len(sys.argv) > sys.argv.index('--') + 1 else 2048
FOG = tuple(lhex('#efdcc0')) + (1,)
def P(az, d, z=0.): a = math.radians(az); return np.array([math.sin(a) * d, math.cos(a) * d, z])  # azimuth 0 = up-table, + = right

# ---- far: rings of misty mountains, then a wooded shore
def ring(r0, depth, base, amp, col, lo, n, beta, seed, m=900, k=14):
    a = np.linspace(0, 2 * np.pi, m, endpoint=False); q = np.random.default_rng(seed); o = sum(j ** -beta * np.sin(j * a + q.uniform(0, 6.28)) for j in range(lo, lo + n)); o = (o - o.min()) / np.ptp(o); H = base + amp * o ** 1.5
    t = np.linspace(0, 1, k); V = np.concatenate([np.stack([np.sin(a) * (r0 + depth * s), np.cos(a) * (r0 + depth * s), H * math.sin(s * math.pi / 2) ** .8 - .3], 1) for s in t]); V[:, 2] += noise3(V / r0 * 9, 1.5, 3, seed) * H.mean() * .10 * np.repeat(np.sin(t * math.pi), m)
    i, j = np.meshgrid(np.arange(k - 1), np.arange(m), indexing='ij'); i, j = i.ravel(), j.ravel(); n_ = (j + 1) % m; F = np.stack([i * m + j, (i + 1) * m + j, (i + 1) * m + n_, i * m + n_], 1); c = lhex(col); u = np.clip(.5 + noise3(V / r0 * 14, 2, 3, seed + 1) * .9, 0, 1)[:, None]; S['moss'].add(V, F, None, c * .6 * (1 - u) + np.minimum(c * 1.5 + .03, 1) * u)
ring(330, 60, 26, 118, '#7f9f98', 3, 40, 1.15, 5); ring(230, 50, 12, 66, '#5f8a7c', 4, 50, 1.1, 9); ring(150, 36, 5, 27, '#648a72', 5, 60, 1.0, 14); ring(96, 24, 2, 8, '#517a55', 7, 80, .9, 21)
iv, if_ = ico(2)
for i in range(1500):
    az, d = R.uniform(0, 360), R.uniform(84, 108); s = R.uniform(1.6, 4.2); pink = noise3(P(az, 1)[None] * 3, 1.4, 2, 3)[0] > .12 and R.random() < .55; c = lhex(R.choice(['#e58fa9', '#f3b9c8', '#efa5b9'])) if pink else lhex(R.choice(['#355a2c', '#4b7a35', '#2f5530', '#6a8d3f']))
    S['moss'].add(iv * [s, s, s * R.uniform(.8, 1.5)] * (1 + .2 * noise3(iv + i, 2, 2, i % 50)[:, None]) + P(az, d, s * .5), if_, None, c * R.uniform(.8, 1.2))

# ---- near: islands round the terrace
def bank(az, d, rx, h, seed, n=200):
    c = P(az, d); v, f = ico(5); t = ss(-.2, .5, noise3(v, 5, 2, seed + 1))[:, None]; S['moss'].add(v * [rx, rx, h] * (1 + .16 * noise3(v, 1.6, 3, seed)[:, None]) + c + [0, 0, -.15], f, None, lhex('#4b6322') * (1 - t) + lhex('#7d9140') * t)
    for i in range(int(rx * 9)): a = R.uniform(0, 6.28); rock(S['rock'], tuple(c + [math.cos(a) * rx, math.sin(a) * rx, 0]), R.uniform(.25, .9), seed * 100 + i, 2, .6, .12, .3, mossy=R.choice([0, .4]))
    for i in range(n): a = R.uniform(0, 6.28); q = math.sqrt(R.uniform(0, .85)); (leafy if i % 2 else grass)(S['leaf'], tuple(c + [math.cos(a) * rx * q, math.sin(a) * rx * q, h * math.sqrt(1 - q * q) - .2]), R.uniform(.7, 1.5), i, 40 if i % 2 else 16, **({'lf': .16} if i % 2 else {}))
    return h - .1
def pagoda(az, d, z, s, turn):
    RD, IN, CR = lhex('#a8331f'), lhex('#3c4643'), lhex('#e9d8b4'); o = P(az, d, z); put = lambda k, size, p, a, c: bbox(S[k], tuple(np.array(size) * s), tuple(rot(0, 0, a) @ (np.array(p, float) * s) + o), rot(0, 0, a), .01, c)
    put('rock', (4.6, 4.6, .6), (0, 0, 0), turn, lhex('#8d877a')); z = .25; m = 21; u = np.linspace(-1, 1, m); prof = [(1, 0), (.93, .06), (.74, .24), (.56, .52), (.42, .9), (.02, 1.0)]
    for w, hh in ((1.5, 1.75), (1.2, 1.5), (.9, 1.3)):
        put('tile', (w * 1.7, w * 1.7, hh), (0, 0, z + hh / 2), turn, CR); zr, rw = z + hh - .1, w * 1.62
        for k in range(4):
            a = turn + k * math.pi / 2
            for t in np.linspace(-1, 1, 5): put('red', (.12, .12, hh), (t * w * .92, -w * .92, z + hh / 2), a, RD)
            for q in (.06, .30, hh - .06): put('red', (w * 2.1, .08, .07), (0, -w * 1.02, z + q), a, RD)
            for t in (-.46, .46, 0): put('glow', (w * .36, .04, hh * .5), (t * w * .95, -w * .87, z + hh * .52), a, (1, .42, .12))
            V = np.vstack([np.stack([u * r * rw, np.full(m, -r * rw), zr + t * .75 + .32 * np.abs(u) ** 3 * r ** 3], 1) for r, t in prof]); i, j = np.meshgrid(np.arange(5), np.arange(m - 1), indexing='ij'); b = (i * m + j).ravel(); S['rock'].add(V * s @ rot(0, 0, a).T + o, np.stack([b, b + 1, b + m + 1, b + m], 1), None, IN * 1.2, smooth=False)
        z += hh + .48
    tube(S['brass'], [tuple(o + [0, 0, z * s]), tuple(o + [0, 0, (z + 1.3) * s])], [.09 * s, .02 * s], 8, lhex('#b98f3d'))
def lantern(p, s):  # stone lantern
    for size, z in (((.9, .9, .2), .1), ((.34, .34, 1.0), .7), ((.95, .95, .16), 1.25), ((1.25, 1.25, .22), 2.05), ((.6, .6, .2), 2.25)): bbox(S['granite'], tuple(np.array(size) * s), tuple(p + [0, 0, z * s]), None, .03, lhex('#9a968b'))
    bbox(S['glow'], (.62 * s, .62 * s, .62 * s), tuple(p + [0, 0, 1.63 * s]), None, .02, (1, .42, .12))
def paper(p, s):  # hanging or floating paper lantern
    lathe(S['glow'], [(.22 * s, -.62 * s), (.46 * s, -.42 * s), (.56 * s, 0), (.46 * s, .42 * s), (.22 * s, .62 * s)], tuple(p), 20, (1, .42, .12))
PK = ('#ee93ad', '#fde0e8')
def sakura(az, d, z, s, seed, lean=0, n=11000): c = P(az, d, z); cherry(S['bark'], S['petal'], S['leaf'], tuple(c), s, seed, [(.3 + lean, 0, 1), (-.55 + lean, .2, .8), (.1, -.5, .8)], n, PK, .021 * s, .06)
def bamboo(az, d, z, n, spread, seed):
    q = np.random.default_rng(seed)
    for i in range(n):
        b = P(az, d, z) + [*q.normal(0, spread, 2), 0]; h = q.uniform(8, 14); l = q.normal(0, 1.2, 2); T = [b + [l[0] * t * t, l[1] * t * t, h * t] for t in np.linspace(0, 1, 6)]; tube(S['bamboo'], T, np.linspace(.17, .05, 6), 6, lhex('#7f9a45') * q.uniform(.8, 1.2))
        for t in (2, 3, 4, 5): leafy(S['leaf'], tuple(T[t]), 1.5, seed * 90 + i * 5 + t, 60, lf=.24)
def torii(az, d, s, turn):
    o = P(az, d); RD = lhex('#c23a20'); M = rot(0, 0, turn); put = lambda size, p, c=RD: bbox(S['red'], tuple(np.array(size) * s), tuple(M @ (np.array(p, float) * s) + o), M, .02, c)
    for x in (-2.1, 2.1): put((.42, .42, 5.4), (x, 0, 2.7))
    put((5.6, .3, .4), (0, 0, 4.2)); put((6.6, .5, .4), (0, 0, 5.4)); put((7.2, .7, .28), (0, 0, 5.75), lhex('#2a2320'))
def bridge(az, d, s, turn):
    o = P(az, d); M = rot(0, 0, turn); arc = lambda t: 1.6 * math.cos(t * 1.35) - .1
    for t in np.linspace(-1, 1, 23): bbox(S['red'], (.5 * s, 2.2 * s, .14 * s), tuple(M @ np.array([t * 5 * s, 0, arc(t) * s]) + o), M, .02, lhex('#8a2f1c'))
    for y in (-1.1, 1.1):
        for zz in (.45, .95): tube(S['red'], [tuple(M @ np.array([t * 5 * s, y * s, (arc(t) + zz) * s]) + o) for t in np.linspace(-1, 1, 15)], .08 * s, 6, lhex('#b03a22'))
        for t in np.linspace(-1, 1, 9): bbox(S['red'], (.18 * s, .18 * s, 1.2 * s), tuple(M @ np.array([t * 5 * s, y * s, (arc(t) + .5) * s]) + o), M, .02, lhex('#a8331f'))

# the two old friends from the backglass, where the table's cameras see them: cherry on the left, pagoda on the right
h = bank(-38, 16.5, 6.5, 1.5, 1); sakura(-37, 14.5, h, 6.8, 4, .1, 20000); sakura(-54, 18, h - .3, 4.4, 12, -.1); paper(P(-31, 12.5, 6.4), 1.15); paper(P(-46, 13, 5.2), .9); lantern(P(-29, 14, 1.0), 1.1)
h = bank(38, 17.5, 8.0, 1.6, 2); pagoda(35, 18, h, 1.6, -.25); bonsai(S['bark'], S['leaf'], tuple(P(55, 15.5, .9)), 2.2, 6, (-.5, 0), 8); sakura(21, 25, .3, 4.0, 15); lantern(P(58, 12, .5), 1.1)
# the rest of the way round
h = bank(82, 21, 6.5, 1.2, 3); bamboo(80, 21, h - .4, 34, 2.4, 7); bamboo(92, 24, 0, 18, 1.6, 8); lantern(P(75, 15.2, .4), 1.2)
bridge(112, 21, 1.35, .35); h = bank(138, 23, 7.5, 1.5, 4); sakura(134, 22, h, 6.0, 21, 0, 15000); sakura(150, 25, h - .5, 4.6, 23); bonsai(S['bark'], S['leaf'], tuple(P(127, 17, .7)), 2.0, 9, (.5, 0), 8); paper(P(141, 18, 6), 1.1)
torii(178, 27, 1.5, 0); lantern(P(168, 21, 0), 1.3); lantern(P(188, 21, 0), 1.3)
h = bank(214, 22, 7, 1.4, 5); pagoda(216, 24, h, 1.15, .4); sakura(203, 20, h - .4, 4.6, 31); bonsai(S['bark'], S['leaf'], tuple(P(228, 17.5, .6)), 2.3, 14, (.4, 0), 8)
h = bank(262, 21, 6.5, 1.3, 6); bamboo(256, 22, h - .4, 26, 2.2, 17); sakura(275, 20, h - .3, 5.0, 37, 0, 13000); lantern(P(266, 14.5, .4), 1.2); paper(P(279, 16, 5.6), 1.0)
for i in range(46): az, d = R.uniform(0, 360), R.uniform(11, 62); p = P(az, d, .35); paper(p, R.uniform(.45, .8))  # lanterns afloat on the lake
for i in range(260): az, d = R.uniform(0, 360), R.uniform(6, 34); r = R.uniform(.3, .85); lathe(S['leaf'], [(0, .05), (r, .04), (r, 0)], tuple(P(az, d)), 12, lhex(R.choice(['#4e7a3a', '#6c9444', '#3e6a3c'])))
for k, mb in S.items():
    try: mb.build(k, k)
    except Exception as e: print('skip', k, e)

# ---- lake
bpy.ops.mesh.primitive_circle_add(vertices=96, radius=130, fill_type='NGON', location=(0, 0, 0)); wm = bpy.data.materials.new('lake'); wm.use_nodes = True; bpy.context.object.data.materials.append(wm); nt = wm.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lhex('#12453f'), 1); b.inputs['Roughness'].default_value = .16
nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .9; tc = nt.nodes.new('ShaderNodeTexCoord'); bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .16; nt.links.new(tc.outputs['Object'], nz.inputs['Vector']); nt.links.new(nz.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])

# ---- mist with distance, as on the backglass; every emitter can be switched per pass
haze, lamps = [], []
for name, m in bpy.data.materials.items():
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF') if nt else None
    if not b: continue
    N, Lk = nt.nodes.new, nt.links.new; out = nt.nodes['Material Output']; cam = N('ShaderNodeCameraData'); mr = N('ShaderNodeMath'); mr.operation = 'MULTIPLY'; mr.inputs[1].default_value = -1 / 640; ex = N('ShaderNodeMath'); ex.operation = 'EXPONENT'; e = N('ShaderNodeEmission'); e.inputs[0].default_value = FOG; mx = N('ShaderNodeMixShader'); src = b.outputs[0]
    if name == 'glow': g = N('ShaderNodeEmission'); vc = N('ShaderNodeVertexColor'); vc.layer_name = 'Col'; Lk(vc.outputs[0], g.inputs[0]); ad = N('ShaderNodeAddShader'); Lk(b.outputs[0], ad.inputs[0]); Lk(g.outputs[0], ad.inputs[1]); src = ad.outputs[0]; lamps.append(g)
    Lk(cam.outputs['View Distance'], mr.inputs[0]); Lk(mr.outputs[0], ex.inputs[0]); Lk(ex.outputs[0], mx.inputs[0]); Lk(e.outputs[0], mx.inputs[1]); Lk(src, mx.inputs[2]); Lk(mx.outputs[0], out.inputs[0]); haze.append(e)
sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = 0; e[0].color = FOG; e[1].position = .9; e[1].color = (*lhex('#7f9ca3'), 1)
for p_, c_ in ((.10, '#fbe3b8'), (.32, '#e6cfae'), (.58, '#a9bab4')): cr.color_ramp.elements.new(p_).color = (*lhex(c_), 1)
nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
l = bpy.data.lights.new('s', 'SUN'); l.color = (1, .82, .6); l.angle = .05; o = bpy.data.objects.new('s', l); o.rotation_euler = (.95, .0, -.75); o.visible_glossy = False; sc.collection.objects.link(o)  # no sun glint on the lake
c = bpy.data.cameras.new('c'); c.type = 'PANO'; c.clip_end = 2000; t_ = c if hasattr(c, 'panorama_type') else c.cycles; t_.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('c', c); o.location = (0, 0, EYE); o.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(o); sc.camera = o
sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGB'; sc.render.resolution_x, sc.render.resolution_y = W_, W_ // 2

def defocus(im, deg):  # same blur in every direction on the sphere, seamless all the way round
    H, W = im.shape[:2]; lat = (np.arange(H) + .5) / H * np.pi - np.pi / 2; s = deg / 360 * W; fx = np.fft.rfftfreq(W)[None, :, None]; sx = np.minimum(s / np.maximum(np.cos(lat), 1e-3), W * .5)[:, None, None]
    im = np.fft.irfft(np.fft.rfft(im, axis=1) * np.exp(-2 * (np.pi * sx * fx) ** 2), W, axis=1); pole = np.concatenate([im, np.roll(im[::-1], W // 2, axis=1)]); fy = np.fft.rfftfreq(2 * H)[:, None, None]
    return np.clip(np.fft.irfft(np.fft.rfft(pole, axis=0) * np.exp(-2 * (np.pi * s * fy) ** 2), 2 * H, axis=0)[:H], 0, 1)
def shoot(name, day):
    for e in haze: e.inputs[1].default_value = 1. if day else 0.
    for g in lamps: g.inputs[1].default_value = 0. if day else 6.
    l.energy = 3.2 if day else 0.; bg.inputs[1].default_value = .85 if day else 0.; sc.view_settings.view_transform = 'AgX' if day else 'Standard'; sc.view_settings.look = 'AgX - High Contrast' if day else 'None'; sc.view_settings.exposure = .4 if day else -1.5
    sc.render.filepath = os.path.join(WORK, name + '.png'); bpy.ops.render.render(write_still=True); save_img(name, defocus(load_px(sc.render.filepath)[..., :3], BLUR), 92)
shoot('sky_day', True); shoot('sky_glow', False); print('SKYBOX DONE')
