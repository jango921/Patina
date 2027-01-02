// MongoDB: accounts, sessions and the counters that slow attackers down.
import { MongoClient } from 'mongodb';
import { MONGODB_URI } from './config.mjs';
import { MOST_PIECES } from '../web/src/houserules.js';

let client;
export let users, sessions, limits, characters, houses;

const text = (maxLength) => ({ bsonType: 'string', maxLength });
// The database checks too, so a mistake in the server cannot store nonsense.
const RULES = {
  users: { bsonType: 'object', additionalProperties: false, required: ['_id', 'username', 'usernameKey', 'name', 'nameKey', 'email', 'password', 'version', 'createdAt'],
    properties: { _id: { bsonType: 'objectId' }, username: text(20), usernameKey: text(20), name: text(20), nameKey: text(20), email: text(254), password: text(300),
      gender: { enum: ['male', 'female'] }, role: { enum: ['admin'] }, membership: { enum: ['lifetime'] }, version: { bsonType: 'int' }, createdAt: { bsonType: 'date' }, lastLoginAt: { bsonType: 'date' } } },
  sessions: { bsonType: 'object', additionalProperties: false, required: ['_id', 'user', 'version', 'createdAt', 'expiresAt'],
    properties: { _id: text(64), user: { bsonType: 'objectId' }, version: { bsonType: 'int' }, createdAt: { bsonType: 'date' }, expiresAt: { bsonType: 'date' } } },
  characters: { bsonType: 'object', additionalProperties: false, required: ['_id', 'seat', 'data', 'createdAt', 'updatedAt'],
    properties: { _id: { bsonType: 'objectId' }, seat: text(32), data: { bsonType: 'object' }, createdAt: { bsonType: 'date' }, updatedAt: { bsonType: 'date' } } },
  // One house for each player and lot; what is in it: web/src/houserules.js
  houses: { bsonType: 'object', additionalProperties: false, required: ['_id', 'user', 'lot', 'things', 'updatedAt'],
    properties: { _id: { bsonType: 'objectId' }, user: { bsonType: 'objectId' }, lot: text(40), name: { bsonType: 'array', maxItems: 3 }, locked: { bsonType: 'bool' }, visited: { bsonType: 'number' },
      things: { bsonType: 'array', maxItems: MOST_PIECES, items: { bsonType: 'object', required: ['item', 'p', 'q', 's'] } }, updatedAt: { bsonType: 'date' } } },
  limits: { bsonType: 'object', required: ['_id', 'n', 'expiresAt'], properties: { _id: text(200), expiresAt: { bsonType: 'date' } } },
};

export async function connect() {
  client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 5000, maxPoolSize: 20, ignoreUndefined: true });
  await client.connect();
  const db = client.db();                                          // the one named in MONGODB_URI
  const there = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const [name, $jsonSchema] of Object.entries(RULES)) {
    if (there.has(name)) await db.command({ collMod: name, validator: { $jsonSchema } });
    else await db.createCollection(name, { validator: { $jsonSchema } });
  }
  users = db.collection('users'); sessions = db.collection('sessions'); limits = db.collection('limits'); characters = db.collection('characters'); houses = db.collection('houses');
  await Promise.all([
    users.createIndex({ usernameKey: 1 }, { unique: true }), users.createIndex({ nameKey: 1 }, { unique: true }),
    houses.createIndex({ user: 1, lot: 1 }, { unique: true }),
    sessions.createIndex({ user: 1 }), sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
  await users.updateMany({ membership: { $exists: false } }, { $set: { membership: 'lifetime' } });      // accounts from before there were members: everybody is one, for nothing
  return db;
}
export const disconnect = () => client?.close();
