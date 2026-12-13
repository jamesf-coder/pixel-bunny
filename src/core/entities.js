import { TILE, TILE_CODE, GRAVITY, MAX_FALL } from './constants.js';
import { clamp } from './util.js';

const SPECS = {
  snail:    { w: 20, h: 14, speed: 24,  stompable: true,  anim: 'snail-walk' },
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
  return e.type === 'snail' || e.type === 'moth';
}

export function clampToLevel(e, level) {
  e.x = clamp(e.x, 0, level.width * TILE - e.w);
}
