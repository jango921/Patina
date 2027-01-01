// Starts the project's MongoDB, reachable from this computer only: in a container (podman or docker), or,
// where setup-mac.sh has put MongoDB itself into .tools/mongodb, as a plain program with its data in .mongo/.
// The first run makes the passwords and writes them to .env, which must never be shared or published.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const ROOT = join(import.meta.dirname, '..'), ENV = join(ROOT, '.env'), NAME = 'cwa-mongo', IMAGE = 'docker.io/library/mongo:8.0', PORT = 27018;
const env = existsSync(ENV) ? parseEnv(readFileSync(ENV, 'utf8')) : {};
const stop = (text) => { console.error(text); process.exit(1); };
const uri = process.env.MONGODB_URI || env.MONGODB_URI;
if (uri && !uri.includes(`127.0.0.1:${PORT}/`)) { console.log('MongoDB: using the one named in MONGODB_URI.'); process.exit(0); }

const MONGOD = join(ROOT, '.tools/mongodb/bin/mongod'), HOME = join(ROOT, '.mongo'), own = existsSync(MONGOD);
const tool = own ? null : ['podman', 'docker'].find((t) => spawnSync(t, ['--version']).status === 0) ?? stop('Neither podman nor docker is installed. Put MONGODB_URI of another MongoDB into .env instead.');
const has = (kind) => spawnSync(tool, [kind, 'inspect', NAME], { stdio: 'ignore' }).status === 0;
const inDb = (script, vars) => spawnSync(tool, ['exec', '-i', ...Object.keys(vars).flatMap((k) => ['-e', k]), NAME, 'mongosh', '--quiet', '--norc', '--nodb', '--file', '/dev/stdin'], { input: script, env: { ...process.env, ...vars }, encoding: 'utf8' });

if (!env.MONGO_ROOT_PASSWORD) {
  if (own && existsSync(join(HOME, 'data/WiredTiger'))) stop(`The database in ${HOME} exists, but .env with its passwords is gone. Bring .env back from a copy.`);
  if (!own && has('volume')) stop(`The database "${NAME}" exists, but .env with its passwords is gone. Bring .env back from a copy.\n(To give up all accounts and start anew: ${tool} rm -f ${NAME}; ${tool} volume rm ${NAME})`);
  const make = () => randomBytes(24).toString('hex'), [root, app, test] = [make(), make(), make()];
  const old = existsSync(ENV) ? readFileSync(ENV, 'utf8').trimEnd() + '\n' : '';
  writeFileSync(ENV, `${old}# Made by tools/db.mjs. Secret: never share or publish this file.
MONGO_ROOT_PASSWORD=${root}
MONGODB_URI=mongodb://cwa:${app}@127.0.0.1:${PORT}/cwa
MONGODB_TEST_URI=mongodb://cwa_test:${test}@127.0.0.1:${PORT}/cwa_test
`, { mode: 0o600 });
  Object.assign(env, parseEnv(readFileSync(ENV, 'utf8')));
}
const pass = (u) => new URL(u).password;
if (own) { await startOwn(); console.log(`MongoDB: running (.tools/mongodb, 127.0.0.1:${PORT}).`); process.exit(0); }
if (has('container')) execFileSync(tool, ['start', NAME], { stdio: 'ignore' });
else execFileSync(tool, ['run', '-d', '--name', NAME, '-p', `127.0.0.1:${PORT}:27017`, '-v', `${NAME}:/data/db`, '--memory', '1g', '-e', 'MONGO_INITDB_ROOT_USERNAME', '-e', 'MONGO_INITDB_ROOT_PASSWORD', IMAGE, '--wiredTigerCacheSizeGB', '0.25'],
  { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, MONGO_INITDB_ROOT_USERNAME: 'root', MONGO_INITDB_ROOT_PASSWORD: env.MONGO_ROOT_PASSWORD } });

// Two users, each allowed to use nothing but its own database: one for the game, one for tools/test-auth.mjs.
const script = `const c = new Mongo('mongodb://root:' + process.env.ROOT_PW + '@127.0.0.1:27017/admin');
for (const [name, pwd] of [['cwa', process.env.APP_PW], ['cwa_test', process.env.TEST_PW]]) {
  const d = c.getDB(name), roles = [{ role: 'readWrite', db: name }, { role: 'rules', db: name }];
  // collMod: the server renews the rules of its collections at every start (server/db.mjs)
  if (!d.getRole('rules')) d.createRole({ role: 'rules', privileges: [{ resource: { db: name, collection: '' }, actions: ['collMod'] }], roles: [] });
  if (d.getUser(name)) d.updateUser(name, { roles }); else d.createUser({ user: name, pwd, roles });
}
print('READY');
`;
for (let i = 0; ; i++) {
  const r = inDb(script, { ROOT_PW: env.MONGO_ROOT_PASSWORD, APP_PW: pass(env.MONGODB_URI), TEST_PW: pass(env.MONGODB_TEST_URI) });
  if (r.status === 0 && r.stdout.trim().endsWith('READY')) break;
  if (i > 40) stop('MongoDB did not start:\n' + (r.stderr || r.stdout));
  await new Promise((go) => setTimeout(go, 1000));
}
console.log(`MongoDB: running (${tool} container "${NAME}", 127.0.0.1:${PORT}).`);

// The same without a container: the same two users with the same rights, made through the driver.
async function startOwn() {
  const { MongoClient } = await import('mongodb'), at = `127.0.0.1:${PORT}/?directConnection=true`, log = join(HOME, 'mongod.log');
  const open = (who) => new MongoClient(`mongodb://${who}${at}`, { serverSelectionTimeoutMS: 1000 }).connect();
  const root = () => open(`root:${env.MONGO_ROOT_PASSWORD}@`);
  let c, gone = false;
  try { c = await root(); } catch (e) {
    if (e.code === 18) stop(`Port ${PORT} is used by another MongoDB, or .env belongs to another database.`);
    mkdirSync(join(HOME, 'data'), { recursive: true, mode: 0o700 });
    const p = spawn(MONGOD, ['--dbpath', join(HOME, 'data'), '--logpath', log, '--logappend', '--port', PORT, '--bind_ip', '127.0.0.1', '--auth', '--wiredTigerCacheSizeGB', '0.25'], { detached: true, stdio: 'ignore' });
    p.on('error', () => { gone = true; }); p.on('exit', () => { gone = true; }); p.unref();
  }
  for (let i = 0; !c; i++) {
    if (gone || i > 60) stop(`MongoDB did not start. The reason is at the end of ${log}`);
    try { c = await root(); } catch (e) {
      // A new database has no users yet; until the first one exists MongoDB lets this computer make it.
      if (e.code === 18) { const first = await open(''); try { await first.db('admin').command({ createUser: 'root', pwd: env.MONGO_ROOT_PASSWORD, roles: ['root'] }); } finally { await first.close(); } }
      else await new Promise((go) => setTimeout(go, 500));
    }
  }
  for (const [name, uri] of [['cwa', env.MONGODB_URI], ['cwa_test', env.MONGODB_TEST_URI]]) {
    const d = c.db(name), roles = [{ role: 'readWrite', db: name }, { role: 'rules', db: name }];
    if (!(await d.command({ rolesInfo: 'rules' })).roles.length) await d.command({ createRole: 'rules', privileges: [{ resource: { db: name, collection: '' }, actions: ['collMod'] }], roles: [] });
    if ((await d.command({ usersInfo: name })).users.length) await d.command({ updateUser: name, roles }); else await d.command({ createUser: name, pwd: pass(uri), roles });
  }
  await c.close();
}
