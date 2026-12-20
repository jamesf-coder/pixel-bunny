import { TILE, TILE_CODE, VIEW, THEMES, JUMP_POWER_MAX, COMBO_WINDOW, COMBO_MAX, SPLAT_LIFE } from '../core/constants.js';
import { drawText, textWidth } from './font.js';

const TILE_SPRITE = {
  [TILE_CODE.GRASS]: 'tile-grass',
  [TILE_CODE.DIRT]: 'tile-dirt',
  [TILE_CODE.STONE]: 'tile-stone',
  [TILE_CODE.PLATFORM]: 'tile-platform',
  [TILE_CODE.SPIKE]: 'tile-spike',
};

const CREATURE_SPRITE = {
  snail: 'snail-walk',
  bee: 'bee-fly',
  hedgehog: 'hedgehog-walk',
  moth: 'moth-fly',
};

// Top-of-ground tile sprite per theme.ground value.
const GROUND_TOP = {
  grass: 'tile-grass',
  sand: 'tile-sand',
  snow: 'tile-snow',
  stone: 'tile-stone',
};

const PLAYER_SPRITE = {
  idle: 'rabbit-idle',
  run: 'rabbit-run',
  jump: 'rabbit-jump',
  fall: 'rabbit-fall',
  hurt: 'rabbit-hurt',
  cheer: 'rabbit-cheer',
};

function hash(n) {
  let x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

export class Renderer {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.assets = assets;
    this.tints = new Map();
  }

  sprite(name) {
    return this.assets.sprites[name];
  }

  // Draw one frame of a strip animation, anchored at its bottom-left corner.
  drawSprite(name, frame, x, y, opts = {}) {
    const s = this.sprite(name);
    if (!s) return;
    const [cw, ch] = s.cell;
    const f = ((frame % s.frames) + s.frames) % s.frames;
    const scale = opts.scale || 1;
    const ctx = this.ctx;
    ctx.save();
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    if (opts.flip) {
      ctx.translate(Math.round(x) + cw * scale, Math.round(y));
      ctx.scale(-1, 1);
    } else {
      ctx.translate(Math.round(x), Math.round(y));
    }
    ctx.drawImage(s.image, f * cw, 0, cw, ch, 0, 0, cw * scale, ch * scale);
    ctx.restore();
  }

  drawAnim(name, animT, x, y, opts = {}) {
    const s = this.sprite(name);
    if (!s) return;
    const frame = Math.floor(animT * s.fps) % s.frames;
    this.drawSprite(name, frame, x, y, opts);
  }

  tinted(name, color) {
    const key = `${name}|${color}`;
    if (this.tints.has(key)) return this.tints.get(key);
    const s = this.sprite(name);
    if (!s) return null;
    const [cw, ch] = s.cell;
    const c = document.createElement('canvas');
    c.width = s.image.width;
    c.height = ch;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(s.image, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, ch);
    const out = { image: c, cell: [cw, ch], frames: s.frames, fps: s.fps };
    this.tints.set(key, out);
    return out;
  }

  // ------------------------------------------------------------ background --
  background(world) {
    const ctx = this.ctx;
    const theme = THEMES[world.level.theme] || THEMES.meadow;
    const cam = world.camera;
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    grad.addColorStop(0, theme.skyTop);
    grad.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);

    if (theme.caves) this.caveBackdrop(world, theme);
    else this.meadowBackdrop(world, theme);
    if (theme.water) this.waterBand(world, theme);
    if (theme.cloudSea) this.cloudSea(world);

    // atmospheric depth: a soft haze over the lower third so pits read as holes
    // rather than as more sky
    const haze = ctx.createLinearGradient(0, VIEW.h * 0.5, 0, VIEW.h);
    haze.addColorStop(0, 'rgba(70,90,130,0)');
    haze.addColorStop(1, theme.caves ? 'rgba(10,6,20,0.5)' : 'rgba(70,90,130,0.3)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, VIEW.h * 0.5, VIEW.w, VIEW.h * 0.5);
  }

  // Twinkling stars for the night themes.
  stars(world) {
    const ctx = this.ctx;
    const t = world.time || 0;
    for (let i = 0; i < 70; i++) {
      const x = Math.round(hash(i * 5.3 + 1) * VIEW.w);
      const y = Math.round(hash(i * 9.1 + 2) * VIEW.h * 0.62);
      const tw = 0.45 + 0.55 * Math.sin(t * (1.2 + hash(i) * 1.6) + i * 1.7);
      ctx.globalAlpha = Math.max(0.15, tw);
      ctx.fillStyle = i % 9 === 0 ? '#bde0fe' : '#f7f0e8';
      ctx.fillRect(x, y, i % 11 === 0 ? 2 : 1, i % 11 === 0 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
  }

  rainbow(world) {
    const ctx = this.ctx;
    const cols = ['#ffb6c9', '#f4903f', '#ffd166', '#b6ecab', '#4ecdc4', '#5b8dd9', '#b18cf0'];
    const cx = VIEW.w * 0.42 - world.camera.x * 0.04;
    const cy = VIEW.h + 60;
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 11;
    cols.forEach((c, i) => {
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.arc(cx, cy, 250 - i * 11, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Water showing through pits (pond / marsh / pier themes).
  waterBand(world, theme) {
    const ctx = this.ctx;
    const level = world.level;
    const cam = world.camera;
    const top = (level.surface !== undefined ? level.surface : level.height - 2) * TILE + 8 - cam.y;
    if (top > VIEW.h) return;
    const g = ctx.createLinearGradient(0, top, 0, VIEW.h);
    g.addColorStop(0, theme.water);
    g.addColorStop(1, 'rgba(20, 30, 70, 0.85)');
    ctx.fillStyle = g;
    ctx.fillRect(0, Math.round(top), VIEW.w, VIEW.h - top);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    const t = world.time || 0;
    for (let i = 0; i < 14; i++) {
      const rx = ((i * 53 + t * 16 * (0.7 + (i % 3) * 0.3)) % (VIEW.w + 40)) - 20;
      const ry = top + 5 + (i % 5) * 9;
      const stretch = Math.sin(t * 2 + i) * 4;
      ctx.fillRect(Math.round(rx + stretch), Math.round(ry), 10 + (i % 3) * 4, 1);
    }
  }

  // Rolling cloud tops below a sky-high level: two parallax layers of puffs
  // tucked just under the ground line so they show through every pit.
  cloudSea(world) {
    const ctx = this.ctx;
    const level = world.level;
    const cam = world.camera;
    const top = (level.surface !== undefined ? level.surface : level.height - 2) * TILE + 14 - cam.y;
    if (top > VIEW.h + 40) return;
    ctx.save();
    for (let layer = 0; layer < 2; layer++) {
      const par = 0.3 + layer * 0.25;
      ctx.fillStyle = layer === 0 ? 'rgba(214, 233, 255, 0.95)' : 'rgba(255, 255, 255, 0.95)';
      const span = VIEW.w + 200;
      for (let i = 0; i < 9; i++) {
        const x = (((i * 97 + layer * 41 - cam.x * par) % span) + span) % span - 100;
        const y = top + 6 + layer * 10 + (1 - par) * 20 + hash(i * 3.3 + layer) * 18;
        ctx.beginPath();
        ctx.arc(x, y, 26, 0, Math.PI * 2);
        ctx.arc(x + 24, y + 6, 19, 0, Math.PI * 2);
        ctx.arc(x - 24, y + 7, 18, 0, Math.PI * 2);
        ctx.arc(x + 6, y - 12, 17, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  meadowBackdrop(world, theme) {
    const ctx = this.ctx;
    const cam = world.camera;

    if (theme.stars) this.stars(world);
    if (theme.rainbow) this.rainbow(world);

    // sun, or a cratered moon for the night themes
    const sunX = VIEW.w * 0.76 - cam.x * 0.03;
    const sunY = 44 - cam.y * 0.03;
    if (theme.moon) {
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#f7f0e8';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ded6e8';
      ctx.beginPath();
      ctx.arc(sunX - 6, sunY - 5, 4, 0, Math.PI * 2);
      ctx.arc(sunX + 7, sunY + 4, 3, 0, Math.PI * 2);
      ctx.arc(sunX + 1, sunY + 9, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = theme.sun || (world.level.theme === 'sunset' ? '#ffd166' : '#ffffff');
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // far hills
    const hill = this.tinted('prop-hill', theme.far);
    if (hill) {
      const spacing = 208;
      const start = Math.floor((cam.x * 0.28) / spacing) - 1;
      for (let i = start; i < start + 5; i++) {
        const wx = i * spacing + hash(i) * 40;
        const sx = wx - cam.x * 0.28;
        const sy = VIEW.h - 96 - hash(i + 11) * 26 - cam.y * 0.1;
        this.drawStripImage(hill, sx, sy, hash(i + 3) > 0.5);
      }
    }

    // clouds
    const cloud = theme.clouds === false ? null : this.sprite('prop-cloud');
    if (cloud) {
      const spacing = 172;
      const start = Math.floor((cam.x * 0.13) / spacing) - 1;
      for (let i = start; i < start + 6; i++) {
        const wx = i * spacing + hash(i + 7) * 70;
        const sx = wx - cam.x * 0.13;
        const sy = 18 + hash(i + 21) * 62 - cam.y * 0.06;
        const scale = hash(i + 31) > 0.55 ? 1 : 1;
        ctx.globalAlpha = 0.9;
        this.drawSprite('prop-cloud', 0, sx, sy, { scale, alpha: 1 });
        ctx.globalAlpha = 1;
      }
    }
  }

  drawStripImage(s, x, y, flip) {
    const ctx = this.ctx;
    ctx.save();
    if (flip) {
      ctx.translate(Math.round(x) + s.cell[0], Math.round(y));
      ctx.scale(-1, 1);
    } else {
      ctx.translate(Math.round(x), Math.round(y));
    }
    ctx.drawImage(s.image, 0, 0, s.cell[0], s.cell[1], 0, 0, s.cell[0], s.cell[1]);
    ctx.restore();
  }

  caveBackdrop(world, theme = {}) {
    const ctx = this.ctx;
    const cam = world.camera;
    const farCol = theme.far || '#2f2743';
    const glowCol = theme.glow || '#4ecdc4';
    // far stalactites / pillars
    const spacing = 96;
    const start = Math.floor((cam.x * 0.35) / spacing) - 1;
    for (let i = start; i < start + 8; i++) {
      const sx = i * spacing - cam.x * 0.35;
      const h = 40 + hash(i) * 70;
      ctx.fillStyle = farCol;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + 26, 0);
      ctx.lineTo(sx + 13, h);
      ctx.closePath();
      ctx.fill();
      // floor pillars
      const h2 = 30 + hash(i + 5) * 50;
      ctx.beginPath();
      ctx.moveTo(sx + 40, VIEW.h - cam.y * 0.2);
      ctx.lineTo(sx + 72, VIEW.h - cam.y * 0.2);
      ctx.lineTo(sx + 56, VIEW.h - h2 - cam.y * 0.2);
      ctx.closePath();
      ctx.fill();
      // glow
      ctx.fillStyle = glowCol;
      ctx.globalAlpha = 0.55;
      ctx.fillRect(Math.round(sx + 30), Math.round(60 + hash(i + 9) * 120), 2, 2);
      ctx.fillRect(Math.round(sx + 10), Math.round(90 + hash(i + 17) * 130), 1, 1);
      ctx.globalAlpha = 1;
    }
  }

  // ----------------------------------------------------------------- tiles --
  drawTiles(world) {
    const ctx = this.ctx;
    const level = world.level;
    const cam = world.camera;
    const tx0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
    const ty0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
    const tx1 = Math.min(level.width - 1, Math.ceil((cam.x + VIEW.w) / TILE));
    const ty1 = Math.min(level.height - 1, Math.ceil((cam.y + VIEW.h) / TILE));

    const theme = THEMES[level.theme] || THEMES.meadow;
    const topTile = GROUND_TOP[theme.ground] || 'tile-grass';
    const stoneGround = theme.ground === 'stone';
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const code = level.codes[ty * level.width + tx];
        if (code === TILE_CODE.EMPTY) continue;
        let name = TILE_SPRITE[code];
        if (code === TILE_CODE.GRASS || code === TILE_CODE.DIRT) {
          if (stoneGround) {
            name = 'tile-stone';
          } else if (code === TILE_CODE.GRASS) {
            const above = world.tileAt(tx, ty - 1);
            name = (above === TILE_CODE.GRASS || above === TILE_CODE.DIRT || above === TILE_CODE.STONE) ? 'tile-dirt' : topTile;
          }
        }
        const dx = tx * TILE - cam.x;
        const dy = ty * TILE - cam.y;
        if (dx < -TILE || dx > VIEW.w || dy < -TILE || dy > VIEW.h) continue;
        this.drawSprite(name, 0, dx, dy);
      }
    }
  }

  // -------------------------------------------------------------- entities --
  drawEntities(world) {
    const cam = world.camera;
    for (const e of world.entities) {
      if (e.dead) continue;
      const sx = e.x - cam.x;
      const sy = e.y - cam.y;
      if (sx < -80 || sx > VIEW.w + 80 || sy < -100 || sy > VIEW.h + 100) continue;

      if (e.type === 'splat') {
        const s = this.sprite('slime-splat');
        const progress = 1 - Math.max(0, e.life ?? SPLAT_LIFE) / SPLAT_LIFE;
        const frame = Math.min(s.frames - 1, Math.floor(progress * s.frames));
        this.drawSprite('slime-splat', frame, sx + e.w / 2 - s.cell[0] / 2, sy + e.h - s.cell[1]);
        continue;
      }
      if (e.type === 'slime') {
        const s = this.sprite('slime-shot');
        const frame = Math.floor(e.t * s.fps) % s.frames;
        this.drawSprite('slime-shot', frame, sx + e.w / 2 - s.cell[0] / 2, sy + e.h / 2 - s.cell[1] / 2);
        continue;
      }
      if (e.type === 'carrot') {
        const bob = Math.sin(e.t * 3) * 1.5;
        const s = this.sprite('item-carrot');
        this.drawSprite('item-carrot', 0, e.x + e.w / 2 - s.cell[0] / 2 - cam.x, e.y + e.h - s.cell[1] - cam.y + bob);
        continue;
      }
      if (e.type === 'checkpoint') {
        this.drawSprite('prop-checkpoint', e.active ? 1 : 0, sx + e.w / 2 - 12, sy + e.h - 32);
        continue;
      }
      if (e.type === 'goal') {
        // Charlotte waits at the end of every level; touching her finishes it.
        const s = this.sprite('charlotte-idle');
        const frame = Math.floor(e.t * s.fps) % s.frames;
        this.drawSprite('charlotte-idle', frame, sx + e.w / 2 - s.cell[0] / 2, sy + e.h - s.cell[1]);
        continue;
      }
      if (e.type === 'spring') {
        const squash = e.squash || 0;
        this.drawSprite('prop-spring', 0, sx - 1, sy + e.h - 16 + squash * 4);
        continue;
      }
      if (e.type === 'platform') {
        this.drawSprite('tile-platform', 0, sx, sy);
        this.drawSprite('tile-platform', 0, sx + TILE, sy);
        continue;
      }
      const name = CREATURE_SPRITE[e.type];
      if (name) {
        const s = this.sprite(name);
        const frame = Math.floor(e.animT * s.fps) % s.frames;
        this.drawSprite(name, frame, sx + e.w / 2 - s.cell[0] / 2, sy + e.h - s.cell[1], {
          flip: e.facing > 0,
        });
      }
    }
  }

  // Floating score popups: rise ~26px and fade over their last third.
  drawFloaters(floaters, world) {
    if (!floaters || !floaters.length) return;
    const ctx = this.ctx;
    const cam = world.camera;
    for (const f of floaters) {
      const age = world.time - f.t0;
      if (age < 0 || age > 1) continue;
      const rise = age * 26;
      const alpha = age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1;
      const x = Math.round(f.x - cam.x - textWidth(f.text) / 2);
      const y = Math.round(f.y - cam.y - 10 - rise);
      ctx.globalAlpha = Math.max(0, alpha);
      drawText(ctx, f.text, x + 1, y + 1, { scale: 1, color: '#241b2f' });
      drawText(ctx, f.text, x, y, { scale: 1, color: f.color || '#ffd166' });
      ctx.globalAlpha = 1;
    }
  }

  // Super-jump sparks and puffs, drawn in world space behind the bunny.
  drawSuperFx(fx, world) {
    if (!fx || !fx.length) return;
    const ctx = this.ctx;
    const cam = world.camera;
    for (const f of fx) {
      const a = Math.max(0, f.life / f.max);
      const x = Math.round(f.x - cam.x);
      const y = Math.round(f.y - cam.y);
      if (f.kind === 'ring') {
        ctx.globalAlpha = a * 0.9;
        ctx.strokeStyle = '#fff6d8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, f.r), 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'puff') {
        ctx.globalAlpha = a * 0.45;
        ctx.fillStyle = '#fff1c9';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, f.r), 0, Math.PI * 2);
        ctx.fill();
      } else if (f.kind === 'streak') {
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = '#fff6d8';
        ctx.fillRect(x, y, 2, Math.round(f.len));
      } else if (f.kind === 'ghost') {
        const g = this.tinted(PLAYER_SPRITE[f.anim] || 'rabbit-idle', '#ffd166');
        if (g) {
          const gw = g.cell[0], gh = g.cell[1];
          const frame = Math.floor(f.animT * g.fps) % g.frames;
          ctx.globalAlpha = a * 0.4;
          ctx.save();
          ctx.translate(Math.round(f.x - cam.x), Math.round(f.y - cam.y));
          if (f.flip) ctx.scale(-1, 1);
          ctx.drawImage(g.image, frame * gw, 0, gw, gh, -gw / 2, -gh, gw, gh);
          ctx.restore();
        }
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = a > 0.55 ? '#fff6d8' : '#ffd166';
        ctx.fillRect(x, y, f.size, f.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Golden aura + rising speed lines that follow the bunny through a super jump.
  drawSuperAura(world) {
    const p = world.player;
    const ctx = this.ctx;
    const cam = world.camera;
    const t = world.time || 0;
    const cx = p.x + p.w / 2 - cam.x;
    const cy = p.y + p.h / 2 - cam.y;
    const pulse = 0.84 + 0.16 * Math.sin(t * 38);
    const rad = 30 * pulse;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad);
    g.addColorStop(0, 'rgba(255, 250, 230, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 196, 70, 0.5)');
    g.addColorStop(1, 'rgba(255, 180, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 250, 230, 0.9)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const ox = (i % 2 ? 1 : -1) * (12 + Math.floor(i / 2) * 5) + Math.sin(t * 44 + i) * 1.5;
      const y0 = cy + 16 - ((t * 300 + i * 19) % 34);
      ctx.beginPath();
      ctx.moveTo(Math.round(cx + ox) + 0.5, Math.round(y0) + 0.5);
      ctx.lineTo(Math.round(cx + ox) + 0.5, Math.round(y0 + 10) + 0.5);
      ctx.stroke();
    }
  }

  drawPlayer(world, fx) {
    this.drawSuperFx(fx, world);
    const p = world.player;
    if (p.powerJump) this.drawSuperAura(world);
    if (p.blink && p.invuln > 0 && Math.floor(p.invuln * 22) % 2 === 0) return;
    const name = PLAYER_SPRITE[p.anim] || 'rabbit-idle';
    const s = this.sprite(name);
    const frame = Math.floor(p.animT * s.fps) % s.frames;
    const x = p.x + p.w / 2 - s.cell[0] / 2 - world.camera.x;
    const y = p.y + p.h - s.cell[1] - world.camera.y;
    this.drawSprite(name, frame, x, y, { flip: p.facing < 0 });
  }

  drawWorld(world, fx) {
    this.background(world);
    this.drawTiles(world);
    this.drawDecor(world);
    this.drawEntities(world);
    this.drawPlayer(world, fx);
    this.drawAmbient(world);
  }

  // Bushes and grass tufts sprinkled on open ground, placed deterministically
  // from the tile coordinate. Decor depends on the tile map alone: nothing about
  // live entities may gate it, or pickups and creatures erase grass around
  // themselves. Props draw on top of decor, so nothing gets hidden either.
  // Theme props scattered on open ground: tufts and bushes in the meadow, reeds
  // by the pond, mushrooms, crystals, cacti and so on. Placement is a pure hash
  // of the tile column, so it never changes as the world runs.
  drawDecor(world) {
    const level = world.level;
    const theme = THEMES[level.theme] || THEMES.meadow;
    const props = theme.props;
    if (!props || !props.length) return;
    const density = theme.decorDensity ?? 0.42;
    const onStone = !!theme.stone;
    const cam = world.camera;
    const tx0 = Math.floor(cam.x / TILE) - 2;
    const tx1 = Math.ceil((cam.x + VIEW.w) / TILE) + 2;

    for (let tx = Math.max(0, tx0); tx <= Math.min(level.width - 1, tx1); tx++) {
      for (let ty = 0; ty < level.height; ty++) {
        const code = level.codes[ty * level.width + tx];
        const top = code === TILE_CODE.GRASS || (onStone && (code === TILE_CODE.STONE || code === TILE_CODE.PLATFORM));
        if (!top) continue;
        if (world.tileAt(tx, ty - 1) !== TILE_CODE.EMPTY) continue;

        const seat = hash(tx * 13.7 + level.width);
        if (seat > density) break;
        const idx = Math.min(props.length - 1, Math.floor((seat / density) * props.length));
        const prop = props[idx];
        const s = this.sprite(prop);
        if (!s) break;
        const frame = prop === 'prop-tuft' ? (seat < density * 0.55 ? 0 : 1) : (seat * 7.3 | 0) % s.frames;
        const x = tx * TILE - cam.x + (hash(tx * 3.1) - 0.5) * 10;
        const y = ty * TILE - cam.y;
        this.drawSprite(prop, frame, Math.round(x - s.cell[0] / 2), Math.round(y - s.cell[1] + 1));
        break;
      }
    }
  }

  // Drifting ambient particles per theme (cosmetic, screen space).
  drawAmbient(world) {
    const theme = THEMES[world.level.theme] || THEMES.meadow;
    const kind = theme.ambient;
    if (!kind) return;
    const ctx = this.ctx;
    const t = world.time || 0;
    const tint = theme.ambientTint || '#ffffff';
    const W = VIEW.w, H = VIEW.h;

    if (kind === 'petals' || kind === 'leaves' || kind === 'snow') {
      const n = kind === 'snow' ? 40 : 24;
      for (let i = 0; i < n; i++) {
        const fall = (kind === 'snow' ? 14 : 20) + hash(i * 2.3) * 18;
        const drift = kind === 'leaves' ? -12 : 7 + hash(i + 5) * 8;
        const sway = Math.sin(t * (0.7 + hash(i + 7) * 0.9) + i * 2.1) * (kind === 'snow' ? 5 : 13);
        const x = (((hash(i * 3.1) * W + t * drift + sway) % W) + W) % W;
        const y = (((hash(i * 7.7) * H + t * fall) % (H + 10)) + H + 10) % (H + 10) - 6;
        ctx.globalAlpha = kind === 'snow' ? 0.85 : 0.8;
        ctx.fillStyle = tint;
        const s = kind === 'snow' ? 1 : 2;
        ctx.fillRect(Math.round(x), Math.round(y), s, s);
      }
      ctx.globalAlpha = 1;
      return;
    }

    if (kind === 'fireflies' || kind === 'spores' || kind === 'pollen' || kind === 'dust' || kind === 'sparkle') {
      const n = kind === 'fireflies' ? 18 : kind === 'dust' ? 26 : 22;
      const slow = kind === 'dust' ? 6 : 10;
      for (let i = 0; i < n; i++) {
        const bx = hash(i * 4.7) * W + Math.sin(t * (0.4 + hash(i) * 0.5) + i) * 22;
        const by = H - ((hash(i * 8.3) * H + t * (kind === 'spores' ? -slow : kind === 'dust' ? 3 : slow)) % H);
        const pulse = kind === 'sparkle'
          ? Math.max(0, Math.sin(t * (1.5 + hash(i) * 2) + i * 1.3)) ** 3
          : 0.45 + 0.55 * Math.sin(t * (1.1 + hash(i + 2) * 1.4) + i * 2.3) ** 2;
        if (pulse <= 0.05) continue;
        ctx.globalAlpha = pulse;
        ctx.fillStyle = tint;
        const s = kind === 'fireflies' || kind === 'pollen' ? 2 : 1;
        ctx.fillRect(Math.round(((bx % W) + W) % W), Math.round(((by % H) + H) % H), s, s);
      }
      ctx.globalAlpha = 1;
      return;
    }

    if (kind === 'dragonfly') {
      for (let i = 0; i < 6; i++) {
        const x = ((hash(i * 5.1) * W + t * (9 + hash(i) * 7) * (i % 2 ? 1 : -1)) % W + W) % W;
        const y = 60 + hash(i * 3.9) * (H - 130) + Math.sin(t * 1.7 + i) * 14;
        const flap = Math.sin(t * 22 + i * 1.9) > 0 ? 1 : 2;
        ctx.fillStyle = tint;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(Math.round(x) - flap, Math.round(y), flap + 1, 1);
        ctx.fillRect(Math.round(x) + 1, Math.round(y), flap + 1, 1);
        ctx.fillRect(Math.round(x), Math.round(y) + 1, 2, 1);
        ctx.globalAlpha = 1;
      }
      return;
    }

    if (kind === 'shootingstars') {
      const phase = (t % 3.2) / 3.2;
      const slot = Math.floor(t / 3.2);
      if (phase < 0.22) {
        const p = phase / 0.22;
        const sx = (0.15 + hash(slot * 2.7) * 0.7) * W;
        const sy = (0.08 + hash(slot * 1.3) * 0.22) * H;
        const x = sx + p * 90, y = sy + p * 46;
        ctx.strokeStyle = tint;
        ctx.globalAlpha = 0.9 * (1 - p * 0.6);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(x), Math.round(y));
        ctx.lineTo(Math.round(x - 14), Math.round(y - 7));
        ctx.stroke();
        ctx.fillStyle = tint;
        ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
        ctx.globalAlpha = 1;
      }
    }
  }

  // ------------------------------------------------------------------- hud --
  drawHud(world, info = {}) {
    const ctx = this.ctx;
    const heart = this.sprite('ui-heart');
    const maxHp = info.maxHp || 3;
    for (let i = 0; i < maxHp; i++) {
      this.drawSprite('ui-heart', i < world.hp ? 0 : 1, 6 + i * (heart.cell[0] + 2), 6);
    }
    // jump power: one pip per banked charge
    for (let i = 0; i < JUMP_POWER_MAX; i++) {
      const px = 6 + i * 9;
      const py = 44;
      ctx.fillStyle = '#241b2f';
      ctx.fillRect(px - 1, py - 1, 8, 8);
      ctx.fillStyle = i < (world.jumpPower || 0) ? '#ffd166' : '#3b2d4a';
      ctx.fillRect(px, py, 6, 6);
    }

    // carrot counter
    this.drawSprite('item-carrot', 0, 6, 26);
    drawText(ctx, `${world.carrots}/${world.carrotsTotal}`, 26, 30, { scale: 1 });

    const score = String(world.score).padStart(5, '0');
    drawText(ctx, score, VIEW.w - 6 - textWidth(score), 8, { scale: 1 });

    // level number, centred along the top
    const lvNum = (info.levelIndex !== undefined ? info.levelIndex + 1 : 1);
    const levelLabel = `LEVEL ${lvNum} / ${info.levelTotal || 1}`;
    drawText(ctx, levelLabel, Math.round((VIEW.w - textWidth(levelLabel)) / 2), 8, { scale: 1, color: '#f7f0e8' });

    // lives left this level, beside the hearts
    const livesLabel = `LIVES ${world.lives ?? 3}`;
    drawText(ctx, livesLabel, 62, 9, { scale: 1, color: '#ded6e8' });

    // Combo meter: the multiplier and the time left to chain the next pickup.
    if ((world.combo || 0) > 1) {
      const mult = Math.min(COMBO_MAX, 2 ** (world.combo - 1));
      const label = `x${mult}`;
      drawText(ctx, label, VIEW.w - 6 - textWidth(label), 32, { scale: 1, color: '#ffd166' });
      const frac = Math.max(0, Math.min(1, (world.comboTimer || 0) / COMBO_WINDOW));
      ctx.fillStyle = '#3b2d4a';
      ctx.fillRect(VIEW.w - 36, 40, 30, 3);
      ctx.fillStyle = frac > 0.35 ? '#ffd166' : '#f4903f';
      ctx.fillRect(VIEW.w - 36, 40, Math.round(30 * frac), 3);
    }
  }

  // -------------------------------------------------------------- overlays --
  dim(alpha = 0.55, color = '#241b2f') {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.globalAlpha = 1;
  }

  centerText(str, y, opts = {}) {
    const scale = opts.scale || 1;
    const x = (VIEW.w - textWidth(str, scale)) / 2;
    drawText(this.ctx, str, Math.round(x), y, opts);
  }

  centerTextAt(str, cx, y, opts = {}) {
    const scale = opts.scale || 1;
    drawText(this.ctx, str, Math.round(cx - textWidth(str, scale) / 2), y, opts);
  }

  // Title-screen leaderboard panel. `opts.highlight` is the entry the player
  // just posted; its row glows for a few seconds after the run ends.
  drawLeaderboard(entries, opts = {}) {
    const ctx = this.ctx;
    const x = opts.x ?? 272;
    const y = opts.y ?? 50;
    const w = opts.w ?? 196;
    const h = opts.h ?? 170;
    const rows = opts.rows ?? 8;
    ctx.fillStyle = 'rgba(36, 27, 47, 0.62)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(247, 240, 232, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    drawText(ctx, 'TOP SCORES', Math.round(x + (w - textWidth('TOP SCORES')) / 2), y + 8, { color: '#ffd166' });
    const sub = opts.source === 'global' ? 'GLOBAL' : 'THIS DEVICE';
    drawText(ctx, sub, Math.round(x + (w - textWidth(sub)) / 2), y + 21, { color: '#8f84a6' });
    if (!entries || !entries.length) {
      const a = 'NO SCORES YET';
      const b = 'BE THE FIRST!';
      drawText(ctx, a, Math.round(x + (w - textWidth(a)) / 2), y + 78, { color: '#b6ecab' });
      drawText(ctx, b, Math.round(x + (w - textWidth(b)) / 2), y + 94, { color: '#ded6e8' });
      return;
    }
    const hl = opts.highlight;
    const flash = hl && opts.now !== undefined && opts.now - hl.t0 < 8;
    for (let i = 0; i < Math.min(rows, entries.length); i++) {
      const e = entries[i];
      const ry = y + 40 + i * 15;
      const lit = flash && e.name.toLowerCase() === String(hl.name).toLowerCase() && e.score === hl.score;
      if (lit) {
        ctx.fillStyle = 'rgba(255, 209, 102, 0.22)';
        ctx.fillRect(x + 4, ry - 3, w - 8, 13);
      }
      drawText(ctx, String(i + 1), x + 8, ry, { color: lit ? '#ffd166' : '#b18cf0' });
      drawText(ctx, e.name, x + 22, ry, { color: lit ? '#ffffff' : '#f7f0e8' });
      const sc = String(e.score);
      drawText(ctx, sc, x + w - 8 - textWidth(sc), ry, { color: lit ? '#ffd166' : '#ded6e8' });
    }
  }

  overlay(kind, data = {}) {
    const ctx = this.ctx;
    if (kind === 'intro') {
      // Level title card: slides over the freshly loaded level, then fades away.
      const a = Math.max(0, Math.min(1, data.alpha === undefined ? 1 : data.alpha));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(36, 27, 47, 0.76)';
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
      this.centerText(`LEVEL ${data.level} / ${data.total}`, 84, { color: '#ffd166' });
      this.centerText(data.name, 102, { scale: 2, color: '#ffffff' });
      ctx.fillStyle = 'rgba(255, 209, 102, 0.55)';
      ctx.fillRect(110, 127, VIEW.w - 220, 1);
      this.centerText(data.subtitle || '', 140, { color: '#ded6e8' });
      this.centerText('PRESS JUMP TO START', 212, { color: '#8b7fa3' });
      ctx.restore();
      return;
    }
    if (kind === 'paused') {
      this.dim(0.5);
      this.centerText('PAUSED', 112, { scale: 2, color: '#ffffff' });
      this.centerText('PRESS P TO RESUME', 146, { color: '#ded6e8' });
      return;
    }
    if (kind === 'clear') {
      this.dim(0.5);
      this.centerText('LEVEL CLEAR!', 78, { scale: 2, color: '#ffd166' });
      this.centerText(`SCORE ${data.score}`, 108, { color: '#ffffff' });
      this.centerText(`CARROTS ${data.carrots}/${data.carrotsTotal}`, 121, { color: '#ffffff' });
      this.centerText(`TIME ${data.time.toFixed(1)}S   PAR ${data.par}S`, 134, { color: '#ffffff' });
      if (data.timeBonus > 0) this.centerText(`SPEED BONUS +${data.timeBonus}`, 147, { color: '#b6ecab' });
      if (data.last) this.centerText('PRESS SPACE FOR THE ENDING', 182, { color: '#b6ecab' });
      else this.centerText('PRESS SPACE TO CONTINUE', 182, { color: '#b6ecab' });
      return;
    }
    if (kind === 'victory') {
      this.dim(0.62, '#241b2f');
      this.centerText('YOU DID IT', 62, { scale: 2, color: '#ffd166' });
      this.centerText('THE MEADOW IS SAFE', 88, { color: '#b6ecab' });
      this.centerText(`FINAL SCORE ${data.score}`, 116, { color: '#ffffff' });
      this.centerText(`CARROTS ${data.carrots}/${data.carrotsTotal}`, 130, { color: '#ffffff' });
      this.centerText(`DEATHS ${data.deaths}`, 144, { color: '#ffffff' });
      this.centerText('PRESS R TO PLAY AGAIN', 178, { color: '#ded6e8' });
      return;
    }
    if (kind === 'title') {
      this.dim(0.22);
      // left column: the logo, the bunny and the controls
      const left = 132;
      const bunny = this.sprite('rabbit-idle');
      const scale = 3;
      const bob = Math.sin(data.t * 2) * 2;
      this.drawSprite('rabbit-idle', Math.floor(data.t * 3) % bunny.frames,
        Math.round(left - (bunny.cell[0] * scale) / 2), 64 + bob, { scale });
      this.centerTextAt('PIXEL BUNNY', left, 16, { scale: 3, color: '#ffffff' });
      this.centerTextAt('A VERY CUTE SIDE SCROLLER', left, 44, { color: '#ffd166' });
      if (Math.floor(data.t * 2) % 2 === 0) this.centerTextAt('PRESS SPACE TO START', left, 152, { color: '#ffffff' });
      this.centerTextAt('ARROWS / A D TO MOVE   SPACE TO HOP', left, 178, { color: '#ded6e8' });
      this.centerTextAt('X OR SHIFT: SUPER JUMP', left, 190, { color: '#ffd166' });
      this.centerTextAt('P PAUSE   R RESTART   M MUTE', left, 202, { color: '#ded6e8' });
      this.centerTextAt('TAP JUMP ON A PHONE', left, 214, { color: '#8f84a6' });
      // right column: the leaderboard, always on the front page
      this.drawLeaderboard(data.board || [], {
        x: 272, y: 50, w: 196, h: 170,
        source: data.boardSource,
        highlight: data.highlight,
        now: data.t,
      });
      return;
    }
    if (kind === 'dead') {
      this.dim(0.25, '#d94f5c');
    }
    if (kind === 'gameover') {
      this.dim(0.68, '#241b2f');
      if (data.form) {
        // the name-entry panel sits in the middle; keep the card above it
        this.centerText('GAME OVER', 22, { scale: 3, color: '#d94f5c' });
        this.centerText(`LEVEL ${data.level}   SCORE ${data.score}`, 60, { color: '#ded6e8' });
      } else {
        this.centerText('GAME OVER', 92, { scale: 3, color: '#d94f5c' });
        this.centerText(`LEVEL ${data.level}   SCORE ${data.score}`, 132, { color: '#ded6e8' });
        this.centerText('PRESS SPACE TO RETURN TO THE TITLE', 162, { color: '#b6ecab' });
      }
    }
  }
}