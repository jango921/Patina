// Everything the server can be told from outside, read from .env (see tools/db.mjs) or the environment.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const env = process.env;
export const ROOT = join(import.meta.dirname, '..');
export const WEB = join(ROOT, 'web');
export const PACKS = join(ROOT, 'extracted');
// Data made by the asset pipeline. Without it the server still runs (website, accounts), only the game itself does not load.
export function assetData(path, without) {
  try { return JSON.parse(readFileSync(join(WEB, 'assets', path))); }
  catch (e) { if (e.code !== 'ENOENT') throw e; console.warn(`Game assets are missing (web/assets/${path}): the website works, the game does not load.`); return without; }
}

export const PORT = Number(env.PORT ?? 8080);
export const HOST = env.HOST || '127.0.0.1';
export const MONGODB_URI = env.MONGODB_URI || '';
// The address players type, needed as soon as others may connect: https://example.org
export const PUBLIC_ORIGIN = (env.PUBLIC_ORIGIN || '').replace(/\/+$/, '');
export const HTTPS = PUBLIC_ORIGIN.startsWith('https://');
// Only with a reverse proxy in front that writes X-Forwarded-For itself; otherwise anybody could invent an address.
export const TRUST_PROXY = env.TRUST_PROXY === '1';
// The game alone, without accounts or database: for tests and for playing without MongoDB.
export const OFFLINE = env.OFFLINE === '1';

// Players in one copy of a room before the next one opens (at most 250: their numbers are one byte).
export const ROOM_SIZE = Math.min(250, Math.max(2, Number(env.ROOM_SIZE) || 40));

export const ORIGINS = new Set(PUBLIC_ORIGIN ? [PUBLIC_ORIGIN] : [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);

const loopback = ['127.0.0.1', '::1', 'localhost'].includes(HOST);
// Open pages reload by themselves when a file changes: only while the game runs for this computer alone. LIVE=0 turns it off.
export const LIVE = loopback && !PUBLIC_ORIGIN && env.LIVE !== '0';
export function checkConfig() {
  if (PUBLIC_ORIGIN && new URL(PUBLIC_ORIGIN).origin !== PUBLIC_ORIGIN) throw new Error('PUBLIC_ORIGIN must be an address without a path, such as https://example.org');
  if (OFFLINE && !loopback) throw new Error('OFFLINE=1 has no accounts, so it only runs on this computer. Take HOST out.');
  if (!loopback && !HTTPS) throw new Error('Passwords must not cross a network unencrypted: to use HOST, put an HTTPS proxy in front and set PUBLIC_ORIGIN=https://...');
  if (!OFFLINE && !MONGODB_URI) throw new Error('MONGODB_URI is missing. Run "npm run db" once, or put the address of your own MongoDB into .env.');
}
