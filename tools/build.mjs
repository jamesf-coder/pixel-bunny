#!/usr/bin/env node
// Pixel-art asset build.
//
//   assets/svg/<group>-<state>.svg   vector source (a horizontal strip of frames)
//        -> public/assets/sprites/<group>-<state>.png   1x pixel art
//        -> public/assets/sprites/manifest.json
//
// The SVG is authored at *cell* resolution (24x24 per frame) but drawn with real
// curves, then rendered at SUPERSAMPLE x, box-filtered down to the exact pixel
// grid, and every pixel snapped to the fixed palette. That is what makes vector
// art land on the pixel grid without hand-plotting rectangles.
import { readdir, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PALETTE, PALETTE_LIST, snap } from './palette.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SVG_DIR = path.join(ROOT, 'assets/svg');
const OUT_DIR = path.join(ROOT, 'public/assets/sprites');
const SRC_DIR = path.join(ROOT, 'src');
const JS_OUT = path.join(ROOT, 'public/src');
const DEBUG_DIR = path.join(ROOT, 'build/debug');
const SUPERSAMPLE = Number(process.env.SS || 6);
const DEBUG_SHEET = !process.env.NO_DEBUG;

const attr = (svg, name, fallback) => {
  const m = svg.match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1] : fallback;
};

// Render one SVG strip and return a Uint8 RGBA buffer at exact 1x size.
async function rasterize(svgText, width, height) {
  const big = await sharp(Buffer.from(svgText), { density: 72 * SUPERSAMPLE })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const sw = big.info.width;
  const sh = big.info.height;
  if (sw !== width * SUPERSAMPLE || sh !== height * SUPERSAMPLE) {
    // Renderer did not honour the requested size: fall back to a resize.
    const resized = await sharp(big.data, { raw: big.info })
      .resize(width * SUPERSAMPLE, height * SUPERSAMPLE, { kernel: 'lanczos3' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    return quantize(modeDown(resized.data, resized.info.width, resized.info.height, width, height, SUPERSAMPLE), width, height);
  }
  return quantize(modeDown(big.data, sw, sh, width, height, SUPERSAMPLE), width, height);
}

// Each output pixel takes the most common palette colour in its SSxSS block.
// Area-averaging would drag every edge through the palette's mid-greys and make
// the art look muddy; majority-vote gives the hard edges pixel art is made of.
function modeDown(src, sw, sh, w, h, ss) {
  const out = new Uint8ClampedArray(w * h * 4);
  const cache = new Map();
  const votes = new Map();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      votes.clear();
      let covered = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const i = ((y * ss + sy) * sw + (x * ss + sx)) * 4;
          if (src[i + 3] < 128) continue;
          covered++;
          const key = (src[i] << 16) | (src[i + 1] << 8) | src[i + 2];
          let c = cache.get(key);
          if (!c) { c = snap(src[i], src[i + 1], src[i + 2]).join(','); cache.set(key, c); }
          votes.set(c, (votes.get(c) || 0) + 1);
        }
      }
      const o = (y * w + x) * 4;
      if (covered / (ss * ss) < 0.42) { out[o + 3] = 0; continue; }
      let best = null;
      let bestN = -1;
      for (const [c, n] of votes) if (n > bestN) { bestN = n; best = c; }
      const [r, g, b] = best.split(',').map(Number);
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = 255;
    }
  }
  return out;
}

// Exact area-average: each output pixel is the mean of its SSxSS source block.
function boxDown(src, sw, sh, w, h, ss) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const i = ((y * ss + sy) * sw + (x * ss + sx)) * 4;
          const al = src[i + 3] / 255;
          r += src[i] * al; g += src[i + 1] * al; b += src[i + 2] * al; a += al;
        }
      }
      const n = ss * ss;
      const o = (y * w + x) * 4;
      if (a <= 0.5) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; continue; }
      out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = 255;
    }
  }
  return out;
}

// Force every pixel onto the palette; alpha becomes hard-edged.
function quantize(buf, w, h) {
  const out = Buffer.from(buf);
  const cache = new Map();
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < 128) { out[i + 3] = 0; continue; }
    const key = (out[i] << 16) | (out[i + 1] << 8) | out[i + 2];
    let c = cache.get(key);
    if (!c) { c = snap(out[i], out[i + 1], out[i + 2]); cache.set(key, c); }
    out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255;
  }
  return out;
}

async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const out = [];
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await files(p)));
    else out.push(p);
  }
  return out.sort();
}

async function main() {
  if (!existsSync(SVG_DIR)) throw new Error(`missing ${SVG_DIR}`);
  await mkdir(OUT_DIR, { recursive: true });
  const manifest = { palette: PALETTE, generatedAt: new Date().toISOString(), sprites: {} };
  const list = (await files(SVG_DIR)).filter((f) => f.endsWith('.svg'));
  const contact = [];

  // The browser loads the exact same modules the tests import: copy src -> public/src.
  await rm(JS_OUT, { recursive: true, force: true });
  for (const file of await files(SRC_DIR)) {
    if (!file.endsWith('.js')) continue;
    const rel = path.relative(SRC_DIR, file);
    const dest = path.join(JS_OUT, rel);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, await readFile(file));
  }

  for (const file of list) {
    const rel = path.relative(SVG_DIR, file).replace(/\\/g, '/');
    const name = rel.replace(/\.svg$/, '').replace(/\//g, '-');
    const svgText = await readFile(file, 'utf8');
    const vb = (attr(svgText, 'viewBox', '0 0 0 0')).split(/[\s,]+/).map(Number);
    const w = Number(attr(svgText, 'width', vb[2]));
    const h = Number(attr(svgText, 'height', vb[3]));
    const cell = Number(attr(svgText, 'data-cell', h));
    const fps = Number(attr(svgText, 'data-fps', 8));
    if (!w || !h) throw new Error(`${rel}: needs width/height`);
    if (w % cell !== 0) throw new Error(`${rel}: width ${w} is not a multiple of cell ${cell}`);
    const frames = w / cell;

    const pixels = await rasterize(svgText, w, h);
    const png = await sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
      .png({ compressionLevel: 9, palette: false })
      .toBuffer();
    await writeFile(path.join(OUT_DIR, `${name}.png`), png);

    manifest.sprites[name] = {
      file: `assets/sprites/${name}.png`,
      cell: [cell, h],
      frames,
      fps,
    };
    contact.push({ name, pixels, w, h, cell });
    console.log(`  ${rel.padEnd(30)} -> ${name}.png  ${frames} frame(s) ${cell}x${h}`);
  }

  await writeFile(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

  if (DEBUG_SHEET && contact.length) {
    await mkdir(DEBUG_DIR, { recursive: true });
    const scale = 5;
    const pad = 4;
    const cols = 3;
    const cellW = Math.max(...contact.map((c) => c.w)) * scale + pad * 2;
    const cellH = Math.max(...contact.map((c) => c.h)) * scale + pad * 2;
    const rows = Math.ceil(contact.length / cols);
    const sheetW = cellW * cols;
    const sheetH = cellH * rows;
    const canvas = Buffer.alloc(sheetW * sheetH * 4);
    for (let i = 0; i < canvas.length; i += 4) { canvas[i] = 96; canvas[i + 1] = 104; canvas[i + 2] = 124; canvas[i + 3] = 255; }
    contact.forEach((c, idx) => {
      const ox = (idx % cols) * cellW + pad;
      const oy = Math.floor(idx / cols) * cellH + pad;
      for (let y = 0; y < c.h * scale; y++) {
        for (let x = 0; x < c.w * scale; x++) {
          const si = ((y / scale | 0) * c.w + (x / scale | 0)) * 4;
          if (c.pixels[si + 3] === 0) continue;
          const di = ((oy + y) * sheetW + ox + x) * 4;
          canvas[di] = c.pixels[si]; canvas[di + 1] = c.pixels[si + 1];
          canvas[di + 2] = c.pixels[si + 2]; canvas[di + 3] = 255;
        }
      }
    });
    await sharp(canvas, { raw: { width: sheetW, height: sheetH, channels: 4 } })
      .png()
      .toFile(path.join(DEBUG_DIR, 'contact.png'));
  }

  console.log(`\n${list.length} sprite sheets, palette of ${PALETTE_LIST.length} colours`);
  console.log(`manifest: public/assets/sprites/manifest.json`);
}

main().catch((err) => { console.error(err); process.exit(1); });
