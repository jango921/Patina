// The opponent in Card Assault. How the original's played is not known: this is ours. It looks at nothing the player could not see.
import { GOAL } from './rules.js';
const other = (s) => 1 - s, best = (l, f) => l.reduce((a, o) => { const n = f(o); return n > a[0] ? [n, o] : a; }, [-Infinity, null]);
export class Opponent {
  choose(m, s, options, why, more) { return options.length === 1 ? options[0] : this[why]?.(m, s, options, more) ?? options[0]; }
  value(m, c) { const d = m.def(c); return d.kind === 'unit' ? d.a + d.d + d.fx.length : d.cost + 1; }
  unit(m, o) { return m.sides[o.side].slots[o.slot]; }
  hand(m, s, [redeal, keep]) { return m.sides[s].hand.some((c) => m.def(c).kind === 'unit' && m.def(c).cost <= 2) ? keep : redeal; }

  // a card for the inventory: a resource, or what can be missed most
  stock(m, s, options) {
    const S = m.sides[s], end = options.at(-1); if (S.stock.length >= 7 && S.hand.length <= 3) return end;
    const same = (c) => S.hand.filter((x) => x.id === c.id).length, late = (c) => Math.max(0, m.def(c).cost - S.stock.length - 1);
    return best(options.slice(0, -1), (o) => { const d = m.def(o.card); return d.kind === 'resource' ? 20 - 9 * S.stock.filter((c) => c.up && c.id === o.card.id).length : 4 * late(o.card) + 3 * (same(o.card) - 1) + (d.kind === 'tactic' ? 2 : 0) - this.value(m, o.card) / 3; })[1];
  }
  set(m, s, options) {
    const S = m.sides[s], F = m.sides[other(s)];
    const [n, unit] = best(options.filter((o) => o.do === 'unit'), (o) => {
      const d = m.def(o.card), old = S.slots[o.slot], foe = F.slots[o.slot]; let v = this.value(m, o.card); if (old) v -= this.value(m, old) + 4 + (old.tired ? 0 : 3);
      if (!foe) v += 3; else { const a = m.stat(other(s), o.slot, 'a', 'attacking'), b = m.stat(other(s), o.slot, 'd', 'defending'); v += (d.a > b ? 4 : d.a < b - 1 ? -2 : 0) + (d.d > a ? 2 : d.d < a - 1 ? -1 : 0); }
      return v;
    });
    if (unit && n > 0) return unit;
    const [w, use] = best(options.filter((o) => o.do === 'ability'), (o) => this.worth(m, s, o)); return use && w > 0 ? use : options.at(-1);
  }
  // is an ability paid with credits worth it now?
  worth(m, s, o) {
    const S = m.sides[s], F = m.sides[other(s)], foe = F.slots[o.slot], x = o.fx, loss = (x.discard ?? 0) * 2 + (x.tireAlly ? 2 : 0) + (x.turn ? 1 : 0), [name, y] = x.do[0] ?? [];
    const gain = !name ? (S.slots.filter(Boolean).length > 1 ? 2 : 0) : name === 'foeAttacks' ? (m.stat(s, o.slot, 'd', 'defending') > m.stat(other(s), o.slot, 'a', 'attacking') + 1 ? 5 : -1) : name === 'foeOfAttacks' ? (S.slots.some((u, i) => u && F.slots[i] && !F.slots[i].tired && m.stat(s, i, 'd') > m.stat(other(s), i, 'a') + 1) ? 4 : -1)
      : name === 'move' || name === 'swap' ? (y === 'foe' ? (this.blocked(m, s).length ? 4 : -1) : this.blocked(m, s).length && S.slots.some((u, i) => !u && !F.slots[i]) ? 4 : -1) : name === 'kill' ? 8 : name === 'stun' ? 3 : name === 'scoreFree' ? 9 : name === 'freeAttack' ? (S.slots.some((u, i) => u && !u.tired && F.slots[i] && m.stat(s, i, 'a') > m.stat(other(s), i, 'd')) ? 6 : -1)
        : name === 'sendHome' ? 5 : name === 'shift' ? -1 : name === 'renew' ? (S.hand.some((c) => this.value(m, c) < 4) ? 2 : -1) : 3;
    return gain - loss;
  }
  // places where the one opposite is too strong for the own ready unit, while another place of his is empty
  blocked(m, s) { const S = m.sides[s], F = m.sides[other(s)]; return S.slots.flatMap((u, i) => (u && !u.tired && F.slots[i] && m.stat(s, i, 'a', 'attacking') <= m.stat(other(s), i, 'd', 'defending') && F.slots.some((v, k) => !v && !(S.slots[k] && !S.slots[k].tired)) ? [i] : [])); }
  move(m, s, options) { const l = this.blocked(m, s); return options.find((o) => l.includes(o.slot)); }
  swap(m, s, options) { return this.move(m, s, options); }
  moveTo(m, s, options) { return options.find((o) => (options[0].side === s ? !m.sides[other(s)].slots[o.slot] : !m.sides[s].slots[o.slot])); }

  go(m, s, options) {
    const S = m.sides[s], margin = (i) => m.stat(s, i, 'a', 'attacking') - m.stat(other(s), i, 'd', 'defending'), tricks = S.hand.some((c) => { const d = m.def(c); return d.kind === 'tactic' && d.cost <= S.stock.length && d.when !== 'defending'; });
    const first = options.find((o) => o.patrol); if (first) return first;
    const [n, o] = best(options.filter((x) => x.do === 'go'), (x) => margin(x.slot));
    return n >= (tricks ? -1 : 0) - Math.max(0, m.turn - m.scoredAt - 3) ? o : options.at(-1);        // the longer nobody has scored, the bolder
  }
  patrol(m, s, options) { return options[0]; }
  freeAttack(m, s, options) { return best(options, (o) => m.stat(s, o.slot, 'a', 'attacking') - m.stat(other(s), o.slot, 'd', 'defending'))[1]; }
  own(m, s, options) { return best(options, (o) => m.stat(s, o.slot, 'd', 'defending') - m.stat(other(s), o.slot, 'a', 'attacking'))[1]; }

  // how much one of these would change the battle for the better: [by how much, whether it protects the unit]
  help(m, s, o) {
    const S = m.sides[s], F = m.sides[other(s)], b = m.battle, me = S.slots[b.at], by = s === b.by, k = by ? 'a' : 'd'; let n = 0, safe = 0;
    for (const [name, x, y, z] of o.do === 'tactic' ? m.def(o.card).do : o.fx.do) n += name === 'att' ? (by ? x : 0) : name === 'def' ? (by ? 0 : x) : name === 'weaken' ? x : name === 'flips' ? 2 * x : name === 'holocrons' ? 2 : name === 'throw' ? x * Math.min(1, S.hand.length - 1) : name === 'addThrown' || name === 'addAlly' ? 3
      : name === 'plus' ? ((x.f || x.type) && m.has(me, { f: x.f, type: x.type }) ? x[k + 2] ?? x[k] ?? 0 : x[k] ?? 0) : name === 'per' ? { allies: S.slots.filter(Boolean).length - 1, pile: S.scored[b.at].length, foePile: F.scored[b.at].length, resources: S.stock.filter((r) => r.up).length }[x] * (by ? y : z)
        : name === 'lend' ? m.stat(s, o.slot, k) : name === 'safe' ? (safe = 1, 0) : name === 'noScore' ? (safe = by ? 0 : 1, 0) : name === 'endIfAhead' ? (safe = m.power(s) > m.power(other(s)) ? 1 : 0, 0) : 0;
    return [n, safe];
  }
  tactic(m, s, options) {
    const b = m.battle, now = m.power(s) - m.power(other(s)), by = s === b.by, end = options.at(-1); if (now >= 2 || b.side[s].safe) return this.spare(m, s, options) ?? end;
    let pick = null, least = Infinity; for (const o of options) { if (o === end) continue; const [n, safe] = this.help(m, s, o), cost = o.do === 'tactic' ? m.def(o.card).cost : o.fx.force; if ((safe ? now <= 0 : n > 0 && now + n >= (by ? 1 : 0)) && cost < least) { least = cost; pick = o; } }
    return pick ?? end;
  }
  // the battle is as good as won: what helps beyond it, if the hand is full enough
  spare(m, s, options) { return m.sides[s].hand.length < 4 ? null : options.find((o) => o.do === 'tactic' && m.def(o.card).do.every(([n]) => ['drawIf', 'drawBeside', 'later', 'stun', 'cover', 'tireAll'].includes(n))); }
  // something of the other side's: the most valuable; something of the own: the one that can be missed most
  stun(m, s, options) { return best(options, (o) => this.value(m, this.unit(m, o)) + (this.unit(m, o).tired ? 0 : 4))[1]; }
  kill(m, s, options) { return best(options, (o) => this.value(m, this.unit(m, o)))[1]; }
  home(m, s, options) { return this.kill(m, s, options); }
  ready(m, s, options) { return best(options, (o) => this.value(m, this.unit(m, o)) + (m.sides[other(s)].slots[o.slot] ? 0 : 8))[1]; }
  tire(m, s, options) { const l = options.filter((o) => o.do === 'pick'); return best(l, (o) => -this.value(m, this.unit(m, o)))[1]; }
  trade(m, s, options) { const near = m.score(s) >= GOAL - 1, [n, o] = best(options.filter((x) => x.do === 'pick' && (near || this.unit(m, x).tired)), (x) => -this.value(m, this.unit(m, x))); return o && (near || n > -8) ? o : options.at(-1); }
  free(m, s, options) { return best(options.filter((o) => o.card), (o) => this.value(m, o.card))[1]; }
  take(m, s, options) { return this.free(m, s, options); }
  place(m, s, options) { const S = m.sides[s], F = m.sides[other(s)]; return best(options, (o) => (F.slots[o.slot] ? 0 : 3) - (S.slots[o.slot] ? this.value(m, S.slots[o.slot]) : 0))[1]; }
  discard(m, s, options) { const end = options.at(-1).do === 'end', [n, o] = best(options.filter((x) => x.card), (x) => -this.value(m, x.card)); if (!end) return o; const b = m.battle; return (b ? m.power(s) <= m.power(other(s)) : n > -4) ? o : options.at(-1); }
  holocrons(m, s, options) { return best(options, (o) => m.def(o.card).gems.length)[1]; }
  pile(m, s, options) { return options.find((o) => o.side !== s) ?? options[0]; }
  react(m, s, options) { return options[0]; }
  sort(m, s, options) { return best(options, (o) => m.def(o.card).gems.length)[1]; }
  peek(m, s, options, card) { return m.def(card).gems.length > 1 ? options[0] : options[1]; }
}
