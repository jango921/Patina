// "Learn to Play": Captain Rex's tutorial, step by step as it is filmed (youtube.com/watch?v=k6-Y4WV3s7I, 2:26 to 5:16). What he says is in the unpublished card table (T.lesson).
// Every step waits for its moment ("ask:<why>" or "<what happens>:<side>"), shows its pop-ups, and lets the player do just one thing. The decks are laid so that everything comes as in the film;
// the three cards turned over there that we have no picture of are others with the same holocrons.
const DECK = { me: 'padme recusant cadet malevolence assault malevolence clone r2 hahsoka swarm battleship clone nute cadet clone cadet', rex: 'starhawk pirate claw cody bobaboy cato lizard aurra sugi pirate claw', hand: ['sidious'], his: ['shahan', 'greedo', 'teeva', 'claw', 'pirate'] };
export function preset(m) {
  const [me, rex] = m.sides, put = (list) => (typeof list === 'string' ? list.split(' ') : list).map((id) => m.make(id)), up = (id) => m.make(id, { up: true });
  me.deck = put(DECK.me).reverse(); rex.deck = put(DECK.rex).reverse(); me.hand = put(DECK.hand); rex.hand = put(DECK.his); me.stock = put(['cadet', 'clone', 'r2']); rex.stock = put(['pirate', 'claw']);
  me.slots = [up('stap'), up('b2'), null]; rex.slots = [up('starhawk'), null, null]; me.scored = [2, 1, 3].map((n) => put(Array(n).fill('cadet'))); rex.scored = [3, 4, 3].map((n) => put(Array(n).fill('pirate'))); m.turn = 1; m.active = 0;
}
// Rex plays what he plays in the film
export const rexPlays = { choose: (m, s, options, why) => { const end = options.at(-1), id = (...l) => l.map((x) => options.find((o) => o.card?.id === x && !(o.slot > (x === 'teeva' ? 1 : 0)) && !(x === 'teeva' && o.slot !== 1))).find(Boolean);
  return (why === 'stock' ? options.find((o) => ['claw', 'pirate'].includes(o.card?.id)) : why === 'set' ? id('shahan', 'greedo', 'teeva') : why === 'go' || why === 'patrol' ? options.find((o) => o.slot === 0) : null) ?? end; } };

const go = (slot) => (o) => o.do === 'go' && o.slot === slot, end = (o) => o.do === 'end', card = (what, id, slot) => (o) => o.do === what && o.card.id === id && (slot === undefined || o.slot === slot);
// [moment, the numbers of his pop-ups, what may be done then (null: it goes on with OK), by itself]
const STEPS = [
  ['ask:go', [1, 2, 3, 4], go(1)], ['ask:go', [5, 6], go(0)], ['ask:tacticDone', [], end, true], ['result', [7]], ['score:0', [8]], ['ask:goDone', [9], end],
  ['battle', [10]], ['ask:tacticDone', [11], end], ['result', [12]], ['done', [13]],
  ['turn:0', [14]], ['phase', [15]], ['ask:stock', [16, 17], card('stock', 'assault')], ['credits:0', [18]], ['ask:set', [19, 20], card('ability', 'assault')], ['ask:setDone', [21], end], ['ask:patrol', [22], go(1)], ['ask:goDone', [23], end],
  ['patrol:1', [24]], ['ask:stock', [25], card('stock', 'malevolence')], ['ask:set', [26], card('unit', 'hahsoka', 0)], ['ask:setDone', [27], end], ['ask:go', [28], go(0)], ['ask:tactic', [29, 30], card('tactic', 'swarm')], ['ask:tacticDone', [], end, true], ['result', [31]], ['score:0', [32]],
  ['ask:go', [33], go(1)], ['ask:tacticDone', [34], end], ['result', [35]], ['over', [36, 37]],
];
// show(number, needsOk): puts a pop-up on the screen; the promise it gives is kept when OK was clicked
export class Lesson {
  constructor(show) { Object.assign(this, { show, at: 0 }); }
  async step(moment) { const s = STEPS[this.at]; if (!s || s[0] !== moment) return null; this.at++; for (const [k, n] of s[1].entries()) await this.show(n, !(s[2] && k === s[1].length - 1)); return s; }
  async happens(what, side) { if (STEPS[this.at]?.[0] === what) await this.step(what); else await this.step(`${what}:${side}`); }
  // which of the options may be used now, and whether that happens by itself
  async ask(options, why) { const s = await this.step('ask:' + why); if (!s) return { allowed: options }; const allowed = options.filter(s[2]); return { allowed: allowed.length ? allowed : options, itself: s[3] }; }
}
