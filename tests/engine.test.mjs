import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, LEVEL_MAPS, getLevel } from '../src/core/levels.js';
import { World } from '../src/core/world.js';
import { TILE, TILE_CODE, SOLID } from '../src/core/constants.js';
import { runBot } from '../tools/playtest.mjs';

const world = (id = 'meadow') => new World(getLevel(id));
const settle = (w, frames = 40) => { for (let i = 0; i < frames; i++) w.update(1 / 60); return w; };

test('every level parses and carries a spawn + goal', () => {
  assert.equal(LEVELS.length, 20);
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
  w.jumpPower = 0;
  w.press('super');
  w.update(1 / 60);
  assert.equal(w.jumpPower, 0);
  assert.equal(w.player.onGround, true, 'still standing there');
});

test('a level starts with one charge banked', () => {
  const w = world();
  assert.equal(w.jumpPower, 1);
});

test('checkpoints refill hearts and bank a charge', () => {
  const w = world();
  settle(w, 30);
  w.hp = 1;
  w.jumpPower = 0;
  const cp = w.entities.find((e) => e.type === 'checkpoint');
  w.player.x = cp.x;
  w.player.y = cp.y + cp.h - w.player.h;
  w.update(1 / 60);
  assert.equal(w.hp, 3, 'hearts restored');
  assert.ok(w.jumpPower >= 1, 'charge banked');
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
  w.jumpPower = 0;
  for (let i = 0; i < 20 && !snail.dead; i++) w.update(1 / 60);
  assert.equal(snail.dead, true);
  assert.equal(w.jumpPower, 1, 'one charge banked');
});

test('stomping any creature banks a charge, not just snails', () => {
  for (const type of ['snail', 'moth', 'bee']) {
    const w = world();
    settle(w, 30);
    const p = w.player;
    const c = w.spawn(type, p.x + 40, p.y + p.h - 26);
    if (type === 'bee') c.speed = 0;            // pin fliers so the drop is deterministic
    if (type === 'moth') { c.range = 0; c.amp = 0; }
    p.x = c.x;
    p.y = c.y - p.h - 12;
    p.vy = 40;
    p.onGround = false;
    w.jumpPower = 0;
    for (let i = 0; i < 20 && !c.dead; i++) w.update(1 / 60);
    assert.equal(c.dead, true, `${type} should be stomped`);
    assert.equal(w.jumpPower, 1, `${type} should bank a charge`);
  }
});

test('a power jump through a hedgehog banks a charge too', () => {
  const w = world();
  settle(w, 60);
  const p = w.player;
  const hog = w.spawn('hedgehog', p.x + 2, p.y + p.h - 15);
  w.jumpPower = 0;
  p.powerJump = true;
  p.onGround = false;
  p.y = hog.y - p.h - 3;
  p.vy = 140;
  for (let i = 0; i < 10 && !hog.dead; i++) w.update(1 / 60);
  assert.equal(hog.dead, true, 'the hedgehog is smashed');
  assert.equal(w.jumpPower, 1, 'and the kill banks a charge');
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

test('pickups inside the combo window double each time, up to 8x', () => {
  const w = world('meadow');
  settle(w, 20);
  const p = w.player;
  const expected = [10, 20, 40, 80, 80]; // 1x, 2x, 4x, 8x, capped at 8x
  let total = 0;
  for (let i = 0; i < expected.length; i++) {
    const c = w.nearest('carrot');
    assert.ok(c, 'a carrot to grab');
    p.x = c.x;
    p.y = c.y;
    const before = w.score;
    w.update(1 / 60);
    total += expected[i];
    assert.equal(w.score, total, `pickup ${i + 1} paid ${expected[i]}`);
    assert.equal(w.score - before, expected[i]);
  }
});

test('the combo lapses after the window and starts again at 1x', () => {
  const w = world('meadow');
  settle(w, 20);
  const p = w.player;
  const c1 = w.nearest('carrot');
  p.x = c1.x;
  p.y = c1.y;
  w.update(1 / 60);
  assert.equal(w.combo, 1);
  // wait out the window on solid ground
  p.x = 6 * TILE;
  p.y = 10 * TILE - p.h;
  for (let i = 0; i < 100; i++) w.update(1 / 60); // 1.67 s
  assert.equal(w.combo, 0, 'chain dropped');
  assert.equal(w.comboTimer, 0);
  const c2 = w.nearest('carrot');
  p.x = c2.x;
  p.y = c2.y;
  const before = w.score;
  w.update(1 / 60);
  assert.equal(w.score - before, 10, 'back to base value');
});

test('kills chain with pickups in the same combo', () => {
  const w = world('meadow');
  settle(w, 30);
  const p = w.player;
  const snail = w.spawn('snail', p.x + 40, p.y + p.h);
  p.x = snail.x;
  p.y = snail.y - p.h - 12;
  p.vy = 40;
  p.onGround = false;
  for (let i = 0; i < 20 && !snail.dead; i++) w.update(1 / 60);
  assert.equal(snail.dead, true);
  assert.equal(w.score, 50, 'kill paid base');
  const c = w.nearest('carrot');
  p.x = c.x;
  p.y = c.y;
  const before = w.score;
  w.update(1 / 60);
  assert.equal(w.score - before, 20, 'carrot doubled by the kill combo');
});

test('a snail facing the player spits slime that costs a heart', () => {
  const w = world('meadow');
  settle(w, 30);
  const p = w.player;
  p.x = 20 * TILE;
  p.y = 8 * TILE;
  const hurts = [];
  w.onEvent = (ev) => { if (ev.type === 'hurt') hurts.push(ev.cause); };
  // dir -1 faces left, i.e. towards the player; parked so only the slime can hit
  const snail = w.spawn('snail', p.x + 70, 10 * TILE - 14, { dir: -1 });
  snail.speed = 0;
  for (const e of w.entities) if (e.type === 'snail' && e !== snail) e.dead = true;
  const hp = w.hp;
  let sawSlime = false;
  for (let i = 0; i < 60 * 6 && w.hp === hp; i++) {
    w.update(1 / 60);
    if (w.entities.some((e) => e.type === 'slime' && !e.dead)) sawSlime = true;
  }
  assert.ok(sawSlime, 'slime was fired');
  assert.ok(w.hp < hp, 'a heart was lost');
  assert.ok(hurts.includes('slime'), `hurt cause was ${hurts.join(',')}`);
});

test('slime flies on a parabola, not a straight line', () => {
  const w = world('meadow');
  settle(w, 30);
  const p = w.player;
  p.x = 20 * TILE;
  p.y = 8 * TILE;
  const snail = w.spawn('snail', p.x + 70, 10 * TILE - 14, { dir: -1 });
  snail.speed = 0;
  for (const e of w.entities) if (e.type === 'snail' && e !== snail) e.dead = true;
  let slime = null;
  for (let i = 0; i < 60 * 6 && !slime; i++) {
    w.update(1 / 60);
    slime = w.entities.find((e) => e.type === 'slime') || null;
  }
  assert.ok(slime, 'slime fired');
  assert.ok(slime.vy < 0, `launched upward (vy=${slime.vy.toFixed(1)})`);
  const y0 = slime.y;
  let peak = y0;
  for (let i = 0; i < 120; i++) {
    w.update(1 / 60);
    peak = Math.min(peak, slime.y);
    if (slime.dead) break;
  }
  assert.ok(peak < y0 - 6, `arcs above its launch point (${(y0 - peak).toFixed(1)}px)`);
  assert.ok(slime.dead || slime.vy > 0, 'and comes back down');
});

test('snails only shoot while they are on screen', () => {
  // 9 tiles is inside the view and inside range; 16 tiles is inside range but
  // off-camera, and must stay silent.
  for (const [tiles, shouldFire] of [[9, true], [16, false]]) {
    const w = world('meadow');
    settle(w, 20);
    const p = w.player;
    p.x = 10 * TILE;
    p.y = 8 * TILE;
    const snail = w.spawn('snail', p.x + tiles * TILE, 10 * TILE - 14, { dir: -1 });
    snail.speed = 0;
    for (const e of w.entities) if (e.type === 'snail' && e !== snail) e.dead = true;
    let fired = false;
    for (let i = 0; i < 60 * 6; i++) {
      w.update(1 / 60);
      if (w.entities.some((e) => e.type === 'slime')) fired = true;
    }
    assert.equal(fired, shouldFire, `at ${tiles} tiles`);
  }
});

test('firing and landing emit events the audio layer listens for', () => {
  const w = world('meadow');
  settle(w, 30);
  const p = w.player;
  p.x = 20 * TILE;
  p.y = 8 * TILE;
  const seen = [];
  w.onEvent = (ev) => { if (ev.type === 'slime' || ev.type === 'splat') seen.push(ev.type); };
  const snail = w.spawn('snail', p.x + 70, 10 * TILE - 14, { dir: -1 });
  snail.speed = 0;
  for (const e of w.entities) if (e.type === 'snail' && e !== snail) e.dead = true;
  for (let i = 0; i < 60 * 8; i++) w.update(1 / 60);
  assert.ok(seen.includes('slime'), 'slime fired event');
  assert.ok(seen.includes('splat'), 'splat landed event');
  assert.ok(seen.indexOf('slime') < seen.indexOf('splat'), 'fired before it landed');
});

test('a landed slime leaves a splat that fades', () => {
  const w = world('meadow');
  settle(w, 30);
  const p = w.player;
  p.x = 20 * TILE;
  p.y = 8 * TILE;
  const snail = w.spawn('snail', p.x + 70, 10 * TILE - 14, { dir: -1 });
  snail.speed = 0;
  for (const e of w.entities) if (e.type === 'snail' && e !== snail) e.dead = true;
  let splat = false;
  for (let i = 0; i < 60 * 8 && !splat; i++) {
    w.update(1 / 60);
    splat = w.entities.some((e) => e.type === 'splat' && !e.dead);
  }
  assert.ok(splat, 'a splat appears where the blob lands');
  for (let i = 0; i < 90; i++) w.update(1 / 60);
  assert.equal(w.entities.some((e) => e.type === 'splat' && !e.dead), false, 'and it fades away');
});

test('a snail facing away does not spit', () => {
  const w = world('meadow');
  settle(w, 30);
  const p = w.player;
  p.x = 20 * TILE;
  p.y = 8 * TILE;
  // dir +1 faces right, away from the player on its left
  const snail = w.spawn('snail', p.x + 70, 10 * TILE - 14, { dir: 1 });
  snail.speed = 0;
  for (const e of w.entities) if (e.type === 'snail' && e !== snail) e.dead = true;
  let fired = false;
  for (let i = 0; i < 60 * 4; i++) {
    w.update(1 / 60);
    // other snails in the level may fire; only ours matters here
    if (w.entities.some((e) => e.type === 'slime' && !e.dead && Math.abs(e.x - snail.x) < 40)) fired = true;
  }
  assert.equal(fired, false, 'no slime from a snail looking the other way');
});

test('a death costs a life and refills hearts', () => {
  const w = world('meadow');
  settle(w, 30);
  assert.equal(w.lives, 3);
  w.player.invuln = 0;
  w.damage(99, { cause: 'test' });
  assert.equal(w.lives, 2, 'life spent');
  for (let i = 0; i < 200 && w.status === 'dead'; i++) w.update(1 / 60);
  assert.equal(w.status, 'playing');
  assert.equal(w.hp, 3, 'hearts restored at the checkpoint');
});

test('lives are a playthrough resource: a level starts with the lives left', () => {
  // A fresh world keeps the usual three lives...
  assert.equal(world('meadow').lives, 3);
  // ...but the Game hands the run's remaining lives to each new level.
  const w = new World(getLevel('meadow'), { lives: 1 });
  assert.equal(w.lives, 1);
  settle(w, 10);
  w.player.invuln = 0;
  w.damage(99, { cause: 'test' });
  assert.equal(w.lives, 0);
  assert.equal(w.status, 'gameover', 'the last life ends the run, even on level one');
  // two lives left means two deaths before game over
  const w2 = new World(getLevel('meadow'), { lives: 2 });
  settle(w2, 10);
  w2.player.invuln = 0;
  w2.damage(99, { cause: 'test' });
  for (let j = 0; j < 200 && w2.status === 'dead'; j++) w2.update(1 / 60);
  assert.equal(w2.status, 'playing');
  assert.equal(w2.lives, 1);
  w2.player.invuln = 0;
  w2.damage(99, { cause: 'test' });
  assert.equal(w2.status, 'gameover');
});

test('three deaths ends the level', () => {
  const w = world('meadow');
  settle(w, 30);
  for (let i = 0; i < 3; i++) {
    w.player.invuln = 0;
    w.damage(99, { cause: 'test' });
    for (let j = 0; j < 200 && w.status === 'dead'; j++) w.update(1 / 60);
  }
  assert.equal(w.status, 'gameover');
  assert.equal(w.lives, 0);
  const x = w.player.x;
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  assert.equal(w.player.x, x, 'the world is frozen on the out-of-lives screen');
});

test('a bee turns up on its timer and pays 200', () => {
  const w = world('meadow');
  w.jumpPower = 1;
  let bee = null;
  for (let i = 0; i < 60 * 30 && !bee; i++) {
    w.update(1 / 60);
    bee = w.entities.find((e) => e.type === 'bee' && !e.dead) || null;
  }
  assert.ok(bee, 'a bee arrived');
  // smack it in mid-air with a power jump
  const p = w.player;
  p.x = bee.x - 4;
  p.y = bee.y - 4;
  p.onGround = false;
  p.powerJump = true;
  const before = w.score;
  w.update(1 / 60);
  assert.equal(bee.dead, true, 'bee killed');
  assert.equal(w.score - before, 200, 'bees pay 200');
});

test('finishing under par pays a speed bonus', () => {
  const w = world('meadow'); // par 60
  const goal = w.entities.find((e) => e.type === 'goal');
  w.time = 10;
  const before = w.score;
  w.player.x = goal.x;
  w.player.y = goal.y;
  w.update(1 / 60);
  assert.equal(w.status, 'cleared');
  assert.equal(w.timeBonus, 500, '(60 - 10) * 10');
  assert.equal(w.score - before, 500);
});

test('every moving platform has a carrot within reach', () => {
  for (const level of LEVELS) {
    const movers = level.entities.filter((e) => e.type === 'platform');
    const carrots = level.entities.filter((e) => e.type === 'carrot');
    for (const m of movers) {
      const near = carrots.some((c) => Math.abs(c.x - m.x) <= 4 * TILE && Math.abs(c.y - m.y) <= 4 * TILE);
      assert.ok(near, `${level.id}: moving platform at ${m.x},${m.y} has no carrot within reach`);
    }
  }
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
