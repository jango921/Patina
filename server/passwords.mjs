// Passwords are kept only as scrypt hashes, each with its own salt. 64 MB and about a tenth of a second per try make guessing expensive.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const N = 2 ** 16, R = 8, P = 2, BYTES = 32;                        // OWASP's recommendation for scrypt
const AT_ONCE = 3, WAITING = 60;                                   // so that a flood of logins cannot use up the memory

let busy = 0; const queue = [];
export class Busy extends Error {}
async function turn(work) {
  if (busy >= AT_ONCE) { if (queue.length >= WAITING) throw new Busy(); await new Promise((go) => queue.push(go)); } else busy++;
  try { return await work(); } finally { const next = queue.shift(); if (next) next(); else busy--; }
}
const run = (password, salt, n, r, p, bytes) => turn(() => derive(password.normalize('NFKC'), salt, bytes, { N: n, r, p, maxmem: 256 * n * r }));

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return ['scrypt', N, R, P, salt.toString('base64url'), (await run(password, salt, N, R, P, BYTES)).toString('base64url')].join('$');
}
const NOBODY = await hashPassword(randomBytes(32).toString('hex'));
// For an unknown account (stored = undefined) this does the same work, so the time taken does not tell which names exist.
export async function checkPassword(password, stored) {
  const [, n, r, p, salt, hash] = (stored ?? NOBODY).split('$'), want = Buffer.from(hash, 'base64url');
  const same = timingSafeEqual(want, await run(password, Buffer.from(salt, 'base64url'), +n, +r, +p, want.length));
  return same && stored !== undefined;
}
export const outdated = (stored) => !stored.startsWith(`scrypt$${N}$${R}$${P}$`);
