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

export const THEMES = {
  meadow: {
    skyTop: '#bde0fe',
    skyBottom: '#eaf6ff',
    far: '#a8e6a1',
    near: '#63c76a',
    ground: 'grass',
  },
  grove: {
    skyTop: '#4ecdc4',
    skyBottom: '#bde0fe',
    far: '#63c76a',
    near: '#2f8f5b',
    ground: 'grass',
  },
  cave: {
    skyTop: '#241b2f',
    skyBottom: '#3b2d4a',
    far: '#3b2d4a',
    near: '#5d6680',
    ground: 'stone',
  },
  sunset: {
    skyTop: '#f4903f',
    skyBottom: '#ffb6c9',
    far: '#e8799b',
    near: '#8a5a44',
    ground: 'grass',
  },
};
