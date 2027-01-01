// Sends files so that a player downloads as little as possible:
//   - what the browser still has from last time and has not changed is answered with "304, use yours" (ETag);
//   - what gets clearly smaller is sent compressed. Each file is compressed once, on first use, and kept in .cache/compressed/ (safe to delete);
//     from then on a player costs the server no more than reading a smaller file.
// Files can be asked for in parts (range requests), which large sounds need; parts are never compressed.
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { ROOT } from './config.mjs';

const MIME = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript',
  '.json':'application/json', '.wasm':'application/wasm', '.css':'text/css',
  '.glb':'model/gltf-binary', '.dds':'image/vnd-ms.dds', '.swf':'application/x-shockwave-flash',
  '.mp3':'audio/mpeg', '.ogg':'audio/ogg', '.wav':'audio/wav', '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml',
  '.jpg':'image/jpeg', '.tga':'application/octet-stream', '.xml':'text/xml', '.ttf':'font/ttf',
  '.map':'application/json',
};
const STORE = join(ROOT, '.cache/compressed');
const SMALLER = new Set(['.html', '.js', '.mjs', '.json', '.css', '.glb', '.dds', '.tga', '.xml', '.txt', '.ttf', '.wasm', '.bin', '.wav', '.map']);
const pack = {
  br: (b) => promisify(brotliCompress)(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }),
  gzip: (b) => promisify(gzip)(b),
};

const plain = (res, status, text) => { res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(text); };

// Two at a time: the same few threads also read files and check passwords.
let free = 2; const queue = [];
async function inTurn(f) {
  if (free) free--; else await new Promise((ok) => queue.push(ok));
  try { return await f(); } finally { if (queue.length) queue.shift()(); else free++; }
}
const making = new Map();
// The compressed copy of a file as { path, size }, or null if compressing is not worth it.
async function compressed(path, st, how) {
  const dir = join(STORE, createHash('sha256').update(path).digest('hex').slice(0, 32)), stamp = `${st.size}-${Math.trunc(st.mtimeMs)}`, copy = join(dir, `${stamp}.${how}`);
  let made = await stat(copy).catch(() => null);
  if (!made) {
    if (!making.has(copy)) making.set(copy, inTurn(async () => {
      const raw = await readFile(path), small = await pack[how](raw), part = `${copy}.${randomBytes(6).toString('hex')}`;
      await mkdir(dir, { recursive: true });
      await writeFile(part, small.length < raw.length * 0.9 ? small : '');            // an empty copy means: not worth it
      await rename(part, copy);
      for (const old of await readdir(dir)) if (!old.startsWith(`${stamp}.`)) await rm(join(dir, old), { force: true });     // copies of earlier versions
    }).finally(() => making.delete(copy)));
    await making.get(copy);
    made = await stat(copy);
  }
  return made.size ? { path: copy, size: made.size } : null;
}
let warned = false;
const accepts = (req) => {
  const all = new Map(String(req.headers['accept-encoding'] ?? '').split(',').map((x) => { const [name, ...rest] = x.trim().toLowerCase().split(/\s*;\s*/); return [name, !rest.some((q) => /^q=0(\.0*)?$/.test(q))]; }));
  return ['br', 'gzip'].find((x) => all.get(x));
};

export async function sendFile(req, res, path, headers = {}) {
  const st = path && await stat(path).catch(() => null);
  if (!st?.isFile()) return plain(res, 404, 'Not found');
  const type = extname(path).toLowerCase(), shrinks = SMALLER.has(type) && st.size > 1000;
  // no-cache: keep it, but ask whether it is still right. So a rebuilt file is seen at once.
  const all = { 'Content-Type': MIME[type] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes', ...(shrinks ? { Vary: 'Accept-Encoding' } : {}), ...headers };
  if (all['Cache-Control'] !== 'no-store') {
    const tag = `"${st.size.toString(36)}-${Math.trunc(st.mtimeMs).toString(36)}"`;
    all.ETag = `W/${tag}`;                                    // weak: the same for the compressed and the plain form
    if (String(req.headers['if-none-match'] ?? '').split(',').some((x) => x.trim().replace(/^W\//, '') === tag)) {
      delete all['Content-Type']; res.writeHead(304, all); return res.end();
    }
  }
  // If-Range asks for a part only if nothing changed; a weak tag cannot promise that, so the whole file is sent.
  const m = req.headers['if-range'] ? null : /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let from = path, size = st.size, start = 0, end = st.size - 1, status = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); } else start = Math.max(0, st.size - Number(m[2]));
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    status = 206; all['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
  } else if (shrinks) {
    const how = accepts(req), copy = how && await compressed(path, st, how).catch((e) => { if (!warned) console.error('Files are sent uncompressed:', e.message); warned = true; return null; });
    if (copy) { from = copy.path; size = copy.size; end = size - 1; all['Content-Encoding'] = how; }
  }
  res.writeHead(status, { ...all, 'Content-Length': size ? end - start + 1 : 0 });
  if (req.method === 'HEAD' || !size) return res.end();
  createReadStream(from, { start, end }).on('error', () => res.destroy()).on('open', function () { res.on('close', () => this.destroy()); }).pipe(res);
}
