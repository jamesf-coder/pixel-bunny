#!/usr/bin/env node
// Zero-dependency static file server for local play.
import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../public');
const PORT = Number(process.env.PORT || 8099);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// ---- dev stand-in for the Cloudflare Worker + KV binding --------------------
// Lets `npm run serve` exercise the real /api/leaderboard handler locally: the
// KV namespace is a JSON file under build/debug (gitignored).
const KV_FILE = path.resolve(import.meta.dirname, '../build/debug/kv.json');
let apiModule = null;

async function devKv() {
  const readAll = async () => {
    try { return JSON.parse(await readFile(KV_FILE, 'utf8')); } catch { return {}; }
  };
  return {
    async get(key) {
      const all = await readAll();
      return Object.prototype.hasOwnProperty.call(all, key) ? all[key] : null;
    },
    async put(key, value) {
      const all = await readAll();
      all[key] = String(value);
      await mkdir(path.dirname(KV_FILE), { recursive: true });
      await writeFile(KV_FILE, JSON.stringify(all, null, 2));
    },
  };
}

async function handleApi(req, res) {
  // Run the real Worker entry point (src/worker.js) so the routing and the
  // handler are exercised exactly as Cloudflare will run them.
  apiModule = apiModule || await import('../src/worker.js');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const request = new Request(`http://localhost${req.url}`, {
    method: req.method,
    headers: {
      'content-type': req.headers['content-type'] || '',
      'cf-connecting-ip': 'local',
    },
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
  });
  const env = {
    LEADERBOARD: await devKv(),
    ASSETS: { fetch: async () => new Response('not found', { status: 404 }) },
  };
  const out = await apiModule.default.fetch(request, env);
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(await out.text());
}

const server = createServer(async (req, res) => {
  try {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    if (url === '/api/leaderboard') { await handleApi(req, res); return; }
    if (/^\/internal\/lvl\d+\/?$/i.test(url)) {
      const body = await readFile(path.join(ROOT, 'index.html'));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(body);
      return;
    }
    let filePath = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!filePath.startsWith(ROOT)) { res.writeHead(403).end('forbidden'); return; }
    const info = await stat(filePath).catch(() => null);
    if (!info) { res.writeHead(404).end('not found'); return; }
    if (info.isDirectory()) filePath = path.join(filePath, 'index.html');
    const body = await readFile(filePath);
    res.writeHead(200, {
      'content-type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(body);
  } catch (err) {
    res.writeHead(500).end(String(err));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Bunny Run -> http://localhost:${PORT}`);
});
