// The one true palette. Every rendered sprite pixel is snapped to one of these,
// which is what turns smooth SVG curves into clean pixel art.
export const PALETTE = {
  ink:       '#241b2f',
  ink2:      '#3b2d4a',
  white:     '#ffffff',
  cream:     '#f7f0e8',
  grey_lt:   '#ded6e8',
  grey:      '#b9aecb',
  grey_dk:   '#8b7fa3',
  pink:      '#ffb6c9',
  pink_dk:   '#e8799b',
  red:       '#d94f5c',
  green_lt:  '#b6ecab',
  green:     '#63c76a',
  green_dk:  '#2f8f5b',
  teal:      '#4ecdc4',
  blue_lt:   '#a8d8ea',
  blue:      '#5b8dd9',
  sky:       '#bde0fe',
  sand:      '#e6c890',
  dirt:      '#a9784f',
  dirt_dk:   '#6f4b32',
  stone:     '#9aa4b8',
  stone_dk:  '#5d6680',
  purple:    '#b18cf0',
  yellow:    '#ffd166',
  orange:    '#f4903f',
  brown:     '#8a5a44',
};

export const PALETTE_LIST = Object.values(PALETTE);

const NAMES = Object.keys(PALETTE);
const RGB = NAMES.map((n) => {
  const h = PALETTE[n];
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
});

// Perceptually weighted nearest-colour lookup (redmean approximation).
export function snap(r, g, b) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < RGB.length; i++) {
    const [pr, pg, pb] = RGB[i];
    const rm = (r + pr) / 2;
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
    if (d < bestD) { bestD = d; best = i; }
  }
  return RGB[best];
}

export { NAMES as PALETTE_NAMES };
