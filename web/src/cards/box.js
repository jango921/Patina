// The cards a player has and the decks made of them, and the window to build decks in. The window looks like the original's "Collection" (youtube.com/watch?v=lplZWqR5JvY);
// its deck builder is filmed nowhere, so the list of the deck beside it is ours. Everybody has the four starter decks (the films show four, with a lock on their cards); three of a card come with each campaign stage that is won for the first time,
// and the five bonus cards with the grades of the Scoundrel (text 54013; which comes with which grade is ours: in the order of the texts 53820 to 53824).
import { saves } from '../saves.js';
import { rankOf } from '../classes.js';
import { SCOUNDREL, classOf, gradeOf } from '../ranks.js';
import { addSounds, gameSound } from '../audio.js';
import { DECK, MOST } from './rules.js';
import { cardFace, cardLook, cardTable, el } from './face.js';

const STARTERS = ['R', 'S', 'U', 'I'], ROOM = 6, MUSIC = 2866, CLICK = 2818, OVER = 2819;
const read = () => { let s = null; try { s = JSON.parse(saves.cwaCards); } catch {} return { won: {}, own: {}, decks: [], use: 'R', seen: 0, ...(s && typeof s === 'object' ? s : {}) }; };
const keep = (s) => { saves.cwaCards = JSON.stringify(s); };
export const wonStages = () => read().won;
export function owned(T) { const n = { ...read().own }; for (const k of STARTERS) for (const [id, x] of T.decks[k].cards) n[id] = (n[id] ?? 0) + x; T.bonus.slice(0, gradeOf(rankOf(classOf(SCOUNDREL))) - 1).forEach((id) => { n[id] = (n[id] ?? 0) + MOST; }); for (const id in n) { if (!T.cards[id]) delete n[id]; else n[id] = Math.min(n[id], MOST); } return n; }
// Keeps a won stage; the first time it gives its cards. Returns how many.
export function winStage(T, stage, score) { const s = read(), first = !(stage.short in s.won); keep({ ...s, won: { ...s.won, [stage.short]: Math.max(score, s.won[stage.short] ?? 0) }, own: first ? { ...s.own, [stage.prize]: (s.own[stage.prize] ?? 0) + MOST } : s.own }); return first ? MOST : 0; }
const size = (cards) => cards.reduce((n, [, x]) => n + x, 0);
const fits = (T, cards) => { const have = owned(T); return size(cards) === DECK && cards.every(([id, n]) => n <= (have[id] ?? 0)); };
// the deck he plays with
export function deckInUse(T) { const s = read(), d = STARTERS.includes(s.use) ? null : s.decks[s.use]; return d && fits(T, d.cards) ? { name: d.name, cards: d.cards } : T.decks[STARTERS.includes(s.use) ? s.use : 'R']; }

const FACTIONS = ['S', 'I', 'H', 'U', 'R'], KINDS = ['unit', 'resource', 'tactic'], NONE = () => ({ text: '', f: '', kind: '', cost: [0, 9], a: [0, 9], d: [0, 9] });
let open = null;
export async function openBox(closed = () => {}) {
  if (open) return; open = {}; const [T] = await Promise.all([cardTable(), cardLook(), addSounds('./assets/audio-cards.json')]).catch((e) => { open = null; throw e; }), have = owned(T), quit = new AbortController(), on = { signal: quit.signal };
  const view = el('div', 'cardbox'), tabs = el('div', 'tabs'), pool = el('div', 'pool'), side = el('div', 'deck'), filters = el('div', 'filters'), big = el('div', 'big'), search = el('input'); view.append(el('h2', '', 'Collection'), tabs, pool, side, filters, big); document.body.append(view); gameSound('play', MUSIC);
  { const o = read(); keep({ ...o, decks: o.decks.map((d) => ({ ...d, cards: d.cards.filter(([id]) => T.cards[id]) })) }); }   // a card that is no longer in the table
  let at = read().use, s = read(), want = NONE(); const name = (d) => d.name.replace('*', '');
  const button = (text, f, kind = '') => { const b = el('button', kind, text); b.onclick = () => { gameSound('play', CLICK); f(); }; return b; };
  const current = () => (STARTERS.includes(at) ? { ...T.decks[at], fixed: true } : s.decks[at]), store = () => { keep({ ...read(), decks: s.decks, use: s.use }); s = read(); };
  const close = () => { quit.abort(); gameSound('stop', MUSIC); view.remove(); open = null; closed(); };
  const change = (id, by) => { const d = current(); if (d.fixed) return; const l = new Map(d.cards), n = (l.get(id) ?? 0) + by; if (n < 0 || n > (have[id] ?? 0) || (by > 0 && size(d.cards) >= DECK)) return; if (n) l.set(id, n); else l.delete(id); d.cards = [...l]; store(); gameSound('play', CLICK); draw(); };
  const order = (a, b) => KINDS.indexOf(T.cards[a].kind) - KINDS.indexOf(T.cards[b].kind) || T.cards[a].cost - T.cards[b].cost || T.cards[a].name.localeCompare(T.cards[b].name);
  const show = (e, id) => { e.onpointerenter = () => { gameSound('play', OVER); const r = e.getBoundingClientRect(); big.replaceChildren(cardFace(id, T.cards[id])); big.classList.toggle('left', r.left > innerWidth / 2); big.classList.add('on'); }; e.onpointerleave = () => big.classList.remove('on'); };
  const passes = (c) => (!want.f || c.f === want.f) && (!want.kind || c.kind === want.kind) && ['cost', 'a', 'd'].every((k) => (want[k][0] === 0 && want[k][1] === 9) || (c[k] >= want[k][0] && c[k] <= want[k][1])) && `${c.name} ${c.type} ${c.text}`.toLowerCase().includes(want.text);
  search.oninput = () => { want.text = search.value.trim().toLowerCase(); cards(true); };
  function cards(top) { const d = current(), inDeck = new Map(d.cards), scroll = top ? 0 : pool.scrollTop;
    pool.replaceChildren(...Object.keys(have).filter((id) => passes(T.cards[id])).sort(order).map((id) => { const c = el('div', 'slot'), used = inDeck.get(id) ?? 0; c.append(cardFace(id, T.cards[id]), el('div', 'left', d.fixed ? have[id] : `${used}/${have[id]}`)); c.classList.toggle('none', !d.fixed && used >= have[id]); c.oncontextmenu = (e) => e.preventDefault(); show(c, id); c.onclick = () => change(id, 1); return c; })); pool.scrollTop = scroll; }
  function sieve() {
    const label = el('label', '', 'Search'); label.append(search); const group = (title, ...l) => { const g = el('div', 'group'); if (title) g.append(el('h4', '', title)); g.append(...l); return g; }, pick = (k, v, pic, title) => { const b = button('', () => { want[k] = want[k] === v ? '' : v; sieve(); cards(true); }, want[k] === v ? 'on' : ''); b.style.backgroundImage = pic; b.title = title; return b; };
    const span = (k) => [0, 1].map((i) => { const e = el('div', `span ${k}`), step = (n) => button('', () => { const v = want[k][i] + n; if (v < 0 || v > 9 || (i ? v < want[k][0] : v > want[k][1])) return; want[k][i] = v; sieve(); cards(true); }), b = el('div'); b.append(step(1), step(-1)); e.append(el('b', '', want[k][i]), b); return e; }), url = (x) => `url(./assets/cards/${x}.webp)`;
    filters.replaceChildren(label, group('', ...FACTIONS.map((k) => pick('f', k, k === 'H' ? 'linear-gradient(135deg, #ffc24a, #a8640c)' : url('sign-' + k), { S: 'Separatist', I: 'Independent', H: 'Heroes', U: 'Underworld', R: 'Republic' }[k]))), group('', pick('kind', 'unit', url('credits'), 'Units'), pick('kind', 'resource', 'linear-gradient(#9ec3e6, #3c5f86)', 'Resources'), pick('kind', 'tactic', 'radial-gradient(#fff, #ffe08a 30%, transparent 62%)', 'Tactics')),
      group('Cost', ...span('cost')), group('Attack/Defense', ...span('a'), ...span('d')), button('Reset', () => { want = NONE(); search.value = ''; sieve(); cards(true); }), button('Exit', close));
  }
  function draw() {
    const d = current(), n = size(d.cards);
    tabs.replaceChildren(...STARTERS.map((k) => button(name(T.decks[k]) + (s.use === k ? ' ✓' : ''), () => { at = k; draw(); }, at === k ? 'on' : '')), ...s.decks.map((x, i) => button(x.name + (s.use === i ? ' ✓' : ''), () => { at = i; draw(); }, at === i ? 'on' : '')),
      ...(s.decks.length < ROOM ? [button('+ New deck', () => { s.decks = [...s.decks, { name: `Deck ${s.decks.length + 1}`, cards: d.cards.map((x) => [...x]) }]; at = s.decks.length - 1; store(); draw(); })] : []));
    cards();
    const head = el('div', 'head'), ready = n === DECK && fits(T, d.cards);
    if (d.fixed) head.append(el('b', '', name(d))); else { const i = el('input'); i.value = d.name; i.maxLength = 20; i.onchange = () => { d.name = i.value.trim() || d.name; store(); draw(); }; head.append(i); } head.append(el('span', n === DECK ? 'full' : '', `${n} / ${DECK}`));
    const list = el('div', 'list'); for (const [id, x] of [...d.cards].sort((a, b) => order(a[0], b[0]))) { const r = el('div', `row f${T.cards[id].f}`); r.append(el('em', '', T.cards[id].kind === 'resource' ? '–' : T.cards[id].cost), el('span', '', T.cards[id].name), el('b', '', `x${x}`)); show(r, id); r.onclick = () => change(id, -1); list.append(r); }
    const use = button(s.use === at ? 'In use' : 'Use this deck', () => { s.use = at; store(); draw(); }, 'use'); use.disabled = !ready || s.use === at;
    side.replaceChildren(head, list, el('p', '', d.fixed ? 'A starter deck stays as it is. "New deck" makes a copy you can change.' : `Click a card to add it, click a line to take it out. ${DECK} cards, ${MOST} of a kind at most.`), use,
      ...(d.fixed ? [] : [button('Delete', () => { s.decks = s.decks.filter((_, i) => i !== at); if (typeof s.use === 'number') s.use = s.use === at ? 'R' : s.use > at ? s.use - 1 : s.use; at = s.use; store(); draw(); }, 'drop')]));
  }
  addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.stopImmediatePropagation(); close(); } else if (e.target.tagName !== 'INPUT') e.stopPropagation(); }, { ...on, capture: true });
  open = { close }; sieve(); draw();
}
