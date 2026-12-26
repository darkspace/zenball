// Close camera that glides after the ball. Pure maths (no DOM, no Three.js) so it can be tested in Node.
const damp = (s, k, goal, time, dt) => { // critically damped spring: no overshoot, no jerk
  const w = 2 / time, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), d = s[k] - goal, v = s.v[k] || 0, t = (v + w * d) * dt; s.v[k] = (v - w * t) * e; s[k] = goal + (d + t) * e;
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export class Follow {
  constructor() { this.x = 0; this.y = -5; this.h = 0; this.d = 12; this.lead = 0; this.v = {}; this.id = 0; this.loose = 1; this.blend = 0; }
  pick(balls) { // stay on one ball; in multiball switch only when another is clearly closer to the flippers
    const live = balls.filter((b) => b.mode !== 'held'), pool = live.length ? live : balls; const cur = pool.find((b) => b.id === this.id); let low = null; for (const b of pool) if (!low || b.y < low.y) low = b;
    return cur && low.y > cur.y - 2.2 ? cur : low;
  }
  update(balls, dt, aspect, on) {
    const goal = on ? 1 : 0; this.blend += clamp(goal - this.blend, -dt / .9, dt / .9); if (!this.blend) { this.loose = 1; }
    const b = this.pick(balls); if ((b?.id || 0) !== this.id) { this.id = b?.id || 0; this.loose = 1; } this.loose = Math.max(0, this.loose - dt / .9);
    const vx = b ? b.vx : 0, vy = b ? b.vy : 0, sp = Math.hypot(vx, vy); damp(this, 'lead', clamp(vy * .11, -2.3, 1.5), .30, dt); // look ahead, further when it falls toward the flippers
    const wide = Math.max(1, 1.02 / aspect), tall = Math.min((wide - 1) * 2.4, 2.3); // on a phone, show more table instead of the cabinet front
    const near = b ? clamp((2.0 - b.y) / 4.6, 0, 1) : 1, k = near * near * (3 - 2 * near) * (1 - .55 * clamp(vy / 14, 0, 1)); // settle over the flippers before the ball gets there
    const tx = b ? b.x * (.8 - .3 * k) : -.35, ty = b ? clamp(b.y + this.lead, -6.4, 6.6) * (1 - k) - (6.3 - tall) * k : -5.8 + tall, th = b ? b.z * .7 : 0;
    const far = Math.max(0, Math.hypot(this.x - tx, this.y - ty) - 1.5) * (1 - this.loose), quick = 1 + far * .22; // tighten gradually, never snap
    damp(this, 'x', tx, .30 / quick, dt); damp(this, 'y', ty, .25 / quick, dt); damp(this, 'h', th, .35, dt); damp(this, 'd', (10.6 + Math.min(sp, 26) * .09) * Math.min(wide, 1.75), .8, dt);
  }
}
