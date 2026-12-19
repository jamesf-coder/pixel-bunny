#!/usr/bin/env node
// Run the playtest bot on one handmade level and report the state at the point
// where it stalls (or finishes).
import { HANDMADE_LEVEL_SPECS } from '../src/core/levels.handmade.js';
import { buildRows } from '../src/core/levels.js';
import { parseLevel } from '../src/core/level.js';
import { World } from '../src/core/world.js';
import { runBot } from './playtest.mjs';

const id = process.argv[2];
const spec = HANDMADE_LEVEL_SPECS.find((s) => s.id === id);
if (!spec) { console.error('unknown id', id); process.exit(1); }
const level = parseLevel({ ...spec, rows: buildRows(spec) });
const world = new World(level);
const trail = [];
world.onEvent = (ev) => {
  if (['hurt', 'death', 'respawn'].includes(ev.type)) {
    console.log(`[${ev.type}] cause=${ev.cause} t=${world.time.toFixed(2)} tile=${(world.player.x / 24).toFixed(1)}`);
  }
};
const orig = world.update.bind(world);
world.update = (dt) => {
  orig(dt);
  const p = world.player;
  trail.push(`t=${world.time.toFixed(2)} tx=${(p.x / 24).toFixed(1)} ty=${(p.y / 24).toFixed(1)} vy=${p.vy.toFixed(0)} ground=${p.onGround} in=${world.input.right ? 'R' : '-'}${world.input.jump ? 'J' : '-'}${world.input.super ? 'S' : '-'} hp=${world.hp}`);
  if (trail.length > 400) trail.shift();
};
const res = runBot(world, { maxFrames: 60 * 60 });
console.log('cleared', !!res.cleared, 'tile', (res.x / 24).toFixed(1), 'status', world.status, 'hp', world.hp, 'jumpPower', world.jumpPower);
for (const line of trail.slice(-24)) console.log('  ', line);
