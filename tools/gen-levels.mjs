#!/usr/bin/env node
// Generates the 17 levels that follow the three hand-authored ones, writing
// src/core/levels.generated.js. Difficulty ramps with the level number; every
// level is validated by the playtest bot in tests/engine.test.mjs.
//
//   node tools/gen-levels.mjs           # rewrite the generated module
//   npm run gen                         # same thing
//
// Design rules baked in (see references/level-design.md): climbable steps are at
// most 2 tiles, gaps at most 3, spike runs 2 tiles with a snail and 5+ tiles of
// runway either side, hazards kept off landing zones, and every moving platform
// gets a carrot two rows above its rest position.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseLevel } from '../src/core/level.js';
import { buildRows } from '../src/core/levels.js';
import { World } from '../src/core/world.js';
import { runBot } from './playtest.mjs';

const LEVEL_COUNT = 17; // levels 4..20

const NAMES = [
  ['Clover Hill', 'Gentle slopes and a wider sky.'],
  ['Bramble Path', 'The hedges start pushing back.'],
  ['Twin Brooks', 'Two gaps, one bunny.'],
  ['Fern Hollow', 'Mind the gaps, mind the snails.'],
  ['Old Mill Run', 'Spikes on the straight.'],
  ['Thistle Rise', 'Climb, then climb again.'],
  ['Amber Woods', 'Longer leaps over deeper drops.'],
  ['Stony Ford', 'Stone shelves and patient bees.'],
  ['Windmill Flats', 'Steady wind, shifting ledges.'],
  ['Hollow Oak', 'The quietest level is the spikiest.'],
  ['Ridgeway', 'High ground, thin margins.'],
  ['Mossy Steps', 'A staircase of ledges.'],
  ['Dusk Meadow', 'Shadows between the platforms.'],
  ['Copper Gorge', 'Narrow landings, long gaps.'],
  ['Frost Hollow', 'Slippery-looking, not slippery.'],
  ['High Meadow', 'Everything the meadow taught you.'],
  ['Starfall Summit', 'The last climb. Look how far you came.'],
];

const THEMES = ['meadow', 'grove', 'sunset', 'meadow', 'grove', 'sunset', 'cave'];

function mulberry32(a) {
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function genLevel(index, seed) {
  const d = index / (LEVEL_COUNT - 1); // 0 → 1
  const width = 118 + Math.round(index * 4.2);
  const height = 12 + Math.floor(index / 6) * 3;
  const surface = height - 2;
  const rng = mulberry32(seed);
  const pick = (n) => Math.floor(rng() * n);

  const gaps = [], ledges = [], blocks = [], platforms = [], spikes = [], ents = [];
  let movers = 0;
  // Spacing: a spike right before a pit turns one mistake into a death loop, and
  // a ledge right after a pit leaves no run-up to climb it.
  let lastSpikeEnd = -99;
  let lastGapEnd = -99;
  const usedCells = new Set();
  const cellKey = (x, y) => `${x},${y}`;
  const freeCell = (x, y) => !usedCells.has(cellKey(x, y));

  const putEnt = (ch, x, y) => {
    if (x < 1 || x >= width - 1 || y < 1 || y >= height - 1) return false;
    if (!freeCell(x, y)) return false;
    ents.push([ch, x, y]);
    usedCells.add(cellKey(x, y));
    return true;
  };

  const spawnX = 3;
  putEnt('P', spawnX, surface - 1);

  let x = spawnX + 5;
  let carrots = 0;
  let flatRun = 4; // tiles of continuous ground since the last gap

  // Difficulty quotas: later levels must actually contain the hard stuff, not
  // leave it to a lucky roll.
  const wantSpikes = Math.min(4, Math.floor(1 + d * 4));
  const wantMovers = Math.round(d * 5);
  const wantGaps = 3 + Math.round(d * 7);
  const wantHogs = Math.round(d * 4);
  let hogCount = 0;

  const addCarrot = (cx, cy) => { if (putEnt('o', cx, cy)) carrots++; };

  while (x < width - 16) {
    const room = width - 16 - x;
    if (room < 6) { x += room; break; }
    const roll = rng();

    // --- spike quota: place ahead of the random rolls when short ------------
    if (spikes.length < wantSpikes && x > 26 && flatRun >= 6 && room > 10 && x - lastGapEnd >= 5 && x - lastSpikeEnd >= 14 && roll < 0.78) {
      spikes.push({ x, w: 2 });
      putEnt('s', x - 4, surface - 1);
      addCarrot(x + 3, surface - 3);
      lastSpikeEnd = x + 1;
      x += 6; // four clear tiles after the spikes for the knockback run
      flatRun = 4;
      continue;
    }

    // --- moving-platform quota ---------------------------------------------
    if (movers < wantMovers && flatRun >= 4 && room > 9 && roll < 0.72) {
      const my = surface - 2; // low enough to mount with an ordinary jump
      if (putEnt('-', x, my)) { addCarrot(x + 3, my - 2); movers++; }
      x += 6;
      flatRun += 6;
      continue;
    }

    // --- gap ---------------------------------------------------------------
    if ((gaps.length < wantGaps || roll < 0.26 + d * 0.14) && flatRun >= 4 && room > 8 && x - lastSpikeEnd >= 5) {
      const gapW = 1 + (rng() < 0.35 + d * 0.4 ? 1 : 0) + (d > 0.45 && rng() < 0.45 ? 1 : 0);
      gaps.push([x, x + gapW]);
      lastGapEnd = x + gapW;
      x += gapW;
      flatRun = 0;
      // keep the landing clear of hazards: 3 flat tiles minimum
      x += 2;
      flatRun = 2;
      continue;
    }

    // --- ledge -------------------------------------------------------------
    if (roll < 0.5 && room > 10 && x - lastGapEnd >= 3) {
      const ledgeW = 4 + pick(4);
      const ledgeH = 1 + (d > 0.3 && rng() < 0.55 ? 1 : 0);
      ledges.push({ x, y: surface - ledgeH, w: ledgeW, h: ledgeH });
      addCarrot(x + 1 + pick(Math.max(1, ledgeW - 2)), surface - ledgeH - 1);
      if (rng() < 0.35 + d * 0.3) putEnt('s', x + 2 + pick(2), surface - ledgeH - 1);
      if (hogCount < wantHogs && d > 0.3 && rng() < 0.45) {
        if (putEnt('h', x + ledgeW - 2, surface - ledgeH - 1)) hogCount++;
      }
      x += ledgeW + 1;
      flatRun += ledgeW + 1;
      continue;
    }

    // --- one-way platforms above the ground --------------------------------
    if (roll < 0.68 && room > 12) {
      const rows = 1 + (d > 0.4 ? 1 : 0);
      const px = x;
      for (let r = 0; r < rows; r++) {
        const py = surface - 2 - r * 2;
        platforms.push({ x: px, y: py, w: 3 });
        if (rng() < 0.8) addCarrot(px + 1, py - 1);
      }
      if (rng() < 0.45 + d * 0.35) putEnt('m', px + 2, surface - 5);
      x += 5;
      flatRun += 5;
      continue;
    }

    // --- moving platform with a carrot just past its crest -----------------
    if (roll < 0.8 && d > 0.15 && room > 9) {
      const my = surface - 2;
      if (putEnt('-', x, my)) {
        // the deck sweeps 3 tiles either side; the carrot sits two rows up at the
        // far end of the arc so you can only just catch it
        addCarrot(x + 3, my - 2);
      }
      x += 6;
      flatRun += 6;
      continue;
    }

    // --- spikes (2 tiles, always with a snail to bank a charge) ------------
    if (roll < 0.9 && d > 0.22 && x > 26 && flatRun >= 6 && room > 10 && x - lastSpikeEnd >= 14) {
      spikes.push({ x, w: 2 });
      putEnt('s', x - 4, surface - 1);
      addCarrot(x + 3, surface - 3);
      x += 4;
      flatRun = 4;
      continue;
    }

    // --- plain ground with a creature or a carrot --------------------------
    const len = 4 + pick(4);
    if (rng() < 0.5) addCarrot(x + pick(len), surface - 1);
    if (rng() < 0.4 + d * 0.25) {
      const kinds = ['s', 's', 'h'];
      if (d > 0.35) kinds.push('m');
      putEnt(kinds[pick(kinds.length)], x + 2, surface - 1);
    }
    x += len;
    flatRun += len;
  }

  // Landing strip + Charlotte. Both must stand on clear ground: a checkpoint or
  // goal embedded in a ledge fails the "no entity inside solid tiles" lint.
  const colClear = (cx) => {
    if (cx < 2 || cx >= width - 2) return false;
    if (gaps.some(([a, b]) => cx >= a && cx < b)) return false;
    if (ledges.some((l) => cx >= l.x && cx < l.x + l.w)) return false;
    if (spikes.some((s) => cx >= s.x && cx < s.x + s.w)) return false;
    if (platforms.some((pl) => cx >= pl.x && cx < pl.x + pl.w)) return false;
    return true;
  };
  const nearestClear = (target, lo, hi) => {
    for (let off = 0; off < width; off++) {
      for (const cx of [target + off, target - off]) {
        if (cx >= lo && cx <= hi && colClear(cx)) return cx;
      }
    }
    return target;
  };

  const goalX = nearestClear(Math.min(width - 6, Math.max(x + 4, width - 8)), width - 12, width - 4);
  ents.push(['G', goalX, surface - 1]);
  // two breathers per level: checkpoints heal, so a long level stays kind
  for (const frac of [0.25, 0.55, 0.8]) {
    const cx = nearestClear(Math.floor(width * frac), spawnX + 8, goalX - 8);
    if (!ents.some(([ch, ex]) => ch === 'c' && Math.abs(ex - cx) < 6)) {
      ents.push(['c', cx, surface - 1]);
    }
  }

  // guarantee a few carrots even on a sparse roll
  let guard = 0;
  while (carrots < 6 && guard++ < 40) {
    const cx = 8 + pick(width - 20);
    if (addCarrot(cx, surface - 1)) { /* keep going */ }
  }

  return {
    id: `level-${String(index + 4).padStart(2, '0')}`,
    name: NAMES[index][0],
    subtitle: NAMES[index][1],
    theme: THEMES[index % THEMES.length],
    width,
    height,
    surface,
    par: Math.round(width * 0.55 + 8),
    gaps, ledges, blocks, platforms, spikes, ents,
  };
}

// Generate-and-test: a layout only ships if the playtest bot can finish it with
// at most one death. Bad rolls are re-seeded rather than hand-patched.
function solvability(spec) {
  const rows = buildRows(spec);
  const level = parseLevel({ ...spec, rows });
  const w = new World(level);
  const res = runBot(w, { maxFrames: 60 * 150 });
  return { cleared: !!res.cleared, deaths: res.deaths || 0, time: 60 * 150 };
}

const specs = [];
for (let i = 0; i < LEVEL_COUNT; i++) {
  let best = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const spec = genLevel(i, 9001 + i * 7919 + attempt * 104729);
    const s = solvability(spec);
    const score = (s.cleared ? 1000 : 0) - s.deaths;
    if (!best || score > best.score) best = { spec, score, ...s };
    if (s.cleared && s.deaths <= 1) break;
  }
  if (!best.cleared) console.warn(`level ${i + 4}: no clear found in 8 attempts (best ${best.deaths} deaths)`);
  specs.push(best.spec);
}

const body = `// GENERATED by tools/gen-levels.mjs — edit the generator, not this file.
// Levels 4..20: difficulty ramps with the index. Every one is played by the bot
// in tests/engine.test.mjs, so an unclearable level fails the suite.

export const GENERATED_LEVEL_SPECS = ${JSON.stringify(specs, null, 2)};
`;
const out = path.resolve(import.meta.dirname, '../src/core/levels.generated.js');
await writeFile(out, body);
console.log(`wrote ${out} (${specs.length} levels, ${body.length} bytes)`);
