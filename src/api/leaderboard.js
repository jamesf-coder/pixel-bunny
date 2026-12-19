// Leaderboard API handler: /api/leaderboard
//
//   GET  /api/leaderboard            -> { entries: [...top 10...] }
//   POST /api/leaderboard {name, score, level} -> { ok, rank, entries }
//
// Runs inside the Cloudflare Worker (src/worker.js) and, locally, inside
// tools/serve.mjs. Storage is a single KV key holding the ranked top list (the
// KV namespace is bound as LEADERBOARD). No npm packages are involved: the
// binding arrives as `env` and Request/Response are globals. Name cleaning and
// the profanity filter are the same module the game uses client-side — but here
// they are the ones that count.

import { validateName, Leaderboard } from '../core/leaderboard.js';

const BOARD_KEY = 'board';
const MAX_SCORE = 100000; // far above any honest run; stops junk numbers
const MAX_LEVEL = 20;
const RATE_LIMIT = 8; // POSTs per IP...
const RATE_WINDOW = 60; // ...per this many seconds

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

async function readBoard(kv) {
  return Leaderboard.fromJSON(await kv.get(BOARD_KEY));
}

const noStore = (env) => !env || !env.LEADERBOARD;

export async function onRequestGet({ env }) {
  if (noStore(env)) return json({ error: 'leaderboard not configured' }, 503);
  const board = await readBoard(env.LEADERBOARD);
  return json({ entries: board.entries });
}

export async function onRequestPost({ request, env }) {
  if (noStore(env)) return json({ error: 'leaderboard not configured' }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'BAD_JSON' }, 400);
  }
  if (!body || typeof body !== 'object') return json({ error: 'BAD_REQUEST' }, 400);

  // The name filter runs again here: the client check is only a convenience.
  const check = validateName(body.name);
  if (!check.ok) return json({ error: check.error }, 400);

  const score = Math.floor(Number(body.score));
  if (!Number.isFinite(score) || score < 1 || score > MAX_SCORE) return json({ error: 'BAD_SCORE' }, 400);
  const level = Math.floor(Number(body.level === undefined || body.level === null ? 1 : body.level));
  if (!Number.isFinite(level) || level < 1 || level > MAX_LEVEL) return json({ error: 'BAD_LEVEL' }, 400);

  // Light per-IP throttle so one machine can't flood the board.
  const kv = env.LEADERBOARD;
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const rlKey = `rl:${ip}`;
  const used = Number(await kv.get(rlKey)) || 0;
  if (used >= RATE_LIMIT) return json({ error: 'SLOW_DOWN' }, 429);
  await kv.put(rlKey, String(used + 1), { expirationTtl: RATE_WINDOW });

  const board = await readBoard(kv);
  const rank = board.add({ name: check.name, score, level, date: Date.now() });
  if (rank >= 0) await kv.put(BOARD_KEY, JSON.stringify(board.toJSON()));

  return json({
    ok: true,
    rank: rank >= 0 ? rank + 1 : null,
    entries: board.entries,
  });
}

// Single entry point: routes by method. Used by the Worker and the dev server.
export async function handleLeaderboard(request, env) {
  if (request.method === 'GET' || request.method === 'HEAD') return onRequestGet({ env });
  if (request.method === 'POST') return onRequestPost({ request, env });
  return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
}
