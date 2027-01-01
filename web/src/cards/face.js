// One card as it is seen: the real frame and picture (tools/build-cards.mjs) with the words and numbers on it. Where they stand and how large was measured in films of the real game.
export const DIR = './assets/cards/';
let table = null;
export const cardTable = () => (table ??= fetch(DIR + 'cards.json').then((r) => { if (!r.ok) throw new Error('no cards'); return r.json(); }).catch((e) => { table = null; throw e; }));
const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = new URL('./cards.css', import.meta.url).href;
const lettering = new FontFace('Bombardier', 'url(./assets/ui/bombardier.ttf)');
export async function cardLook() { if (!style.isConnected) { const there = new Promise((ok) => { style.onload = style.onerror = ok; }); document.head.append(style); await there; } await lettering.load().then(() => document.fonts.add(lettering), () => {}); }

export const el = (tag, name, text) => { const e = document.createElement(tag); if (name) e.className = name; if (text !== undefined) e.textContent = text; return e; };
const SIGN = { r: 'gem-r', y: 'gem-y', g: 'gem-g', b: 'gem-b', c: 'credits', R: 'sign-R', S: 'sign-S', U: 'sign-U', I: 'sign-I' }, DRAWN = { f: 'force', '>': 'arrow' };
// "{c}2 {>} Draw a card." with the signs as pictures
export function words(text) {
  const box = el('span');
  for (const part of text.split(/(\{.\}|\n|[+-]\d+ (?:attack|defense)|Collect \d|Overwhelm)/)) {
    const k = /^\{(.)\}$/.exec(part)?.[1];
    if (k) { const s = el('i', DRAWN[k] ?? SIGN[k].split('-')[0]); if (SIGN[k]) s.style.backgroundImage = `url(${DIR}${SIGN[k]}.webp)`; box.append(s); } else if (part === '\n') box.append(el('br')); else if (/^[+-]\d/.test(part)) box.append(el('b', '', part)); else if (/^(Collect|Overwhelm)/.test(part)) box.append(el('u', '', part)); else box.append(part);
  }
  return box;
}
// up: with its face. The numbers of a unit can be changed later: e.a, e.d
export function cardFace(id, d) {
  const f = el('div', `face f${d.f}`); f.style.backgroundImage = `url(${DIR}${id}.webp)`;
  f.append(el('div', 'name', d.name), el('div', 'type', d.type)); if (d.name.length > 19) f.firstChild.classList.add('long');
  if (d.bare && d.kind !== 'resource') f.append(el('div', `cost ${d.kind}`, d.cost));
  if (d.kind === 'unit') { f.a = el('div', 'num a', d.a); f.d = el('div', 'num d', d.d); f.append(f.a, f.d); }
  // a short text is written large, a long one small, as on the real cards
  const t = el('div', 'text'), lines = (w) => d.text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.replace(/\{.\}/g, '##').length / w)), 0), size = [11.5, 10.5, 9.5, 8.6, 7.8, 7, 6.4].find((s) => lines(158 / (s * 0.56)) * s * 1.2 <= 48) ?? 5.8;
  t.style.fontSize = size + 'px'; t.append(words(d.text)); f.append(t);
  const ours = [d.n === 'o' && 'numbers', d.t === 'o' && 'ability'].filter(Boolean); if (ours.length) { const m = el('div', 'ours', 'Patina'); m.title = `The ${ours.join(' and ')} of this card ${ours[0] === 'numbers' ? 'are' : 'is'} ours: the original's could not be read anywhere.`; f.append(m); }
  return f;
}
