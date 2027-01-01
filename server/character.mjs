// What a player's character is, has and has done: /api/character/{open, save}. One document per account in the collection `characters`.
// The game sends every change at once; whatever another account did in the same browser does not matter.
// The amounts (credits, scores) are still worked out in the browser: checked here for shape, not for honesty.
import { randomBytes } from 'node:crypto';
import { events } from './events.mjs';
import { characters } from './db.mjs';
import { Refused, body, count, respond, shown, whoIs } from './auth.mjs';
import { assetData } from './config.mjs';
import { classOf } from '../web/src/ranks.js';

const RACES = new Set(Object.keys(assetData('ui/custom.json', { races: {} }).races));
const MOST = 1 << 20;                                               // bytes of one request
const whole = (n, top = 1e9) => Number.isInteger(n) && n >= 0 && n <= top;
const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const slots = (x) => plain(x) && Object.entries(x).every(([k, id]) => /^\d{1,2}$/.test(k) && whole(id));
// Any plain data, but nothing the database could take for a command, and nothing endless.
const tame = (x, depth = 0) => x === null || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length <= 2000)
  || (typeof x === 'object' && depth < 10 && Object.entries(x).every(([k, v]) => k.length <= 100 && !/^\$|\0|^__proto__$/.test(k) && tame(v, depth + 1)));
const list = (x) => Array.isArray(x) && x.length <= 20000, CHECK = {
  look: (x) => plain(x) && Object.keys(x).every((k) => ['race', 'features', 'wear', 'saber', 'held'].includes(k)) && RACES.has(x.race) && slots(x.features) && slots(x.wear) && slots(x.saber) && (x.held === null || x.held === 'saber' || whole(x.held)),
  store: (x) => plain(x) && whole(x.credits) && list(x.owned) && x.owned.every((id) => whole(id)) && tame(x),
  classes: (x) => plain(x) && Object.keys(x).every((k) => ['active', 'xp', 'open', 'seen'].includes(k)) && !!classOf(x.active) && plain(x.xp) && Object.entries(x.xp).every(([id, n]) => !!classOf(id) && whole(n)) && list(x.open) && x.open.every(classOf) && plain(x.seen),
  wishList: (x) => list(x) && x.every((id) => whole(id)), recentGames: list, feed: list,
  ...Object.fromEntries(['houses', 'titles', 'tournaments', 'emotes', 'likes', 'plays', 'highScores', 'stages', 'tdStages', 'sfMissions', 'duels', 'tdDeck', 'cards'].map((k) => [k, plain])),
};

const POST = {
  // The game starts. Whoever opened it last has the seat: an older window of the same account can no longer write over what the newer one does.
  async open(req) {
    await body(req); const user = await whoIs(req);
    if (!user) throw new Refused(401, 'Please log in first.');
    const seat = randomBytes(16).toString('hex'), now = new Date();
    const own = () => characters.findOneAndUpdate({ _id: user._id }, { $set: { seat }, $setOnInsert: { createdAt: now, updatedAt: now, data: {} } }, { upsert: true, returnDocument: 'after' });
    const { data } = await own().catch((e) => { if (e.code === 11000) return own(); throw e; });
    return { user: shown(user), seat, data };
  },
  async save(req) {
    const { seat, changes } = await body(req, MOST), user = await whoIs(req);
    if (!user) throw new Refused(401, 'You are logged out. What you do now is not kept.');
    if (typeof seat !== 'string' || !plain(changes) || !Object.keys(changes).length) throw new Refused(400, 'Nothing to keep.');
    for (const [k, v] of Object.entries(changes)) if (!Object.hasOwn(CHECK, k) || !CHECK[k](v) || !tame(v)) throw new Refused(400, 'This cannot be kept.', k);
    await count(`save:${user._id}`, 3000, 15 * 60e3);
    const { matchedCount } = await characters.updateOne({ _id: user._id, seat }, { $set: { updatedAt: new Date(), ...Object.fromEntries(Object.entries(changes).map(([k, v]) => [`data.${k}`, v])) } });
    if (!matchedCount) throw new Refused(409, 'Your character is being played in another window. What you do here is no longer kept.');
    if (changes.look) events.emit('character', String(user._id), { look: changes.look });
    if (changes.titles) events.emit('character', String(user._id), { title: changes.titles.on });
    return { kept: true };
  },
};
export const handleCharacter = (req, res, name) => respond(req, res, `character/${name}`, POST, name);
