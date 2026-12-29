// UI: the small things that cover the Garden page's ground: tufts of grass,
// wildflowers and stones. Each is a little picture drawn once; the meadow is
// thousands of them, so nowhere is empty (maintainer, 2026-12-28).

import { css, mix } from '../color.js';
import { stream, between } from '../rng.js';
import { NEAREST, brook, noise, share } from './land.js';

const TAU = Math.PI * 2, WHITE = [255, 255, 255];
const clamp = v => Math.min(255, Math.max(0, v));
const SOD = 2, ROWS = 2;                       // the grass one sods.js picture holds: trees across, rows
export const TUFT = { w: 60, h: 48, foot: 47 }; // a picture, in its own px
const SHARP = [2, .75]; // near ones, and far ones, which are most of them

// flower: its colour, or null for grass alone.
function drawTuft(flower, col, seed, sharp) {
  const c = document.createElement('canvas'), q = stream(seed);
  c.width = TUFT.w * sharp;
  c.height = TUFT.h * sharp;
  const x = c.getContext('2d');
  x.scale(sharp, sharp);
  const n = 9 + Math.floor(q() * 6);
  for (let i = 0; i < n; i++) {
    const f = (i + .5) / n - .5, h = (18 + 26 * q()) * (1 - Math.abs(f) * .8), lean = f * 26 + (q() - .5) * 9, bx = 30 + f * 15, lift = (q() - .5) * 26, w = .9 + q() * .7;
    const g = x.createLinearGradient(0, 47, 0, 47 - h);
    g.addColorStop(0, css(col.map(v => clamp(v * .78 + lift * .4)), .55));
    g.addColorStop(1, css(mix(col.map(v => clamp(v + lift)), WHITE, .28), .95));
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(bx - w, 47);
    x.quadraticCurveTo(bx + lean * .3 - w * .6, 47 - h * .6, bx + lean, 47 - h);
    x.quadraticCurveTo(bx + lean * .3 + w * .9, 47 - h * .55, bx + w, 47);
    x.fill();
  }
  if (!flower) return c;
  for (let i = 2 + Math.floor(q() * 3); i > 0; i--) {
    const hx = 14 + 32 * q(), hy = 6 + 17 * q(), r = 2.1 + 1.5 * q(), petals = 5 + Math.floor(q() * 2), turn = q() * 6;
    x.strokeStyle = css(col, .8);
    x.lineWidth = .8;
    x.beginPath();
    x.moveTo(30 + (hx - 30) * .3, 47);
    x.quadraticCurveTo(30 + (hx - 30) * .5, 28, hx, hy);
    x.stroke();
    for (let p = 0; p < petals; p++) {
      const a = turn + p / petals * TAU;
      x.fillStyle = css(mix(flower, WHITE, .25 + .3 * q()), .92);
      x.beginPath();
      x.ellipse(hx + Math.cos(a) * r, hy + Math.sin(a) * r * .75, r * .85, r * .55, a, 0, TAU);
      x.fill();
    }
    x.fillStyle = css([255, 226, 130], .95);
    x.beginPath();
    x.arc(hx, hy, r * .42, 0, TAU);
    x.fill();
  }
  return c;
}
const tuft = (flower, col, seed) => SHARP.map(s => drawTuft(flower, col, seed, s));

// → [{ x, z, h, pics: [near, far], a, row, cell }] and stones, furthest first.
export function scatter({ view, spots, areas, tones, half }) {
  const { near, far, dim } = tones;
  const greens = [near, mix(near, WHITE, dim ? .06 : .16), mix(near, far, .5)].map(c => mix(c, dim ? [120, 190, 170] : [70, 140, 96], dim ? .16 : .22));
  const wild = dim ? [[190, 206, 236], [170, 180, 220], [210, 196, 170]] : [[255, 255, 255], [255, 238, 176], [226, 214, 250]];
  const plain = greens.flatMap((c, i) => [0, 1, 2].map(j => tuft(null, c, i * 10 + j)));
  const flowers = wild.flatMap((w, i) => [0, 1].map(j => tuft(w, greens[i], 50 + i * 10 + j)));
  const own = areas.map((a, i) => {
    const c = mix(a.shade, greens[0], dim ? .5 : .42);
    return { grass: [0, 1, 2].map(j => tuft(null, c, 100 + i * 10 + j)), blooms: [0, 1].map(j => tuft(mix(a.shade, WHITE, dim ? .1 : .25), c, 200 + i * 10 + j)) };
  });
  const out = [], q = stream(77), across = .118, deep = .074;
  for (let z = NEAREST; z < view.crest; z += deep) {
    // Always the same number of draws a place, so nothing moves when the land grows.
    for (let i = Math.ceil(-half / across); i * across < half; i++) {
      const r = stream(Math.round(z / deep) * 4099 + i * 7), X = i * across + (r() - .5) * .12, Z = z + (r() - .5) * deep, luck = r(), pick = r(), which = r(), tall = r();
      const wet = Math.abs(X - brook(Z)), clump = noise(X * 1.1 + 40, Z * 1.1);
      if (wet < .125 || luck > .4 + clump * .55 + (wet < .3 ? .4 : 0)) continue;
      let at = -1, most = .25;
      spots.forEach((s, k) => { const w = share(s, k, X, Z, .55, 1.12); if (w > most) { most = w; at = k; } });
      if (at >= 0 && which > most * .85) at = -1;
      const area = at >= 0 ? areas[at] : null;
      if (area && area.empty && luck > .1) continue;
      const bloom = pick < (area ? (area.poorly ? 0 : .1) : clump > .58 ? .24 : .02), n = Math.floor(which * 97);
      out.push({
        row: Math.floor(Math.round(z / deep) / ROWS), cell: Math.floor(X / SOD), x: X, z: Z, h: (.05 + .1 * tall * tall + (wet < .3 ? .03 : 0) + (Z < -1 ? .03 : 0)) * (bloom ? 1.15 : 1), a: area && area.poorly ? .5 : 1,
        pics: bloom ? (area ? own[at].blooms[n % 2] : flowers[Math.floor(clump * 60) % 6]) : area ? own[at].grass[n % 3] : plain[n % 9],
      });
    }
  }
  for (let z = -1; z < view.crest - .5; z += .16) {
    if (q() >= .42) continue;
    const side = q() < .5 ? -1 : 1;
    out.push({ stone: true, x: brook(z) + side * between(q, .15, .3), z, w: between(q, .03, .1), t: q() });
  }
  return out.sort((a, b) => b.z - a.z);
}
