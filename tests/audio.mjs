// node tests/audio.mjs – muting suspends Web Audio and skips synthesis, timers, rolling voices and ambient life.
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };

let created = 0;
function param(v = 0) {
  const ops = [];
  return { value: v, ops, setValueAtTime(x, t) { this.value = x; ops.push(['set', x, t]); }, linearRampToValueAtTime(x, t) { ops.push(['lin', x, t]); }, exponentialRampToValueAtTime(x, t) { ops.push(['exp', x, t]); }, setTargetAtTime(x, t, k) { ops.push(['tgt', x, t, k]); }, cancelScheduledValues(t) { ops.push(['cancel', t]); } };
}
function node(extra = {}) {
  return { ...extra, connected: new Set(), connect(dest) { this.connected.add(dest); return dest; }, disconnect(dest) { if (dest) this.connected.delete(dest); else this.connected.clear(); } };
}
class FakeContext {
  constructor() {
    created++; this.sampleRate = 1000; this.currentTime = 1; this.state = 'running'; this.nodes = 0; this.suspends = 0; this.resumes = 0;
    this.destination = node();
    this.listener = { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param(-1), upX: param(), upY: param(1), upZ: param() };
  }
  createGain() { this.nodes++; return node({ gain: param(1) }); }
  createDynamicsCompressor() { this.nodes++; return node(); }
  createConvolver() { this.nodes++; return node({ buffer: null }); }
  createBuffer(ch, len) { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { getChannelData: (k) => d[k] }; }
  createBufferSource() { this.nodes++; return node({ buffer: null, loop: false, playbackRate: param(1), start() {}, stop() {} }); }
  createBiquadFilter() { this.nodes++; return node({ type: 'lowpass', frequency: param(350), Q: param(1) }); }
  createOscillator() { this.nodes++; return node({ type: 'sine', frequency: param(440), start() {}, stop() {} }); }
  createPanner() { this.nodes++; return node({ positionX: param(), positionY: param(), positionZ: param() }); }
  createChannelMerger() { this.nodes++; return node(); }
  suspend() { this.suspends++; this.state = 'suspended'; return Promise.resolve(); }
  resume() { this.resumes++; this.state = 'running'; return Promise.resolve(); }
}
class FakeOffline extends FakeContext {
  constructor(ch, len) { super(); created--; this._buf = this.createBuffer(ch, len); }
  startRendering() { return Promise.resolve(this._buf); }
}
globalThis.window = { AudioContext: FakeContext, OfflineAudioContext: FakeOffline };

const { Sound } = await import('../src/audio.js');
const { Life } = await import('../src/life.js');
const cam = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 5, 10, 1];
const pos = { x: 1, y: .3, z: 2 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Starting already muted defers AudioContext creation and keeps everything idle.
store.set('zenball.mute', '1');
let s = new Sound(), l = new Life(s);
s.start();
assert.equal(created, 0, 'muted start should not allocate an AudioContext');
assert.equal(s.c, undefined);
s.at(pos).hit('lantern'); s.roll(0, 'wire', 10, pos, { dt: .016, gone: 2 }); s.listen(cam); l.update(10, 1); l.wings(pos, true);
assert.equal(created, 0, 'effects and ambient life while muted must not create audio');
assert.equal(l.on, undefined);

// Pausing and unmuting while paused must still wait until unpaused.
s.pause(true);
assert.equal(s.toggle(), false);
assert.equal(created, 0, 'unmuting while paused should not start AudioContext yet');
s.pause(false);
assert.equal(created, 1, 'unpausing after unmuting should initialize AudioContext');
await s.ready;
assert.equal(s.c.state, 'running');
assert(s.timer, 'music timer should run when unmuted');

// 2. Running -> rolling + ambient life -> mute suspends context, stops timers, silences rolls, skips all new nodes.
l.update(.016, 1);
assert.equal(l.on, true);
s.roll(0, 'wire', 10, pos, { dt: .016, gone: 2 });
assert(s.rolls[0].live.wire, 'wire roll voice should be active');

assert.equal(s.toggle(), true);
assert.equal(s.timer, 0, 'music interval should stop immediately on mute');
assert.equal(s._tune, 0, 'koto pre-warm timer should stop immediately on mute');
const nodesAtMute = s.c.nodes;
const listenerX = s.c.listener.positionX.value;
s.at(pos).hit('sling', 10); s.at(pos).plunge(1); s.roll(0, 'bamboo', 12, pos, { dt: .016, gone: 5 }); s.listen([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 9, 9, 9, 1]); l.update(30, 1); l.wings(pos, true);
assert.equal(s.c.nodes, nodesAtMute, 'no Web Audio nodes should be allocated while muted');
assert.equal(s.c.listener.positionX.value, listenerX, 'listener should not update while muted');

// wake() and start() must not resume while muted.
await wait(220);
assert.equal(s.c.state, 'suspended', 'AudioContext should suspend after fade-out');
assert.equal(s.rolls[0].live.wire, 0, 'rolling surface filters should be disconnected on mute');
assert.equal(s.rolls[0].src.connected.size, 0, 'rolling noise source should have no active filter connections');
s.wake(); s.start();
assert.equal(s.c.state, 'suspended', 'wake() and start() must not resume while muted');

// 3. Unmuting resumes context, restarts music, and restores audio activity.
assert.equal(s.toggle(), false);
assert.equal(s.c.state, 'running', 'unmuting should resume AudioContext');
assert(s.timer, 'music timer should resume on unmute');
const nodesAfterUnmute = s.c.nodes;
s.at(pos).wood(1, 400);
assert(s.c.nodes > nodesAfterUnmute, 'effects should play again after unmuting');

// 4. Quick mute -> unmute within fade-out cancels pending suspend.
assert.equal(s.toggle(), true);
await wait(40);
assert.equal(s.toggle(), false);
await wait(220);
assert.equal(s.c.state, 'running', 'quick unmute should cancel pending suspend');

// 5. Pause while unmuted, mute while paused, unpause -> stays suspended; then unmute -> resumes.
s.pause(true);
assert.equal(s.c.state, 'suspended');
assert.equal(s.timer, 0);
assert.equal(s.toggle(), true);
s.pause(false);
assert.equal(s.c.state, 'suspended', 'unpausing while muted must keep AudioContext suspended');
assert.equal(s.timer, 0);
assert.equal(s.toggle(), false);
assert.equal(s.c.state, 'running', 'unmuting after unpause should resume');

// 6. Autoplay-blocked wake() works when unmuted and unpaused.
s.c.state = 'suspended';
s.wake();
assert.equal(s.c.state, 'running', 'wake() should resume when unmuted and unpaused');

s.stopMusic();
console.log('audio: ok');
