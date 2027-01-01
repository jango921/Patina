// npm run test:auth : starts the server on its own port with the test database (never the real one) and attacks it.
import { spawn } from 'node:child_process';
import net from 'node:net';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MongoClient } from 'mongodb';

const uri = process.env.MONGODB_TEST_URI; if (!uri?.includes('/cwa_test')) { console.error('MONGODB_TEST_URI is missing'); process.exit(1); }
const mongo = await new MongoClient(uri).connect(), db = mongo.db(), PORT = 18080 + process.pid % 2000, URL0 = `http://localhost:${PORT}`;
for (const c of ['users', 'sessions', 'limits', 'characters']) await db.collection(c).deleteMany({});
const server = spawn('node', [join(import.meta.dirname, '../server/serve.mjs')], { env: { ...process.env, PORT, HOST: '', PUBLIC_ORIGIN: '', OFFLINE: '', TRUST_PROXY: '1', MONGODB_URI: uri }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', () => no(new Error('server did not start'))); });

let good = 0, bad = 0, house = 1;
const is = (what, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) good++; else { bad++; console.log(`WRONG ${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); } };
const call = async (name, data, { cookie = '', ip = '10.0.0.1', headers = {}, raw } = {}) => {
  const r = await fetch(`${URL0}/api/${name.includes('/') ? name : 'auth/' + name}`, { method: data === undefined ? 'GET' : 'POST', body: data === undefined ? undefined : raw ?? JSON.stringify(data),
    headers: { ...(data === undefined ? {} : { 'Content-Type': 'application/json', Origin: URL0 }), Cookie: cookie, 'X-Forwarded-For': ip, ...headers } });
  const set = r.headers.get('set-cookie') ?? '';
  return { status: r.status, set, cookie: set.split(';')[0], retry: r.headers.get('retry-after'), ...(await r.json().catch(() => ({}))) };
};
const raw = (text) => new Promise((ok) => { let all = ''; const s = net.connect(PORT, '127.0.0.1', () => s.write(text)); s.on('data', (d) => { all += d; }); s.on('close', () => ok(all)); s.on('error', () => ok(all)); setTimeout(() => s.destroy(), 1500); });
const PW = 'blue corridor 77 lamp', person = (o = {}) => ({ name: 'Kaz Orrin', username: 'kaz_o', password: PW, email: 'Kaz@Example.org', gender: 'female', terms: true, ...o });

try {
  // creating accounts
  const a = await call('register', person());
  is('register', [a.status, a.user], [200, { username: 'kaz_o', name: 'Kaz Orrin', gender: 'female' }]);
  is('cookie', ['HttpOnly', 'SameSite=Lax', 'Path=/'].every((x) => a.set.includes(x)), true);
  is('me', (await call('me', undefined, { cookie: a.cookie })).user?.name, 'Kaz Orrin');
  is('me, nobody', (await call('me')).user, null);
  is('answer holds no hash', JSON.stringify(a).includes('scrypt'), false);
  const row = await db.collection('users').findOne({ usernameKey: 'kaz_o' });
  is('hash stored', /^scrypt\$65536\$8\$2\$/.test(row.password), true); is('password stored nowhere', JSON.stringify(row).includes(PW), false);
  is('token not stored', (await db.collection('sessions').findOne({ _id: a.cookie.split('=')[1] })), null);
  is('username taken, other case', (await call('register', person({ username: 'KAZ_O', name: 'Someone Else' }))).field, 'username');
  is('name taken, other case', (await call('register', person({ username: 'other', name: 'kaz orrin' }))).field, 'name');
  for (const [k, v] of Object.entries({ username: ['ab', 'a b c', '<script>', 'kaz\u0000o', 'x'.repeat(21), 'kаz_x'], name: ['Al', '<b>Al</b>', 'Two  Spaces', ' Lead', '$where'], password: ['short', '1234567890', 'aaaaaaaaaaaa', 'password123', 'Password!!1', 'fresh rocks it 1', 'the-Fresh-Prince', 'x'.repeat(129)],
    email: ['no', 'a@b', 'a b@c.de', 'a@b.c\r\nBcc: x@y.z'] })) for (const x of v) { const r = await call('register', person({ username: 'fresh', name: 'Fresh Face', [k]: x }), { ip: `10.1.0.${house++}` }); is(`refuse ${k} ${x.slice(0, 20)}`, [r.status, r.field], [400, k]); }
  for (const x of ['', 'Female', 'other', { $ne: null }, undefined, 1]) is(`refuse gender ${x}`, (await call('register', person({ username: 'fresh', name: 'Fresh Face', gender: x }), { ip: `10.1.1.${house++}` })).field, 'gender');
  // changing the gender
  is('gender', [(await call('gender', { gender: 'male' }, { cookie: a.cookie })).user?.gender, (await call('me', undefined, { cookie: a.cookie })).user.gender], ['male', 'male']);
  is('gender, not logged in', (await call('gender', { gender: 'female' })).status, 401); is('gender, foreign origin', (await call('gender', { gender: 'female' }, { cookie: a.cookie, headers: { Origin: 'https://evil.example' } })).status, 403);
  for (const x of ['x', { $set: 1 }, null]) is('odd gender', (await call('gender', { gender: x, username: 'x' }, { cookie: a.cookie })).status, 400);
  const kept = await db.collection('users').findOne({ usernameKey: 'kaz_o' }); is('only the gender changed', { ...kept, gender: 'female' }, row);
  await db.collection('users').updateOne({ usernameKey: 'kaz_o' }, { $unset: { gender: 1 } }); is('an account from before', (await call('me', undefined, { cookie: a.cookie })).user.gender, 'male');
  is('terms', (await call('register', person({ username: 'fresh', name: 'Fresh Face', terms: 'yes' }))).field, 'terms');
  // the same name many times at once: only one may win
  const race = await Promise.all(Array.from({ length: 8 }, (_, i) => call('register', person({ username: 'racer', name: 'Race ' + 'abcdefgh'[i] }), { ip: `10.2.0.${i}` })));
  is('race', race.map((r) => r.status).sort(), [200, ...Array(7).fill(409)]);

  // database injection, wrong types, wrong shapes
  for (const x of [{ $ne: null }, { $gt: '' }, ['kaz_o'], 5, null, true]) { is('injected username', (await call('login', { username: x, password: PW })).status, 400); is('injected password', (await call('login', { username: 'kaz_o', password: x })).status, 400); }
  is('__proto__', (await call('login', {}, { raw: '{"__proto__":{"username":"kaz_o","password":"x"}}' })).status, 400);
  is('no JSON', (await call('login', {}, { raw: '{' })).status, 400); is('an array', (await call('login', [])).status, 400);
  is('too long', (await call('login', { username: 'x'.repeat(9000), password: 'x' })).status, 413);
  is('unknown address', (await call('constructor', {})).status, 404); is('GET cannot log out', (await fetch(`${URL0}/api/auth/logout`)).status, 405);

  // other sites
  const login = { username: 'kaz_o', password: PW };
  is('foreign origin', (await call('login', login, { headers: { Origin: 'https://evil.example' } })).status, 403);
  is('origin null', (await call('login', login, { headers: { Origin: 'null' } })).status, 403);
  is('form post', (await call('login', login, { headers: { 'Content-Type': 'text/plain' } })).status, 415);

  // logging in and out
  const b = await call('login', { username: 'KAZ_O', password: PW }, { cookie: a.cookie, ip: '10.3.0.1' });
  is('login', b.status, 200); is('new session number', b.cookie !== a.cookie, true); is('old one ended', (await call('me', undefined, { cookie: a.cookie })).user, null);
  const wrong = await call('login', { ...login, password: PW + 'x' }, { ip: '10.3.0.2' }), nobody = await call('login', { ...login, username: 'nobody' }, { ip: '10.3.0.2' });
  is('same answer for wrong name and wrong password', [wrong.status, wrong.error], [nobody.status, nobody.error]);
  const time = async (username) => { const all = []; for (let i = 0; i < 7; i++) { const t = performance.now(); await call('login', { username, password: 'wrong wrong 12' }, { ip: `10.4.${username.length}.${i}` }); all.push(performance.now() - t); } return all.sort((x, y) => x - y)[3]; };
  const [t1, t2] = [await time('kaz_o'), await time('nobody99')]; is(`same time (${t1.toFixed(0)} and ${t2.toFixed(0)} ms)`, Math.max(t1, t2) / Math.min(t1, t2) < 1.5, true);
  await call('logout', {}, { cookie: b.cookie }); is('logged out', (await call('me', undefined, { cookie: b.cookie })).user, null);
  is('made-up session', (await call('me', undefined, { cookie: 'cwa=' + 'A'.repeat(43) })).user, null);
  const late = await call('login', login, { ip: '10.3.0.3' }); await db.collection('sessions').updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  is('session over', (await call('me', undefined, { cookie: late.cookie })).user, null);

  // changing the password
  const c = await call('login', login, { ip: '10.5.0.1' }), d = await call('login', login, { ip: '10.5.0.2' }), NEW = 'seven quiet moons 4';
  is('change, not logged in', (await call('password', { old: PW, password: NEW })).status, 401);
  is('change, wrong old one', (await call('password', { old: 'x', password: NEW }, { cookie: c.cookie })).status, 403);
  const e = await call('password', { old: PW, password: NEW }, { cookie: c.cookie }); is('change', e.status, 200);
  is('stays in', (await call('me', undefined, { cookie: e.cookie })).user?.name, 'Kaz Orrin');
  is('others are out', [(await call('me', undefined, { cookie: c.cookie })).user, (await call('me', undefined, { cookie: d.cookie })).user], [null, null]);
  is('old password', (await call('login', login, { ip: '10.5.0.3' })).status, 401); is('new password', (await call('login', { ...login, password: NEW }, { ip: '10.5.0.3' })).status, 200);

  // guessing: all at once from one address, the right one last
  const guesses = await Promise.all(Array.from({ length: 14 }, () => call('login', { username: 'racer', password: 'guess guess 1' }, { ip: '10.6.0.1' })));
  is('guesses let through', guesses.filter((r) => r.status === 401).length, 8); is('says when', guesses.some((r) => r.status === 429 && +r.retry > 0), true);
  is('even the right one waits', (await call('login', { username: 'racer', password: PW }, { ip: '10.6.0.1' })).status, 429);
  is('the player elsewhere gets in', (await call('login', { username: 'racer', password: PW }, { ip: '10.6.0.2' })).status, 200);
  const many = await Promise.all(Array.from({ length: 45 }, (_, i) => call('login', { username: 'no' + i, password: 'x' }, { ip: '10.7.0.1' }))); is('one address, many names', many.filter((r) => r.status === 429).length, 5);
  const forged = await Promise.all(Array.from({ length: 12 }, (_, i) => call('login', { username: 'racer', password: 'guess guess 2' }, { ip: `1.2.3.${i}, 10.8.0.1` }))); is('invented addresses do not help', forged.filter((r) => r.status === 429).length, 4);
  const six = await Promise.all(Array.from({ length: 10 }, (_, i) => call('login', { username: 'racer', password: 'guess guess 3' }, { ip: `2001:db8::${i + 1}` }))); is('IPv6 household', six.filter((r) => r.status === 429).length, 2);

  const sly = await call('register', person({ username: 'sly', name: 'Sly One', role: 'admin' }), { ip: '10.9.0.9' }); is('no role by asking', [sly.status, sly.user?.role], [200, undefined]);
  // characters: each account has its own
  const p1 = (await call('register', person({ username: 'one', name: 'Player One' }), { ip: '10.9.0.1' })).cookie, p2 = (await call('register', person({ username: 'two', name: 'Player Two', gender: 'male' }), { ip: '10.9.0.2' })).cookie;
  const as = (cookie, name, data, o) => call(`character/${name}`, data, { cookie, ...o }), look = { race: 'Togruta', features: { 16: 950274 }, wear: { 3: 112 }, saber: {}, held: null };
  const o1 = await as(p1, 'open', {}), o2 = await as(p2, 'open', {});
  is('new character', [o1.user, o1.data, o2.data], [{ username: 'one', name: 'Player One', gender: 'female' }, {}, {}]);
  is('save', (await as(p1, 'save', { seat: o1.seat, changes: { look, store: { credits: 9950, owned: [112, 112] } } })).status, 200);
  is('kept', (await as(p1, 'open', {})).data, { look, store: { credits: 9950, owned: [112, 112] } }); is('the other has nothing of it', (await as(p2, 'open', {})).data, {});
  is('older window', (await as(p1, 'save', { seat: o1.seat, changes: { wishList: [1] } })).status, 409);
  const s1 = (await as(p1, 'open', {})).seat; is("somebody else's seat", (await as(p2, 'save', { seat: s1, changes: { wishList: [1] } })).status, 409); is('not logged in', [(await as('', 'open', {})).status, (await as('', 'save', { seat: s1, changes: { look } })).status], [401, 401]);
  is('foreign origin', (await as(p1, 'open', {}, { headers: { Origin: 'https://evil.example' } })).status, 403);
  const deep = JSON.parse('{"a":'.repeat(30) + '1' + '}'.repeat(30));
  for (const changes of [null, [], {}, { password: 'x' }, { look: { ...look, race: 'Hutt' } }, { look: { ...look, wear: { 3: { $gt: 1 } } } }, { look: { ...look, admin: 1 } }, { store: { credits: -1, owned: [] } }, { store: { credits: 1, owned: ['x'] } }, { houses: { $where: 1 } }, { houses: { a: { $set: 1 } } }, { houses: deep }, { 'look.race': 'x' }, { __proto__x: 1 }, { feed: {} }, { titles: { t: 'x'.repeat(3000) } }])
    is(`refuse ${JSON.stringify(changes)?.slice(0, 50)}`, (await as(p1, 'save', { seat: s1, changes })).status, 400);
  const classes = { active: 1001, xp: { 1: 800, 1001: 3964 }, open: [1002], seen: { basics: 1, 1001: 1 } }; is('battle classes', (await as(p1, 'save', { seat: s1, changes: { classes } })).status, 200);
  for (const odd of [{ active: 7 }, { xp: { 1: -5 } }, { xp: { 1: 1.5 } }, { xp: { 9: 5 } }, { open: [5] }, { role: 1 }]) is(`refuse class ${JSON.stringify(odd)}`, (await as(p1, 'save', { seat: s1, changes: { classes: { ...classes, ...odd } } })).status, 400);
  is('cards and decks', (await as(p1, 'save', { seat: s1, changes: { cards: { won: { one01: 1620 }, own: { double: 3 }, decks: [{ name: 'Mine', cards: [['clone', 3], ['double', 2]] }], use: 0, seen: 1 } } })).status, 200); is('refuse a list of cards', (await as(p1, 'save', { seat: s1, changes: { cards: [1] } })).status, 400);
  is('odd seat', (await as(p1, 'save', { seat: { $ne: '' }, changes: { wishList: [1] } })).status, 400); is('too much', (await as(p1, 'save', { seat: s1, changes: { houses: { a: Array(1100).fill('x'.repeat(1000)) } } })).status, 413);
  is('big house', (await as(p1, 'save', { seat: s1, changes: { houses: { a: Array(3000).fill({ id: 1, at: [1.5, 2.25, 3], turn: 0.5 }) } } })).status, 200);
  is('nothing else changed', (await as(p1, 'open', {})).data.look, look);

  // files and the game page
  const get = (p, o) => fetch(URL0 + p, { redirect: 'manual', ...o });
  for (const p of ['/play', '/play.html', '/play?room=Hangar', '/%70lay', '//play', '/x/../play.html']) { const r = await get(p); is(`game closed: ${p}`, [r.status, r.headers.get('location')], [303, '/?login']); }
  is('game open', (await get('/play', { headers: { Cookie: e.cookie } })).status, 200);
  for (const p of ['/../.env', '/..%2f.env', '/%2e%2e/.env', '/packs/../.env', '/packs/..%2f..%2f.env', '/packs/%2e%2e%2f%2e%2e%2fserver/auth.mjs', '/....//.env', '/.env', '/..\\.env']) is(`outside: ${p}`, (await raw(`GET ${p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)).split(' ')[1], '404');
  for (const [p, h, s] of [['/%', '', '400'], ['/%00', '', '400'], ['/src/main.js', 'Range: rubbish\r\n', '200'], ['/src/main.js', 'Range: bytes=9-2\r\n', '416'], ['/src/main.js', 'Range: bytes=-5\r\n', '206'], ['/src/main.js', 'Range: bytes=999999999-\r\n', '416'], ['/src', '', '404']])
    is(`odd request ${p} ${h.trim()}`, (await raw(`GET ${p} HTTP/1.1\r\nHost: x\r\n${h}Connection: close\r\n\r\n`)).split(' ')[1], s);
  // kept and compressed files
  const js = '/src/main.js', whole = readFileSync(join(import.meta.dirname, '../web/src/main.js')), as1 = (h, p = js) => get(p, { headers: { 'Accept-Encoding': 'identity', ...h } });
  const none = await as1({}), br = await as1({ 'Accept-Encoding': 'gzip, deflate, br' }), gz = await as1({ 'Accept-Encoding': 'gzip, br;q=0' }), tag = none.headers.get('etag');
  is('encodings', [none, br, gz].map((r) => r.headers.get('content-encoding')), [null, 'br', 'gzip']); is('same tag', [br, gz].map((r) => r.headers.get('etag')), [tag, tag]);
  for (const r of [none, br, gz]) is(`contents ${r.headers.get('content-encoding')}`, Buffer.from(await r.arrayBuffer()).equals(whole), true);
  const again = await as1({ 'If-None-Match': `"x", ${tag}` }); is('unchanged', [again.status, (await again.arrayBuffer()).byteLength], [304, 0]); is('changed', (await as1({ 'If-None-Match': 'W/"x-1"' })).status, 200);
  const part = await as1({ Range: 'bytes=0-9', 'Accept-Encoding': 'br' }); is('part', [part.status, part.headers.get('content-encoding'), await part.text()], [206, null, whole.toString('latin1', 0, 10)]);
  const page = await as1({ Cookie: e.cookie, 'If-None-Match': '*' }, '/play'); is('game page never kept', [page.status, page.headers.get('cache-control'), page.headers.get('etag')], [200, 'no-store', null]);
  is('copies cannot be listed', (await get('/.cache/compressed')).status, 404);
  const h = (await get('/')).headers; is('headers', [h.get('x-frame-options'), h.get('x-content-type-options'), /unsafe/.test(h.get('content-security-policy')), h.get('access-control-allow-origin')], ['DENY', 'nosniff', false, null]);
  is('still running', server.exitCode, null);
} catch (e) { bad++; console.log(e); }
server.kill(); for (const c of ['users', 'sessions', 'limits', 'characters']) await db.collection(c).deleteMany({});
await mongo.close(); console.log(`${good} right, ${bad} wrong`); process.exit(bad ? 1 : 0);
