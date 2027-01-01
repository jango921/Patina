// npm run player -- <name or username> [admin on|off] [title "Field Marshal"|none] : shows or changes a player. The only way to make somebody an administrator.
import { characters, connect, disconnect, users } from '../server/db.mjs';
const TITLES = [null, 'Field Marshal', 'Red Leader'];                    // as in web/src/tournament.js
const nameOf = (n) => TITLES[n] ?? (n > 0 ? `of a battle class (${n})` : '');
const [who, ...todo] = process.argv.slice(2), stop = async (why) => { console.error(why); await disconnect(); process.exit(1); };
if (!who) { console.error('npm run player -- <name or username> [admin on|off] [title "Field Marshal"|none]'); process.exit(1); }
await connect();
const key = who.normalize('NFKC').toLowerCase(), found = await users.find({ $or: [{ nameKey: key }, { usernameKey: key }] }).toArray();
if (found.length !== 1) await stop(found.length ? `"${who}" is the name of one player and the username of another: ${found.map((u) => `${u.name} (${u.username})`).join(', ')}.` : `There is no player "${who}".`);
const [{ _id }] = found;
for (let i = 0; i < todo.length; i += 2) {
  const [what, value] = [todo[i], todo[i + 1]];
  if (what === 'admin' && ['on', 'off'].includes(value)) await users.updateOne({ _id }, value === 'on' ? { $set: { role: 'admin' } } : { $unset: { role: '' } });
  else if (what === 'title' && (value === 'none' || TITLES.includes(value))) {
    const c = await characters.findOne({ _id }); if (!c) await stop('This player has not entered the game yet.');
    const id = Math.max(0, TITLES.indexOf(value)), owned = c.data.titles?.owned ?? [];
    await characters.updateOne({ _id }, { $set: { 'data.titles': { ...c.data.titles, on: id, owned: id && !owned.includes(id) ? [...owned, id] : owned } } });
  } else await stop(`Not understood: ${what} ${value ?? ''}`);
}
const u = await users.findOne({ _id }), t = (await characters.findOne({ _id }))?.data.titles;
console.log(`${u.name} (username ${u.username}): ${u.role === 'admin' ? 'administrator' : 'player'}, title ${nameOf(t?.on) || 'none'}, owns ${(t?.owned ?? []).map(nameOf).join(', ') || 'no titles'}`);
await disconnect();
