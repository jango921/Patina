// Accounts: /api/auth/{me, register, login, logout, password, gender}. How it is protected is written down in README.md, "Accounts".
import { createHash, randomBytes } from 'node:crypto';
import { MongoServerError, ObjectId } from 'mongodb';
import { events } from './events.mjs';
import { limits, sessions, users } from './db.mjs';
import { Busy, checkPassword, hashPassword, outdated } from './passwords.mjs';
import { HTTPS, ORIGINS, TRUST_PROXY } from './config.mjs';
import { checkEmail, checkGender, checkName, checkPasswordRules, checkUsername } from '../web/home/rules.js';

const MINUTE = 60e3, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const IDLE = 7 * DAY, LONGEST = 30 * DAY;                          // a session ends after a week unused, and after a month in any case
const COOKIE = HTTPS ? '__Host-cwa' : 'cwa';
const MAX_BODY = 4096;

export class Refused extends Error { constructor(status, message, field, wait) { super(message); Object.assign(this, { status, field, wait }); } }
const sha = (s) => createHash('sha256').update(s).digest('hex');
const key = (s) => s.normalize('NFKC').toLowerCase();

// ---- who is asking ----
export function addressOf(req) {
  const last = TRUST_PROXY ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim() : '';
  const ip = (last || req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::'), a = head.split(':').filter(Boolean), b = (tail ?? '').split(':').filter(Boolean);
  return [...a, ...(tail === undefined ? [] : Array(Math.max(0, 8 - a.length - b.length)).fill('0')), ...b].slice(0, 4).join(':');   // one household has a whole /64
}

// ---- slowing down ----
// Counted in the database before the work is done, so that neither a restart nor many requests at once get around it.
export async function count(what, most, ms) {
  const slot = Math.floor(Date.now() / ms), _id = `${what}:${slot}`, expiresAt = new Date((slot + 1) * ms);
  const add = () => limits.findOneAndUpdate({ _id }, { $inc: { n: 1 }, $setOnInsert: { expiresAt } }, { upsert: true, returnDocument: 'after' });
  const { n } = await add().catch((e) => { if (e.code === 11000) return add(); throw e; });
  if (n > most) throw new Refused(429, 'Too many tries. Please wait a while and try again.', undefined, Math.ceil((expiresAt - Date.now()) / 1000));
  return () => limits.deleteOne({ _id });
}

// ---- sessions ----
// The browser holds a random number, the database only its hash: somebody who reads the database cannot log in with it.
const tokenOf = (req) => {
  for (const part of String(req.headers.cookie ?? '').split(';')) { const [k, v] = part.trim().split('='); if (k === COOKIE && /^[\w-]{43}$/.test(v ?? '')) return v; }
  return null;
};
const cookie = (value, seconds) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${HTTPS ? '; Secure' : ''}`;
async function begin(req, res, user) {
  const old = tokenOf(req), token = randomBytes(32).toString('base64url'), now = Date.now();
  if (old) await sessions.deleteOne({ _id: sha(old) });
  await sessions.insertOne({ _id: sha(token), user: user._id, version: user.version, createdAt: new Date(now), expiresAt: new Date(now + IDLE) });
  res.setHeader('Set-Cookie', cookie(token, LONGEST / 1000));
}
export async function whoIs(req) {
  const token = tokenOf(req); if (!token) return null;
  const now = Date.now(), s = await sessions.findOne({ _id: sha(token), expiresAt: { $gt: new Date(now) } });
  if (!s) return null;
  const user = await users.findOne({ _id: s.user });
  if (!user || user.version !== s.version) { await sessions.deleteOne({ _id: s._id }); return null; }   // the password was changed since
  const until = Math.min(now + IDLE, +s.createdAt + LONGEST);
  if (until - s.expiresAt > HOUR) await sessions.updateOne({ _id: s._id }, { $set: { expiresAt: new Date(until) } });
  return user;
}

// ---- requests ----
export async function body(req, most = MAX_BODY) {
  if (!ORIGINS.has(req.headers.origin)) throw new Refused(403, 'This request did not come from the game\'s own page.');   // no other site can act for a player
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new Refused(415, 'JSON expected.');
  const parts = []; let size = 0;
  for await (const part of req) { if ((size += part.length) > most) throw new Refused(413, 'Too much data.'); parts.push(part); }
  let data; try { data = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new Refused(400, 'JSON expected.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Refused(400, 'JSON expected.');
  return data;
}
// Only plain text gets through: an object such as {"$ne": null} never reaches a query.
function field(data, name, check, ...more) {
  const value = Object.hasOwn(data, name) ? data[name] : undefined;
  if (typeof value !== 'string') throw new Refused(400, 'Please fill in every field.', name);
  const wrong = check?.(value, ...more);
  if (wrong) throw new Refused(400, wrong, name);
  return value;
}
export const shown = (user) => (user ? { username: user.username, name: user.name, gender: user.gender ?? 'male', ...(user.role && { role: user.role }), ...(user.membership && { membership: user.membership }) } : null);     // the role is only ever given with tools/player.mjs

const POST = {
  async register(req, res) {
    const data = await body(req), name = field(data, 'name', checkName), username = field(data, 'username', checkUsername);
    const password = field(data, 'password', checkPasswordRules, username, name), email = field(data, 'email', checkEmail), gender = field(data, 'gender', checkGender);
    if (data.terms !== true) throw new Refused(400, 'Please read and accept the terms first.', 'terms');
    await count(`register:${addressOf(req)}`, 20, HOUR);
    const taken = await users.findOne({ $or: [{ usernameKey: key(username) }, { nameKey: key(name) }] });
    const refuse = (which) => { throw which === 'nameKey' ? new Refused(409, 'Another character has this name.', 'name') : new Refused(409, 'This username is taken.', 'username'); };
    if (taken) refuse(taken.usernameKey === key(username) ? 'usernameKey' : 'nameKey');
    // The address is not confirmed by mail, so nothing is said about one that is already in use.
    const user = { _id: new ObjectId(), username, usernameKey: key(username), name, nameKey: key(name), email: email.toLowerCase(), gender, membership: 'lifetime', password: await hashPassword(password), version: 1,
      createdAt: new Date(), lastLoginAt: new Date() };
    try { await users.insertOne(user); } catch (e) { if (e instanceof MongoServerError && e.code === 11000) refuse(Object.keys(e.keyPattern ?? {})[0]); throw e; }
    await begin(req, res, user);
    return { user: shown(user) };
  },
  async login(req, res) {
    const data = await body(req), username = field(data, 'username'), password = field(data, 'password');
    const no = () => new Refused(401, 'Wrong username or password.');
    if (username.length > 100 || password.length > 1000) throw no();
    const ip = addressOf(req), who = sha(key(username));
    await count(`login:${ip}`, 40, 15 * MINUTE);
    const forget = await count(`login:${ip}:${who}`, 8, 15 * MINUTE);
    await count(`login:${who}`, 200, HOUR);                         // many addresses against one account; high, so that nobody can lock a player out cheaply
    const user = await users.findOne({ usernameKey: key(username) });
    if (!await checkPassword(password, user?.password)) throw no();
    // Only if the password was not changed in the meantime
    const set = { lastLoginAt: new Date(), ...(outdated(user.password) ? { password: await hashPassword(password) } : {}) };
    const { matchedCount } = await users.updateOne({ _id: user._id, version: user.version }, { $set: set });
    if (!matchedCount) throw no();
    await forget(); await begin(req, res, user);
    return { user: shown(user) };
  },
  async logout(req, res) {
    await body(req);
    const token = tokenOf(req); if (token) await sessions.deleteOne({ _id: sha(token) });
    res.setHeader('Set-Cookie', cookie('', 0));
    return { user: null };
  },
  // The character's gender, changed in the My Character window.
  async gender(req) {
    const data = await body(req), user = await whoIs(req);
    if (!user) throw new Refused(401, 'Please log in first.');
    const gender = field(data, 'gender', checkGender);
    await count(`gender:${user._id}`, 60, HOUR);
    await users.updateOne({ _id: user._id }, { $set: { gender } }); events.emit('character', String(user._id), { gender });
    return { user: shown({ ...user, gender }) };
  },
  // Changing the password ends every other session of the account.
  async password(req, res) {
    const data = await body(req), user = await whoIs(req);
    if (!user) throw new Refused(401, 'Please log in first.');
    await count(`password:${user._id}`, 8, 15 * MINUTE);
    const old = field(data, 'old'), password = field(data, 'password', checkPasswordRules, user.username, user.name);
    if (old.length > 1000 || !await checkPassword(old, user.password)) throw new Refused(403, 'This is not your present password.', 'old');
    const next = await hashPassword(password), version = user.version + 1;
    const { matchedCount } = await users.updateOne({ _id: user._id, version: user.version }, { $set: { password: next }, $inc: { version: 1 } });
    if (!matchedCount) throw new Refused(409, 'The password was just changed elsewhere. Please log in again.');
    await sessions.deleteMany({ user: user._id });
    await begin(req, res, { ...user, version });
    return { user: shown(user) };
  },
};

export async function respond(req, res, what, table, name) {
  const send = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  try {
    if (table === POST && name === 'me' && req.method === 'GET') return send(200, { user: shown(await whoIs(req)) });
    if (!Object.hasOwn(table, name)) throw new Refused(404, 'Not found.');
    if (req.method !== 'POST') throw new Refused(405, 'Method not allowed.');
    send(200, await table[name](req, res));
  } catch (e) {
    if (e instanceof Refused) {
      if (e.wait) res.setHeader('Retry-After', e.wait);
      if (e.status === 413) res.setHeader('Connection', 'close');
      return send(e.status, { error: e.message, field: e.field });
    }
    if (e instanceof Busy) return send(503, { error: 'The server is very busy. Please try again in a moment.' });
    console.error(`${what}:`, e.name, e.code ?? '', e.message);          // never what the player typed
    if (!res.headersSent) send(500, { error: 'Something went wrong. Please try again later.' });
  }
}
export const handleAuth = (req, res, name) => respond(req, res, `auth/${name}`, POST, name);
