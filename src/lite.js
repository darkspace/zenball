// A headset that runs the game on its own small processor (Quest, Pico) gets a little less moss, plainer texture filtering and a steadier sound buffer. ?lite tries it anywhere.
export const LITE = /OculusBrowser|Quest|Pico/i.test(globalThis.navigator?.userAgent || '') || new URLSearchParams(globalThis.location?.search || '').has('lite');
