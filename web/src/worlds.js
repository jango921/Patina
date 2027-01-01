// The Galaxy Map (GalaxyMapWindow.swf) and the map of a planet (Atlas.swf): the original windows, and what they ask for, from ScriptsBase.lua (GalaxyMapWindow, AtlasHandler).
// Of its eight places four can be visited, and the Temple. Geonosis, Dathomir and Iceberg Three were missions, which are not built yet.
import { closeWindow, isOpen, openWindow } from './windows.js';
import { play, windowSound } from './audio.js';
import { label } from './text.js';
import { sayError } from './messages.js';

export const WORLDS = { Umbara: 19, Carlac: 34, Felucia: 36, Ryloth: 15 };      // number of each in the Galaxy Map
const TEMPLE = 24, hooks = { go: () => {}, room: () => null, where: () => null };
export const isWorld = (id) => Object.hasOwn(WORLDS, id);
export function worldHooks(h) { Object.assign(hooks, h); }
function travel(poi) {
  const to = Number(poi) === TEMPLE ? 'Veranda' : Object.keys(WORLDS).find((n) => WORLDS[n] === Number(poi)); closeWindow('galaxy');
  if (!to) return sayError('The missions on this planet are not built yet.');
  if (to !== hooks.room()?.id) hooks.go(to);
}
// Captain Breaker in the Hangar: what he says stands in the original's window for talks (NpcDialog.swf), he speaks it, and then comes the map. That "Transport" (text 32914, next to his line) was the answer is a guess.
const BREAKER = { text: 32911, answer: 32914, voice: 5400 };
export function talkToBreaker() {
  if (isOpen('talk')) return; play(BREAKER.voice);
  openWindow('talk', { file: 'NpcDialog.swf', w: 800, h: 600, size: 'own', kind: 'dialog', modal: true, alone: true, until: '_root.setDialogText', on(kind, a) {
    if (kind === 'lua' && a === 'DialogHandler:selectOption') setTimeout(() => { closeWindow('talk'); openGalaxyMap(); });
    if (kind === 'lua' && /^DialogHandler:(Hide|hide|endDialog)$/.test(a)) setTimeout(() => closeWindow('talk'));
    return null;
  }, ready(m) { m.call('setDialogText', label(BREAKER.text)); m.call('setDialogResponse', 0, label(BREAKER.answer)); } });
}
export function openGalaxyMap() {
  if (isOpen('galaxy')) return closeWindow('galaxy');
  openWindow('galaxy', { file: 'GalaxyMapWindow.swf', w: 800, h: 600, modal: true, on(kind, a, b) {
    if (kind !== 'event') return null;
    setTimeout(() => {
      if (a === 'GotoPointOfInterest') travel(b); else if (a === 'CreateMiniGameGroup') { closeWindow('galaxy'); sayError('The missions on this planet are not built yet.'); } else if (a === 'handleCloseGalaxyMapWindow') closeWindow('galaxy');
    });
    return null;
  } });
}
export const hasAreaMap = () => !!hooks.room()?.manifest.world;
export function openAreaMap() {
  const world = hooks.room()?.manifest.world; if (!world) return; if (isOpen('atlas')) return closeWindow('atlas');
  const [name, x, z] = world.map; let timer = 0; windowSound('UI_LARGE_WINDOW_OPEN');
  openWindow('atlas', { file: 'Atlas.swf', w: 800, h: 600, size: 'own', modal: true, closed() { clearInterval(timer); windowSound('UI_LARGE_WINDOW_CLOSE'); }, until: '_root.loadMap', on(kind, a, b) {
    if (kind === 'lua' && a === 'AtlasHandler:hide') setTimeout(() => closeWindow('atlas'));
    if (kind === 'lua' && a === 'Ui.TeleportToPointOfInterest') setTimeout(() => hooks.home());       // the outpost on the map: back there
    return null;
  }, ready(m) {
    const show = () => { const p = hooks.where(); if (p && !m.closed) m.call('setPlayerPosition', p.x, p.z, p.heading); };
    m.call('loadMap', name, x, z); show(); timer = setInterval(show, 1000);      // once a second, as in the original
  } });
}
