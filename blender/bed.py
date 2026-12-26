"""Top-down Cycles render of the pebble riverbed; the water shader refracts this image."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; reset(); R = np.random.default_rng(5); mb = MB(); pal = ['#5d6a6c', '#7d8580', '#8f8672', '#a99d85', '#4c5657', '#6f6a5c', '#93705a', '#b7b3a4', '#5a6f6d']
X0, X1, Y0, Y1 = -2.45, 1.75, -10.4, 5.8
for lay, (n, a, b, z) in enumerate(((3400, .07, .15, -.12), (1500, .11, .24, -.02), (170, .2, .36, .02))):
    for i in range(n):
        s = R.uniform(a, b); rock(mb, (R.uniform(X0 - .2, X1 + .2), R.uniform(Y0 - .2, Y1 + .2), z + R.uniform(-.04, .05)), (s, s, s * .62), i + lay * 9999, 2 if lay < 1 else 3, 1, .06, 0, lin(hexc(pal[R.integers(len(pal))]) * R.uniform(.72, 1.12)))
mb.build('peb', 'rock'); g = MB(); g.add([(-4, -12, -.16), (4, -12, -.16), (4, 8, -.16), (-4, 8, -.16)], [(0, 1, 2, 3)], None, lhex('#4a4a3c')); g.build('mud', 'soil')
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.85, .95, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
l = bpy.data.lights.new('s', 'SUN'); l.energy = 2.6; l.angle = .15; o = bpy.data.objects.new('s', l); o.rotation_euler = (-.5, .55, 0); sc.collection.objects.link(o)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = Y1 - Y0; o = bpy.data.objects.new('c', c); o.location = ((X0 + X1) / 2, (Y0 + Y1) / 2, 5); sc.collection.objects.link(o); sc.camera = o
sc.render.resolution_x = 840; sc.render.resolution_y = 3240; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = 88; sc.render.filepath = os.path.join(OUT, 'riverbed.webp'); bpy.ops.render.render(write_still=True)
