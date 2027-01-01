// Reloads the page when a file of the game has changed (server/live.mjs). On its own, so that it still listens if a change broke the game.
let number = null, take = null, under = false;
// f: takes care of the reload once the game runs
export const onChange = (f) => { take = f; };
async function change() {
  if (under) return; under = true;
  try { await take?.(); } catch (e) { console.warn('before reloading', e); }
  while (!(await fetch('/play', { method: 'HEAD' }).then((r) => r.ok, () => false))) await new Promise((r) => setTimeout(r, 300));       // the server may be starting
  location.reload();
}
const line = new EventSource('/api/live');
line.onmessage = ({ data }) => { if (number && number !== data) change(); number = data; };
line.addEventListener('change', change); addEventListener('pagehide', () => line.close());
