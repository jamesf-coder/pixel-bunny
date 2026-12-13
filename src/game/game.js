import { VIEW, FIXED_DT, SCORE_STOMP, SCORE_CARROT } from '../core/constants.js';
import { World } from '../core/world.js';
import { LEVELS, getLevel } from '../core/levels.js';
import { Renderer } from './render.js';
import { Weather } from './weather.js';
import { installTestApi } from '../test/api.js';

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump',
  KeyX: 'super', ShiftLeft: 'super', ShiftRight: 'super',
};

export class Game {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.assets = assets;
    this.renderer = new Renderer(canvas, assets);
    this.levels = LEVELS;
    this.state = 'title';
    this.levelIndex = 0;
    this.world = null;
    this.acc = 0;
    this.last = 0;
    this.autoStep = true;
    this.paused = false;
    this.ready = true;
    this.time = 0;
    this.totals = { score: 0, carrots: 0, carrotsTotal: 0, deaths: 0, time: 0 };
    this.muted = false;
    this.audio = null;
    this.pendingAction = 0;
    this.touch = { left: false, right: false, jump: false };
    this.floaters = [];
    this.weather = null;
    this.bindInput();
  }

  // ------------------------------------------------------------------ audio --
  initAudio() {
    if (this.audio || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.gain.value = 0.18;
    gain.connect(ctx.destination);
    this.audio = { ctx, gain };
  }

  blip(freq, dur = 0.08, type = 'square', slide = 0, when = 0) {
    if (!this.audio || this.muted) return;
    const { ctx, gain } = this.audio;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(1, t0 + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(gain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  sfx(kind) {
    switch (kind) {
      case 'jump': this.blip(420, 0.1, 'square', 260); break;
      case 'land': this.blip(180, 0.05, 'triangle', -60); break;
      case 'collect': this.blip(880, 0.07, 'square', 240); this.blip(1320, 0.07, 'square', 0, 0.05); break;
      case 'stomp': this.blip(300, 0.1, 'square', -180); break;
      case 'spring': this.blip(320, 0.16, 'triangle', 700); break;
      case 'powerjump': this.blip(240, 0.18, 'triangle', 760); break;
      case 'charge': this.blip(660, 0.07, 'square', 260); break;
      case 'hurt': this.blip(240, 0.18, 'sawtooth', -140); break;
      case 'death': this.blip(300, 0.4, 'square', -240); break;
      case 'checkpoint': this.blip(660, 0.08, 'triangle', 200); this.blip(990, 0.12, 'triangle', 0, 0.07); break;
      case 'cleared': [523, 659, 784, 1047].forEach((f, i) => this.blip(f, 0.12, 'square', 0, i * 0.09)); break;
      case 'start': this.blip(523, 0.08, 'square', 0); this.blip(784, 0.1, 'square', 0, 0.08); break;
      default: break;
    }
  }

  handleWorldEvent(ev) {
    const map = {
      jump: 'jump', land: 'land', collect: 'collect', stomp: 'stomp', spring: 'spring',
      hurt: 'hurt', death: 'death', checkpoint: 'checkpoint', powerjump: 'powerjump', charge: 'charge',
    };
    if (map[ev.type]) this.sfx(map[ev.type]);
    // Score popups for the two things that pay: kills and carrots.
    if (ev.type === 'stomp') this.addFloater(`+${SCORE_STOMP}`, ev.x, ev.y - 12, '#ffd166');
    else if (ev.type === 'collect') this.addFloater(`+${SCORE_CARROT}`, ev.x, ev.y - 12, '#f4903f');
    if (ev.type === 'cleared') {
      this.sfx('cleared');
      this.onLevelCleared();
    }
  }

  addFloater(text, x, y, color) {
    if (!this.world) return;
    this.floaters.push({ text, x, y, color, t0: this.world.time });
    if (this.floaters.length > 16) this.floaters.shift();
  }

  // ------------------------------------------------------------------ input --
  bindInput() {
    this.onKeyDown = (e) => {
      const btn = KEYMAP[e.code];
      if (btn) {
        e.preventDefault();
        this.initAudio();
        if (this.world) this.world.press(btn);
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        this.initAudio();
        this.advanceFromMenu();
      }
      if (e.code === 'KeyP' || e.code === 'Escape') this.togglePause();
      if (e.code === 'KeyR') this.restartLevel();
      if (e.code === 'KeyM') this.muted = !this.muted;
    };
    this.onKeyUp = (e) => {
      const btn = KEYMAP[e.code];
      if (btn && this.world) this.world.release(btn);
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', () => { if (this.world) this.world.releaseAll(); });

    const bindTouch = (el, btn) => {
      if (!el) return;
      const down = (e) => {
        e.preventDefault();
        this.initAudio();
        this.touch[btn] = true;
        if (this.world) this.world.press(btn);
        if (btn === 'jump') { this.advanceFromMenu(); }
        el.classList.add('active');
      };
      const up = (e) => {
        e.preventDefault();
        this.touch[btn] = false;
        if (this.world) this.world.release(btn);
        el.classList.remove('active');
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };
    bindTouch(document.getElementById('btn-left'), 'left');
    bindTouch(document.getElementById('btn-right'), 'right');
    bindTouch(document.getElementById('btn-jump'), 'jump');
    bindTouch(document.getElementById('btn-super'), 'super');
  }

  advanceFromMenu() {
    if (this.state === 'title') this.startRun();
    else if (this.state === 'clear') this.nextLevel();
    else if (this.state === 'victory') { this.state = 'title'; this.world = null; }
  }

  // ----------------------------------------------------------------- levels --
  startRun() {
    this.totals = { score: 0, carrots: 0, carrotsTotal: 0, deaths: 0, time: 0 };
    this.loadLevel(0);
    this.sfx('start');
  }

  loadLevel(index) {
    this.levelIndex = index;
    const level = this.levels[index];
    if (!level) throw new Error(`no level at index ${index}`);
    this.world = new World(level, { onEvent: (ev) => this.handleWorldEvent(ev) });
    this.floaters = [];
    this.weather = Weather.random(Math.floor(Math.random() * 1e6));
    this.state = 'playing';
    this.paused = false;
    this.acc = 0;
    return this.world;
  }

  loadLevelById(idOrIndex) {
    const idx = typeof idOrIndex === 'number' ? idOrIndex : this.levels.findIndex((l) => l.id === idOrIndex);
    if (idx < 0) throw new Error(`unknown level: ${idOrIndex}`);
    return this.loadLevel(idx);
  }

  restartLevel() {
    if (this.state === 'title') return;
    if (this.state === 'victory') { this.startRun(); return; }
    this.loadLevel(this.levelIndex);
  }

  onLevelCleared() {
    const w = this.world;
    this.totals.score += w.score;
    this.totals.carrots += w.carrots;
    this.totals.carrotsTotal += w.carrotsTotal;
    this.totals.deaths += w.deaths;
    this.totals.time += w.time;
    this.state = 'clear';
    this.clearTimer = 0;
  }

  nextLevel() {
    if (this.levelIndex + 1 < this.levels.length) {
      this.loadLevel(this.levelIndex + 1);
    } else {
      this.state = 'victory';
    }
  }

  togglePause() {
    if (this.state !== 'playing') return;
    this.paused = !this.paused;
  }

  // ------------------------------------------------------------------- loop --
  start() {
    this.last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.time += dt;
      if (this.autoStep) this.advance(dt);
      this.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  advance(dt) {
    if (this.state === 'victory' || this.state === 'title') return;
    if (!this.world) return;
    if (this.world.status === 'cleared') {
      this.world.update(dt);
      return;
    }
    if (this.paused) return;
    if (this.weather) this.weather.update(dt);
    this.acc += dt;
    let steps = 0;
    while (this.acc >= FIXED_DT && steps < 6) {
      this.world.update(FIXED_DT);
      this.acc -= FIXED_DT;
      steps++;
    }
  }

  // Deterministic stepping for the test API: bypasses the clock and the
  // pause flag so scenarios are reproducible.
  stepFrames(frames) {
    this.autoStep = false;
    for (let i = 0; i < frames; i++) {
      if (!this.world) break;
      this.world.update(FIXED_DT);
      if (this.world.status === 'cleared' && this.state === 'playing') {
        // onLevelCleared is fired by the world event; nothing else to do
      }
    }
    return this.world ? this.world.snapshot() : null;
  }

  render() {
    const ctx = this.renderer.ctx;
    ctx.imageSmoothingEnabled = false;
    if (this.state === 'title' || !this.world) {
      this.renderer.background({ camera: { x: 0, y: 0 }, level: this.levels[0] });
      this.renderer.overlay('title', { t: this.time });
      return;
    }
    this.renderer.drawWorld(this.world);
    this.renderer.drawFloaters(this.floaters.filter((f) => this.world.time - f.t0 <= 1), this.world);
    if (this.weather) this.weather.draw(this.renderer.ctx);
    if (this.world.status === 'dead') this.renderer.overlay('dead');
    this.renderer.drawHud(this.world, {
      levelIndex: this.levelIndex,
      levelTotal: this.levels.length,
    });

    if (this.paused) this.renderer.overlay('paused');
    if (this.state === 'clear') {
      this.renderer.overlay('clear', {
        score: this.world.score,
        carrots: this.world.carrots,
        carrotsTotal: this.world.carrotsTotal,
        time: this.world.time,
        last: this.levelIndex === this.levels.length - 1,
      });
    }
    if (this.state === 'victory') {
      this.renderer.overlay('victory', {
        score: this.totals.score,
        carrots: this.totals.carrots,
        carrotsTotal: this.totals.carrotsTotal,
        deaths: this.totals.deaths,
      });
    }
  }
}

export async function boot(canvas) {
  const res = await fetch('assets/sprites/manifest.json');
  if (!res.ok) throw new Error('sprite manifest missing — run `npm run build`');
  const manifest = await res.json();

  const sprites = {};
  await Promise.all(Object.entries(manifest.sprites).map(([name, s]) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { sprites[name] = { ...s, image: img }; resolve(); };
    img.onerror = () => reject(new Error(`failed to load ${s.file}`));
    img.src = s.file;
  })));

  const assets = { manifest, sprites };
  const game = new Game(canvas, assets);
  installTestApi(game);
  game.start();
  return game;
}

export { VIEW };
