import {
  TILE, TILE_CODE, SOLID, GRAVITY, MAX_FALL, RUN_MAX, RUN_ACCEL, AIR_ACCEL,
  GROUND_FRICTION, AIR_FRICTION, JUMP_VELOCITY, JUMP_CUT, COYOTE_TIME, JUMP_BUFFER,
  STOMP_BOUNCE, STOMP_BOUNCE_HELD, SPRING_VELOCITY, PLAYER_W, PLAYER_H,
  PLAYER_MAX_HP, INVULN_TIME, HURT_TIME, RESPAWN_TIME, VIEW,
  JUMP_POWER_MAX, POWER_JUMP_VELOCITY, SCORE_STOMP, SCORE_CARROT,
} from './constants.js';
import { clamp, approach, rectsOverlap, sign } from './util.js';
import { createEntity, updateEntity, isStompable } from './entities.js';

const isSolidCode = (c) => c === TILE_CODE.GRASS || c === TILE_CODE.DIRT || c === TILE_CODE.STONE;
const CREATURE_TYPES = new Set(['snail', 'hedgehog', 'moth']);

export class World {
  constructor(level, options = {}) {
    this.level = level;
    this.options = options;
    this.onEvent = options.onEvent || null;
    this.events = [];
    this.entities = [];
    this.input = { left: false, right: false, jump: false, super: false };
    this.prevJump = false;
    this.prevSuper = false;
    this.status = 'playing';
    this.time = 0;
    this.score = 0;
    this.hp = PLAYER_MAX_HP;
    this.deaths = 0;
    this.carrots = 0;
    this.jumpPower = 0;
    this.respawnTimer = 0;
    this.camera = { x: 0, y: 0 };
    this.checkpoint = { x: level.spawn.x, y: level.spawn.y, active: false };
    this.frame = 0;
    this.player = {
      x: level.spawn.x, y: level.spawn.y, w: PLAYER_W, h: PLAYER_H,
      vx: 0, vy: 0, onGround: false, facing: 1, coyote: 0, jumpBuffer: 0,
      jumpHeld: false, invuln: 0, hurtT: 0, blink: false, anim: 'idle', animT: 0, riding: null,
      powerJump: false,
    };
    this.reset();
  }

  reset() {
    this.entities = this.level.entities.map((spec) => createEntity({ ...spec }));
    this.carrotsTotal = this.entities.filter((e) => e.type === 'carrot').length;
    this.carrots = 0;
    this.jumpPower = 0;
    this.score = 0;
    this.hp = PLAYER_MAX_HP;
    this.deaths = 0;
    this.time = 0;
    this.status = 'playing';
    this.respawnTimer = 0;
    this.checkpoint = { x: this.level.spawn.x, y: this.level.spawn.y, active: false };
    this.placePlayer(this.checkpoint.x, this.checkpoint.y);
    this.updateCamera(1);
    this.camera.x = clamp(this.camera.x, 0, this.level.width * TILE - VIEW.w);
    return this;
  }

  placePlayer(x, y) {
    this.player.x = x;
    this.player.y = y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.onGround = false;
    this.player.invuln = 1.0;
    this.player.hurtT = 0;
    this.player.blink = false;
    this.player.riding = null;
    this.player.anim = 'idle';
    this.player.animT = 0;
    this.player.powerJump = false;
  }

  tileAt(tx, ty) {
    if (tx < 0 || tx >= this.level.width || ty < 0 || ty >= this.level.height) return TILE_CODE.EMPTY;
    return this.level.codes[ty * this.level.width + tx];
  }

  isSolid(tx, ty) {
    if (tx < 0 || tx >= this.level.width) return true;
    if (ty < 0 || ty >= this.level.height) return false;
    return SOLID.has(this.level.codes[ty * this.level.width + tx]);
  }

  emit(type, data = {}) {
    const ev = { type, ...data, t: this.time };
    this.events.push(ev);
    if (this.events.length > 64) this.events.shift();
    if (this.onEvent) this.onEvent(ev);
  }

  // ---------------------------------------------------------------- input ---
  setInput(partial) {
    Object.assign(this.input, partial);
  }

  press(button) { if (button in this.input) this.input[button] = true; }
  release(button) { if (button in this.input) this.input[button] = false; }
  releaseAll() { this.input.left = this.input.right = this.input.jump = this.input.super = false; }

  // ------------------------------------------------------------- physics ---
  // Horizontal move + solid resolution. Only the leading tile column is
  // inspected, which is safe because one fixed step never exceeds one tile.
  moveX(e, dt) {
    e.blockedX = false;
    e.x += e.vx * dt;
    const ty0 = Math.floor(e.y / TILE);
    const ty1 = Math.floor((e.y + e.h - 0.001) / TILE);
    if (e.vx > 0) {
      const tx = Math.floor((e.x + e.w - 0.001) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) {
        if (this.isSolid(tx, ty)) {
          e.x = tx * TILE - e.w - 0.001;
          e.vx = 0; e.blockedX = true; break;
        }
      }
    } else if (e.vx < 0) {
      const tx = Math.floor(e.x / TILE);
      for (let ty = ty0; ty <= ty1; ty++) {
        if (this.isSolid(tx, ty)) {
          e.x = (tx + 1) * TILE + 0.001;
          e.vx = 0; e.blockedX = true; break;
        }
      }
    }
    if (e.x < 0) { e.x = 0; e.vx = 0; e.blockedX = true; }
  }

  moveY(e, dt) {
    const prevBottom = e.y + e.h;
    e.y += e.vy * dt;
    e.grounded = false;
    const tx0 = Math.floor(e.x / TILE);
    const tx1 = Math.floor((e.x + e.w - 0.001) / TILE);
    if (e.vy >= 0) {
      const ty = Math.floor((e.y + e.h - 0.001) / TILE);
      let landed = false;
      for (let tx = tx0; tx <= tx1; tx++) {
        const code = this.tileAt(tx, ty);
        if (isSolidCode(code)) landed = true;
        else if (code === TILE_CODE.PLATFORM && prevBottom <= ty * TILE + 0.6) landed = true;
      }
      if (landed) {
        e.y = ty * TILE - e.h - 0.001;
        e.vy = 0;
        e.grounded = true;
        e.onGround = true;
        return true;
      }
      e.grounded = false;
      e.onGround = false;
    } else {
      const ty = Math.floor(e.y / TILE);
      for (let tx = tx0; tx <= tx1; tx++) {
        if (isSolidCode(this.tileAt(tx, ty))) {
          e.y = (ty + 1) * TILE + 0.001;
          e.vy = 0; break;
        }
      }
    }
    return false;
  }

  moveEntity(e, dt) {
    this.moveX(e, dt);
    this.moveY(e, dt);
    if (e.grounded) e.onGround = true;
  }

  // --------------------------------------------------------------- update ---
  update(dt) {
    this.frame++;
    if (this.status === 'cleared') {
      // Keep animating the cheer, but freeze the world.
      this.player.animT += dt;
      return;
    }
    if (this.status === 'dead') {
      this.respawnTimer -= dt;
      this.time += dt * 0.25;
      if (this.respawnTimer <= 0) this.respawn();
      return;
    }

    this.time += dt;
    const p = this.player;

    // 1. moving platforms first, so riders inherit this frame's delta
    for (const e of this.entities) if (e.type === 'platform' && !e.dead) updateEntity(e, this, dt);
    if (p.riding && !p.riding.dead) {
      p.x += p.riding.movedX || 0;
      p.y += p.riding.movedY || 0;
      if (!rectsOverlap({ x: p.x, y: p.y, w: p.w, h: p.h + 4 }, p.riding)) p.riding = null;
    }

    this.updatePlayer(dt);

    // 2. creatures / items
    for (const e of this.entities) {
      if (e.type === 'platform' || e.dead) continue;
      updateEntity(e, this, dt);
    }

    this.resolveEntityInteractions(dt);
    this.checkHazards(dt);

    // 3. fell out of the world
    if (p.y > this.level.height * TILE + 120) this.fallOut();

    this.updateCamera(dt);
  }

  updatePlayer(dt) {
    const p = this.player;
    const input = this.input;

    // A power jump stays armed through the frame it lands on, so coming down on
    // a creature still smashes it; it disarms at the start of the next frame.
    if (p.onGround && p.powerJump) p.powerJump = false;

    p.invuln = Math.max(0, p.invuln - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    if (p.invuln <= 0) p.blink = false;
    p.animT += dt;

    // --- horizontal ---
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const accel = p.onGround ? RUN_ACCEL : AIR_ACCEL;
    if (p.hurtT > 0) {
      p.vx = approach(p.vx, 0, GROUND_FRICTION * 0.6 * dt);
    } else if (dir !== 0) {
      p.vx = approach(p.vx, dir * RUN_MAX, accel * dt);
      p.facing = dir;
    } else {
      p.vx = approach(p.vx, 0, (p.onGround ? GROUND_FRICTION : AIR_FRICTION) * dt);
    }

    // --- jump ---
    if (input.jump && !this.prevJump) p.jumpBuffer = JUMP_BUFFER;
    else p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

    p.coyote = p.onGround ? COYOTE_TIME : Math.max(0, p.coyote - dt);
    const grounded = p.onGround || p.coyote > 0;

    // --- super jump: its own button, spends one banked charge ---
    const superPressed = input.super && !this.prevSuper;
    if (superPressed && grounded && p.hurtT <= 0 && this.jumpPower > 0) {
      this.jumpPower -= 1;
      p.vy = POWER_JUMP_VELOCITY;
      p.jumpHeld = false; // never shortened by the release-cut
      p.powerJump = true;
      p.onGround = false;
      p.coyote = 0;
      p.jumpBuffer = 0;
      p.riding = null;
      this.emit('powerjump', { x: p.x + p.w / 2, y: p.y + p.h, power: this.jumpPower });
    } else if (p.jumpBuffer > 0 && grounded && p.hurtT <= 0) {
      p.vy = JUMP_VELOCITY;
      p.onGround = false;
      p.coyote = 0;
      p.jumpBuffer = 0;
      p.jumpHeld = true;
      p.powerJump = false;
      p.riding = null;
      this.emit('jump', { x: p.x + p.w / 2, y: p.y + p.h });
    }

    if (!input.jump && p.jumpHeld && !p.powerJump) {
      p.jumpHeld = false;
      if (p.vy < 0) p.vy *= JUMP_CUT;
    }
    this.prevJump = input.jump;
    this.prevSuper = input.super;

    // --- gravity + move ---
    p.vy = Math.min(p.vy + GRAVITY * dt, MAX_FALL);
    this.moveX(p, dt);
    const wasAir = !p.onGround;
    this.moveY(p, dt);

    if (p.onGround && wasAir) this.emit('land', { x: p.x + p.w / 2, y: p.y + p.h });

    // one-way platforms are not tiles; land on top of moving platforms here
    this.landOnPlatforms();

    // --- animation state ---
    if (p.hurtT > 0) p.anim = 'hurt';
    else if (!p.onGround) p.anim = p.vy < -30 ? 'jump' : 'fall';
    else if (Math.abs(p.vx) > 12) p.anim = 'run';
    else p.anim = 'idle';
  }

  landOnPlatforms() {
    const p = this.player;
    if (p.vy < 0) return;
    const prevFeet = p.y + p.h - p.vy * (1 / 60);
    for (const e of this.entities) {
      if (e.type !== 'platform' || e.dead) continue;
      const overlapX = p.x + p.w > e.x + 1 && p.x < e.x + e.w - 1;
      if (!overlapX) continue;
      const feet = p.y + p.h;
      if (feet >= e.y && feet <= e.y + e.h + 6 && prevFeet <= e.y + 2.5) {
        p.y = e.y - p.h - 0.001;
        p.vy = 0;
        p.onGround = true;
        p.riding = e;
        return;
      }
    }
  }

  resolveEntityInteractions(dt) {
    const p = this.player;
    const prect = { x: p.x, y: p.y, w: p.w, h: p.h };

    for (const e of this.entities) {
      if (e.dead) continue;
      const erect = { x: e.x, y: e.y, w: e.w, h: e.h };

      if (e.type === 'carrot' && rectsOverlap(prect, erect)) {
        e.dead = true;
        this.carrots++;
        this.score += SCORE_CARROT;
        this.emit('collect', { x: e.x + e.w / 2, y: e.y + e.h / 2 });
        continue;
      }

      if (e.type === 'checkpoint' && !e.active && rectsOverlap(prect, erect)) {
        e.active = true;
        this.checkpoint = { x: e.x + e.w / 2 - p.w / 2, y: e.y + e.h - p.h, active: true };
        this.emit('checkpoint', { x: e.x, y: e.y });
        continue;
      }

      if (e.type === 'goal' && !e.reached && rectsOverlap(prect, erect)) {
        e.reached = true;
        this.clearLevel();
        continue;
      }

      if (e.type === 'spring' && rectsOverlap(prect, erect) && p.vy > 40) {
        p.y = e.y - p.h - 0.001;
        p.vy = SPRING_VELOCITY;
        p.onGround = false;
        e.squash = 1;
        this.emit('spring', { x: e.x + e.w / 2, y: e.y });
        continue;
      }

      // A power jump ploughs through everything in its arc: no bounce, no
      // damage, every creature on the way dies.
      if (p.powerJump && CREATURE_TYPES.has(e.type) && rectsOverlap(prect, erect)) {
        e.dead = true;
        e.deadT = 0;
        this.score += SCORE_STOMP;
        if (e.type === 'snail') this.addJumpPower(1, e);
        this.emit('stomp', { x: e.x + e.w / 2, y: e.y + e.h / 2, creature: e.type, cause: 'power' });
        continue;
      }

      if (isStompable(e) || e.type === 'hedgehog') {
        if (!rectsOverlap(prect, erect)) continue;
        const stomping = p.vy > 30 && prect.y + prect.h - p.vy * dt <= e.y + e.h * 0.55;
        if (stomping && isStompable(e)) {
          e.dead = true;
          e.deadT = 0;
          p.y = e.y - p.h - 0.5;
          p.vy = this.input.jump ? STOMP_BOUNCE_HELD : STOMP_BOUNCE;
          p.onGround = false;
          this.score += SCORE_STOMP;
          if (e.type === 'snail') this.addJumpPower(1, e);
          this.emit('stomp', { x: e.x + e.w / 2, y: e.y + e.h / 2, creature: e.type, cause: 'stomp' });
        } else if (p.invuln <= 0) {
          this.damage(1, { cause: e.type, fromX: e.x + e.w / 2 });
        }
      }
    }
  }

  checkHazards(dt) {
    const p = this.player;
    if (p.invuln > 0) return;
    const tx0 = Math.floor(p.x / TILE);
    const tx1 = Math.floor((p.x + p.w - 0.001) / TILE);
    const ty0 = Math.floor(p.y / TILE);
    const ty1 = Math.floor((p.y + p.h - 0.001) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (this.tileAt(tx, ty) === TILE_CODE.SPIKE) {
          const spikeTop = ty * TILE + 10; // spikes only hurt below their tips
          if (p.y + p.h > spikeTop) {
            this.damage(1, { cause: 'spike', fromX: tx * TILE + TILE / 2 });
            return;
          }
        }
      }
    }
  }

  // Bank a charge, capped at JUMP_POWER_MAX. Emits 'charge' so the HUD and audio
  // can react to the counter actually moving.
  addJumpPower(n, at) {
    const before = this.jumpPower;
    this.jumpPower = Math.min(JUMP_POWER_MAX, this.jumpPower + n);
    if (this.jumpPower !== before && at) {
      this.emit('charge', { x: at.x + at.w / 2, y: at.y, power: this.jumpPower });
    }
  }

  damage(amount, opts = {}) {
    const p = this.player;
    if (this.status !== 'playing') return;
    if (p.invuln > 0 && amount < 99) return;

    this.hp -= amount;
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(opts);
      return;
    }
    p.invuln = INVULN_TIME;
    p.hurtT = HURT_TIME;
    p.blink = true;
    p.powerJump = false;
    const away = opts.fromX !== undefined ? sign(p.x + p.w / 2 - opts.fromX) || 1 : -p.facing;
    p.vx = away * 110;
    p.vy = -180;
    p.onGround = false;
    p.riding = null;
    this.emit('hurt', { cause: opts.cause || 'unknown', x: p.x + p.w / 2, y: p.y + p.h / 2 });
  }

  // Falling into a pit costs a heart and puts you back at the last checkpoint,
  // rather than ending the run outright — much kinder on a scroll-and-jump game.
  fallOut() {
    if (this.status !== 'playing') return;
    const p = this.player;
    this.hp -= 1;
    this.emit('hurt', { cause: 'pit', x: p.x + p.w / 2, y: p.y });
    if (this.hp <= 0) {
      this.hp = 0;
      this.die({ cause: 'pit' });
      return;
    }
    this.placePlayer(this.checkpoint.x, this.checkpoint.y);
    this.updateCamera(1);
    this.emit('respawn', { cause: 'pit' });
  }

  die(opts = {}) {
    if (this.status === 'dead') return;
    this.deaths++;
    this.status = 'dead';
    this.respawnTimer = RESPAWN_TIME;
    this.player.vy = -220;
    this.player.vx = 0;
    this.emit('death', { cause: opts.cause || 'unknown', x: this.player.x, y: this.player.y });
  }

  respawn() {
    this.status = 'playing';
    this.hp = PLAYER_MAX_HP;
    this.placePlayer(this.checkpoint.x, this.checkpoint.y);
    this.updateCamera(1);
    this.emit('respawn', {});
  }

  clearLevel() {
    if (this.status === 'cleared') return;
    this.status = 'cleared';
    this.player.anim = 'cheer';
    this.player.animT = 0;
    this.player.vx = 0;
    this.timeBonus = Math.max(0, Math.round((this.level.par || 60) - this.time) * 10);
    this.score += this.timeBonus;
    this.emit('cleared', { timeBonus: this.timeBonus, score: this.score });
  }

  updateCamera(dt) {
    const p = this.player;
    const targetX = p.x + p.w / 2 - VIEW.w * 0.42;
    const targetY = p.y + p.h / 2 - VIEW.h * 0.58;
    const maxX = Math.max(0, this.level.width * TILE - VIEW.w);
    const maxY = Math.max(0, this.level.height * TILE - VIEW.h);
    const t = 1 - Math.exp(-dt * 9);
    this.camera.x += (clamp(targetX, 0, maxX) - this.camera.x) * t;
    this.camera.y += (clamp(targetY, 0, maxY) - this.camera.y) * t;
    if (dt >= 0.5) {
      this.camera.x = clamp(targetX, 0, maxX);
      this.camera.y = clamp(targetY, 0, maxY);
    }
    this.camera.x = clamp(this.camera.x, 0, maxX);
    this.camera.y = clamp(this.camera.y, 0, maxY);
  }

  // ---------------------------------------------------------------- helpers --
  spawn(type, x, y, extra = {}) {
    const spec = { type, x, y, ...extra };
    const e = createEntity(spec);
    this.entities.push(e);
    if (type === 'carrot') this.carrotsTotal++;
    return e;
  }

  killCreatures() {
    let n = 0;
    for (const e of this.entities) {
      if ((e.type === 'snail' || e.type === 'hedgehog' || e.type === 'moth') && !e.dead) { e.dead = true; n++; }
    }
    return n;
  }

  // Deep copy for lookahead / what-if testing. Entities are plain data, so a
  // structured clone is enough; the level is immutable and shared.
  clone() {
    const w = Object.create(World.prototype);
    const data = structuredClone({
      entities: this.entities,
      player: this.player,
      input: this.input,
      prevJump: this.prevJump,
      status: this.status,
      time: this.time,
      score: this.score,
      hp: this.hp,
      deaths: this.deaths,
      carrots: this.carrots,
      carrotsTotal: this.carrotsTotal,
      jumpPower: this.jumpPower,
      respawnTimer: this.respawnTimer,
      camera: this.camera,
      checkpoint: this.checkpoint,
      frame: this.frame,
    });
    Object.assign(w, data);
    w.level = this.level;
    w.options = this.options;
    w.onEvent = null;
    w.events = [];
    w.player.riding = null;
    return w;
  }

  nearest(type) {
    const p = this.player;
    let best = null;
    let bestD = Infinity;
    for (const e of this.entities) {
      if (e.type !== type || e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  snapshot() {
    const p = this.player;
    return {
      status: this.status,
      level: {
        id: this.level.id,
        name: this.level.name,
        width: this.level.width,
        height: this.level.height,
        theme: this.level.theme,
      },
      time: Number(this.time.toFixed(3)),
      frame: this.frame,
      score: this.score,
      hp: this.hp,
      carrots: this.carrots,
      carrotsTotal: this.carrotsTotal,
      jumpPower: this.jumpPower,
      deaths: this.deaths,
      checkpoint: { ...this.checkpoint },
      player: {
        x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)),
        vx: Number(p.vx.toFixed(2)), vy: Number(p.vy.toFixed(2)),
        w: p.w, h: p.h,
        onGround: p.onGround,
        facing: p.facing,
        anim: p.anim,
        powerJump: p.powerJump,
        invuln: Number(p.invuln.toFixed(2)),
        riding: p.riding ? p.riding.type : null,
      },
      camera: { x: Number(this.camera.x.toFixed(1)), y: Number(this.camera.y.toFixed(1)) },
      entities: this.entities.filter((e) => !e.dead || e.type === 'platform').map((e) => ({
        type: e.type,
        x: Number(e.x.toFixed(1)), y: Number(e.y.toFixed(1)),
        w: e.w, h: e.h,
        dir: e.dir || 0,
        active: e.active,
        reached: e.reached,
      })),
      deadEntities: this.entities.filter((e) => e.dead).length,
    };
  }
}
