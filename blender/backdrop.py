"""Backglass + mural painting: misty lake, layered mountains, pagoda and cherry trees, rendered with Cycles."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; from plants import *; reset(); R = np.random.default_rng(3); S = {k: MB() for k in MATS}; FOG = tuple(lhex('#efdcc0')) + (1,)
# banks
def bank(cx_, cy_, rx, ry, h, seed):
    v, f = ico(5); v2 = v * [rx, ry, h] * (1 + .16 * noise3(v, 1.6, 3, seed)[:, None]); t = ss(-.2, .5, noise3(v, 5, 2, seed + 1)); S['moss'].add(v2 + [cx_, cy_, -.15], f, None, lhex('#4b6322') * (1 - t[:, None]) + lhex('#7d9140') * t[:, None])
    for i in range(60): a = R.uniform(0, 6.28); s = R.uniform(.15, .55); rock(S['rock'], (cx_ + math.cos(a) * rx * 1.0, cy_ + math.sin(a) * ry * 1.0, 0), s, seed * 100 + i, 3, .6, .12, .3, mossy=R.choice([0, .4]))
    for i in range(240): a = R.uniform(0, 6.28); q = math.sqrt(R.uniform(0, .85)); x = cx_ + math.cos(a) * rx * q; y = cy_ + math.sin(a) * ry * q; z = h * math.sqrt(max(0, 1 - q * q)) - .2; (leafy if i % 2 else grass)(S['leaf'], (x, y, z), R.uniform(.4, .9), i, 70 if i % 2 else 24, **({'lf': .1} if i % 2 else {}))
bank(-6.6, 11.0, 4.6, 3.0, .8, 1); bank(7.4, 15.5, 5.6, 3.6, 1.0, 2)
# pagoda
px, py, pz = 5.9, 16.5, .7; RD, IN, CR = lhex('#a8331f'), lhex('#3c4643'), lhex('#e9d8b4')
def roof(z, w, h, up): # flared hip roof
    m = 25; u = np.linspace(-1, 1, m); prof = [(1, 0), (.93, .06), (.74, .24), (.56, .52), (.42, .9), (.36, 1.0)]; 
    for sd in range(4):
        V = []; 
        for r_, t in prof: V.append(np.stack([u * r_ * w, np.full(m, -r_ * w), z + t * h + up * np.abs(u) ** 3 * r_ ** 3], 1))
        V = np.vstack(V) @ rot(0, 0, sd * math.pi / 2 + .5).T + [px, py, 0]; i, j = np.meshgrid(np.arange(5), np.arange(m - 1), indexing='ij'); b = (i * m + j).ravel(); S['rock'].add(V, np.stack([b, b + 1, b + m + 1, b + m], 1), None, IN * (1 + .3 * (np.arange(len(V)) % 2))[:, None], smooth=False)
        Q = np.array([(-w, -w, z + up - .02), (w, -w, z + up - .02), (w * .5, -w * .5, z - .05), (-w * .5, -w * .5, z - .05)]) @ rot(0, 0, sd * math.pi / 2 + .5).T + [px, py, 0]; S['red'].add(Q, [(0, 3, 2, 1)], None, RD * .5, smooth=False)
rz_ = rot(0, 0, .5); bbox(S['rock'], (4.6, 4.6, .5), (px, py, pz), rz_, .05, lhex('#8d877a'))
z = pz + .25
for k, (w, hh) in enumerate(((1.45, 1.35), (1.15, 1.05), (.85, .85))):
    bbox(S['tile'], (w * 1.7, w * 1.7, hh), (px, py, z + hh / 2), rz_, .01, CR)
    for sd in range(4):
        Rm = rot(0, 0, sd * math.pi / 2 + .5)
        for t in np.linspace(-1, 1, 5): bbox(S['red'], (.10, .10, hh), Rm @ np.array([t * w * .92, -w * .92, 0]) + [px, py, z + hh / 2], Rm, .01, RD)
        for q in (.06, .30, hh - .06): bbox(S['red'], (w * 2.1, .07, .06), Rm @ np.array([0, -w * 1.02, 0]) + [px, py, z + q], Rm, .01, RD)
        for t in (-.46, .46, 0): bbox(S['glow'], (w * .36, .04, hh * .5), Rm @ np.array([t * w * .95, -w * .87, 0]) + [px, py, z + hh * .52], Rm, 0, (1, .62, .25))
    z += hh; roof(z - .1, w * 1.95, .75, .32); z += .48
tube(S['brass'], [(px, py, z), (px, py, z + 1.3)], [.09, .02], 8, lhex('#b98f3d')); [lathe(S['brass'], [(0, 0), (.2 - .02 * i, .02), (0, .05)], (px, py, z + .25 + i * .16), 12, lhex('#b98f3d')) for i in range(5)]
# trees
P1 = ('#ee93ad', '#fde0e8')
cherry(S['bark'], S['petal'], S['leaf'], (-5.9, 9.8, .4), 4.6, 4, [(.25, -.05, 1), (.9, .0, .62)], 15000, P1, .062, .05); cherry(S['bark'], S['petal'], S['leaf'], (9.0, 14.6, .5), 4.2, 12, [(-.25, 0, 1), (.3, 0, .8)], 11000, P1, .07, .05); cherry(S['bark'], S['petal'], S['leaf'], (2.7, 18.5, .3), 2.4, 15, None, 4500, P1, .06, .06)
bonsai(S['bark'], S['leaf'], (-3.3, 11.6, .35), 1.15, 4, (.6, 0), 9); bonsai(S['bark'], S['leaf'], (4.0, 13.2, .1), .8, 6, (-.5, 0), 8)
# paper lantern hanging from a bough
lx, ly, lz = -2.55, 8.4, 3.75; lathe(S['glow'], [(.22, -.62), (.46, -.42), (.56, 0), (.46, .42), (.22, .62)], (lx, ly, lz), 28, (1, .66, .28))
for q in np.linspace(-.55, .55, 9): r_ = .56 * math.sqrt(max(0, 1 - (q / .72) ** 2)) + .012; a = np.linspace(0, 6.2832, 29); tube(S['black'], np.stack([lx + r_ * np.cos(a), ly + r_ * np.sin(a), np.full(29, lz + q)], 1), .008, 4, lhex('#7a4a22'), False)
for q in (-.66, .66): lathe(S['black'], [(0, -.05), (.24, -.05), (.24, .05), (0, .05)], (lx, ly, lz + q), 20, lhex('#241713'))
tube(S['black'], [(lx, ly, lz + .7), (lx, ly, lz + 2.4)], .012, 4, lhex('#241713'))
for k, mb in S.items(): mb.build(k, k)
for name, m in bpy.data.materials.items(): # aerial perspective
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF'); 
    if not b: continue
    out = nt.nodes['Material Output']; cam = nt.nodes.new('ShaderNodeCameraData'); mr = nt.nodes.new('ShaderNodeMath'); mr.operation = 'MULTIPLY'; mr.inputs[1].default_value = -1 / 190; ex = nt.nodes.new('ShaderNodeMath'); ex.operation = 'EXPONENT'; inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = FOG; mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(cam.outputs['View Distance'], mr.inputs[0]); nt.links.new(mr.outputs[0], ex.inputs[0]); nt.links.new(ex.outputs[0], inv.inputs[1]); nt.links.new(inv.outputs[0], mx.inputs[0]); src = b.outputs[0]
    if name == 'glow': g_ = nt.nodes.new('ShaderNodeEmission'); vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; nt.links.new(vc.outputs[0], g_.inputs[0]); g_.inputs[1].default_value = 2.2; src = g_.outputs[0]
    nt.links.new(src, mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs[0])
sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = 0; e[0].color = FOG; e[1].position = .75; e[1].color = (*lhex('#9fb4b4'), 1); q = cr.color_ramp.elements.new(.10); q.color = (*lhex('#fbe3b8'), 1); q = cr.color_ramp.elements.new(.32); q.color = (*lhex('#e6cfae'), 1); nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .85
l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.2; l.color = (1, .82, .6); l.angle = .05; o = bpy.data.objects.new('s', l); o.rotation_euler = (.95, .0, -.75); sc.collection.objects.link(o)
c = bpy.data.cameras.new('c'); c.lens = 36; o = bpy.data.objects.new('c', c); o.location = (0, -2.2, 2.6); o.rotation_euler = (math.radians(92.5), 0, 0); sc.collection.objects.link(o); sc.camera = o
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.render.film_transparent = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = .55; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.render.resolution_x, sc.render.resolution_y = 1920, 708; sc.render.filepath = os.path.join(WORK, 'fg.png'); bpy.ops.render.render(write_still=True)
