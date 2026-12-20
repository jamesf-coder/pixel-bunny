// Every test hook lives here. Kept deliberately dumb and synchronous so a
// headless driver (or a human in devtools) can drive the game deterministically.
import { Weather } from '../game/weather.js';

export function installTestApi(game) {
  let installed = false;
  if (typeof window === 'undefined') return null;
  if (window.BunnyTest) return window.BunnyTest;

  const snap = () => (game.world ? game.world.snapshot() : null);

  const api = {
    version: '1.0.0',
    get ready() { return game.ready === true; },
    get status() { return game.state; },
    get paused() { return game.paused; },
    get levelIndex() { return game.levelIndex; },

    levels: () => game.levels.map((l, i) => ({
      index: i, id: l.id, name: l.name, width: l.width, height: l.height, theme: l.theme,
    })),

    // ---- control ----
    start: () => { game.startRun(); return snap(); },
    loadLevel: (idOrIndex) => { game.loadLevelById(idOrIndex); return snap(); },
    restart: () => { game.restartLevel(); return snap(); },
    pause: () => { game.paused = true; return snap(); },
    resume: () => { game.paused = false; return snap(); },
    setAutoStep: (on) => { game.autoStep = !!on; },
    setMuted: (on) => { game.muted = !!on; },
    weather: () => (game.weather ? game.weather.kind : null),
    audio: () => (game.audio ? {
      state: game.audio.ctx.state,
      muted: game.muted,
      buzz: Number(game.audio.buzz.out.gain.value.toFixed(4)),
    } : null),
    setWeather: (kind) => { game.weather = new Weather(kind, 7); return game.weather.kind; },
    nextLevel: () => { game.nextLevel(); return snap(); },

    // ---- input ----
    setInput: (partial) => { game.world && game.world.setInput(partial); return snap(); },
    press: (button) => { game.world && game.world.press(button); return snap(); },
    release: (button) => { game.world && game.world.release(button); return snap(); },
    clearInput: () => { game.world && game.world.releaseAll(); return snap(); },

    // ---- deterministic simulation ----
    step: (frames = 1) => { game.stepFrames(frames); return snap(); },
    stepSeconds: (seconds) => { game.stepFrames(Math.round(seconds * 60)); return snap(); },

    // ---- state ----
    snapshot: snap,
    level: () => (game.world ? game.world.level : null),
    tileAt: (tx, ty) => (game.world ? game.world.tileAt(tx, ty) : null),
    isSolid: (tx, ty) => (game.world ? game.world.isSolid(tx, ty) : null),
    entities: (type) => {
      if (!game.world) return [];
      return game.world.entities
        .filter((e) => !type || e.type === type)
        .map((e) => ({ type: e.type, x: e.x, y: e.y, w: e.w, h: e.h, dead: e.dead }));
    },
    nearest: (type) => {
      if (!game.world) return null;
      const e = game.world.nearest(type);
      return e ? { type: e.type, x: e.x, y: e.y, w: e.w, h: e.h } : null;
    },
    events: () => (game.world ? game.world.events.slice() : []),
    clearEvents: () => { if (game.world) game.world.events.length = 0; },

    // ---- manipulation ----
    hurt: (n = 1) => { if (game.world) game.world.player.invuln = 0; game.world && game.world.damage(n, { cause: 'debug' }); return snap(); },
    grantPower: (n = 3) => { if (game.world) game.world.jumpPower = n; return snap(); },
    teleport: (x, y) => {
      if (!game.world) return null;
      const p = game.world.player;
      p.x = x; p.y = y; p.vx = 0; p.vy = 0;
      game.world.updateCamera(1);
      return snap();
    },
    spawn: (type, x, y, extra = {}) => {
      if (!game.world) return null;
      const e = game.world.spawn(type, x, y, extra);
      return { type: e.type, x: e.x, y: e.y, w: e.w, h: e.h };
    },
    killCreatures: () => (game.world ? game.world.killCreatures() : 0),
    reset: () => { game.loadLevel(game.levelIndex); return snap(); },

    // ---- leaderboard (debug only: the API is gated in production) ----
    board: () => game.board.entries.map((e) => ({ ...e })),
    nameEntry: () => (game.nameEntry ? { open: true, score: game.nameEntry.score } : { open: false }),
    boardSource: () => game.boardSource,
    intro: () => (game.intro ? { t: Number(game.intro.t.toFixed(3)), out: !!game.intro.out } : null),
    skipToLevel: (n) => { game.skipToLevel(Number(n)); return snap(); },
    submitName: (value) => { if (game.nameInput) game.nameInput.value = value; game.submitName(); return snap(); },
    skipName: () => { game.hideNameEntry(); return snap(); },

    // ---- rendering ----
    render: () => { game.render(); return true; },
    screenshot: () => game.canvas.toDataURL('image/png'),
    canvas: () => game.canvas,
  };

  window.BunnyTest = api;
  installed = true;
  return api;
}
