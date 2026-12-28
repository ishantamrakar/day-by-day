// The Garden page's land (js/ui/garden/meadow/land.js) and its plants' sizes.
//
// Node only: no server, no browser.
//
// Why this exists: the maintainer's rules for the page (2026-12-28), each easy
// to lose while tuning the look. Areas are spread out, never strung in a line;
// a new area moves nobody, so you learn where things are; the meadow always
// fills the screen; a small plant never looks as big as a tree; and moving about
// is calm, the ground staying under the finger (the first trial leapt about).
// And it stays light: a phone was slowed by 5,700 tufts drawn one by one, and
// the pictures that replaced them once overflowed on a computer, every one
// drawn again every frame.
import { readFileSync } from 'node:fs';
import { areaSpots, makeView, PATCH } from '../js/ui/garden/meadow/land.js';
import { createHands } from '../js/ui/garden/meadow/hands.js';
import { SIZE } from '../js/ui/garden/meadow/meadow.js';
import { scatter } from '../js/ui/garden/meadow/small.js';
import { createWind } from '../js/ui/garden/wind.js';
import { stream } from '../js/ui/garden/rng.js';
import { makeSods } from '../js/ui/garden/meadow/sods.js';

let failed = 0;
const check = (name, ok, got = '') => { if (!ok) failed += 1; console.log(`  ${ok ? '✓' : '✗'} ${name}${ok ? '' : `: ${JSON.stringify(got)}`}`); };
console.log('Garden: the meadow\'s land');

for (const phone of [false, true]) {
  const on = phone ? 'phone' : 'computer', most = areaSpots(24, phone);
  check(`${on}: a new area moves nobody`, [1, 3, 8, 16].every((n) => JSON.stringify(areaSpots(n, phone)) === JSON.stringify(most.slice(0, n))));
  const near = most.flatMap((a, i) => most.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z)));
  check(`${on}: no two areas on one spot`, Math.min(...near) > PATCH * 1.35, Math.min(...near));
  // Across and into the distance both, from four areas on.
  const spread = [4, 6, 9, 14, 20].map((n) => { const s = areaSpots(n, phone), of = (k) => Math.max(...s.map((p) => p[k])) - Math.min(...s.map((p) => p[k])); return [n, of('x'), of('z')]; });
  check(`${on}: never a line, whatever their number`, spread.every(([, x, z]) => x > PATCH * 1.5 && z > PATCH * 1.2 && x / z < 5 && z / x < 5), spread);

  const [W, H] = phone ? [390, 844] : [1440, 900];
  const off = [1, 3, 5, 8, 16, 24].flatMap((n) => {
    const spots = areaSpots(n, phone), v = makeView({ W, H, spots, phone }), all = v.fit(), one = v.camera(spots[n - 1].x, 4, spots[n - 1].z - PATCH);
    return [all, one].flatMap((c) => {
      const out = [];
      if (Math.abs(c.Y(v.crest) - v.horizon) > 1) out.push([n, 'crest', c.Y(v.crest)]);
      if (c.Y(c.frontZ) < H - c.foot - 12) out.push([n, 'foot', c.Y(c.frontZ)]);
      if (Math.abs(c.zAt(c.Y(c.frontZ + 1)) - c.frontZ - 1) > 1e-6) out.push([n, 'zAt']);
      return out;
    }).concat(spots.filter((s) => { const x = all.X(s.x, s.z); return x < 0 || x > W; }).map((s) => [n, 'area out of sight', s.x]));
  });
  check(`${on}: near or far, the land fills the screen, and all the way out shows every area`, off.length === 0, off);
}

// Moving about by hand, at 60 frames a second.
{
  const W = 390, H = 844, spots = areaSpots(8, true), view = makeView({ W, H, spots, phone: true }), far = view.fit(), near = view.camera(spots[0].x, 700 / (W / 2.35), view.front);
  const hand = () => { const h = createHands({ view, far, near }); let t = 0; const o = { h, cams: [], frame(n = 1) { for (let i = 0; i < n; i++) { t += 16; const c = h.step(16); if (c) o.cams.push(c); } return h.camera(); }, down(x, y) { h.down(1, x, y, t); }, move(x, y) { h.move(1, x, y, t); o.frame(); }, up() { return h.up(1, t); }, tap(x, y) { o.down(x, y); o.frame(4); const r = o.up(); o.frame(6); return r; } }; return o; };
  const doubleSlide = (o, dy) => { o.tap(200, 600); o.down(200, 600); for (let i = 1; i <= 30; i++) o.move(200, 600 + dy * i / 30); o.frame(40); o.up(); o.frame(60); };

  const a = hand();
  check('one tap is a tap, and moves nothing', !!a.tap(200, 600) && a.cams.length === 0);
  const b = hand(); doubleSlide(b, 200);
  const into = b.h.zoomed(); doubleSlide(b, -400);
  check('double tap, hold and slide: down comes nearer, up steps back', into > .4 && b.h.zoomed() === 0, [into, b.h.zoomed()]);
  const c = hand(); c.tap(200, 600); c.tap(200, 600); c.frame(80);
  check('a double tap alone comes one step nearer', Math.abs(c.h.zoomed() - .4) < .01, c.h.zoomed());

  const d = hand(); doubleSlide(d, 200); d.frame(60);
  d.down(200, 600); d.move(188, 600); // past the slop: held from here
  const held = d.h.camera(), z = held.zAt(600), x = held.xAt(188, z);
  for (let i = 1; i <= 20; i++) d.move(188 - i * 3, 600 + i);
  d.frame(40);
  const now = d.h.camera();
  check('the ground stays under the finger', Math.abs(now.X(x, z) - 128) < 3 && Math.abs(now.Y(z) - 620) < 3, [now.X(x, z), now.Y(z)]);

  const e = hand(); doubleSlide(e, 200); e.cams.length = 0;
  e.down(300, 600); for (let i = 1; i <= 10; i++) e.move(300 - i * 10, 600);
  const last = e.h.camera(), moved = e.cams.length;
  e.up(); e.frame(60);
  check('letting go stops it at once: no glide', e.cams.length === moved && e.h.camera().x === last.x, [moved, e.cams.length]);
  const steps = e.cams.slice(1).map((k, i) => Math.abs(k.x - e.cams[i].x) * k.s(k.zAt(600)));
  check('…and until then it moves just as far as the finger, never leaping', steps.every(p => Math.abs(p - 10) < 1), steps);
}

// The grass while the view moves, counted on canvases that only count.
{
  let drawn = 0;
  const g = new Proxy({}, { get: (_, k) => (k === 'drawImage' ? () => { drawn++; } : () => ({ addColorStop() {} })), set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => g }) };
  for (const [name, W, H, phone] of [['phone', 390, 844, true], ['computer', 1440, 900, false], ['large computer', 1920, 1080, false]]) {
    const spots = areaSpots(8, phone), view = makeView({ W, H, spots, phone }), all = view.fit(), tones = { near: [90, 150, 90], far: [170, 200, 160], dim: 0 };
    const tufts = scatter({ view, spots, areas: spots.map(() => ({ shade: [120, 90, 200] })), tones, half: view.reach + 7 }).filter(o => !o.stone);
    let singly = 0;
    const turf = makeSods(tufts, { draw: () => { singly++; } });
    const look = (cam) => { drawn = singly = 0; turf.next(); turf.sods.forEach(s => turf.draw(g, s, cam, 1.5, W, H)); return drawn + singly; };
    const pieces = [all.dist, all.dist * .7, all.dist * .45].map((dist) => {
      const cam = view.camera(0, dist), before = tufts.filter(o => o.z - cam.cz > .6 && Math.abs(cam.X(o.x, o.z) - W / 2) < W / 2 && o.h * cam.s(o.z) >= 3 && cam.Y(o.z) - o.h * cam.s(o.z) < H).length;
      for (let i = 0; i < 80; i++) look(cam); // until every sod is drawn at this size
      return [before, look(cam)];
    });
    if (phone) check(`${name}: moving draws the grass in under a fifth as many pieces from afar`, pieces[0][1] < pieces[0][0] / 5, pieces);
    // Sods drawn again every frame would be more pieces than the tufts alone.
    check(`${name}: near or far, in about half as many at most, none of it drawn again each frame`, pieces.every(([before, now]) => now < before * .56), pieces);
  }
  delete globalThis.document;
}

// Drawing through a curved clip() took Safari 27 ms of a frame's 34, and Chromium,
// which the other suites run in, shows nothing of it (2026-12-28).
{
  const src = ['meadow', 'ground', 'sods'].filter(f => /\.clip\(/.test(readFileSync(new URL(`../js/ui/garden/meadow/${f}.js`, import.meta.url), 'utf8')));
  check('nothing is drawn through a clip()', src.length === 0, src);
}

// The wind here comes in gusts, now and then, and passes some plants by (maintainer, 2026-12-28).
{
  let still = 0, all = 0;
  const met = [];
  for (let seed = 1; seed <= 12; seed++) {
    const air = createWind({ rng: stream(seed), width: () => 390, gusts: true });
    let gust = new Set();
    for (let t = 0; t < 900; t += .1) {
      let any = false;
      for (let i = 0; i < 26; i++) if (Math.abs(air.wind(i * 15, t, i)) > .02) { any = true; gust.add(i); }
      all++;
      if (any) continue;
      still++;
      if (gust.size) { met.push(gust.size); gust = new Set(); }
    }
  }
  check('the air is quite still most of the time', still / all > .8 && still / all < .99, still / all);
  const some = met.filter(n => n < 26).length / met.length;
  check('a gust passes some plants by', met.length > 60 && some > .9, [met.length, some]);
}

// As they stand on the page, every kind.
const { sprites } = JSON.parse(readFileSync(new URL('../art/flora-large/manifest.json', import.meta.url), 'utf8'));
const kinds = [...new Set(Object.keys(sprites).filter((k) => /-2$/.test(k)).map((k) => k.slice(0, -2)))];
const tall = (kind, z) => sprites[`${kind}-${z}`].h * sprites[`${kind}-${z}`].scale * SIZE[z];
const wrong = kinds.map((k) => [k, tall(k, 0) / tall(k, 2), tall(k, 1) / tall(k, 2)]).filter(([, small, shrub]) => small > .27 || shrub > .58 || small > shrub * .7);
check('a small is about a quarter of its tree at most, and a shrub not much over half', kinds.length >= 11 && wrong.length === 0, wrong);
const mean = (z) => kinds.reduce((n, k) => n + tall(k, z), 0) / kinds.length;
check('…and over all kinds about a fifth, and under half', mean(0) / mean(2) < .22 && mean(1) / mean(2) < .47, [mean(0) / mean(2), mean(1) / mean(2)]);

if (failed) { console.error(`❌ Garden: the meadow's land: ${failed} failure(s)`); process.exit(1); }
console.log('✅ Garden: the meadow\'s land');
