// node tools/test-cards.mjs [matches]: plays the decks of Card Assault against each other and checks after every step that no card is lost or doubled.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GOAL, Match } from '../web/src/cards/rules.js';
import { Opponent } from '../web/src/cards/ai.js';

const N = Number(process.argv[2] ?? 30), D = JSON.parse(readFileSync(join(import.meta.dirname, '../web/assets/cards/cards.json'))); let bad = 0, steps = 0;
let seed = 7; const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const check = (ok, what) => { if (!ok && bad++ < 10) console.log('WRONG:', what); };
const used = new Set(), turns = [], wins = {};
const chance = { choose: (m, s, options) => options[Math.floor(random() * options.length)] };        // does anything that is allowed
async function play(a, b, start = [], me = new Opponent()) {
  const ai = new Opponent(), extra = start.filter((id) => id !== '?' && !D.decks[b]?.cards.some(([x]) => x === id)).length;
  const deck = (k) => (Array.isArray(k) ? k : D.decks[k].cards), m = new Match({ cards: D.cards, decks: [deck(a), deck(b)], who: [me, ai], start: [[], start], random, tell: async (what, x) => { steps++; if (what === 'ability' || what === 'tactic' || what === 'gems') used.add(x.card.id + ':' + what);
    if (['phase', 'done', 'turn'].includes(what)) m.sides.forEach((S, s) => { const all = [S.deck, S.hand, S.discard, S.stock, S.slots.filter(Boolean), ...S.scored].flat(), side = m.battle?.side[s]; const n = all.length + (side ? side.flips.length + side.tactics.length : 0);
      check(n === 40 + (s ? extra : 0) && new Set(all.map((c) => c.key)).size === all.length, `${a}-${b}: ${n} cards after ${what}`); check(S.force >= 0 && S.credits >= 0, 'spent too much'); }); } });
  const o = await m.run(); check(m.score(o.won) >= GOAL || m.turn >= 150, `${a}-${b} ended at ${m.score(0)}:${m.score(1)}`); turns.push(m.turn); return [o.won, m.turn];
}
const own = ['R', 'S', 'U', 'I'], foes = Object.keys(D.decks).filter((k) => k.length > 1);
for (const d of own) for (const f of foes) { let w = 0, t = 0; for (let i = 0; i < N; i++) { const [won, n] = await play(d, f); w += !won; t += n; } wins[`${d} against ${f}`] = [Math.round(100 * w / N) + '%', Math.round(t / N)]; }
for (const s of D.series) for (const x of s.stages) if (x.start.length) for (let i = 0; i < 3; i++) await play('R', x.foe, x.start);
for (const a of Object.keys(D.decks)) for (const b of foes) for (let i = 0; i < 3; i++) await play(a, b, [], chance);
// every card of the game: decks of whatever comes, played by chance and by the opponent's wits
const any = () => { const l = Object.keys(D.cards), out = []; while (out.length < 20) out.push([l.splice(Math.floor(random() * l.length), 1)[0], 2]); return out; };
for (let i = 0; i < 40 * N; i++) await play(any(), any(), [], i % 2 ? chance : new Opponent());
console.log(Object.entries(wins).map(([k, [w, t]]) => `${k}: ${w} won, ${t} turns`).join('\n'));
const able = Object.entries(D.cards).flatMap(([id, c]) => [...(c.kind === 'tactic' ? [id + ':tactic'] : []), ...(c.fx ?? []).flatMap((x) => (x.on === 'gems' ? [id + ':gems'] : x.on === 'pay' || x.on === 'force' ? [id + ':ability'] : []))]);
console.log('never used:', able.filter((x) => !used.has(x)).join(' ') || 'nothing'); console.log(`${turns.length} matches, ${steps} steps, longest ${Math.max(...turns)} turns, ${turns.filter((n) => n > 40).length} over 40, ${bad} wrong`); process.exit(bad ? 1 : 0);
