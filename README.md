# Bunny Run 🐰

A cute 2D pixel-art side-scroller starring a white rabbit. Three hand-authored
levels, three creature types, springs, moving platforms, checkpoints and a
deterministic test API that lets you drive the game from a script. Stomping snails
banks jump power: hold the jump button and release for a spring-strength launch.

![the sprite set](docs/art.png)

*(`docs/art.png` is a snapshot of `build/debug/contact.png`, which every `npm run build`
regenerates; refresh the copy when the art changes.)*

## Quick start

```bash
npm install          # sharp, for the art pipeline
npm run build        # SVG -> pixel-art PNGs + manifest, copies src/ into public/
npm run serve        # http://localhost:8099
```

`npm run dev` does both in one go.

Controls: **←/→ or A/D** move, **Space/W/↑/Z** hop, **P** pause, **R** restart,
**M** mute. On touch devices on-screen buttons appear.

Jump power: each stomped snail banks one charge (three max, shown as pips under the
carrot counter). **X or Shift** fires the super jump — a spring-strength launch that
spends one charge and smashes through any creature it touches. The jump key is untouched:
Space is always an ordinary hop and never spends a charge. The on-screen pad gets a
matching ✦ button on touch devices.

Weather: every level rolls rain, snow or wind when it loads. It is cosmetic only —
particles live in screen space and never touch the simulation.

Charlotte waits at the end of each level; touch her to finish.

## Layout

```
assets/svg/           the art source: one SVG per animation strip
tools/build.mjs       art pipeline + static copy of src -> public/src
tools/serve.mjs       zero-dependency static server
tools/playtest.mjs    lookahead bot that plays every level
tools/preview.mjs     prints each level as ASCII with a column ruler
tools/debug-bot.mjs   traces the bot frame by frame around every damage event
tools/check-sprites.mjs  asserts transparency + palette purity of every PNG
tools/histogram.mjs   colour census of one sprite
tools/zoom.mjs        upscaled contact sheet of named sprites on mid-grey
tools/ascii-sprite.mjs  prints a built sprite as palette letters, pixel by pixel
tools/mk-hedgehog.mjs   rasterises the hand-plotted hedgehog into pixel-exact SVG
tools/diff-shots.mjs    pixel diff of two canvas screenshots (render-regression proof)
tools/mk-charlotte.mjs  rasterises Charlotte into pixel-exact SVG
src/core/             engine: physics, entities, levels, world (no DOM at all)
src/game/             canvas renderer, bitmap font, shell, audio
src/test/api.js       window.BunnyTest
tests/engine.test.mjs node:test suite (28 tests, headless)
public/               what gets served
levels are in src/core/levels.js
```

## The art pipeline

Every sprite is a **real vector illustration** in `assets/svg/`, laid out as a
horizontal strip of frames:

```
assets/svg/rabbit-run.svg   width=144 height=24 data-cell=24 data-fps=12
                            └── 6 frames of 24x24 ──┘
```

`npm run build` renders each strip at 6× with Sharp/libvips, then does two
things that turn smooth vector curves into genuine pixel art:

1. **Majority-vote downsampling.** Each output pixel takes the most common
   palette colour inside its 6×6 source block (not the average — averaging drags
   edges through the palette's mid-greys and makes everything muddy).
2. **Palette snapping.** Every pixel is forced onto the fixed 26-colour palette
   in `tools/palette.mjs`, and alpha becomes hard-edged.

Output goes to `public/assets/sprites/<name>.png` plus `manifest.json`
(frame count, cell size, fps). `build/debug/contact.png` is a 5× contact sheet
of everything, which is the fastest way to review the art.

Adding a sprite = drop in an SVG with `width`/`height`/`data-cell`, run
`npm run build`, and reference it by filename in `src/game/render.js`.

The hedgehog is the exception: it is hand-plotted as a 24x24 pixel map by
`tools/mk-hedgehog.mjs`, which emits one `<rect>` per pixel into
`assets/svg/hedgehog-walk.svg`. Authoring spines at this size as curves always
downsampled into a brown blob, so the hedgehog is plotted directly and the build
reproduces it 1:1. Edit the generator, not the SVG.

## Levels

Levels are declarative tile specs in `src/core/levels.js` — exact coordinates
instead of counting spaces:

```js
{
  id: 'meadow', width: 120, height: 12, surface: 10,
  gaps: [[16, 18]],                       // hole in the floor
  ledges: [{ x: 24, y: 14, w: 6, h: 2 }], // raised ground
  blocks: [{ x: 33, y: 12, w: 2 }],       // stone
  platforms: [{ x: 22, y: 8, w: 3 }],     // one-way
  spikes: [{ x: 44, w: 2 }],
  ents: [['P', 3, 9], ['s', 12, 9], ['o', 8, 9], ['G', 114, 9]],
}
```

They expand to ASCII maps and go through the same parser the game uses, so
`npm run preview` shows exactly what the engine sees. Entity letters: `P` spawn,
`G` Charlotte (level end), `o` carrot, `s` snail, `h` hedgehog, `m` moth, `c` checkpoint,
`J` spring, `-`/`|` moving platform.

Design rule the tests enforce: a jump rises 2.4 tiles, so **climbable steps are
at most 2 tiles tall** and gaps at most 3 tiles wide, hazards never sit inside a
ledge, and **spike runs are one tile wide** — a two-tile run leaves under 10px of
horizontal margin from a standing start, which reads as impossible.

## Test API

The whole simulation is DOM-free and deterministic (fixed 1/60 step), so the
browser exposes a synchronous driver on `window.BunnyTest`:

```js
const t = window.BunnyTest;

t.levels()                     // [{index, id, name, width, height, theme}]
t.loadLevel('grove')           // jump straight into a level
t.setAutoStep(false)           // stop the realtime loop; you own the clock
t.press('right'); t.press('jump')
t.step(30)                     // advance exactly 30 fixed frames
t.release('jump')

t.snapshot()                   // player, entities, hp, score, jumpPower, camera, status
t.teleport(x, y)
t.spawn('snail', x, y)
t.nearest('carrot')            // nearest live entity of a type
t.entities('platform')
t.tileAt(tx, ty) / t.isSolid(tx, ty)
t.killCreatures()
t.pause() / t.resume()
t.render(); t.screenshot()     // PNG data URL of the canvas
```

A complete example — verify a stomp without touching the rendering:

```js
t.loadLevel(0); t.setAutoStep(false);
t.teleport(300, 180);
t.spawn('snail', 320, 240);
t.step(60);
console.log(t.snapshot().score, t.snapshot().player.vy);
```

Pass `{"autostep": false}` style control through `setAutoStep(false)` and the
game only advances when you call `step()`.

## Tests

```bash
npm test                    # 28 headless tests: physics, hazards, checkpoints,
                            # jump power, power-jump kills, determinism, level linting
npm run playtest            # bot plays all three levels end to end
node tools/check-sprites.mjs
```

The playtest bot isn't scripted key-by-key — it uses `World.clone()` (a deep
copy of the simulation) to simulate "jump now" versus "keep running" one second
ahead and picks whichever lands safely further right. That makes it a genuine
solvability check for the levels, and it doubles as an example of what the test
API is for.

## Notes

- Physics: gravity 1500 px/s², run 132 px/s, jump 415 px/s (2.4 tiles), coyote
  time 90 ms, jump buffer 100 ms, variable jump height on release.
- Scoring: carrot +10, creature +50, and both pop a floating number that rises
  for a second. Stomped snails also bank a jump charge.
- Spike runs are two tiles wide: an ordinary jump cannot span one, a charged power
  jump clears it with room to spare, and a heart lets you tank through.
- Falling in a pit costs one heart and returns you to the last checkpoint;
  losing all three hearts respawns the level.
- Audio is synthesised with WebAudio — no sound files.
