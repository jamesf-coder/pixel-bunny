import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, LEVEL_MAPS, getLevel } from '../src/core/levels.js';
import { World } from '../src/core/world.js';
import { TILE, TILE_CODE, SOLID } from '../src/core/constants.js';
import { runBot } from '../tools/playtest.mjs';

const world = (id = 'meadow') => new World(getLevel(id));
const settle = (w, frames = 40) => { for (let i = 0; i < frames; i++) w.update(1 / 60); return w; };

test('three levels parse and carry a spawn + goal', () => {
  assert.equal(LEVELS.length, 3);
  for (const level of LEVELS) {
    assert.ok(level.spawn.x > 0, `${level.id} spawn`);
    assert.ok(level.entities.some((e) => e.type === 'goal'), `${level.id} goal`);
    assert.equal(level.warnings.length, 0, `${level.id} warnings: ${level.warnings}`);
    const goal = level.entities.find((e) => e.type === 'goal');
    assert.ok(goal.x > level.spawn.x, `${level.id} goal is to the right of spawn`);
  }
});

test('no entity is buried inside solid tiles', () => {
  for (const level of LEVELS) {
    const w = new World(level);
    for (const e of w.entities) {
      if (e.type === 'platform' || e.type === 'moth') continue;
      const tx0 = Math.floor(e.x / TILE);
      const tx1 = Math.floor((e.x + e.w - 0.001) / TILE);
      const ty0 = Math.floor(e.y / TILE);
      const ty1 = Math.floor((e.y + e.h - 0.001) / TILE);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const code = level.codes[ty * level.width + tx];
          assert.ok(!SOLID.has(code), `${level.id}: ${e.type} at tile ${tx},${ty} is inside a solid tile`);
        }
      }
    }
  }
});

test('player falls and lands on the ground', () => {
  const w = world();
  const startY = w.player.y;
  settle(w, 60);
  assert.equal(w.player.onGround, true);
  assert.ok(w.player.y > startY, 'player fell');
  assert.ok(Math.abs(w.player.vy) < 1, 'vertical velocity settled');
});

test('jump clears more than two tiles', () => {
  const w = world();
  settle(w, 30);
  const groundY = w.player.y;
  w.press('jump');
  let apex = groundY;
  for (let i = 0; i < 45; i++) {
    w.update(1 / 60);
    apex = Math.min(apex, w.player.y);
  }
  const height = groundY - apex;
  assert.ok(height > TILE * 2, `jump height ${height.toFixed(1)} should exceed 2 tiles`);
  assert.ok(height < TILE * 4, `jump height ${height.toFixed(1)} should not be absurd`);
});

test('horizontal run reaches top speed and stops', () => {
  const w = world();
  settle(w, 20);
  w.press('right');
  settle(w, 45);
  assert.ok(w.player.vx > 100, `vx ${w.player.vx}`);
  w.release('right');
  settle(w, 30);
  assert.ok(Math.abs(w.player.vx) < 1, 'friction stops the bunny');
});

test('stomping a snail kills it and bounces the player', () => {
  const w = world();
  settle(w, 30);
  const p = w.player;
  const snail = w.spawn('snail', p.x + 40, p.y + p.h);
  p.x = snail.x;
  p.y = snail.y - p.h - 12;
  p.vy = 40;
  p.onGround = false;
  const scoreBefore = w.score;
  for (let i = 0; i < 20 && !snail.dead; i++) w.update(1 / 60);
  assert.equal(snail.dead, true, 'snail stomped');
  assert.ok(w.player.vy < 0, 'player bounced upward');
  assert.equal(w.score - scoreBefore, 50);
});

test('hedgehogs damage instead of being stomped', () => {
  const w = world();
  settle(w, 80); // let spawn invulnerability expire
  const p = w.player;
  p.x = 20 * TILE;
  p.y = 8 * TILE;
  w.spawn('hedgehog', p.x + 26, p.y + p.h, { dir: -1 });
  const hp = w.hp;
  w.press('right');
  for (let i = 0; i < 90 && w.hp === hp; i++) w.update(1 / 60);
  assert.ok(w.hp < hp, 'taking damage from the hedgehog');
  assert.ok(w.player.invuln > 0, 'granted invulnerability frames');
});

test('spike tiles hurt', () => {
  const w = world();
  settle(w, 80);
  const p = w.player;
  p.x = 44 * TILE + 4;
  p.y = 9 * TILE + 2;
  const hp = w.hp;
  w.update(1 / 60);
  assert.ok(w.hp < hp, 'spikes hurt');
});

// Two-tile runs are the deliberate difficulty step: an ordinary jump cannot
// span one (48px + body width is more than the ~70px reach), a banked power jump
// sails over it.

test('a plain running jump cannot clear a two-tile spike run', () => {
  const w = world('meadow');
  settle(w, 60);
  const p = w.player;
  p.x = 41 * TILE;
  p.y = 10 * TILE - p.h;
  p.vx = 0;
  p.onGround = true;
  w.press('right');
  let jumped = false;
  for (let i = 0; i < 150 && p.x < 47 * TILE; i++) {
    if (!jumped && p.x > 42.4 * TILE) { w.press('jump'); jumped = true; }
    w.update(1 / 60);
  }
  assert.ok(w.hp < 3, 'an ordinary jump lands in the spikes');
});

test('the super jump spends one charge and launches at spring strength', () => {
  const w = world();
  settle(w, 40);
  w.jumpPower = 2;
  w.press('super');
  w.update(1 / 60);
  assert.equal(w.jumpPower, 1, 'exactly one charge spent');
  assert.ok(w.player.vy < -450, `launched hard (vy=${w.player.vy.toFixed(0)})`);
  assert.equal(w.player.powerJump, true, 'power jump is armed');
});

test('the super jump does nothing without a banked charge', () => {
  const w = world();
  settle(w, 40);
  w.press('super');
  w.update(1 / 60);
  assert.equal(w.jumpPower, 0);
  assert.equal(w.player.onGround, true, 'still standing there');
});

test('the jump button never spends a charge', () => {
  const w = world();
  settle(w, 40);
  w.jumpPower = 3;
  w.press('jump');
  w.update(1 / 60);
  assert.equal(w.jumpPower, 3, 'jump is just a jump');
  assert.ok(w.player.vy < -380, `full ordinary jump (vy=${w.player.vy.toFixed(0)})`);
});

test('the super jump clears a two-tile spike run', () => {
  const w = world('meadow');
  settle(w, 60);
  const p = w.player;
  w.jumpPower = 1;
  p.x = 41 * TILE;
  p.y = 10 * TILE - p.h;
  p.vx = 0;
  p.onGround = true;
  w.press('right');
  let fired = false;
  for (let i = 0; i < 240 && p.x < 48 * TILE; i++) {
    // fire inside the last ~1.5 tiles before the run so the arc lands past it
    if (!fired && p.onGround && 44 * TILE - p.x <= 40) { w.press('super'); fired = true; }
    w.update(1 / 60);
    if (fired) w.release('super');
  }
  assert.equal(w.hp, 3, 'the super jump clears the spikes untouched');
  assert.ok(p.x > 46 * TILE, 'landed past the spikes');
  assert.equal(w.jumpPower, 0, 'the charge was spent');
});

test('stomping a snail banks one jump charge', () => {
  const w = world();
  settle(w, 30);
  const p = w.player;
  const snail = w.spawn('snail', p.x + 40, p.y + p.h);
  p.x = snail.x;
  p.y = snail.y - p.h - 12;
  p.vy = 40;
  p.onGround = false;
  assert.equal(w.jumpPower, 0);
  for (let i = 0; i < 20 && !snail.dead; i++) w.update(1 / 60);
  assert.equal(snail.dead, true);
  assert.equal(w.jumpPower, 1, 'one charge banked');
});

test('jump power is capped at three', () => {
  const w = world();
  w.jumpPower = 3;
  w.addJumpPower(1, null);
  assert.equal(w.jumpPower, 3);
});

test('a power jump kills every creature it touches, without taking damage', () => {
  const w = world();
  settle(w, 60);
  const p = w.player;
  const hog = w.spawn('hedgehog', p.x + 2, p.y + p.h - 15);
  // coming down from a power jump: armed on the way in, still armed on contact
  p.powerJump = true;
  p.onGround = false;
  p.y = hog.y - p.h - 3;
  p.vy = 140;
  const scoreBefore = w.score;
  for (let i = 0; i < 10 && !hog.dead; i++) w.update(1 / 60);
  assert.equal(hog.dead, true, 'the hedgehog is smashed');
  assert.equal(w.score - scoreBefore, 50, 'kill still scores');
  assert.equal(w.hp, 3, 'and the power jump shrugs off the contact');
});

test('without a power jump the same contact hurts', () => {
  const w = world();
  settle(w, 60);
  const p = w.player;
  const hog = w.spawn('hedgehog', p.x + 4, p.y + p.h - 15);
  w.update(1 / 60);
  assert.equal(hog.dead, false, 'the hedgehog survives');
  assert.ok(w.hp < 3, 'and the bunny is hurt');
});

test('no spike run is longer than two tiles', () => {
  for (const level of LEVELS) {
    const rows = LEVEL_MAPS.find((m) => m.spec.id === level.id).rows;
    for (let y = 0; y < rows.length; y++) {
      for (const m of rows[y].matchAll(/\^+/g)) {
        assert.ok(m[0].length <= 2, `${level.id}: ${m[0].length}-tile spike run at x=${m.index},y=${y}`);
      }
    }
  }
});

test('carrots are collected once', () => {
  const w = world();
  const carrot = w.nearest('carrot');
  w.player.x = carrot.x;
  w.player.y = carrot.y;
  const before = w.carrots;
  w.update(1 / 60);
  assert.equal(w.carrots, before + 1);
  assert.ok(w.score >= 10);
  w.update(1 / 60);
  assert.equal(w.carrots, before + 1, 'not double counted');
});

test('checkpoint moves the respawn point and survives death', () => {
  const w = world();
  settle(w, 20);
  const cp = w.entities.find((e) => e.type === 'checkpoint');
  w.player.x = cp.x + 2;
  w.player.y = cp.y + cp.h - w.player.h;
  w.update(1 / 60);
  assert.equal(cp.active, true);
  assert.ok(w.checkpoint.active);
  const respawnX = w.checkpoint.x;

  // fall out of the world: costs a heart, respawns at the checkpoint
  w.player.y = w.level.height * TILE + 400;
  w.update(1 / 60);
  assert.equal(w.status, 'playing');
  assert.equal(w.hp, 2);
  assert.ok(Math.abs(w.player.x - respawnX) < 2, 'respawned at the checkpoint');

  // running out of hearts ends the run
  for (let i = 0; i < 3; i++) {
    w.player.y = w.level.height * TILE + 400;
    w.update(1 / 60);
  }
  assert.equal(w.status, 'dead');
  settle(w, 70);
  assert.equal(w.status, 'playing');
  assert.equal(w.hp, 3);
});

test('moving platforms carry the rider', () => {
  const w = world();
  settle(w, 10);
  const plat = w.entities.find((e) => e.type === 'platform' && e.axis === 'x');
  const p = w.player;
  p.x = plat.x + 10;
  p.y = plat.y - p.h - 1;
  p.vy = 60;
  for (let i = 0; i < 20; i++) w.update(1 / 60);
  assert.equal(p.riding, plat, 'standing on the platform');
  const x0 = p.x;
  const px0 = plat.x;
  settle(w, 45);
  assert.ok(Math.abs(plat.x - px0) > 4, 'platform moved');
  assert.ok(Math.abs(p.x - x0) > 1, 'player was carried');
});

test('one-way platforms are solid from above only', () => {
  const w = world();
  settle(w, 10);
  const p = w.player;
  // tile platform at (22, 8)
  p.x = 22 * TILE + 4;
  p.y = 8 * TILE - p.h - 6;
  p.vy = 40;
  for (let i = 0; i < 30; i++) w.update(1 / 60);
  assert.equal(p.onGround, true);
  assert.ok(Math.abs(p.y + p.h - 8 * TILE) < 1.5, 'landed on the platform');

  // from underneath, a jump passes through it
  p.x = 22 * TILE + 4;
  p.y = 10 * TILE - p.h;
  p.vy = 0;
  settle(w, 4);
  w.press('jump');
  for (let i = 0; i < 10; i++) w.update(1 / 60);
  assert.ok(p.y + p.h < 8 * TILE + 6, 'jumped up through the platform');
});

test('springs launch higher than a jump', () => {
  const w = world();
  settle(w, 30);
  const spring = w.entities.find((e) => e.type === 'spring');
  const p = w.player;
  p.x = spring.x + 2;
  p.y = spring.y - p.h - 4;
  p.vy = 120;
  let minVy = 0;
  for (let i = 0; i < 10; i++) { w.update(1 / 60); minVy = Math.min(minVy, p.vy); }
  assert.ok(minVy < -600, `spring velocity ${minVy}`);
});

test('touching the goal clears the level', () => {
  const w = world();
  const goal = w.entities.find((e) => e.type === 'goal');
  w.player.x = goal.x;
  w.player.y = goal.y + goal.h - w.player.h;
  w.update(1 / 60);
  assert.equal(w.status, 'cleared');
  assert.ok(w.timeBonus >= 0);
  assert.ok(w.score > 0);
});

test('weather particles fall, drift and wrap around the view', async () => {
  const { Weather } = await import('../src/game/weather.js');
  for (const kind of ['rain', 'snow', 'wind']) {
    const w = new Weather(kind, 11);
    assert.ok(w.particles.length > 20, `${kind} has particles`);
    const before = w.particles.map((p) => ({ x: p.x, y: p.y }));
    w.update(0.5);
    const moved = w.particles.some((p, i) => Math.abs(p.x - before[i].x) > 0.5 || Math.abs(p.y - before[i].y) > 0.5);
    assert.ok(moved, `${kind} particles move`);
    // anything that leaves the screen is respawned inside it
    w.update(30);
    for (const p of w.particles) {
      assert.ok(p.x > -60 && p.x < 540 && p.y > -60 && p.y < 300, `${kind} particle stays in view`);
    }
  }
});

test('the bunny cannot leave the level on the left', () => {
  const w = world();
  settle(w, 20);
  w.press('left');
  settle(w, 120);
  assert.ok(w.player.x >= 0);
});

test('simulation is deterministic for identical inputs', () => {
  const run = () => {
    const w = new World(getLevel('meadow'));
    const snapshots = [];
    for (let i = 0; i < 300; i++) {
      w.input.right = i % 90 < 60;
      w.input.jump = i % 45 === 0;
      w.update(1 / 60);
      snapshots.push(JSON.stringify(w.snapshot()));
    }
    return snapshots;
  };
  assert.deepEqual(run(), run());
});

test('the bot can finish every level', () => {
  for (const level of LEVELS) {
    const w = new World(level);
    const res = runBot(w, { maxFrames: 60 * 150 });
    assert.equal(res.cleared, true, `${level.id}: bot stalled at x=${res.x.toFixed(0)} (${w.status})`);
  }
});
