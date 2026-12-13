#!/usr/bin/env node
// Colour histogram of one sprite, to debug palette/alpha problems.
import sharp from 'sharp';
import path from 'node:path';

const file = process.argv[2] || 'public/assets/sprites/rabbit-idle.png';
const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const counts = new Map();
for (let i = 0; i < data.length; i += 4) {
  if (data[i + 3] === 0) { counts.set('transparent', (counts.get('transparent') || 0) + 1); continue; }
  const hex = '#' + [data[i], data[i + 1], data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  counts.set(hex, (counts.get(hex) || 0) + 1);
}
console.log(`${file} ${info.width}x${info.height}`);
for (const [k, v] of [...counts.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(14)} ${v}`);
