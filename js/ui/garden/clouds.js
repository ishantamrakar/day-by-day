// UI: the garden's clouds: a few small ones, low on the horizon, drifting west
// to east behind the hills and the plants.
//
// They were taken out and asked back on the same day (maintainer, 2026-12-23):
// what mattered was the blank sky above them, so a whole cloud always fits
// between layout.skyTop and the horizon. Never higher.
//
// Where each one is comes from the time alone, because the scene is made anew
// every few minutes (the light, a resize) and a cloud must not jump then. Each
// crossing draws its own shape, size, height and speed.

import { stream, between } from './rng.js';
import { smooth } from './clearing.js';

const ART = new URL('../../../art/life/', import.meta.url);
// base: how far down the picture the cloud's flat underside is.
const SHAPES = [['cloud-a', 59.7], ['cloud-b', 62.7], ['cloud-c', 46.7]];
const FADE = 90; // px over which one appears, clear of the clock
const LANES = 3; // most in the sky at once
const pictures = new Map();

// Clouds are a nicety: offline before they were cached, there are none.
export async function loadClouds(dark) {
  await Promise.all(SHAPES.map(async ([name]) => {
    const key = `${name}-${dark ? 'dark' : 'light'}`;
    if (pictures.has(key)) return;
    const im = new Image();
    im.src = new URL(`${key}.webp`, ART);
    try { await im.decode(); pictures.set(key, im); } catch { /* the next build tries again */ }
  }));
}

// secs → [{ shape, x, y, k, alpha }]: x is the cloud's left edge, y its top,
// k its size against the picture.
export function createClouds({ W, layout, night }) {
  const { top, skyTop, arc } = layout, from = W * arc.x0 - 30, room = arc.hor - top;
  const length = W + FADE - from;
  return secs => Array.from({ length: LANES }, (_, lane) => {
    const period = length / 1.7 + lane * 47; // the slowest just makes it; unequal, so they never march in step
    const turn = secs / period + lane / LANES, n = Math.floor(turn);
    const rnd = stream(n * 31 + lane * 7919);
    const shape = Math.floor(rnd() * SHAPES.length), base = SHAPES[shape][1];
    const k = room / base * between(rnd, .7, 1);
    const y = skyTop + rnd() * (arc.hor - skyTop - base * k);
    const gone = (turn - n) * period * between(rnd, 1.8, 3.2);
    return { shape, x: from + gone, y, k, alpha: smooth(0, FADE, gone) * between(rnd, .85, 1) * (night ? .45 : 1) };
  }).filter(c => c.alpha > 0 && c.x < W);
}

export function drawClouds(g, clouds, dark) {
  for (const c of clouds) {
    const im = pictures.get(`${SHAPES[c.shape][0]}-${dark ? 'dark' : 'light'}`);
    if (!im) continue;
    g.globalAlpha = c.alpha;
    g.drawImage(im, c.x, c.y, im.width * c.k, im.height * c.k);
  }
  g.globalAlpha = 1;
}
