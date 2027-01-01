// The rules of Card Assault, without anything to see: who may do what, and what then happens. Two sides, each with something that decides for it (the player, or ai.js).
// Where they come from: films of the real game. Its tutorial explains a turn (youtube.com/watch?v=k6-Y4WV3s7I), a whole match shows the rest (MxZ0AmGgqQU, vNIKPEUHNq8):
//   six cards at the start, which may be redrawn once; who begins varies, and the beginner draws nothing in the first turn.
//   Ready Phase: the units are readied, two cards drawn. Set Phase: one card to the inventory (resources lie face up, all others face down), then every card there gives a credit to play units or use abilities with;
//   a unit can be played onto one of the own, which is "relieved". Go Phase: each ready unit attacks the one opposite, or patrols and scores a card if nobody is there. END is always clicked, even if nothing is left to do.
//   Battle: each side gets a Force for every card in its inventory; both play tactics in turn until both pass; then each flips the top card of its deck, and every holocron on it adds one.
//   Higher attack: the defender is destroyed and the attacker scores. The same: both are destroyed, nobody scores. Lower: the attacker is destroyed. Twelve scored cards win.
//   "Collect N" counts the pile behind that unit, not the whole score: in the film Gundark (Collect 3) scores one card only, with seven scored in all but one behind it.
// Ours, because nothing shows it: what a stun does (the unit is exhausted and stays so through its next Ready Phase), that a destroyed unit still finishes the battle it is in, that no limit to the hand exists,
// and that a card scored when deck and discard pile are empty comes out of the hand.
export const SLOTS = 3, GOAL = 12, HAND = 6, DRAW = 2, DECK = 40, MOST = 3, LAST = 150;
const other = (s) => 1 - s, ALL = [0, 1, 2], END = { do: 'end' };
class Over extends Error {}

export class Match {
  // cards: the table; decks: two lists of [id, how many]; who: two deciders with choose(match, side, options, why, more); tell(what, more): waits until it was shown.
  // first: who begins (by chance if left out). preset: a match that is already going on (the tutorial): see there.
  constructor({ cards, decks, who, tell = async () => {}, random = Math.random, start = [[], []], first = null, preset = null }) {
    Object.assign(this, { cards, who, tell, random, start, first, preset, turn: 0, active: 0, phase: 'R', step: null, battle: null, over: null, last: 0, scoredAt: 0 });
    this.sides = [0, 1].map((s) => ({ deck: preset ? [] : decks[s].flatMap(([id, n]) => Array.from({ length: n }, () => this.make(id))), hand: [], discard: [], stock: [], slots: [null, null, null], scored: [[], [], []], credits: 0, force: 0, played: 0, heroes: 0, best: 0 }));
  }
  make(id, more) { return { key: ++this.last, id, up: false, ...more }; }
  def(c) { return this.cards[c.id]; }
  score(s) { return this.sides[s].scored.reduce((n, l) => n + l.length, 0); }
  shuffle(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
  async choose(s, options, why, more) { const o = await this.who[s].choose(this, s, options, why, more); if (!options.includes(o)) throw new Error('not allowed'); return o; }

  // ---- what a unit is worth now ----
  has(c, what) { const d = this.def(c); return (what.f ? d.f === what.f : true) && (what.kind ? d.kind === what.kind : true) && (what.type ? what.type.split('|').some((t) => d.type.split(', ').includes(t)) : true); }
  enough(x, s, i) { return !x.collect || this.sides[s].scored[i].length >= x.collect; }
  *statics(side) { const X = this.sides[side]; for (const i of ALL) { const u = X.slots[i]; if (u) for (const x of this.def(u).fx) if (x.on === 'static') yield [x, u, i]; } for (const c of X.stock) if (c.up) for (const x of this.def(c).fx) if (x.on === 'static') yield [x, c, -1]; }
  stat(s, i, k, role = null) {
    const u = this.sides[s].slots[i]; if (!u) return 0; let n = this.def(u)[k] + (k === 'a' ? u.more ?? 0 : 0);
    for (const side of [0, 1]) for (const [x, c, at] of this.statics(side)) {
      if (!x[k] || (x.when && x.when !== role) || (x.mine === 'tired' && !c.tired) || (at >= 0 && !this.enough(x, side, at))) continue;
      const mine = side === s, self = c === u; if (((x.who === 'me' && self) || (x.who === 'others' && mine && !self) || (x.who === 'allies' && mine)) && this.has(u, x)) n += x[k];
    }
    return Math.max(0, n);
  }
  // the same in the battle that is going on
  power(s) { const b = this.battle, x = b.side[s], by = s === b.by, k = by ? 'a' : 'd'; return Math.max(0, this.stat(s, b.at, k, by ? 'attacking' : 'defending') + x[k] + x.gems); }
  // what a unit costs there: some are cheaper beside certain allies, or when they relieve a certain one
  cost(s, c, slot) { const d = this.def(c), S = this.sides[s]; let n = d.cost; for (const x of d.fx) if (x.less && ((x.ally && S.slots.some((u, i) => u && i !== slot && this.has(u, { type: x.ally }))) || (x.relieves && S.slots[slot] && this.has(S.slots[slot], { type: x.relieves })))) n -= x.less; return Math.max(0, n); }

  // ---- cards on the move ----
  async top(s) {
    const S = this.sides[s];
    if (!S.deck.length && S.discard.length) { S.deck = this.shuffle(S.discard.splice(0)); S.deck.forEach((c) => { c.up = false; }); await this.tell('shuffle', { side: s }); }
    return S.deck.pop() ?? null;
  }
  async draw(s, n = 1) { for (; n > 0; n--) { const c = await this.top(s); if (!c) return; this.sides[s].hand.push(c); await this.tell('draw', { side: s, card: c }); } }
  async gain(s, i, n = 1) {
    for (; n > 0; n--) { if (this.battle?.noScore) return; const S = this.sides[s], c = (await this.top(s)) ?? S.hand.pop() ?? S.stock.pop(); if (!c) return; this.clean(c); S.scored[i].push(c); this.scoredAt = this.turn; await this.tell('score', { side: s, slot: i, card: c }); if (this.score(s) >= GOAL) { this.over = { won: s }; throw new Over(); } }
  }
  clean(c) { c.up = false; for (const k of ['tired', 'stun', 'more', 'brief', 'spent']) delete c[k]; return c; }
  away(s, c) { this.sides[s].discard.push(this.clean(c)); }
  async fetch(s, c) { this.sides[s].hand.push(this.clean(c)); await this.tell('back', { side: s, card: c }); }
  async enter(s, i, c) {
    const S = this.sides[s], old = S.slots[i]; if (old) { S.slots[i] = null; this.away(s, old); await this.tell('relieved', { side: s, slot: i, card: old, by: c }); }
    S.slots[i] = c; c.up = true; c.tired = this.held(s, i, true); S.played++; if (this.def(c).f === 'H') S.heroes++;
    await this.tell('unit', { side: s, slot: i, card: c, old }); if (old) for (const x of this.def(old).fx) if (x.on === 'relieved') await this.act(x.do, { s, i, u: old });
    await this.on('enter', s, i);
  }
  held(s, i, entering = false) { for (const [x, c, at] of this.statics(other(s))) if (x.holds && (x.holds === 'enter' ? entering && c.tired : at === i)) return true; return false; }
  // ready: a stunned one only if that is what it says
  async freshen(s, i) { const u = this.sides[s].slots[i]; if (!u?.tired) return; u.tired = false; delete u.stun; await this.tell('ready', { side: s, slot: i, card: u }); await this.on('readied', s, i); }
  async stun(s, i) { const u = this.sides[s].slots[i]; if (u && !u.stun && !this.guarded(s, i)) { u.stun = true; u.tired = true; await this.tell('stun', { side: s, slot: i, card: u }); } }
  guarded(s, i) { const u = this.sides[s].slots[i]; for (const [x, c] of this.statics(s)) if (x.guards && (x.guards === 'me' ? c === u && this.sides[s].stock.some((r) => r.up && this.has(r, { type: 'Location' })) : c !== u && this.def(u).f === x.guards)) return true; return false; }
  async destroy(s, i) {
    const S = this.sides[s], u = S.slots[i]; if (!u || this.guarded(s, i)) return;
    for (const [c, k] of [...S.stock.filter((c) => c.up).map((c) => [c, -1]), ...S.slots.map((c, k) => [c, k])]) { const x = c && c !== u && !c.tired && this.def(c).fx.find((f) => f.on === 'saves'); if (!x || !(await this.may(s, c))) continue;
      if (x.turn) c.up = false; else c.tired = true; await this.tell('ability', { side: s, slot: k, card: c }); if (x.to === 'hand') { S.slots[i] = null; await this.fetch(s, u); } return; }
    S.slots[i] = null; await this.tell('destroyed', { side: s, slot: i, card: u }); const then = this.def(u).fx.filter((x) => x.on === 'destroyed'); this.away(s, u);
    for (const x of then) if (x.do[0][0] === 'toHand') { S.discard.splice(S.discard.indexOf(u), 1); await this.fetch(s, u); } else await this.act(x.do, { s, i, u });
    await this.on('allyDestroyed', s, i);
  }
  async may(s, card) { const use = { do: 'use', card }; return (await this.choose(s, [use, END], 'react', card)) === use; }

  // Something happened to the unit of side s at place i. Its own abilities hear the plain names, those of its allies and of the resources in play the ones with "ally", the other side's "foePatrol".
  async on(name, s, i, { by = 0, attacking = false, side = s } = {}) {
    const S = this.sides[side], u = this.sides[s].slots[i], from = /^ally|^foe/.test(name) ? [...S.slots.map((c, k) => [c, k]), ...S.stock.filter((c) => c.up).map((c) => [c, -1])] : [[u, i]];
    for (const [c, k] of from) for (const x of c ? this.def(c).fx : []) {
      if (x.on !== name || (k === i && /^ally/.test(name) && !x.self) || (x.mine === 'tired' && !c.tired) || (k >= 0 && !this.enough(x, side, k)) || (x.by && by < x.by) || (x.attacking && !attacking) || ((x.type || x.f) && u && !this.has(u, x)) || (k < 0 ? !c.up : S.slots[k] !== c)) continue;
      if (x.needs === 'cost1' && !S.hand.some((h) => this.def(h).kind === 'unit' && this.def(h).cost === 1)) continue; if (x.needs === 'stunned' && !S.slots.some((v) => v?.stun)) continue;
      if (x.may && !(await this.may(side, c))) continue; if (x.turn) { c.up = false; c.tired = false; } if (k !== i || x.may) await this.tell('ability', { side, slot: k, card: c });
      await this.act(x.do, { s: side, i: k >= 0 && x.self ? k : i, u: k >= 0 ? c : null });
    }
  }

  // ---- abilities ---- what: [[name, ...]]; s, i: whose, and at which place; u: the unit it belongs to; c: the card that does it
  spots(s, f = () => true) { return this.sides[s].slots.flatMap((u, i) => (u && f(u, i) ? [{ do: 'pick', side: s, slot: i }] : [])); }
  empty(s) { return this.sides[s].slots.flatMap((u, i) => (u ? [] : [{ do: 'pick', side: s, slot: i }])); }
  // the units of the other side an ability may be used on
  targets(s, f, i = -1) { const S = this.sides[s], F = other(s), at = this.battle?.at ?? i;
    return this.spots(F, (u, k) => (!f.stun || u.stun) && (!f.tired || u.tired) && (!f.elsewhere || k !== at) && (f.weak === undefined || this.stat(F, k, 'd') <= (f.weak === 'me' ? this.stat(s, i, 'a') : f.weak)) && (!f.frail || this.stat(F, k, 'd') <= 1 || this.stat(F, k, 'a') <= 1)
      && (!f.facing || (S.slots[k] && k !== i && this.has(S.slots[k], { type: f.facing }))) && (!f.facingReady || (S.slots[k] && (!S.slots[k].tired || k === this.battle?.at)))); }
  piles(s) { return this.sides[s].scored.flatMap((l, slot) => (l.length ? [{ do: 'pile', side: s, slot }] : [])); }
  async pick(s, l, why) { return l.length ? this.choose(s, l, why) : null; }
  takes(l, f = () => true) { return l.filter(f).map((card) => ({ do: 'take', card })); }
  async kill(s, k) { const b = this.battle; if (b && k === b.at) b.side[s].doomed = true; else await this.destroy(s, k); }
  async toss(s, n, what = {}, end = false) { const S = this.sides[s], out = []; while (out.length < n) { const l = this.takes(S.hand, (c) => this.has(c, what)); if (!l.length) break; const o = await this.choose(s, end ? [...l, END] : l, 'discard'); if (o === END || o.do === 'end') break; S.hand.splice(S.hand.indexOf(o.card), 1); this.away(s, o.card); out.push(o.card); await this.tell('hand', { side: s }); } return out; }
  // may this be done at all? (only for what is paid with credits)
  useful([name, x], s, i) {
    const F = this.sides[other(s)], S = this.sides[s], foe = F.slots[i];
    return name === 'foeAttacks' ? !!foe && !foe.tired : name === 'kill' || name === 'stun' ? this.targets(s, x, i).length > 0 : name === 'move' ? (x === 'own' ? S : F).slots.some(Boolean) && (x === 'own' ? S : F).slots.some((u) => !u) : name === 'swap' ? (x === 'own' ? S : F).slots.filter(Boolean).length > 1
      : name === 'ready' ? S.slots.some((u, k) => u?.tired && !u.stun && !(x.not && k === i) && this.has(u, x)) : name === 'freeAttack' ? S.slots.some((u, k) => u && !u.tired && F.slots[k]) : name === 'foeOfAttacks' ? S.slots.some((u, k) => u && F.slots[k] && !F.slots[k].tired) : name === 'sendHome' ? S.slots.some((u, k) => u && F.slots[k] && this.has(u, { f: x }))
      : name === 'scoreFree' ? S.slots.some((u, k) => u && !F.slots[k] && this.has(u, { type: x })) : name === 'fetch' ? S.discard.some((c) => this.has(c, x)) : name === 'free' ? (x.from ? S.discard : S.hand).some((c) => this.def(c).kind === 'unit' && this.has(c, x)) : name === 'cover' ? F.stock.some((c) => c.up) : name === 'shift' ? this.piles(0).length + this.piles(1).length > 0 : name === 'renew' ? S.hand.length > 0 : true;
  }
  async act(what, ctx) {
    const { s, i, u = null, c = null } = ctx, S = this.sides[s], foe = other(s), F = this.sides[foe], b = this.battle, mine = b?.side[s], by = b?.by === s;
    const add = async (a, d = 0) => { if (!mine) return; mine.a += a; mine.d += d; await this.tell('power'); }, me = b ? S.slots[b.at] : null;
    for (const [name, x, y, z] of what) {
      if (name === 'att') await add(x); else if (name === 'def') await add(0, x);
      else if (name === 'plus') { const more = (x.f || x.type) && this.has(me, { f: x.f, type: x.type }); await add(more ? x.a2 ?? x.a ?? 0 : x.a ?? 0, more ? x.d2 ?? x.d ?? 0 : x.d ?? 0); }
      else if (name === 'per') { const n = { allies: S.slots.filter(Boolean).length - 1, pile: S.scored[b.at].length, foePile: F.scored[b.at].length, resources: S.stock.filter((r) => r.up).length }[x]; await add(n * y, n * z); }
      else if (name === 'weaken') { b.side[foe].a -= x; b.side[foe].d -= x; await this.tell('power'); }
      else if (name === 'lend') await add(this.stat(s, i, 'a'), this.stat(s, i, 'd'));
      else if (name === 'addThrown') await add(ctx.thrown.reduce((n, t) => n + (this.def(t).a ?? 0), 0));
      else if (name === 'addAlly') await add(this.stat(s, ctx.ally, 'a'));
      else if (name === 'throw') await add(x * (await this.toss(s, 99, {}, true)).length);
      else if (name === 'holocrons') { const o = await this.pick(s, this.takes(S.stock, (r) => r.up), 'holocrons'); if (o) { o.card.up = false; await add(0, this.def(o.card).gems.length); } }
      else if (name === 'ifType') { if (this.has(me, { type: x })) await this.act([y], ctx); }
      else if (name === 'later') mine.later.push([x, y, c]);
      else if (name === 'flips') mine.more += x; else if (name === 'safe') mine.safe = true; else if (name === 'noScore') b.noScore = true;
      else if (name === 'endIfAhead') { if (this.power(s) > this.power(foe)) b.ended = true; }
      else if (name === 'draw') await this.draw(s, x); else if (name === 'drawIf') await this.draw(s, this.def(me).f === x ? y : z);
      else if (name === 'drawPer') await this.draw(s, S.slots.filter((v, k) => v && k !== i && this.has(v, { f: x })).length);
      else if (name === 'drawBeside') await this.draw(s, x * [b.at - 1, b.at + 1].filter((k) => S.slots[k]).length);
      else if (name === 'toss') await this.toss(s, 1);
      else if (name === 'renew') await this.draw(s, (await this.toss(s, x, {}, true)).length + y);
      else if (name === 'score') await this.gain(s, i, x);
      else if (name === 'scorePer') await this.gain(s, i, S.slots.filter((v, k) => v && k !== i && !v.tired && this.has(v, { type: x })).length);
      else if (name === 'scoreFree') { for (const k of ALL) if (S.slots[k] && !F.slots[k] && this.has(S.slots[k], { type: x })) await this.gain(s, k); }
      else if (name === 'credits') S.credits += x; else if (name === 'creditsPer') S.credits += S.slots.reduce((n, v, k) => n + (v && k !== i ? 1 + this.has(v, { type: x }) : 0), 0);
      else if (name === 'stunFoe') await this.stun(foe, b && i < 0 ? b.at : i); else if (name === 'stunAll') { for (const k of ALL) await this.stun(foe, k); }
      else if (name === 'stun') { const o = await this.pick(s, this.targets(s, x, i).filter((q) => !F.slots[q.slot].stun), 'stun'); if (o) await this.stun(foe, o.slot); }
      else if (name === 'kill') { const o = await this.pick(s, this.targets(s, x, i), 'kill'); if (o) await this.kill(foe, o.slot); }
      else if (name === 'killAll') { for (const o of this.targets(s, x, i)) await this.kill(foe, o.slot); } else if (name === 'killFoe') await this.kill(foe, i);
      else if (name === 'tireMe') { u.tired = true; await this.tell('power'); } else if (name === 'tireAll') { for (const v of F.slots) if (v) v.tired = true; await this.tell('power'); }
      else if (name === 'readyMe') { if (u && !u.stun) await this.freshen(s, S.slots.indexOf(u)); }
      else if (name === 'readyAll') { for (const k of ALL) { const v = S.slots[k]; if (v && !v.stun && !(x.not && v === u) && this.has(v, x)) await this.freshen(s, k); } }
      else if (name === 'ready') { const o = await this.pick(s, this.spots(s, (v, k) => v.tired && !!v.stun === !!x.stun && !(x.not && v === u) && this.has(v, x)), 'ready'); if (o) await this.freshen(s, o.slot); }
      else if (name === 'turnAtt') { S.slots.forEach((v, k) => { if (v && k !== i) v.more = (v.more ?? 0) + x; }); await this.tell('power'); }
      else if (name === 'flip3') { const got = []; for (let k = 0; k < 3; k++) { const t = await this.top(s); if (t) got.push(t); } await this.tell('show', { side: s, cards: got }); for (const t of got) (this.has(t, { kind: 'unit', f: x }) ? S.hand : S.discard).push(this.clean(t)); await this.tell('hand', { side: s }); }
      else if (name === 'launch') { const o = this.empty(s)[0]; if (!o) continue; const t = await this.top(s); if (!t) continue; await this.tell('show', { side: s, cards: [t] }); if (this.def(t).kind !== 'unit') { this.away(s, t); await this.tell('hand', { side: s }); continue; } const q = this.empty(s).length > 1 ? await this.choose(s, this.empty(s), 'place') : o; await this.enter(s, q.slot, t); t.brief = true; }
      else if (name === 'foeAttacks') { if (F.slots[i] && S.slots[i]) await this.fight(foe, i); }
      else if (name === 'foeOfAttacks') { const o = await this.pick(s, this.spots(s, (_, k) => F.slots[k] && !F.slots[k].tired), 'own'); if (o) await this.fight(foe, o.slot); }
      else if (name === 'freeAttack') { const o = await this.pick(s, this.spots(s, (v, k) => !v.tired && F.slots[k]), 'freeAttack'); if (o) await this.fight(s, o.slot, true); }
      else if (name === 'sendHome') { const o = await this.pick(s, this.spots(foe, (_, k) => S.slots[k] && this.has(S.slots[k], { f: x })), 'home'); if (o) { const v = F.slots[o.slot]; F.slots[o.slot] = null; await this.fetch(foe, v); } }
      else if (name === 'move' || name === 'swap') { const q = x === 'own' ? s : foe, Q = this.sides[q], from = await this.pick(s, this.spots(q), name); if (!from) continue; const to = await this.pick(s, name === 'move' ? this.empty(q) : this.spots(q, (_, k) => k !== from.slot), name === 'move' ? 'moveTo' : 'swap'); if (!to) continue;
        [Q.slots[from.slot], Q.slots[to.slot]] = [Q.slots[to.slot], Q.slots[from.slot]]; await this.tell('moved', { side: q, from: from.slot, slot: to.slot }); }
      else if (name === 'trade') { const l = this.spots(s, (v) => v !== u); if (!l.length) continue; const o = await this.choose(s, [...l, END], 'trade'); if (o === END) continue; await this.destroy(s, o.slot); await this.gain(s, i); }
      else if (name === 'tireScore') { const l = this.spots(s, (v) => v !== u && !v.tired); if (!l.length) continue; const o = await this.choose(s, [...l, END], 'tire'); if (o === END) continue; S.slots[o.slot].tired = true; await this.gain(s, i); }
      else if (name === 'free' || name === 'refill') { const how = name === 'refill' ? { cost: 1, at: i } : x, pile = how.from ? S.discard : S.hand, l = this.takes(pile, (t) => this.def(t).kind === 'unit' && (!how.cost || this.def(t).cost === how.cost) && this.has(t, { type: how.type })), to = how.at !== undefined ? [{ do: 'pick', side: s, slot: how.at }] : how.over ? ALL.map((slot) => ({ do: 'pick', side: s, slot })) : this.empty(s);
        if (!l.length || !to.length) continue; const o = await this.choose(s, [...l, END], 'free'); if (o === END) continue; const q = to.length > 1 ? await this.choose(s, to, 'place') : to[0]; pile.splice(pile.indexOf(o.card), 1); await this.enter(s, q.slot, o.card); }
      else if (name === 'fetch') { const o = await this.pick(s, this.takes(S.discard, (t) => this.has(t, x)), 'take'); if (o) { S.discard.splice(S.discard.indexOf(o.card), 1); await this.fetch(s, o.card); } }
      else if (name === 'cover') { for (let n = y && S.slots.some((v) => v && this.has(v, { type: 'Hero' })) ? y : x; n > 0; n--) { const o = await this.pick(s, this.takes(F.stock, (r) => r.up), 'cover'); if (!o) break; o.card.up = false; o.card.tired = false; await this.tell('hand', { side: foe }); } }
      else if (name === 'unscore' || name === 'unscoreHere') { const o = name === 'unscore' ? await this.pick(s, this.piles(foe), 'pile') : F.scored[i].length ? { slot: i } : null; if (o) { this.away(foe, F.scored[o.slot].pop()); await this.tell('hand', { side: foe }); } }
      else if (name === 'shift') { const o = await this.pick(s, [...this.piles(s), ...this.piles(foe)], 'pile'); if (!o) continue; const L = this.sides[o.side].scored, to = await this.choose(s, ALL.filter((k) => k !== o.slot).map((slot) => ({ do: 'pile', side: o.side, slot })), 'shift'); L[to.slot].push(L[o.slot].pop()); await this.tell('hand', { side: o.side }); }
      else if (name === 'peek') { const t = await this.top(s); if (!t) continue; const keep = { do: 'keep', card: t }, o = await this.choose(s, [keep, { do: 'throw', card: t }], 'peek', t); if (o === keep) S.deck.push(t); else this.away(s, t); }
      else if (name === 'sort') { const seen = []; for (let n = me && this.has(me, { type: 'Hero' }) ? 4 : 2; n > 0; n--) { const t = await this.top(s); if (t) seen.push(t); } const order = []; while (seen.length) { const o = seen.length > 1 ? await this.choose(s, this.takes(seen), 'sort') : { card: seen[0] }; order.push(seen.splice(seen.indexOf(o.card), 1)[0]); } S.deck.push(...order.reverse()); }
    }
  }
  // what an ability costs besides credits or Force
  payable(x, s, slot, c) { const S = this.sides[s]; return (!x.exhaust || !c.tired) && !(x.discard && S.hand.filter((h) => this.has(h, { f: x.f, kind: x.kind })).length < x.discard) && !(x.tireAlly && !S.slots.some((u, k) => u && k !== slot && !u.tired && this.has(u, x.tireAlly))); }
  async use(s, { slot, card, fx: x }) {
    const S = this.sides[s], ctx = { s, i: slot, u: slot >= 0 ? card : null, c: card }; S.credits -= x.credits ?? 0; S.force -= x.force ?? 0;
    if (x.discard) ctx.thrown = await this.toss(s, x.discard, { f: x.f, kind: x.kind });
    if (x.tireAlly) { const o = await this.pick(s, this.spots(s, (u, k) => k !== slot && !u.tired && this.has(u, x.tireAlly)), 'tire'); S.slots[o.slot].tired = true; ctx.ally = o.slot; }
    if (x.turn) { card.up = false; card.tired = false; } if (x.exhaust) { card.tired = true; if (x.force && slot < 0) card.spent = true; }
    await this.tell('ability', { side: s, slot, card }); await this.act(x.do, ctx);
  }
  // the abilities side s could use now: on: 'pay' or 'force'
  abilities(s, on, used) {
    const S = this.sides[s], b = this.battle, role = b && (s === b.by ? 'attacking' : 'defending'), out = [];
    for (const [c, slot] of [...S.slots.map((u, k) => [u, k]), ...S.stock.filter((r) => r.up && !r.tired).map((r) => [r, -1])]) for (const fx of c ? this.def(c).fx : []) {
      if (fx.on !== on || used.has(c) || (fx.when && fx.when !== role) || (fx.credits ?? 0) > S.credits || (fx.force ?? 0) > S.force || !this.payable(fx, s, slot, c)) continue;
      if (on === 'force' && slot >= 0 && !fx.anywhere && (fx.ally ? slot === b.at : slot !== b.at)) continue; if (on === 'pay' && !fx.do.every((d) => this.useful(d, s, slot))) continue; out.push({ do: 'ability', slot, card: c, fx });
    }
    return out;
  }

  // ---- a battle ---- by: who attacks, at: in which place; free: it does not exhaust the unit
  async fight(by, at, free = false) {
    const foe = other(by), A = this.sides[by], D = this.sides[foe], side = () => ({ a: 0, d: 0, gems: 0, more: 0, later: [], flips: [], tactics: [] }); if (!free) A.slots[at].tired = true;
    const before = this.battle, b = { by, at, side: [side(), side()], turn: by, used: new Set() }; this.battle = b; for (const S of this.sides) S.force = S.stock.length;
    await this.tell('battle', { by, at }); await this.on('attacks', by, at); await this.on('allyAttacks', by, at); await this.on('attacked', foe, at); await this.on('allyAttacked', foe, at);
    let quiet = 0;
    for (let s = by; quiet < 2 && !b.ended; s = other(s)) {                                         // both in turn, until neither wants to
      b.turn = s; const S = this.sides[s], role = s === by ? 'attacking' : 'defending', options = [...S.hand.filter((c) => { const d = this.def(c); return d.kind === 'tactic' && d.cost <= S.force && (!d.when || d.when === role); }).map((card) => ({ do: 'tactic', card })), ...this.abilities(s, 'force', b.used)];
      const o = await this.choose(s, [...options, END], options.length ? 'tactic' : 'tacticDone'); if (o === END) { quiet++; continue; } quiet = 0;
      if (o.do === 'tactic') { const d = this.def(o.card); S.force -= d.cost; S.hand.splice(S.hand.indexOf(o.card), 1); S.played++; o.card.up = true; b.side[s].tactics.push(o.card); await this.tell('tactic', { side: s, card: o.card }); await this.act(d.do, { s, i: at, u: S.slots[at], c: o.card }); await this.on('tactic', s, at); }
      else { b.used.add(o.card); await this.use(s, o); }
    }
    b.turn = null; const mine = A.slots[at], his = D.slots[at];
    if (!b.ended) {
      for (const s of [by, foe]) { const u = this.sides[s].slots[at]; let n = 1 + b.side[s].more; for (const [x, c] of this.statics(s)) if (x.flips && c !== u && this.has(u, x)) n += x.flips;
        for (; n > 0; n--) { const c = await this.top(s); if (!c) break; b.side[s].flips.push(c); await this.tell('deal', { side: s, card: c }); } }
      for (const s of [by, foe]) { const got = b.side[s].flips.map((c) => this.def(c).gems).join(''); for (const c of b.side[s].flips) { c.up = true; b.side[s].gems += this.def(c).gems.length; await this.tell('flip', { side: s, card: c, n: this.def(c).gems.length }); }
        const u = this.sides[s].slots[at]; for (const x of u ? this.def(u).fx : []) if (x.on === 'gems' && (!x.when || (x.when === 'attacking') === (s === by)) && [...new Set(x.need)].every((g) => got.split(g).length >= x.need.split(g).length)) { (b.side[s].lit ??= []).push(x.need); await this.tell('gems', { side: s, card: u, need: x.need }); await this.act(x.do, { s, i: at, u }); } }
    }
    const a = this.power(by), d = this.power(foe), won = b.ended || a === d ? null : a > d ? by : foe, safe = [by, foe].map((s) => b.side[s].safe);
    if (!b.ended) { A.best = Math.max(A.best, a - d); D.best = Math.max(D.best, d - a); await this.tell('result', { by, at, a, d, won }); }
    const lostA = (!b.ended && d >= a && !safe[0]) || b.side[by].doomed, lostD = (!b.ended && a >= d && !safe[1]) || b.side[foe].doomed, off = b.noScore, later = won === null ? [] : b.side[won].later.filter(([x]) => (!x.by || Math.abs(a - d) >= x.by) && (!x.f || this.def(this.sides[won].slots[at] ?? mine).f === x.f));
    this.battle = before; for (const s of [by, foe]) { for (const c of [...b.side[s].flips, ...b.side[s].tactics]) this.away(s, c); for (const c of this.sides[s].stock) if (c.spent) { this.clean(c); } }
    if (lostD && D.slots[at] === his) await this.destroy(foe, at); if (lostA && A.slots[at] === mine) await this.destroy(by, at);
    await this.tell('done', { by, at, won }); if (won === null) return; const more = { by: Math.abs(a - d), attacking: won === by }, W = this.sides[won];
    if (won === by && !off) await this.gain(by, at);
    for (const [x, verb, c] of later) if (x.back) { if (W.discard.includes(c)) { W.discard.splice(W.discard.indexOf(c), 1); await this.fetch(won, c); } } else await this.act([verb], { s: won, i: at, u: W.slots[at] });
    if (W.slots[at] === (won === by ? mine : his)) { const was = this.battle; if (off) this.battle = { noScore: true, side: [side(), side()], at, by }; try { await this.on('win', won, at, more); } finally { this.battle = was; } await this.on('allyWin', won, at, more); }
  }

  // ---- a turn ----
  async take(s, from = 'R') {
    const S = this.sides[s], foe = other(s); this.active = s;
    if (from === 'R') {
      this.turn++; this.phase = 'R'; this.step = null; for (const X of this.sides) for (const u of X.slots) if (u) delete u.more; await this.tell('turn', { side: s });
      for (const c of S.stock) if (c.tired) this.clean(c);                                         // "When you ready me, turn me face down."
      const one = [0, 1].some((k) => [...this.statics(k)].some(([x]) => x.one)); let l = this.spots(s, (u, i) => u.tired && !u.stun && !this.held(s, i)); S.slots.forEach((u) => { if (u?.stun) delete u.stun; });
      if (one && l.length > 1) l = [await this.choose(s, l, 'ready')]; for (const o of l) await this.freshen(s, o.slot);
      if (this.turn > 1) await this.draw(s, DRAW); await this.tell('phase');
      this.phase = 'S'; this.step = 'stock'; S.credits = 0; await this.tell('phase');
      const l2 = S.hand.map((card) => ({ do: 'stock', card, up: this.def(card).kind === 'resource' })), o = await this.choose(s, [...l2, END], 'stock');
      if (o !== END) { S.hand.splice(S.hand.indexOf(o.card), 1); o.card.up = o.up; S.stock.push(o.card); S.played++; await this.tell('stock', { side: s, card: o.card }); }
      this.step = 'set'; S.credits = S.stock.length; await this.tell('credits', { side: s }); const used = new Set();
      for (;;) { const options = this.plays(s, used), p = await this.choose(s, [...options, END], options.length ? 'set' : 'setDone'); if (p === END) break;
        if (p.do === 'unit') { S.credits -= this.cost(s, p.card, p.slot); S.hand.splice(S.hand.indexOf(p.card), 1); await this.enter(s, p.slot, p.card); } else { used.add(p.card); await this.use(s, p); } }
    }
    this.phase = 'G'; this.step = 'go'; await this.tell('phase');
    for (;;) {
      const l = S.slots.flatMap((u, slot) => (u && !u.tired ? [{ do: 'go', slot, patrol: !this.sides[foe].slots[slot] }] : []));
      const o = await this.choose(s, [...l, END], !l.length ? 'goDone' : l.every((x) => x.patrol) ? 'patrol' : 'go'); if (o === END) break;
      if (!o.patrol) { await this.fight(s, o.slot); continue; }
      const u = S.slots[o.slot]; u.tired = true; await this.tell('patrol', { side: s, slot: o.slot, card: u }); await this.gain(s, o.slot); await this.on('patrol', s, o.slot); await this.on('allyPatrol', s, o.slot); await this.on('foePatrol', s, o.slot, { side: foe });
    }
    S.credits = 0; for (const k of [0, 1]) for (const i of ALL) if (this.sides[k].slots[i]?.brief) await this.destroy(k, i);
  }
  plays(s, used) { const S = this.sides[s]; return [...S.hand.flatMap((card) => (this.def(card).kind === 'unit' ? ALL.filter((slot) => this.cost(s, card, slot) <= S.credits).map((slot) => ({ do: 'unit', card, slot })) : [])), ...this.abilities(s, 'pay', used)]; }

  async run() {
    try {
      if (this.preset) { this.preset(this); await this.tell('start'); await this.take(this.active, 'G'); for (let s = other(this.active); this.turn < LAST; s = other(s)) await this.take(s); }
      for (const [s, S] of this.sides.entries()) { this.shuffle(S.deck); for (const id of this.start[s]) { if (id === '?') { S.stock.push(S.deck.pop()); continue; } const k = S.deck.findIndex((c) => c.id === id), c = k < 0 ? this.make(id) : S.deck.splice(k, 1)[0]; c.up = true; if (this.def(c).kind === 'unit') S.slots[0] = c; else S.stock.push(c); } }
      await this.tell('start');
      for (const s of [0, 1]) await this.draw(s, HAND);
      for (const s of [0, 1]) { const o = await this.choose(s, [{ do: 'redeal' }, { do: 'keep' }], 'hand'); if (o.do === 'redeal') { const S = this.sides[s]; S.deck.push(...S.hand.splice(0)); this.shuffle(S.deck); await this.tell('redeal', { side: s }); await this.draw(s, HAND); } }
      for (let s = this.first ?? (this.random() < 0.5 ? 0 : 1); this.turn < LAST; s = other(s)) await this.take(s);
      this.over = { won: this.score(0) >= this.score(1) ? 0 : 1 };
    } catch (e) { if (!(e instanceof Over)) throw e; }
    await this.tell('over', this.over); return this.over;
  }
}
