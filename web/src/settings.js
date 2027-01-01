// The player's choices from the options window, kept in this browser.
export const DEFAULTS = {
  muted: localStorage.cwaMuted === '1', master: 1, music: 1, effects: 1, ui: 1, channels: 2, soundQuality: 2, advancedAudio: false,
  advancedVideo: false, auto: true, graphics: 3, shadows: 3, texture: 0, distance: 100, gamma: 0, resolution: 1,
  invert: false, clickToMove: true, f10: true, myName: true, otherNames: true, quests: true, refuse: {}, noHelp: {},
  snap: false, grid: 1, petsHidden: false, freeCamera: false,      // houses; grid: centimetres
};
const read = () => { try { return JSON.parse(localStorage.cwaSettings || '{}'); } catch { return {}; } };
const saved = read();
if (!saved.clicks) { delete saved.clickToMove; saved.clicks = 1; }     // it used to be off from the start, and that was saved along with other choices
export const settings = { ...DEFAULTS, ...saved };
const listeners = [];
export const onSetting = (f) => { listeners.push(f); };
export function change(values) {
  Object.assign(settings, values);
  localStorage.cwaSettings = JSON.stringify(settings);
  for (const f of listeners) f(settings, values);
}
