// A headset that runs the game on its own small processor (Quest, Pico) gets thinner moss, single-octave water, a steadier sound buffer, 0.85× VR resolution and 72 Hz. ?lite tries it anywhere.
export const LITE = /OculusBrowser|Quest|Pico/i.test(globalThis.navigator?.userAgent || '') || new URLSearchParams(globalThis.location?.search || '').has('lite');
