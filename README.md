# Pixel Bunny 🐰

<p align="center">
  <a href="print/pixel-bunny-poster.pdf" title="Printable A4 poster (PDF)">
    <img src="docs/screenshots/poster.png" alt="Pixel Bunny poster — play free at pixel-bunny.fun" width="480">
  </a>
</p>

<p align="center"><sub>The printable A4 poster — <a href="print/pixel-bunny-poster.pdf">click for the PDF</a></sub></p>

### [▶ Play it at pixel-bunny.fun](https://pixel-bunny.fun)

A cute 2D pixel-art side-scroller starring a white rabbit. **Twenty hand-crafted,
themed levels** of rising difficulty, bumble bees that cross the sky, springs,
moving platforms, checkpoints, a global arcade-style leaderboard and a
deterministic test API that lets you drive the game from a script. Stomping any
creature banks jump power; a separate button spends it on a spring-strength super
jump. Works on desktop and phones — no install, no sign-in.

![Pixel Bunny title screen with the global TOP SCORES panel](docs/screenshots/title.png)

<table>
<tr>
<td><img src="docs/screenshots/snail-pond.png" alt="Snail Pond — lily pads over water" width="420"></td>
<td><img src="docs/screenshots/lantern-lagoon.png" alt="Lantern Lagoon — night, moon and lantern posts" width="420"></td>
</tr>
<tr>
<td><img src="docs/screenshots/cloudtop-climb.png" alt="Cloudtop Climb — platforms above a sea of cloud" width="420"></td>
<td><img src="docs/screenshots/honey-hills.png" alt="Honey Hills — beehives and pollen" width="420"></td>
</tr>
<tr>
<td><img src="docs/screenshots/level-intro.png" alt="Level card: LEVEL 5 / 20, Butterfly Farm" width="420"></td>
<td><img src="docs/screenshots/crystal-cavern.png" alt="Crystal Cavern — cave, crystals and spikes" width="420"></td>
</tr>
</table>

<img src="docs/screenshots/mobile.png" alt="Phone landscape: thumb joystick on the left, super-jump and jump buttons on the right" width="640">

*Screenshots come straight off the game canvas (the phone layout is a real 844×390
touch-emulated capture). They live in `docs/screenshots/`. The sprite contact sheet
is `docs/art.png`, a snapshot of `build/debug/contact.png`, which every
`npm run build` regenerates.*

## Quick start

```bash
npm install          # sharp, for the art pipeline
npm run build        # SVG -> pixel-art PNGs + manifest, copies src/ into public/
npm run serve        # http://localhost:8099
```

Deployment (Cloudflare Workers Builds, `pixel-bunny.fun`): the repo commits
`public/` without `public/src/` or `public/assets/sprites/`, so the build must run
at deploy time. Workers Builds settings: build command `npm run build`, deploy
command `npx wrangler deploy`, root `/`, `NODE_VERSION=22` (sharp needs ≥18.17).
On push to `main` it rebuilds and deploys.

`wrangler.toml` declares one Worker (`pixel-bunny`) with `src/worker.js` as its
script and `./public` uploaded as static assets (binding `ASSETS`). Requests for
real files are served straight from the assets; everything else hits the Worker,
which answers `/api/leaderboard` and falls through to `ASSETS` for the rest.

The leaderboard's Workers KV namespace is declared in `wrangler.toml` as
`[[kv_namespaces]]` → binding `LEADERBOARD` (the id in there is the namespace
identifier, not a secret). It has to live in the config rather than only in the
dashboard: a deploy from `wrangler.toml` replaces the Worker's bindings with what
the config declares, so a dashboard-only binding is dropped on the next push.

`npm run dev` does both in one go.

## Controls

- **←/→ or A/D** — run (desktop)
- **Space / W / ↑ / Z** — hop (hold for a higher jump)
- **X or Shift** — super jump (spends a banked charge)
- **P** — pause · **R** — restart level · **M** — mute

Sound starts from the first key or tap; the audio context is also resumed on any
gesture or when the tab becomes visible again, so it wakes up after iOS Safari
suspends it.

On touch devices on-screen controls appear: a **thumb joystick** on the left (push
past the dead zone to run left or right — it follows your thumb, clamps at the rim
and springs back when released), a big **▲** jump button and a **✦** super-jump
button. In landscape the 16:9 stage fills the full height of the screen and the
controls sit in the bottom corners (in the letterbox bars on a 2:1+ phone), sized
to the viewport so they stay clear of the play area.

## Gameplay

Jump power: every level starts with one charge, each stomped creature banks another
(three max, shown as pips under the carrot counter) and checkpoints top you back
up.

Hearts and lives: three hearts per life, and **three lives for the whole
playthrough** — the HUD shows `LIVES n` beside the hearts and the count carries
from level to level (clearing a level keeps whatever lives you have left, `R`
restarts a level with the lives you still hold, and a fresh run from the title
resets to three). Losing all hearts costs a life and puts you back at the last
checkpoint with full hearts; losing the last life is **game over** — the run ends
and Space returns you to the title screen.

Snails spit: a snail facing you, in range (18 tiles) **and on screen**, and roughly
level, lobs a blob of slime every ~3s. It travels on a slow parabola — solved so the
arc lands where you were standing — ignores terrain entirely, and only hurts you:
one heart, with the usual invulnerability window. A blob that lands (or hits you)
leaves a green splat on the ground for a moment. **X or Shift** fires the super jump — a spring-strength launch that
spends one charge and smashes through any creature it touches. The jump key is untouched:
Space is always an ordinary hop and never spends a charge. The on-screen pad gets a
matching ✦ button on touch devices. A super jump leaves a launch burst (expanding
rings, sparks and dust at the feet) and, for the whole ascent, golden after-images of
the bunny with rising streaks and sparks behind it.

Weather: every level rolls rain, snow or wind when it loads. It is cosmetic only —
particles live in screen space and never touch the simulation.

Charlotte waits at the end of each level; touch her to finish. Finishing under par
pays a **speed bonus** of 10 points per second saved, shown on the clear card.

Bees: a bumble bee turns up every so often, crosses the whole level at a random
height and pays **200 points** if you can hit it — usually with a super jump. The
schedule is seeded per level, so it is the same every run.

Checkpoints refill hearts as well as moving your respawn point.

## Layout

```
assets/svg/             the art source: one SVG per animation strip and prop
tools/build.mjs         art pipeline + static copy of src -> public/src
tools/serve.mjs         zero-dependency static server (+ dev /api and /internal/lvlN)
tools/playtest.mjs      lookahead bot that plays every level end to end
tools/check-handmade.mjs  bot-checks levels 4-20 with counts and pit warnings (npm run levels)
tools/level-slice.mjs   nearby spec elements for a tile range (debugging)
tools/show-level.mjs    ASCII slice of a level with a column ruler
tools/probe-handmade.mjs  where does the bot stall on a handmade level, and why
tools/preview.mjs       prints each level as ASCII with a column ruler
tools/debug-bot.mjs     traces the bot frame by frame around every damage event
tools/check-sprites.mjs asserts transparency + palette purity of every PNG
tools/histogram.mjs     colour census of one sprite
tools/zoom.mjs          upscaled contact sheet of named sprites on mid-grey
tools/ascii-sprite.mjs  prints a built sprite as palette letters, pixel by pixel
tools/mk-hedgehog.mjs   rasterises the hand-plotted hedgehog into pixel-exact SVG
tools/diff-shots.mjs    pixel diff of two canvas screenshots (render-regression proof)
tools/mk-charlotte.mjs  rasterises Charlotte into pixel-exact SVG
src/worker.js           Worker entry: /api/leaderboard, /internal/lvlN, else ASSETS
src/api/leaderboard.js  leaderboard handler (GET/POST, KV, validation, rate limit)
src/core/               engine: physics, entities, levels, world (no DOM at all)
  levels.js             levels 1-3 + ASCII parser + levelFromUrl()
  levels.handmade.js    levels 4-20, written with the cursor builder
  leaderboard.js        ranking, name cleaning, profanity filter, local fallback
src/game/               canvas renderer, bitmap font, shell, audio, weather
src/test/api.js         window.BunnyTest
tests/                  node:test suites, headless (engine, leaderboard, worker/api, shortcuts)
public/                 what gets served (index.html, styles.css; build output is gitignored)
docs/                   README images: art.png (sprite sheet), screenshots/ (incl. the poster)
print/                  the printable A4 poster: PDF + PNG, with its HTML source in source/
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

Twenty hand-crafted levels, each with its own theme:

| # | Level | Theme | Idea |
|---|-------|-------|------|
| 1 | Sunny Meadow | meadow | gentle stretch, hop the gaps |
| 2 | Whispering Grove | grove | moths and hedgehogs |
| 3 | Sunset Summit | sunset | the long climb home |
| 4 | Snail Pond | pond | lily-pad stepping stones over water |
| 5 | Butterfly Farm | blossom | flower towers, climbing for high carrots |
| 6 | Mushroom Hollow | mushroom | springs and big two-tile steps |
| 7 | Crystal Cavern | crystal | cave, crystal clusters, spike runs and movers |
| 8 | Cloudtop Climb | clouds | sky-high stepping platforms, cloud sea below |
| 9 | Pumpkin Patch | autumn | rolling hills guarded by hedgehogs |
| 10 | Frosty Ridge | frost | long leaps over snow-capped rock |
| 11 | Bamboo Grove | bamboo | climb the stalks, platform towers |
| 12 | Lantern Lagoon | lantern | night falls over the water, vertical movers |
| 13 | Honey Hills | honey | beehives, springs and honey on every hill |
| 14 | Enchanted Orchard | orchard | hop from treetop to treetop |
| 15 | Rusty Ruins | ruins | stone, columns and spike corridors |
| 16 | Dune Drift | dunes | mesas and moving platforms in the sand |
| 17 | Firefly Marsh | firefly | glowing marsh, lily pads after dark |
| 18 | Moonlit Pier | moon | lantern posts across the bay |
| 19 | Rainbow Ridge | rainbow | every trick so far, mixed |
| 20 | Starfall Summit | starfall | the finale: everything, under falling stars |

![All 17 new themes, in level order (pond … starfall), row by row](docs/screenshots/themes.png)

*Levels 4-20 in order, row by row: Snail Pond, Butterfly Farm, Mushroom Hollow / Crystal
Cavern, Cloudtop Climb, Pumpkin Patch / Frosty Ridge, Bamboo Grove, Lantern Lagoon /
Honey Hills, Enchanted Orchard, Rusty Ruins / Dune Drift, Firefly Marsh, Moonlit Pier /
Rainbow Ridge, Starfall Summit.*

Levels 1-3 are declarative specs in `src/core/levels.js` (exact tile coordinates,
no counting spaces). Levels 4-20 live in `src/core/levels.handmade.js` and are
written with a tiny cursor builder, `authorLevel(meta, (b) => { ... })`, whose
moves advance a cursor `x` so every placement is exact and readable:

```js
b.spawn();
b.adv(3).carrot(0).carrot(3);        // skip 3, carrot at cursor and +3
b.gap(2);                             // pit, cursor moves past it
b.gap(3, { pad: 1 });                 // pit with a one-tile stepping pad across it
b.ledge(3, 2).carrot(1, 2);           // 3-wide, 2-tall block + carrot on top
b.tower([2, 4, 6], 3);                // stack of one-way platforms
b.spikes(2);                          // two-tile spike run (needs a banked charge)
b.spring(0).adv(1);                   // spring at cursor, then step past it
b.moverX(2) / b.moverY(5);            // moving platforms
b.snail(0) / b.hog(0) / b.moth(0, 5) / b.checkpoint(0) / b.goal();
```

Specs expand to ASCII maps and go through the same parser the game uses:
`npm run preview` prints them. Entity letters: `P` spawn, `G` Charlotte (level
end), `o` carrot, `s` snail, `h` hedgehog, `m` moth, `c` checkpoint, `J` spring,
`-`/`|` moving platform.

Design rules the tests enforce: a jump rises 2.4 tiles, so **climbable steps are
at most 2 tiles tall** and gaps at most 3 tiles wide; hazards never sit inside a
ledge; **spike runs are two tiles wide** and always come with a snail nearby so
the bot (and a player) can bank a charge for the super jump. `buildRows` also
refuses an entity that would land on a tile, and `npm run levels` additionally
warns about entities that would fall straight into a pit.

Every level opens with a title card: `LEVEL n / 20`, the level's name and its
one-line description centred over the level. There is no timer — the card waits
until the player presses jump (Space / up / W / Z, or the ▲ touch pad), then fades
out over 0.6s and the level starts. The world is held still until the fade is over
and other keys (pause, mute…) are ignored while it is up. It shows on first entry,
on the next level and on a URL shortcut — not on a mid-level restart (R).

### Jumping straight to a level (playtesting)

Open `/internal/lvl5` (or add `?level=5` to any URL) to boot straight into level
5 instead of the title screen — handy for checking one level without replaying
the earlier ones. `?level=N` works on any static host; the path form is served by
the Worker, which hands `/internal/lvlN` the game page and the page reads the
number out of the address (`base href="/"` keeps the assets loading from the
root). Out-of-range numbers are ignored and the title screen shows as usual.
Clearing the level carries on to N+1; losing every life still returns to the title.

Authoring tools:

```bash
npm run levels                    # bot-check every handmade level, with counts
node tools/level-slice.mjs honey 80 96 # nearby spec elements (debugging)
node tools/show-level.mjs honey 80 96 # ASCII slice with a column ruler
node tools/probe-handmade.mjs honey  # where does the bot stall, and why
node tools/playtest.mjs           # full playtest across all 20 levels
```

## Themes and art

Each level's `theme` names an entry in `THEMES` (`src/core/constants.js`) which
holds sky/hill palettes, the ground tile set (`grass`, `sand`, `snow`, `stone`),
the decorative props stamped on the ground, and an ambient particle kind
(petals, snow, fireflies, sparkle, spores, pollen, dust, leaves, dragonfly,
shooting stars). Optional flags add a cave backdrop, stars, a moon, water in
pits, a rainbow or a cloud sea.

Theme art: `tile-sand`, `tile-snow` and the props `prop-reed`,
`prop-lilypad`, `prop-blossom`, `prop-mushroom`, `prop-crystal`, `prop-bamboo`,
`prop-lantern`, `prop-hive`, `prop-tree`, `prop-column`, `prop-cactus`,
`prop-pumpkin`, `prop-snowpine`, `prop-post`. Every sprite goes through the same
SVG → palette-snapped PNG pipeline (`npm run build`), so they land on the fixed
palette and show up in `docs/art.png`.

## Leaderboard

The front page always carries a **TOP SCORES** panel beside the logo. When a run
ends — all lives lost, or all twenty levels cleared — a name-entry form pops over
the game-over card; saving a name puts that run on the board (every run is its
own row, old-school arcade style — playing twice with the same name puts two
scores up; top 10 runs kept) and returns to the title with the new row lit for
a few seconds. **NO THANKS** skips it and leaves the normal game-over card.

Names are cleaned (`[A-Za-z0-9 ._-]`, 2–12 chars, at least one letter) and passed
through a profanity filter in `src/core/leaderboard.js`: leet and accents are
folded (`sh1t` → `shit`), repeated letters are squeezed (`fuuuck` → `fuck`), and
the word list has two tiers so innocent names still pass — `ass`/`hell`/`spic`
only block as a whole word (Cassie, Michelle, Spice are fine) while `fuck`,
`bitch`, `asshole` and friends block anywhere.

**Storage:** the board is global via the Worker script `src/worker.js`, which
routes `/api/leaderboard` to the handler in `src/api/leaderboard.js`, backed by a
Workers KV namespace bound as `LEADERBOARD`. One KV key holds the ranked
top list; the same name cleaning, profanity filter and ranking from
`src/core/leaderboard.js` are re-run on the server because the client check is
only a convenience. No npm packages are involved — the binding arrives as `env`
and Request/Response are Workers globals.

- `GET /api/leaderboard` → `{ entries: [...] }`
- `POST /api/leaderboard` `{ name, score, level }` → `{ ok, rank, entries }`
  (validates name / score 1..100000 / level 1..20, throttles to 8 posts per IP
  per minute, server timestamps the entry)

The page fetches the board on boot and shows **GLOBAL** under the panel heading;
when the API isn't there (plain static server, offline, preview without the
binding) it quietly keeps the per-browser `localStorage` board and says
**THIS DEVICE** instead, and a score saved offline stays local. `npm run serve`
mounts the real handler against a JSON-file KV (`build/debug/kv.json`) so the
whole thing works without wrangler.

## Test API

The whole simulation is DOM-free and deterministic (fixed 1/60 step), so the
browser exposes a synchronous driver on `window.BunnyTest`. It only installs on
a local dev host (`localhost`, `127.0.0.1`, `::1`, `0.0.0.0`, `file:`) or when
the page is opened with `?debug` — on the public site `BunnyTest` is undefined:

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

t.board()                      // [{name, score, level, date}] best first
t.nameEntry()                  // {open, score} while the name form is up
t.submitName('Maya'); t.skipName()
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
npm test                    # 73 headless tests: physics, hazards, checkpoints, jump
                            # power, power-jump kills, determinism, level design rules,
                            # leaderboard ranking/filtering, the Worker API, shortcuts
npm run playtest            # lookahead bot plays all twenty levels end to end
npm run levels              # bot-checks the 17 handmade levels with entity counts
node tools/check-sprites.mjs  # transparency + palette purity of every PNG
```

The playtest bot isn't scripted key-by-key — it uses `World.clone()` (a deep
copy of the simulation) to simulate "jump now" versus "keep running" one second
ahead and picks whichever lands safely further right. That makes it a genuine
solvability check for the levels, and it doubles as an example of what the test
API is for.

## Notes

- Physics: gravity 1500 px/s², run 132 px/s, jump 415 px/s (2.4 tiles), coyote
  time 90 ms, jump buffer 100 ms, variable jump height on release.
- Scoring: carrot +10, creature +50, bee +200, plus a speed bonus under par.
  Kills and carrots pop a floating number that rises for a second. Stomping any
  creature — or ploughing through one on a super jump — banks a jump charge (snail,
  moth, bee, hedgehog alike, capped at three).
- Combos: grab or kill again within 1.5s of the last score and the payout doubles
  (1x, 2x, 4x, 8x cap). The HUD shows the multiplier with a decaying timer bar, and
  popups read `+40 x4`. Kills and pickups chain into the same combo.
- Spike runs are two tiles wide: an ordinary jump cannot span one, a charged power
  jump clears it with room to spare, and a heart lets you tank through.
- Falling in a pit costs one heart and returns you to the last checkpoint;
  losing all three hearts respawns the level.
- Audio is synthesised with WebAudio — no sound files. Blips for jumps, pickups and
  kills; filtered-noise bursts for the snail's slime (a short wet *pfft* on the way
  out, a fatter *splat* when it lands); and a continuous detuned-saw buzz that fades
  in only while a bumble bee is on screen.