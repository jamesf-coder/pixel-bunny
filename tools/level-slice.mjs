#!/usr/bin/env node
// For each entity/tile collision (or a level slice) print the nearby spec
// elements so the authoring intent is easy to see.
//   node tools/level-slice.mjs honey 80 96
import { HANDMADE_LEVEL_SPECS } from '../src/core/levels.handmade.js';

const [id, from = 0, to = 9999] = process.argv.slice(2);
const spec = HANDMADE_LEVEL_SPECS.find((s) => s.id === id);
if (!spec) { console.error('unknown id', id); process.exit(1); }
const a = Number(from), b = Number(to);
const inr = (x) => x >= a && x <= b;
console.log(`${spec.id}  width=${spec.width} surface=${spec.surface} height=${spec.height}`);
console.log('gaps     ', spec.gaps.filter(([s, e]) => inr(s) || inr(e)).map(([s, e]) => `${s}-${e}`).join(' '));
console.log('ledges   ', spec.ledges.filter((l) => inr(l.x) || inr(l.x + l.w)).map((l) => `${l.x}+${l.w}h${l.h}@y${l.y}`).join(' '));
console.log('platforms', spec.platforms.filter((p) => inr(p.x) || inr(p.x + p.w)).map((p) => `${p.x}+${p.w}@y${p.y}`).join(' '));
console.log('spikes   ', spec.spikes.filter((s) => inr(s.x) || inr(s.x + s.w)).map((s) => `${s.x}+${s.w}@y${s.y}`).join(' '));
console.log('ents     ', spec.ents.filter(([, x]) => inr(x)).map(([c, x, y]) => `${c}@${x},${y}`).join(' '));
