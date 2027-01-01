// Lightsaber Duels between two players: who waits for one, and the duel itself. Both send only the keys they press; the rules (web/src/duel/rules.js) run here.
// A duel goes over the line of server/rooms.mjs, as messages { t: 'duel', e: {...} }. Who is there first is on the left.
import { Duel } from '../web/src/duel/rules.js';
import { assetData } from './config.mjs';

const STAGES = new Map(assetData('duel/duel.json', { stages: [] }).stages.filter((s) => s.online).map((s) => [s.short, s]));
const TICK = 20;
const waiting = new Map(), running = new Set();             // stage -> who waits for an opponent
const now = () => performance.now();
const clear = (p) => { for (const [k, q] of waiting) if (q === p) waiting.delete(k); };

export function createDuels(send) {
  const tell = (p, e) => send(p, JSON.stringify({ t: 'duel', e }));
  const card = (p) => ({ name: p.name, gender: p.gender, look: p.look });
  function begin(stage, pair) {
    const duel = new Duel(stage, { tell(e) {
      // Each hears which of the two he is only once; the numbers in the messages are the same for both. The result goes to its owner alone.
      pair.forEach((p, i) => { if (p.duel === duel) tell(p, e.t === 'over' ? { ...e, results: undefined, result: e.results[i] } : e); });
      if (e.t === 'end' || e.t === 'left') close(duel);
    } });
    duel.pair = pair; duel.zero = now(); duel.tick(0); running.add(duel);
    pair.forEach((p, i) => { p.duel = duel; tell(p, { t: 'match', stage: stage.short, you: i, who: pair.map(card) }); });
  }
  function close(duel) { running.delete(duel); for (const p of duel.pair) if (p.duel === duel) p.duel = null; }
  const DO = {
    find(p, { stage }) {
      const s = STAGES.get(stage); if (!s || p.duel) return; clear(p);
      const other = waiting.get(stage); if (other && other !== p) { waiting.delete(stage); begin(s, [other, p]); } else { waiting.set(stage, p); tell(p, { t: 'waiting' }); }
    },
    leave(p) { clear(p); const d = p.duel; if (!d) return; p.duel = null; d.gone(d.pair.indexOf(p)); close(d); },
    ready(p) { const d = p.duel; if (d) { d.tick(now() - d.zero); d.ready(d.pair.indexOf(p)); } },
    key(p, { k }) { const d = p.duel; if (d && Number.isInteger(k) && k >= 1 && k <= 4) { d.tick(now() - d.zero); d.press(d.pair.indexOf(p), k); } },
  };
  return {
    heard(p, m) { if (Object.hasOwn(DO, m.do)) DO[m.do](p, m); },
    leave: DO.leave,
    tick() { for (const d of [...running]) d.tick(now() - d.zero); }, every: TICK,
    get size() { return running.size; },
  };
}
