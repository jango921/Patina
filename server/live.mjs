// Tells open pages that a file of the game has changed (web/src/live.js), over one long answer to /api/live. Only on this computer: LIVE in config.mjs.
// When the server itself starts anew (npm start does so by itself), the pages notice by its number.
import { watch } from 'node:fs';
import { LIVE, WEB } from './config.mjs';

const CALM = 400;                                        // ms without further changes: a build writes many files
const number = `${process.pid}-${Date.now()}`, open = new Set();
export function handleLive(req, res) {
  if (!LIVE) { res.writeHead(204); return res.end(); }     // tells the page not to ask again
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write(`retry: 700\ndata: ${number}\n\n`);
  open.add(res); res.on('close', () => open.delete(res));
}
let timer = null, watcher = null, beat = null;
export function watchFiles() {
  if (!LIVE) return;
  const tell = () => { console.log('File change detected: reloading', open.size, open.size === 1 ? 'page' : 'pages'); for (const res of open) res.write('event: change\ndata: 1\n\n'); };
  try {
    watcher = watch(WEB, { recursive: true }, (_, name) => { if (/(^|\/)\.|~$|\.(swp|tmp)$/.test(name ?? '')) return; clearTimeout(timer); timer = setTimeout(tell, CALM); });      // not the scratch files of editors
    watcher.on('error', (e) => console.error('Files are no longer watched:', e.message));
  } catch (e) { console.error('Files are not watched:', e.message); }
  beat = setInterval(() => { for (const res of open) res.write(':\n\n'); }, 25e3);
}
export function close() { watcher?.close(); clearInterval(beat); clearTimeout(timer); for (const res of open) res.end(); }
