"""Shared helpers: layout, noise, SDFs, numpy mesh builder. Imported by the build scripts (run inside Blender)."""
import bpy, json, math, os
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets'); WORK = os.path.join(ROOT, 'blender', 'work')
os.makedirs(OUT, exist_ok=True); os.makedirs(WORK, exist_ok=True)
L = json.load(open(os.path.join(ROOT, 'src', 'layout.json')))

# ---------- periodic noise ----------
def fbm(n, beta=1.8, seed=0, ax=1.0, ay=1.0, lo=0, m=None):
    m = m or n
    r = np.random.default_rng(seed)
    fy = np.fft.fftfreq(m)[:, None] * m * ay; fx = np.fft.rfftfreq(n)[None, :] * n * ax
    f = np.sqrt(fx * fx + fy * fy); f[0, 0] = 1
    a = f ** (-beta); a[0, 0] = 0
    if lo: a[f < lo] = 0
    ph = r.uniform(0, 2 * np.pi, a.shape)
    o = np.fft.irfft2(a * np.exp(1j * ph), s=(m, n))
    o -= o.mean(); o /= o.std() + 1e-9
    return o.astype(np.float32)

def worley(n, g, seed=0, jitter=0.9):
    r = np.random.default_rng(seed)
    px = r.uniform(.5 - jitter / 2, .5 + jitter / 2, (g, g)); py = r.uniform(.5 - jitter / 2, .5 + jitter / 2, (g, g))
    idv = r.uniform(0, 1, (g, g))
    c = (np.arange(n) + .5) / n * g
    X, Y = np.meshgrid(c, c); ix = X.astype(int); iy = Y.astype(int)
    f1 = np.full((n, n), 9., np.float32); f2 = f1.copy(); cid = np.zeros((n, n), np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            jx = (ix + dx) % g; jy = (iy + dy) % g
            d = np.hypot(ix + dx + px[jy, jx] - X, iy + dy + py[jy, jx] - Y)
            c1 = d < f1
            f2 = np.where(c1, f1, np.minimum(f2, d)); cid = np.where(c1, idv[jy, jx], cid); f1 = np.where(c1, d, f1)
    return f1, f2, cid

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(t) else t
    return np.asarray(a) * (1 - t) + np.asarray(b) * t
def lin(c):
    c = np.asarray(c, float); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def lhex(h): return lin(hexc(h))

def height_to_normal(h, strength, wrap=True):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5   # row 0 = v 0 (bottom), so +dy is +V

def save_img(name, arr, q=88, fmt='WEBP', path=None):
    """arr HxWx3/4 in display values 0..1, row 0 = bottom."""
    arr = np.clip(np.asarray(arr, np.float32), 0, 1)
    if arr.ndim == 2: arr = np.repeat(arr[..., None], 3, -1)
    h, w, c = arr.shape
    if c == 3: arr = np.concatenate([arr, np.ones((h, w, 1), np.float32)], -1)
    im = bpy.data.images.new(name, w, h, alpha=(c == 4), float_buffer=False)
    im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set(arr.astype(np.float32).ravel())
    p = path or os.path.join(OUT, name + ('.webp' if fmt == 'WEBP' else '.png'))
    im.filepath_raw = p; im.file_format = fmt
    im.save(filepath=p, quality=q); print('saved', p, os.path.getsize(p) // 1024, 'KB'); return im

def load_px(path):
    im = bpy.data.images.load(path); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)

# ---------- geometry of the layout ----------
def seg_dist(X, Y, a, b):
    ax, ay = a; bx, by = b; dx, dy = bx - ax, by - ay
    t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy + 1e-12), 0, 1)
    return np.hypot(X - ax - t * dx, Y - ay - t * dy)
def poly_dist(X, Y, pts, closed=False):
    d = np.full(np.shape(X), 1e3, np.float32); n = len(pts)
    for i in range(n if closed else n - 1): d = np.minimum(d, seg_dist(X, Y, pts[i], pts[(i + 1) % n]))
    return d
def in_poly(X, Y, pts):
    c = np.zeros(np.shape(X), bool); n = len(pts)
    for i in range(n):
        x1, y1 = pts[i]; x2, y2 = pts[(i + 1) % n]
        if y1 == y2: continue
        c ^= ((y1 > Y) != (y2 > Y)) & (X < (x2 - x1) * (Y - y1) / (y2 - y1) + x1)
    return c
W = L['walls']
PLAY = W['left'] + W['top'] + W['right'][::-1] + [W['apronR'][1], W['apronL'][1]]

def catmull(pts, per=16):
    P = np.array(pts, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1:i + 3]
        # centripetal
        t0 = 0; t1 = t0 + max(np.linalg.norm(p1 - p0), 1e-6) ** .5; t2 = t1 + max(np.linalg.norm(p2 - p1), 1e-6) ** .5; t3 = t2 + max(np.linalg.norm(p3 - p2), 1e-6) ** .5
        for k in range(per):
            t = t1 + (t2 - t1) * k / per
            A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
            out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    out.append(P[-2]); return np.array(out)

_s = np.array(L['stream'])[::-1]
def stream_c(y): return np.interp(y, _s[:, 0], _s[:, 1])
def stream_w(y): return np.interp(y, _s[:, 0], _s[:, 2])
def stream_sd(X, Y):
    """negative inside water; wobbly natural banks"""
    w = stream_w(Y) + .07 * np.sin(Y * 3.1 + np.where(X > stream_c(Y), 1.7, 0)) + .04 * np.sin(Y * 7.3 + np.where(X > stream_c(Y), 4, 0))
    return np.abs(X - stream_c(Y)) - w

RAILS = {k: catmull(v['pts'], 14) for k, v in L['rails'].items()}
_RP = np.vstack(list(RAILS.values()))
def rail_clear(p, r):
    """True if a sphere at p (x,y,h) with radius r leaves room for a ball on every rail."""
    q = _RP + np.array([0, 0, .28])
    return np.min(np.linalg.norm(q - np.asarray(p)[None], axis=1)) > r + .36

# ---------- mesh builder ----------
class MB:
    """Accumulates triangles/quads with uv, tint(rgb linear)+sway."""
    def __init__(s): s.v = []; s.f = []; s.uv = []; s.c = []; s.n = 0; s.sm = []
    def add(s, v, f, uv=None, c=(1, 1, 1), sway=0, smooth=True):
        v = np.asarray(v, np.float32); n = len(v); f = np.asarray(f, np.int64)
        if f.shape[1] == 4: f = np.vstack([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
        uv = np.zeros((n, 2), np.float32) if uv is None else np.asarray(uv, np.float32)
        c = np.asarray(c, np.float32); c = np.broadcast_to(c, (n, 3)) if c.ndim == 1 else c
        sw = np.broadcast_to(np.asarray(sway, np.float32), (n,))
        s.v.append(v); s.f.append(f + s.n); s.uv.append(uv); s.c.append(np.concatenate([c, sw[:, None]], 1)); s.sm.append(np.full(len(f), smooth)); s.n += n
    def build(s, name, mat, coll=None, origin=(0, 0, 0)):
        if not s.v: return None
        v = np.vstack(s.v) - np.asarray(origin, np.float32); f = np.vstack(s.f); uv = np.vstack(s.uv); c = np.vstack(s.c); sm = np.concatenate(s.sm)
        me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel())
        me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32))
        me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
        me.update(calc_edges=True)
        me.polygons.foreach_set('use_smooth', sm)
        u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', uv[f.ravel()].astype(np.float32).ravel())
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', c.astype(np.float32).ravel())
        b = me.color_attributes.new('Bake', 'FLOAT_COLOR', 'CORNER')
        me.materials.append(material(mat)); me.validate()
        o = bpy.data.objects.new(name, me); o.location = origin
        (coll or bpy.context.scene.collection).objects.link(o); return o

_mats = {}
MATS = dict(rock=.85, granite=.8, moss=1, bamboo=.45, walnut=.4, darkwood=.55, red=.35, black=.4, brass=.3, steel=.2, leaf=.6, petal=.6, bark=.8, tile=.5, rubber=.6, glow=.5, soil=1, felt=1)
def material(name):
    if name in _mats: return _mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; nt.links.new(a.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = MATS.get(name, .6)
    if name in ('leaf', 'petal'): m.use_backface_culling = False
    _mats[name] = m; return m

# ---------- primitives ----------
def rot(ax=0, ay=0, az=0):
    ca, sa, cb, sb, cc, sc = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay), math.cos(az), math.sin(az)
    X = np.array([[1, 0, 0], [0, ca, -sa], [0, sa, ca]]); Y = np.array([[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]]); Z = np.array([[cc, -sc, 0], [sc, cc, 0], [0, 0, 1]])
    return Z @ Y @ X
_ico = {}
def ico(k):
    if k not in _ico:
        import bmesh
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=k, radius=1); bm.verts.ensure_lookup_table()
        _ico[k] = (np.array([v.co[:] for v in bm.verts]), np.array([[v.index for v in f.verts] for f in bm.faces])); bm.free()
    return _ico[k]
_ns = np.random.default_rng(7); _K = _ns.normal(size=(48, 3)); _P = _ns.uniform(0, 6.28, 48)
def noise3(p, freq=1., oct=3, seed=0):
    """cheap smooth 3d noise (sum of random plane waves), ~[-1,1]"""
    p = np.asarray(p) * freq + seed * 3.17; o = np.zeros(len(p)); a = 1; t = 0
    for i in range(oct):
        k = _K[i * 12:(i + 1) * 12]; o += a * np.sin(p @ k.T * 2 + _P[i * 12:(i + 1) * 12]).mean(1) * 2.6; t += a; a *= .5; p = p * 2.03
    return o / t
def rock(mb, pos, size, seed, k=3, squash=.7, rough=.22, facet=.5, tint=None, mossy=0., rz=None):
    v, f = ico(k); r = np.random.default_rng(seed)
    p = v * 1.0
    # chisel with random planes for stratified, faceted stone
    for i in range(int(14 * facet)):
        n = r.normal(size=3); n /= np.linalg.norm(n); d = r.uniform(.62, .9); q = p @ n
        p = p - np.maximum(q - d, 0)[:, None] * n * .92
    p = p * (1 + rough * noise3(v, 1.1, 3, seed)[:, None])
    s = np.asarray(size) * np.ones(3) * np.array([1, r.uniform(.72, 1), squash]); p = p * s
    p = p @ rot(0, 0, r.uniform(0, 6.28) if rz is None else rz).T
    w = p + np.asarray(pos, float); ax = _RP + np.array([0, 0, .33]) # carve room around the ramps and wireforms
    if np.min(np.linalg.norm(ax - np.asarray(pos, float), axis=1)) < np.max(np.asarray(size)) * 1.4 + .5:
        d = w[:, None] - ax[None]; q_ = np.linalg.norm(d, axis=2); i_ = q_.argmin(1); m_ = q_[np.arange(len(w)), i_]; o_ = d[np.arange(len(w)), i_]; p = p + o_ * (np.maximum(.47 - m_, 0) / (m_ + 1e-6))[:, None]
    n = v[:, 2]
    if tint is None: tint = lin(hexc('#8a867c') * r.uniform(.78, 1.12) + r.normal(0, .012, 3))
    c = np.broadcast_to(tint, (len(p), 3)) * (1 + .22 * noise3(v, 2.2, 2, seed + 5)[:, None])
    if mossy:
        t = np.clip(ss(.15, .7, n + .55 * noise3(v, 1.7, 3, seed + 9)) * mossy, 0, 1); c = mix(c, lhex('#66752a') * 1.0, t)
    mb.add(p + np.asarray(pos), f, uv=np.stack([p[:, 0], p[:, 1]], 1), c=np.clip(c, 0, 1))
def tube(mb, pts, rad, seg=8, c=(1, 1, 1), cap=True, uvs=1., sway=0):
    P = np.asarray(pts, float); n = len(P); rad = np.broadcast_to(np.asarray(rad, float), (n,))
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    N = np.zeros_like(T); up = np.array([0, 0, 1.]) if abs(T[0][2]) < .9 else np.array([1., 0, 0])
    N[0] = np.cross(up, T[0]); N[0] /= np.linalg.norm(N[0])
    for i in range(1, n):
        q = N[i - 1] - T[i] * (N[i - 1] @ T[i]); N[i] = q / (np.linalg.norm(q) + 1e-9)
    B = np.cross(T, N); a = np.linspace(0, 2 * np.pi, seg + 1)
    ring = P[:, None] + rad[:, None, None] * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * B[:, None])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    uv = np.stack(np.broadcast_arrays(a[None] / 6.2832, s[:, None] * uvs), -1).reshape(-1, 2)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(seg), indexing='ij'); w = seg + 1; b = (i * w + j).ravel()
    col = np.asarray(c, float); col = np.repeat(col, w, 0) if col.ndim == 2 else col
    sw = np.repeat(np.broadcast_to(sway, (n,)), w)
    mb.add(ring.reshape(-1, 3), np.stack([b, b + 1, b + w + 1, b + w], 1), uv, col, sw)
    if cap:
        for e, o in ((0, 1), (n - 1, 0)):
            vv = np.vstack([ring[e], P[e]]); k = np.arange(seg)
            ff = np.stack([k + 1, k, np.full(seg, w)], 1) if o else np.stack([k, k + 1, np.full(seg, w)], 1)
            cc = col if col.ndim == 1 else col[e * w]
            mb.add(vv, ff, np.zeros((len(vv), 2)), cc, sw[e * w], smooth=False)
def lathe(mb, prof, pos=(0, 0, 0), seg=24, c=(1, 1, 1), sides=None, rz=0, R=None, flat=False):
    """prof: list of (r,h). sides => polygonal cross-section"""
    seg = sides or seg; prof = np.array(prof, float);
    if np.sum(((prof[1:, 0] + prof[:-1, 0]) / 2) ** 2 * np.diff(prof[:, 1])) < 0: prof = prof[::-1] # drawn top-down: reverse so faces point outward
    a = np.linspace(0, 2 * np.pi, seg + 1) + rz
    v = np.stack([prof[:, 0, None] * np.cos(a), prof[:, 0, None] * np.sin(a), np.broadcast_to(prof[:, 1, None], (len(prof), seg + 1))], -1).reshape(-1, 3)
    w = seg + 1; i, j = np.meshgrid(np.arange(len(prof) - 1), np.arange(seg), indexing='ij'); b = (i * w + j).ravel(); f = np.stack([b, b + 1, b + w + 1, b + w], 1)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
    uv = np.stack(np.broadcast_arrays(a[None] * .5, s[:, None]), -1).reshape(-1, 2)
    if R is not None: v = v @ R.T
    v = v + np.asarray(pos)
    if flat:
        v = v[f.ravel()]; uv = uv[f.ravel()]; f = np.arange(len(v)).reshape(-1, 4)
    mb.add(v, f, uv, c, smooth=not flat)
def bbox(mb, size, pos=(0, 0, 0), R=None, bev=.02, c=(1, 1, 1), uvax=0, uvs=1., jitter=0, seed=0):
    """beveled box; uv runs along longest axis"""
    import bmesh
    sx, sy, sz = size; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = (v.co.x * sx, v.co.y * sy, v.co.z * sz)
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bev, min(size) * .4), segments=2, profile=.6, affect='EDGES')
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update()
    V = []; UV = []; F = []
    big = int(np.argmax(size)); r = np.random.default_rng(seed); off = r.uniform(0, 5, 2)
    for f in bm.faces:
        n = np.abs(np.array(f.normal[:])); d = int(np.argmax(n)); ax = [i for i in range(3) if i != d]
        if big in ax: ax = [i for i in ax if i != big] + [big]
        for v in f.verts:
            V.append(v.co[:]); UV.append((v.co[ax[0]] * uvs + off[0], v.co[ax[1]] * uvs + off[1]))
        F.append([len(V) - 3, len(V) - 2, len(V) - 1])
    bm.free(); V = np.array(V)
    if R is not None: V = V @ np.asarray(R).T
    mb.add(V + np.asarray(pos), F, UV, c, smooth=False)
def frames(P):
    """tangent, horizontal-side, up frames along a rail"""
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    S = np.stack([T[:, 1], -T[:, 0], np.zeros(len(T))], 1); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9
    return T, S, np.cross(S, T)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _mats.clear()
