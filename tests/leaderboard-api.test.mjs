import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost } from '../src/api/leaderboard.js';

// Minimal in-memory stand-in for a Workers KV namespace binding.
function fakeKV() {
  const map = new Map();
  return {
    map,
    get: async (k) => (map.has(k) ? map.get(k) : null),
    put: async (k, v) => { map.set(k, String(v)); },
  };
}

const env = (kv = fakeKV()) => ({ LEADERBOARD: kv });

function request(body, headers = {}) {
  return new Request('https://pixel-bunny.fun/api/leaderboard', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

function post(body, { kv = fakeKV(), headers = {} } = {}) {
  return onRequestPost({ request: request(body, headers), env: { LEADERBOARD: kv } });
}

const read = async (res) => ({ status: res.status, body: await res.json() });

test('GET returns an empty board before anyone has scored', async () => {
  const { status, body } = await read(await onRequestGet({ env: env() }));
  assert.equal(status, 200);
  assert.deepEqual(body, { entries: [] });
});

test('GET/POST need the KV binding and say so when it is missing', async () => {
  const g = await read(await onRequestGet({ env: {} }));
  assert.equal(g.status, 503);
  const p = await read(await onRequestPost({ request: request({ name: 'Maya', score: 10, level: 1 }), env: {} }));
  assert.equal(p.status, 503);
});

test('a valid POST lands on the board and a second read sees it', async () => {
  const kv = fakeKV();
  const res = await read(await post({ name: 'Maya', score: 320, level: 3 }, { kv }));
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.rank, 1);
  assert.equal(res.body.entries.length, 1);
  assert.equal(res.body.entries[0].name, 'Maya');
  assert.equal(res.body.entries[0].score, 320);

  const got = await read(await onRequestGet({ env: env(kv) }));
  assert.deepEqual(got.body.entries.map((e) => [e.name, e.score]), [['Maya', 320]]);
});

test('the server rejects rude or malformed names even if the client would not', async () => {
  const kv = fakeKV();
  for (const name of ['Sh1t', 'asshole', 'fuuuck', 'A', '1234', '', null]) {
    const res = await read(await post({ name, score: 50, level: 1 }, { kv }));
    assert.equal(res.status, 400, `${JSON.stringify(name)} should be rejected`);
  }
  // nothing was stored, and the rejected attempts did not burn the rate limit
  const got = await read(await onRequestGet({ env: env(kv) }));
  assert.equal(got.body.entries.length, 0);
});

test('the server validates the score and level', async () => {
  const kv = fakeKV();
  for (const bad of [{ score: 0 }, { score: -5 }, { score: 'lots' }, { score: 999999 }, { level: 99 }, { level: 0 }]) {
    const res = await read(await post({ name: 'Maya', score: 10, level: 1, ...bad }, { kv }));
    assert.equal(res.status, 400, JSON.stringify(bad));
  }
  const badJson = await read(await post('{nope', { kv }));
  assert.equal(badJson.status, 400);
});

test('the server writes its own date and ignores a client-supplied one', async () => {
  const kv = fakeKV();
  const before = Date.now();
  await post({ name: 'Maya', score: 10, level: 1, date: 1 }, { kv });
  const stored = JSON.parse(kv.map.get('board'));
  assert.ok(stored.entries[0].date >= before);
});

test('scores from one IP are throttled', async () => {
  const kv = fakeKV();
  const headers = { 'cf-connecting-ip': '203.0.113.7' };
  let last;
  for (let i = 0; i < 9; i++) last = await post({ name: `Kid${i}`, score: 10 + i, level: 1 }, { kv, headers });
  assert.equal(last.status, 429);
  // a different IP is unaffected
  const other = await post({ name: 'Sam', score: 5, level: 1 }, { kv, headers: { 'cf-connecting-ip': '198.51.100.2' } });
  assert.equal(other.status, 200);
});

test('the same name can hold several rows (arcade style) and the board stays at ten', async () => {
  const kv = fakeKV();
  await post({ name: 'James', score: 120, level: 2 }, { kv });
  await post({ name: 'James', score: 380, level: 4 }, { kv });
  const two = await read(await onRequestGet({ env: env(kv) }));
  assert.deepEqual(two.body.entries.map((e) => `${e.name}:${e.score}`), ['James:380', 'James:120']);

  for (let i = 0; i < 12; i++) await post({ name: `Kid${i}`, score: 1000 + i, level: 1 }, { kv, headers: { 'cf-connecting-ip': `10.0.0.${i}` } });
  const got = await read(await onRequestGet({ env: env(kv) }));
  assert.equal(got.body.entries.length, 10);
  assert.deepEqual(got.body.entries.map((e) => e.name), ['Kid11', 'Kid10', 'Kid9', 'Kid8', 'Kid7', 'Kid6', 'Kid5', 'Kid4', 'Kid3', 'Kid2']);
});
