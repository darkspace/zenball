"""Trees, ferns, flowers – every leaf is real geometry (no alpha cards), sway weight in vertex alpha."""
from lib import *

def curve_pts(p0, p1, bend, n=10, seed=0, wob=.06):
    r = np.random.default_rng(seed); t = np.linspace(0, 1, n)[:, None]; p0 = np.array(p0, float); p1 = np.array(p1, float)
    m = (p0 + p1) / 2 + np.array(bend); p = (1 - t) ** 2 * p0 + 2 * t * (1 - t) * m + t ** 2 * p1
    w = r.normal(0, wob, (n, 3)); w[0] = w[-1] = 0; return p + w * np.linalg.norm(p1 - p0)

def needle_pad(leaf, pos, R, rng, dens=1., H=.42, col=('#2c4a1e', '#7fa03c')):
    """cloud-pruned pine pad: hundreds of needle tufts on a flattened dome"""
    pos = np.asarray(pos); n = int(230 * dens * (R / .5) ** 2); a = rng.uniform(0, 6.283, n); q = np.sqrt(rng.uniform(0, 1, n))
    lump = 1 + .12 * np.sin(a * 3 + pos[0] * 9) + .08 * np.sin(a * 5 + pos[1] * 7)
    x = q * np.cos(a) * R * lump; y = q * np.sin(a) * R * .82 * lump; z = np.sqrt(np.maximum(1 - q ** 2, 0)) * R * H * rng.uniform(.8, 1.08, n)
    c0, c1 = lhex(col[0]), lhex(col[1]); nn = 13
    base = np.repeat(np.stack([x, y, z], 1), nn, 0); up = base / (np.array([R, R, R * H]) ** 2) ; up /= np.linalg.norm(up, axis=1, keepdims=True) + 1e-6
    d = up * 1.0 + np.array([0, 0, .55]) + rng.normal(0, .62, base.shape); d /= np.linalg.norm(d, axis=1, keepdims=True); d[:, 2] = np.where(d[:, 2] < -.15, -d[:, 2], d[:, 2])
    ln = rng.uniform(.085, .15, len(base))[:, None] * (R / .5) ** .35; side = np.cross(d, rng.normal(size=d.shape)); side /= np.linalg.norm(side, axis=1, keepdims=True); w = .0085
    v = np.stack([base - side * w, base + side * w, base + d * ln], 1).reshape(-1, 3) + pos
    sh = np.clip(.25 + .75 * base[:, 2] / (R * H), .1, 1)[:, None] * rng.uniform(.7, 1.15, (len(base), 1)); ct = c0 * (1 - sh) + c1 * sh
    c = np.stack([ct * .45, ct * .45, ct * 1.15], 1).reshape(-1, 3)
    leaf.add(v, np.arange(len(v)).reshape(-1, 3), None, np.clip(c, 0, 1), np.tile([.25, .25, .4], len(base)), smooth=False)
    vv, f = ico(2); leaf.add(vv * np.array([R * .86, R * .7, R * H * .72]) + pos, f, None, c0 * .55, .2)

def bonsai(bark, leaf, pos, s=1., seed=0, lean=(.5, 0), pads=8):
    r = np.random.default_rng(seed); pos = np.array(pos, float); H = 1.9 * s; n = 16; t = np.linspace(0, 1, n)
    x = pos[0] + lean[0] * s * (np.sin(t * 5.2) * .42 + t * .5); y = pos[1] + lean[1] * s * t + .16 * s * np.sin(t * 4 + 1); z = pos[2] - .1 + t * H
    T = np.stack([x, y, z], 1); c = lhex('#5b4030') * (1 + .25 * noise3(T, 3, 2, seed)[:, None]); tube(bark, T, .19 * s * (1 - t) ** .75 + .035 * s, 10, c, uvs=.6)
    for k in range(6):  # root flare
        a = k * 1.05 + r.uniform(0, .5); e = pos + np.array([math.cos(a) * .42 * s, math.sin(a) * .36 * s, -.06]); tube(bark, curve_pts(pos + [0, 0, .28 * s], e, (0, 0, -.04 * s), 6, seed + k), np.linspace(.09, .025, 6) * s, 6, lhex('#523828'))
    for k in range(pads):
        f = .34 + .66 * k / (pads - 1); i = int(f * (n - 1)); a = k * 2.4 + seed; reach = (1.05 - .62 * f) * s * r.uniform(.8, 1.1)
        e = T[i] + np.array([math.cos(a) * reach, math.sin(a) * reach * .7, r.uniform(.02, .2) * s]) if k < pads - 1 else T[-1] + [0, 0, .02]
        if k < pads - 1: tube(bark, curve_pts(T[i], e, (0, 0, .1 * s), 8, seed + k * 7, .05), np.linspace(.07, .025, 8) * s, 6, lhex('#58402f'))
        needle_pad(leaf, e, (.60 - .2 * f) * s * r.uniform(.88, 1.15), r)

def blossom(petal, p, nrm, R, rng, pal):
    n = len(p); nrm = nrm / (np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-6); a = np.cross(nrm, rng.normal(size=nrm.shape)); a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(nrm, a)
    c0, c1 = lhex(pal[0]), lhex(pal[1]); R = R * rng.uniform(.75, 1.2, n)[:, None]; tone = rng.uniform(.0, 1, (n, 1)); V = []; C = []
    for k in range(5):
        th = k * 1.2566; d = a * math.cos(th) + b * math.sin(th); s = -a * math.sin(th) + b * math.cos(th)
        q = [p, p + (d * .55 + s * .42 + nrm * .16) * R, p + (d * 1.0 + s * .12 + nrm * .32) * R, p + (d * 1.0 - s * .12 + nrm * .32) * R, p + (d * .55 - s * .42 + nrm * .16) * R]
        for u, w in ((0, 1), (0, 2), (0, 3)):
            for m in (0, w, w + 1): V.append(q[m]); C.append((c0 * (1 - tone) + c1 * tone) * (.62 if m == 0 else 1.) * (np.array([1, .72, .78]) if m == 0 else 1))
    V = np.stack(V, 1).reshape(-1, 3); C = np.stack(C, 1).reshape(-1, 3); petal.add(V, np.arange(len(V)).reshape(-1, 3), None, np.clip(C, 0, 1), .5, smooth=False)

def cherry(bark, petal, leaf, pos, s=1., seed=0, dirs=None, n_fl=420, pal=('#f2a3b8', '#fde3ea'), fs=None, spread=.075):
    r = np.random.default_rng(seed); pos = np.array(pos, float); tips = []
    def br(p, d, ln, rad, dep):
        d = d / np.linalg.norm(d); e = p + d * ln; P = curve_pts(p, e, r.normal(0, .12, 3) * ln, 7, r.integers(1e6), .035)
        tube(bark, P, np.linspace(rad, rad * .55, 7), 6 if dep > 1 else 9, lhex('#3f2b25'), cap=dep > 2)
        if dep >= 2: tips.extend(P[2:])
        if dep < 4:
            for k in range(3 if dep < 2 else 2):
                nd = d + r.normal(0, .62, 3) * np.array([1, .8, .6]) + np.array([0, 0, .12]); br(P[-1 - (k % 3)], nd, ln * r.uniform(.6, .8), rad * .55, dep + 1)
    for d in (dirs or [(0, 0, 1)]): br(pos, np.array(d, float), .62 * s, .075 * s, 0)
    tips = np.array(tips); tips = tips[tips[:, 2] > pos[2] + .22 * s]; i = r.integers(0, len(tips), n_fl); off = r.normal(0, spread * s, (n_fl, 3)); blossom(petal, tips[i] + off, off + [0, 0, .05], fs or .075 * s ** .5, r, pal)

def fern(leaf, pos, s=1., seed=0, n=11, az=None, spread=6.283):
    r = np.random.default_rng(seed); pos = np.array(pos, float); c0, c1 = lhex('#35601f'), lhex('#8fb646'); a0 = r.uniform(0, 6.28) if az is None else az - spread / 2
    for k in range(n):
        a = a0 + spread * (k + r.uniform(-.3, .3)) / n; ln = s * r.uniform(.7, 1.1); m = 17; t = np.linspace(0, 1, m); up = r.uniform(.55, .95)
        rr = ln * (t * .92); zz = ln * (up * t * 1.35 - 1.12 * t ** 2.1); D = np.array([math.cos(a), math.sin(a)]); S = np.array([-D[1], D[0], 0])
        P = np.stack([pos[0] + rr * D[0], pos[1] + rr * D[1], pos[2] + zz], 1); tan = np.gradient(P, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True); nr = np.cross(S, tan); nr *= np.sign(nr[:, 2:3] + 1e-6)
        tube(leaf, P, np.linspace(.012, .003, m) * s, 4, c0 * .8, False, sway=t * .6); tone = r.uniform(.55, 1)
        V = []; F = []; C = []; SW = []
        for i in range(1, m):
            wl = ln * .30 * math.sin(math.pi * min(t[i] * .93 + .10, 1)) ** .8 * (1 - .45 * t[i]) + .012 * s
            for sg in (-1, 1):
                b = P[i]; d = S * sg * .93 + tan[i] * .42 - nr[i] * .12; h = ln * .034; j = len(V); q = tan[i] * h
                V += [b - q * .5, b + d * wl * .45 + q * 1.0 + nr[i] * .02 * s, b + d * wl, b + d * wl * .45 - q * .9 + nr[i] * .02 * s]; F += [[j, j + 1, j + 2], [j, j + 2, j + 3]]
                cc = (c0 * (1 - t[i] * tone) + c1 * t[i] * tone); C += [cc * .6, cc, cc * 1.25, cc]; SW += [t[i] * .6] * 4
        leaf.add(V, F, None, np.clip(C, 0, 1), SW, smooth=False)

def leafy(leaf, pos, s=1., seed=0, n=130, cols=('#2f5a1f', '#86ad43'), lf=.075, dome=.7):
    """low broadleaf shrub / ground cover"""
    r = np.random.default_rng(seed); a = r.uniform(0, 6.283, n); q = np.sqrt(r.uniform(0, 1, n)); p = np.stack([q * np.cos(a) * s * .5, q * np.sin(a) * s * .5, np.sqrt(1 - q ** 2) * s * .5 * dome * r.uniform(.6, 1.1, n)], 1)
    nr = p / (s * .5) + r.normal(0, .35, p.shape) + [0, 0, .5]; nr /= np.linalg.norm(nr, axis=1, keepdims=True); d = np.cross(nr, r.normal(size=nr.shape)); d /= np.linalg.norm(d, axis=1, keepdims=True); b = np.cross(nr, d); R = lf * s ** .5 * r.uniform(.7, 1.3, n)[:, None]
    P = p + np.asarray(pos); V = np.stack([P - d * R, P + b * R * .55 + nr * R * .15, P + d * R, P - b * R * .55 + nr * R * .15], 1).reshape(-1, 3); i = np.arange(n) * 4
    t = r.uniform(0, 1, (n, 1)) * (.4 + .6 * (p[:, 2:3] / (s * .5 * dome))); cc = lhex(cols[0]) * (1 - t) + lhex(cols[1]) * t; leaf.add(V, np.vstack([np.stack([i, i + 1, i + 2], 1), np.stack([i, i + 2, i + 3], 1)]), None, np.repeat(cc, 4, 0), .35, smooth=False)

def grass(leaf, pos, s=1., seed=0, n=26, cols=('#3f6420', '#a3bd55')):
    r = np.random.default_rng(seed); 
    for k in range(n):
        a = r.uniform(0, 6.283); ln = s * r.uniform(.5, 1.1); o = np.asarray(pos) + np.append(r.normal(0, .05 * s, 2), 0); D = np.array([math.cos(a), math.sin(a), 0]); S = np.array([-D[1], D[0], 0]) * .014 * s ** .5; t = np.linspace(0, 1, 5)[:, None]
        P = o + D * ln * .5 * t ** 1.8 + np.array([0, 0, 1]) * ln * (t - .32 * t ** 2.2); w = (1 - t) ** .7; V = np.vstack([P - S * w, P + S * w]); i = np.arange(4); F = np.stack([i, i + 1, i + 6, i + 5], 1); cc = lhex(cols[0]) * (1 - t) + lhex(cols[1]) * t * r.uniform(.7, 1.1)
        leaf.add(V, F, None, np.vstack([cc, cc]), np.tile(t[:, 0] * .7, 2), smooth=False)

def lotus_geo(open_, pal=('#e8799c', '#fff0f2')):
    """returns v,f,c for a lotus; open_ 0..1. Topology is identical for every value => usable as shape key"""
    V = []; F = []; C = []; nu, nv = 5, 6
    for L_, (cnt, ln, wd) in enumerate(((9, .34, .125), (8, .31, .12), (6, .25, .10), (5, .18, .075))):
        el = np.interp(open_, [0, 1], [1.38, .18 + L_ * .33])
        for k in range(cnt):
            a = 6.2832 * (k + .5 * (L_ % 2)) / cnt; D = np.array([math.cos(a), math.sin(a), 0]); S = np.array([-D[1], D[0], 0]); b = len(V)
            for i in range(nu):
                t = i / (nu - 1); w = wd * math.sin(math.pi * (t * .80 + .14)) ** .9 * (1 if i < nu - 1 else .25)
                e = el + (.75 - .35 * open_) * t * (1 if open_ > .3 else .3); r = ln * t; c = .02 + r * math.cos(el + .35 * t); z = r * math.sin(el + .35 * t)
                for j in range(nv):
                    u = j / (nv - 1) * 2 - 1; V.append(D * c + S * w * u + np.array([0, 0, z]) + (np.array([0, 0, 1]) * .5 - D * .5 * math.sin(el)) * abs(u) ** 2 * w * .55)
                    m = min(1, t * 1.05) ** 1.5; C.append(lhex(pal[1]) * (1 - m) + lhex(pal[0]) * m)
            for i in range(nu - 1):
                for j in range(nv - 1): q = b + i * nv + j; F += [[q, q + 1, q + nv + 1], [q, q + nv + 1, q + nv]]
    return np.array(V), np.array(F), np.array(C)
