import { TILE, TILE_CODE, VIEW, THEMES, JUMP_POWER_MAX } from '../core/constants.js';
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
  hedgehog: 'hedgehog-walk',
  moth: 'moth-fly',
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

    if (world.level.theme === 'cave') this.caveBackdrop(world);
    else this.meadowBackdrop(world, theme);

    // atmospheric depth: a soft haze over the lower third so pits read as holes
    // rather than as more sky
    const haze = ctx.createLinearGradient(0, VIEW.h * 0.5, 0, VIEW.h);
    haze.addColorStop(0, 'rgba(70,90,130,0)');
    haze.addColorStop(1, world.level.theme === 'cave' ? 'rgba(10,6,20,0.5)' : 'rgba(70,90,130,0.3)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, VIEW.h * 0.5, VIEW.w, VIEW.h * 0.5);
  }

  meadowBackdrop(world, theme) {
    const ctx = this.ctx;
    const cam = world.camera;

    // sun / moon
    const sunX = VIEW.w * 0.76 - cam.x * 0.03;
    const sunY = 44 - cam.y * 0.03;
    ctx.fillStyle = world.level.theme === 'sunset' ? '#ffd166' : '#ffffff';
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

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
    const cloud = this.sprite('prop-cloud');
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

  caveBackdrop(world) {
    const ctx = this.ctx;
    const cam = world.camera;
    // far stalactites / pillars
    const spacing = 96;
    const start = Math.floor((cam.x * 0.35) / spacing) - 1;
    for (let i = start; i < start + 8; i++) {
      const sx = i * spacing - cam.x * 0.35;
      const h = 40 + hash(i) * 70;
      ctx.fillStyle = '#2f2743';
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
      ctx.fillStyle = 'rgba(78,205,196,0.5)';
      ctx.fillRect(Math.round(sx + 30), Math.round(60 + hash(i + 9) * 120), 2, 2);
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

    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const code = level.codes[ty * level.width + tx];
        if (code === TILE_CODE.EMPTY) continue;
        let name = TILE_SPRITE[code];
        if (code === TILE_CODE.GRASS) {
          const above = world.tileAt(tx, ty - 1);
          if (above === TILE_CODE.GRASS || above === TILE_CODE.DIRT || above === TILE_CODE.STONE) name = 'tile-dirt';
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

  drawPlayer(world) {
    const p = world.player;
    if (p.blink && p.invuln > 0 && Math.floor(p.invuln * 22) % 2 === 0) return;
    const name = PLAYER_SPRITE[p.anim] || 'rabbit-idle';
    const s = this.sprite(name);
    const frame = Math.floor(p.animT * s.fps) % s.frames;
    const x = p.x + p.w / 2 - s.cell[0] / 2 - world.camera.x;
    const y = p.y + p.h - s.cell[1] - world.camera.y;
    this.drawSprite(name, frame, x, y, { flip: p.facing < 0 });
  }

  drawWorld(world) {
    this.background(world);
    this.drawTiles(world);
    this.drawDecor(world);
    this.drawEntities(world);
    this.drawPlayer(world);
  }

  // Bushes and grass tufts sprinkled on open ground, placed deterministically
  // from the tile coordinate. Decor depends on the tile map alone: nothing about
  // live entities may gate it, or pickups and creatures erase grass around
  // themselves. Props draw on top of decor, so nothing gets hidden either.
  drawDecor(world) {
    const level = world.level;
    if ((THEMES[level.theme] || THEMES.meadow).ground !== 'grass') return;
    const cam = world.camera;
    const tx0 = Math.floor(cam.x / TILE) - 2;
    const tx1 = Math.ceil((cam.x + VIEW.w) / TILE) + 2;

    for (let tx = Math.max(0, tx0); tx <= Math.min(level.width - 1, tx1); tx++) {
      for (let ty = 0; ty < level.height; ty++) {
        if (level.codes[ty * level.width + tx] !== TILE_CODE.GRASS) continue;
        if (world.tileAt(tx, ty - 1) !== TILE_CODE.EMPTY) continue;

        const seat = hash(tx * 13.7 + level.width);
        if (seat > 0.42) break;

        const x = tx * TILE - cam.x + (hash(tx * 3.1) - 0.5) * 10;
        const y = ty * TILE - cam.y;
        if (seat < 0.18) this.drawSprite('prop-bush', 0, x - 12, y - 20);
        else this.drawSprite('prop-tuft', seat < 0.3 ? 0 : 1, x - 10, y - 22);
        break;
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

    const levelLabel = `${info.levelIndex !== undefined ? info.levelIndex + 1 : 1}/${info.levelTotal || 1}`;
    drawText(ctx, levelLabel, VIEW.w - 6 - textWidth(levelLabel), 20, { scale: 1, color: '#ffd166' });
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

  overlay(kind, data = {}) {
    const ctx = this.ctx;
    if (kind === 'paused') {
      this.dim(0.5);
      this.centerText('PAUSED', 112, { scale: 2, color: '#ffffff' });
      this.centerText('PRESS P TO RESUME', 146, { color: '#ded6e8' });
      return;
    }
    if (kind === 'clear') {
      this.dim(0.5);
      this.centerText('LEVEL CLEAR!', 84, { scale: 2, color: '#ffd166' });
      this.centerText(`SCORE ${data.score}`, 118, { color: '#ffffff' });
      this.centerText(`CARROTS ${data.carrots}/${data.carrotsTotal}`, 132, { color: '#ffffff' });
      this.centerText(`TIME ${data.time.toFixed(1)}S`, 146, { color: '#ffffff' });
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
      const bunny = this.sprite('rabbit-idle');
      const scale = 4;
      const bob = Math.sin(data.t * 2) * 2;
      this.drawSprite('rabbit-idle', Math.floor(data.t * 3) % bunny.frames,
        (VIEW.w - bunny.cell[0] * scale) / 2, 54 + bob, { scale });
      this.centerText('BUNNY RUN', 18, { scale: 3, color: '#ffffff' });
      this.centerText('A VERY CUTE SIDE SCROLLER', 46, { color: '#ffd166' });
      if (Math.floor(data.t * 2) % 2 === 0) this.centerText('PRESS SPACE TO START', 152, { color: '#ffffff' });
      this.centerText('ARROWS / A D TO MOVE   SPACE TO HOP', 178, { color: '#ded6e8' });
      this.centerText('X OR SHIFT: SUPER JUMP (SPENDS A CHARGE)', 190, { color: '#ffd166' });
      this.centerText('P PAUSE   R RESTART   M MUTE', 202, { color: '#ded6e8' });
      this.centerText('TEST API: WINDOW.BUNNYTEST', 218, { color: '#b18cf0' });
      return;
    }
    if (kind === 'dead') {
      this.dim(0.25, '#d94f5c');
    }
  }
}
