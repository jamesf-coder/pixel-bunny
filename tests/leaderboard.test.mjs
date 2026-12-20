import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAME_MAX, BOARD_SIZE, normalise, containsBadWord, cleanName, validateName,
  Leaderboard, loadLastName, saveLastName,
} from '../src/core/leaderboard.js';

test('normalise folds case, accents and leet', () => {
  assert.equal(normalise('Sh1t'), 'shit');
  assert.equal(normalise('b!tch'), 'bitch');
  assert.equal(normalise('a55'), 'ass');
  assert.equal(normalise('Füçk'), 'fuck');
  assert.equal(normalise('  0v3r  '), '  over  ');
});

test('bad words are caught, including inside longer names', () => {
  for (const bad of ['fuck', 'FUCK', 'f.u.c.k', 'fuuuck', 'sh1t', 'b!tch', 'asshole',
    'dickhead', 'wanker', 'motherfucker', 'nigger', 'wh0re', 'slut123', 'b1tch']) {
    assert.ok(containsBadWord(bad), `${bad} should be blocked`);
  }
});

test('innocent names that merely contain the letters still pass', () => {
  for (const ok of ['Cassie', 'Michelle', 'Class', 'Peacock', 'Hancock', 'Draper',
    'Grass', 'Shelley', 'Spice', 'Raccoon', 'Assam', 'Hello Kitty', 'Maya', 'Sam']) {
    assert.equal(containsBadWord(ok), false, `${ok} should be allowed`);
  }
});

test('cleanName keeps a tidy subset and caps the length', () => {
  assert.equal(cleanName('  Maya  '), 'Maya');
  assert.equal(cleanName('Maya 🐰!!'), 'Maya');
  assert.equal(cleanName('a  b'), 'a b');
  assert.equal(cleanName('x'.repeat(40)).length, NAME_MAX);
  assert.equal(cleanName(null), '');
});

test('validateName rejects short, letterless and rude names', () => {
  assert.deepEqual(validateName('Maya'), { ok: true, name: 'Maya' });
  assert.deepEqual(validateName('  sam!  '), { ok: true, name: 'sam' });
  assert.equal(validateName('A').ok, false);
  assert.equal(validateName('1234').ok, false);
  assert.equal(validateName('').ok, false);
  const rude = validateName('Sh1t');
  assert.equal(rude.ok, false);
  assert.match(rude.error, /kinder/i);
});

test('Leaderboard ranks by score, every run its own row, keeps the top ten', () => {
  const board = new Leaderboard([
    { name: 'Maya', score: 500 }, { name: 'Sam', score: 900 },
    { name: 'maya', score: 700 }, { name: 'A', score: 9999 },
    { name: 'Zed', score: 300 }, { name: 'Bad', score: 'nope' },
  ]);
  // same name twice -> two rows, both kept ("maya" 700 and "Maya" 500)
  assert.deepEqual(board.entries.map((e) => e.name), ['Sam', 'maya', 'Maya', 'Zed']);
  assert.deepEqual(board.entries.map((e) => e.score), [900, 700, 500, 300]);

  const many = new Leaderboard(Array.from({ length: 15 }, (_, i) => ({ name: `P${i}`, score: i })));
  assert.equal(many.entries.length, BOARD_SIZE);
  assert.equal(many.entries[0].name, 'P14');
});

test('add reports the row, or -1 when the run does not make the board', () => {
  const board = new Leaderboard();
  assert.equal(board.add({ name: 'Maya', score: 300, date: 1 }), 0);
  assert.equal(board.add({ name: 'Sam', score: 900, date: 2 }), 0);
  assert.equal(board.add({ name: 'Maya', score: 100, date: 3 }), 2); // second Maya run is its own row
  assert.equal(board.entries.length, 3);
  const full = new Leaderboard(Array.from({ length: BOARD_SIZE }, (_, i) => ({ name: `P${i}`, score: 100 + i })));
  assert.equal(full.add({ name: 'Low', score: 5 }), -1);
  assert.equal(full.entries.some((e) => e.name === 'Low'), false);
});

test('an arcade-style board keeps every run, repeats included', () => {
  const board = new Leaderboard();
  board.add({ name: 'James', score: 120, level: 3, date: 1000 });
  board.add({ name: 'James', score: 380, level: 5, date: 2000 });
  board.add({ name: 'Maya', score: 200, level: 4, date: 3000 });
  assert.deepEqual(board.entries.map((e) => `${e.name}:${e.score}`), ['James:380', 'Maya:200', 'James:120']);
  // equal scores: whoever posted first ranks higher
  const tie = new Leaderboard([{ name: 'Bob', score: 50, date: 20 }, { name: 'Ada', score: 50, date: 10 }]);
  assert.deepEqual(tie.entries.map((e) => e.name), ['Ada', 'Bob']);
});

test('Leaderboard survives JSON, garbage and a broken storage', () => {
  const board = new Leaderboard([{ name: 'Maya', score: 420, level: 3, date: 10 }]);
  const round = Leaderboard.fromJSON(JSON.stringify(board.toJSON()));
  assert.deepEqual(round.entries, board.entries);
  assert.deepEqual(Leaderboard.fromJSON('not json').entries, []);
  assert.deepEqual(Leaderboard.fromJSON(null).entries, []);

  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  board.save(storage);
  assert.deepEqual(Leaderboard.load(storage).entries, board.entries);
  const broken = { getItem: () => { throw new Error('nope'); }, setItem: () => { throw new Error('nope'); } };
  assert.deepEqual(Leaderboard.load(broken).entries, []);
  assert.equal(new Leaderboard().save(broken), false);
});

test('remembering the last name is safe with and without storage', () => {
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  saveLastName('Maya', storage);
  assert.equal(loadLastName(storage), 'Maya');
  const broken = { getItem: () => { throw new Error('nope'); }, setItem: () => { throw new Error('nope'); } };
  saveLastName('Maya', broken);
  assert.equal(loadLastName(broken), '');
  assert.equal(loadLastName({ getItem: () => null }), '');
});