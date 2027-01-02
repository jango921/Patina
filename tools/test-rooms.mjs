// npm run test:rooms : players in the same room see each other, and nobody can do more than play. Uses the test database.
import { accounts, collection, done, line, serve, state, wait, wipe } from './players.mjs';
import { readState } from '../web/src/wire.js';
import { LAST_TITLE } from '../web/src/ranks.js';
const PORT = 8092; let good = 0, bad = 0;
const is = (what, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) good++; else { bad++; console.log('WRONG', what, JSON.stringify(a), 'should be', JSON.stringify(b)); } };
await wipe(); const server = await serve(PORT);
try {
  const A = await accounts(50), to = (i, o) => line(PORT, A[i], o), join = async (i, room = 'Veranda', s = {}) => { const p = to(i); await p.ready; p.go(room, s); return p; };
  // who may come in
  const no = await Promise.all([[0, { cookie: '' }], [0, { cookie: 'cwa=' + 'x'.repeat(43) }], [0, { origin: 'https://evil.example' }], [0, { seat: 'wrong' }], [0, { seat: A[1].seat }], [0, { path: '/api/other' }]].map(async ([i, o]) => { const p = to(i, o); await p.ready; await wait(50); return p.status; }));
  is('kept out', no, [401, 401, 403, 409, 409, 404]);
  // meeting
  const a = await join(0, 'Veranda', { x: 1.5, z: -2 }); await wait(60); const b = await join(1); await wait(100);
  is('first alone', a.of('room')[0].who, []); const [x] = b.of('room')[0].who; is('second sees first', [x.name, x.gender, x.title, x.look.wear[3]], ['Bot 1', 'male', 0, 112]);
  is('where', readState(new DataView(new Uint8Array(Buffer.from(x.at, 'base64')).buffer), 0).x, 1.5); is('first is told', a.of('in').map((m) => m.who.name), ['Bot 2']);
  is('no secrets', [Object.keys(x).sort().join()], ['age,at,gender,id,look,membership,name,title']);
  a.move({ x: 2, vx: 7.8, yaw: 1, flags: 2 }); await wait(250);
  const m = b.moves[0]; is('movement', m && [b.moves.length, m.length, m[0], readState(new DataView(m.buffer, m.byteOffset), 3)], [1, 19, x.id, { x: 2, y: 0, z: 0, vx: 7.8, vy: 0, vz: 0, yaw: 1, flags: 2 }]); is('not to himself', a.moves.length, 0);
  // talking and doing
  a.say({ t: 'say', text: ' hello\n<b>\u0000 there\u202e ' }); a.say({ t: 'say', text: 'x'.repeat(500) }); a.say({ t: 'say', text: '   ' }); a.say({ t: 'say', text: { $ne: 1 } }); a.say({ t: 'emote', name: 'Wave' }); a.say({ t: 'emote', name: '../x' }); a.say({ t: 'attack', n: 2 }); a.say({ t: 'attack', n: 1e9 }); await wait(80);
  is('said', b.of('say').map((q) => q.text.slice(0, 20) + q.text.length), ['hello <b> there15', 'x'.repeat(20) + 200]); is('did', [b.of('emote').map((q) => q.name), b.of('attack').map((q) => q.n)], [['Wave'], [2]]); is('own words do not come back', a.of('say').length, 0);
  for (let i = 0; i < 10; i++) a.say({ t: 'say', text: 'again' }); await wait(80); is('talks too fast', [b.of('say').length < 8, a.of('slow').length > 3], [true, true]);
  // the look comes from the database when the character is saved
  const save = (i, changes) => fetch(`http://127.0.0.1:${PORT}/api/character/save`, { method: 'POST', headers: { Origin: `http://localhost:${PORT}`, Cookie: `cwa=${A[i].token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ seat: A[i].seat, changes }) }).then((r) => r.status);
  is('saved', await save(0, { look: { race: 'Zabrak', features: {}, wear: { 3: 480 }, saber: {}, held: null } }), 200); is('title', await save(0, { titles: { on: 1, owned: [1] } }), 200); is('refused', await save(0, { look: { race: 'Hutt' } }), 400);
  await fetch(`http://127.0.0.1:${PORT}/api/auth/gender`, { method: 'POST', headers: { Origin: `http://localhost:${PORT}`, Cookie: `cwa=${A[0].token}`, 'Content-Type': 'application/json' }, body: '{"gender":"female"}' }); await wait(60);
  const l = b.of('looks'); is('new looks', [l.length, l[0]?.look.race, l[1]?.title, l[2]?.gender], [3, 'Zabrak', 1, 'female']); a.say({ t: 'looks', id: 2, look: {} }); await wait(40); is('not through the line', b.of('looks').length, 3);
  // battle classes: their titles go with the character, and choosing one is seen
  a.say({ t: 'emote', name: 'ClassChange' }); is('title of a class', await save(0, { titles: { on: 32, owned: [] } }), 200); await wait(60); is('class seen', [b.of('emote').at(-1).name, b.of('looks').at(-1).title], ['ClassChange', 32]);
  await save(0, { titles: { on: LAST_TITLE + 1, owned: [] } }); await wait(60); is('no such title', b.of('looks').at(-1).title, 0);
  // the role: only from the database
  is('no role by saving', [await save(1, { role: 'admin' }), await save(1, { look: { race: 'Human', features: {}, wear: {}, saber: {}, held: null, role: 'admin' } })], [400, 400]); b.say({ t: 'role', role: 'admin' });
  await collection('users').updateOne({ _id: A[48]._id }, { $set: { role: 'admin' } }); const boss = await join(48); await wait(80); is('administrator', [b.of('in').at(-1).who.role, boss.of('room')[0].who.filter((w) => w.role).length], ['admin', 0]); boss.ws.close(); await wait(40);
  const before = a.of('in').length, gone = a.of('out').length;
  // the room's people: one clock, the same walkers, what others set off
  is('clock', Math.abs(a.of('clock')[0].now - Date.now()) < 60e3, true); a.say({ t: 'poke', n: 7 }); a.say({ t: 'poke', n: -1 }); a.say({ t: 'poke', n: 'x' }); a.say({ t: 'line', g: 1, n: 3 }); a.say({ t: 'line', g: 1 }); await wait(80);
  is('set off', [b.of('poke').map((m) => m.n), b.of('line').map((m) => [m.g, m.n])], [[7], [[1, 3]]]);
  const h = await join(5, 'Hallway'); await wait(2300); is('walkers', [h.of('room')[0].walk.who.length, h.of('walk').length > 0, h.of('walk').at(-1)?.n > h.of('room')[0].walk.n, a.of('walk').length], [11, true, true, 0]); h.ws.close(); await wait(40);
  // rooms apart, private house, leaving
  const c = await join(2, 'Hangar'); await wait(60); is('other room', [c.of('room')[0].who.length, a.of('in').length - before], [0, 0]); b.go('Hangar'); await wait(60); is('changes room', [a.of('out').length - gone, c.of('in').length, c.of('in')[0].who.name], [1, 1, 'Bot 2']);
  b.say({ t: 'room', room: null }); await wait(40); is('goes home', c.of('out').length, 1); b.go('__proto__'); b.go('Nowhere'); b.say({ t: 'room', room: 'Hangar' }); b.say({ t: 'room', room: 'Hangar', at: 'AAAA' }); await wait(40); is('no such room', c.of('in').length, 1);
  // one place for each account: the newer window
  const a2 = await join(0); await wait(80); is('opened again', [a.code, a2.ws.readyState], [4001, 1]);
  // misuse
  const j = await join(3); j.ws.send('{"t":'); await wait(50); is('no JSON', j.code, 1007); const big = await join(3); big.ws.send('x'.repeat(5000)); await wait(50); is('too long', big.code, 1009);
  const odd = await join(4); for (const s of ['null', '[]', '1', '{"t":"constructor"}', '{"t":["say"]}', '{}']) odd.ws.send(s); odd.ws.send(Buffer.alloc(3)); odd.ws.send(Buffer.alloc(17)); await wait(60); is('odd messages', odd.ws.readyState, 1);
  for (let i = 0; i < 400; i++) odd.move({ x: i }); await wait(80); is('floods', odd.code, 1008);
  // a full copy, then the next one; leaving makes room
  const crowd = await Promise.all(A.slice(5, 47).map((_, i) => join(5 + i, 'Club'))); await wait(300);
  const seen = crowd.map((p) => p.of('room')[0].who.length + p.of('in').length); is('copies of 40', [seen.filter((n) => n === 39).length, seen.filter((n) => n === 1).length], [40, 2]);
  crowd.find((p, i) => seen[i] === 39).ws.close(); await wait(60); const late = await join(47, 'Club'); await wait(80); is('fills up', late.of('room')[0].who.length, 39);
  is('numbers differ', new Set([late.of('room')[0].you, ...late.of('room')[0].who.map((w) => w.id)]).size, 40);
  is('still running', server.exitCode, null); is('nothing written by playing', (await collection('characters').countDocuments()), 50);
} catch (e) { bad++; console.log(e); }
await done(server); console.log(`${good} right, ${bad} wrong`); process.exit(bad ? 1 : 0);
