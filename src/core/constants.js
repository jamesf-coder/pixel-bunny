export const TILE = 24;

// Physics (px, seconds). Tuned for a floaty-but-precise bunny.
export const GRAVITY = 1500;
export const MAX_FALL = 560;
export const RUN_MAX = 132;
export const RUN_ACCEL = 1250;
export const AIR_ACCEL = 900;
export const GROUND_FRICTION = 1500;
export const AIR_FRICTION = 260;
export const JUMP_VELOCITY = -415;
export const JUMP_CUT = 0.42;       // velocity multiplier when jump is released early
export const COYOTE_TIME = 0.09;    // seconds of grace after leaving a ledge
export const JUMP_BUFFER = 0.10;    // seconds a jump press is remembered
export const STOMP_BOUNCE = -300;
// Earned jump power: snail kills bank charges, the super-jump button spends one
// on a spring-strength launch.
export const JUMP_POWER_MAX = 3;
export const POWER_JUMP_VELOCITY = -640; // same launch as a spring pad
export const SCORE_STOMP = 50;
export const SCORE_CARROT = 10;
export const SCORE_BEE = 200;            // bees are hard to hit: pay well
export const TIME_BONUS_PER_SECOND = 10; // points kept for each second under par
// Combo: each scoring event inside the window doubles the multiplier, capped.
export const COMBO_WINDOW = 1.5;   // seconds to chain another pickup or kill
export const COMBO_MAX = 8;        // 1x, 2x, 4x, 8x

// Snail slime: a lobbed blob on a parabola. It has its own gravity, ignores
// terrain entirely, and only ever collides with the player.
export const SLIME_SPEED = 160;     // nominal horizontal speed: half the old pace
export const SLIME_GRAVITY = 220;   // gentle, so the slow lob still arcs
export const SLIME_LIFE = 3.4;      // seconds before it fizzles
export const SPLAT_LIFE = 0.38;     // how long a landed splat stays on screen
// Level intro card: name + subtitle across the screen when a level starts.
export const INTRO_TIME = 2.0;      // seconds the card is up, fade-out included
export const INTRO_FADE = 0.6;      // last part of that which is the fade
export const SLIME_COOLDOWN = 3.0;  // seconds between a snail's shots
export const SLIME_RANGE = 18;      // tiles it will shoot across
export const PLAYER_LIVES = 3;     // deaths before the level is failed
export const STOMP_BOUNCE_HELD = -390;
export const SPRING_VELOCITY = -640;
export const PLAYER_W = 14;
export const PLAYER_H = 18;
export const PLAYER_MAX_HP = 3;
export const INVULN_TIME = 1.15;
export const HURT_TIME = 0.32;
export const RESPAWN_TIME = 0.9;

export const TILE_CODE = {
  EMPTY: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  PLATFORM: 4, // one-way
  SPIKE: 5,
};

export const SOLID = new Set([TILE_CODE.GRASS, TILE_CODE.DIRT, TILE_CODE.STONE]);
export const ONE_WAY = new Set([TILE_CODE.PLATFORM]);
export const HAZARD = new Set([TILE_CODE.SPIKE]);

export const CHAR_TO_TILE = {
  ' ': TILE_CODE.EMPTY,
  '#': TILE_CODE.GRASS,
  D: TILE_CODE.DIRT,
  S: TILE_CODE.STONE,
  '=': TILE_CODE.PLATFORM,
  '^': TILE_CODE.SPIKE,
};

// Entities that are placed by a single map character. The character cell is
// cleared once the entity is created.
export const CHAR_TO_ENTITY = {
  o: { type: 'carrot' },
  s: { type: 'snail' },
  m: { type: 'moth' },
  h: { type: 'hedgehog' },
  c: { type: 'checkpoint' },
  G: { type: 'goal' },
  J: { type: 'spring' },
  '-': { type: 'platform', axis: 'x' },
  '|': { type: 'platform', axis: 'y' },
  P: { type: 'spawn' },
};

export const VIEW = { w: 480, h: 270 };
export const FIXED_DT = 1 / 60;

// Every level carries a theme: sky, hills, ground tile set, the decorative
// props scattered on the ground, and an ambient particle flourish. The renderer
// only reads these fields, so adding a theme is pure data plus (optionally) a
// couple of prop sprites.
//
//   ground   'grass' | 'sand' | 'snow' | 'stone'  -> which top tile sprite to use
//   props    decor sprites stamped on open ground (picked by position hash)
//   stone    paint that decor on solid tops too (caves, ruins, dunes, night rock)
//   caves    draw the cave backdrop; `glow` tints its glitter
//   water    colour of the pool visible through pits
//   stars / moon / rainbow / cloudSea   extra backdrop flourishes
//   ambient  drifting particles: petals, leaves, snow, spores, sparkle,
//            fireflies, pollen, dust, dragonfly, shootingstars
export const THEMES = {
  meadow: {
    skyTop: '#bde0fe', skyBottom: '#eaf6ff', far: '#a8e6a1', near: '#63c76a',
    ground: 'grass', props: ['prop-tuft', 'prop-bush'],
  },
  grove: {
    skyTop: '#4ecdc4', skyBottom: '#bde0fe', far: '#63c76a', near: '#2f8f5b',
    ground: 'grass', props: ['prop-tuft', 'prop-bush'],
  },
  cave: {
    skyTop: '#241b2f', skyBottom: '#3b2d4a', far: '#3b2d4a', near: '#5d6680',
    ground: 'stone', caves: true, props: ['prop-crystal'], stone: 1, decorDensity: 0.16,
    ambient: 'sparkle', ambientTint: '#4ecdc4',
  },
  sunset: {
    skyTop: '#f4903f', skyBottom: '#ffb6c9', far: '#e8799b', near: '#8a5a44',
    ground: 'grass', props: ['prop-tuft', 'prop-bush'],
  },

  // ---- levels 4-20 ----------------------------------------------------------
  pond: {
    skyTop: '#86d5f2', skyBottom: '#e9fbf4', far: '#7fd6c0', near: '#2f9f7a',
    ground: 'grass', water: '#4fa9d9', props: ['prop-reed', 'prop-lilypad'],
    ambient: 'dragonfly', ambientTint: '#4ecdc4',
  },
  blossom: {
    skyTop: '#ffd3e6', skyBottom: '#fff4e8', far: '#f7b7d3', near: '#b96b8f',
    ground: 'grass', props: ['prop-blossom', 'prop-tuft'],
    ambient: 'petals', ambientTint: '#ffb6c9',
  },
  mushroom: {
    skyTop: '#4a3b6b', skyBottom: '#c09ad8', far: '#6a4a86', near: '#3e2f57',
    ground: 'grass', props: ['prop-mushroom', 'prop-tuft'],
    ambient: 'spores', ambientTint: '#b6ecab',
  },
  crystal: {
    skyTop: '#171230', skyBottom: '#3a2a66', far: '#2a2150', near: '#5a4a94',
    ground: 'stone', caves: true, glow: '#4ecdc4', props: ['prop-crystal'], stone: 1,
    decorDensity: 0.22, ambient: 'sparkle', ambientTint: '#b18cf0',
  },
  clouds: {
    skyTop: '#8ec9ff', skyBottom: '#eaf7ff', far: '#cfe6ff', near: '#9cc9ef',
    ground: 'grass', cloudSea: true, props: ['prop-tuft'],
  },
  autumn: {
    skyTop: '#f6a85a', skyBottom: '#ffe9c9', far: '#e08a4a', near: '#9c5a34',
    ground: 'grass', props: ['prop-pumpkin', 'prop-tuft'],
    ambient: 'leaves', ambientTint: '#f4903f',
  },
  frost: {
    skyTop: '#bfe0f7', skyBottom: '#f7fbff', far: '#a9c8e6', near: '#7d9fc4',
    ground: 'snow', props: ['prop-snowpine'], stone: 1, decorDensity: 0.2,
    ambient: 'snow', ambientTint: '#ffffff',
  },
  bamboo: {
    skyTop: '#a5ddb0', skyBottom: '#eefbe8', far: '#7cc48f', near: '#3f8f5f',
    ground: 'grass', props: ['prop-bamboo', 'prop-tuft'],
    ambient: 'leaves', ambientTint: '#63c76a',
  },
  lantern: {
    skyTop: '#141a35', skyBottom: '#3b3263', far: '#232a52', near: '#4a3f73',
    ground: 'grass', water: '#253a66', stars: true, moon: true, props: ['prop-lantern'],
    ambient: 'fireflies', ambientTint: '#ffd166',
  },
  honey: {
    skyTop: '#ffe08a', skyBottom: '#fff7dc', far: '#f2c14e', near: '#b8862d',
    ground: 'grass', props: ['prop-hive', 'prop-tuft'],
    ambient: 'pollen', ambientTint: '#ffd166',
  },
  orchard: {
    skyTop: '#a8e6a1', skyBottom: '#f4ffe6', far: '#8fd67a', near: '#4f9b45',
    ground: 'grass', props: ['prop-tree'], decorDensity: 0.2,
    ambient: 'petals', ambientTint: '#ffffff',
  },
  ruins: {
    skyTop: '#7d8aa0', skyBottom: '#cdd5e2', far: '#66748c', near: '#4a5568',
    ground: 'stone', props: ['prop-column'], stone: 1, decorDensity: 0.14,
    ambient: 'dust', ambientTint: '#ded6e8',
  },
  dunes: {
    skyTop: '#f7d27a', skyBottom: '#fff3d0', far: '#f0c05a', near: '#c98f3c',
    ground: 'sand', sun: '#fff6c9', props: ['prop-cactus'], stone: 1, decorDensity: 0.16,
    ambient: 'dust', ambientTint: '#f7f0e8',
  },
  firefly: {
    skyTop: '#0f2438', skyBottom: '#1e4a55', far: '#173b47', near: '#1f5a52',
    ground: 'grass', water: '#2a6f86', stars: true, props: ['prop-reed', 'prop-lilypad'],
    ambient: 'fireflies', ambientTint: '#b6ecab',
  },
  moon: {
    skyTop: '#0e1838', skyBottom: '#28345f', far: '#1a2548', near: '#33406e',
    ground: 'stone', water: '#1f3a6b', stars: true, moon: true, props: ['prop-post'],
    stone: 1, decorDensity: 0.16, ambient: 'fireflies', ambientTint: '#a8d8ea',
  },
  rainbow: {
    skyTop: '#ffd6ea', skyBottom: '#d9f0ff', far: '#b8e6c9', near: '#6fc28a',
    ground: 'grass', rainbow: true, props: ['prop-tuft', 'prop-bush'],
    ambient: 'petals', ambientTint: '#ffd166',
  },
  starfall: {
    skyTop: '#090d2a', skyBottom: '#2a1f5a', far: '#171c44', near: '#3a3378',
    ground: 'stone', stars: true, moon: true, glow: '#b18cf0', props: ['prop-crystal'],
    stone: 1, decorDensity: 0.16, ambient: 'shootingstars', ambientTint: '#ffffff',
  },
};
