import test from 'node:test';
import assert from 'node:assert/strict';
import { levelFromUrl } from '../src/core/levels.js';
import worker from '../src/worker.js';

test('a level shortcut can come from the path or the query string', () => {
  assert.equal(levelFromUrl('/internal/lvl5', ''), 5);
  assert.equal(levelFromUrl('/internal/lvl20/', ''), 20);
  assert.equal(levelFromUrl('/internal/LVL12', ''), 12);
  assert.equal(levelFromUrl('/', '?level=8'), 8);
  assert.equal(levelFromUrl('/', '?debug=1&lvl=3'), 3);
});

test('bad or out-of-range shortcuts are ignored', () => {
  assert.equal(levelFromUrl('/', ''), 0);
  assert.equal(levelFromUrl('/internal/lvl0', ''), 0);
  assert.equal(levelFromUrl('/internal/lvl21', ''), 0);
  assert.equal(levelFromUrl('/internal/lvlabc', ''), 0);
  assert.equal(levelFromUrl('/somewhere/else', ''), 0);
  assert.equal(levelFromUrl('/', '?level=0'), 0);
});

test('the worker serves the game page for /internal/lvlN', async () => {
  const seen = [];
  const env = { ASSETS: { fetch: async (req) => { seen.push(new URL(req.url).pathname); return new Response('index', { status: 200 }); } } };
  const res = await worker.fetch(new Request('https://pixel-bunny.fun/internal/lvl7'), env);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'index');
  assert.deepEqual(seen, ['/']);
  // ordinary paths still go to the asset store untouched
  seen.length = 0;
  await worker.fetch(new Request('https://pixel-bunny.fun/styles.css'), env);
  assert.deepEqual(seen, ['/styles.css']);
});
