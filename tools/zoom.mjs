#!/usr/bin/env node
// Zoom one or more sprite strips onto a single mid-grey contact sheet for review.
//   node tools/zoom.mjs item-carrot hedgehog-walk [--scale 8]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SPRITES = path.join(ROOT, 'public/assets/sprites');
const DEBUG = path.join(ROOT, 'build/debug');

const args = process.argv.slice(2);
const scaleIdx = args.indexOf('--scale');
const SCALE = scaleIdx >= 0 ? Number(args[scaleIdx + 1]) : 8;
const names = args.filter((a) => !a.startsWith('--') && a !== String(SCALE));
const manifest = JSON.parse(await readFile(path.join(SPRITES, 'manifest.json'), 'utf8'));
const entries = manifest.sprites || manifest;

const PAD = 8;
const tiles = [];
let rowW = 0, rowH = 0;
for (const name of names) {
  const meta = entries[name];
  const file = meta.file || `${name}.png`;
  const img = sharp(path.join(ROOT, 'public', file));
  const { width, height } = await img.metadata();
  const w = width * SCALE;
  const h = height * SCALE;
  const raw = await img.resize(w, h, { kernel: 'nearest' }).png().toBuffer();
  tiles.push({ name, w, h, raw });
  rowW = Math.max(rowW, w);
  rowH += h + PAD;
}

const canvasW = rowW + PAD * 2;
const canvasH = rowH + PAD * 2;
const composites = [];
let y = PAD;
for (const t of tiles) {
  composites.push({ input: t.raw, left: PAD, top: y });
  y += t.h + PAD;
}
await mkdir(DEBUG, { recursive: true });
const out = path.join(DEBUG, 'zoom.png');
await sharp({ create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0x60, g: 0x68, b: 0x7c, alpha: 1 } } })
  .composite(composites)
  .png()
  .toFile(out);
console.log(out);
