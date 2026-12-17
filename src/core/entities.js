import { TILE, TILE_CODE, GRAVITY, MAX_FALL, SLIME_LIFE, SLIME_GRAVITY, SLIME_COOLDOWN, SLIME_RANGE, SPLAT_LIFE, VIEW } from './constants.js';
import { clamp } from './util.js';

const SPECS = {
  snail:    { w: 20, h: 14, speed: 24,  stompable: true,  anim: 'snail-walk' },
  bee:      { w: 18, h: 12, speed: 86,  stompable: true,  anim: 'bee-fly' },
  slime:    { w: 8,  h: 8 },
  splat:    { w: 14, h: 8 },
  hedgehog: { w: 20, h: 15, speed: 38,  stompable: false, anim: 'hedgehog-walk' },
  moth:     { w: 18, h: 14, speed: 46,  stompable: true,  anim: 'moth-fly' },
  carrot:   { w: 12, h: 14 },
  spring:   { w: 22, h: 12 },
  checkpoint: { w: 10, h: 30 },
  goal:       { w: 16, h: 32 },
  platform: { w: 48, h: 10 },
};

export function createEntity(spec) {
  const s = SPECS[spec.type];
  if (!s) throw new Error(`unknown entity type: ${spec.type}`);
  const e = {
    type: spec.type,
    x: spec.x,
    y: spec.y,
    w: s.w,
    h: s.h,
    vx: 0,
    vy: 0,
    dead: false,
    spawn: { x: spec.x, y: spec.y },
    t: spec.t || 0,
    phase: spec.phase || 0,
    anim: s.anim || null,
    animT: 0,
    grounded: false,
    facing: -1,
  };

  if (spec.anchor === 'bottom') { e.y = spec.y - s.h; e.spawn.y = e.y; }
  if (spec.anchor === 'center') { e.x = spec.x + TILE / 2 - s.w / 2; e.y = spec.y + TILE / 2 - s.h / 2; e.spawn.x = e.x; e.spawn.y = e.y; }

  switch (spec.type) {
    case 'snail':
    case 'hedgehog':
      e.speed = s.speed;
      e.dir = spec.dir || -1;
      e.stompable = s.stompable;
      e.ledgeTurn = true;
      // snails spit; stagger the first shot so a row of them never fires in sync
      if (spec.type === 'snail') e.shootT = 1.4 + ((e.x * 0.017) % 1.6);
      break;
    case 'bee':
      // Bees ignore the floor: they fly a straight line across the level with a
      // gentle bob, and vanish once they leave the far edge.
      e.speed = spec.speed || s.speed;
      e.dir = spec.dir || -1;
      e.stompable = true;
      e.oy = e.y;
      e.amp = spec.amp || 14;
      e.phase = spec.phase || 0;
      break;
    case 'moth':
      e.ox = e.x;
      e.oy = e.y;
      e.range = spec.range || 52;
      e.amp = spec.amp || 16;
      e.phase = spec.phase || 0;
      e.stompable = true;
      break;
    case 'platform':
      e.axis = spec.axis || 'x';
      e.range = spec.range || (e.axis === 'x' ? 72 : 48);
      e.speed = spec.speed || 0.7;
      e.prevX = e.x;
      e.prevY = e.y;
      e.oneWay = true;
      e.carry = true;
      break;
    case 'carrot':
      e.collectT = 0;
      break;
    case 'checkpoint':
      e.active = false;
      break;
    case 'goal':
      e.reached = false;
      break;
    case 'spring':
      e.squash = 0;
      break;
  }
  return e;
}

export function updateEntity(e, world, dt) {
  if (e.dead) return;
  e.t += dt;
  e.animT += dt;

  switch (e.type) {
    case 'snail':
    case 'hedgehog': {
      e.vy = Math.min(e.vy + GRAVITY * dt, MAX_FALL);
      e.vx = e.dir * e.speed;
      const before = e.x;
      world.moveEntity(e, dt);
      if (e.blockedX) e.dir = -e.dir;
      // Turn at ledges so patrollers stay on their shelf.
      if (e.grounded && e.ledgeTurn) {
        const probeX = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
        const tx = Math.floor(probeX / TILE);
        const ty = Math.floor((e.y + e.h + 2) / TILE);
        const below = world.tileAt(tx, ty);
        if (below === TILE_CODE.EMPTY) e.dir = -e.dir;
      }
      if (e.x === before && e.vx !== 0) e.dir = -e.dir;
      e.facing = e.dir;

      // Snails spit slime at a player who is in front of them and roughly level.
      if (e.type === 'snail' && world.status === 'playing') {
        e.shootT -= dt;
        if (e.shootT <= 0) {
          e.shootT = SLIME_COOLDOWN;
          const p = world.player;
          const dx = (p.x + p.w / 2) - (e.x + e.w / 2);
          const dy = (p.y + p.h / 2) - (e.y + e.h / 2);
          const inFront = Math.sign(dx) === e.dir;
          // only shoot when the snail is actually on screen: a blob lobbed from
          // off-camera is unfair and invisible
          const cam = world.camera;
          const onScreen = e.x + e.w > cam.x - 16 && e.x < cam.x + VIEW.w + 16;
          if (inFront && onScreen && Math.abs(dx) < SLIME_RANGE * TILE && Math.abs(dy) < 4 * TILE) {
            world.spawnSlime(e);
          }
        }
      }
      break;
    }
    case 'slime': {
      e.vy += (e.gravity ?? SLIME_GRAVITY) * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.life = (e.life ?? SLIME_LIFE) - dt;
      // arc is over once it comes back down to the height it was aimed at
      const landed = e.vy > 0 && e.landY !== undefined && e.y + e.h / 2 >= e.landY;
      if (e.life <= 0 || landed) {
        world.spawnSplat(e.x + e.w / 2, e.y + e.h);
        e.dead = true;
      }
      break;
    }
    case 'splat': {
      e.life = (e.life ?? SPLAT_LIFE) - dt;
      if (e.life <= 0) e.dead = true;
      break;
    }
    case 'bee': {
      e.x += e.dir * e.speed * dt;
      e.y = e.oy + Math.sin(e.t * 3.1 + e.phase) * e.amp;
      e.facing = e.dir;
      if (e.x < -60 || e.x > world.level.width * TILE + 60) e.dead = true;
      break;
    }
    case 'moth': {
      const p = e.phase + e.t;
      e.x = e.ox + Math.sin(p * 1.25) * e.range;
      e.y = e.oy + Math.sin(p * 2.3) * e.amp;
      e.facing = Math.cos(p * 1.25) > 0 ? 1 : -1;
      break;
    }
    case 'platform': {
      e.prevX = e.x;
      e.prevY = e.y;
      const p = e.phase + e.t * e.speed;
      const off = Math.sin(p) * e.range;
      if (e.axis === 'x') e.x = e.spawn.x + off;
      else e.y = e.spawn.y + off;
      e.movedX = e.x - e.prevX;
      e.movedY = e.y - e.prevY;
      break;
    }
    case 'spring':
      e.squash = Math.max(0, e.squash - dt * 3);
      break;
    default:
      break;
  }
}

export function entityRect(e) {
  return { x: e.x, y: e.y, w: e.w, h: e.h };
}

export function isStompable(e) {
  return e.type === 'snail' || e.type === 'moth' || e.type === 'bee';
}

export function clampToLevel(e, level) {
  e.x = clamp(e.x, 0, level.width * TILE - e.w);
}
