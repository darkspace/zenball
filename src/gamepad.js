// Game controllers. Browsers have no button events, so read() is called every frame and reports each press and release once.
const MAP = { L: [4, 6], R: [5, 7], go: [0], nudge: [12], view: [3], pace: [2], pause: [9] }; // standard layout: shoulders and triggers, A, d-pad up, Y, X, Start
const SONY = /054c|playstation|dualshock|dualsense/i;
export class Pads {
  constructor(on) { this.on = on; this.held = {}; this.id = ''; }
  get sony() { return SONY.test(this.id); }
  read(list) { // list: navigator.getGamepads(), or [] to let everything go
    const pads = [...(list || [])].filter((p) => p && p.connected !== false);
    for (const k in MAP) {
      const was = !!this.held[k], min = was ? .2 : .35; // a trigger flips early in its pull, and does not flutter there
      const pad = pads.find((p) => MAP[k].some((i) => p.buttons[i] && (p.buttons[i].pressed && p.buttons[i].value === 0 || p.buttons[i].value > min)));
      if (!!pad === was) continue;
      this.held[k] = !!pad; if (pad) this.id = pad.id; this.on(k, !!pad);
    }
  }
}
