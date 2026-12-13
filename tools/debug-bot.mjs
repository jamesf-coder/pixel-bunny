#!/usr/bin/env node
// Traces the playtest bot around each damage/death event so level problems are
// visible instead of guessed at.
import { getLevel } from '../src/core/levels.js';
import { World } from '../src/core/world.js';
import { runBot } from './playtest.mjs';

const id = process.argv[2] || 'summit';
const world = new World(getLevel(id));
const trail = [];
world.onEvent = (ev) => {
  if (!['hurt', 'death', 'respawn'].includes(ev.type)) return;
  console.log(`\n[${ev.type}] cause=${ev.cause} t=${world.time.toFixed(2)} x=${world.player.x.toFixed(0)} y=${world.player.y.toFixed(0)} hp=${world.hp} status=${world.status}`);
  for (const t of trail.slice(-36)) console.log('   ', t);
};
const origUpdate = world.update.bind(world);
world.update = (dt) => {
  origUpdate(dt);
  const p = world.player;
  trail.push(`x=${p.x.toFixed(0)} y=${p.y.toFixed(0)} vx=${p.vx.toFixed(0)} vy=${p.vy.toFixed(0)} ground=${p.onGround} inp=${world.input.right ? 'R' : '-'}${world.input.jump ? 'J' : '-'} tx=${(p.x / 24).toFixed(1)}`);
};

const res = runBot(world, { maxFrames: 60 * 120 });
console.log('\nresult:', res);
