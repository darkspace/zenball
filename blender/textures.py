"""Procedural tile textures + the raked-sand playfield. argv after -- selects parts: tiles | field"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
part = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'all'
gray = lambda g: np.repeat(g[..., None], 3, -1)

def tiles():
    n = 1024
    # ---- rock: height, cracks, lichen. Albedo is near-white because meshes carry their own tint.
    big = fbm(n, 1.7, 1); fine = fbm(n, 1.05, 2, lo=12); f1, f2, cid = worley(n, 7, 3); wx = fbm(n, 1.9, 4)
    crack = 1 - ss(0, .05, np.abs(fbm(n, 1.75, 5) + .3 * wx)) ; crack *= ss(-.3, .8, fbm(n, 2, 6))
    h = big * .55 + fine * .28 - crack * .9 + cid * .35
    a = .80 + .075 * big + .055 * fine - .30 * crack + .06 * (cid - .5)
    spk = fbm(n, .35, 8, lo=60); a += .06 * np.clip(spk, -1.5, 1.5)
    col = gray(a) * mix([1.0, .985, .95], [.95, .985, 1.02], ss(-1, 1, fbm(n, 2, 9)))
    lich = ss(.95, 1.5, fbm(n, 1.5, 10)) ; col = mix(col, [.80, .84, .62], lich * .55)
    save_img('rock_c', col); save_img('rock_n', height_to_normal(h, 1.5), 90)
    # ---- moss: clumpy cushions
    f1, f2, cid = worley(n, 34, 20, 1.); g1, g2, gid = worley(n, 90, 21, 1.); m = fbm(n, 1.7, 22)
    h = (1 - f1) * 1.3 + (1 - g1) * .7 + .35 * m
    t = np.clip(.30 + .34 * (1 - f1) + .34 * (1 - g1) + .09 * m + .18 * (gid - .5), 0, 1)
    c = mix(hexc('#28350f'), hexc('#6f8a2b'), ss(.2, .85, t)); c = mix(c, hexc('#a9b84c'), ss(.72, 1.0, t) * .75); c = mix(c, hexc('#7d7431'), ss(.8, 1.9, fbm(n, 1.9, 23)) * .5)
    save_img('moss_c', c); save_img('moss_n', height_to_normal(h, 3.2), 88)
    k = 512; f1, _, i1 = worley(k, 64, 24, 1.); g1, _, i2 = worley(k, 40, 25, 1.)
    fuzz = np.stack([np.clip(1 - f1 * 1.25, 0, 1) * (.45 + .55 * i1), np.clip(1 - g1 * 1.2, 0, 1) * (.4 + .6 * i2), ss(-1.5, 1.5, fbm(k, 1.8, 26))], -1)
    save_img('fuzz', fuzz, 92)
    # ---- bamboo: u around, v along; fibres run along v
    fib = fbm(n, .9, 30, ax=1, ay=16); str_ = fbm(n, 1.5, 31, ax=1, ay=7); blot = fbm(n, 1.9, 32)
    c = mix(hexc('#c89a4a'), hexc('#ecca7c'), ss(-1.6, 1.6, str_ + .5 * blot)); c = c * gray(1 + .045 * fib); c = mix(c, hexc('#8f6426'), ss(1.1, 2.4, str_ - .3 * blot) * .55); c = mix(c, hexc('#9aa04a'), ss(1.0, 2.6, blot) * .35)
    save_img('bamboo_c', c); save_img('bamboo_n', height_to_normal(fib * .5 + str_ * .4, .55), 88)
    # ---- walnut + cypress: grain along v
    def wood(seed, dark, midc, light, name, rings=9, pores=.5):
        w = fbm(n, 2.0, seed, ax=1, ay=5); x = np.arange(n)[None] / n
        r = np.sin(2 * np.pi * (rings * x) + w * 2.6) * .5 + .5; r = r ** 1.6
        g = fbm(n, .8, seed + 1, ax=1, ay=22, lo=10); p = ss(1.0, 2.2, fbm(n, .55, seed + 2, ax=1, ay=16, lo=30))
        t = np.clip(.5 * r + .28 + .13 * g + .12 * fbm(n, 1.8, seed + 3, ay=3), 0, 1)
        c = mix(np.asarray(dark), np.asarray(midc), ss(0, .55, t)); c = mix(c, np.asarray(light), ss(.5, 1, t)); c = c * gray(1 - pores * .55 * p)
        save_img(name + '_c', c); save_img(name + '_n', height_to_normal(g * .35 - p * .9 * pores - r * .3, 1.1), 88)
    wood(40, hexc('#2c140b'), hexc('#5a2d18'), hexc('#8a4c2a'), 'walnut')
    wood(50, hexc('#9a6a38'), hexc('#c4925a'), hexc('#dcb47e'), 'cypress', 13, .35)
    # ---- water: tileable gentle wave normals (two octave bands in RG / BA-free second map unnecessary)
    k = 512; h = fbm(k, 2.7, 60, lo=2) + .10 * fbm(k, 2.0, 61, lo=8); save_img('water_n', height_to_normal(h, 5.0), 92)
    # caustics: ridged worley web, tileable
    f1, f2, _ = worley(k, 7, 62, 1.); g1, g2, _ = worley(k, 11, 63, 1.)
    ca = (1 - ss(0, .28, f2 - f1)) ** 1.5 * .8 + (1 - ss(0, .3, g2 - g1)) ** 1.5 * .5; save_img('caustic', gray(np.clip(ca, 0, 1)), 85)
    # foam / falling water streaks: R = fine streaks along v, G = broad, B = bubbles
    s1 = ss(-.6, 1.9, fbm(k, .8, 64, ax=1, ay=9, lo=4)); s2 = ss(-1, 1.8, fbm(k, 1.5, 65, ax=1, ay=6)); b1, _, _ = worley(k, 26, 66, 1.); b2, _, _ = worley(k, 60, 67, 1.)
    save_img('foam', np.stack([s1, s2, np.clip(1.15 - b1 * 1.5, 0, 1) * .6 + np.clip(1.1 - b2 * 1.5, 0, 1) * .4], -1), 90)
    butterflies()

def butterflies():
    """4 species in a 2x2 atlas; each cell = right pair of wings, body edge at x=0."""
    n = 512; atlas = np.zeros((n * 2, n * 2, 4), np.float32)
    X, Y = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n)
    def wing(cx, cy, ang, ln, wd, scal, tail=0):
        dx = X - cx; dy = Y - cy; c, s = math.cos(ang), math.sin(ang); u = (dx * c + dy * s) / ln; v = (-dx * s + dy * c) / wd
        th = np.arctan2(v, np.maximum(u, 1e-4)); r = np.hypot(u, v); lim = (np.cos(np.clip(th, -1.45, 1.45)) ** .42) * (1 + scal * np.sin(th * 13)) + tail * np.exp(-((th + .75) / .10) ** 2)
        return r / np.maximum(lim, 1e-3), th, r, u
    sp = [('#e8741c', '#f7a53a', '#17100c', .034, 0), ('#f0dc7a', '#fbf0b0', '#1a1712', .02, .34), ('#1f7fd6', '#7fd0ff', '#0b1220', .02, 0), ('#f6f1ff', '#ffffff', '#6a5a86', .015, 0)]
    for i, (c0, c1, dk, vein, tail) in enumerate(sp):
        cell = np.zeros((n, n, 4), np.float32)
        for cx, cy, ang, ln, wd, sc, tl, rays in ((0.02, .40, -.62, .60, .42, .03, tail, 7), (0.02, .47, .62, .88, .50, .012, 0, 8)):
            q, th, r, u = wing(cx, cy, ang, ln, wd, sc, tl); al = 1 - ss(.985, 1.0, q)
            c = mix(hexc(c0), hexc(c1), ss(.9, .15, q)); ph = (th / 2.9 + .5) * rays; d = np.abs(ph - np.round(ph)) / rays * 2.9 * r
            vn = 1 - ss(vein * .28, vein * .62, d); vn = np.maximum(vn, 1 - ss(vein * .3, vein * .7, np.abs(q - .42 - .06 * np.cos(ph * 6.28)))) * ss(.05, .2, r)
            edge = ss(.80, .88, q); c = mix(c, hexc(dk), np.maximum(vn * (.95 if i < 2 else .55), edge * (1 if i < 3 else .35)))
            if i < 3:
                dots = np.minimum(np.hypot((ph * 2 - np.floor(ph * 2) - .5) * .13 * r, (q - .92) * .8), 1); c = mix(c, [1, .97, .9] if i != 1 else hexc('#f5e27a'), 1 - ss(.012, .020, dots))
            if i == 1:
                st = (ss(.03, .0, np.abs(q - .62) - .035)); c = mix(c, hexc(dk), st * ss(.2, .9, th + .7)); sp2 = np.hypot((th + 1.0) * r, q - .86); c = mix(c, hexc('#d8442a'), 1 - ss(.05, .07, sp2)) if ang < 0 else c
            if i == 2: c = mix(c, hexc('#e9fbff'), .35 * ss(.5, .2, np.abs(q - .4)))
            cell[..., :3] = np.where(al[..., None] > .5, c, cell[..., :3]); cell[..., 3] = np.maximum(cell[..., 3], al)
        body = 1 - ss(.018, .026, np.hypot(X, np.maximum(np.abs(Y - .5) - .17, 0))); cell[..., :3] = mix(cell[..., :3], hexc('#15100d'), body); cell[..., 3] = np.maximum(cell[..., 3], body)
        rgb = cell[..., :3]; rgb[cell[..., 3] < .02] = hexc(dk)
        atlas[(i // 2) * n:(i // 2) * n + n, (i % 2) * n:(i % 2) * n + n] = cell
    save_img('butterflies', atlas, 92)

def field():
    W_, H_ = 2048, 4096; lw, lh = W_ // 2, H_ // 2
    X, Y = np.meshgrid(((np.arange(lw) + .5) / lw * 10 - 5).astype(np.float32), ((np.arange(lh) + .5) / lh * 20 - 10).astype(np.float32))
    def smin(a, b, k=.12):
        h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
    sd = stream_sd(X, Y) + .05 * fbm(lw, 1.7, 70, m=lh); 
    chain = lambda pts, r: poly_dist(X, Y, pts) - r
    wood = np.minimum.reduce([chain([(-3.35, -3.0), (-1.95, -1.85)], .62), chain([(-1.7, -.35), (-2.05, .9), (-2.5, 2.2)], .45), chain([(2.3, 3.4), (2.15, 1.9), (2.5, .4), (2.85, -1.1)], .46)])
    wood += .03 * np.sin(Y * 4) 
    d = np.full(X.shape, 50., np.float32)
    for k in ('left', 'top', 'right', 'apronL', 'apronR'): d = np.minimum(d, poly_dist(X, Y, W[k]))
    for g in L['guides']: d = smin(d, poly_dist(X, Y, g['pts']) - .2)
    for s in L['slings']: d = smin(d, np.where(in_poly(X, Y, s['pts']), -1, 1) * poly_dist(X, Y, s['pts'], True) - .1)
    lant = np.full(X.shape, 50., np.float32)
    for l in L['lanterns']: lant = np.minimum(lant, np.hypot(X - l['x'], Y - l['y']) - l['r'])
    d = np.where(lant < .75, lant, np.minimum(d, lant)) ; d = smin(d, np.maximum(sd, 0), .1); d = smin(d, np.maximum(wood, 0), .1)
    d += .018 * fbm(lw, 2.0, 71, m=lh)
    up = lambda a: up2(a)
    def up2(a):
        a = np.repeat(np.repeat(a, 2, 0), 2, 1); 
        for ax in (0, 1): a = (np.roll(a, 1, ax) + 2 * a + np.roll(a, -1, ax)) / 4
        return a
    d, sd, wood = up2(d), up2(sd), up2(wood); X = up2(X); Y = up2(Y)
    lam = .165; rake = (np.cos(2 * np.pi * d / lam) * .5 + .5) ** 1.3; ramp = ss(.02, .10, d); rake = rake * ramp
    grain = fbm(W_, .25, 72, lo=120, m=H_); mid = fbm(W_, 1.6, 73, m=H_)
    sand = mix(hexc('#b99f74'), hexc('#ead9b4'), np.clip(.30 + .55 * rake + .07 * mid, 0, 1)) * gray(1 + .065 * grain) 
    hs = rake * 3.0 + grain * .16 + mid * .1
    # cypress inlay with its own grain
    g = fbm(W_, .8, 80, ax=1, ay=18, lo=14, m=H_); w = fbm(W_, 2.0, 81, ax=1, ay=5, m=H_); ring = np.sin(X * 11 + w * 2.4) * .5 + .5
    wc = mix(hexc('#a8743f'), hexc('#d9ab70'), np.clip(.55 * ring + .3 + .12 * g, 0, 1)); line = np.exp(-((wood + .05) / .012) ** 2); wc = mix(wc, hexc('#4a2a14'), line * .85)
    tw = 1 - ss(-.006, .006, wood); c = mix(sand, wc, tw); h = np.where(tw > .5, .1 * g + .2 * ring - line * 1.5, hs)
    # damp sand near the water, then riverbed mud (hidden below the water shader)
    wet = 1 - ss(0, .22, sd); c = c * gray(1 - .38 * wet); h = h * (1 - ss(.1, 0, sd))
    c = mix(c, hexc('#4d5a4e'), 1 - ss(-.04, .0, sd))
    # shooter lane & outside: plain walnut-ish tone (covered by geometry)
    c = np.where((X > 4.05)[..., None], hexc('#5a3a22') * gray(1 + .1 * g), c); h = np.where(X > 4.05, g * .1, h)
    save_img('playfield_c', c, 88); save_img('playfield_n', height_to_normal(h, 1.15, False), 86)
    mossn = up2(fbm(lw, 1.7, 74, m=lh)); moss = (1 - ss(.1, .55, sd + .22 * mossn)) * ss(-.02, .05, sd) * ss(.0, .7, mossn + .55) * (1 - tw)
    m = np.stack([np.clip(.5 - sd * .5, 0, 1), moss, np.where(tw > .5, .38, np.clip(.93 - .4 * wet, 0, 1))], -1)
    save_img('playfield_m', m[::2, ::2], 92)
reset()
if part in ('tiles', 'all'): tiles()
if part in ('field', 'all'): field()
if part == 'bugs': butterflies()
