import { VIEW, FIXED_DT, INTRO_FADE, PLAYER_LIVES } from '../core/constants.js';
import { World } from '../core/world.js';
import { LEVELS, getLevel, levelFromUrl } from '../core/levels.js';
import { Renderer } from './render.js';
import { Weather } from './weather.js';
import { installTestApi } from '../test/api.js';
import { Leaderboard, validateName, loadLastName, saveLastName } from '../core/leaderboard.js';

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
    this.intro = null; // { t, out } while the level title card is up / fading
    this.lives = PLAYER_LIVES; // the run's lives, carried from level to level
    this.board = Leaderboard.load();
    this.boardSource = 'local'; // becomes 'global' when /api/leaderboard answers
    this.touchDevice = typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
    this.lastName = loadLastName();
    this.nameEntry = null;
    this.highlight = null;
    this.bindInput();
    this.bindNameEntry();
  }

  // ------------------------------------------------------------- global board --
  // The global board is a Cloudflare Pages Function at /api/leaderboard. On a
  // plain static server (or offline) the request fails and we stay on the local
  // board in localStorage, quietly.
  async loadBoard() {
    try {
      const res = await fetch('api/leaderboard', { cache: 'no-store' });
      if (!res.ok) throw new Error(`http ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data.entries)) throw new Error('bad payload');
      this.board = new Leaderboard(data.entries);
      this.boardSource = 'global';
    } catch {
      this.boardSource = 'local';
    }
  }

  async postScore(entry) {
    try {
      const res = await fetch('api/leaderboard', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: entry.name, score: entry.score, level: entry.level }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.entries)) this.board = new Leaderboard(data.entries);
    } catch {
      /* offline: the local board already holds the entry */
    }
  }

  // -------------------------------------------------------------- name entry --
  // Shown when a run ends (all lives lost, or all twenty levels cleared).
  bindNameEntry() {
    const form = document.getElementById('nameEntry');
    if (!form) return;
    this.nameForm = form;
    this.nameInput = document.getElementById('nameInput');
    this.nameError = document.getElementById('nameError');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitName();
    });
    const skip = document.getElementById('nameSkip');
    if (skip) skip.addEventListener('click', () => this.hideNameEntry());
    this.nameInput.addEventListener('input', () => { this.nameError.textContent = ''; });
  }

  openNameEntry(score) {
    if (!this.nameForm || !(score > 0)) return;
    this.nameEntry = { score };
    this.nameError.textContent = '';
    this.nameInput.value = this.lastName || '';
    this.nameForm.hidden = false;
    // phones only raise the keyboard on a tap, so don't insist on focus on touch
    if (!this.touchDevice) {
      try { this.nameInput.focus({ preventScroll: true }); } catch { /* older browsers */ }
      this.nameInput.select();
    }
  }

  hideNameEntry() {
    this.nameEntry = null;
    if (this.nameForm) this.nameForm.hidden = true;
    if (this.nameInput) this.nameInput.blur();
  }

  submitName() {
    if (!this.nameEntry || !this.nameInput) return;
    const check = validateName(this.nameInput.value);
    if (!check.ok) {
      this.nameError.textContent = check.error;
      return;
    }
    const { name } = check;
    const { score } = this.nameEntry;
    const level = this.levelIndex + 1;
    this.board.add({ name, score, level, date: Date.now() });
    this.board.save();
    this.lastName = name;
    saveLastName(name);
    this.highlight = { name, score, t0: this.time };
    this.hideNameEntry();
    this.toTitle();
    if (this.boardSource === 'global') this.postScore({ name, score, level });
  }

  // ------------------------------------------------------------------ audio --
  // Safari (iOS) hands back a suspended AudioContext and only lets a real user
  // gesture resume it; Chrome is already running, where resume() is a no-op.
  resumeAudio() {
    if (!this.audio) return;
    const ctx = this.audio.ctx;
    if (ctx.state === 'running') return;
    try {
      const p = ctx.resume();
      if (p && typeof p.then === 'function') p.then(() => {}, () => {});
    } catch { /* never let audio trouble break the game */ }
  }

  initAudio() {
    if (this.audio || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.gain.value = 0.18;
    gain.connect(ctx.destination);

    // Bee buzz: two detuned sawtooths through a lowpass with a fast tremolo, so
    // it flutters like wings. Its own gain sits at zero until a bee is on screen.
    const buzzOut = ctx.createGain();
    buzzOut.gain.value = 0;
    const buzzFilter = ctx.createBiquadFilter();
    buzzFilter.type = 'lowpass';
    buzzFilter.frequency.value = 850;
    const buzzA = ctx.createOscillator();
    buzzA.type = 'sawtooth';
    buzzA.frequency.value = 168;
    const buzzB = ctx.createOscillator();
    buzzB.type = 'sawtooth';
    buzzB.frequency.value = 177;
    buzzA.connect(buzzFilter);
    buzzB.connect(buzzFilter);
    buzzFilter.connect(buzzOut).connect(gain);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 31;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.02;
    lfo.connect(lfoDepth).connect(buzzOut.gain);
    buzzA.start();
    buzzB.start();
    lfo.start();

    this.audio = { ctx, gain, buzz: { out: buzzOut, a: buzzA, b: buzzB } };
    this.resumeAudio();
  }

  // 0 = silent, 1 = buzzing right next to the player
  setBuzz(level) {
    if (!this.audio) return;
    const target = this.muted ? 0 : Math.max(0, Math.min(1, level)) * 0.11;
    this.audio.buzz.out.gain.setTargetAtTime(target, this.audio.ctx.currentTime, 0.05);
  }

  updateBeeBuzz() {
    if (!this.audio) return;
    const w = this.world;
    if (!w || w.status !== 'playing' || this.paused) { this.setBuzz(0); return; }
    const cam = w.camera;
    let level = 0;
    for (const e of w.entities) {
      if (e.type !== 'bee' || e.dead) continue;
      if (e.x + e.w < cam.x || e.x > cam.x + VIEW.w) continue; // only when on screen
      const dx = Math.abs((e.x + e.w / 2) - (w.player.x + w.player.w / 2)) / (VIEW.w / 2);
      level = Math.max(level, Math.max(0.3, 1 - Math.min(1, dx) * 0.6));
    }
    this.setBuzz(level);
  }

  // Short filtered-noise burst: the wet part of a splat. `dur` seconds of noise
  // through a band-pass, decaying to silence.
  noiseBurst(dur, freq, q = 1, level = 0.5, slide = 0) {
    if (!this.audio || this.muted) return;
    const { ctx, gain } = this.audio;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    const t0 = ctx.currentTime;
    filter.frequency.setValueAtTime(freq, t0);
    if (slide) filter.frequency.exponentialRampToValueAtTime(Math.max(80, freq + slide), t0 + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(level, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(env).connect(gain);
    src.start(t0);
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
      // snail slime: a short wet "pfft" on the way out, a fatter thud on landing
      case 'slime': this.noiseBurst(0.09, 2100, 6, 0.35, -900); this.blip(640, 0.08, 'sine', -340); break;
      case 'splat': this.noiseBurst(0.17, 480, 1.4, 1.05, -260); this.blip(150, 0.12, 'sine', -90); break;
      default: break;
    }
  }

  handleWorldEvent(ev) {
    const map = {
      jump: 'jump', land: 'land', collect: 'collect', stomp: 'stomp', spring: 'spring',
      hurt: 'hurt', death: 'death', checkpoint: 'checkpoint', powerjump: 'powerjump', charge: 'charge',
      slime: 'slime', splat: 'splat',
    };
    if (map[ev.type]) this.sfx(map[ev.type]);
    if (ev.type === 'powerjump') this.spawnSuperBurst(ev.x, ev.y - 2);
    // The run's lives follow the world: a death costs one for the rest of the game.
    if (ev.type === 'death' || ev.type === 'gameover') {
      if (this.world) this.lives = this.world.lives;
    }
    // Score popups for the two things that pay: kills and carrots.
    const points = ev.score;
    if (ev.type === 'stomp' || ev.type === 'collect') {
      const mult = ev.multiplier || 1;
      const text = mult > 1 ? `+${points} x${mult}` : `+${points}`;
      const color = mult > 1 ? '#ffd166' : ev.type === 'collect' ? '#f4903f' : '#ffd166';
      this.addFloater(text, ev.x, ev.y - 12, color);
    }
    if (ev.type === 'cleared') {
      this.sfx('cleared');
      this.onLevelCleared();
    }
    if (ev.type === 'gameover') {
      this.sfx('death');
      const runScore = this.totals.score + (this.world ? this.world.score : 0);
      if (runScore > 0) this.openNameEntry(runScore);
    }
  }

  addFloater(text, x, y, color) {
    if (!this.world) return;
    // stack near-simultaneous popups so a combo chain stays readable
    const crowd = this.floaters.filter((f) => Math.abs(f.x - x) < 28 && this.world.time - f.t0 < 0.5).length;
    this.floaters.push({ text, x, y: y - crowd * 9, color, t0: this.world.time });
    if (this.floaters.length > 16) this.floaters.shift();
  }

  // ------------------------------------------------------------------ input --
  bindInput() {
    this.onKeyDown = (e) => {
      // typing a name (or any other form field) must not reach the game keys
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (this.nameEntry) return; // the name-entry panel is modal
      const btn = KEYMAP[e.code];
      // The level card waits for the player: only a jump press dismisses it.
      if (this.intro && !this.intro.out && btn === 'jump') this.intro = { t: 0, out: true };
      if (btn) {
        e.preventDefault();
        this.initAudio();
        this.resumeAudio();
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

    // Any gesture or return to the tab gets audio running again after Safari
    // suspends it (tab switch, phone call, silent switch toggled).
    const unlock = () => this.resumeAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.resumeAudio();
    });

    const bindTouch = (el, btn) => {
      if (!el) return;
      const down = (e) => {
        e.preventDefault();
        this.initAudio();
        this.resumeAudio();
        if (this.intro && !this.intro.out && btn === 'jump') this.intro = { t: 0, out: true };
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
    bindTouch(document.getElementById('btn-jump'), 'jump');
    bindTouch(document.getElementById('btn-super'), 'super');
    this.bindStick(document.getElementById('stick'), document.getElementById('stickKnob'));
  }

  // Thumb joystick: push the knob left or right past the dead zone and the bunny
  // runs that way; centred (or barely nudged) it stops. Pointer capture keeps it
  // tracking when the thumb slides off the base.
  bindStick(base, knob) {
    if (!base || !knob) return;
    let pointerId = null;
    let dir = 0; // -1 left, 0 centre, +1 right

    const setDir = (next) => {
      if (next === dir) return;
      dir = next;
      this.touch.left = next === -1;
      this.touch.right = next === 1;
      if (this.world) {
        if (next === -1) { this.world.press('left'); this.world.release('right'); }
        else if (next === 1) { this.world.press('right'); this.world.release('left'); }
        else { this.world.release('left'); this.world.release('right'); }
      }
    };

    const update = (e) => {
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const max = r.width * 0.28; // how far the knob can travel from centre
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, len / max);
      dx = (dx / len) * reach * max;
      dy = (dy / len) * reach * max;
      knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      // Dead zone: has to be pushed well past centre before it counts.
      const dead = max * 0.4;
      setDir(dx <= -dead ? -1 : dx >= dead ? 1 : 0);
    };

    const down = (e) => {
      if (pointerId !== null) return;
      pointerId = e.pointerId;
      e.preventDefault();
      this.initAudio();
      this.resumeAudio();
      base.classList.add('active');
      try { base.setPointerCapture(pointerId); } catch { /* older browsers */ }
      update(e);
    };
    const move = (e) => {
      if (e.pointerId !== pointerId) return;
      e.preventDefault();
      update(e);
    };
    const up = (e) => {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      base.classList.remove('active');
      knob.style.transform = '';
      setDir(0);
    };
    base.addEventListener('pointerdown', down);
    base.addEventListener('pointermove', move);
    base.addEventListener('pointerup', up);
    base.addEventListener('pointercancel', up);
  }

  advanceFromMenu() {
    if (this.nameEntry) return;
    if (this.world && this.world.status === 'gameover') { this.toTitle(); return; }
    if (this.state === 'title') this.startRun();
    else if (this.state === 'clear') this.nextLevel();
    else if (this.state === 'victory') { this.state = 'title'; this.world = null; }
  }

  // ----------------------------------------------------------------- levels --
  startRun() {
    this.totals = { score: 0, carrots: 0, carrotsTotal: 0, deaths: 0, time: 0 };
    this.lives = PLAYER_LIVES;
    this.loadLevel(0, { intro: true });
    this.sfx('start');
  }

  // Test shortcut: start a fresh run straight at level n (1-based), so every
  // level can be reached from the URL without playing the ones before it.
  skipToLevel(n) {
    const idx = Math.max(0, Math.min(this.levels.length - 1, n - 1));
    this.totals = { score: 0, carrots: 0, carrotsTotal: 0, deaths: 0, time: 0 };
    this.lives = PLAYER_LIVES;
    this.loadLevel(idx, { intro: true });
    this.sfx('start');
    return idx;
  }

  loadLevel(index, opts = {}) {
    this.levelIndex = index;
    const level = this.levels[index];
    if (!level) throw new Error(`no level at index ${index}`);
    this.world = new World(level, { onEvent: (ev) => this.handleWorldEvent(ev), lives: this.lives });
    this.floaters = [];
    this.fx = [];
    this.fxTimer = 0;
    this.weather = Weather.random(Math.floor(Math.random() * 1e6));
    this.state = 'playing';
    this.paused = false;
    this.acc = 0;
    this.intro = opts.intro ? { t: 0, out: false } : null;
    return this.world;
  }

  loadLevelById(idOrIndex) {
    const idx = typeof idOrIndex === 'number' ? idOrIndex : this.levels.findIndex((l) => l.id === idOrIndex);
    if (idx < 0) throw new Error(`unknown level: ${idOrIndex}`);
    return this.loadLevel(idx);
  }

  restartLevel() {
    if (this.state === 'title' || this.nameEntry) return;
    if (this.state === 'victory') { this.startRun(); return; }
    if (this.world && this.world.status === 'gameover') { this.toTitle(); return; }
    this.loadLevel(this.levelIndex);
  }

  // Losing the last life ends the run: back to the title screen.
  toTitle() {
    if (this.nameEntry) this.hideNameEntry();
    this.state = 'title';
    this.world = null;
    this.floaters = [];
    this.weather = null;
    this.paused = false;
    this.setBuzz(0);
  }

  onLevelCleared() {
    const w = this.world;
    this.lives = w.lives; // what is left carries into the next level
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
      this.loadLevel(this.levelIndex + 1, { intro: true });
    } else {
      this.state = 'victory';
      if (this.totals.score > 0) this.openNameEntry(this.totals.score);
    }
  }

  togglePause() {
    if (this.state !== 'playing' || this.intro) return; // nothing to pause behind the level card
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
    if (this.intro) {
      // Hold the world still while the card is up, and while it fades out after
      // the player presses jump.
      this.intro.t += dt;
      if (!this.intro.out || this.intro.t < INTRO_FADE) return;
      this.intro = null;
    }
    if (this.world.status === 'cleared') {
      this.world.update(dt);
      this.updateFx(dt);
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
    if (this.world.player.powerJump) this.emitSuperTrail(dt);
    this.updateFx(dt);
  }

  // ---------------------------------------------------------- super-jump fx --
  // Cosmetic only (never read by the simulation): a launch burst at the feet
  // plus golden sparks left hanging behind the bunny for the whole ascent.
  spawnSuperBurst(x, y) {
    this.fx.push({ kind: 'ring', x, y, r: 5, vr: 170, life: 0.3, max: 0.3 });
    this.fx.push({ kind: 'ring', x, y, r: 2, vr: 110, life: 0.42, max: 0.42 });
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (0.06 + 0.88 * (i / 25)); // fan out downwards
      const sp = 70 + Math.random() * 150;
      this.fx.push({
        kind: 'spark', x: x + (Math.random() - 0.5) * 10, y: y - 2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - 40,
        life: 0.3 + Math.random() * 0.26, max: 0.56, size: Math.random() < 0.5 ? 2 : 3,
      });
    }
    for (let i = 0; i < 9; i++) {
      this.fx.push({
        kind: 'puff', x: x + (Math.random() - 0.5) * 18, y: y - 3,
        vx: (Math.random() - 0.5) * 80, vy: 4 + Math.random() * 28,
        life: 0.3 + Math.random() * 0.18, max: 0.48, r: 3 + Math.random() * 3,
      });
    }
  }

  emitSuperTrail(dt) {
    const p = this.world.player;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h * 0.6;
    this.fxTimer += dt;
    while (this.fxTimer > 0.018) {
      this.fxTimer -= 0.018;
      // an after-image of the bunny itself, so the ascent leaves a hot trail
      this.fx.push({
        kind: 'ghost', x: cx, y: p.y + p.h, life: 0.17, max: 0.17,
        anim: p.anim, animT: p.animT, flip: p.facing < 0,
      });
      for (let k = 0; k < 2; k++) {
        this.fx.push({
          kind: 'spark', x: cx + (Math.random() - 0.5) * 14, y: cy + (Math.random() - 0.5) * 22,
          vx: (Math.random() - 0.5) * 18, vy: 20 + Math.random() * 50,
          life: 0.24 + Math.random() * 0.16, max: 0.4, size: Math.random() < 0.4 ? 3 : 2,
        });
      }
      if (Math.random() < 0.5) {
        this.fx.push({
          kind: 'streak', x: cx + (Math.random() - 0.5) * 16, y: cy + (Math.random() - 0.5) * 10,
          vx: 0, vy: 70, life: 0.18, max: 0.18, len: 9 + Math.random() * 12,
        });
      }
    }
  }

  updateFx(dt) {
    if (!this.fx || !this.fx.length) return;
    for (const f of this.fx) {
      f.life -= dt;
      if (f.kind === 'ring') { f.r += f.vr * dt; continue; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.kind === 'puff') { f.vx *= 0.92; f.vy *= 0.96; f.r += 8 * dt; }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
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
    this.updateBeeBuzz();
    const ctx = this.renderer.ctx;
    ctx.imageSmoothingEnabled = false;
    if (this.state === 'title' || !this.world) {
      this.renderer.background({ camera: { x: 0, y: 0 }, level: this.levels[0] });
      if (this.highlight && this.time - this.highlight.t0 > 8) this.highlight = null;
      this.renderer.overlay('title', {
        t: this.time,
        board: this.board.entries,
        boardSource: this.boardSource,
        highlight: this.highlight,
      });
      return;
    }
    this.renderer.drawWorld(this.world, this.fx);
    this.renderer.drawFloaters(this.floaters.filter((f) => this.world.time - f.t0 <= 1), this.world);
    if (this.weather) this.weather.draw(this.renderer.ctx);
    if (this.world.status === 'dead') this.renderer.overlay('dead');
    if (this.world.status === 'gameover') {
      this.renderer.overlay('gameover', {
        level: this.levelIndex + 1,
        score: this.totals.score + this.world.score,
        form: !!this.nameEntry,
      });
    }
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
        par: this.world.level.par,
        timeBonus: this.world.timeBonus,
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
    if (this.intro) {
      const alpha = this.intro.out ? Math.max(0, 1 - this.intro.t / INTRO_FADE) : 1;
      this.renderer.overlay('intro', {
        name: this.world.level.name,
        subtitle: this.world.level.subtitle,
        level: this.levelIndex + 1,
        total: this.levels.length,
        alpha,
      });
    }
  }
}

export async function boot(canvas) {
  // Always revalidate the manifest, and stamp the sprite URLs with the build it
  // came from: a browser holding an old PNG can then never be paired with a
  // newer manifest, so frame counts can't drift after a deploy.
  const res = await fetch('assets/sprites/manifest.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('sprite manifest missing — run `npm run build`');
  const manifest = await res.json();
  const stamp = encodeURIComponent(manifest.generatedAt || '0');

  const sprites = {};
  await Promise.all(Object.entries(manifest.sprites).map(([name, s]) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { sprites[name] = { ...s, image: img }; resolve(); };
    img.onerror = () => reject(new Error(`failed to load ${s.file}`));
    img.src = `${s.file}?v=${stamp}`;
  })));

  const assets = { manifest, sprites };
  const game = new Game(canvas, assets);
  // The test API can teleport, spawn creatures, grant power and hurt the player,
  // so it stays off the public site: local dev servers or `?debug` only.
  const localHost = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(location.hostname) || location.protocol === 'file:';
  if (localHost || new URLSearchParams(location.search).has('debug')) installTestApi(game);
  game.loadBoard();
  const skip = levelFromUrl(location.pathname, location.search);
  if (skip) game.skipToLevel(skip);
  game.start();
  return game;
}

export { VIEW };
