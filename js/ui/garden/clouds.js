// UI: the garden's clouds: thin veils of haze high over the trees, drifting
// west to east so slowly that you notice only later that they've moved.
//
// Light on purpose (maintainer, 2026-12-25). White baked ones couldn't be seen
// on the white page; given an outline they were blobs. So each is a handful of
// long, soft strokes in the faint blue of distant air, with no edge anywhere.
//
// Where each one is comes from the time alone, because the scene is made anew
// every few minutes (the light, a resize) and a cloud must not jump then. Each
// crossing draws its own shape, size, height and speed.

import { css } from './color.js';
import { stream, between } from './rng.js';
import { smooth } from './clearing.js';

const FADE = 90; // px over which one appears, clear of the clock
const LANES = 4; // most in the sky at once
const PERIOD = 1500; // seconds from one cloud of a lane to its next
const SHAPES = 6, WIDE = 230, TALL = 34, SHARP = 2; // a picture: WIDE × TALL css px, at SHARP times that
const pictures = new Map();

// warm: lit from below by a sun at the horizon.
function picture(shape, dark, warm = false) {
  const key = `${shape} ${dark} ${warm}`;
  if (pictures.has(key)) return pictures.get(key);
  const c = document.createElement('canvas'), rnd = stream(shape * 101 + 5);
  c.width = WIDE * SHARP;
  c.height = TALL * SHARP;
  const g = c.getContext('2d'), color = dark ? [172, 190, 226] : [128, 164, 204];
  for (let i = 0; i < 9; i++) {
    // Longest in the middle, trailing off to the sides, on a slight slant.
    const u = (i + rnd()) / 9, middle = Math.sin(Math.PI * u);
    const rx = between(rnd, 22, 38) + 26 * middle, ry = between(rnd, 3, 5) + 5 * middle * rnd();
    const x = rx + (WIDE - 2 * rx) * u, y = TALL * (.62 - .2 * u) + (rnd() - .5) * 9;
    g.setTransform(rx * SHARP, 0, 0, ry * SHARP, x * SHARP, y * SHARP);
    const soft = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    [[0, .2], [.35, .13], [.7, .04], [1, 0]].forEach(([at, a]) => soft.addColorStop(at, css(color, a * (dark ? .8 : 1))));
    g.fillStyle = soft;
    g.fillRect(-1, -1, 2, 2);
  }
  if (warm) {
    g.resetTransform();
    const lit = g.createLinearGradient(0, c.height * .25, 0, c.height * .8);
    lit.addColorStop(0, css(dark ? [150, 134, 180] : [156, 140, 190]));
    lit.addColorStop(1, css(dark ? [240, 140, 128] : [240, 116, 112]));
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = lit;
    g.fillRect(0, 0, c.width, c.height);
  }
  pictures.set(key, c);
  return c;
}

// secs → [{ shape, x, y, w, h, alpha }]: x, y: the picture's top left.
export function createClouds({ W, layout, night }) {
  const { cloudTop, arc } = layout, from = W * arc.x0 - 30, room = arc.hor - cloudTop;
  return secs => Array.from({ length: LANES }, (_, lane) => {
    // Counted in crossings, not px, so a wider page moves no cloud out of turn.
    // Evenly started, so the sky is never empty or crowded; each a little late
    // and at its own pace, so they never march in step.
    const turn = secs / PERIOD + lane / LANES, n = Math.floor(turn);
    const rnd = stream(n * 31 + lane * 7919);
    const shape = Math.floor(rnd() * SHAPES), k = room / 82 * between(rnd, .6, 1.05);
    const y = cloudTop + rnd() * room * .14;
    const gone = ((turn - n) * between(rnd, 1.13, 1.35) - .12 * rnd()) * (W + FADE - from);
    return { shape, x: from + gone, y, w: WIDE * k, h: TALL * k, alpha: smooth(0, FADE, gone) * between(rnd, .75, 1) * (night ? .7 : 1) };
  }).filter(c => c.alpha > 0 && c.x < W);
}

// gold: how much of the light comes from a low sun, 0 to 1.
export function drawClouds(g, clouds, dark, gold = 0) {
  for (const c of clouds) for (const [warm, part] of [[false, 1 - gold], [true, gold]]) {
    if (!part) continue;
    g.globalAlpha = c.alpha * part;
    g.drawImage(picture(c.shape, dark, warm), c.x, c.y, c.w, c.h);
  }
  g.globalAlpha = 1;
}
