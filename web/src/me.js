// Who is playing: the character of the account that is logged in (server/auth.mjs). Without accounts (npm run offline) he is "Padawan".
import { account } from './saves.js';
export const NAME = account?.user.name ?? 'Padawan';
export const GENDER = account?.user.gender ?? null;       // 'male' or 'female'; null without an account: then the browser remembers it
export const ROLE = account?.user.role ?? null;           // 'admin' or nothing; what an administrator may do is for the server to check
export const MEMBERSHIP = account ? account.user.membership ?? null : 'lifetime';      // everybody is a lifetime member, for nothing
export async function keepGender(gender) {
  if (!account) return;
  const r = await fetch('/api/auth/gender', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gender }) });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'The server cannot be reached.');
}
