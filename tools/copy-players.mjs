// Takes the players (accounts, characters, houses) from one computer to another:
//   npm run players:out -- players.json     writes them into a file
//   npm run players:in -- players.json      puts them into this computer's database, if it has no players yet
// The file holds e-mail addresses and password hashes: keep it private. Logins (sessions) stay behind; everybody logs in anew.
import { readFileSync, writeFileSync } from 'node:fs';
import { BSON } from 'mongodb';
import { connect, disconnect } from '../server/db.mjs';

const [how, file] = process.argv.slice(2), WHAT = ['users', 'characters', 'houses'];
if (!['out', 'in'].includes(how) || !file) { console.error('Usage: copy-players.mjs out|in <file>'); process.exit(1); }
const db = await connect();
try {
  if (how === 'out') {
    const all = {};
    for (const c of WHAT) all[c] = await db.collection(c).find({}, { promoteValues: false }).toArray();        // numbers keep their kind
    writeFileSync(file, BSON.EJSON.stringify(all, { relaxed: false }), { mode: 0o600 });
    console.log(`${all.users.length} players written to ${file}`);
  } else if (await db.collection('users').countDocuments()) console.log('This database has players already: left as it is.');
  else {
    const all = BSON.EJSON.parse(readFileSync(file, 'utf8'), { relaxed: false });
    // Users last: if something stops this halfway, the next try starts over instead of finding "players already".
    await db.collection('characters').deleteMany({ _id: { $in: all.characters.map((x) => x._id) } });
    all.houses ??= [];                                     // files from before they had a place of their own
    await db.collection('houses').deleteMany({ user: { $in: all.users.map((x) => x._id) } });
    for (const c of ['characters', 'houses', 'users']) if (all[c].length) await db.collection(c).insertMany(all[c]);
    console.log(`${all.users.length} players brought over.`);
  }
} finally { await disconnect(); }
