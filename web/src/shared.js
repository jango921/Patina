// What every player's computer has to work out alike: the server's clock, and dice that fall the same everywhere for the same words.
// Used by the server too (walkers.js).
let off = 0;
const here = () => performance.timeOrigin + performance.now();
export const setClock = (ms) => { off = ms - here(); };      // the server's time now, in ms
export const now = () => (here() + off) / 1000;             // seconds
export function dice(...words) {
  let h = 2166136261; for (const c of words.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
