"""Ink-wash sky, mountains and lake; composites the Cycles foreground on top for the backglass. Also writes the mural."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *; reset()
def paint(W_, H_, hz, seed, fg=None):
    X, Y = np.meshgrid((np.arange(W_) + .5) / W_, (np.arange(H_) + .5) / H_); asp = W_ / H_
    sky = mix(hexc('#fbe6bd'), hexc('#efcf9f'), ss(hz, .62, Y)); sky = mix(sky, hexc('#9fb3a6'), ss(.5, 1.15, Y)); sun = np.hypot((X - .56) * asp, Y - .66); sky = mix(sky, [1, .95, .80], np.exp(-(sun / .42) ** 2) * .85); sky = mix(sky, [1, .985, .92], 1 - ss(.075, .083, sun))
    cl = fbm(1024, 1.8, seed, ay=4)[:H_, :]; cl = cl[:, (np.arange(W_) * 1024 // W_)]; sky = mix(sky, [1, .93, .82], ss(.2, 2, cl) * .45 * ss(.3, .6, Y)); im = sky
    r = np.random.default_rng(seed); x = np.arange(W_) / W_
    def ridge(oct0, n, beta, sd, sharp=False):
        q = np.random.default_rng(sd); o = np.zeros(W_)
        for k in range(oct0, oct0 + n): o += k ** -beta * np.sin(2 * np.pi * k * x * asp / 2.7 + q.uniform(0, 6.28))
        return o / np.abs(o).max()
    tex = fbm(1024, 1.35, seed + 5, ax=1.5, ay=.8); tx = tex[np.ix_(np.arange(H_) % 1024, (np.arange(W_)) % 1024)]
    layers = [(.40, .24, '#93ada2', 2, 40, 1.25), (.27, .20, '#7a9c8c', 3, 60, 1.2), (.17, .13, '#648a72', 4, 70, 1.1), (.10, .07, '#517a55', 6, 90, 1.0), (.045, .040, '#426b3c', 10, 160, .8), (.012, .026, '#355a2c', 16, 260, .62)]
    for i, (b, a, c, o0, n, be) in enumerate(layers):
        top = hz + b + a * ridge(o0, n, be, seed + i * 7); d = top - Y[:, 0][:, None]; m = ss(-.0015, .0015, d); depth = i / 5
        rid = tx * np.clip(d * 9, 0, 1); shade = np.clip(.5 + .34 * np.gradient(rid, axis=1) * 14 + .12 * tx, 0, 1); cc = mix(hexc(c) * .62, np.minimum(hexc(c) * 1.42 + .05, 1), shade)
        if i > 3: spk = fbm(1024, .9, seed + 40 + i, lo=14)[np.ix_(np.arange(H_) % 1024, np.arange(W_) % 1024)]; cc = cc * (1 + .22 * spk)[..., None]; cc = mix(cc, hexc('#e29bae'), ss(1.1, 1.8, fbm(1024, 1.1, seed + 60 + i, lo=5)[np.ix_(np.arange(H_) % 1024, np.arange(W_) % 1024)]) * .75)
        mist = np.clip(ss(0, .30 - .2 * depth, d) * (.92 - .55 * depth) + .30 * (1 - depth), 0, 1); im = mix(im, mix(cc, hexc('#f6e3c0'), np.clip(mist, 0, .97)), m)
    def over(im, fg): return im * (1 - fg[..., 3:]) + fg[..., :3] * fg[..., 3:]
    h0 = int(hz * H_); water = np.zeros((h0, W_, 3)); rip = fbm(1024, 1.3, seed + 80, ax=1, ay=.18); full = over(im, fg) if fg is not None else im
    for j in range(h0):
        dep = (h0 - j) / h0; dx = (rip[(j * 3) % 1024, (np.arange(W_)) % 1024] * 9 * dep).astype(int); row = min(H_ - 1, int(2 * h0 - j + 5 * dep * rip[(j * 5) % 1024, 7])); src = im if fg is None else (full * .55 + im * .45); water[j] = src[row, np.clip(np.arange(W_) + dx, 0, W_ - 1)] * mix(np.array([.80, .90, .88]), np.array([.42, .62, .62]), dep) + .05 * np.clip(rip[(j * 4) % 1024, np.arange(W_) % 1024] - 1.1, 0, 1)[:, None]
    im[:h0] = water; im = over(im, fg) if fg is not None else im; v = 1 - .28 * ss(.55, 1.05, np.hypot((X - .5) * 1.7, (Y - .5) * 1.5)); return im * v[..., None]
mu = paint(1600, 480, .02, 21); save_img('mural', mu ** 1.05, 88)
fg = load_px(os.path.join(WORK, 'fg.png')); save_img('backglass', paint(1920, 708, .20, 4, fg), 90)
