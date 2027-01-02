// What the player's character is, has and has done, kept with the account (server/character.mjs). Used like localStorage: saves.cwaLook = '{...}'.
// Without an account (npm run offline) it is localStorage. Settings of the computer (sound, graphics, chat size) always stay in the browser.
const web = typeof window !== 'undefined';
const post = async (name, data, extra) => { const r = await fetch(`/api/character/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: data, ...extra }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
async function open() {
  if (!web) return null;
  const me = await fetch('/api/auth/me').then((r) => r.json()).catch(() => null);
  if (me?.offline) return null;
  for (;;) {                                                // never start on empty hands because of a hiccup: that would overwrite what there is
    const r = await post('open', '{}').catch(() => null);
    if (r?.user) return r;
    if (r?.status === 401) { location.assign('/?login'); await new Promise(() => {}); }
    await new Promise((ok) => setTimeout(ok, 2000));
  }
}
export const account = await open();

let trouble = null, told = null;
export const onTrouble = (f) => { told = f; if (trouble) f(trouble); };
const has = new Map(Object.entries(account?.data ?? {}).map(([k, v]) => [k, JSON.stringify(v)])), changed = new Set();
let busy = false, over = false, large = false;              // large: on its way, and too big to arrive once the page is gone
// Sent at once; what changes while a request is under way goes with the next one.
async function send(wait = 0) {
  if (busy || over || !changed.size) return;
  busy = true; const keys = [...changed]; changed.clear();
  if (wait) await new Promise((ok) => setTimeout(ok, wait));
  const data = `{"seat":"${account.seat}","changes":{${keys.map((k) => `${JSON.stringify(k)}:${has.get(k)}`).join()}}}`;
  large = data.length >= 2e4; const r = await post('save', data, { keepalive: !large }).catch(() => ({ status: 0 }));       // finishes even if the page is left
  busy = large = false;
  if (r.kept) return send();
  if (r.status === 401 || r.status === 409) { over = true; trouble = r.error; told?.(trouble); return; }
  if (r.status === 400) { console.error('not kept:', r.field, r.error); return send(); }
  for (const k of keys) changed.add(k);
  send(3000);                                               // the server is away or busy: again in a moment
}
const short = (k) => k.slice(3, 4).toLowerCase() + k.slice(4);
export const saves = !account ? (web ? localStorage : {}) : new Proxy({}, {
  get: (_, k) => has.get(short(String(k))),
  set(_, k, v) { const n = short(String(k)); if (has.get(n) !== String(v)) { has.set(n, String(v)); changed.add(n); send(); } return true; },
});
if (account) addEventListener('beforeunload', (e) => { if (!over && (changed.size || large)) e.preventDefault(); });
