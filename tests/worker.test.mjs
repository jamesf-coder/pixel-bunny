import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

function fakeKV(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get: async (k) => (map.has(k) ? map.get(k) : null),
    put: async (k, v) => { map.set(k, String(v)); },
  };
}

const assets = { seen: [], fetch: async (req) => { assets.seen.push(new URL(req.url).pathname); return new Response('asset', { status: 200 }); } };
const env = (kv = fakeKV()) => ({ LEADERBOARD: kv, ASSETS: assets });

test('GET /api/leaderboard is answered by the worker from KV', async () => {
  const kv = fakeKV({ board: JSON.stringify({ v: 1, entries: [{ name: 'Maya', score: 120, level: 2, date: 5 }] }) });
  const res = await worker.fetch(new Request('https://pixel-bunny.fun/api/leaderboard'), env(kv));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { entries: [{ name: 'Maya', score: 120, level: 2, date: 5 }] });
});

test('POST /api/leaderboard goes through the filter and lands in KV', async () => {
  const kv = fakeKV();
  const ok = await worker.fetch(new Request('https://pixel-bunny.fun/api/leaderboard', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Sam', score: 40, level: 1 }),
  }), env(kv));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.entries[0].name, 'Sam');

  const rude = await worker.fetch(new Request('https://pixel-bunny.fun/api/leaderboard', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Sh1t', score: 40, level: 1 }),
  }), env(kv));
  assert.equal(rude.status, 400);
});

test('other paths fall through to the static assets binding', async () => {
  assets.seen.length = 0;
  const res = await worker.fetch(new Request('https://pixel-bunny.fun/missing.png'), env());
  assert.equal(res.status, 200);
  assert.deepEqual(assets.seen, ['/missing.png']);
});

test('an unsupported method on the API is a 405', async () => {
  const res = await worker.fetch(new Request('https://pixel-bunny.fun/api/leaderboard', { method: 'DELETE' }), env());
  assert.equal(res.status, 405);
});

test('without a KV binding the API reports 503 instead of throwing', async () => {
  const res = await worker.fetch(new Request('https://pixel-bunny.fun/api/leaderboard'), { ASSETS: assets });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'leaderboard not configured' });
});
