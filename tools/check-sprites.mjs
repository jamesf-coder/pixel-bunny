#!/usr/bin/env node
// Sanity-checks the generated PNGs: transparency is present and the opaque
// pixels all sit on the palette.
import sharp from 'sharp';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { PALETTE_LIST } from './palette.mjs';

const dir = path.resolve(import.meta.dirname, '../public/assets/sprites');
const files = (await readdir(dir)).filter((f) => f.endsWith('.png'));
const pal = new Set(PALETTE_LIST.map((h) => h.toLowerCase()));
let problems = 0;

for (const f of files) {
  const { data, info } = await sharp(path.join(dir, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let transparent = 0;
  let offPalette = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) { transparent++; continue; }
    if (data[i + 3] !== 255) { offPalette++; continue; }
    const hex = '#' + [data[i], data[i + 1], data[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    if (!pal.has(hex)) offPalette++;
  }
  const total = info.width * info.height;
  const ok = offPalette === 0;
  if (!ok) problems++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${f.padEnd(24)} ${info.width}x${info.height}  transparent=${((transparent / total) * 100).toFixed(0)}%  off-palette=${offPalette}`);
}
console.log(problems ? `\n${problems} file(s) with problems` : '\nall sprites clean');
process.exit(problems ? 1 : 0);
