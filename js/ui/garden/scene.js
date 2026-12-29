// UI: the garden's painter: one 2D canvas, back to front.
//
// A layout (clearing.js) says where the ground, the stream and the plants
// are; this paints them in the light of the real sun or moon. Everything that
// doesn't move (sky, ground, shadows, coloured plants) is painted once when
// the scene is made; a frame only draws those pictures again, bent by the
// wind, so it stays cheap enough to run all day.
//
// Colours here are computed from the areas' own colours and the light, so
// they aren't design tokens; the page's background is, and is passed in.

import { hexRgb, mix, css, hex, toLch, fromLch } from './color.js';
import { smooth, warp } from './clearing.js';
import { stream as randomStream } from './rng.js';
import { createClouds, drawClouds } from './clouds.js';
import { drawBent } from './bend.js';
import { sprite, tinted, glow as glowOf } from './tint.js';
import { sproutScale } from './showcase.js';
import { sunPosition, moonPosition, moonPhase, skyPhase, acrossSky } from '../../core/sky.js';

const WHITE = [255, 255, 255];
const TAU = Math.PI * 2;
const SLIGHT = new Set(['spirereed', 'lanternbell']); // too thin for anything as heavy as an owl
const canvasOf = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

const MELT = .5; // seconds one scene takes to melt into the next

// The light at a moment and a place: which body lights the scene, how warm.
export function skyLight(date, { lat, lon }) {
  const sun = sunPosition(date, lat, lon), phase = skyPhase(date, lat, lon);
  const night = phase === 'night', body = night ? moonPosition(date, lat, lon) : sun, moon = moonPhase(date);
  const low = 1 - smooth(2, 22, sun.altitude);
  return {
    phase, night, low, dusk: 1 - smooth(-6, 9, sun.altitude),
    // The golden time round sunrise and sunset, 0 to 1: plants against the
    // light, a sky in bands, clouds lit from below (maintainer, 2026-12-25).
    gold: night ? 0 : smooth(-7.5, -2.5, sun.altitude) * (1 - smooth(4, 12, sun.altitude)),
    body, side: acrossSky(body, lat),
    // South of the equator the moon is seen the other way up.
    moon: { ...moon, litRight: moon.waxing === (lat >= 0) },
    light: night ? [196, 210, 255] : mix([255, 244, 214], phase === 'day' ? [255, 190, 120] : [255, 158, 134], low),
  };
}

// Area colours that clash are brought into one light: strength capped (the
// first area keeps most), lightness pulled together, a breath of the sky in
// all of them. Hue never changes, so an area stays recognisably itself.
export function harmonise(color, rank, light, dark) {
  const [L, C, H] = toLch(color);
  const c = fromLch([L + (.68 - L) * .45, Math.min(C, [.18, .145, .13, .12][rank] ?? .12), H]);
  return hex(mix(c, light, dark ? .06 : .09));
}

// Where the shadow of something 1 tall ends, from its foot. x, y: how far the
// foot is from the point on the horizon under the light.
export function shadowFall({ x, y, altitude }) {
  const long = .45 + .75 * (1 - smooth(3, 45, altitude)), away = Math.hypot(x, y) || 1;
  // Never quite flat: at the far sides it would be a line, not a shadow.
  return { dx: long * x / away, dy: Math.max(.16, long * Math.max(0, y) / away) };
}

// Where the sun or moon stands: { x, y, r, on, altitude }. It sets behind the
// hill, but is clear of it, the whole disc, once CLEAR degrees up: with a low
// path measured in altitude alone it was never seen whole (maintainer,
// 2026-12-25). From there it climbs fast at first, so a low winter noon still
// stands high, and is at its top (arc.sunTop, arc.top for the moon) HIGH up.
const CLEAR = 8, HIGH = 70;
export function lightAt({ layout, W, sky, phone }) {
  const { arc } = layout, { altitude } = sky.body;
  const r = (sky.night ? 9 : 11 + 5 * sky.low) * (phone ? .7 : 1);
  const x = W * (arc.x0 + (arc.x1 - arc.x0) * (sky.side + 1) / 2);
  const top = sky.night ? arc.top : arc.sunTop;
  const hill = layout.layers[0].ground(x), clear = Math.max(top, hill - r - 3);
  const climbed = 1 - (1 - Math.min(1, Math.max(0, (altitude - CLEAR) / (HIGH - CLEAR)))) ** 2.5;
  const y = altitude < CLEAR
    ? hill + (altitude < 0 ? Math.min(1.2, -altitude) * r : (clear - hill) * altitude / CLEAR)
    : clear + (top - clear) * climbed;
  return { x, y, r, on: altitude > -5, altitude };
}

// canvas, W × H (css px), phone, dark; bg: the page's background [r, g, b];
// sky: skyLight(); layout: clearing(), or focus-garden.js's, which has no sky
// (arc: null), no stream, and lights the growing plant (hero); wind(x, t, who): wind.js;
// areas: [{ color, items: showcase() }], in focus order.
// was: a picture of the scene this one takes over from, to melt out of it
// (grass, light and shadows all change a little), or null.
// → { frame(t), follow(W, layout), perches, stands, cover, air, painted, phase }, t in seconds. The sprites must be loaded (tint.js).
export function createScene({ canvas, W, H, phone, dark, bg, sky, layout, wind, areas, seed = 7, was = null }) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const g = canvas.getContext('2d');
  const hazeColor = dark ? mix(bg, sky.light, .16) : mix(bg, mix([190, 214, 222], sky.light, .35), .6);
  const lamp = layout.arc ? lightAt({ layout, W, sky, phone }) : { x: W / 2, y: 0, on: false, altitude: sky.body.altitude };

  const gold = layout.arc ? sky.gold ?? 0 : 0;

  const colors = areas.map((a, i) => harmonise(a.color, i, sky.light, dark));
  const plants = areas.flatMap((a, rank) => a.items.map((item, i) => {
    const art = sprite(item.key), at = layout.place(rank, i, item);
    if (!art || !at) return null;
    // A Braidstem carries the colours of two areas.
    const color2 = item.species === 'braidstem' ? colors[rank ? 0 : 1] : null;
    const nth = a.items.slice(0, i).filter(o => o.key === item.key).length;
    return { ...makePlant(item, art, colors[rank], color2, at), item, rank, i, id: `${rank}.${item.key}.${nth}` };
  })).filter(Boolean).sort((a, b) => a.y - b.y);
  plants.forEach((p, n) => { p.who = n; }); // its number in the wind
  const hero = layout.hero ? plants.find(p => p.sprout) : null;
  const layers = layout.layers.map(paintGround);
  const rnd = randomStream(seed), stars = randomStream(seed + 1);
  const motes = Array.from({ length: phone ? 9 : 16 }, () => ({ u: rnd(), v: rnd(), s: .3 + rnd() * .7, f: rnd() * 7 }));
  const skyPicture = layout.arc && paintSky();
  let began;
  let painted = 0; // the moment the picture shows
  const W0 = W, knots0 = layout.knots; // what the pictures were painted at
  let clouds = layout.arc && createClouds({ W, layout, night: sky.night });

  function makePlant(item, art, color, color2, at) {
    const shrink = layout.shrink ?? (phone ? .66 : 1);
    // The tall ones never touch the top edge.
    const fit = Math.min(at.k * sproutScale(item), (at.y - (phone ? 3 : 7)) / (art.h * art.scale * shrink));
    const k = art.scale * fit * shrink;
    const w = art.w * k, h = art.h * k;
    const open = layout.openSky; // step out of the corner that stays empty
    if (open && at.x - w / 2 < open.right && at.y - h < open.bottom) at = { ...at, x: at.x + Math.min(34, open.right - (at.x - w / 2)) };
    const fromRight = lamp.x > at.x;
    const flip = fromRight && !item.sprout; // the bake is lit from the left
    const picture = canvasOf(w * dpr, h * dpr), x = picture.getContext('2d');
    const mirror = ctx => { if (flip) { ctx.translate(picture.width, 0); ctx.scale(-1, 1); } };
    x.imageSmoothingQuality = 'high';
    mirror(x);
    // Distance: colour drains into the air and edges soften.
    if (at.haze > .3) x.filter = `blur(${(at.haze - .2) * .9 * dpr}px)`;
    x.drawImage(tinted(item.key, color2 ? [color, color2] : color, dark ? 'dark' : 'light'), 0, 0, picture.width, picture.height);
    x.filter = 'none';
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    const far = fromLch([dark ? .42 : .9, dark ? .07 : .055, toLch(color)[2]]);
    x.fillStyle = css(mix(hazeColor, far, .6), at.haze * .9);
    x.fillRect(0, 0, picture.width, picture.height);
    if (lamp.on || !layout.arc) {
      const lit = x.createLinearGradient(fromRight ? picture.width : 0, 0, fromRight ? 0 : picture.width, picture.height * .5);
      lit.addColorStop(0, css(sky.light, .2 + .16 * sky.low));
      lit.addColorStop(.6, css(sky.light, 0));
      x.fillStyle = lit;
      x.fillRect(0, 0, picture.width, picture.height);
    }
    if (gold) backlight(x, at, h, toLch(color)[2]);
    let glow = null; // a lantern's or a seed's own light
    const light = glowOf(item.key);
    if (light) {
      glow = canvasOf(picture.width, picture.height);
      const y = glow.getContext('2d');
      mirror(y);
      y.globalAlpha = 1 - at.haze;
      y.drawImage(light, 0, 0, glow.width, glow.height);
    }
    return {
      color, picture, glow, v: at.v, x: at.x, y: at.y, w, h, haze: at.haze, shadow: shadowOf(picture, w, h),
      bx: (flip ? art.w - art.baseX : art.baseX) * k, by: art.baseY * k,
      bend: 1.15 - .28 * item.z, // small plants whip, trees barely move
      perches: item.sprout || at.haze > .3 ? [] : art.perches.map(([px, py]) => ({
        dx: ((flip ? art.w - px : px) - (flip ? art.w - art.baseX : art.baseX)) * k, h: (art.baseY - py) * k,
      })),
      sturdy: !SLIGHT.has(item.species), sprout: item.sprout,
    };
  }

  // A plant with the low sun behind it: its glass goes deep, most at the foot
  // and far from the sun, and its edges on the sun's side catch fire. Never
  // black: its colour says which area it is.
  function backlight(x, at, h, hue) {
    const c = x.canvas, shape = canvasOf(c.width, c.height), edge = canvasOf(c.width, c.height);
    shape.getContext('2d').drawImage(c, 0, 0);
    const sx = lamp.x - at.x, sy = lamp.y - (at.y - h / 2), far = Math.hypot(sx, sy) || 1;
    const near = Math.exp(-((sx / (W * .22)) ** 2)), much = gold * (1 - at.haze * .6);
    const deep = mix(fromLch([dark ? .46 : .52, .15, hue]), [104, 84, 122], .12);
    const shade = x.createLinearGradient(0, 0, 0, c.height);
    shade.addColorStop(0, css(deep, much * (.55 - .4 * near)));
    shade.addColorStop(1, css(deep, much * (.9 - .2 * near)));
    x.globalCompositeOperation = 'multiply'; // keeps the glass's own veins and glints
    x.fillStyle = shade;
    x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in';
    x.drawImage(shape, 0, 0);
    // What is left of the shape once a copy moved away from the sun is cut out.
    const e = edge.getContext('2d'), step = (phone ? 1.1 : 1.6) * dpr;
    // Several times over: clear glass has to count as solid here, or whole
    // leaves turn grey instead of their edges lighting up.
    const often = draw => { for (let i = 0; i < 5; i++) draw(); };
    often(() => e.drawImage(shape, 0, 0));
    e.globalCompositeOperation = 'destination-out';
    often(() => e.drawImage(shape, -sx / far * step, -sy / far * step));
    e.globalCompositeOperation = 'source-in';
    e.fillStyle = css(mix(sky.light, [255, 236, 178], .7));
    e.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = much * (.45 + .55 * near);
    x.drawImage(edge, 0, 0);
    x.globalAlpha = 1;
  }

  function shadowOf(picture, w, h) {
    const c = canvasOf(w * dpr / 2, h * dpr / 2), x = c.getContext('2d');
    x.filter = `blur(${1.2 * dpr}px)`;
    x.drawImage(picture, 0, 0, c.width, c.height);
    x.filter = 'none';
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = dark ? css([0, 0, 0], .72) : css([38, 74, 66], .5);
    x.fillRect(0, 0, c.width, c.height);
    // It thins out towards the tip, as the light creeps in round it.
    const fade = x.createLinearGradient(0, 0, 0, c.height);
    fade.addColorStop(0, css([0, 0, 0], .15));
    fade.addColorStop(1, css([0, 0, 0], 1));
    x.globalCompositeOperation = 'destination-in';
    x.fillStyle = fade;
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // One hill: its body, its lit edge, and on the near one everything that
  // lies on the ground.
  function paintGround(layer, i) {
    const near = i === layout.layers.length - 1;
    const c = canvasOf(W * dpr, H * dpr), x = c.getContext('2d');
    x.scale(dpr, dpr);
    let body = dark ? mix([54, 84, 78], [70, 104, 98], 1 - layer.tone) : mix([176, 206, 190], [196, 216, 220], 1 - layer.tone);
    if (layout.hero) body = mix(body, hexRgb(areas[0].color), .3); // the session's own colour, in its own ground
    body = mix(body, dark ? [30, 34, 48] : [138, 142, 150], gold * .4); // against the light, like the plants
    const lit = mix(body, sky.light, dark ? .3 : .55);
    for (let q = 0; q < W; q += 2) {
      const y = layer.ground(q), a = layout.solid(q) * (dark ? .62 : .8) * (.45 + .55 * layer.tone);
      if (a < .004) continue;
      const glowHere = lamp.on ? Math.exp(-(((q - lamp.x) / (W * .2)) ** 2)) : 0;
      const col = mix(body, lit, .25 + .75 * glowHere), fall = x.createLinearGradient(0, y, 0, y + layer.fade);
      fall.addColorStop(0, css(col, a));
      fall.addColorStop(.35, css(col, a * .62));
      fall.addColorStop(1, css(col, 0));
      x.fillStyle = fall;
      x.fillRect(q, y, 2, layer.fade);
      // Faint on purpose: it shows through clear glass standing in front.
      const rim = layout.solid(q) * (.12 + .7 * glowHere * (lamp.on ? 1 : .2)) * (dark ? .25 : .5);
      x.fillStyle = css(dark ? sky.light : WHITE, rim);
      x.fillRect(q, y - .4, 2, 1);
    }
    if (near) {
      plants.forEach(p => paintColorPool(x, p));
      if (layout.stream) paintStream(x);
      if (lamp.on) plants.forEach(p => paintShadow(x, p));
    }
    return { picture: c, blades: near ? growGrass(layer) : [], near };
  }

  // The colour a plant's glass lays on the ground, away from the light.
  function paintColorPool(x, p) {
    const r = Math.max(9, p.w * .75), rgb = hexRgb(p.color);
    const dx = lamp.on ? Math.sign(p.x - lamp.x) * Math.min(r * .5, Math.abs(p.x - lamp.x) * .1) : 0;
    x.save();
    x.translate(p.x + dx, p.y + 1);
    x.scale(1, .26);
    const pool = x.createRadialGradient(0, 0, 0, 0, 0, r);
    pool.addColorStop(0, css(rgb, (dark ? .34 : .26) * (1 - p.haze * .7)));
    pool.addColorStop(1, css(rgb, 0));
    x.fillStyle = pool;
    x.beginPath();
    x.arc(0, 0, r, 0, TAU);
    x.fill();
    x.restore();
  }

  // Cast shadows. The sun or moon stands behind the garden, so a shadow
  // starts at the stem and comes towards you, away from the point on the
  // horizon under the light: straight down for a plant in front of it, fanning
  // out to the sides. Longer when the light is low.
  function paintShadow(x, p) {
    const { dx, dy } = shadowFall({ x: p.x - lamp.x, y: p.y - layout.arc.hor, altitude: lamp.altitude });
    x.save();
    x.globalAlpha = (dark ? .6 : .46) * (1 - p.haze) * smooth(-5, 3, lamp.altitude);
    x.transform(1, 0, -dx, -dy, p.x, p.y); // the picture's foot stays put; its top lands at (dx, dy) × height
    x.drawImage(p.shadow, -p.bx, -p.by, p.w, p.h);
    x.restore();
  }

  // Flat pools of light laid along the bend, widest and faintest first.
  function paintStream(x) {
    const S = layout.stream, col = lamp.on || gold ? mix(sky.light, [255, 206, 150], gold * .5) : (dark ? [150, 180, 190] : WHITE);
    const c = dark ? mix(col, [120, 170, 175], .35 * (1 - gold)) : mix(WHITE, col, .22 + .4 * gold);
    for (const [size, alpha, soft] of [[2.3, .2, 5], [1.45, .34, 2.4], [.9, dark ? .42 : .9, .7]]) {
      const t = canvasOf(W * dpr, H * dpr), y = t.getContext('2d');
      y.scale(dpr, dpr);
      y.fillStyle = css(c, 1);
      for (let v = 0; v <= S.end; v += .0025) {
        const w = S.wide(v) * size;
        y.beginPath();
        y.ellipse(S.x(v), S.Y(v), w, Math.max(.6, w * .2), 0, 0, TAU);
        y.fill();
      }
      const fade = y.createLinearGradient(0, S.Y(0), 0, S.Y(S.end));
      [[0, .25], [.25, 1], [.62, .8], [1, 0]].forEach(([at, a]) => fade.addColorStop(at, css([0, 0, 0], a)));
      y.globalCompositeOperation = 'destination-in';
      y.fillStyle = fade;
      y.fillRect(0, 0, W, H);
      x.save();
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalAlpha = alpha;
      x.filter = `blur(${soft * dpr * (phone ? .6 : 1)}px)`;
      x.drawImage(t, 0, 0);
      x.restore();
    }
  }

  // Clear glass blades, thicker round the plants.
  function growGrass(layer) {
    const blades = [], S = layout.stream, tufts = Math.round(layer.grass * W / (phone ? 20 : 26));
    const base = dark ? mix([92, 138, 122], sky.light, .15) : mix([126, 172, 150], WHITE, .18);
    const across = layout.knots ? warp([0, .2, .85, 1], layout.knots) : u => u * W;
    for (let b = 0; b < tufts; b++) {
      // Each tuft has luck of its own: a wider page adds some and moves none.
      const rnd = randomStream(seed * 1009 + b);
      const by = plants.length && rnd() < .55 ? plants[Math.floor(rnd() * plants.length)] : null;
      const q = by ? by.x + (rnd() + rnd() - 1) * 46 : across(rnd());
      const v = rnd(), at = layer.spread(v, q);
      if (layout.hero && Math.abs(q - W / 2) < 18) continue;
      if (S && Math.abs(q - S.x(v)) < S.wide(v) * 1.3) continue;
      const tint = by && rnd() < .5 ? hexRgb(by.color) : null, k = at.k * (phone ? .7 : 1);
      const tall = (4 + rnd() * rnd() * 12) * k, count = 2 + Math.floor(rnd() * 3);
      const alpha = layout.solid(q) * (.3 + .3 * rnd()) * (.45 + .55 * v);
      for (let j = 0; j < count; j++) {
        const f = j / (count - 1) - .5;
        blades.push({
          x: q + f * 2.4 * k, y: at.y, h: tall * (1 - Math.abs(f) * .7 * rnd()), lean: f * 1.5 + (rnd() - .5) * .3,
          who: 100 + b, color: css(tint ? mix(base, tint, .45) : base, alpha), width: .6 + rnd() * .5,
        });
      }
    }
    return blades;
  }

  function paintSky() {
    const c = canvasOf(W * dpr, H * dpr), x = c.getContext('2d'), { arc } = layout;
    x.scale(dpr, dpr);
    const blob = (cx, cy, r, squash, col, a) => {
      x.save();
      x.translate(cx, cy);
      x.scale(1, squash);
      const gr = x.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, css(col, a));
      gr.addColorStop(.45, css(col, a * .42));
      gr.addColorStop(1, css(col, 0));
      x.fillStyle = gr;
      x.fillRect(-r, -r, 2 * r, 2 * r);
      x.restore();
    };
    const R = W * (phone ? .55 : Math.min(.42, 560 / W)), strength = lamp.on ? 1 : .3;
    if (gold) { // cool overhead, rose below it, and gold along the hills
      const a = gold * (dark ? .5 : 1);
      blob(lamp.x, layout.skyTop, R * 1.8, .14, [138, 156, 214], .5 * a);
      blob(lamp.x, (layout.skyTop + arc.hor) / 2, R * 1.45, .13, [240, 128, 158], .55 * a);
      blob(lamp.x, arc.hor, R * 1.25, .1, [255, 186, 84], .8 * a);
    }
    blob(lamp.x, lamp.y, R, .55, mix(sky.light, sky.night ? [130, 140, 255] : [255, 200, 150], .25), (dark ? .16 : .5) * strength * (.6 + .4 * sky.low) * (1 - .55 * gold));
    if (sky.night) {
      if (!dark) blob(lamp.x, lamp.y, R * 1.3, .6, [168, 178, 226], .3);
      for (let i = phone ? 8 : 20; i > 0; i--) {
        const sx = W * (arc.x0 + (1 - arc.x0) * stars()), sy = layout.skyTop + stars() * (arc.hor - layout.skyTop), size = stars();
        x.fillStyle = css(dark ? [220, 230, 255] : [150, 160, 205], (.25 + .6 * size) * layout.solid(sx));
        x.beginPath();
        x.arc(sx, sy, .5 + size * .6, 0, TAU);
        x.fill();
      }
    } else {
      blob(lamp.x, arc.hor, R * 1.2, .16, mix(sky.light, [255, 170, 150], sky.low * .5), (dark ? .13 : .42) * strength);
    }
    if (lamp.on) {
      const { r } = lamp;
      blob(lamp.x, lamp.y, r * 4, 1, sky.light, dark ? .4 : .75);
      // Setting, it goes down behind the hill, which is thin enough to see through.
      x.save();
      x.beginPath();
      x.moveTo(0, 0);
      for (let q = 0; q <= W; q += 4) x.lineTo(q, layout.layers[0].ground(q));
      x.lineTo(W, 0);
      x.clip();
      if (sky.night) paintMoon(x, r); else paintSun(x, r);
      x.restore();
    }
    // The sky has no frame: it thins out at the sides, the top and into the ground.
    x.globalCompositeOperation = 'destination-in';
    const mask = (gr, stops) => {
      stops.forEach(([at, a]) => gr.addColorStop(at, css([0, 0, 0], a)));
      x.fillStyle = gr;
      x.fillRect(0, 0, W, H);
    };
    const high = sky.night ? arc.top : arc.sunTop;
    mask(x.createLinearGradient(0, 0, 0, H), [[0, 0], [(high - (phone ? 9 : 13)) / H, .75], [high / H, 1], [phone ? .71 : .65, 1], [1, 0]]);
    if (!phone) mask(x.createLinearGradient(0, 0, W, 0), [[0, 0], [.22, 1], [1, 1]]);
    return c;
  }

  function paintSun(x, r) {
    const gr = x.createRadialGradient(lamp.x - r * .3, lamp.y - r * .3, 0, lamp.x, lamp.y, r);
    gr.addColorStop(0, css([255, 255, 246], .98));
    gr.addColorStop(1, css(mix(mix(sky.light, [255, 214, 130], .4), [255, 190, 92], gold * .6), .96));
    x.fillStyle = gr;
    x.beginPath();
    x.arc(lamp.x, lamp.y, r, 0, TAU);
    x.fill();
  }

  // The moon at its real phase: the lit half's edge, then the terminator.
  function paintMoon(x, r) {
    const gr = x.createRadialGradient(lamp.x - r * .3, lamp.y - r * .3, 0, lamp.x, lamp.y, r);
    gr.addColorStop(0, css(WHITE));
    gr.addColorStop(1, css(dark ? [213, 220, 245] : [244, 245, 255]));
    x.fillStyle = gr;
    if (!dark) { x.shadowColor = css([90, 100, 170], .75); x.shadowBlur = 9 * dpr; }
    const f = sky.moon.illumination, litRight = sky.moon.litRight;
    x.beginPath();
    x.arc(lamp.x, lamp.y, r, -Math.PI / 2, Math.PI / 2, !litRight);
    x.ellipse(lamp.x, lamp.y, Math.abs(1 - 2 * f) * r, r, 0, Math.PI / 2, -Math.PI / 2, (f < .5) === litRight);
    x.fill();
    x.shadowBlur = 0;
  }

  const leanOf = (p, t) => p.h * .13 * wind(p.x, t, p.who) * p.bend * (1 - p.haze * .4);
  function drawPlant(p, t) {
    const lean = leanOf(p, t);
    const draw = img => drawBent(g, img, (p.x - p.bx) * dpr, (p.y - p.by) * dpr, lean * dpr);
    draw(p.picture);
    // Plainly over the plant, never additive: warm light added to blue glass goes white.
    const lit = p.glow ? sky.dusk * (dark ? .92 : .75) : 0;
    if (lit > .02) {
      g.globalAlpha = lit * (.94 + .06 * Math.sin(t * .9 + p.x));
      draw(p.glow);
      g.globalAlpha = 1;
    }
  }

  function drawBlades(blades, t) {
    g.lineCap = 'round';
    for (const b of blades) {
      const w = wind(b.x, t, b.who) + b.lean;
      g.strokeStyle = b.color;
      g.lineWidth = b.width;
      g.beginPath();
      g.moveTo(b.x, b.y);
      g.quadraticCurveTo(b.x + w * b.h * .1, b.y - b.h * .6, b.x + w * b.h * .55, b.y - b.h);
      g.stroke();
    }
  }

  // The growing plant of a focus session: a light that breathes behind it…
  function drawHalo(p, t) {
    const k = p.h / 26, breath = .5 + .5 * Math.sin(t * .75), r = 34 * k * (1 + .08 * breath), y = p.y - 14 * k;
    const rgb = hexRgb(p.color), light = g.createRadialGradient(p.x, y, 0, p.x, y, r);
    light.addColorStop(0, css(mix(rgb, WHITE, .3), .22 + .06 * breath));
    light.addColorStop(.35, css(rgb, .1));
    light.addColorStop(1, css(rgb, 0));
    g.fillStyle = light;
    g.fillRect(p.x - r, y - r, 2 * r, 2 * r);
  }

  // …and a few sparks rising into it.
  function drawSparks(p, t) {
    const pale = mix(hexRgb(p.color), WHITE, .7), k = p.h / 26;
    for (let i = 0; i < 7; i++) {
      const m = (i * .618) % 1, up = (t * (.07 + .05 * m) + m * 5) % 1, turn = i * 2.4 + t * .15;
      g.fillStyle = css(pale, .7 * Math.sin(up * Math.PI));
      g.beginPath();
      g.arc(p.x + Math.cos(turn) * 18 * k * (1 - up * .6), p.y + 2 - up * (p.h + 10 * k), .7 + .8 * m, 0, TAU);
      g.fill();
    }
  }

  // Glints carried down the stream.
  function drawMotes(t) {
    const S = layout.stream;
    for (const m of motes) {
      const v = (m.v + t * .018 * m.s) % 1;
      const a = Math.max(0, Math.sin(t * .8 * m.s + m.f)) * smooth(0, .2, v) * (dark ? .7 : 1);
      g.fillStyle = css(WHITE, a);
      g.beginPath();
      g.ellipse(S.x(v) + (m.u - .5) * 1.5 * S.wide(v), S.Y(v), 1 + 3 * v * m.s, .5 + .5 * v, 0, 0, TAU);
      g.fill();
    }
  }

  // The sun or moon lying on the water: short strokes that come and go, on the
  // side of the stream towards the light and mostly where it is close.
  function drawGlitter(t) {
    if (!lamp.on) return;
    const S = layout.stream, n = phone ? 14 : 22, power = sky.night ? .7 : .3 + .7 * gold;
    const color = mix(sky.night ? WHITE : sky.light, [255, 206, 120], gold * .6);
    for (let i = 0; i < n; i++) {
      const v = (i + .5) / n, wide = S.wide(v), x = S.x(v);
      const at = x + Math.max(-.6, Math.min(.6, (lamp.x - x) / (W * .1))) * wide;
      const near = .3 + .7 * Math.exp(-(((x - lamp.x) / (W * .16)) ** 2));
      const flick = .5 + .5 * Math.sin(t * (.7 + (i * .618) % 1 * .8) + i * 2.4);
      g.fillStyle = css(color, power * near * flick * smooth(0, .12, v) * (1 - smooth(.8, 1, v)));
      g.beginPath();
      g.ellipse(at + Math.sin(t * .4 + i * 1.7) * wide * .12, S.Y(v), wide * (.22 + .2 * flick), .5 + .7 * v, 0, 0, TAU);
      g.fill();
    }
  }

  // The page is changing width (the areas panel sliding): everything keeps its
  // place in the grove and moves over with it. Cheap enough for every frame;
  // pictures are stretched meanwhile, so a new scene follows once it settles.
  // next must be of the same kind (clearing.js).
  function follow(width, next) {
    W = width;
    layout = next;
    canvas.width = W * dpr;
    canvas.style.width = `${W}px`;
    clouds = createClouds({ W, layout, night: sky.night });
    for (const p of plants) Object.assign(p, (({ x, y }) => ({ x, y }))(layout.place(p.rank, p.i, p.item)));
    const to = warp(knots0, layout.knots);
    for (const { blades } of layers) for (const b of blades) b.x = to(b.x0 ??= b.x);
    was = null;
  }

  function drawWide(picture) {
    if (W === W0) { g.drawImage(picture, 0, 0); return; }
    const a = knots0, b = layout.knots, h = picture.height;
    for (let i = 0; i < a.length - 1; i++) {
      g.drawImage(picture, a[i] * dpr, 0, (a[i + 1] - a[i]) * dpr, h, b[i] * dpr, 0, (b[i + 1] - b[i]) * dpr, h);
    }
  }

  function frame(t) {
    paint(t);
    if (!was) return;
    const f = (t - (began ??= t)) / MELT;
    if (f >= 1) { was = null; return; }
    // A true mix of the two, so what is the same in both never flickers.
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = css([0, 0, 0], f);
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 1 - f;
    g.drawImage(was, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  function paint(t) {
    painted = t;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (skyPicture) {
      drawWide(skyPicture);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawClouds(g, clouds(Date.now() / 1000), dark, gold);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    for (const layer of layers) {
      drawWide(layer.picture);
      if (!layer.near) continue;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBlades(layer.blades, t);
      if (layout.stream) { drawGlitter(t); drawMotes(t); }
      if (hero) drawHalo(hero, t);
      g.setTransform(1, 0, 0, 1, 0, 0);
      plants.forEach(p => drawPlant(p, t));
      if (!hero) continue;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSparks(hero, t);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  // Where a creature can sit: each plant's highest points, clear of the haze.
  // flex: how far that point moves in the wind, per px of its height, so
  // whoever sits there moves exactly as drawBent() bends the stem.
  // The key outlives a rebuild, and so does whoever is sitting there.
  const perches = () => plants.flatMap(p => p.perches.map((q, j) => ({
    key: `${p.id}.${j}`, plant: p.id, who: p.who, v: p.v, x: p.x + q.dx, y: p.y - q.h, h: q.h, root: p.x, sturdy: p.sturdy,
    flex: .13 * p.bend * (1 - p.haze * .4) * (q.h / p.h) ** .8,
  })));

  // Where the plants stand, for whoever walks among them.
  const stands = () => plants.map(p => ({ id: p.id, v: p.v, x: p.x, y: p.y, w: p.w, h: p.h, tree: p.item.z === 2 }));

  // A creature is drawn on a canvas of its own, over this one (life.js): the
  // plants in front of it are painted onto it again, as they are in the picture
  // now. g: that canvas, with scene px as its units; r: the part it covers;
  // near: is this plant in front?
  let patch = null;
  function cover(to, r, near) {
    for (const p of plants) {
      const lean = leanOf(p, painted), x = p.x - p.bx, y = p.y - p.by;
      if (x + Math.min(0, lean) > r.x + r.w || x + p.w + Math.max(0, lean) < r.x || y > r.y + r.h || y + p.h < r.y || !near(p)) continue;
      // By way of a patch in this canvas's own pixels: slices drawn straight onto a turned or shrunk one leave seams.
      const x0 = Math.floor(r.x * dpr), y0 = Math.floor(r.y * dpr), w = Math.ceil(r.w * dpr) + 2, h = Math.ceil(r.h * dpr) + 2;
      patch ??= canvasOf(1, 1);
      if (patch.width < w || patch.height < h) { patch.width = Math.max(w, patch.width); patch.height = Math.max(h, patch.height); }
      const q = patch.getContext('2d');
      q.setTransform(1, 0, 0, 1, 0, 0);
      q.clearRect(0, 0, w, h);
      q.translate(-x0, -y0);
      drawBent(q, p.picture, x * dpr, y * dpr, lean * dpr, y0, y0 + h);
      to.drawImage(patch, 0, 0, w, h, x0 / dpr, y0 / dpr, w / dpr, h / dpr);
    }
  }

  return { frame, follow, perches, stands, cover, air: css(hazeColor), get painted() { return painted; }, phase: sky.phase, gold };
}
