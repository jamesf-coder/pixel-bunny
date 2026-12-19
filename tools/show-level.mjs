#!/usr/bin/env node
// Print a slice of a handmade level's ASCII map with a column ruler, for
// debugging where the playtest bot stalls.
//   node tools/show-level.mjs honey 80 100
import { HANDMADE_LEVEL_SPECS } from '../src/core/levels.handmade.js';
import { buildRows } from '../src/core/levels.js';

const [id, from = 0, to = 200] = process.argv.slice(2);
const spec = HANDMADE_LEVEL_SPECS.find((s) => s.id === id);
if (!spec) { console.error('unknown id', id); process.exit(1); }
const rows = buildRows(spec);
const a = Math.max(0, Number(from)), b = Math.min(spec.width, Number(to));

const tens = Array.from({ length: b - a }, (_, i) => ((a + i) % 10 === 0 ? String(Math.floor((a + i) / 10) % 10) : ' ')).join('');
const ones = Array.from({ length: b - a }, (_, i) => String((a + i) % 10)).join('');
console.log(`   ${tens}`);
console.log(`   ${ones}`);
rows.forEach((r, y) => {
  console.log(`${String(y).padStart(2)} ${r.slice(a, b).padEnd(b - a)}`);
});
console.log('ents:', spec.ents.filter(([, x]) => x >= a && x <= b).map(([c, x, y]) => `${c}@${x},${y}`).join(' '));
