#!/usr/bin/env node
// Prints every level as ASCII with a column ruler, plus a feature summary.
// Handy for level design and for eyeballing what the builder produced.
import { LEVEL_MAPS, LEVELS } from '../src/core/levels.js';

const ruler = (w) => {
  let tens = '';
  let ones = '';
  for (let x = 0; x < w; x++) {
    tens += x % 10 === 0 ? String(Math.floor(x / 10) % 10) : ' ';
    ones += String(x % 10);
  }
  return `${tens}\n${ones}`;
};

for (let i = 0; i < LEVELS.length; i++) {
  const level = LEVELS[i];
  const { rows } = LEVEL_MAPS[i];
  console.log(`\n=== ${level.name} (${level.id}) ${level.width}x${level.height} theme=${level.theme} ===`);
  console.log(ruler(level.width));
  rows.forEach((r, y) => console.log(`${String(y).padStart(2, '0')}|${r}`));

  const counts = {};
  for (const e of level.entities) counts[e.type] = (counts[e.type] || 0) + 1;
  console.log('entities:', counts);
  console.log('spawn:', level.spawn, 'warnings:', level.warnings);
}
