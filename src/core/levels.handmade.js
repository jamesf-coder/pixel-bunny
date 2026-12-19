// Hand-crafted levels 4-20, each with its own theme and signature idea.
//
// Levels are authored with small cursor-based moves (gap, ledge, platform,
// spring, mover…) instead of counting spaces in ASCII maps. The cursor `x` is
// the next free column, so every coordinate below is exact; buildRows() then
// expands the spec into the same ASCII format the parser reads.
//
// Design rules (enforced by tests): gaps at most 3 tiles, climbable steps at
// most 2 tiles, spike runs exactly 2 tiles with a snail nearby to bank a charge,
// and every moving platform carries a carrot. `npm run playtest` runs the bot
// across all of them.

export function authorLevel(meta, draw) {
  const { height, surface } = meta;
  const spec = {
    ...meta,
    gaps: [],
    ledges: [],
    blocks: [],
    platforms: [],
    spikes: [],
    ents: [],
  };
  let x = 3;

  // grid row of an entity that stands `up` rows above the ground
  const yAt = (up) => surface - 1 - up;

  const b = {
    get x() { return x; },
    at(nx) { x = nx; return b; },
    adv(n = 1) { x += n; return b; },

    // place any entity at cursor+dx, standing `up` rows above the ground
    put(ch, dx = 0, up = 0) {
      spec.ents.push([ch, x + dx, yAt(up)]);
      if (typeof process !== 'undefined' && process.env && process.env.LEVELS_DEBUG_ENTS) {
        spec.entSrc = spec.entSrc || new Map();
        const frames = (new Error().stack || '').split('\n');
        const caller = frames.find((l) => {
          const m = l.match(/levels\.handmade\.js:(\d+):/);
          return m && Number(m[1]) > 80;
        });
        spec.entSrc.set(`${x + dx},${yAt(up)}`, (caller || '').trim());
      }
      return b;
    },
    carrot(dx = 0, up = 0) { return b.put('o', dx, up); },
    snail(dx = 0, up = 0) { return b.put('s', dx, up); },
    hog(dx = 0, up = 0) { return b.put('h', dx, up); },
    moth(dx = 0, up = 5) { return b.put('m', dx, up); },
    spring(dx = 0, up = 0) { return b.put('J', dx, up); },
    checkpoint(dx = 0) { return b.put('c', dx, 0); },
    spawn(dx = 0) { return b.put('P', dx, 0); },
    goal(dx = 0) { return b.put('G', dx, 0); },

    // pit of w tiles. `pad` puts one-tile stepping platforms across it at that
    // height (lily pads in the pond, planks on the pier)
    gap(w, opts = {}) {
      const start = x;
      spec.gaps.push([start, start + w]);
      if (opts.pad !== undefined) {
        const gapW = opts.padW || 1;
        for (let i = 1; i + gapW <= w; i += gapW + 1) {
          spec.platforms.push({ x: start + i, y: surface - opts.pad, w: gapW });
        }
      }
      x += w;
      return b;
    },

    // solid block sitting on the ground
    ledge(w, h = 1) { spec.ledges.push({ x, y: surface - h, w, h }); x += w; return b; },

    // floating solid slab: `w` wide, `h` thick, its bottom `up` rows above ground
    slab(w, h = 2, up = 3) { spec.ledges.push({ x, y: surface - h - up, w, h }); x += w; return b; },

    // one-way platform, `w` wide, its top `up` rows above the ground
    plat(w, up = 2) { spec.platforms.push({ x, y: surface - up, w }); x += w; return b; },

    // stack of one-way platforms at the cursor, one per `up` value
    tower(ups, w = 3) {
      for (const up of ups) spec.platforms.push({ x, y: surface - up, w });
      x += w;
      return b;
    },

    // ground spikes, w wide, optionally on top of a ledge of height `onLedge`
    spikes(w = 2, onLedge = 0) { spec.spikes.push({ x, w, y: surface - 1 - onLedge }); x += w; return b; },

    // moving platforms (sweep +-3 tiles horizontally, +-2 vertically)
    moverX(up = 2) { spec.ents.push(['-', x, surface - up]); return b; },
    moverY(up = 4) { spec.ents.push(['|', x, surface - up]); return b; },
  };

  draw(b);
  spec.width = meta.width || x + 4;
  spec.par = meta.par || Math.round(spec.width * 0.52 + 6);
  return spec;
}

// ------------------------------------------------------------ level 4: pond --
const SNAIL_POND = authorLevel({
  id: 'pond', name: 'Snail Pond', theme: 'pond', height: 12, surface: 10,
  subtitle: 'Lily pads over the water. The snails have found their voice.',
}, (b) => {
  b.spawn();
  b.carrot(3).carrot(5).snail(7);
  b.adv(9);
  b.gap(2).carrot(-2, 2).carrot(-1, 2);
  b.adv(6).carrot(-3).snail(-2).hog(-1);
  b.gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(6).checkpoint(1).carrot(4);
  b.adv(5).ledge(2, 1).carrot(-1, 1);
  b.adv(3).snail(-1);
  b.gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(5).snail(0).carrot(3);
  b.adv(5).ledge(3, 2).carrot(0, 2).carrot(2, 2);
  b.adv(4).spring(0).adv(1).carrot(1, 4).carrot(2, 4);
  b.plat(3, 2).carrot(1, 1);
  b.adv(4).hog(-1);
  b.gap(2).carrot(-2, 2);
  b.adv(6).checkpoint(0).snail(2);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).snail(-1);
  b.gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(5).carrot(1).carrot(3);
  b.adv(6).spring(0).adv(1).carrot(0, 4);
  b.plat(3, 3).carrot(1, 1);
  b.adv(4).snail(-1);
  b.gap(2).carrot(-2, 2);
  b.adv(5).ledge(2, 1).carrot(-1, 1);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).goal();
});

// --------------------------------------------------------- level 5: blossom --
const BUTTERFLY_FARM = authorLevel({
  id: 'blossom', name: 'Butterfly Farm', theme: 'blossom', height: 12, surface: 10,
  subtitle: 'Flower towers and drifting butterflies. Climb for the high carrots.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(6).moth(0, 6).snail(3);
  b.adv(4).tower([2, 4, 6], 3).carrot(1, 1).carrot(1, 3).carrot(1, 5);
  b.adv(3).moth(0, 7);
  b.gap(2).carrot(-2, 3);
  b.adv(5);
  b.spring(0).adv(1).carrot(0, 4);
  b.adv(3).tower([2, 4, 6], 3).carrot(0, 7);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).moth(0, 6).hog(-1);
  b.gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(5).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(3, 3).carrot(1, 1);
  b.adv(3).plat(3, 4).carrot(1, 1).moth(2, 7);
  b.adv(4).checkpoint(0);
  b.adv(3).snail(0).carrot(3);
  b.adv(5).ledge(3, 2).carrot(1, 2);
  b.adv(3).gap(2).carrot(-2, 3);
  b.adv(4).tower([2, 4], 3).carrot(0, 1).carrot(0, 3);
  b.adv(4).snail(0).carrot(2);
  b.adv(4).ledge(2, 1).carrot(-1, 1).moth(1, 4);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).moth(1, 6).gap(2).carrot(-2, 3);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).goal();
});

// -------------------------------------------------------- level 6: mushroom --
const MUSHROOM_HOLLOW = authorLevel({
  id: 'mushroom', name: 'Mushroom Hollow', theme: 'mushroom', height: 14, surface: 12,
  subtitle: 'Bouncy hollow, big steps. Springs are your friends down here.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(6).hog(0).snail(3);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).spring(0).adv(1).carrot(0, 4).carrot(1, 5);
  b.adv(3).slab(4, 2, 5).carrot(1, 2).carrot(2, 2);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).ledge(3, 2).carrot(0, 2).hog(2, 2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(5).checkpoint(0).snail(2);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(3).snail(0).adv(2).spikes(2).carrot(-2, 2).carrot(-3, 3);
  b.adv(5).snail(0).carrot(2);
  b.adv(4).ledge(3, 2).carrot(0, 2).carrot(8, 0);
  b.adv(4).spring(0).adv(1).carrot(0, 5);
  b.adv(3).slab(4, 2, 5).carrot(1, 2).hog(2, 2);
  b.adv(3).gap(3).carrot(-2, 3);
  b.adv(5).checkpoint(0).moth(0, 6);
  b.adv(4).snail(0).carrot(3);
  b.adv(4).ledge(2, 1);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).spring(0).adv(1).carrot(0, 4);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).goal();
});


// ----------------------------------------------------------- level 7: crystal --
const CRYSTAL_CAVERN = authorLevel({
  id: 'crystal', name: 'Crystal Cavern', theme: 'crystal', height: 14, surface: 12,
  subtitle: 'Deep underground the crystals hum. Watch the spikes and trust the movers.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(6).snail(0).carrot(4);
  b.adv(3).slab(4, 2, 4).carrot(1, 2).carrot(2, 2);
  b.adv(4).snail(0).adv(3).spikes(2).carrot(-2, 3);
  b.adv(5).checkpoint(0).carrot(2);
  b.adv(4).moverX(3).carrot(2, 5).adv(2);
  b.adv(3).ledge(3, 2).carrot(0, 2).hog(2, 2);
  b.adv(4).snail(0).adv(3).spikes(2);
  b.adv(5).moverY(5).carrot(2, 7).adv(2);
  b.adv(3).slab(4, 2, 6).carrot(1, 2).moth(2, 8);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).adv(3).spikes(2);
  b.adv(5).slab(3, 2, 4).carrot(1, 2);
  b.adv(4).moverX(3).carrot(2, 5).adv(2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(4).ledge(3, 2).carrot(1, 2).carrot(6, 0);
  b.adv(4).snail(0).adv(3).spikes(2);
  b.adv(6).carrot(0).carrot(2);
  b.adv(3).goal();
});

// ------------------------------------------------------------ level 8: clouds --
const CLOUDTOP_CLIMB = authorLevel({
  id: 'clouds', name: 'Cloudtop Climb', theme: 'clouds', height: 14, surface: 12,
  subtitle: 'Nothing but sky and stepping platforms. Do not look down.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(3).gap(3, { pad: 2 }).carrot(-2, 4);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(3, 4).carrot(1, 1);
  b.adv(3).plat(3, 2).carrot(1, 1).moth(2, 5);
  b.adv(3).gap(2).carrot(-2, 3);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).tower([2, 4, 6], 3).carrot(1, 1).carrot(1, 3).carrot(1, 5);
  b.adv(3).gap(3, { pad: 2 });
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).moverX(3).carrot(2, 5).adv(2);
  b.adv(3).gap(3, { pad: 2 }).carrot(-2, 4);
  b.adv(4).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).checkpoint(0).moth(0, 6);
  b.adv(3).snail(0).carrot(3);
  b.adv(3).gap(2).carrot(-2, 3);
  b.adv(4).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(3).gap(3, { pad: 2 });
  b.adv(5).carrot(0).carrot(2);
  b.adv(3).plat(3, 2).carrot(1, 1).moth(1, 5);
  b.adv(4).gap(3, { pad: 2 }).carrot(-2, 4);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(3, 4).carrot(1, 1);
  b.adv(3).goal();
});

// ------------------------------------------------------------ level 9: autumn --
const PUMPKIN_PATCH = authorLevel({
  id: 'autumn', name: 'Pumpkin Patch', theme: 'autumn', height: 14, surface: 12,
  subtitle: 'Rolling hills and ripe pumpkins. Hedgehogs guard the harvest.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(5).ledge(4, 1).carrot(1, 1).carrot(3, 1);
  b.adv(3).hog(0).carrot(3);
  b.adv(4).ledge(3, 2).carrot(1, 2).hog(2, 0);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(5).snail(0).carrot(3);
  b.adv(3).moverX(2).carrot(2, 4).adv(2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(4).ledge(5, 1).carrot(1, 1).carrot(4, 1);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(3, 4).carrot(1, 1);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).hog(0).snail(3);
  b.adv(4).checkpoint(0);
  b.adv(3).ledge(3, 2).carrot(1, 2);
  b.adv(3).moverX(2).carrot(2, 4).adv(2);
  b.adv(4).snail(0).carrot(3);
  b.adv(4).ledge(4, 1).carrot(1, 1).hog(3, 1);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(5).carrot(0).carrot(2);
  b.adv(3).ledge(4, 1).carrot(1, 1).hog(2, 1);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).moverX(2).carrot(2, 4).adv(2);
  b.adv(3).snail(0).carrot(2);
  b.adv(3).goal();
});

// ------------------------------------------------------------ level 10: frost --
const FROSTY_RIDGE = authorLevel({
  id: 'frost', name: 'Frosty Ridge', theme: 'frost', height: 16, surface: 14,
  subtitle: 'Long leaps over frozen rock. Keep your footing on the ice.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(5).hog(0).carrot(3);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).ledge(3, 2).carrot(1, 2);
  b.adv(3).snail(0).carrot(3);
  b.adv(4).gap(2).carrot(-2, 2);
  b.adv(5).checkpoint(0).hog(2);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(3, 4).carrot(1, 1);
  b.adv(3).gap(3).carrot(-2, 3);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).moverX(2).carrot(2, 4).adv(2);
  b.adv(4).snail(0).carrot(3);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(4).ledge(3, 2).carrot(1, 2).carrot(8, 0);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(3, 4).carrot(1, 1).moth(2, 7);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(5).snail(0).carrot(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(4).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(5).carrot(0).carrot(2);
  b.adv(3).ledge(3, 2).carrot(1, 2);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).hog(0).carrot(2);
  b.adv(3).goal();
});

// ----------------------------------------------------------- level 11: bamboo --
const BAMBOO_GROVE = authorLevel({
  id: 'bamboo', name: 'Bamboo Grove', theme: 'bamboo', height: 16, surface: 14,
  subtitle: 'Climb the stalks, up and up. The carrots are worth the height.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).tower([2, 4, 6, 8], 3).carrot(1, 1).carrot(1, 3).carrot(1, 5).carrot(1, 7);
  b.adv(3).plat(3, 8).carrot(1, 1).moth(2, 10);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(4).ledge(3, 2).carrot(1, 2);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 5).carrot(1, 1).carrot(2, 1);
  b.adv(3).gap(3, { pad: 2 }).carrot(-2, 4);
  b.adv(4).snail(0).carrot(3);
  b.adv(4).tower([2, 4], 3).carrot(1, 1).carrot(1, 3).moth(2, 6);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).moverX(3).carrot(2, 5).adv(2);
  b.adv(4).snail(0).carrot(3);
  b.adv(3).tower([2, 4, 6], 3).carrot(1, 1).carrot(1, 3).carrot(1, 5);
  b.adv(3).gap(3).carrot(-2, 3);
  b.adv(5).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).tower([2, 4], 3).carrot(1, 1).carrot(1, 3).moth(2, 6);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(3).goal();
});

// ---------------------------------------------------------- level 12: lantern --
const LANTERN_LAGOON = authorLevel({
  id: 'lantern', name: 'Lantern Lagoon', theme: 'lantern', height: 16, surface: 14,
  subtitle: 'Night falls over the water. The lanterns show the way across.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(3, 4).carrot(1, 1);
  b.adv(3).gap(3).carrot(-2, 3);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(4).moverY(5).carrot(2, 7).adv(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).carrot(3);
  b.adv(3).moverX(3).carrot(2, 5).adv(2);
  b.adv(4).checkpoint(0).moth(0, 6);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).ledge(3, 2).carrot(1, 2);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).hog(0).snail(3);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).moverX(3).carrot(2, 5).adv(2);
  b.adv(4).hog(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(3).goal();
});

// ------------------------------------------------------------- level 13: honey --
const HONEY_HILLS = authorLevel({
  id: 'honey', name: 'Honey Hills', theme: 'honey', height: 16, surface: 14,
  subtitle: 'Bees everywhere and honey on every hill. Mind the springs.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(3, 2).carrot(1, 2);
  b.adv(3).spring(0).adv(1).carrot(0, 5).carrot(1, 6);
  b.adv(3).slab(4, 2, 5).carrot(1, 2).carrot(2, 2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).checkpoint(0).hog(1);
  b.adv(2).spring(0).adv(1).carrot(0, 4);
  b.adv(3).tower([2, 4, 6], 3).carrot(1, 1).carrot(1, 3).carrot(1, 5);
  b.adv(3).gap(3, { pad: 2 }).carrot(-2, 4);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(3, 2).carrot(1, 2).carrot(8, 0);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).moverX(2).carrot(2, 4).adv(2);
  b.adv(4).hog(0).carrot(2);
  b.adv(3).goal();
});

// ----------------------------------------------------------- level 14: orchard --
const ENCHANTED_ORCHARD = authorLevel({
  id: 'orchard', name: 'Enchanted Orchard', theme: 'orchard', height: 16, surface: 14,
  subtitle: 'Hop from treetop to treetop. The moths want the apples too.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(4).moth(0, 6).carrot(2);
  b.adv(3).tower([2, 4, 6], 3).carrot(1, 1).carrot(1, 3).carrot(1, 5);
  b.adv(3).gap(3).carrot(-2, 4);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1).moth(2, 7);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).hog(0).carrot(3);
  b.adv(3).slab(4, 2, 4).carrot(1, 2).carrot(2, 2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).checkpoint(0).moth(0, 6);
  b.adv(3).plat(4, 3).carrot(1, 1).carrot(2, 1);
  b.adv(3).gap(3).carrot(-2, 3);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(3, 2).carrot(1, 2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).tower([2, 4], 3).carrot(1, 1).carrot(1, 3).moth(2, 6);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).goal();
});

// ------------------------------------------------------------- level 15: ruins --
const RUSTY_RUINS = authorLevel({
  id: 'ruins', name: 'Rusty Ruins', theme: 'ruins', height: 16, surface: 14,
  subtitle: 'Old stones and older traps. Every spike run needs a banked charge.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(6).snail(0).carrot(4);
  b.adv(3).slab(4, 2, 4).carrot(1, 2).carrot(2, 2);
  b.adv(4).snail(0).adv(3).spikes(2).carrot(-2, 3).carrot(-3, 3);
  b.adv(5).checkpoint(0).carrot(2);
  b.adv(4).ledge(3, 2).carrot(1, 2).hog(2, 2);
  b.adv(3).moverY(5).carrot(2, 7).adv(2);
  b.adv(3).snail(0).adv(3).spikes(2);
  b.adv(5).moverX(3).carrot(2, 5).adv(2);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).snail(0).adv(3).spikes(2);
  b.adv(5).slab(4, 2, 5).carrot(1, 2).carrot(2, 2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(4).ledge(3, 2).carrot(1, 2).carrot(8, 0);
  b.adv(3).snail(0).adv(3).spikes(2);
  b.adv(6).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).moverX(3).carrot(2, 5).adv(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).checkpoint(0);
  b.adv(3).goal();
});

// ------------------------------------------------------------- level 16: dunes --
const DUNE_DRIFT = authorLevel({
  id: 'dunes', name: 'Dune Drift', theme: 'dunes', height: 16, surface: 14,
  subtitle: 'Mesas and moving sand. Spring up, then leap across.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(4).hog(0).carrot(2);
  b.adv(3).ledge(3, 2).carrot(1, 2);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).ledge(3, 2).carrot(1, 2);
  b.adv(3).gap(3).carrot(-2, 3);
  b.adv(4).moverX(2).carrot(2, 4).adv(2);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).snail(0).carrot(3);
  b.adv(4).ledge(3, 2).carrot(1, 2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(3, 4).carrot(1, 1);
  b.adv(3).snail(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(3).goal();
});

// ----------------------------------------------------------- level 17: firefly --
const FIREFLY_MARSH = authorLevel({
  id: 'firefly', name: 'Firefly Marsh', theme: 'firefly', height: 16, surface: 14,
  subtitle: 'The marsh glows after dark. Lily pads and long shadows.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).hog(0).carrot(3);
  b.adv(3).moverX(2).carrot(2, 4).adv(2);
  b.adv(4).checkpoint(0).moth(0, 6);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(3, 2).carrot(1, 2);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).gap(2).carrot(-2, 3);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).moverX(2).carrot(2, 4).adv(2);
  b.adv(4).hog(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(3).goal();
});

// -------------------------------------------------------------- level 18: moon --
const MOONLIT_PIER = authorLevel({
  id: 'moon', name: 'Moonlit Pier', theme: 'moon', height: 16, surface: 14,
  subtitle: 'Follow the lanterns across the bay. Mind the gap between posts.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(3).ledge(1, 2).carrot(0, 2);
  b.adv(2).gap(2).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(3).moverY(5).carrot(2, 7).adv(2);
  b.adv(3).ledge(1, 2).carrot(0, 2);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).ledge(3, 2).carrot(1, 2);
  b.adv(3).moverX(3).carrot(2, 5).adv(2);
  b.adv(4).hog(0).carrot(3);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(5).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(1, 2).carrot(0, 2);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).moverX(3).carrot(2, 5).adv(2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(3).goal();
});

// ----------------------------------------------------------- level 19: rainbow --
const RAINBOW_RIDGE = authorLevel({
  id: 'rainbow', name: 'Rainbow Ridge', theme: 'rainbow', height: 18, surface: 16,
  subtitle: 'Every trick you have learned, one after another.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).ledge(2, 1).carrot(-1, 1);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(3).snail(0).adv(3).spikes(2).carrot(-2, 3);
  b.adv(5).moverX(3).carrot(2, 5).adv(2);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).ledge(3, 2).carrot(1, 2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(3).moverY(5).carrot(2, 7).adv(2);
  b.adv(3).snail(0).adv(3).spikes(2);
  b.adv(5).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(3, 4).carrot(1, 1).moth(2, 7);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(3).gap(3).carrot(-2, 3);
  b.adv(4).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).snail(0).adv(3).spikes(2);
  b.adv(5).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(3).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1);
  b.adv(4).hog(0).carrot(2);
  b.adv(3).goal();
});

// ----------------------------------------------------------- level 20: starfall --
const STARFALL_SUMMIT = authorLevel({
  id: 'starfall', name: 'Starfall Summit', theme: 'starfall', height: 18, surface: 16,
  subtitle: 'The last climb. Look up: the stars are falling for you.',
}, (b) => {
  b.spawn();
  b.adv(4).carrot(0).carrot(3);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).tower([2, 4, 6], 3).carrot(1, 1).carrot(1, 3).carrot(1, 5);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(3).snail(0).adv(3).spikes(2).carrot(-2, 3);
  b.adv(5).moverX(3).carrot(2, 5).adv(2);
  b.adv(3).ledge(3, 2).carrot(1, 2).carrot(8, 0);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).moverY(5).carrot(2, 7).adv(2);
  b.adv(4).checkpoint(0).snail(2);
  b.adv(3).spring(0).adv(1).carrot(0, 5);
  b.adv(3).plat(4, 4).carrot(1, 1).carrot(2, 1).moth(2, 7);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(4).snail(0).adv(3).spikes(2);
  b.adv(5).ledge(3, 2).carrot(1, 2);
  b.adv(3).gap(3, { pad: 1 }).carrot(-2, 2);
  b.adv(4).checkpoint(0).hog(2);
  b.adv(3).tower([2, 4], 3).carrot(1, 1).carrot(1, 3);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).spring(0).adv(1).carrot(0, 4);
  b.adv(3).plat(3, 4).carrot(1, 1);
  b.adv(3).gap(3).carrot(-2, 3);
  b.adv(5).carrot(0).carrot(2);
  b.adv(3).gap(2).carrot(-2, 2);
  b.adv(4).snail(0).carrot(2);
  b.adv(3).ledge(2, 1).carrot(-1, 1);
  b.adv(3).gap(3).carrot(-2, 3).carrot(-1, 3);
  b.adv(3).goal();
});

export const HANDMADE_LEVEL_SPECS = [
  SNAIL_POND,
  BUTTERFLY_FARM,
  MUSHROOM_HOLLOW,
  CRYSTAL_CAVERN,
  CLOUDTOP_CLIMB,
  PUMPKIN_PATCH,
  FROSTY_RIDGE,
  BAMBOO_GROVE,
  LANTERN_LAGOON,
  HONEY_HILLS,
  ENCHANTED_ORCHARD,
  RUSTY_RUINS,
  DUNE_DRIFT,
  FIREFLY_MARSH,
  MOONLIT_PIER,
  RAINBOW_RIDGE,
  STARFALL_SUMMIT,
];