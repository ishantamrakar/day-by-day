// UI: one life area's plot, painted: a round glass base with its plants on it,
// seen from the front (there is no view from above: maintainer, 2026-12-21).
//
// Where each plant stands comes from the rules (core/garden.js layoutPlot):
// x across, y depth, in a unit disc. This turns that disc into an ellipse and
// paints it in the light of the real sun or moon. As in scene.js, whatever
// doesn't move is painted once; a frame only bends the plants.
//
// The base's own shade is gradients, never ctx.filter: Safari ignored that
// until lately, and an unblurred ellipse under the glass looks like a plate.

import { hexRgb, mix, css } from './color.js';
import { shadowFall } from './scene.js';
import { GRID } from '../../core/garden.js';
import { drawBent } from './bend.js';
import { stream as randomStream } from './rng.js';
import { sprite, tinted, glow as glowOf } from './tint.js';
import { sproutScale } from './showcase.js';

const WHITE = [255, 255, 255];
const TAU = Math.PI * 2;
const TILT = .36;       // how far the disc is tipped towards you: its height / its width
const STAND = .93;      // plants keep this much of the disc, so none hangs over the rim
const REFERENCE = 178;  // the half-width at which a tree is drawn at the art's own size
const PAD = 22;         // room round the base for its shade, and a leaf over the edge
const LEAN = .13;       // how far a full gust pushes a plant's top, per px of height: as scene.js

const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

export const plotWidth = R => 2 * (R + PAD);

// A small plant has a finer bake for being drawn large (the art's "@focus").
const artFor = item => (sprite(`${item.key}@focus`) ? `${item.key}@focus` : item.key);
export const artKeys = items => items.flatMap(i => [i.key, `${i.key}@focus`]);

// How much room the plants need above the base's back rim, in px.
export function headroom(items, R) {
  return Math.max(R * .12, ...items.map(i => {
    const art = sprite(i.key);
    return art ? art.baseY * art.scale * R / REFERENCE - R * TILT * (1 + i.y * STAND) + 8 : 0;
  }));
}

// R: half the base's width, px. head: room above the base (headroom()).
// grid: the dots plants can stand on, while editing.
// items: [{ id (none for what's growing by itself), key, x, y, z (0 small … 2 tree), species, sprout, grow }],
// back to front.
// sky: skyLight(). wind(x, t): wind.js; offset: where this canvas starts in it.
// → { frame(t), t in seconds; choose(id): ring one plant, or none; at(x, y):
//     the id of the plant there, or null; spots: where each is, for its button;
//     lift(id, x, y, to): hold a plant up with its foot at x, y, and ring the
//     place it would take (unit disc, or null); lift(null) puts it back;
//     unit(x, y): a point as a place on the disc;
//     perches(): for a butterfly (life.js); ground: the middle of the base }.
// The sprites must be loaded (tint.js).
export function createPlot({ canvas, R, head, color, items, dark, sky, wind, offset = 0, grid = false }) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const ry = R * TILT, thick = Math.max(9, R * .07);
  const W = plotWidth(R), H = Math.ceil(head + 2 * ry + thick + R * .16);
  const cx = W / 2, cy = head + ry;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const g = canvas.getContext('2d');
  const rgb = hexRgb(color);

  // The real light: −1 from the left … 1 from the right, as on Today. With
  // neither body up there is only a faint sky.
  const up = sky.body.altitude > -5;
  const side = up ? sky.side : -.5;
  const fromRight = side > 0;
  const fall = shadowFall({ x: -side, y: .45, altitude: sky.body.altitude });

  const spot = ({ x, y }) => ({ x: cx + x * R * STAND, y: cy + y * ry * STAND });
  let chosen = null, lifted = null;
  const plants = items.map(makePlant).filter(Boolean);
  let still = paintStill();

  function makePlant(item) {
    const key = artFor(item), art = sprite(key);
    if (!art) return null;
    const k = art.scale * R / REFERENCE * (1 + .06 * item.y) * sproutScale(item); // nearer is a little larger
    const w = art.w * k, h = art.h * k, id = item.id || null;
    const flip = fromRight && !item.sprout; // the bake is lit from the left
    const draw = img => {
      const c = canvasOf(w * dpr, h * dpr), x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      if (flip) { x.translate(c.width, 0); x.scale(-1, 1); }
      x.drawImage(img, 0, 0, c.width, c.height);
      return c;
    };
    const light = glowOf(key);
    const bx = (flip ? art.w - art.baseX : art.baseX) * k;
    return {
      id, perches: item.sprout ? [] : art.perches.map(([px, py]) => ({ dx: (flip ? art.w - px : px) * k - bx, h: (art.baseY - py) * k })),
      picture: draw(tinted(key, color, dark ? 'dark' : 'light')), glow: light && draw(light),
      ...spot(item), w, h,
      bx, by: art.baseY * k,
      bend: 1.15 - .28 * item.z, faded: item.key.endsWith('-withered'),
    };
  }

  // Everything that never moves: the base, the ground, shadows, grass. Not the
  // shade of a plant that's being held up.
  function paintStill() {
    const standing = plants.filter(p => !lifted || p.id !== lifted.id);
    const c = canvasOf(W * dpr, H * dpr), x = c.getContext('2d');
    x.scale(dpr, dpr);
    const oval = (dy = 0, r = 1) => { x.beginPath(); x.ellipse(cx, cy + dy, R * r, ry * r, 0, 0, TAU); };
    // A soft pool on the flat of the disc; [stop, alpha] pairs.
    const pool = (px, py, r, col, stops, squash = TILT) => {
      x.save();
      x.translate(px, py);
      x.scale(1, squash);
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, r);
      stops.forEach(([at, a]) => gr.addColorStop(at, css(col, a)));
      x.fillStyle = gr;
      x.fillRect(-r, -r, 2 * r, 2 * r);
      x.restore();
    };

    // What the glass leaves on the page: its shade, and its colour in it.
    pool(cx - side * R * .05, cy + thick + R * .04, R + PAD * .7, dark ? [0, 0, 0] : mix(rgb, [30, 60, 50], .55),
      [[0, dark ? .5 : .2], [.84, dark ? .42 : .16], [1, 0]]);
    pool(cx - side * R * .06, cy + thick + R * .09, R * .94, rgb, [[0, .3], [.6, .26], [1, 0]]);

    // The slab's side.
    const wall = () => { x.beginPath(); x.ellipse(cx, cy + thick, R, ry, 0, 0, Math.PI); x.ellipse(cx, cy, R, ry, 0, Math.PI, 0, true); x.closePath(); };
    const across = (y0, y1, stops) => {
      const gr = x.createLinearGradient(cx - R, y0, cx + R, y1);
      stops.forEach(([at, col, a]) => gr.addColorStop(fromRight ? 1 - at : at, css(col, a)));
      return gr;
    };
    const deep = mix(rgb, dark ? [8, 14, 12] : [20, 50, 50], dark ? .45 : .12), pale = mix(rgb, WHITE, dark ? .25 : .6);
    wall();
    x.fillStyle = across(0, 0, [[0, deep, .7], [.1, pale, .6], [.28, rgb, .4], [.55, pale, .4], [.8, rgb, .5], [.94, pale, .65], [1, deep, .7]]);
    x.fill();
    x.lineWidth = 1.4;
    x.strokeStyle = css(WHITE, dark ? .3 : .85);
    x.beginPath();
    x.ellipse(cx, cy + thick - 1.2, R - .6, ry, 0, .15, Math.PI - .15);
    x.stroke();

    // Its top: clear at the rim, soft ground towards the middle, lit from
    // the light's side.
    oval();
    x.fillStyle = css(mix(dark ? [20, 28, 25] : [250, 253, 251], rgb, dark ? .2 : .16), dark ? .82 : .86);
    x.fill();
    x.save();
    oval();
    x.clip();
    const moss = dark ? mix([48, 78, 70], rgb, .32) : mix([186, 214, 198], rgb, .22);
    pool(cx, cy, R, moss, [[0, .66], [.55, .54], [.82, .22], [1, 0]]);
    if (up) pool(cx + side * R * .55, cy - ry * .5, R * 1.1, sky.light, [[0, dark ? .14 : .6], [1, 0]]);
    standing.forEach(p => pool(p.x, p.y, Math.max(10 * R / REFERENCE, p.w * .62), p.faded ? [130, 135, 130] : rgb, [[0, dark ? .42 : .34], [1, 0]]));
    if (up) standing.forEach(p => paintShadow(x, p));
    paintGrass(x);
    if (grid) paintDots(x);
    x.restore();

    // The rim, and where it catches the light.
    x.lineWidth = Math.max(1, R * .008);
    const rim = mix(WHITE, rgb, dark ? .3 : .05);
    x.strokeStyle = across(cy - ry, cy + ry, dark
      ? [[0, rim, .75], [.35, rim, .2], [.7, rim, .1], [1, rim, .45]]
      : [[0, rim, 1], [.35, rim, .75], [.7, rim, .5], [1, rim, 1]]);
    oval();
    x.stroke();
    x.lineWidth = 1;
    x.strokeStyle = css(mix(rgb, WHITE, .35), dark ? .16 : .3);
    oval(0, .965);
    x.stroke();
    x.lineWidth = Math.max(1.2, R * .01);
    x.strokeStyle = css(WHITE, dark ? .32 : .9);
    x.beginPath();
    x.ellipse(cx, cy, R, ry, 0, fromRight ? Math.PI - 1.15 : .35, fromRight ? Math.PI - .35 : 1.15);
    x.stroke();
    return c;
  }

  function paintDots(x) {
    const n = Math.round(1 / GRID.step), r = Math.max(1, R * .0055);
    x.fillStyle = css(dark ? mix(rgb, WHITE, .55) : mix(rgb, [20, 50, 40], .25), .42);
    for (let i = 1 - n; i < n; i++) for (let j = 1 - n; j < n; j++) {
      if (Math.hypot(i, j) > n - 1) continue; // the smallest plant's room from the rim
      const at = spot({ x: i / n, y: j / n });
      x.beginPath();
      x.ellipse(at.x, at.y, r, r * .7, 0, 0, TAU);
      x.fill();
    }
  }

  function paintShadow(x, p) {
    const c = canvasOf(p.w * dpr, p.h * dpr), y = c.getContext('2d');
    y.drawImage(p.picture, 0, 0);
    y.globalCompositeOperation = 'source-in';
    y.fillStyle = dark ? css([0, 0, 0], .62) : css(mix(rgb, [25, 55, 50], .6), .36);
    y.fillRect(0, 0, c.width, c.height);
    x.save();
    x.filter = `blur(${1.6 * R / REFERENCE * dpr}px)`;
    x.transform(1, 0, -fall.dx, -fall.dy, p.x, p.y); // the foot stays put, the top falls away from the light
    x.drawImage(c, -p.bx, -p.by, p.w, p.h);
    x.restore();
  }

  // Glass grass, mostly at the plants' feet. Seeded: a redraw never moves it.
  function paintGrass(x) {
    const rnd = randomStream(items.length * 7 + 3), k = R / REFERENCE;
    const green = mix(dark ? [110, 160, 142] : [112, 164, 138], rgb, .3);
    x.lineCap = 'round';
    x.lineWidth = Math.max(.7, .85 * k);
    for (let n = Math.round(R * .42); n > 0; n--) {
      const by = plants.length && rnd() < .7 ? plants[Math.floor(rnd() * plants.length)] : null;
      const turn = rnd() * TAU, far = Math.sqrt(rnd()) * .84;
      const gx = by ? by.x + (rnd() + rnd() - 1) * 24 * k : cx + Math.cos(turn) * far * R;
      const gy = by ? by.y + (rnd() - .3) * 8 * k : cy + Math.sin(turn) * far * ry;
      for (let b = -1; b <= 1; b++) {
        const h = (3 + rnd() * 6) * k, lean = b * 2.2 * k + rnd() - .5;
        x.strokeStyle = css(green, .3 + rnd() * .25);
        x.beginPath();
        x.moveTo(gx + lean * .3, gy);
        x.quadraticCurveTo(gx + lean * .5, gy - h * .6, gx + lean, gy - h);
        x.stroke();
      }
    }
  }

  function frame(t) {
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(still, 0, 0);
    if (chosen) ring(chosen);
    if (lifted && lifted.to) ring({ ...spot(lifted.to), w: lifted.plant.w }, true);
    for (const stood of lifted ? [...plants.filter(p => p !== lifted.plant), lifted.plant] : plants) {
      const p = lifted && stood === lifted.plant ? { ...stood, x: lifted.x, y: lifted.y } : stood;
      const lean = p.h * LEAN * wind(offset + p.x, t) * p.bend;
      const at = [(p.x - p.bx) * dpr, (p.y - p.by) * dpr, lean * dpr];
      drawBent(g, p.picture, ...at);
      const lit = p.glow ? sky.dusk * (dark ? .92 : .75) : 0; // a lantern's own light, from dusk
      if (lit <= .02) continue;
      g.globalAlpha = lit * (.94 + .06 * Math.sin(t * .9 + p.x));
      drawBent(g, p.glow, ...at);
      g.globalAlpha = 1;
    }
  }

  function ring({ x, y, w }, dashed) {
    const r = Math.min(R * .115, Math.max(R * .07, w * .42));
    g.beginPath();
    g.ellipse(x * dpr, y * dpr, r * dpr, r * TILT * dpr, 0, 0, TAU);
    g.lineWidth = Math.max(1.6, R * .009) * dpr;
    g.strokeStyle = css(dark ? WHITE : mix(rgb, [20, 50, 50], .25), .85);
    g.setLineDash(dashed ? [R * .03 * dpr, R * .02 * dpr] : []);
    g.stroke();
    g.setLineDash([]);
  }

  // Their pictures overlap a lot, and a box round one covers its neighbours:
  // so by the glass itself, the nearest plant first, then a finger's width off.
  function at(x, y) {
    for (const reach of [1, 9]) {
      for (const p of [...plants].reverse()) {
        const px = x - p.x + p.bx, py = y - p.y + p.by;
        if (!p.id || px < -reach || py < -reach || px > p.w + reach || py > p.h + reach) continue;
        const side = Math.ceil(2 * reach * dpr);
        const d = p.picture.getContext('2d').getImageData(Math.round((px - reach) * dpr), Math.round((py - reach) * dpr), side, side).data;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 40) return p.id;
      }
    }
    return null;
  }

  return {
    frame, at, ground: cy,
    choose(id) { chosen = (id && plants.find(p => p.id === id)) || null; },
    lift(id, x, y, to) {
      const plant = (id && plants.find(p => p.id === id)) || null, was = lifted;
      lifted = plant && { id, plant, x, y, to };
      if (!was !== !lifted) still = paintStill();
    },
    unit: (x, y) => ({ x: (x - cx) / (R * STAND), y: (y - cy) / (ry * STAND) }),
    foot(id) { const p = plants.find(q => q.id === id); return p && { x: p.x, y: p.y }; },
    spots: plants.filter(p => p.id).map(p => ({ id: p.id, x: p.x - p.bx, y: p.y - p.by, w: p.w, h: p.h })),
    perches: () => plants.flatMap(p => p.perches.map((q, j) => ({
      key: `${p.id}.${j}`, x: p.x + q.dx, y: p.y - q.h, h: q.h, root: p.x, sturdy: false,
      flex: LEAN * p.bend * (q.h / p.h) ** .8,
    }))),
  };
}
