// npm run test:houses : a house is kept piece by piece where its owner left it, also when the server starts anew, and nobody else can touch it. Uses the test database.
import { accounts, collection, done, serve, wipe } from './players.mjs';
import { LARGEST, MOST_PIECES } from '../web/src/houserules.js';
const PORT = 8093; let good = 0, bad = 0, server;
const is = (what, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) good++; else { bad++; console.log('WRONG', what, JSON.stringify(a)?.slice(0, 400), 'should be', JSON.stringify(b)?.slice(0, 400)); } };
await wipe(); server = await serve(PORT);
try {
  const A = await accounts(3), [a, b, c] = A;
  const call = (who, name, data) => fetch(`http://127.0.0.1:${PORT}/api/character/${name}`, { method: 'POST', headers: { Origin: `http://localhost:${PORT}`, Cookie: `cwa=${who.token}`, 'Content-Type': 'application/json', 'X-Forwarded-For': who.ip }, body: JSON.stringify(data) }).then(async (r) => ({ status: r.status, ...await r.json() }));
  const open = async (who) => { const r = await call(who, 'open', {}); who.seat = r.seat; return r; }, save = (who, changes) => call(who, 'save', { seat: who.seat, changes }).then((r) => r.status);
  const piece = (item = 2150, more) => ({ item, p: [400.125, 3.5, 460.25], q: [0, 0.38268, 0, 0.92388], s: 1.25, ...more }), house = (things, more) => ({ things, ...more });
  const mustafar = house([piece(), piece(2151, { p: [401, -2.5, 470] })], { name: [1, 102, 205], locked: true, visited: 1798800000000 }), kamino = house([piece(7)]);

  const first = await open(a); is('everybody is a lifetime member', first.user.membership, 'lifetime'); is('no house yet', Object.keys(first.data).filter((k) => k.startsWith('house')), []);
  is('kept', await save(a, { 'house:Mustafar': mustafar }), 200); is('another lot', await save(a, { 'house:Kamino': kamino, wishList: [5] }), 200);
  const both = (await open(a)).data; is('comes back as it was', [both['house:Mustafar'], both['house:Kamino'], both.wishList], [{ name: mustafar.name, locked: true, visited: mustafar.visited, things: mustafar.things }, kamino, [5]]);
  is('one document for each lot', (await collection('houses').find({ user: a._id }).toArray()).map((h) => h.lot).sort(), ['Kamino', 'Mustafar']); is('not in the character', Object.keys((await collection('characters').findOne({ _id: a._id })).data).sort(), ['look', 'wishList']);
  is("the other has nothing of it", Object.keys((await open(b)).data), ['look']);

  // a piece moved, all picked up, the server started anew
  const moved = house([piece(2150, { p: [410, 3.5, 460], s: LARGEST })]); is('moved', await save(a, { 'house:Mustafar': moved }), 200); is('emptied', await save(a, { 'house:Kamino': house([]) }), 200);
  const old = server; server = null; await new Promise((ok) => { old.once('exit', ok); old.kill(); }); server = await serve(PORT);
  const later = (await open(a)).data; is('after a new start', [later['house:Mustafar'], later['house:Kamino']], [moved, house([])]);

  // who may write, and what
  is('older window', [await call(a, 'save', { seat: 'old', changes: { 'house:Mustafar': kamino } }).then((r) => r.status), (await open(a)).data['house:Mustafar'].things.length], [409, 1]);
  const odd = { 'unknown lot': { 'house:Nowhere': kamino }, 'no lot': { 'house:': kamino }, 'the old form': { houses: { Mustafar: kamino } }, list: { 'house:Kamino': [] }, 'no pieces': { 'house:Kamino': {} }, command: { 'house:Kamino': house([piece({ $gt: 1 })]) }, 'more fields': { 'house:Kamino': house([], { user: 'x' }) },
    'field of a piece': { 'house:Kamino': house([piece(7, { x: 1 })]) }, 'no place': { 'house:Kamino': house([piece(7, { p: [1, null, 2] })]) }, 'two numbers': { 'house:Kamino': house([piece(7, { p: [1, 2] })]) }, 'too large': { 'house:Kamino': house([piece(7, { s: 50 })]) }, name: { 'house:Kamino': house([], { name: ['x', 1, 2] }) },
    'too many': { 'house:Kamino': house(Array(MOST_PIECES + 1).fill({ item: 1, p: [1, 1, 1], q: [0, 0, 0, 1], s: 1 })) }, 'one bad of two': { 'house:Kamino': kamino, 'house:Mustafar': [] } };
  for (const [what, changes] of Object.entries(odd)) is(`refuse ${what}`, await save(a, changes), 400);
  is('nothing of that was kept', (await open(a)).data['house:Kamino'], house([]));
  const big = house(Array.from({ length: MOST_PIECES }, (_, i) => piece(1000 + i % 800, { p: [384 + i % 128 + 0.123, 1.234, 448 + i % 64 + 0.567] }))); is('a very large house', await save(a, { 'house:Mustafar': big }), 200); is('comes back whole', (await open(a)).data['house:Mustafar'], big);

  // houses from before they had a collection of their own
  await collection('houses').insertOne({ user: c._id, lot: 'Kamino', things: [piece(9)], updatedAt: new Date() });
  await collection('characters').updateOne({ _id: c._id }, { $set: { 'data.houses': { Mustafar: mustafar, Kamino: kamino } } });
  const was = (await open(c)).data; is('moved over, the newer one wins', [was['house:Mustafar'], was['house:Kamino'].things[0].item, was.houses], [{ name: mustafar.name, locked: true, visited: mustafar.visited, things: mustafar.things }, 9, undefined]);
  is('gone from the character', (await collection('characters').findOne({ _id: c._id })).data.houses, undefined);
  await collection('characters').updateOne({ _id: b._id }, { $set: { 'data.houses': { Gone: kamino, Ryloth: kamino } } }); const some = (await open(b)).data; is('what does not fit is not thrown away', [some['house:Ryloth'], (await collection('characters').findOne({ _id: b._id })).data.houses], [kamino, { Gone: kamino }]);
  // members from before there were members
  await collection('users').updateOne({ _id: b._id }, { $unset: { membership: '' } }); const next = server; server = null; await new Promise((ok) => { next.once('exit', ok); next.kill(); }); server = await serve(PORT); is('old account becomes a member', (await open(b)).user.membership, 'lifetime');
  is('still running', server.exitCode, null);
} catch (e) { bad++; console.log(e); }
if (server) await done(server); else process.exitCode = 1;
console.log(`${good} right, ${bad} wrong`); process.exit(bad ? 1 : 0);
