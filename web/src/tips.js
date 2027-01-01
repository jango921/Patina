// The game's own tooltips: every window says what it wants shown (FR_tooltip), and one ToolTipSystem.swf over the page shows it.
import { runMovie } from './windows.js';
import { isMade } from './text.js';

const LABEL = 0, ITEM = 9;                                // the kinds of ToolTipFactory; the others are for things this page does not have
let system = null, now = null, turn = 0, itemRow = () => null;
export const tipItems = (f) => { itemRow = f; };
const parts = (text) => { const m = /^(\w+)\(([\s\S]*)\)$/.exec(text); return m ? [m[1], [...m[2].matchAll(/"((?:[^"]|"")*)"|([^,]+)/g)].map((x) => (x[1] ?? x[2]).replaceAll('""', '"'))] : []; };
const table = (row) => Object.keys(row).join('|') + '#endheader#' + Object.values(row).map((v) => String(v).replaceAll('|', '/')).join('|') + '|';

function layer() {
  return system ??= (async () => {
    const box = document.createElement('div'); box.id = 'tips'; document.getElementById('hud').parentNode.append(box);
    const m = await runMovie(box, 'ToolTipSystem.swf', { scaled: false, things: true, on(kind, a) {
      if (kind === 'lua' && a === 'ToolTipHandler:getTooltipDataIdentifier') return now?.id ?? null;
      if (kind !== 'tip') return null;
      const size = /^setTooltipPos\([^,]*,\s*([\d.]+),\s*([\d.]+)/.exec(a); if (size && now) put(m, Number(size[1]), Number(size[2]));
      return null;
    } });
    await m.until('_root.showToolTip'); return m;
  })();
}
// Where it goes, as in the client's own script (ToolTipHandler in client_original/decoded/ScriptsBase.lua): at the place the window asks for beside its item, or else at the pointer;
// always on the screen, and out from under the pointer.
const mouse = { x: 0, y: 0 };
const within = (x, y, w, h) => [Math.max(0, Math.min(innerWidth - w, x)), Math.max(0, Math.min(innerHeight - h, y))];
const dodge = (x, y, w, h) => (mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h ? [x, mouse.y <= innerHeight / 2 ? mouse.y + 5 : mouse.y - h - 5] : [x, y]);
function put(m, w, h) {
  const { at, by } = now; let x, y;
  if (by) {
    x = (at.left + at.right) / 2 + by.x - (by.across === 'left' ? 0 : by.across === 'right' ? w : w / 2);
    y = (at.top + at.bottom) / 2 + by.y - (by.down === 'top' ? 0 : by.down === 'bottom' ? h : h / 2);
    [x, y] = dodge(...within(x, y, w, h), w, h);
  } else [x, y] = within(...dodge(mouse.x - w / 2, mouse.y <= innerHeight / 2 ? mouse.y + 34 : mouse.y - 14 - h, w, h), w, h);
  m?.call('setTooltipPosition', Math.round(x), Math.round(y));
}
addEventListener('pointermove', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (now?.by && now.leaves && (mouse.x < now.at.left || mouse.x > now.at.right || mouse.y < now.at.top || mouse.y > now.at.bottom)) hideTip();
}, { capture: true });
export function hideTip(from) { if (!now || (from && now.from !== from)) return; now = null; turn++; system?.then((m) => m.call('hideAllTooltips')); }
// from: the window; text: what it said.
export async function tip(from, text) {
  const [what, a] = parts(text); if (what === 'hideTooltip') return hideTip(from); if (what !== 'showTooltip') return;
  const [kind, data, X, Y, W, H, dx, dy, id, , across, down, auto, stays] = a, n = (v) => (Number(v) === -9999 ? 0 : Number(v) || 0);
  const x = n(X), y = n(Y), w = n(W), h = n(H), part = w ? null : from.part(id), at = from.rect(part ? part.bounds(part.toStage()) : [x, x + w, y, y + h]); if (!data || data === 'undefined') return;
  const one = from.rect([0, 1, 0, 1]), size = one.right - one.left, by = n(auto) === 1 ? null : { x: n(dx) * size, y: n(dy) * size, across, down };
  let show = data.replaceAll('&#44;', ',');
  if (Number(kind) === ITEM) { const r = itemRow(Number(data)); if (!r) return; show = table({ Name: r.Name, Description: r.Description || '', Slot: 0, IconId: r['Icon ID'], ImageTintValue: -1, MemberPrice: r.PurchasePrice, NonmemberPrice: r.PurchasePrice, PurchaseType: 'CoinStore' }); }
  else if (Number(kind) !== LABEL || !show.trim() || show === '-1' || isMade(show.split('|')[0])) return;
  now = { from, at, by, leaves: n(stays) === 0 && !!(w || part), id: Number(kind) === ITEM ? data : null }; const mine = ++turn, m = await layer();
  if (mine === turn && !from.closed) m.call('showToolTip', Number(kind), show, 0, 'tip');
}
