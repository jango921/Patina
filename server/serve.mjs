// The server of Patina.
//   /            -> web/home/index.html  (front page: log in, create an account)
//   /play        -> web/play.html        (the game, only for players who are logged in)
//   /api/auth/.. -> auth.mjs, /api/character/.. -> character.mjs, /api/room (WebSocket) -> rooms.mjs
//   /packs/...   -> extracted/           (dds, swf, mp3, xml, ...)
//   the rest     -> web/
// Compression and what browsers keep: files.mjs
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, normalize, sep } from 'node:path';
import { HOST, HTTPS, OFFLINE, PACKS, PORT, PUBLIC_ORIGIN, WEB, checkConfig } from './config.mjs';
import { sendFile } from './files.mjs';
import * as live from './live.mjs';

try { checkConfig(); } catch (e) { console.error(e.message); process.exit(1); }

// Which scripts a page may run: only ours, so that text slipped into a page cannot become a program.
const inline = () => [...readFileSync(join(WEB, 'play.html'), 'utf8').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
  .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
const COMMON = "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const CSP = {
  home: COMMON,
  get game() { return `${COMMON}; script-src 'self' ${inline()}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' data: blob:; font-src 'self' data: blob:`; },
};
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'Content-Security-Policy': COMMON,
  ...(HTTPS ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}) };

const inside = (root, path) => { const full = join(root, path); return full.startsWith(root + sep) ? full : null; };
const plain = (res, status, text) => { res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(text); };
const move = (res, to) => { res.writeHead(303, { Location: to, 'Cache-Control': 'no-store' }); res.end(); };

const auth = OFFLINE ? null : await import('./auth.mjs');
const character = OFFLINE ? null : await import('./character.mjs');
const rooms = OFFLINE ? null : await import('./rooms.mjs');
const db = OFFLINE ? null : await import('./db.mjs');

async function answer(req, res) {
  for (const [k, v] of Object.entries(SAFE)) res.setHeader(k, v);
  const cut = req.url.indexOf('?'), search = cut < 0 ? '' : req.url.slice(cut);
  let path; try { path = normalize(decodeURIComponent(cut < 0 ? req.url : req.url.slice(0, cut))); } catch { return plain(res, 400, 'Bad address'); }
  if (!path.startsWith('/') || path.includes('\0')) return plain(res, 400, 'Bad address');

  if (path === '/api/live') return live.handleLive(req, res);
  if (path.startsWith('/api/')) {
    if (OFFLINE) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"user":null,"offline":true}'); }
    if (path.startsWith('/api/character/')) return character.handleCharacter(req, res, path.slice('/api/character/'.length));
    return path.startsWith('/api/auth/') ? auth.handleAuth(req, res, path.slice('/api/auth/'.length)) : plain(res, 404, 'Not found');
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return plain(res, 405, 'Method not allowed');
  if (path === '/') return OFFLINE ? move(res, '/play' + search) : sendFile(req, res, join(WEB, 'home/index.html'), { 'Content-Security-Policy': CSP.home });
  if (path === '/play' || path === '/play.html') {
    if (!OFFLINE && !await auth.whoIs(req)) return move(res, '/?login');
    if (path !== '/play') return move(res, '/play' + search);
    return sendFile(req, res, join(WEB, 'play.html'), { 'Content-Security-Policy': CSP.game, 'Cache-Control': 'no-store' });
  }
  if (path.startsWith('/packs/')) return sendFile(req, res, inside(PACKS, path.slice('/packs'.length)));
  return sendFile(req, res, inside(WEB, path));
}

if (db) {
  try { await db.connect(); } catch (e) {
    console.error(`MongoDB does not answer (${e.message}).\nStart it with "npm run db", or play without accounts with "npm run offline".`); process.exit(1);
  }
}
const server = createServer({ requestTimeout: 20e3, headersTimeout: 10e3 }, (req, res) => {
  answer(req, res).catch((e) => { console.error(req.method, e.message); if (!res.headersSent) plain(res, 500, 'Something went wrong'); else res.destroy(); });
});
server.on('upgrade', (req, socket, head) => { if (rooms) rooms.upgrade(req, socket, head); else socket.destroy(); }); rooms?.open(); live.watchFiles();
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use: is the server running already?` : e.message); process.exit(1); });
server.listen(PORT, HOST, () => console.log(`Patina: ${PUBLIC_ORIGIN || `http://localhost:${PORT}`}${OFFLINE ? '  (offline: no accounts)' : ''}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { rooms?.close(); live.close(); server.close(); server.closeAllConnections(); await db?.disconnect(); process.exit(0); });
