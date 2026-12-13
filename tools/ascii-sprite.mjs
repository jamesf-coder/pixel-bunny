#!/usr/bin/env node
// Print a built sprite as a palette-letter grid, one character per pixel, so the
// exact 1x result can be inspected in the terminal.
//   node tools/ascii-sprite.mjs hedgehog-walk [frame]
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PALETTE, snap } from './palette.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SPRITES = path.join(ROOT, 'public/assets/sprites');
const name = process.argv[2];
const frameArg = process.argv[3];

const manifest = JSON.parse(await readFile(path.join(SPRITES, 'manifest.json'), 'utf8'));
const entries = manifest.sprites || manifest;
const meta = entries[name];
if (!meta) { console.error(`no sprite ${name}`); process.exit(1); }
const [cw, ch] = meta.cell;
const img = sharp(path.join(ROOT, 'public', meta.file || `${name}.png`));
const { width } = await img.metadata();
const { data } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const frames = Math.max(1, Math.round(width / cw));
const f = frameArg === undefined ? 0 : Number(frameArg);

// Fixed legend: first letters collide (cream/sand/stone all 'S'), so spell each
// colour out. '#' is ink so outlines are obvious at a glance.
const LEGEND = {
  ink: '#', ink2: '2', white: 'W', cream: 'c', grey_lt: 'l', grey: 'g', grey_dk: 'G',
  pink: 'P', pink_dk: 'p', red: 'R', green_lt: 'l'.toUpperCase(), green: 'v', green_dk: 'V',
  teal: 't', blue_lt: 'b', blue: 'B', sky: 'y', sand: 's', dirt: 'd', dirt_dk: 'D',
  stone: 'o', stone_dk: 'O', purple: 'u', yellow: 'Y', orange: 'r', brown: 'n',
};
const letter = new Map(Object.entries(PALETTE).map(([name, hex]) => [hex.toLowerCase(), LEGEND[name] || name[0]]));

let out = '';
for (let y = 0; y < ch; y++) {
  for (let x = 0; x < cw; x++) {
    const px = (y * width + (f * cw + x)) * 4;
    const a = data[px + 3];
    if (a < 128) { out += '.'; continue; }
    const [r, g, b] = snap(data[px], data[px + 1], data[px + 2]);
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    out += letter.get(hex) || '?';
  }
  out += '\n';
}
console.log(`${name} frame ${f}/${frames} (${cw}x${ch})\n` + out);