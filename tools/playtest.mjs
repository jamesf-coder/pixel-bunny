#!/usr/bin/env node
// Playtests every level with a bot that uses the engine's own clone() to look
// one jump ahead: at each grounded frame it simulates "jump" and "keep running"
// and picks whichever ends further right without losing a heart.
//
//   node tools/playtest.mjs            # all levels
//   node tools/playtest.mjs grove -v   # one level, verbose
import { LEVELS, getLevel } from '../src/core/levels.js';
import { World } from '../src/core/world.js';
import { TILE } from '../src/core/constants.js';

const HORIZON = 60;      // frames simulated per candidate (1s)
const JUMP_HOLD = 22;    // frames of held jump (covers the full ascent)

// mode 'run' | 'jump' | 'super'. The super jump is its own button: one press
// spends a banked charge and launches immediately.
function rollout(world, mode) {
  const w = world.clone();
  const hp0 = w.hp;
  const deaths0 = w.deaths;
  let hold = mode === 'jump' ? JUMP_HOLD : 0;
  let superTick = mode === 'super' ? 1 : 0;
  let leftGround = !w.player.onGround;
  let landed = false;
  for (let i = 0; i < HORIZON; i++) {
    w.input.right = true;
    w.input.left = false;
    w.input.super = superTick > 0;
    if (superTick > 0) superTick--;
    if (hold > 0) { hold--; w.input.jump = true; } else w.input.jump = false;
    w.update(1 / 60);
    if (w.status === 'cleared') break;
    if (w.hp < hp0 || w.deaths > deaths0 || w.status === 'dead') break;
    if (!w.player.onGround) leftGround = true;
    // Judge the move at the instant it lands: what happens after that is the
    // next decision's problem.
    if (leftGround && w.player.onGround) { landed = true; break; }
  }
  const fell = w.player.y > w.level.height * TILE;
  const bad = w.hp < hp0 || w.deaths > deaths0 || w.status === 'dead' || fell;
  return { x: w.player.x, bad, ground: w.player.onGround, landed, cleared: w.status === 'cleared' };
}

export function runBot(world, { maxFrames = 60 * 200, verbose = false } = {}) {
  let jumpHold = 0;
  let superTick = 0;

  for (let f = 0; f < maxFrames; f++) {
    const p = world.player;
    // The bot only ever runs right, so a hop can carry it past the flag. Walk
    // back to the goal instead of pinning against the level's right wall.
    const goal = world.entities.find((e) => e.type === 'goal');
    const pastGoal = goal && p.x > goal.x + goal.w;

    // Release the super button every frame unless asked for below: it is an
    // edge-triggered input, so leaving it held would swallow the next press.
    world.input.super = false;

    if (pastGoal) {
      world.input.right = false;
      world.input.left = true;
      world.input.jump = false;
    } else if (superTick > 0) {
      superTick--;
      world.input.super = true;
      world.input.right = true;
    } else if (jumpHold > 0) {
      jumpHold--;
      world.input.jump = true;
      world.input.right = true;
    } else {
      world.input.right = true;
      world.input.left = false;
      if (p.onGround) {
        const run = rollout(world, 'run');
        const jump = rollout(world, 'jump');
        let act;
        if (jump.cleared) act = 'jump';
        else if (run.cleared) act = 'run';
        else if (!run.bad || !jump.bad) {
          if (jump.bad) act = 'run';
          else if (run.bad) act = 'jump';
          else act = jump.x > run.x + 6 ? 'jump' : 'run';
        } else if (world.jumpPower > 0 && !rollout(world, 'super').bad) {
          act = 'super'; // only when an ordinary jump cannot make it
        } else {
          act = 'run'; // both bad: wait a frame, the timing may improve
        }
        if (act === 'jump') { world.input.jump = true; jumpHold = JUMP_HOLD; }
        else if (act === 'super') { world.input.super = true; superTick = 1; }
        else world.input.jump = false;
      } else {
        world.input.jump = false;
      }
    }

    world.update(1 / 60);

    if (world.status === 'cleared') {
      return { cleared: true, frames: f, time: world.time, score: world.score, deaths: world.deaths, x: world.player.x };
    }
    if (verbose && f % 180 === 0) {
      console.log(`  f=${f} x=${world.player.x.toFixed(0)} y=${world.player.y.toFixed(0)} hp=${world.hp} deaths=${world.deaths} carrots=${world.carrots}`);
    }
    if (world.deaths > 12) break;
  }

  return { cleared: false, x: world.player.x, deaths: world.deaths, status: world.status };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : null;
  const levels = only ? [getLevel(only)] : LEVELS;
  let allOk = true;
  for (const level of levels) {
    if (!level) { console.error(`no such level: ${only}`); process.exit(2); }
    const world = new World(level);
    const t0 = Date.now();
    const res = runBot(world, { verbose: process.argv.includes('-v') });
    const pct = ((res.x / (level.width * TILE)) * 100).toFixed(0);
    console.log(
      `${res.cleared ? 'PASS' : 'FAIL'} ${level.name.padEnd(18)} ` +
      `x=${res.x.toFixed(0).padStart(5)} (${pct}% of map) deaths=${res.deaths} ` +
      `carrots=${world.carrots}/${world.carrotsTotal} score=${world.score} ` +
      `time=${world.time.toFixed(1)}s  [${Date.now() - t0}ms]`,
    );
    if (!res.cleared) allOk = false;
  }
  process.exit(allOk ? 0 : 1);
}
