// The Garden page's land (js/ui/garden/meadow/land.js) and its plants' sizes.
//
// Node only: no server, no browser.
//
// Why this exists: the maintainer's rules for the page (2026-12-28), each easy
// to lose while tuning the look. Areas are spread out, never strung in a line;
// a new area moves nobody, so you learn where things are; the meadow always
// fills the screen; and a small plant never looks as big as a tree.
import { readFileSync } from 'node:fs';
import { areaSpots, makeView, PATCH } from '../js/ui/garden/meadow/land.js';
import { SIZE } from '../js/ui/garden/meadow/meadow.js';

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
