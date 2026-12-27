"""Models the whole Zenball table and saves blender/zenball.blend. Lighting is baked afterwards by bake.py"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; from plants import *
import time; T0 = time.time()
reset(); R = np.random.default_rng(11)
S = {k: MB() for k in MATS}                      # static geometry by material
dyn = bpy.data.collections.new('Dynamic'); bpy.context.scene.collection.children.link(dyn)
sta = bpy.data.collections.new('Static'); bpy.context.scene.collection.children.link(sta)
OAK, RED, INK = lhex('#8a5a3a'), lhex('#c8301c'), lhex('#1b1a1c')
def tick(m): print('%5.1fs %s' % (time.time() - T0, m))

# ================= terrain / moss =================
R3 = np.vstack([RAILS['left'], RAILS['right'], RAILS['shooter']])
def ground(X, Y):
    X = np.asarray(X, float); Y = np.asarray(Y, float); d = np.where(in_poly(X, Y, PLAY), 0, poly_dist(X, Y, PLAY, True))
    p = np.stack([X.ravel(), Y.ravel(), np.zeros(X.size)], 1); n = noise3(p, .9, 3, 2).reshape(X.shape); n2 = noise3(p, 2.6, 2, 4).reshape(X.shape)
    h = .30 * ss(.02, .55, d) + .10 * n * ss(.1, .8, d) + .05 * n2 * ss(.05, .4, d)
    back = ss(4.8, 8.8, Y); h += back * (.45 + .35 * np.abs(X) / 5) * ss(.1, 1.2, d); h += .9 * np.exp(-((X + .35) / 1.9) ** 2) * ss(6.0, 8.4, Y)
    h += .28 * np.exp(-((X + 3.6) / .8) ** 2 - ((Y + 1.6) / .8) ** 2) * ss(.1, .5, d) + .22 * np.exp(-((X - 4.0) / .7) ** 2 - ((Y + 1.0) / 1.5) ** 2) * ss(.1, .5, d)
    h = np.where(Y < -7, h * .55, h)
    q = R3[:, None]; 
    best = np.full(X.size, 9.); hr = np.zeros(X.size)
    for i in range(0, len(R3), 2):
        dd = np.hypot(p[:, 0] - R3[i, 0], p[:, 1] - R3[i, 1]); m = dd < best; best[m] = dd[m]; hr[m] = R3[i, 2]
    lim = hr - .1 + np.maximum(best - .45, 0) * 1.6; h = np.minimum(h.ravel(), lim).reshape(X.shape)
    return np.where(d > 0, h, 0)
def gh(x, y): return float(ground(np.array([x]), np.array([y]))[0])
nx, ny = 150, 300; gx = np.linspace(-5, 5, nx); gy = np.linspace(-10, 10, ny); X, Y = np.meshgrid(gx, gy)
H = ground(X, Y); inside = in_poly(X, Y, PLAY); d = poly_dist(X, Y, PLAY, True); mk = load_px(os.path.join(OUT, 'playfield_m.webp'))
iy = np.clip(((Y + 10) / 20 * mk.shape[0]).astype(int), 0, mk.shape[0] - 1); ix = np.clip(((X + 5) / 10 * mk.shape[1]).astype(int), 0, mk.shape[1] - 1); patch = ss(.12, .6, mk[iy, ix, 1])
lane = (X > 3.97) & (Y < -5.4); fuzz = np.where(inside, patch, ss(-.02, .12, d)); H = np.where(inside, patch * .045 - .015, H)
strm = (stream_sd(X, Y) < .02) & (Y < 5.6); keep = np.where(inside, patch > .03, True) & ~lane & ~strm & ~((X < -4.72) & (Y < -3.4) & (Y > -7.8))
idx = np.arange(nx * ny).reshape(ny, nx); k4 = keep[:-1, :-1] | keep[1:, :-1] | keep[:-1, 1:] | keep[1:, 1:]; bad = lane | strm; k4 &= ~(bad[:-1, :-1] | bad[1:, 1:])
f = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1)[k4]; V = np.stack([X, Y, H], -1).reshape(-1, 3); used = np.unique(f); re = np.zeros(nx * ny, int); re[used] = np.arange(len(used))
tone = 1 + .20 * noise3(V, .8, 3, 8); mc = np.stack([tone * (1 + .1 * noise3(V, .5, 2, 3)), tone, tone * .9], 1)
S['moss'].add(V[used], re[f], V[used][:, :2] * .5, np.clip(mc[used] * .8, 0, 1), np.clip(fuzz.ravel()[used], 0, 1)); tick('terrain')

# ================= rocks =================
def along(pts, step):
    out = []; carry = 0
    for a, b in zip(pts[:-1], pts[1:]):
        a = np.array(a, float); b = np.array(b, float); ln = np.linalg.norm(b - a); t = carry
        while t < ln: out.append((a + (b - a) * t / ln, (b - a) / ln)); t += step
        carry = t - ln
    return out
def border(pts, side, step=.27, seed=0):
    for i, (p, t) in enumerate(along(pts, step)):
        n = np.array([-t[1], t[0]]) * side; s = R.uniform(.17, .26); q = p + n * (s * .95 + .02); h = R.uniform(.02, .1)
        if rail_clear((q[0], q[1], h), s * .9): rock(S['rock'], (q[0], q[1], h), s * 1.25, seed * 100 + i, 3, .95, .16, .5, mossy=R.choice([.3, .8, 1]))
WL, WT, WR = W['left'], W['top'], W['right']
border(WL[1:4], 1, seed=1); border(WL[5:12], 1, .25, seed=2); border(WT[1:-1], 1, .25, seed=3); border(WR[1:4], -1, seed=4); border(WR[4:10], -1, .25, seed=5)
# polished river stones on the banks (nearly flush, the ball skims over them) + scattered garden boulders
for i in range(190):
    y = R.uniform(-9.4, 4.9); sg = R.choice([-1, 1]); x = stream_c(y) + sg * (stream_w(y) + R.uniform(-.10, .20)); s = R.uniform(.07, .17) * (1.25 if y < -5.5 else 1)
    if np.hypot(x - L['wheel']['x'], y - L['wheel']['y']) < .55 or any(np.hypot(x - f_['x'], y - f_['y']) < .5 for f_ in L['flippers']): continue
    rock(S['rock'], (x, y, -.02), (s, s, .075), 500 + i, 3, 1, .05, 0, lin(hexc(R.choice(['#6e7274', '#8b8a84', '#77706a', '#9a958b', '#5c6468'])) * R.uniform(.8, 1.1)))
for i in range(210):
    x, y = R.uniform(-4.8, 4.8), R.uniform(-9.6, 9.6); s = R.uniform(.12, .34)
    if in_poly(np.array(x), np.array(y), PLAY) or poly_dist(np.array(x), np.array(y), PLAY, True) < s + .1 or (x > 3.7 and y < -5) or (x < -4.4 and -7.8 < y < -3.5) or (abs(x + .35) < 1.3 and y > 5): continue
    z = gh(x, y)
    if rail_clear((x, y, z), s): rock(S['rock'], (x, y, z + s * .12), s, 900 + i, 3, .62, .10, .15, mossy=R.choice([0, 0, .7]))
tick('rocks')
# waterfall cliff
F = np.array(L['falls']); cx = L['cx']
def fall_h(y): return np.interp(-y, -F[:, 0], F[:, 1])
def fall_w(y): return np.interp(-y, -F[:, 0], F[:, 2])
n = 0
for y in np.arange(5.45, 8.9, .36):
    top = fall_h(y) if y < 8.3 else 3.5
    for sg in (-1, 1):
        for col, dx in enumerate((.34, .85, 1.3)):
            hmax = top + .22 - col * (.55 if y < 8 else .35)
            for z in np.arange(.05, hmax, .42):
                n += 1; s = R.uniform(.36, .52); p = np.array([cx + sg * (fall_w(y) + dx * 1.0 + R.uniform(-.05, .08)), y + R.uniform(-.1, .1), z])
                if in_poly(np.array(p[0]), np.array(p[1]), PLAY) or not rail_clear(p, s * .78): continue
                rock(S['rock'], p, (s * 1.1, s, s), 2000 + n, 4 if col == 0 and z > hmax - .9 else 3, .74, .13, .95, lin(hexc(R.choice(['#7c7668', '#6d6a62', '#8d8471', '#5f625e'])) * R.uniform(.82, 1.08)), mossy=.9 if z > hmax - .5 and R.random() < .7 else .15)
for i, (y, z, w) in enumerate([(5.75, .42, .8), (5.72, .1, .85), (6.65, 1.45, .6), (6.62, 1.05, .7), (7.75, 3.0, .35), (8.2, 2.95, .45), (8.5, 3.3, .5), (6.3, .45, .8), (6.9, 1.5, .6)]):
    for k, x in enumerate(np.linspace(-w, w, 5)):
        p = (cx + x, y + R.uniform(0, .12), z); s = .33
        if rail_clear(p, s * .72): rock(S['rock'], p, (s * 1.25, s, s), 2600 + i * 9 + k, 3, .8, .12, .9, lhex('#57574f') * R.uniform(.7, 1))
for i in range(26):   # crown + back wall
    x = R.uniform(-1.6, 1.0); y = R.uniform(8.5, 9.4); z = R.uniform(1.0, 3.55); s = R.uniform(.35, .55)
    if rail_clear((x, y, z), s * .8): rock(S['rock'], (x, y, z), s, 2800 + i, 3, .7, .13, .9, lhex('#78715f') * R.uniform(.7, 1.1), mossy=.7)
for i, (x, y) in enumerate([(-.98, 5.05), (.32, 5.12), (-1.2, 4.75), (.62, 5.05), (-.62, 5.62), (-.05, 5.66)]): rock(S['rock'], (x, y + .12, .05), .2, 2900 + i, 3, .8, .12, .7, mossy=.5)
# falling-water ribbon: continuous strip, v = arc length, vertex alpha = steepness
P = np.array([[y, h, w] for y, h, w in catmull(F, 14)]); s_ = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]); m = 21; u = np.linspace(-1, 1, m)
VV = []; UV = []; CC = []; steep = np.abs(np.gradient(P[:, 1])) / (np.hypot(np.gradient(P[:, 0]), np.gradient(P[:, 1])) + 1e-6)
for i, (y, h, w) in enumerate(P):
    for uu in u: VV.append((cx + uu * w + .03 * math.sin(uu * 9 + 1) * steep[i], y - steep[i] * (.05 * math.sin(uu * 7) + .035 * math.sin(uu * 15 + 2)), h)); UV.append((uu * .5 + .5, s_[i])); CC.append(steep[i])
i, j = np.meshgrid(np.arange(len(P) - 1), np.arange(m - 1), indexing='ij'); b = (i * m + j).ravel(); fw = MB(); fw.add(VV, np.stack([b, b + m, b + m + 1, b + 1], 1), UV, (1, 1, 1), CC); fw.build('waterfall', 'glow', dyn); tick('waterfall')

# ================= bamboo chutes, wireforms =================
def chute(P, r=.35, th=.05, a=1.62):
    P = P.copy(); T, Sd, U = frames(P); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(int(s[-1] / .07), 8); q = np.linspace(0, s[-1], n)
    P, Sd, U = [np.stack([np.interp(q, s, A[:, k]) for k in range(3)], 1) for A in (P, Sd, U)]; ph = (q / .92) % 1; node = np.exp(-((np.minimum(ph, 1 - ph) * .92) / .028) ** 2); k = 15; an = np.linspace(-a, a, k); c = P + U * r
    def shell(rad, flip, bump, dark):
        rr = rad + bump * node[:, None]; v = c[:, None] + rr[..., None] * (np.sin(an)[None, :, None] * Sd[:, None] - np.cos(an)[None, :, None] * U[:, None])
        i, j = np.meshgrid(np.arange(n - 1), np.arange(k - 1), indexing='ij'); b = (i * k + j).ravel(); f = np.stack([b, b + 1, b + k + 1, b + k], 1); f = f if flip else f[:, ::-1]
        uv = np.stack(np.broadcast_arrays(an[None] * .16, q[:, None] * .22), -1).reshape(-1, 2); cc = (1 - .5 * node[:, None, None] * dark) * np.ones((n, k, 3)) * np.array([1, .97, .9]); S['bamboo'].add(v.reshape(-1, 3), f, uv, cc.reshape(-1, 3)); return v
    vi = shell(r, True, -.008, .7); vo = shell(r + th, False, .022, 1.)
    for e in (0, k - 1): # rims
        rim = np.stack([vi[:, e], vo[:, e]], 1).reshape(-1, 3); b = np.arange(n - 1) * 2; S['bamboo'].add(rim, np.stack([b, b + 1, b + 3, b + 2], 1) if e else np.stack([b, b + 2, b + 3, b + 1], 1), np.stack([np.tile([0, .03], n), np.repeat(q * .22, 2)], 1), np.repeat((1.12 - .45 * node)[:, None] * [1, .95, .82], 2, 0))
    for e in (0, n - 1):
        v = np.stack([vi[e], vo[e]], 1).reshape(-1, 3); b = np.arange(k - 1) * 2; S['bamboo'].add(v, np.stack([b, b + 1, b + 3, b + 2], 1) if not e else np.stack([b, b + 2, b + 3, b + 1], 1), None, lhex('#d8b878'))
def wires(P, end_ring=True):
    T, Sd, U = frames(P); c = P + U * .24; g = lhex('#c9a24e'); rr = .272
    for a in (-1.62, -.66, .66, 1.62): tube(S['brass'], c + rr * (math.sin(a) * Sd - math.cos(a) * U), .026, 7, g)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    for q in np.arange(.15, s[-1], .85):
        i = int(np.searchsorted(s, q)); an = np.linspace(-1.75, 1.75, 15)[:, None]; tube(S['brass'], c[i] + (rr + .03) * (np.sin(an) * Sd[i] - np.cos(an) * U[i]), .02, 6, g)
    if end_ring:
        an = np.linspace(0, 2 * np.pi, 33)[:, None]
        for z, r2 in ((.02, .33), (.22, .35)): tube(S['brass'], P[-1] + np.array([0, 0, z]) + r2 * np.concatenate([np.cos(an), np.sin(an), 0 * an], 1), .024, 6, g)
def clear(x, y, top, own, i0, gap=.52): # would a post here run into any ramp, wireform or wall?
    if in_poly(np.array(x), np.array(y), PLAY) or abs(x) > 4.95: return False
    for k, Q in RAILS.items():
        for i in range(0, len(Q), 2):
            if k == own and abs(i - i0) < 14: continue
            if np.hypot(Q[i][0] - x, Q[i][1] - y) < gap and Q[i][2] - .15 < top: return False
    return True
def trestle(P, i, own): # two posts and a crossbar that sits just under the bamboo, never inside it
    T, Sd, U = frames(P); c = P[i] + U[i] * .35; t = T[i]; fl = math.hypot(t[0], t[1]); n = np.array([t[1], -t[0]]) / fl
    zb = c[2] - (.40 + .022 + .04 + .012) / fl; ends = []
    for sg in (-1, 1):
        x, y = c[:2] + n * sg * .5
        if not clear(x, y, zb + .07, own, i): continue
        z0 = gh(x, y) - .05
        if zb - z0 < .22: continue
        z = np.linspace(z0, zb + .07, 9); tube(S['bamboo'], np.stack([np.full(9, x), np.full(9, y), z], 1), .065 * (1 + .12 * (np.arange(9) % 3 == 1)), 10, (.95, .92, .75), uvs=.3); ends.append(sg)
    if not ends: return
    a, b_ = (-.6 if -1 in ends else -.12), (.6 if 1 in ends else .12); tube(S['bamboo'], [(*(c[:2] + n * a), zb), (*(c[:2] + n * b_), zb)], .04, 8, (.8, .75, .55))
def hanger(P, i, own, sg): # slim brass post beside a wireform, with an arm welded to its underside
    T, Sd, U = frames(P); t = T[i]; n = np.array([t[1], -t[0]]) / math.hypot(t[0], t[1]); z = P[i][2] - .075
    for s_ in (sg, -sg):
        x, y = P[i][:2] + n * s_ * .42
        if clear(x, y, z, own, i, .47): tube(S['brass'], [(x, y, gh(x, y) - .05), (x, y, z), (P[i][0], P[i][1], z)], .026, 6, lhex('#b8903e')); return
for k in ('left', 'right'):
    r_ = L['rails'][k]; P = RAILS[k]; cut = r_['split'] * 14; B = P[:cut + 1].copy(); chute(B); wires(P[cut - 2:])
    t = (P[2] - P[0]); t /= np.linalg.norm(t); ang = math.atan2(t[1], t[0]) - math.pi / 2
    bbox(S['steel'], (.86, .62, .02), P[0] + np.array([0, 0, .012]) + t * .12, rot(math.atan2(t[2], 1) * .5, 0, 0) @ rot(0, 0, 0) if False else rot(0, 0, ang), .006, lhex('#b9b4a8'))
    for sx in (-.3, .3): lathe(S['brass'], [(0, .05), (.035, .045), (.04, .02)], P[0] + rot(0, 0, ang) @ np.array([sx, -.08, 0]), 10, lhex('#c9a24e'))
    for i in range(24, cut, 16): trestle(P, i, k)
    for i in range(cut + 20, len(P) - 30, 24): hanger(P, i, k, 1 if i % 48 else -1)
P = RAILS['shooter']; chute(P[8:])
for i in range(26, len(P) - 4, 13): trestle(P, i, 'shooter')
tick('rails')

# ================= torii, bridges, lanterns =================
tx, ty = 2.3, 3.25
for sg in (-1, 1):
    x0 = tx + sg * .66; tube(S['red'], [(x0 + sg * .05, ty, .22), (x0, ty, 1.0), (x0 - sg * .04, ty, 1.86)], [.092, .086, .08], 18, RED); tube(S['black'], [(x0 + sg * .06, ty, -.02), (x0 + sg * .05, ty, .24)], [.12, .115], 18, INK); lathe(S['granite'], [(.2, 0), (.2, .06), (.16, .09), (0, .09)], (x0 + sg * .06, ty, 0), 16, lhex('#8b8880'))
bbox(S['red'], (1.86, .11, .15), (tx, ty, 1.38), bev=.015, c=RED); bbox(S['red'], (.13, .1, .3), (tx, ty, 1.62), bev=.012, c=RED); 
for sg in (-1, 1): bbox(S['red'], (.09, .16, .06), (tx + sg * .66, ty, 1.47), bev=.01, c=RED)
def arcbeam(mb, half, z, sag, w, h, c, n=22, over=0):
    x = np.linspace(-half, half, n); zc = z + sag * (np.abs(x) / half) ** 2.4; V = []
    for xx, zz in zip(x, zc): 
        ex = 1 + over * (abs(xx) / half) ** 3; V += [(tx + xx * 1.0, ty - w / 2 * ex, zz - h / 2), (tx + xx * 1.0, ty + w / 2 * ex, zz - h / 2), (tx + xx * 1.04, ty + w / 2 * ex, zz + h / 2), (tx + xx * 1.04, ty - w / 2 * ex, zz + h / 2)]
    V = np.array(V); F_ = []
    for i in range(n - 1):
        for j in range(4): a = i * 4 + j; b_ = i * 4 + (j + 1) % 4; F_.append((a, a + 4, b_ + 4, b_))
    F_ += [(0, 1, 2, 3), (n * 4 - 1, n * 4 - 2, n * 4 - 3, n * 4 - 4)]; F_ = np.array(F_); mb.add(V[F_.ravel()], np.arange(len(F_) * 4).reshape(-1, 4), None, c, smooth=False)
arcbeam(S['red'], 1.08, 1.86, .10, .17, .12, RED); arcbeam(S['black'], 1.2, 1.985, .15, .30, .10, INK, over=.15); arcbeam(S['black'], 1.22, 2.055, .16, .2, .05, INK * 1.3)

def bridge(b):
    bx, by, hf, dp, rise = b['x'], b['y'], b['half'], b['depth'], b['rise']; h0 = .57; dk = S['darkwood']; z = lambda x: h0 + rise * (1 - (x / hf) ** 2); W0 = lhex('#6b3f28')
    n = int(hf * 2 / .125); xs = np.linspace(-hf, hf, n)
    for i, x in enumerate(xs): bbox(dk, (.108, dp, .045), (bx + x, by, z(x) + .02), rot(0, math.atan(2 * rise * x / hf ** 2), 0), .008, W0 * R.uniform(.75, 1.15), seed=i)
    q = np.linspace(-hf, hf, 22)
    for sg in (-1, 1):
        y = by + sg * dp / 2
        for off, r_ in ((-.03, .045), (.27, .032), (.16, .02)): tube(dk, np.stack([bx + q, np.full(22, y), z(q) + off], 1), r_, 8, W0 * (.8 if off < 0 else 1.05))
        for x in np.linspace(-hf, hf, 7): bbox(dk, (.07, .07, .37), (bx + x, y, z(x) + .145), None, .01, W0 * .95); lathe(dk, [(.0, .09), (.03, .07), (.046, .03), (.03, 0), (.05, -.01)], (bx + x, y, z(x) + .34), 10, W0 * 1.1)
for b in L['bridges']: bridge(b)

def lantern(l):
    g = MB(); G = MB(); c = lhex('#8d8f8c'); c2 = lhex('#a3a49f'); s = l['r'] / .4
    for k in range(4):
        a = k * math.pi / 2 + .785; D = np.array([math.cos(a), math.sin(a), 0]); pts = [D * .33 + [0, 0, 0], D * .36 + [0, 0, .08], D * .30 + [0, 0, .2], D * .16 + [0, 0, .33]]; tube(g, catmull(pts, 5), np.interp(np.linspace(0, 1, 16), [0, .15, .5, 1], [.10, .085, .07, .11]), 9, c * .92)
    pr = [(0, .29), (.3, .29), (.37, .33), (.38, .40), (.32, .44), (.27, .45)]; lathe(g, pr, sides=6, c=c, flat=True, rz=.523)
    for k in range(6): a = k * math.pi / 3 + .523; bbox(g, (.06, .06, .42), (math.cos(a) * .235, math.sin(a) * .235, .65), rot(0, 0, a), .012, c)
    lathe(g, [(.262, .44), (.262, .475), (.2, .475)], sides=6, c=c, flat=True, rz=.523); lathe(g, [(.2, .82), (.262, .82), (.27, .87)], sides=6, c=c, flat=True, rz=.523)
    lathe(G, [(.215, .455), (.215, .84)], sides=6, c=(1, .78, .45), flat=True, rz=.523)
    # sweeping roof: radius bulges at the six corners which also lift
    prof = [(.18, .86), (.44, .855), (.475, .875), (.47, .915), (.35, .97), (.24, 1.04), (.15, 1.12), (.09, 1.17)]; sg = 48; a = np.linspace(0, 2 * np.pi, sg + 1); cor = (np.cos((a - .523) * 6) * .5 + .5) ** 2.2; V_ = []
    for i, (r_, h) in enumerate(prof): k = min(r_ / .47, 1); rr = r_ * (1 / np.cos(((a - .523 + math.pi / 6) % (math.pi / 3)) - math.pi / 6)) * .93; V_.append(np.stack([rr * np.cos(a), rr * np.sin(a), h + cor * .075 * k ** 3 + 0 * a], 1))
    V_ = np.vstack(V_); i, j = np.meshgrid(np.arange(len(prof) - 1), np.arange(sg), indexing='ij'); b = (i * (sg + 1) + j).ravel(); g.add(V_, np.stack([b, b + 1, b + sg + 2, b + sg + 1], 1), V_[:, :2], c2 * (1 + .12 * noise3(V_, 5, 2, 3)[:, None]))
    lathe(g, [(.09, 1.15), (.12, 1.18), (.11, 1.21), (.06, 1.23), (.09, 1.27), (.095, 1.32), (.06, 1.38), (.02, 1.45), (0, 1.46)], seg=16, c=c)
    for m_ in (g, G): m_.v = [v * s for v in m_.v]
    # green the shoulders
    for i in range(len(g.v)): up = ss(.0, 1., noise3(g.v[i], 2.2, 2, 6)) * .35; g.c[i][:, :3] = g.c[i][:, :3] * (1 - up[:, None]) + lhex('#6f7a45') * up[:, None]
    g.build('lantern_' + l['id'], 'granite', dyn, (0, 0, 0)).location = (l['x'], l['y'], 0); G.build('lantern_glow_' + l['id'], 'glow', dyn).location = (l['x'], l['y'], 0)
for l in L['lanterns']: lantern(l)
tick('structures')

# ================= waterwheel / shishi-odoshi =================
w = L['wheel']; g = MB(); r_ = w['r']; hw = w['w'] / 2; B1 = lhex('#a9793f'); an = np.linspace(0, 2 * np.pi, 37)
for sx in (-hw, hw):
    for rr, th in ((r_ * .93, .035), (r_ * .62, .022)): tube(g, np.stack([np.full(37, sx), rr * np.cos(an), rr * np.sin(an)], 1), th, 7, B1, False)
    for k in range(8): a = k * math.pi / 4; bbox(g, (.035, r_ * .9, .05), (sx, math.cos(a) * r_ * .45, math.sin(a) * r_ * .45), rot(a, 0, 0), .006, B1 * .85)
for k in range(14): a = k * 2 * math.pi / 14; bbox(g, (hw * 2 + .06, .27, .028), (0, math.cos(a) * r_ * .86, math.sin(a) * r_ * .86), rot(a + .28, 0, 0), .005, B1 * R.uniform(.8, 1.1), seed=k)
tube(g, [(-hw - .1, 0, 0), (hw + .1, 0, 0)], .06, 12, lhex('#6b4526')); g.build('wheel', 'cypress', dyn).location = (w['x'], w['y'], w['h']) # hangs just high enough for the ball to roll underneath
sx, sy = 4.3, 4.15; sz = gh(sx, sy); g = MB(); q = np.linspace(-.42, .62, 14); tube(g, np.stack([-q, 0 * q, 0 * q], 1), .085 + .012 * (np.arange(14) % 5 == 2), 14, (1, .97, .8), uvs=.3); g.build('shishi', 'bamboo', dyn).location = (sx, sy, sz + .5)
for sg in (-1, 1): tube(S['bamboo'], [(sx, sy + sg * .14, sz - .1), (sx, sy + sg * .14, sz + .62)], .035, 9, (.9, .85, .6))
tube(S['bamboo'], [(sx - .25 + 1.0, sy + .05, sz + 1.35), (sx - .35, sy, sz + 1.02)], .055, 10, (1, .95, .75)); lathe(S['granite'], [(.0, .12), (.2, .12), (.26, .2), (.32, .18), (.34, 0), (.3, -.05)], (sx - .68, sy, sz), 20, lhex('#77786f'))

# ================= slings, guides, targets, flippers =================
def slab(outline, z0, z1, seed, mb=S['rock']):
    o = np.array(outline, float); c = o.mean(0); q = []
    if np.sum(o[:, 0] * np.roll(o[:, 1], -1) - o[:, 1] * np.roll(o[:, 0], -1)) < 0: o = o[::-1]
    for a, b in zip(o, np.roll(o, -1, 0)): # rounded & subdivided outline, pushed out
        for t in np.linspace(0, 1, 14, endpoint=False): q.append(a + (b - a) * t)
    q = np.array(q); 
    for _ in range(3): q = (np.roll(q, 1, 0) + 2 * q + np.roll(q, -1, 0)) / 4
    d_ = q - c; q = c + d_ * (1 + .2 / np.linalg.norm(d_, axis=1, keepdims=True)); m = len(q); rings = [(1., z0), (1.02, z0 + .05), (1.0, z1 - .05), (.95, z1)] + [(k, z1 + .05 * (1 - k)) for k in (.8, .62, .44, .26, .1)]
    V = np.vstack([np.concatenate([c + (q - c) * k, np.full((m, 1), z)], 1) for k, z in rings] + [np.append(c, z1 + .05)[None]]); V += (noise3(V, 2.4, 3, seed)[:, None] * np.array([.04, .04, .05]))
    F_ = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(len(rings) - 1) for j in range(m)]; e = (len(rings) - 1) * m; t = ss(-.05, .55, noise3(V, 1.7, 3, seed + 2))[:, None] * (V[:, 2:3] > z0 + .07)
    col = lhex('#8b887e') * (1 + .25 * noise3(V, 4, 2, seed)[:, None]) * (1 - t) + lhex('#5f7026') * t; mb.add(V, F_, V[:, :2], np.clip(col, 0, 1)); mb.add(V[e:], [(j, (j + 1) % m, m) for j in range(m)], V[e:, :2], np.clip(col[e:], 0, 1))
    return V
def mossball(p, r, seed): v, f_ = ico(3); v2 = v * (1 + .2 * noise3(v, 1.5, 2, seed)[:, None]) * np.array([r, r * .85, r * .5]); S['moss'].add(v2 + np.asarray(p), f_, v2[:, :2] * .5 + seed, (.8, .85, .7), 1.)
def post(p, h=.34, c=RED): lathe(S['red'], [(.10, 0), (.10, .03), (.075, .05), (.075, .13), (.095, .15), (.095, h - .12), (.075, h - .1), (.075, h - .02), (.1, h)], (p[0], p[1], 0), 16, c)
def screw(p, z): lathe(S['brass'], [(.075, 0), (.075, .02), (.06, .04), (.055, .04), (.05, .07), (.02, .09), (0, .092)], (p[0], p[1], z), 14, lhex('#d2ab55'))
for k, s_ in enumerate(L['slings']):
    p = s_['pts']; slab(p, .34, .47, 31 + k); c = np.mean(p, 0)
    for q in p: post(q); screw(np.array(q) + (c - q) * .12, .5)
    for z in (.17, .25): # rubber ring hugging the posts
        out = []; 
        for i in range(3):
            a, b, e = np.array(p[i - 1]), np.array(p[i]), np.array(p[(i + 1) % 3]); w0 = 1 if np.cross(b - a, e - b) > 0 else -1; n1 = np.array([(b - a)[1], -(b - a)[0]]) * w0; n2 = np.array([(e - b)[1], -(e - b)[0]]) * w0; a1 = math.atan2(n1[1], n1[0]); a2 = math.atan2(n2[1], n2[0]); da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
            out += [(*(b + .105 * np.array([math.cos(a1 + da * t), math.sin(a1 + da * t)])), z) for t in np.linspace(0, 1, 7)]
        tube(S['rubber'], np.array(out + out[:1]), .036, 8, lhex('#f0ece2'), False)
    rock(S['rock'], (c[0] - .12 * (1 if k else -1) * 0 , c[1] + .1, .62), (.27, .3, .3), 61 + k, 4, .75, .2, .5, lhex('#85857e'), mossy=.35); mossball((p[0][0] * .75 + c[0] * .25, p[0][1] - .35, .5), .16, 3 + k); mossball((p[2][0] * .7 + c[0] * .3, p[2][1] + .16, .5), .15, 5 + k)
for k, g_ in enumerate(L['guides']):
    P = np.array(g_['pts'], float); ext = P.copy(); P = catmull(P, 1) if False else np.vstack([np.linspace(P[0], P[1], 16)[:-1], np.linspace(P[1], P[2], 18)]); 
    for _ in range(2): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    T_ = np.gradient(P, axis=0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True); N_ = np.stack([-T_[:, 1], T_[:, 0]], 1); wd = .19; V = []; sec = [(-1, .30), (-1.06, .36), (-.95, .43), (-.5, .47), (0, .49), (.5, .47), (.95, .43), (1.06, .36), (1, .30)]
    for i, (p, n_) in enumerate(zip(P, N_)):
        e = .55 + .45 * min(1, min(i, len(P) - 1 - i) / 2)
        V += [np.append(p + n_ * wd * a * e, z) for a, z in sec]
    V = np.array(V); V += noise3(V, 2.6, 3, 40 + k)[:, None] * np.array([.03, .03, .05]); m = len(sec); F_ = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(len(P) - 1) for j in range(m - 1)]; F_ = [f_[::-1] for f_ in F_]; F_ += [(i * m, (i + 1) * m, (i + 1) * m + m - 1, i * m + m - 1)[::-1] for i in range(len(P) - 1)]
    t = ss(-.2, .5, noise3(V, 1.6, 3, 44 + k))[:, None] * (V[:, 2:3] > .36); col = lhex('#8b887e') * (1 + .25 * noise3(V, 4, 2, k)[:, None]) * (1 - t) + lhex('#5f7026') * t; S['rock'].add(V, F_, V[:, :2], np.clip(col, 0, 1))
    for e in (0, len(P) - 1): S['rock'].add(np.vstack([V[e * m:(e + 1) * m], V[e * m:(e + 1) * m].mean(0)]), [((j, (j + 1) % m, m) if e else ((j + 1) % m, j, m)) for j in range(m)], None, lhex('#77756b'))
    tube(S['brass'], np.c_[P, np.full(len(P), .15)], .05, 8, lhex('#cfa850'))
    for i in (0, 15, len(P) - 1): lathe(S['brass'], [(.06, 0), (.06, .3)], (*P[i], 0), 12, lhex('#b98f3d'))
    for i in (1, 15, len(P) - 3): screw(P[i], .47)
    mossball((*P[8], .46), .15, 9 + k); mossball((*P[24], .46), .14, 11 + k); rock(S['rock'], (*P[19], .5), .13, 70 + k, 3, .7, .15, .3, lhex('#8f8d85'))

# the stones that narrow the gutter mouths, and the bamboo pipe at the foot of each gutter that tips a lost ball back up (no draws from R here: the planting depends on their order)
for k, q in enumerate(L['stones']): rock(S['rock'], (q['x'], q['y'], .16), (q['r'] * 1.12, q['r'] * 1.12, .34), 90 + k, 4, .8, .12, .35, lhex('#85857e'), mossy=.3, rz=.4 + k); mossball((q['x'], q['y'], .42), .15, 15 + k)
for k in L['kickers']:
    x, y, z = k['x'], k['y'] - .94, gh(k['x'], k['y'] - .94); g = MB(); q = np.linspace(-.36, .75, 15); tube(g, np.stack([0 * q, q, 0 * q], 1), .105 + .014 * (np.arange(15) % 5 == 2), 16, (1, .97, .8), uvs=.3); g.build('kicker_' + k['id'], 'bamboo', dyn).location = (x, y, .6)
    for sg in (-1, 1): tube(S['bamboo'], [(x + sg * .16, y, z - .05), (x + sg * .16, y, .72)], .035, 9, (.9, .85, .6))
    tube(S['bamboo'], [(x - .2, y, .6), (x + .2, y, .6)], .022, 8, (.6, .5, .32))

font = None
for fp in ('/run/host/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc', '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc', '/run/host/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'):
    if os.path.exists(fp): font = bpy.data.fonts.load(fp); break
print('kanji font', font and font.filepath)
def glyph(ch, size):
    cu = bpy.data.curves.new('k', 'FONT'); cu.body = ch; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .008; cu.resolution_u = 3
    if font: cu.font = font
    o = bpy.data.objects.new('k', cu); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
    v = np.array([q.co[:] for q in me.vertices]); f_ = np.array([t.vertices[:] for t in me.loop_triangles]); bpy.data.objects.remove(o); v[:, :2] -= (v[:, :2].max(0) + v[:, :2].min(0)) / 2; return v, f_
for b in L['banks']:
    a, e = np.array(b['from']), np.array(b['to']); d_ = e - a; ln = np.linalg.norm(d_); d_ /= ln; nrm = np.array([d_[1], -d_[0]]) * (1 if b['id'] == 'L' else -1); mid = (a + e) / 2; yaw = math.atan2(-nrm[0] * -1, -nrm[1]) if False else math.atan2(nrm[1], nrm[0]) + math.pi / 2
    RR = rot(0, 0, yaw); back = -nrm * .2; bbox(S['darkwood'], (ln + .16, .14, .5), (*(mid + back), .25), RR, .02, lhex('#4a2b1a')); bbox(S['darkwood'], (ln + .2, .3, .06), (*(mid + back * .7), .53), RR, .015, lhex('#5a3722'))
    for sg in (-1, 1): bbox(S['darkwood'], (.07, .2, .52), (*(mid + d_ * sg * (ln / 2 + .05) - nrm * .09), .26), RR, .015, lhex('#5a3722'))
    pit = ln / b['n']
    for i in range(b['n']):
        k = i if b['id'] == 'L' else b['n'] - 1 - i; g = MB(); bbox(g, (pit - .055, .075, .44), (0, .04, .22), None, .025, lhex('#e2c493') * 1.0, uvs=.8, seed=i); v, f_ = glyph(b['kanji'][k], .30); v = np.stack([v[:, 0], -v[:, 2] - .002, v[:, 1] + .225], 1); g.add(v, f_, None, lhex('#1d120c'), smooth=False)
        o = g.build(f"tile_{b['id']}_{i}", 'tile', dyn); p = a + d_ * pit * (i + .5); o.location = (p[0], p[1], 0); o.rotation_euler = (0, 0, yaw)
    for i in range(int(ln / .3) + 1): p = a + d_ * i * .3 - nrm * .42; z = gh(*p); mossball((*p, max(z, .32) + .05), R.uniform(.18, .25), 20 + i)

fl = L['flippers'][0]; r0, r1, ln = fl['r0'], fl['r1'], fl['len']; al = math.acos((r0 - r1) / ln)
def drop(g_, a0, z0, z1, bev, c, seg=14):
    o = [(a0 + r0) * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(al, 2 * math.pi - al, seg * 2)] + [np.array([ln, 0]) + (a0 + r1) * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(-al, al, seg)]; o = np.array(o); m = len(o)
    def inset(d_): return np.array([(a0 + r0 - d_) * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(al, 2 * math.pi - al, seg * 2)] + [np.array([ln, 0]) + (a0 + r1 - d_) * np.array([math.cos(t), math.sin(t)]) for t in np.linspace(-al, al, seg)])
    rg = [(o, z0), (o, z1 - bev), (inset(bev * .3), z1 - bev * .3), (inset(bev), z1)]; V = np.vstack([np.c_[q, np.full(m, z)] for q, z in rg] + [[[ln * .4, 0, z1]]]); F_ = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(3) for j in range(m)]; uv = np.stack([V[:, 1] * .4 + .3, V[:, 0] * .3], 1); g_.add(V, F_, uv, c)
    F2 = [(j, (j + 1) % m, m) for j in range(m)]; g_.add(V[3 * m:], F2, uv[3 * m:], c)
for f_ in L['flippers']:
    g = MB(); drop(g, 0, .07, .38, .03, lhex('#141210')); drop(g, .012, .16, .30, .02, lhex('#201c19')); gb = MB(); drop(gb, -.035, .36, .47, .035, (1, .97, .88))
    for x in (.35, .62): tube(gb, [(x, -.16, .468), (x, .16, .468)], .008, 6, (.55, .45, .3))
    gc = MB(); lathe(gc, [(.13, .45), (.13, .485), (.115, .5), (.09, .5), (.085, .485), (.05, .485), (.04, .51), (0, .515)], (0, 0, 0), 22, lhex('#d2ab55')); lathe(gc, [(.07, -.02), (.07, .1)], (0, 0, 0), 12, lhex('#8a8a88'))
    o = g.build('flipper_' + f_['id'], 'black', dyn); o2 = gb.build('flipper_top_' + f_['id'], 'bamboo', dyn); o3 = gc.build('flipper_cap_' + f_['id'], 'brass', dyn); o2.parent = o; o3.parent = o; o.location = (f_['x'], f_['y'], 0); o.rotation_euler = (0, 0, math.radians(f_['rest']))
tick('playfield parts')

# ================= drain, lane, plunger, cabinet =================
# the drain is a whirlpool drawn in the water (src/water.js), so nothing is modelled here
BR = lhex('#c9a24e')
for k in ('apronL', 'apronR'): a, b = W[k]; tube(S['brass'], [(*a, .13), (*b, .13)], .045, 10, BR); [lathe(S['brass'], [(.05, 0), (.05, .12)], (*(np.array(a) * (1 - t) + np.array(b) * t), 0), 10, BR * .8) for t in (.02, .33, .66, .98)]
wn = S['walnut']; c1 = (1, 1, 1)
bbox(wn, (.3, 4.45, .62), (-4.85, -5.55, .28), None, .04, c1); bbox(wn, (.12, 6.4, .62), (4.05, -6.75, .28), None, .03, c1); bbox(wn, (.09, 4.6, .5), (4.97, -7.7, .24), None, .02, c1)
bbox(wn, (.86, 4.5, .06), (4.53, -7.75, -.02), None, .01, (.9, .85, .8)); tube(S['brass'], [(4.36, -9.0, .03), (4.36, -5.4, .03)], .03, 8, BR); tube(S['brass'], [(4.70, -9.0, .03), (4.70, -5.4, .03)], .03, 8, BR)
bbox(S['brass'], (.88, .12, .5), (4.53, -8.62, .22), None, .02, BR); bbox(S['brass'], (.12, 1.3, .16), (4.17, -9.25, .3), None, .02, BR); bbox(S['brass'], (.12, 1.3, .16), (4.9, -9.25, .3), None, .02, BR); bbox(S['brass'], (.88, .12, .5), (4.53, -9.9, .22), None, .02, BR)
g = MB(); tube(g, [(0, -2.2, .24), (0, .0, .24)], .055, 14, lhex('#d8d4c8')); lathe(g, [(0, 0), (.13, .0), (.15, -.04), (.15, -.12), (.06, -.16)], (0, 0, .24), 18, lhex('#2a2624'), R=rot(-math.pi / 2)); o = g.build('plunger', 'steel', dyn); o.location = (4.53, -6.86, 0)
a = np.linspace(0, 2 * np.pi * 13, 13 * 14); g = MB(); tube(g, np.stack([.115 * np.cos(a), a / a[-1] - 1, .115 * np.sin(a)], 1), .022, 6, lhex('#c9c5b8')); g.build('spring', 'steel', dyn).location = (4.53, -8.7, .24)
def wedge(x0, x1, y0, y1, zb, z0, z1, c=(1, 1, 1)):
    V = np.array([(x0, y0, zb), (x1, y0, zb), (x1, y1, zb), (x0, y1, zb), (x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)], float); F_ = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    for f_ in F_: # subdivide long faces for baking
        q = V[list(f_)]; e1, e2 = np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[3] - q[0]); n1, n2 = max(1, int(e1 / .3)), max(1, int(e2 / .3)); u_, v_ = np.meshgrid(np.linspace(0, 1, n1 + 1), np.linspace(0, 1, n2 + 1)); u_, v_ = u_.ravel()[:, None], v_.ravel()[:, None]
        P_ = (q[0] * (1 - u_) + q[1] * u_) * (1 - v_) + (q[3] * (1 - u_) + q[2] * u_) * v_; uv = np.c_[u_ * e1, v_ * e2] * .22; uv = uv[:, ::-1] if e1 > e2 else uv; i, j = np.meshgrid(np.arange(n2), np.arange(n1), indexing='ij'); b = (i * (n1 + 1) + j).ravel(); wn.add(P_, np.stack([b, b + 1, b + n1 + 2, b + n1 + 1], 1), uv + R.uniform(0, 1), c, smooth=False)
wedge(-5.42, -5.0, -10.6, 10.4, -1.4, 1.15, 2.5); wedge(5.0, 5.42, -10.6, 10.4, -1.4, 1.15, 2.5); wedge(-5.9, 5.9, -11.5, -10.0, -1.4, .42, .42)
for sg in (-1, 1): tube(S['brass'], [(sg * 5.02, -10.0, 1.17), (sg * 5.02, 10.0, 2.46)], .028, 8, BR)
bbox(S['brass'], (10.0, .05, .05), (0, -10.0, .40), None, .01, BR)
# backbox (leans toward the player)
yb = 10.55; bz = 2.75; bw, bh = 6.1, 4.3; tilt = rot(-.10); O = np.array([0, yb, bz]); fr = lambda p: O + tilt @ np.array(p)
for sg in (-1, 1): bbox(wn, (.42, 1.0, bh + .7), fr((sg * (bw - .1), .4, bh / 2)), tilt, .05, c1, uvs=.3)
for z in (-.12, bh + .14): bbox(wn, (bw * 2 + .2, 1.0, .42), fr((0, .4, z)), tilt, .05, c1, uvs=.3)
for sx_ in (-1, 1):
    for z in (-.12, bh + .14):
        for q in ((.62, .03, .16, .1, 0), (.16, .03, .62, 0, .0)): bbox(S['brass'], q[:3], fr((sx_ * (bw + .02 - (.22 if q[0] > .3 else 0)), -.12, z + (0 if q[0] > .3 else (.22 if z < 1 else -.22)))), tilt, .01, BR)
bbox(S['black'], (10.6, .9, .35), (0, 10.3, 2.62), None, .03, INK)
def panel(name, w_, h_, pos, Rm, nx=1): g = MB(); g.add(np.array([(-w_ / 2, 0, 0), (w_ / 2, 0, 0), (w_ / 2, 0, h_), (-w_ / 2, 0, h_)]) @ Rm.T + pos, [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)]); return g.build(name, 'glow', dyn)
panel('backglass', bw * 2 - .55, bh, fr((0, -.02, .02)), tilt); panel('mural', 10, 3.0, np.array([0, 9.97, -.1]), np.eye(3)); tick('cabinet')

# ================= planting =================
B_, Lf, Pt = S['bark'], S['leaf'], S['petal']
bonsai(B_, Lf, (-3.95, 8.75, gh(-3.95, 8.75)), 1.12, 3, (-.35, 0), 9); bonsai(B_, Lf, (3.85, 8.6, gh(3.85, 8.6)), 1.12, 5, (.5, 0), 9); bonsai(B_, Lf, (-4.15, -9.1, 0.02), .46, 8, (.5, 0), 6)
cherry(B_, Pt, Lf, (-4.35, 4.3, gh(-4.35, 4.3)), 1.25, 2, [(.12, .1, 1), (-.1, -.2, .9)], 620); cherry(B_, Pt, Lf, (1.95, 9.3, gh(1.95, 9.3)), 1.55, 6, [(.05, 0, 1), (.5, 0, .9)], 760); cherry(B_, Pt, Lf, (-2.4, 9.2, gh(-2.4, 9.2)), 1.3, 9, [(-.3, 0, 1)], 420)
def plant(fn, x, y, *a, lift=0., rr=.3, **k):
    if any(abs(x - k['x']) < .4 and -1.6 < y - k['y'] < -.3 for k in L['kickers']): return # room for the bamboo pipes
    z = gh(x, y) + lift
    if rail_clear((x, y, z + .15), rr): fn(Lf, (x, y, z), *a, **k)
for i, (x, y, s, az) in enumerate([(-4.3, 7.0, .95, 0), (4.35, 6.6, 1., 3.1), (4.45, 5.4, .8, 3.1), (4.55, 3.0, .8, 3.3), (4.6, 2.2, .7, 3.3), (-4.5, 5.7, .8, 0), (1.45, 6.35, .8, -1.5), (1.15, 5.45, .6, -1.2), (-4.65, 2.3, .55, -.5), (-1.75, 5.35, .5, -1.5), (3.6, 7.2, .8, 3), (-3.3, 8.2, .8, -1), (-3.2, -9.45, .62, 1.4), (-2.6, 8.5, .8, -1.4), (3.65, 1.2, .5, 3), (-4.7, -2.4, .5, 0), (4.3, -2.3, .4, 2)]): plant(fern, x, y, s, i, 12, rr=.18 * s)
fern(Lf, (.75, 8.95, 3.2), .9, 71, 12, -1., 4); fern(Lf, (-1.6, 8.9, 2.3), .8, 72, 12, -2., 4); fern(Lf, (.95, 7.2, 1.55), .55, 73, 9, -.6, 3); fern(Lf, (.8, 5.75, .9), .6, 74, 10, -.8, 3.5); fern(Lf, (-1.35, 5.75, .85), .5, 75, 9, -2.2, 3)
for i in range(150):
    x, y = R.uniform(-4.85, 4.85), R.uniform(-9.7, 9.5)
    if in_poly(np.array(x), np.array(y), PLAY) or poly_dist(np.array(x), np.array(y), PLAY, True) < .32 or (x > 3.8 and y < -4.9) or (x < -4.5 and -8 < y < -3.5) or (abs(x + .35) < 1.2 and y > 5): continue
    low = y < -7; s = R.uniform(.35, .6) * (.65 if low else 1); f_ = R.choice([0, 0, 1, 2]); cols = [('#2f5a1f', '#86ad43'), ('#41661f', '#b2c558'), ('#27512c', '#6aa060')][R.integers(3)]
    if f_ < 2: plant(leafy, x, y, s, i, int(170 * s), cols, .10 if f_ else .07, rr=s * .5)
    else: plant(grass, x, y, s * .8, i, 26, rr=.2)
for i in range(46): # blossoms scattered on moss
    x, y = R.uniform(-4.8, 4.8), R.uniform(-3, 8)
    if in_poly(np.array(x), np.array(y), PLAY) or abs(x + .35) < 1.4 and y > 5: continue
    q = R.normal(0, .09, (5, 3)) * [1, 1, .2] + [x, y, gh(x, y) + .1]; blossom(Pt, q, R.normal(0, .4, (5, 3)) + [0, 0, 1], .06, R, ('#f3b2c6', '#ffeef3'))
tick('plants')
# lotus: one node each with an "open" shape key
Vc, Fc, Cc = lotus_geo(0.); Vo, _, _ = lotus_geo(1.)
FUZZ = .10  # moss pile height in the game: flowers and pads sit on top of it
lot = [(-3.65, -1.95, .8), (1.15, -3.15, 1.), (3.8, -.75, .95), (-4.7, -2.65, .75), (-1.55, -5.3, .75), (3.75, .55, .85), (.95, 1.35, .75), (-1.75, 1.2, .6)]
for i, (x, y, s) in enumerate(lot):
    g = MB(); g.add(Vc, Fc, None, Cc, .1); o = g.build(f'lotus_{i}', 'petal', dyn); o.shape_key_add(name='Basis'); k = o.shape_key_add(name='open'); co = np.zeros(len(o.data.vertices) * 3, np.float32); k.data.foreach_set('co', Vo.astype(np.float32).ravel()); rg = [(0, 0)] + [(math.cos(t) * r * s, math.sin(t) * r * s) for r in (.2, .38) for t in np.arange(0, 6.2, .5)]; z = max(max(gh(x + a, y + c) + (0 if in_poly(np.array(x + a), np.array(y + c), PLAY) else FUZZ) for a, c in rg), .02) if not in_poly(np.array(x), np.array(y), PLAY) else max(gh(x, y), .02); o.location = (x, y, z + .03); o.scale = (s,) * 3; o.rotation_euler = (0, 0, i * 1.3)
    for q in range(3 if s > .7 else 2): # lily pads
        a = q * 2.1 + i; pr = .15 * s + .05; c_ = np.array([x + math.cos(a) * .27 * s, y + math.sin(a) * .27 * s, z + .025 + q * .008]); an = np.linspace(.25, 6.03, 22); V = np.vstack([[c_], np.c_[c_[0] + pr * np.cos(an + a), c_[1] + pr * np.sin(an + a), np.full(22, c_[2] + .012)]]); Lf.add(V, [(0, j, j + 1) for j in range(1, 22)], None, lhex('#4d7a35') * R.uniform(.8, 1.2), .03, smooth=False)

# ================= finish =================
g = MB(); g.add([(-5, -10, 0), (5, -10, 0), (5, 10, 0), (-5, 10, 0)], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)]); g.build('playfield', 'soil', sta)
for k, mb in S.items(): mb.build('static_' + k, k, sta)
tot = 0
for o in bpy.data.objects:
    if o.type == 'MESH': n = len(o.data.polygons); tot += n; (n > 6000) and print('  %-22s %7d tris' % (o.name, n))
print('TOTAL', tot, 'tris')
json.dump({k: {'pts': np.round(v, 4).tolist(), 'split': L['rails'][k]['split'] * 14} for k, v in RAILS.items()}, open(os.path.join(ROOT, 'src', 'rails.json'), 'w'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'zenball.blend'), compress=True); tick('saved')
