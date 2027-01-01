// npm run test:duel : the rules of a Lightsaber Duel, and duels between two accounts over a server of its own with the test database.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Duel } from '../web/src/duel/rules.js';
import { accounts, done, line, serve, wait, wipe } from './players.mjs';
const PORT = 8094, { stages } = JSON.parse(readFileSync(join(import.meta.dirname, '../web/assets/duel/duel.json'))); let bad = 0;
const is = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', what, ok ? '' : `${JSON.stringify(got)} instead of ${JSON.stringify(want)}`); };

// ---- the rules ---- somebody who presses a right key every `ms`, and now and then a wrong one
function whole(stage, ms, { slip = 0, challenge = null } = {}) {
  let now = 0, next = 0, seen = 0, result = null; const said = [];
  const d = new Duel(stage, { challenge, tell(e) { said.push(e); if (e.t === 'bout') next = now + ms; if (e.t === 'won' || e.t === 'tie') seen = now + 3000; if (e.t === 'over') result = e.results[0]; } }); d.ready(0);
  for (; d.state !== 'over' && now < 3.6e6; now += 16) { d.tick(now); if (seen && now >= seen) { seen = 0; d.ready(0); } if (d.state === 'bout' && now >= next) { const p = d.players[0]; if (p.progress < p.need) d.press(0, Math.random() < slip ? d.keys[p.progress] % 4 + 1 : d.keys[p.progress]); next = now + ms; } }
  return { d, said, result };
}
const foes = stages.filter((s) => s.foe), rate = (s, ms) => { let n = 0; for (let i = 0; i < 30; i++) if (whole(s, ms, { slip: 0.03 }).result?.won) n++; return Math.round(n / 30 * 100); };
console.log('won of 100, with a key every 250 / 400 / 600 ms:'); for (const s of foes) console.log(' ', s.short.padEnd(12), [250, 400, 600].map((ms) => String(rate(s, ms)).padStart(4)).join(''));
{
  const { said, result, d } = whole(foes[0], 300); is('the first master is beaten', result.won, true); is('sets', said.filter((e) => e.t === 'set-won').length, 2); is('points of a set', said.filter((e) => e.t === 'won').length, 2 * foes[0].points);
  const bouts = said.filter((e) => e.t === 'bout').slice(0, foes[0].points); is('special bouts', bouts.map((e) => e.special), bouts.map((_, i) => i + 1 >= foes[0].first && (i + 1 - foes[0].first) % foes[0].every === 0)); is('keys', bouts.map((e) => e.keys.length), bouts.map((e) => (e.special ? foes[0].special : foes[0].basic)));
  const n = d.players[0].won; is('score', result.score, 10000 + n * 1000 + result.quick + 1000 + n * 100); is('accuracy', result.share, 100);
  is('ten keys', whole(foes[0], 100, { challenge: 'Victory' }).said.filter((e) => e.t === 'bout').every((e) => e.keys.length === 10), true);
  const c = whole(foes[0], 200, { challenge: 'PerfectAccuracy', slip: 0.2 }); is('one mistake and it is failed', [c.result.won, c.said.find((e) => e.t === 'over').failed[0]], [false, true]); is('without one it is not', whole(foes[0], 200, { challenge: 'PerfectAccuracy' }).result.won, true);
  const both = (ms) => { let out = null; const x = new Duel(stages.find((s) => s.online), { tell(e) { if (/won|tie/.test(e.t)) out ??= [e.t, e.p]; } }); x.ready(0); x.ready(1); x.tick(2000); for (const k of x.keys.slice(0, -1)) { x.press(0, k); x.press(1, k); } x.press(1, x.keys.at(-1)); x.tick(2000 + ms); x.press(0, x.keys.at(-1)); x.tick(2020 + ms); return out; };
  is('nearly at once is a tie', both(60), ['tie', undefined]); is('later is lost', both(140), ['won', 1]);
}

// ---- two accounts ----
await wipe(); const server = await serve(PORT);
try {
  const all = await accounts(4), on = (i) => line(PORT, all[i]), say = (p, what, more) => p.say({ t: 'duel', do: what, ...more }), news = (p, t) => p.of('duel').map((m) => m.e).filter((e) => e.t === t);
  const [a, b, c] = [on(0), on(1), on(2)]; await Promise.all([a.ready, b.ready, c.ready]);
  say(a, 'find', { stage: 'stage01' }); await wait(150); is('one waits', news(a, 'waiting').length, 1); say(a, 'find', { stage: 'stage01' }); await wait(100); is('not against himself', news(a, 'match').length, 0);
  say(c, 'find', { stage: 'stage02' }); say(c, 'find', { stage: '__proto__' }); say(c, 'find', { stage: 'ld1obiwan' }); await wait(100); is('another stage does not match', news(c, 'match').length, 0);
  say(b, 'find', { stage: 'stage01' }); await wait(200); const m = [news(a, 'match')[0], news(b, 'match')[0]]; is('both are told', m.map((x) => [x?.you, x?.who.map((w) => w.name)]), [[0, ['Bot 1', 'Bot 2']], [1, ['Bot 1', 'Bot 2']]]); is('nothing else of an account goes out', Object.keys(m[0].who[1]), ['name', 'gender', 'look']);
  say(a, 'ready'); await wait(100); is('it waits for both', news(a, 'set').length, 0); say(b, 'ready'); await wait(200); is('first set', [news(a, 'set').length, news(b, 'set').length], [1, 1]);
  // the first one presses quickly, the second slowly and with mistakes; junk changes nothing
  say(b, 'key', { k: 9 }); say(b, 'key', { k: 'x' }); say(b, 'dispose');
  const play = async (p, i, ms, wrong) => { let bout = 0, shown = 0; while (!news(p, 'over').length && p.ws.readyState === 1) { const B = news(p, 'bout'), W = news(p, 'won').length + news(p, 'tie').length; if (W > shown) { shown = W; await wait(40); say(p, 'ready'); } if (B.length > bout && W === B.length - 1) { bout = B.length; for (const k of B.at(-1).keys) { if (news(p, 'won').length + news(p, 'tie').length >= bout) break; say(p, 'key', { k: wrong && Math.random() < 0.3 ? k % 4 + 1 : k }); await wait(ms); } } await wait(10); } };
  await Promise.all([play(a, 0, 30, false), play(b, 1, 90, true)]); await wait(4300);
  const [x, y] = [news(a, 'over')[0], news(b, 'over')[0]]; is('the quicker one wins', [x.p, y.p, x.result.won, y.result.won], [0, 0, true, false]); is('each gets his own result', [x.results, y.results, x.result.score > y.result.score], [undefined, undefined, true]); is('it ends for both', [news(a, 'end').length, news(b, 'end').length], [1, 1]);
  is('both saw the same', JSON.stringify(news(a, 'won')) === JSON.stringify(news(b, 'won')), true);
  say(a, 'find', { stage: 'stage02' }); await wait(200); is('and again, with who waits elsewhere', [news(a, 'match').length, news(c, 'match').length], [2, 1]); c.ws.close(); await wait(200); is('one goes: over for the other', news(a, 'left').map((e) => e.p), [0]);
  say(a, 'find', { stage: 'stage03' }); await wait(80); a.ws.close(); await wait(200); say(b, 'find', { stage: 'stage03' }); await wait(150); is('who has gone no longer waits', news(b, 'match').length, 1);
  // the clock of the server: who is ready alone has won a moment later, without another key from anyone
  { const e = on(0), f = on(2); await Promise.all([e.ready, f.ready]); say(e, 'find', { stage: 'stage02' }); say(f, 'find', { stage: 'stage02' }); await wait(200); await wait(1500); say(e, 'ready'); say(f, 'ready'); await wait(1500);
    const go = async (n) => { for (const k of news(e, 'bout').at(-1).keys) say(e, 'key', { k }); await wait(60); is(`bout ${n}: not at once`, news(e, 'won').length, n - 1); await wait(250); is(`bout ${n}: won`, [news(e, 'won').length, news(e, 'tie').length], [n, 0]); };
    is('the first bout is on', news(e, 'bout').length, 1); await go(1); say(e, 'ready'); await wait(600); is('it waits for the other', news(e, 'bout').length, 1); say(f, 'ready'); await wait(1200); is('and the second goes on for longer than a second', [news(e, 'bout').length, news(e, 'tie').length], [2, 0]); await go(2); e.ws.close(); f.ws.close(); await wait(100); }
  say(b, 'leave'); const d = on(3); await d.ready; say(d, 'find', { stage: 'stage03' }); await wait(150); is('nor who has stopped waiting', news(d, 'match').length, 0);
} finally { await done(server); }
console.log(bad ? `${bad} went wrong` : 'all well'); process.exit(bad ? 1 : 0);
