"""Bakes light with Cycles. Vertex channel R = sky/ambient occlusion, G = lantern glow. Exports garden.glb + playfield lightmap."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; import time; T0 = time.time()
which = sys.argv[sys.argv.index('--') + 1]          # sky | glow | export
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, 'blender', 'zenball.blend'))
sc = bpy.context.scene; obs = [o for o in bpy.data.objects if o.type == 'MESH']
SKIP = ('waterfall', 'backglass', 'mural', 'lantern_glow'); todo = [o for o in obs if not o.name.startswith(SKIP)]
if which != 'export':
    sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.use_denoising = False; cy.max_bounces = 3; cy.diffuse_bounces = 3; cy.glossy_bounces = 0; cy.caustics_reflective = cy.caustics_refractive = False
    for o in obs:
        if o.name.startswith(SKIP): o.hide_render = True
        if o.name.startswith(('flipper', 'plunger', 'spring')): o.visible_diffuse = False   # moving parts must not leave baked shadows
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1. if which == 'sky' else 0.
    if which == 'glow':
        def lamp(x, y, z, e, r=.09): l = bpy.data.lights.new('l', 'POINT'); l.energy = e; l.shadow_soft_size = r; o = bpy.data.objects.new('l', l); o.location = (x, y, z); sc.collection.objects.link(o)
        for l in L['lanterns']: lamp(l['x'], l['y'], .60, 120)
        for s in L['slings']: c = np.mean(s['pts'], 0); lamp(*c, .2, 6, .06)
        for g in L['guides']: a, b, c = map(np.array, g['pts']); [lamp(*p, .2, 4, .04) for p in ((a + b) / 2, b * .7 + c * .3, b * .25 + c * .75)]
        for b in L['banks']: m = (np.array(b['from']) + np.array(b['to'])) / 2; n = np.array([.64, -.77]) if b['id'] == 'L' else np.array([-.95, -.32]); lamp(*(m + n * .28), .75, 7, .05)
        lamp(-3.9, 6.4, 1.1, 22); lamp(3.6, 6.2, 1.2, 22); lamp(-.35, 8.0, 2.6, 25); lamp(-.35, 5.9, .5, 14); lamp(4.4, 1.0, .7, 10); lamp(-4.5, 1.2, .7, 10); lamp(-3.9, -8.9, .7, 8); lamp(3.4, -9.2, .5, 6)
    bpy.ops.object.select_all(action='DESELECT'); sc.render.bake.target = 'VERTEX_COLORS'; sc.render.bake.use_pass_direct = True; sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False; sc.render.bake.margin = 4
    cy.samples = 14 if which == 'sky' else 22
    res = {}
    for o in todo:
        if o.name == 'playfield': continue
        o.data.color_attributes.active_color = o.data.color_attributes['Bake']; o.select_set(True)
    bpy.context.view_layer.objects.active = [o for o in todo if o.name != 'playfield'][0]
    bpy.ops.object.bake(type='DIFFUSE'); print('verts %.1fs' % (time.time() - T0))
    for o in todo:
        if o.name == 'playfield': continue
        me = o.data; n = len(me.loops); a = np.empty(n * 4, np.float32); me.color_attributes['Bake'].data.foreach_get('color', a); lum = a.reshape(-1, 4)[:, :3].mean(1); li = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', li); nv = len(me.vertices)
        s = np.bincount(li, lum, nv) / np.maximum(np.bincount(li, minlength=nv), 1); res[o.name] = s
    np.savez(os.path.join(WORK, which + '.npz'), **res)
    # playfield lightmap image
    p = bpy.data.objects['playfield']; bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); bpy.context.view_layer.objects.active = p; sc.render.bake.target = 'IMAGE_TEXTURES'; cy.samples = 32 if which == 'sky' else 56
    im = bpy.data.images.new('lm', 768, 1536, float_buffer=True); nt = p.data.materials[0].node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.nodes.active = t; t.select = True
    bpy.ops.object.bake(type='DIFFUSE'); a = np.empty(768 * 1536 * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(1536, 768, 4)[..., :3].mean(-1); np.save(os.path.join(WORK, which + '_lm.npy'), a); print('done', which, '%.1fs' % (time.time() - T0), 'max', a.max(), 'mean', a.mean())
else:
    A = np.load(os.path.join(WORK, 'sky.npz')); G = np.load(os.path.join(WORK, 'glow.npz')); enc = lambda g: np.clip(np.sqrt(np.maximum(g, 0) / 8.), 0, 1)   # sqrt-coded, range 0..8
    for o in obs:
        me = o.data; me.color_attributes.remove(me.color_attributes['Bake']); b = me.color_attributes.new('Bake', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(me.vertices), 4), np.float32)
        if o.name in A: c[:, 0] = np.clip(A[o.name], 0, 1.2) / 1.2; c[:, 1] = enc(G[o.name]); c[:, 2] = 0
        b.data.foreach_set('color', c.ravel()); me.color_attributes.active_color = me.color_attributes['Col']; me.color_attributes.render_color_index = me.color_attributes.find('Col')
    a, g = np.load(os.path.join(WORK, 'sky_lm.npy')), np.load(os.path.join(WORK, 'glow_lm.npy'))
    def blur(x, k):
        for _ in range(k):
            for ax in (0, 1): x = (np.roll(x, 1, ax) + 2 * x + np.roll(x, -1, ax)) / 4
        return x
    a = blur(np.minimum(a, 1.2), 3); g = blur(np.minimum(g, 8), 3); save_img('playfield_l', np.stack([a / 1.2, enc(g), a * 0], -1), 92)
    bpy.ops.export_scene.gltf(filepath=os.path.join(WORK, 'raw.glb'), export_format='GLB', export_apply=False, export_materials='EXPORT', export_image_format='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_active_vertex_color_when_no_material=True, export_morph=True, export_morph_normal=True, export_animations=False, export_yup=True)
    print('raw', os.path.getsize(os.path.join(WORK, 'raw.glb')) // 1024, 'KB')
