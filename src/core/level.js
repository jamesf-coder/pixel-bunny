import { CHAR_TO_TILE, CHAR_TO_ENTITY, TILE, TILE_CODE } from './constants.js';

// Parses an ASCII level definition into tiles + entity spawn list.
//
//   {
//     "id": "meadow", "name": "Sunny Meadow",
//     "theme": "meadow",
//     "rows": ["####   ####", ...],
//     "decor": [{ "sprite": "prop-cloud", "x": 40, "y": 30, "layer": "far" }]
//   }
//
// Rows are top-down. Unknown characters are a hard error: silent typos in a
// level map are miserable to debug.
export function parseLevel(def) {
  if (!def || !Array.isArray(def.rows) || def.rows.length === 0) {
    throw new Error('level needs a non-empty "rows" array');
  }
  const height = def.rows.length;
  const width = Math.max(...def.rows.map((r) => r.length));

  const codes = new Uint8Array(width * height);
  const entities = [];
  let spawn = null;
  const warnings = [];

  def.rows.forEach((row, ty) => {
    for (let tx = 0; tx < row.length; tx++) {
      const ch = row[tx];
      if (ch in CHAR_TO_TILE) {
        codes[ty * width + tx] = CHAR_TO_TILE[ch];
        continue;
      }
      const spec = CHAR_TO_ENTITY[ch];
      if (!spec) {
        throw new Error(`level "${def.id}" row ${ty} col ${tx}: unknown character ${JSON.stringify(ch)}`);
      }
      // Entities sit on the bottom of their cell.
      const px = tx * TILE;
      const py = ty * TILE;
      if (spec.type === 'spawn') {
        if (spawn) warnings.push('multiple spawn points; using the first');
        else spawn = { x: px, y: py };
        continue;
      }
      if (spec.type === 'goal' || spec.type === 'checkpoint') {
        entities.push({ ...spec, x: px, y: py + TILE, anchor: 'bottom' });
      } else if (spec.type === 'platform') {
        entities.push({ ...spec, x: px, y: py, anchor: 'none' });
      } else if (spec.type === 'spring') {
        entities.push({ ...spec, x: px, y: py + TILE, anchor: 'bottom' });
      } else if (spec.type === 'moth') {
        entities.push({ ...spec, x: px, y: py, anchor: 'center' });
      } else {
        entities.push({ ...spec, x: px, y: py + TILE, anchor: 'bottom' });
      }
    }
  });

  if (!spawn) throw new Error(`level "${def.id}" has no spawn point`);
  if (!entities.some((e) => e.type === 'goal')) throw new Error(`level "${def.id}" has no goal`);

  return {
    id: def.id,
    name: def.name || def.id,
    subtitle: def.subtitle || '',
    theme: def.theme || 'meadow',
    width,
    height,
    surface: def.surface !== undefined ? def.surface : height - 2,
    codes,
    spawn,
    entities,
    decor: def.decor || [],
    par: def.par || 0,
    warnings,
  };
}

export function tileAt(level, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= level.width || ty >= level.height) return TILE_CODE.EMPTY;
  return level.codes[ty * level.width + tx];
}

export function isSolidAt(level, tx, ty) {
  if (tx < 0 || tx >= level.width) return true; // level edges are walls
  const code = tileAt(level, tx, ty);
  return code === TILE_CODE.GRASS || code === TILE_CODE.DIRT || code === TILE_CODE.STONE;
}
