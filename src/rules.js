// Game rules: turns table events into score, goals and messages. No rendering and no DOM.
export const HOURS = ['Dawn', 'Noon', 'Dusk', 'Night'];
const fmt = (n) => n.toLocaleString('en-US');
export class Game {
  constructor(table, say) { this.t = table; this.say = say; this.high = +(globalThis.localStorage?.getItem('zenball.high') || 0); this.state = 'attract'; this.timers = []; this.clear(); }
  clear() {
    this.score = 0; this.ball = 1; this.bonusX = 1; this.harmony = 0; this.hour = 0; this.cycle = 0; this.tiles = { L: [0, 0, 0, 0], R: [0, 0, 0] }; this.lanes = { outL: 0, inL: 0, inR: 0, outR: 0 }; this.flock = 3; this.blooms = 0; this.lanternHits = 0;
    this.save = 0; this.lock = false; this.multi = false; this.combo = 0; this.comboT = 0; this.lastRamp = null; this.skill = 0; this.extra = 0; this.gotExtra = false; this.pending = 0; this.nudges = 0; this.tilt = false; this.tally = null; this.ballT = 0; this.timers.length = 0; this.pools = 0;
  }
  after(s, fn) { this.timers.push({ s, fn }); }
  start() { this.clear(); this.t.balls.length = 0; this.state = 'play'; this.serve(); this.say('start', {}); }
  serve() { this.t.addBall('shooter'); this.t.arm('L'); this.t.arm('R'); this.save = 0; this.fresh = true; this.tilt = false; this.nudges = 0; this.ballT = 0; this.combo = 0; this.say('serve', { ball: this.ball }); }
  add(n) { if (this.state !== 'play' || this.tilt) return 0; const v = Math.round(n * (this.multi ? 2 : 1)); this.score += v; if (!this.gotExtra && this.score >= 400000) { this.gotExtra = true; this.extra++; this.say('msg', { big: 'Extra ball', small: 'The garden thanks you', tone: 'good' }); } return v; }
  harm(n) { if (this.state !== 'play' || this.tilt) return; this.harmony += n; if (this.harmony >= 100) { this.harmony -= 100; this.hour = (this.hour + 1) % 4; if (!this.hour) this.cycle++; this.blooms = Math.min(8, this.blooms + 1); const v = this.add(25000 * (1 + this.cycle)); this.say('hour', { hour: this.hour }); this.say('msg', { big: HOURS[this.hour], small: `The light changes  +${fmt(v)}`, tone: 'hour' }); } }
  nudge(dx, dy) { if (this.state !== 'play' || this.tilt) return; this.t.nudge(dx, dy); this.nudges += 1; if (this.nudges > 4.2) { this.tilt = true; this.t.arm('L', false); this.t.arm('R', false); this.t.setFlipper('L', false); this.t.setFlipper('R', false); this.say('msg', { big: 'Tilt', small: 'Be gentle with the garden', tone: 'bad' }); } }
  flip(id, on) { if (on && (this.state !== 'play' || this.tilt)) return; /* a release always counts */ this.t.setFlipper(id, on); if (on) { const k = ['outL', 'inL', 'inR', 'outR'], v = k.map((q) => this.lanes[q]); id === 'L' ? v.push(v.shift()) : v.unshift(v.pop()); k.forEach((q, i) => (this.lanes[q] = v[i])); } }
  update(dt) {
    if (this.state !== 'play') return; this.nudges = Math.max(0, this.nudges - dt * .7); if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0; if (this.save > 0) this.save -= dt; if (this.skill > 0) this.skill -= dt; this.ballT += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].s -= dt) <= 0) this.timers.splice(i, 1)[0].fn();
    if (this.pending > 0 && !this.t.balls.some((b) => b.mode === 'rail' && b.rail.name === 'shooter')) { this.pending--; this.t.addBall('shooter'); this.after(.5, () => this.t.launch(19.5 + Math.random() * 3)); }
  }
  on(e) {
    if (this.state !== 'play') return; const s = this.say;
    switch (e.type) {
      case 'launch': if (this.fresh) { this.skill = 3.2; } break;
      case 'railExit': if (e.id === 'shooter' && this.fresh) { this.fresh = false; this.save = 14; } break;
      case 'sling': this.add(110); this.harm(.4); break;
      case 'wheel': this.add(250); this.harm(1); break;
      case 'lantern': this.add(500); this.harm(1.5); if (++this.lanternHits % 12 === 0) { const v = this.add(6000); s('msg', { big: 'Lantern glow', small: `+${fmt(v)}` }); } break;
      case 'tile': { const b = this.tiles[e.id]; if (b[e.i]) { this.add(200); break; } b[e.i] = 1; this.add(1500); this.harm(4); s('tile', e); if (b.every(Boolean)) { const v = this.add(12000); this.harm(8); this.t.arm(e.id); /* its bamboo pipe is ready again */ s('bank', { id: e.id }); if (e.id === 'L') { if (!this.multi) this.lock = true; s('msg', { big: 'Four elements', small: this.lock ? 'Moon pool is lit' : `+${fmt(v)}`, tone: 'good' }); } else { this.save = Math.max(this.save, 12); this.bonusX = Math.min(8, this.bonusX + 1); s('msg', { big: 'Stillness', small: 'The ball is protected', tone: 'good' }); } this.after(1.4, () => { this.tiles[e.id].fill(0); s('bankReset', { id: e.id }); }); } break; }
      case 'ramp': { this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 9; const alt = this.lastRamp && this.lastRamp !== e.id; this.lastRamp = e.id; const base = this.multi ? 20000 : 5000; const v = this.add(base * Math.min(this.combo, 6)); this.harm(9 + (alt ? 3 : 0)); this.flock = Math.min(16, this.flock + 1); s('butterfly', { id: e.id, combo: this.combo }); s('msg', { big: this.multi ? 'Moonlight jackpot' : this.combo > 1 ? `Flow ×${this.combo}` : e.id === 'left' ? 'Bamboo path' : 'Torii gate', small: `+${fmt(v)}` }); break; }
      case 'pool': { const b = e.ball; this.pools++; const go = (d) => this.leavePool(b, d);
        if (this.lock && !this.multi) { this.lock = false; this.multi = true; this.pending = 2; const v = this.add(20000); s('multi', {}); s('msg', { big: 'Moon viewing', small: 'Three balls, double scoring', tone: 'hour' }); this.save = 16; go(2.6); } else if (this.skill > 0) { const v = this.add(20000); this.harm(10); s('msg', { big: 'Perfect stillness', small: `Skill shot  +${fmt(v)}`, tone: 'good' }); go(1.3); } else { const v = this.add(this.multi ? 15000 : 4000); this.harm(7); s('msg', { big: 'Koi blessing', small: `+${fmt(v)}` }); go(1.2); } this.skill = 0; break; }
      case 'roll': { const k = e.id; if (!this.lanes[k]) { this.lanes[k] = 1; this.add(1000); this.harm(1); if (Object.values(this.lanes).every(Boolean)) { this.bonusX = Math.min(8, this.bonusX + 1); this.after(.5, () => { for (const q in this.lanes) this.lanes[q] = 0; }); this.add(8000); s('msg', { big: `Bonus ×${this.bonusX}`, small: 'All lotus lanes open' }); } } else this.add(100); s('roll', e); break; }
      case 'kick': this.add(1000); if (this.save > 0) this.t.arm(e.id); /* a protected ball does not use it up */ s('kick', { id: e.id }); if (!this.multi) s('msg', { big: 'Bamboo returns', small: this.save > 0 ? 'Back to the garden' : 'The pipe rests until its tiles are lit', tone: 'good' }); break;
      case 'lost': this.after(.4, () => this.t.launch(20)); break;
      case 'drain': this.drained(); break;
    }
  }
  leavePool(b, d) { this.after(d, () => { if (this.t.balls.includes(b)) this.t.release(b, (Math.random() < .5 ? -1 : 1) * (.5 + Math.random() * .6), -6.5); }); } // never straight down the middle, where no flipper could reach it
  drained() {
    const left = this.t.balls.length + this.pending; if (this.save > 0 && !this.tilt) { this.leavePool(this.t.rise(), 1.5); this.say('saved', {}); if (!this.multi) this.say('msg', { big: 'Returned', small: 'The stream gives the ball back', tone: 'good' }); return; }
    if (left >= 2) return; if (left === 1) { if (this.multi) { this.multi = false; this.say('multiEnd', {}); } return; }
    this.multi = false; this.state = 'bonus'; this.t.setFlipper('L', false); this.t.setFlipper('R', false); /* drop now: physics stops when the game ends */ const flock = this.flock * 1000, blooms = this.blooms * 2500, x = this.bonusX, total = this.tilt ? 0 : (flock + blooms) * x; this.say('ballEnd', { flock: this.flock, blooms: this.blooms, x, total }); this.score += total; this.wait = 3.2;
  }
  tick(dt) { // runs outside play as well
    if (this.state === 'bonus' && (this.wait -= dt) <= 0) { this.state = 'play'; this.bonusX = 1; this.lock = this.lock || false; if (this.extra > 0) { this.extra--; this.serve(); } else if (this.ball < 3) { this.ball++; this.serve(); } else { this.state = 'over'; const best = this.score > this.high; if (best) { this.high = this.score; globalThis.localStorage?.setItem('zenball.high', this.high); } this.say('over', { score: this.score, best }); } }
  }
}
