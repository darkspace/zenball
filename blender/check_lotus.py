# blender/run.sh check_lotus.py – tests every lotus, closed and open, against everything solid around it.
import bpy, sys, os, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv = sys.argv[:1]
bpy.ops.wm.open_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'zenball.blend')); bad = 0; solid = []
def tris(o, co=None):
    M = np.array(o.matrix_world); n = len(o.data.vertices)
    if co is None: co = np.empty(n * 3); o.data.vertices.foreach_get('co', co)
    f = np.empty(len(o.data.polygons) * 3, int); o.data.polygons.foreach_get('vertices', f); return co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3], f.reshape(-1, 3)
for o in bpy.data.objects:  # moss, leaves and petals may touch a flower; hard things may not
    if o.type == 'MESH' and o.name.startswith(('static_', 'lantern', 'tile', 'wheel', 'shishi')) and not o.name.startswith(('static_moss', 'static_leaf', 'static_petal')): solid.append((o.name, *tris(o)))
for o in sorted((o for o in bpy.data.objects if o.name.startswith('lotus_')), key=lambda o: o.name):
    for state in ('Basis', 'open'):
        co = np.empty(len(o.data.vertices) * 3); o.data.shape_keys.key_blocks[state].data.foreach_get('co', co); v, f = tris(o, co); t = BVHTree.FromPolygons(v.tolist(), f.tolist()); lo, hi = v.min(0), v.max(0)
        for name, sv, sf in solid:
            q = sv[sf]; m = ((q.max(1) > lo) & (q.min(1) < hi)).all(1)
            if m.any():
                k = sf[m]; u, inv = np.unique(k, return_inverse=True); h = t.overlap(BVHTree.FromPolygons(sv[u].tolist(), inv.reshape(-1, 3).tolist()))
                if h: bad += 1; print('HIT', o.name, state, 'at', np.round(o.location, 2).tolist(), 'size', round(o.scale[0], 2), 'meets', name, len(h))
print('LOTUS CHECK', 'clear' if not bad else f'{bad} overlaps')
