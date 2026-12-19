import { parseLevel } from './level.js';
import { HANDMADE_LEVEL_SPECS } from './levels.handmade.js';

// Levels are authored as small declarative specs (exact tile coordinates, no
// counting spaces) and expanded into ASCII maps, which are then run through the
// same parser used at runtime. `npm run preview` prints the maps.
//
// Jump budget: apex is ~2.4 tiles, so every climbable step is at most 2 tiles
// tall and every gap at most 3 tiles wide.
export function buildRows(spec) {
  const { width, height, surface } = spec;
  const grid = Array.from({ length: height }, () => new Array(width).fill(' '));
  const put = (ch, x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) throw new Error(`out of bounds ${ch} at ${x},${y}`);
    grid[y][x] = ch;
  };

  const gaps = spec.gaps || [];
  const inGap = (x) => gaps.some(([a, b]) => x >= a && x < b);

  for (let x = 0; x < width; x++) {
    if (inGap(x)) continue;
    for (let y = surface; y < height; y++) put(y === surface ? '#' : 'D', x, y);
  }

  for (const l of spec.ledges || []) {
    for (let dx = 0; dx < l.w; dx++) {
      for (let dy = 0; dy < (l.h || 2); dy++) put(dy === 0 ? '#' : 'D', l.x + dx, l.y + dy);
    }
  }

  for (const b of spec.blocks || []) {
    for (let dx = 0; dx < b.w; dx++) for (let dy = 0; dy < (b.h || 1); dy++) put('S', b.x + dx, b.y + dy);
  }

  for (const p of spec.platforms || []) {
    for (let dx = 0; dx < p.w; dx++) put('=', p.x + dx, p.y);
  }

  for (const s of spec.spikes || []) {
    const y = s.y !== undefined ? s.y : surface - 1;
    for (let dx = 0; dx < s.w; dx++) put('^', s.x + dx, y);
  }

  // Entities must sit in empty cells: an entity landing on a tile would silently
  // punch a hole in the level (or bury itself), so both are hard errors here.
  for (const [ch, x, y] of spec.ents) {
    if (grid[y] && grid[y][x] !== ' ') {
      if (process.env.LEVELS_LENIENT) {
        const src = spec.entSrc && spec.entSrc.get(`${x},${y}`);
        console.log(`COLLISION ${spec.id}: ${ch}@${x},${y} on "${grid[y][x]}"${src ? ` at ${src}` : ''}`);
      }
      else throw new Error(`${spec.id}: entity "${ch}" at ${x},${y} collides with tile "${grid[y][x]}"`);
    }
    put(ch, x, y);
  }

  return grid.map((row) => row.join('').replace(/\s+$/, ''));
}

// ---------------------------------------------------------------- level 1 --
const MEADOW = {
  id: 'meadow',
  name: 'Sunny Meadow',
  subtitle: 'A gentle stretch of meadow. Hop the gaps.',
  theme: 'meadow',
  width: 120,
  height: 12,
  surface: 10,
  par: 60,
  gaps: [[16, 18], [48, 50], [93, 95]],
  platforms: [
    { x: 22, y: 8, w: 3 }, { x: 31, y: 7, w: 3 },
    { x: 69, y: 5, w: 4 }, { x: 102, y: 8, w: 3 },
  ],
  spikes: [{ x: 44, w: 2 }],
  ents: [
    ['P', 3, 9],
    ['o', 8, 9], ['o', 23, 7], ['o', 32, 6], ['o', 33, 6],
    ['s', 12, 9], ['s', 26, 9], ['s', 39, 9], ['s', 56, 9], ['s', 86, 9],
    ['o', 52, 9], ['c', 60, 9], ['J', 66, 9],
    ['o', 70, 4], ['o', 71, 4],
    ['h', 74, 9],
    ['-', 94, 7],
    ['o', 88, 9], ['o', 103, 7],
    ['o', 108, 9], ['G', 114, 9],
  ],
};

// ---------------------------------------------------------------- level 2 --
const GROVE = {
  id: 'grove',
  name: 'Whispering Grove',
  subtitle: 'Moths drift on the breeze. Hedgehogs are not for stomping.',
  theme: 'grove',
  width: 140,
  height: 16,
  surface: 13,
  par: 80,
  gaps: [[20, 22], [39, 41], [66, 68], [95, 97], [118, 120]],
  ledges: [
    { x: 44, y: 11, w: 6, h: 2 }, { x: 50, y: 9, w: 5, h: 4 },
    { x: 84, y: 11, w: 8, h: 2 }, { x: 92, y: 9, w: 5, h: 4 },
    { x: 126, y: 11, w: 6, h: 2 },
  ],
  blocks: [{ x: 33, y: 12, w: 2, h: 1 }, { x: 58, y: 12, w: 2, h: 1 }, { x: 108, y: 12, w: 3, h: 1 }],
  platforms: [
    { x: 24, y: 11, w: 3 }, { x: 30, y: 10, w: 3 }, { x: 70, y: 11, w: 4 },
    { x: 76, y: 10, w: 3 }, { x: 100, y: 11, w: 4 }, { x: 112, y: 10, w: 3 },
  ],
  spikes: [{ x: 60, w: 2 }, { x: 90, w: 2, y: 10 }, { x: 130, w: 2, y: 10 }],
  ents: [
    ['P', 3, 12],
    ['o', 7, 12], ['o', 15, 12], ['s', 10, 12],
    ['o', 25, 10], ['s', 29, 12], ['o', 31, 9],
    ['h', 36, 12], ['m', 34, 9],
    ['o', 45, 10], ['o', 52, 8],
    ['s', 56, 12], ['J', 57, 12], ['c', 63, 12],
    ['o', 70, 10], ['s', 73, 12], ['o', 77, 9], ['s', 80, 12],
    ['o', 85, 10], ['h', 89, 10],
    ['|', 93, 8],
    ['o', 101, 10], ['m', 106, 9], ['s', 109, 11], ['o', 113, 9],
    ['s', 123, 12], ['o', 127, 10],
    ['G', 134, 12],
  ],
};

// ---------------------------------------------------------------- level 3 --
// Every solid step on the ground path is at most 2 tiles tall (a jump clears
// 2.4), so a player can never strand themselves. Verticality comes from
// one-way platform towers, which you can jump up through.
const SUMMIT = {
  id: 'summit',
  name: 'Sunset Summit',
  subtitle: 'The long climb home. Everything the meadow taught you.',
  theme: 'sunset',
  width: 150,
  height: 18,
  surface: 16,
  par: 105,
  gaps: [[18, 20], [44, 46], [70, 72], [98, 100], [124, 126]],
  ledges: [
    { x: 24, y: 14, w: 6, h: 2 }, { x: 33, y: 14, w: 5, h: 2 },
    { x: 56, y: 14, w: 8, h: 2 }, { x: 78, y: 14, w: 9, h: 2 },
    { x: 104, y: 14, w: 6, h: 2 }, { x: 129, y: 14, w: 9, h: 2 },
  ],
  blocks: [{ x: 48, y: 15, w: 2, h: 1 }, { x: 88, y: 15, w: 1, h: 1 }, { x: 120, y: 15, w: 3, h: 1 }],
  platforms: [
    // towers: 2-row spacing so each hop is reachable
    { x: 12, y: 14, w: 3 }, { x: 12, y: 12, w: 3 }, { x: 12, y: 10, w: 3 },
    { x: 50, y: 13, w: 3 }, { x: 50, y: 11, w: 3 }, { x: 50, y: 9, w: 3 },
    { x: 88, y: 13, w: 3 }, { x: 88, y: 11, w: 3 }, { x: 88, y: 9, w: 3 },
    { x: 116, y: 13, w: 3 }, { x: 116, y: 11, w: 3 }, { x: 116, y: 9, w: 3 },
  ],
  spikes: [{ x: 61, w: 2, y: 13 }, { x: 84, w: 2, y: 13 }, { x: 135, w: 2, y: 13 }],
  ents: [
    ['P', 3, 15],
    ['o', 6, 15], ['s', 9, 15],
    ['o', 13, 13], ['o', 13, 11], ['o', 13, 9],
    ['s', 16, 15],
    ['o', 25, 13], ['s', 31, 15], ['o', 34, 13],
    ['s', 40, 15], ['h', 30, 15], ['m', 42, 8],
    ['o', 51, 12], ['o', 51, 10],
    ['o', 57, 13], ['c', 65, 15], ['s', 67, 15],
    ['o', 68, 15], ['m', 74, 9],
    ['o', 79, 13], ['s', 86, 13],
    ['o', 89, 12], ['o', 89, 10], ['o', 89, 8],
    ['h', 93, 15], ['o', 101, 15], ['o', 105, 13],
    ['h', 113, 15], ['o', 117, 12], ['o', 117, 10], ['m', 115, 9],
    ['s', 118, 15],
    ['o', 130, 13], ['o', 139, 15],
    ['s', 142, 15], ['o', 143, 15],
    ['G', 146, 15],
  ],
};

// Every moving platform must carry a reward that is *just* reachable: a carrot
// two rows above its rest position, at the far end of its sweep. Hand-authored
// levels get this too, so the rule can never drift.
function ensurePlatformCarrots(spec) {
  const movers = (spec.ents || []).filter(([ch]) => ch === '-' || ch === '|');
  for (const [, mx, my] of movers) {
    const near = (spec.ents || []).some(
      ([ch, ex, ey]) => ch === 'o' && Math.abs(ex - mx) <= 3 && Math.abs(ey - my) <= 3,
    );
    if (!near) {
      const cx = Math.min(spec.width - 2, mx + 3);
      const cy = Math.max(1, my - 2);
      spec.ents.push(['o', cx, cy]);
    }
  }
  return spec;
}

export const LEVEL_SPECS = [MEADOW, GROVE, SUMMIT, ...HANDMADE_LEVEL_SPECS].map(ensurePlatformCarrots);

export const LEVEL_MAPS = LEVEL_SPECS.map((spec) => ({ spec, rows: buildRows(spec) }));

export const LEVELS = LEVEL_MAPS.map(({ spec, rows }) => parseLevel({ ...spec, rows }));

// Test shortcut: /internal/lvl5 (or ?level=5) picks a starting level. Returns
// a 1-based level number, or 0 for "no shortcut / out of range".
export function levelFromUrl(pathname = '', search = '') {
  const m = String(pathname).match(/\/internal\/lvl(\d+)\/?$/i)
    || String(search).match(/[?&](?:lvl|level)=(\d+)/i);
  if (!m) return 0;
  const n = Number(m[1]);
  return n >= 1 && n <= LEVELS.length ? n : 0;
}

export function getLevel(idOrIndex) {
  if (typeof idOrIndex === 'number') return LEVELS[idOrIndex] || null;
  return LEVELS.find((l) => l.id === idOrIndex) || null;
}
