# blender/run.sh check_ramps.py – lists any static geometry poking into a bamboo chute's channel.
import bpy, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv = sys.argv[:1]
from lib import *
bpy.ops.wm.open_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'zenball.blend')); bad = 0
for k, P in RAILS.items():
    cut = len(P) if k == 'shooter' else L['rails'][k]['split'] * 14 - 6; P = P[(8 if k == 'shooter' else 0):cut]; T, Sd, U = frames(P); C = P + U * .35
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.name.startswith(('static_bamboo', 'static_brass', 'static_bark', 'static_rock', 'static_red', 'static_black', 'static_darkwood')): continue
        me = o.data; v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3) @ np.array(o.matrix_world)[:3, :3].T + np.array(o.matrix_world)[:3, 3]
        e = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); a, b = v[e[:, 0]], v[e[:, 1]]; lo, hi = C.min(0) - .4, C.max(0) + .4; m = ((np.maximum(a, b) > lo) & (np.minimum(a, b) < hi)).all(1); a, b = a[m], b[m]
        q = np.concatenate([a + (b - a) * t for t in np.linspace(0, 1, 9)]); hits = []
        for s in range(0, len(q), 20000):
            w = q[s:s + 20000]; d = w[:, None] - C[None]; i = (d ** 2).sum(-1).argmin(1); r = w - C[i]; al = (r * T[i]).sum(1); r = r - al[:, None] * T[i]; hits.append(w[(np.abs(al) < .06) & (np.linalg.norm(r, axis=1) < .325) & ((r * U[i]).sum(1) < .0)])
        h = np.concatenate(hits) if hits else np.zeros((0, 3))
        if len(h): bad += len(h); g = np.unique(np.round(h, 1), axis=0); print('HIT', k, o.name, len(h), g[:8].tolist())
print('RAMP CHECK', 'clear' if not bad else f'{bad} points inside')
