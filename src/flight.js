// The bird's flight behind the title: a closed loop through the garden. Pure maths, so it can be tested in Node.
// Waypoints are layout coordinates: x = right, y = up-table, h = height.
export const WAY = [
  [-.35, -11.2, 2.3], [-.35, -8.6, 1.35], [-.35, -6.2, 1.25], [-.3, -4.0, 2.0], [-.1, -1.6, 1.9], [-.35, .8, 2.35], [-.45, 3.0, 2.95], // low up the stream, over both bridges to the falls
  [.5, 4.3, 3.6], [2.0, 4.5, 3.8], [3.1, 3.0, 3.4], [3.1, .8, 2.7], [2.5, -1.6, 2.2], [1.3, -3.6, 1.95], [-.6, -4.8, 2.1], // over the torii, down the right side, across the water
  [-2.3, -4.2, 2.0], [-3.0, -2.2, 2.05], [-3.0, .2, 2.4], [-2.4, 2.4, 3.1], [-1.0, 3.9, 4.0], [.9, 3.4, 4.2], [2.3, 1.0, 3.7], [2.9, -2.4, 3.1], [2.9, -6.0, 2.6], [2.3, -9.2, 2.5], [1.0, -11.2, 2.6]]; // up the left side, a high turn by the falls, home
const N = 2400, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const at = (a, u) => { const n = a.length, i = Math.floor(u), f = u - i, A = a[((i % n) + n) % n], B = a[(((i + 1) % n) + n) % n]; return A.map((v, k) => v + (B[k] - v) * f); };
const smooth = (a, w) => { let r = a; for (let p = 0; p < 3; p++) { const n = r.length, d = r[0].length, out = [], sum = Array(d).fill(0); for (let j = -w; j <= w; j++) for (let k = 0; k < d; k++) sum[k] += r[(j + n) % n][k]; for (let i = 0; i < n; i++) { out.push(sum.map((v) => v / (2 * w + 1))); for (let k = 0; k < d; k++) sum[k] += r[(i + w + 1) % n][k] - r[(i - w + n) % n][k]; } r = out; } return r; };
export class Flight {
  constructor(pace = 1.33) {
    const n = WAY.length, raw = []; for (let i = 0; i < n; i++) for (let s = 0; s < 200; s++) { const t = s / 200, [a, b, c, d] = [-1, 0, 1, 2].map((k) => WAY[(i + k + n) % n]); raw.push(b.map((v, k) => .5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
    const T = [0]; for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; T.push(T[i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (pace * Math.sqrt(clamp((5.6 - a[2]) / 3, .4, 1.6)))); } // height traded for speed: it swoops
    this.time = T[raw.length]; const pos = []; for (let i = 0, j = 0; i < N; i++) { const t = i / N * this.time; while (T[j + 1] < t) j++; pos.push(at(raw, j + (t - T[j]) / (T[j + 1] - T[j]))); }
    this.pos = smooth(pos, 14); const ahead = Math.round(2.21 / this.time * N);
    this.look = smooth(this.pos.map((p, i) => { const q = this.pos[(i + ahead) % N]; return [clamp(q[0], -2.6, 2.6), clamp(q[1] + (q[1] - p[1]) * .5, -7.6, 6.4), Math.max(.2, q[2] - 1.75)]; }), 44);
    const dir = this.pos.map((p, i) => { const l = this.look[i]; return Math.atan2(l[0] - p[0], l[1] - p[1]); }), rate = N / this.time;
    this.roll = smooth(dir.map((d, i) => { let e = dir[(i + 1) % N] - d; e = Math.atan2(Math.sin(e), Math.cos(e)); return [clamp(e * rate * .30, -.30, .30)]; }), 40); // lean into the turn
  }
  sample(t) { const u = (t / this.time % 1) * N; return { pos: at(this.pos, u), look: at(this.look, u), roll: at(this.roll, u)[0] }; }
}
