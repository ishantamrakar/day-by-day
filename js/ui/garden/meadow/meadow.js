// UI: the Garden page's painter: every life area in one wide meadow, the same
// hills, grass and stream as Today's garden (maintainer, 2026-12-28).
//
// Two canvases, one over the other. `back` holds everything that keeps still:
// sky, hills, ground, far plants. `front` holds what moves: the near plants in
// the wind and the glints on the stream, with the grass between them, which is
// painted once too, in strips. So a frame at rest draws a few dozen pictures
// however many plants there are, and nothing at all when nobody looks (the
// page stops asking for frames). Only moving the view paints it all again,
// with the plants upright and the grass in sods (sods.js). Keep it that way: it's what keeps the page light on
// a battery (maintainer, 2026-12-28).
//
// Colours are worked out from the areas' own and the light, so they aren't
// design tokens. land.js says where things are, ground.js and small.js what
// covers it.

import { css, mix, hexRgb, toLch, fromLch } from '../color.js';
import { harmonise, shadowFall } from '../scene.js';
import { smooth } from '../clearing.js';
import { stream, between } from '../rng.js';
import { drawBent } from '../bend.js';
import { GRID } from '../../../core/garden.js';
import { PATCH, FLAT, areaSpots, brook, makeView, noise, share } from './land.js';
import { makeGround, brookHalf } from './ground.js';
import { scatter, TUFT } from './small.js';
import { makeSods } from './sods.js';

const WHITE = [255, 255, 255], TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.ceil(w)), height: Math.max(1, Math.ceil(h)) });

// How large each size stands, against its bake. The bakes are 35, 61 and 100;
// here a small is about a fifth of a tree and a shrub under half, or one near
// you looks as big as a tree further off (maintainer, 2026-12-28).
export const SIZE = [.63, .8, 1.12], SPROUT = .7;
const SWAYING = 26;    // plants that move at once, at most: the nearest
const LEAST_SWAY = 64; // px: a smaller one's sway can't be seen
const STRIP = .3;      // trees: grass this close together in depth is one strip
const GLINTS = 80;
const PANEL = 376;    // a phone's panel and dock, over the foot of an open area (style.css .garden-side)
const NEARER = 1.8;   // at least this much closer all the way in: a few areas on a wide screen are close already
const LEAN = .1;       // how far a full gust pushes a plant's top, per px of height
const A_FRAME = 250;   // tufts drawn in one frame while it settles, about
// Pixels per px while the view moves: what limits a phone is filling them (36
// frames a second at 2 on the maintainer's iPhone, 1.9 ms of it script,
// 2026-12-28). Sharp again the moment it rests. pace() lowers it further.
const MOVING = 1.5, LEAST = 1, SLOW = 19;

// The land, its grass and its sods outlive the painter: moving one plant or
// logging an hour changes none of them.
let kept = { key: '' };

// sky: scene.js skyLight. areas: [{ color, plants: [{ id, key, z, x, y }], empty, poorly }]
// in the order they were made; x, y: in the plot, as plot-words.js plotItems.
// wind(x, t, who): wind.js; who: the plant's number. art: { sprite, tinted, glow } (tint.js). stop() → true: give up (null).
export async function createMeadow({ back, front, W, H, phone, dark, sky, areas: given, wind, art, stop }) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), night = sky.night, gold = sky.gold, dim = night ? 1 : dark ? .72 : 0;
  // Only when they differ: sizing a canvas wipes the picture that's on it.
  const fits = c => c.width === Math.round(W * dpr) && c.height === Math.round(H * dpr);
  const spots = areaSpots(given.length, phone), view = makeView({ W, H, spots, phone }), { F, horizon, crest, front: nearest, mid } = view;

  // ── the light ──
  const by = (day, eve, dusk, dark_) => (night ? dark_ : mix(mix(day, eve, gold), dusk, dark ? .85 * (1 - gold * .45) : 0));
  const top = by([142, 190, 226], [122, 142, 200], [44, 66, 92], [9, 16, 32]), middle = by([198, 224, 236], [240, 170, 160], [70, 100, 118], [20, 36, 58]);
  const low = by([240, 244, 232], [255, 216, 150], [118, 146, 146], [48, 76, 92]);
  const near = night ? [26, 58, 50] : mix(mix([112, 170, 112], [116, 150, 104], gold), [48, 88, 74], dark ? .9 : 0);
  const far = mix(night ? [38, 68, 70] : mix(mix([172, 208, 168], [190, 196, 142], gold), [78, 112, 104], dark ? .9 : 0), low, .18);
  const tones = { near, far, low, dim, gold, dirt: dim ? [58, 52, 48] : [176, 156, 134], faded: [150, 150, 140] };
  const lamp = (() => {
    const alt = sky.body.altitude, up = 1 - (1 - clamp(alt / 62, 0, 1)) ** 2;
    return { x: W * (.1 + .4 * (sky.side + 1)), y: horizon - 34 - (horizon - (phone ? 150 : 84)) * up + (alt < 3 ? (3 - alt) * 5 : 0), r: night ? (phone ? 13 : 20) : (phone ? 16 : 26) + 6 * sky.low, alt, on: alt > -5 };
  })();

  // ── what stands on it ──
  const colors = given.map(a => harmonise(a.color, 0, sky.light, dim > .5));
  const areas = given.map((a, i) => {
    const [l, c, h] = toLch(colors[i]);
    return { ...a, shade: hexRgb(colors[i]), soil: fromLch(dim ? [.4, Math.min(c, .1), h] : [.8 + (l - .68) * .3, Math.min(c * .8, .11), h]) };
  });
  const plants = areas.flatMap((a, i) => a.plants.map(p => {
    const pic = art.sprite(p.key), s = spots[i];
    if (!pic) return null;
    const color = p.key.startsWith('braid') && areas.length > 1 ? [colors[i], colors[(i + 1) % areas.length]] : colors[i];
    const k = pic.scale * (/^seed/.test(p.key) ? SPROUT : SIZE[p.z]) / 100;
    return { ...p, area: i, plant: true, pic, k, x: s.x + p.x * PATCH * s.size, z: s.z - p.y * PATCH * FLAT * s.size, depth: p.z, img: art.tinted(p.key, color, dim > .5 ? 'dark' : 'light'), light: art.glow(p.key), rgb: hexRgb(colors[i]) };
  })).filter(Boolean);
  plants.forEach((p, i) => { p.who = i; });
  const shadeOf = (() => { // a plant's shadow: small, soft, fading outward
    const made = new Map();
    return p => {
      if (made.has(p.img)) return made.get(p.img);
      const k = 90 / p.img.height, c = canvasOf(p.img.width * k + 8, 98), g = c.getContext('2d');
      g.filter = 'blur(1.6px)';
      g.drawImage(p.img, 4, 4, p.img.width * k, 90);
      g.filter = 'none';
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = dim > .5 ? css([0, 10, 14], .85) : css(mix([28, 70, 62], [92, 60, 70], gold), .8);
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'destination-in';
      const f = g.createLinearGradient(0, 0, 0, 98);
      f.addColorStop(0, css([0, 0, 0], .12));
      f.addColorStop(1, css([0, 0, 0]));
      g.fillStyle = f;
      g.fillRect(0, 0, c.width, c.height);
      made.set(p.img, c);
      return c;
    };
  })();

  // One colour fading outward, and a flat oval: drawn once, then stretched.
  const pools = areas.map(a => {
    const c = canvasOf(64, 64), g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, css(a.shade, dim ? .34 : .3));
    f.addColorStop(1, css(a.shade, 0));
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
    return c;
  });
  const oval = color => { const c = canvasOf(96, 12), g = c.getContext('2d'); g.fillStyle = css(color); g.beginPath(); g.ellipse(48, 6, 47, 5.4, 0, 0, TAU); g.fill(); return c; };

  // How far the land must reach: whatever the furthest look sees at the crest.
  const all = view.fit(), across = c => W / 2 / c.s(crest);
  const half = Math.max(across(all), view.reach + across(view.camera(0, Math.min(all.dist, 8)))) + .6;
  const sunSide = sky.side >= 0 ? .7 : -.7, key = JSON.stringify([W, H, phone, tones, sunSide, areas.map(a => [a.soil, a.shade, !!a.empty, !!a.poorly])]);
  if (kept.key !== key) {
    const made = await makeGround({ view, spots, areas, tones, half, sunSide, stop });
    if (!made) return null;
    kept = { key, land: made, small: scatter({ view, spots, areas, tones, half: Math.min(half, view.reach + 7) }), turf: null };
  }
  const { land, small } = kept;
  for (const c of [back, front]) {
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
  }
  const standing = [...plants, ...small.filter(s => s.stone)].sort((a, b) => b.z - a.z), tufts = small.filter(s => !s.stone);
  const stars = night ? Array.from({ length: phone ? 60 : 170 }, (_, i) => { const q = stream(i * 13 + 8); return { x: q() * W, y: q() ** 1.3 * (horizon - 30), s: q() }; }) : [];

  // ── the sky and the hills ──
  const skyPic = canvasOf(W * dpr, (horizon + 40) * dpr);
  {
    const g = skyPic.getContext('2d');
    g.scale(dpr, dpr);
    const f = g.createLinearGradient(0, 0, 0, horizon + 10);
    [[0, top], [.58, middle], [1, low]].forEach(([at, c]) => f.addColorStop(at, css(c)));
    g.fillStyle = f;
    g.fillRect(0, 0, W, horizon + 40);
    const glow = (x, y, r, flat, color, a) => {
      g.save();
      g.translate(x, y);
      g.scale(1, flat);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, r);
      q.addColorStop(0, css(color, a));
      q.addColorStop(.4, css(color, a * .4));
      q.addColorStop(1, css(color, 0));
      g.fillStyle = q;
      g.fillRect(-r, -r, 2 * r, 2 * r);
      g.restore();
    };
    stars.forEach(({ x, y, s }) => { g.fillStyle = css([222, 232, 255], (.2 + .7 * s * s) * (1 - y / horizon * .7)); g.beginPath(); g.arc(x, y, .4 + s * .9, 0, TAU); g.fill(); });
    if (lamp.on) {
      glow(lamp.x, lamp.y, W * (phone ? .8 : .42), .7, night ? [120, 150, 220] : mix(sky.light, WHITE, .3), night ? .3 : dark ? .4 : .75);
      if (gold) { glow(lamp.x, horizon, W * .6, .22, [255, 176, 90], .7 * gold); glow(lamp.x, horizon * .6, W * .7, .16, [246, 130, 150], .4 * gold); }
      glow(lamp.x, lamp.y, lamp.r * 3.4, 1, night ? [200, 214, 255] : [255, 250, 225], .7);
      g.fillStyle = night ? css([241, 244, 255]) : css(mix([255, 252, 232], [255, 206, 120], gold * .8));
      g.beginPath();
      if (night) {
        const lit = sky.moon.illumination, right = sky.moon.litRight;
        g.arc(lamp.x, lamp.y, lamp.r, -Math.PI / 2, Math.PI / 2, !right);
        g.ellipse(lamp.x, lamp.y, Math.abs(1 - 2 * lit) * lamp.r, lamp.r, 0, Math.PI / 2, -Math.PI / 2, (lit < .5) === right);
      } else g.arc(lamp.x, lamp.y, lamp.r, 0, TAU);
      g.fill();
    }
    const q = stream(21); // clouds: long soft veils
    for (let i = 0; i < (phone ? 4 : 7); i++) {
      const cx = q() * W, cy = horizon * between(q, .12, .72), wide = between(q, .09, .2) * Math.max(W, 700), color = night ? [92, 116, 158] : mix(WHITE, [255, 196, 178], gold * .8), a = night || dark ? .16 : .5;
      for (let j = 0; j < 9; j++) {
        const u = (j + q()) / 9 - .5, mid_ = 1 - Math.abs(u) * 2;
        glow(cx + u * wide * 1.7, cy + (q() - .5) * 13 - mid_ * 8, wide * between(q, .2, .42), .13 + .1 * mid_, color, a * between(q, .4, 1));
      }
    }
  }
  // Further ones paler, and slower as the view moves.
  const HILLS = [[.1, 58, .9], [.2, 38, .7], [.34, 18, .46]].map(([slow, up, pale], i) => {
    const color = mix(night ? [24, 48, 56] : mix(mix([116, 164, 150], [150, 120, 140], gold), [50, 82, 88], dark ? .9 : 0), low, pale * (night ? .55 : .85));
    return { slow, up, i, color, foot: mix(color, low, .55) };
  });
  function hills(g, cam) {
    HILLS.forEach(({ slow, up, i, color, foot }) => {
      g.beginPath();
      g.moveTo(0, horizon + 40);
      for (let x = 0; x <= W + 5; x += 5) {
        const u = (x + cam.x * 240 * slow) / 1400, copse = i === 1 ? 0 : 9 * Math.max(0, noise(u * 9 + i * 30, 2) - .52) * 2 * (1 + .5 * Math.abs(Math.sin(u * 160 + i)));
        g.lineTo(x, horizon - up * (phone ? .75 : 1) - 26 * Math.sin(u * 5.2 + i * 2.4) - 13 * Math.sin(u * 11.3 + i * 5) - 5 * Math.sin(u * 27 + i) - copse);
      }
      g.lineTo(W, horizon + 40);
      const f = g.createLinearGradient(0, horizon - 90, 0, horizon + 16);
      f.addColorStop(0, css(color));
      f.addColorStop(1, css(foot));
      g.fillStyle = f;
      g.fill();
    });
  }

  // ── the ground and what lies on it ──
  const inTheWay = (o, cam) => cam.only != null && o.plant && o.area !== cam.only && o.z < spots[cam.only].z + .1;
  const seen = (o, cam, room = 260) => {
    if (o.z - cam.cz < .6) return false;
    // Inside one area, nobody's plants stand between you and it.
    if (inTheWay(o, cam) && cam.gone >= 1) return false;
    o.sx = cam.X(o.x, o.z);
    return o.sx > -room && o.sx < W + room;
  };
  const crestPic = canvasOf(1, 1);
  function ground(g, cam) {
    // The crest is a curve, cut on a strip of its own with one shape laid over
    // it. Never clip() to a curve here: Safari takes every picture drawn through
    // one the slow way, and that was 27 ms of a frame's 34 (2026-12-28).
    const top = horizon - 30, level = Math.floor(horizon + 24), k = g.getTransform().a, w = Math.ceil(W * k), h = Math.ceil((level - top) * k);
    if (crestPic.width !== w || crestPic.height !== h) { crestPic.width = w; crestPic.height = h; }
    const c = crestPic.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, -top * k);
    land.lay(c, cam, -Infinity, level);
    sunlit(c, top, level);
    c.globalCompositeOperation = 'destination-in';
    c.beginPath();
    c.moveTo(0, level + 1);
    for (let x = 0; x <= W + 6; x += 6) c.lineTo(x, horizon - 15 * Math.sin(x / W * 3.1 + 1 + cam.x * .12) - 8 * Math.sin(x / W * 8 + cam.x * .3));
    c.lineTo(W + 6, level + 1);
    c.fillStyle = css([0, 0, 0]);
    c.fill();
    c.globalCompositeOperation = 'source-over';
    g.drawImage(crestPic, 0, top, w / k, h / k);
    land.lay(g, cam, level, H);
    sunlit(g, level, H);
    water(g, cam);
    lieOn(g, cam);
  }
  // The sun's side of it.
  function sunlit(g, y0, y1) {
    const lit = g.createLinearGradient(lamp.x - W * .6, 0, lamp.x + W * .6, 0), strength = (.16 + .24 * gold) * (night ? .5 : 1);
    [[0, 0], [.25, .25], [.5, 1], [.75, .25], [1, 0]].forEach(([at, a]) => lit.addColorStop(at, css(sky.light, a * strength)));
    g.fillStyle = lit;
    g.fillRect(0, y0, W, y1 - y0);
  }
  // Each plant's pool of colour and its shadow.
  function lieOn(g, cam) {
    for (const p of plants) {
      if (p === lifted?.plant || !seen(p, cam)) continue;
      const s = cam.s(p.z), y = cam.Y(p.z), w = p.pic.w * p.k * s, h = p.pic.h * p.k * s;
      if (y > H + h) continue;
      g.drawImage(pools[p.area], p.sx - w * .8, y - w * .24, w * 1.6, w * .48);
      if (!lamp.on) continue;
      const { dx, dy } = shadowFall({ x: p.sx - lamp.x, y: (y - horizon) * 1.6, altitude: lamp.alt }), pic = shadeOf(p), u = h / 90;
      g.save();
      g.globalAlpha = (dim ? .5 : .42) * (inTheWay(p, cam) ? 1 - cam.gone : 1) * (1 - smooth(5, 14, p.z - cam.cz) * .4);
      g.transform(1, 0, -dx * .8, -dy * .55, p.sx, y);
      g.drawImage(pic, -p.pic.baseX * p.k * s - 4 * u, -p.pic.baseY * p.k * s - 4 * u, pic.width * u, pic.height * u);
      g.restore();
    }
  }
  // The stream: the sky lying in the grass.
  let ripples = null;
  function water(g, cam) {
    const left = [], right = [];
    for (let y = horizon - 8; y <= H + 4; y += y < horizon + 80 ? 2 : 4) {
      const z = cam.zAt(y), s = cam.s(z), x = cam.X(brook(z) - (noise(z * 5, 7) - .5) * .07, z), w = Math.max(.6, brookHalf(z) * s);
      left.push([x - w - (noise(z * 13, 30) - .5) * .03 * s, y]);
      right.push([x + w + (noise(z * 13, 50) - .5) * .03 * s, y]);
    }
    const deep = night ? [70, 112, 178] : [64, 128, 150], f = g.createLinearGradient(0, horizon, 0, H);
    f.addColorStop(0, css(mix(low, middle, .5)));
    f.addColorStop(.25, css(mix(middle, deep, dim ? .4 : .14)));
    f.addColorStop(1, css(mix(mix(top, middle, .3), deep, dim ? .55 : .26)));
    g.beginPath();
    left.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    right.reverse().forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    g.fillStyle = f;
    g.fill();
    g.lineWidth = 1.2;
    g.strokeStyle = css(mix(near, [20, 60, 50], .4), .3);
    g.stroke();
    // Ripples: short level strokes, lighter towards the sun.
    ripples ||= [oval(WHITE), oval(mix(deep, [20, 50, 80], .4))];
    for (let i = 0; i < 230; i++) {
      const q = stream(i * 7 + 400), z = -2.4 + q() * (crest + 2), s = cam.s(z), y = cam.Y(z);
      if (z - cam.cz < .6 || y > H + 5) continue;
      const u = q() * 1.5 - .75, x = cam.X(brook(z) - (noise(z * 5, 7) - .5) * .07 + u * brookHalf(z), z);
      if (x < -40 || x > W + 40) continue;
      const bright = q() < .66, toSun = Math.exp(-(((x - lamp.x) / (W * .22)) ** 2));
      const rx = brookHalf(z) * s * between(q, .12, .42) * (1 - Math.abs(u)), ry = Math.max(.4, s * .0045);
      g.globalAlpha = bright ? (.14 + .34 * toSun) * (night ? .6 : 1) : .13;
      g.drawImage(ripples[bright ? 0 : 1], x - rx, y - ry, rx * 2, ry * 2);
    }
    g.globalAlpha = 1;
  }

  // ── one of each thing ──
  function drawGrass(g, o, cam) {
    if (!seen(o, cam, 40)) return;
    const s = cam.s(o.z), h = o.h * s, y = cam.Y(o.z);
    if (h < 3 || y - h > H) return;
    drawTuft(g, o, { x: o.sx, y, s, shown: s, ratio: dpr });
  }
  // s: a tree's height here; shown: on the screen, which is what fades a far one.
  function drawTuft(g, o, { x, y, s, shown, ratio = 1 }) {
    if (o.h * shown < 3) return;
    const h = o.h * s, w = h * TUFT.w / TUFT.h;
    g.globalAlpha = o.a * (.22 + .72 * smooth(3, 17, o.h * shown)) * (dim ? .72 : .85);
    g.drawImage(o.pics[h * ratio > 40 ? 0 : 1], x - w / 2, y - h * TUFT.foot / TUFT.h, w, h);
    g.globalAlpha = 1;
  }
  const turf = (kept.turf ??= makeSods(tufts, { draw: drawTuft }));
  function drawStone(g, o, cam) {
    const w = o.w * cam.s(o.z), y = cam.Y(o.z);
    if (w < 1.5 || y > H + 20) return;
    const c = mix(dim ? [70, 92, 98] : [188, 196, 190], WHITE, o.t * .2), f = g.createLinearGradient(0, y - w * .6, 0, y + w * .2);
    f.addColorStop(0, css(mix(c, sky.light, .5)));
    f.addColorStop(1, css(mix(c, [40, 60, 60], .45)));
    g.fillStyle = f;
    g.beginPath();
    g.ellipse(o.sx, y - w * .16, w * .62, w * .36, 0, 0, TAU);
    g.fill();
  }
  const lights = p => (p.light ? sky.dusk * (dim ? .95 : .7) : 0);
  // A plant's picture near the size it's drawn: shrinking a large one every
  // frame reads all of it, and shimmers.
  const smaller = new Map();
  function sized(img, px) {
    let c = img;
    while (c.height > 60 && c.height >= px * 2) {
      if (!smaller.has(c)) {
        const half = canvasOf(c.width / 2, c.height / 2), g = half.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(c, 0, 0, half.width, half.height);
        smaller.set(c, half);
      }
      c = smaller.get(c);
    }
    return c;
  }
  function drawPlant(g, p, cam) {
    const k = p.k * cam.s(p.z), y = cam.Y(p.z), h = p.pic.h * k;
    if (y - h > H) return;
    const at = [p.sx - p.pic.baseX * k, y - p.pic.baseY * k, p.pic.w * k, h], a = inTheWay(p, cam) ? 1 - cam.gone : 1;
    g.globalAlpha = a;
    g.drawImage(sized(p.img, h * dpr), ...at);
    g.globalAlpha = 1;
    if (lights(p) < .02) return;
    g.globalAlpha = lights(p) * a;
    g.drawImage(sized(p.light, h * dpr), ...at);
    g.globalAlpha = 1;
  }
  // Everything between two depths, furthest first. swaying: left out, and
  // `between` told where each one goes. moving: the grass in sods.
  // Nothing here may cover the width, such as mist: at rest it would fall between
  // the strips, and the colours changed each time a drag began (2026-12-28).
  function paint(g, cam, from, to, swaying = null, moving = false) {
    const grass = moving ? turf.sods : tufts, blade = moving ? o => turf.draw(g, o, cam, sharp, W, H) : o => drawGrass(g, o, cam);
    let i = grass.findIndex(o => o.z <= from);
    if (i < 0) i = grass.length;
    const upTo = z => { for (; i < grass.length && grass[i].z >= z && grass[i].z > to; i++) blade(grass[i]); };
    for (const o of standing) {
      if (o.z > from || o.z <= to) continue;
      upTo(o.z);
      if ((swaying && swaying.has(o)) || !seen(o, cam)) continue;
      if (o.stone) drawStone(g, o, cam); else drawPlant(g, o, cam);
    }
    upTo(-Infinity);
  }

  const gBack = back.getContext('2d', { alpha: false }), gFront = front.getContext('2d');
  function scenery(g, cam, sharp) {
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.drawImage(skyPic, 0, 0, W, skyPic.height / dpr);
    hills(g, cam);
    ground(g, cam);
  }

  let settling = null; // rest()'s work, while it's under way
  let still = null; // { cam, layers: [{ strip, y } | { plant, ... }] }
  // While the view moves: all of it, plants upright.
  function move(cam) {
    still = settling = null;
    size(sharp);
    scenery(gFront, cam, sharp);
    turf.next();
    paint(gFront, cam, Infinity, -Infinity, null, true);
  }
  // `front` covers `back` while it moves, so only its size has to change.
  let sharp = Math.min(dpr, MOVING), gaps = [];
  function size(to) {
    const w = Math.round(W * to), h = Math.round(H * to);
    if (front.width !== w || front.height !== h) { front.width = w; front.height = h; }
  }
  // Told each moving frame's length, ms: still slow, fewer pixels.
  function pace(ms) {
    gaps.push(ms);
    if (gaps.length < 20) return;
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    gaps = [];
    if (mean > SLOW) sharp = Math.max(Math.min(dpr, LEAST), sharp - .25);
  }
  // Once it rests: the far part to `back`, the near part taken apart into
  // strips of grass and the plants that sway between them. A little each frame():
  // at once it took a phone about 100 ms, and a second drag began with a jerk
  // (2026-12-28). Until it's done the last moving picture stays.
  function rest(cam) {
    still = null;
    settling = settle(cam);
  }
  function* settle(cam) {
    if (!fits(back)) { back.width = Math.round(W * dpr); back.height = Math.round(H * dpr); }
    const sway = plants.filter(p => p !== lifted?.plant && seen(p, cam) && p.pic.h * p.k * cam.s(p.z) > LEAST_SWAY && cam.Y(p.z) - p.pic.h * p.k * cam.s(p.z) < H)
      .sort((a, b) => a.z - b.z).slice(0, SWAYING).sort((a, b) => b.z - a.z);
    const from = sway.length ? sway[0].z : -Infinity, moving = new Set(sway);
    if (lifted) moving.add(lifted.plant); // it's in your hand, drawn over them all
    scenery(gBack, cam, dpr);
    if (dotted != null) dots(gBack, dotted, cam);
    paint(gBack, cam, Infinity, from, moving);
    yield;
    const layers = [];
    const strip = (z1, z0) => {
      const ys = [...tufts, ...standing].filter(o => o.z <= z1 && o.z > z0 && !moving.has(o) && seen(o, cam));
      if (!ys.length) return;
      busy += ys.length;
      const tall = o => (o.plant ? o.pic.h * o.k : o.stone ? o.w : o.h) * cam.s(o.z);
      const y0 = Math.max(0, Math.floor(Math.min(...ys.map(o => cam.Y(o.z) - tall(o)))) - 2), y1 = Math.min(H, Math.ceil(Math.max(...ys.map(o => cam.Y(o.z) + tall(o) * .1))) + 3);
      if (y1 <= y0) return;
      const c = canvasOf(W * dpr, (y1 - y0) * dpr), g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, -y0 * dpr);
      paint(g, cam, z1, z0, moving);
      layers.push({ strip: c, y: y0 * dpr });
    };
    let edge = from, busy = 0;
    for (const [i, p] of sway.entries()) {
      const k = p.k * cam.s(p.z) * dpr, c = canvasOf(p.pic.w * k, p.pic.h * k), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(p.img, 0, 0, c.width, c.height);
      if (lights(p) > .02) { g.globalAlpha = lights(p); g.drawImage(p.light, 0, 0, c.width, c.height); }
      layers.push({ plant: p, img: c, x: (p.sx - p.pic.baseX * k / dpr) * dpr, y: (cam.Y(p.z) - p.pic.baseY * k / dpr) * dpr, at: p.sx });
      // Up to the next plant that's more than a strip nearer.
      const next = sway[i + 1] ? sway[i + 1].z : -Infinity;
      if (edge - next > STRIP || next === -Infinity) { strip(edge, next); edge = next; }
      if (busy > A_FRAME) { busy = 0; yield; }
    }
    still = { cam, layers, ready: false };
    size(dpr);
  }
  // One frame at rest. t in seconds; calm: nothing moves. → true: not settled
  // yet, so ask again at once.
  function frame(t, calm = false) {
    if (settling && !settling.next().done) return true;
    settling = null;
    if (!still) return false;
    if (!still.ready) still.ready = !turf.ready(still.cam, sharp, W, H);
    const g = gFront, { cam, layers } = still;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, front.width, front.height);
    painted = calm ? 0 : t;
    if (!calm) glints(g, cam, t);
    if (chosen) ring(g, cam, chosen);
    if (lifted?.to) ring(g, cam, { ...lifted.plant, ...ground_(lifted.plant.area, lifted.to) }, true);
    blowing = false;
    for (const l of layers) {
      if (l.strip) g.drawImage(l.strip, 0, l.y);
      else {
        const lean = calm ? 0 : leanOf(l, t);
        if (Math.abs(lean) >= .5) blowing = true;
        drawBent(g, l.img, l.x, l.y, lean);
      }
    }
    if (lifted?.x !== undefined) {
      const p = lifted.plant, z = cam.zAt(lifted.y), k = p.k * cam.s(z);
      g.drawImage(p.img, (lifted.x - p.pic.baseX * k) * dpr, (lifted.y - p.pic.baseY * k) * dpr, p.pic.w * k * dpr, p.pic.h * k * dpr);
    }
    return false;
  }
  const leanOf = (l, t) => l.img.height * LEAN * wind(l.at, t, l.plant.who);
  let painted = 0, blowing = false;

  // ── for the hand: which plant is it, and where does it go? ──
  let chosen = null, lifted = null, dotted = null;
  // A place in an area's plot (plot-words.js plotItems) on the land, and back.
  const ground_ = (i, { x, y }) => ({ x: spots[i].x + x * PATCH * spots[i].size, z: spots[i].z - y * PATCH * FLAT * spots[i].size });
  const box = (p, cam) => { const k = p.k * cam.s(p.z); return { x: cam.X(p.x, p.z) - p.pic.baseX * k, y: cam.Y(p.z) - p.pic.baseY * k, w: p.pic.w * k, h: p.pic.h * k, k }; };
  function ring(g, cam, p, dashed = false) {
    const s = cam.s(p.z), r = clamp(p.pic.w * p.k * s * .42, s * .07, s * .16);
    g.beginPath();
    g.ellipse(cam.X(p.x, p.z) * dpr, cam.Y(p.z) * dpr, r * dpr, r * .36 * dpr, 0, 0, TAU);
    g.lineWidth = 2.4 * dpr;
    g.strokeStyle = css(dim > .5 ? WHITE : mix(p.rgb, [20, 50, 50], .25), .9);
    g.setLineDash(dashed ? [7 * dpr, 5 * dpr] : []);
    g.stroke();
    g.setLineDash([]);
  }
  // Where plants can stand, while arranging them.
  function dots(g, i, cam) {
    g.fillStyle = css(dim > .5 ? WHITE : mix(areas[i].shade, [20, 50, 50], .4), .45);
    for (let x = -.9; x <= .91; x += GRID.step) for (let y = -.9; y <= .91; y += GRID.step) {
      if (Math.hypot(x, y) > .92) continue;
      const o = ground_(i, { x, y }), r = Math.max(1, cam.s(o.z) * .0065);
      g.beginPath();
      g.ellipse(cam.X(o.x, o.z), cam.Y(o.z), r, r * .5, 0, 0, TAU);
      g.fill();
    }
  }
  // Their pictures overlap a lot, and a box round one covers its neighbours: so
  // by the glass itself, the nearest plant first, then a finger's width off.
  const probe = canvasOf(1, 1), gProbe = probe.getContext('2d', { willReadFrequently: true });
  function plantAt(cam, x, y, ok = () => true) {
    const near = plants.filter(p => ok(p) && seen(p, cam)).sort((a, b) => a.z - b.z);
    for (const reach of [1, 9]) {
      for (const p of near) {
        const b = box(p, cam);
        if (x < b.x - reach || y < b.y - reach || x > b.x + b.w + reach || y > b.y + b.h + reach) continue;
        const n = 2 * reach + 1;
        probe.width = probe.height = n;
        gProbe.drawImage(p.img, b.x - x + reach, b.y - y + reach, b.w, b.h);
        const d = gProbe.getImageData(0, 0, n, n).data;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 40) return p;
      }
    }
    return null;
  }
  // The area whose plant or ground is there, or null.
  function areaAt(cam, x, y) {
    const p = plantAt(cam, x, y);
    if (p) return p.area;
    if (y < horizon + 6) return null;
    const z = cam.zAt(y), wx = cam.xAt(x, z), all_ = spots.map((s, i) => share(s, i, wx, z, .5, 1.12)), most = Math.max(...all_);
    return most > .25 ? all_.indexOf(most) : null;
  }

  // ── for the animals (life.js), in the px of the view at rest ──
  // Their depth v runs evenly down the screen: 0 a little below the crest, 1
  // the nearest they come; behind 0 they climb the crest and go down behind it.
  const crestAt = (x, cam) => horizon - 15 * Math.sin(x / W * 3.1 + 1 + cam.x * .12) - 8 * Math.sin(x / W * 8 + cam.x * .3);
  function landFor(cam, foot) {
    const OVER = -.25, y0 = horizon + (H - horizon) * .1, y1 = H - foot - 14, near = cam.s(cam.zAt(y1));
    const zOf = v => cam.zAt(Math.max(horizon + 2, y0 + (y1 - y0) * v));
    return {
      far: .06, near: 1, over: OVER, scale: near, y1,
      at(v, x) {
        const past = OVER - v, hill = crestAt(x, cam);
        const y = v >= 0 ? y0 + (y1 - y0) * v : past <= 0 ? y0 + (hill - y0) * smooth(0, OVER, v) : hill + 60 * past * past / (past + .1);
        return { y, k: cam.s(zOf(Math.max(0, v))) / near, haze: .5 * smooth(.3, 0, v) };
      },
      crest: x => crestAt(x, cam),
      banks: v => { const z = zOf(v), mid_ = cam.X(brook(z) - (noise(z * 5, 7) - .5) * .07, z), w = brookHalf(z) * cam.s(z); return { left: mid_ - w, right: mid_ + w }; },
      v: z => (cam.Y(z) - y0) / (y1 - y0),
    };
  }
  let patch = null;
  function sceneFor(land_) {
    const cam = still.cam, standing_ = plants.filter(p => seen(p, cam, 60) && p.pic.h * p.k * cam.s(p.z) > 14).map(p => ({ p, ...box(p, cam), v: land_.v(p.z), swaying: still.layers.find(l => l.plant === p) }));
    return {
      stands: () => standing_.map(o => ({ id: o.p.who, v: o.v, x: o.p.sx, y: cam.Y(o.p.z), w: o.w, h: o.h, tree: o.p.depth === 2 })),
      // The plants in front of a creature, painted onto its own picture again.
      cover(to, r, isNear) {
        for (const o of [...standing_].sort((a, b) => a.v - b.v)) {
          const lean = o.swaying ? leanOf(o.swaying, painted) / dpr : 0;
          if (o.x + Math.min(0, lean) > r.x + r.w || o.x + o.w + Math.max(0, lean) < r.x || o.y > r.y + r.h || o.y + o.h < r.y || !isNear({ ...o, id: o.p.who })) continue;
          if (!o.swaying) { to.drawImage(sized(o.p.img, o.h * dpr), o.x, o.y, o.w, o.h); continue; }
          const x0 = Math.floor(r.x * dpr), y0 = Math.floor(r.y * dpr), w = Math.ceil(r.w * dpr) + 2, h = Math.ceil(r.h * dpr) + 2;
          patch ??= canvasOf(1, 1);
          if (patch.width < w || patch.height < h) { patch.width = Math.max(w, patch.width); patch.height = Math.max(h, patch.height); }
          const q = patch.getContext('2d');
          q.setTransform(1, 0, 0, 1, 0, 0);
          q.clearRect(0, 0, w, h);
          q.translate(-x0, -y0);
          drawBent(q, o.swaying.img, o.swaying.x, o.swaying.y, lean * dpr, y0, y0 + h);
          to.drawImage(patch, 0, 0, w, h, x0 / dpr, y0 / dpr, w / dpr, h / dpr);
        }
      },
      air: css(mix(far, low, .5)),
      get painted() { return painted; },
      // Branches to sit on, moving exactly as drawBent() bends the plant.
      perches: standing_.filter(o => o.swaying && o.p.depth && !o.p.sprout).flatMap(({ p, v, h, k }) => p.pic.perches.map(([px, py], j) => {
        const up = (p.pic.baseY - py) * k, root = p.sx;
        return { key: `${p.id}.${j}`, plant: p.who, who: p.who, v, x: root + (px - p.pic.baseX) * k, y: cam.Y(p.z) - up, h: up, root, sturdy: true, flex: LEAN * Math.max(0, up / h) ** .8 };
      })),
    };
  }

  const glint = canvasOf(32, 8);
  { const g = glint.getContext('2d'); g.scale(1, .25); const f = g.createRadialGradient(16, 16, 0, 16, 16, 16); f.addColorStop(0, css(mix(WHITE, sky.light, .3))); f.addColorStop(.5, css(mix(WHITE, sky.light, .3), .7)); f.addColorStop(1, css(WHITE, 0)); g.fillStyle = f; g.fillRect(0, 0, 32, 32); }
  const twinkles = Array.from({ length: GLINTS }, (_, i) => { const q = stream(i + 900), z = -1 + q() * (crest - 1); return { x: brook(z) + (q() - .5) * .12, z, pace: .6 + q(), i }; });
  function glints(g, cam, t) {
    for (const o of twinkles) {
      const a = Math.max(0, Math.sin(t * o.pace + o.i));
      if (!a || !seen(o, cam, 10)) continue;
      const s = cam.s(o.z) * dpr, w = s * .05, h = Math.max(1.5, s * .013);
      g.globalAlpha = a * (.35 + .6 * Math.exp(-(((o.sx - lamp.x) / (W * .22)) ** 2)));
      g.drawImage(glint, o.sx * dpr - w / 2, cam.Y(o.z) * dpr - h / 2, w, h);
    }
    g.globalAlpha = 1;
  }

  return {
    view, spots, plants, move, rest, frame, pace, areaAt,
    get settled() { return !!still; },
    get blowing() { return blowing; },
    get cam() { return still && still.cam; },
    land: foot => landFor(still.cam, foot),
    scene: land_ => sceneFor(land_),
    // One area's plants, for its stories and for arranging it.
    plantAt: (cam, x, y, i) => plantAt(cam, x, y, p => p.id && p.area === i)?.id ?? null,
    boxes: (cam, i) => plants.filter(p => p.id && p.area === i).sort((a, b) => b.z - a.z).map(p => ({ id: p.id, ...box(p, cam) })),
    foot: (cam, id) => { const p = plants.find(q => q.id === id); return p ? { x: cam.X(p.x, p.z), y: cam.Y(p.z) } : null; },
    unit(cam, i, x, y) { const z = cam.zAt(y), s = spots[i]; return { x: (cam.xAt(x, z) - s.x) / (PATCH * s.size), y: (s.z - z) / (PATCH * FLAT * s.size) }; },
    choose(id) { chosen = (id && plants.find(p => p.id === id)) || null; },
    // i: the area whose places show as dots, or null.
    arrange(i) { dotted = i; },
    // In the hand, at (x, y); it would stand at `to`. null: let go.
    lift(id, x, y, to) {
      const plant = (id && plants.find(p => p.id === id)) || null, was = lifted;
      lifted = plant && { plant, x, y, to };
      if (!was !== !lifted && still) rest(still.cam); // the rest without it
    },
    sharp: () => sharp,
    fit: () => all,
    // One area filling the screen.
    // room: px kept at the right for what is said about it.
    inside(i, room = 0) {
      const free = W - room, c = view.camera(spots[i].x, F / (Math.min(free * (phone ? .98 : .78), H * 1.05) / (2.2 * PATCH)), spots[i].z - PATCH * 1.1, phone ? Math.min(PANEL, H * .45) : 0);
      return Object.assign(view.camera(c.x + room / 2 / c.s(spots[i].z), c.dist, c.frontZ, c.foot), { only: i, gone: 1 });
    },
    around: i => view.camera(spots[i].x, Math.min(F / (phone ? W / 2.35 : 300), view.fit().dist / NEARER), Math.max(nearest, spots[i].z - PATCH * 1.1)),
    names: cam => spots.map((s, i) => { const z = s.z - PATCH * .86 * s.size; return { i, x: cam.X(s.x, z), y: cam.Y(z), s: cam.s(z), on: z - cam.cz > 1 }; }),
    counts: () => ({ grass: tufts.length, sods: turf.sods.length, room: turf.room(), land: [land.w, land.h], layers: still ? still.layers.length : 0 }),
    mid,
  };
}
