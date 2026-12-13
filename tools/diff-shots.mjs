#!/usr/bin/env node
// Pixel diff between two canvas screenshots — the fastest way to prove a render
// change only touched what it should (e.g. a spawned creature, not the decor).
//   node tools/diff-shots.mjs a.png b.png   ->  {"changed": N, "bbox": [x0,y0,x1,y1]}
import sharp from 'sharp';

const [a, b] = process.argv.slice(2);
const load = async (p) => sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const A = await load(a), B = await load(b);
if (A.info.width !== B.info.width || A.info.height !== B.info.height) throw new Error('size mismatch');

let n = 0, minx = 1e9, miny = 1e9, maxx = -1, maxy = -1;
for (let y = 0; y < A.info.height; y++) {
  for (let x = 0; x < A.info.width; x++) {
    const i = (y * A.info.width + x) * 4;
    if (A.data[i] !== B.data[i] || A.data[i + 1] !== B.data[i + 1] || A.data[i + 2] !== B.data[i + 2] || A.data[i + 3] !== B.data[i + 3]) {
      n++;
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
  }
}
console.log(JSON.stringify({ changed: n, bbox: n ? [minx, miny, maxx, maxy] : null }));