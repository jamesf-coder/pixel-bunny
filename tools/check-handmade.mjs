#!/usr/bin/env node
// Quick loop for authoring levels 4-20: builds each handmade spec, runs the
// playtest bot on its own and reports clear time / deaths / where it stalled.
//
//   node tools/check-handmade.mjs            # all handmade levels
//   node tools/check-handmade.mjs pond       # just one (by id)
import { HANDMADE_LEVEL_SPECS } from '../src/core/levels.handmade.js';
import { buildRows } from '../src/core/levels.js';
import { parseLevel } from '../src/core/level.js';
import { World } from '../src/core/world.js';
import { runBot } from './playtest.mjs';

const want = process.argv[2];
let fails = 0;
for (const spec of HANDMADE_LEVEL_SPECS) {
  if (want && spec.id !== want) continue;
  let rows;
  try {
    rows = buildRows(spec);
  } catch (e) {
    console.log(`${spec.id.padEnd(10)} BUILD ERROR ${e.message}`);
    fails++;
    continue;
  }
  const level = parseLevel({ ...spec, rows });
  const count = (ch) => spec.ents.filter(([c]) => c === ch).length;
  // entities that would fall straight into a pit (bottom row, over a gap column, not on a pad)
  const inGap = (x) => spec.gaps.some(([a, b]) => x >= a && x < b);
  const onPad = (x, y) => spec.platforms.some((pl) => x >= pl.x && x < pl.x + pl.w && pl.y === y + 1);
  const fallers = spec.ents.filter(([ch, x, y]) => y === spec.surface - 1 && inGap(x) && !onPad(x, y) && ch !== 'G' && ch !== 'o');
  if (fallers.length) {
    const src = (c, x, y) => (spec.entSrc && spec.entSrc.get(`${x},${y}`) || '').match(/:(\d+):/);
    console.log(`${spec.id.padEnd(10)} WARN over a pit: ` + fallers.map(([c, x, y]) => `${c}@${x}${src(c, x, y) ? ` (line ${src(c, x, y)[1]})` : ''}`).join(' '));
    fails++;
  }
  const w = new World(level);
  const res = runBot(w, { maxFrames: 60 * 150 });
  const ok = res.cleared;
  if (!ok) fails++;
  console.log(
    `${spec.id.padEnd(10)} w=${String(spec.width).padEnd(4)} ${ok ? 'PASS' : 'FAIL'} ` +
    `time=${w.time.toFixed(1)}s deaths=${w.deaths} x=${Math.round(res.x)} hp=${w.hp}` +
    (ok ? '' : ` stall@tile ${Math.round(res.x / 24)}`) +
    ` | ck${count('c')} carr${count('o')} snail${count('s')} hog${count('h')} moth${count('m')} spr${count('J')} mov${count('-') + count('|')} spike${spec.spikes.length} gaps${spec.gaps.length}`,
  );
}
if (fails) console.log(`${fails} level(s) not cleared`);