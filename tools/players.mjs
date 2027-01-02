// Simulated players for tests: accounts made straight in the test database, each with a line to the server.
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { MongoClient, ObjectId } from 'mongodb';
import { WebSocket } from 'ws';
import { SIZE, write } from '../web/src/wire.js';

export const uri = process.env.MONGODB_TEST_URI;
if (!uri?.includes('/cwa_test') || uri === process.env.MONGODB_URI) { console.error('MONGODB_TEST_URI is missing (npm run db).'); process.exit(1); }
const mongo = await new MongoClient(uri).connect(), db = mongo.db(), ALL = ['users', 'sessions', 'limits', 'characters', 'houses'];
export const wipe = () => Promise.all(ALL.map((c) => db.collection(c).deleteMany({})));
export const collection = (n) => db.collection(n);
export async function serve(port, more = {}) {
  const server = spawn('node', [join(import.meta.dirname, '../server/serve.mjs')], { env: { ...process.env, PORT: port, HOST: '', PUBLIC_ORIGIN: '', OFFLINE: '', TRUST_PROXY: '1', MONGODB_URI: uri, ...more }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', () => no(new Error('server did not start'))); }); return server;
}
export const done = async (server) => { server.kill(); await wipe(); await mongo.close(); };
export async function accounts(n, look = () => ({ race: 'Human', features: {}, wear: { 1: 62, 3: 112, 4: 123 }, saber: {}, held: null })) {
  const now = new Date(), list = Array.from({ length: n }, (_, i) => ({ _id: new ObjectId(), token: randomBytes(32).toString('base64url'), seat: randomBytes(16).toString('hex'), name: `Bot ${i + 1}`, gender: i % 2 ? 'female' : 'male', ip: `10.${i >> 8 & 255}.${i & 255}.1` }));
  await collection('users').insertMany(list.map((a, i) => ({ _id: a._id, username: `bot${i}`, usernameKey: `bot${i}`, name: a.name, nameKey: a.name.toLowerCase(), email: 'a@example.org', gender: a.gender, membership: 'lifetime', password: 'x'.repeat(60), version: 1, createdAt: now, lastLoginAt: now })));
  await collection('sessions').insertMany(list.map((a) => ({ _id: createHash('sha256').update(a.token).digest('hex'), user: a._id, version: 1, createdAt: now, expiresAt: new Date(+now + 864e5) })));
  await collection('characters').insertMany(list.map((a, i) => ({ _id: a._id, seat: a.seat, data: { look: look(i) }, createdAt: now, updatedAt: now })));
  return list;
}
export const state = (s) => { const b = Buffer.alloc(SIZE); write(new DataView(b.buffer, b.byteOffset), 0, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, flags: 0, ...s }); return b; };
export function line(port, a, { seat = a.seat, origin = `http://localhost:${port}`, cookie = `cwa=${a.token}`, path = '/api/room' } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}?seat=${seat}`, { headers: { Origin: origin, Cookie: cookie, 'X-Forwarded-For': a.ip } }), got = [], moves = [];
  const p = { ws, got, moves, bytes: 0, status: 101, code: null, say: (m) => ws.send(JSON.stringify(m)), go: (room, s) => p.say({ t: 'room', room, at: state(s).toString('base64') }), move: (s) => ws.send(state(s)),
    of: (t) => got.filter((m) => m.t === t), ready: new Promise((ok) => { ws.on('open', ok); ws.on('error', ok); }) };
  ws.on('unexpected-response', (_, r) => { p.status = r.statusCode; ws.terminate(); }); ws.on('close', (c) => { p.code = c; });
  ws.on('message', (d, binary) => { p.bytes += d.length; if (binary) { p.moves.push(d); p.onmove?.(d); } else got.push(JSON.parse(d)); });
  return p;
}
export const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
