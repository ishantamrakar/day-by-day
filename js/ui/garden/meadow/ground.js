// UI: the Garden page's ground. Worked out once as a picture of the land from
// straight above, then laid down row by row: the camera never turns, so each
// row of the screen is one straight line of that picture, stretched. A view
// costs a few hundred thin drawImages, where working out every pixel for every
// view took a third of a second (2026-12-28).

import { mix } from '../color.js';
import { smooth } from '../clearing.js';
import { PATCH, NEAREST, brook, noise, rolling, share } from './land.js';

const MOST_PX = 1.5e6;  // the picture's size, at most
const FINE = 104;       // px per tree, at most
const SLICE_MS = 10;    // the page stays free while it's worked out

const breathe = () => new Promise(done => setTimeout(done));

// tones: { near, far, low, dim, gold, dirt, faded }; areas: [{ soil, shade, empty, poorly }].
// half: how far the land reaches to each side. stop() → true: give up.
export async function makeGround({ view, spots, areas, tones, half, sunSide, stop = () => false }) {
  const { near, far, low, dim, gold } = tones, z1 = view.crest + 2.5, deep = z1 - NEAREST;
  const fine = Math.min(FINE, Math.sqrt(MOST_PX / (2 * half * deep))), w = Math.ceil(2 * half * fine), h = Math.ceil(deep * fine);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  const tone = areas.map(a => (a.empty ? mix(a.shade, tones.dirt, .66) : a.poorly ? mix(a.shade, tones.faded, .6) : a.soil));
  const strength = areas.map(a => (a.empty ? .6 : dim ? .46 : .74) * (a.poorly ? .62 : 1));
  let since = performance.now();
  for (let j = 0; j < h; j++) {
    if (performance.now() - since > SLICE_MS) { await breathe(); if (stop()) return null; since = performance.now(); }
    const z = z1 - (j + .5) / fine, t = Math.min(1, Math.max(0, (z - view.front) / (view.crest - view.front))), f = t ** .8;
    const base = mix(near, far, f), haze = smooth(.45, 1.05, t) * (.62 - .22 * gold), bz = brook(z), wide = brookHalf(z);
    const here = spots.map((s, i) => i).filter(i => Math.abs(z - spots[i].z) < PATCH * 1.75);
    for (let i = 0; i < w; i++) {
      const x = (i + .5) / fine - half, n = rolling(x * .8, z * .9);
      let [r, G, b] = base;
      for (const q of here) {
        const m = share(spots[q], q, x, z, .5, 1.12) * strength[q] * (1 - f * .25);
        if (m <= 0) continue;
        r += (tone[q][0] - r) * m; G += (tone[q][1] - G) * m; b += (tone[q][2] - b) * m;
      }
      // Rolling, lit from the sun's side, with a little grain.
      const slope = (rolling(x * .8 + .12, z * .9) - n) * sunSide, grain = noise(x * 7, z * 9) - .5, blade = noise(x * 30, z * 24) - .5;
      const e = Math.abs(x - bz) / wide, bank = e < 2.6 ? (1 - smooth(1, 2.6, e)) * .34 : 0;
      const k = (1 + (n - .5) * .3 + slope * 1.1 + grain * .1 * (1 - f * .7) + blade * .13 * (1 - f) ** 1.5) * (1 - bank);
      const o = (j * w + i) * 4;
      d[o] = r * k + (low[0] - r * k) * haze;
      d[o + 1] = G * k + (low[1] - G * k) * haze;
      d[o + 2] = b * k + (low[2] - b * k) * haze;
      d[o + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);

  // Lays the land down for a camera, from the crest to the bottom of the
  // screen, or only the rows between two of the screen's.
  function lay(on, cam, y0, y1) {
    const { W, horizon } = view;
    on.imageSmoothingQuality = 'low';
    for (let y = Math.max(y0, Math.floor(horizon - 26)); y < y1;) {
      const step = y < horizon + 90 ? 1 : y < horizon + 260 ? 2 : 3;
      const z = Math.min(z1 - .02, Math.max(NEAREST + .03, cam.zAt(y + step / 2))), across = W / cam.s(z) * fine;
      const sx = (cam.xAt(0, z) + half) * fine;
      // Beyond the picture's sides (only ever at the far crest) its edge goes on.
      const from = Math.max(0, Math.min(w - 2, sx)), to = Math.max(from + 1, Math.min(w, sx + across)), px = W / across;
      on.drawImage(canvas, from, (z1 - z) * fine - .5, to - from, 1, (from - sx) * px, y, (to - from) * px, step + .5);
      y += step;
    }
  }
  return { lay, w, h };
}

export const brookHalf = z => .07 + .05 * noise(z * 1.7, 3);
