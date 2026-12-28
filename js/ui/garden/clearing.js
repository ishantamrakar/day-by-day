// UI: "the clearing", the lie of Today's garden: its hills, the stream of
// light through it, and the places plants stand. Numbers only, no DOM.
//
// Chosen by the maintainer (2026-12-22) over ridges, a bank, and areas side
// by side in a row: one grove round a stream, plants of different areas
// mingling at the edges, so it reads as one garden. It has no frame and no
// labels, and the ground fades out before it has an edge.
//
// The grove has a size of its own (U) and stands off-centre; a wider page
// gets more meadow, not a longer row. The stream leaves through the gap
// between the page's two columns.

export const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// From one width of the scene to another: xs[i] goes to to[i], evenly between,
// and shifted beyond the ends. Both lists rise.
export function warp(xs, to) {
  const last = xs.length - 1;
  return x => {
    if (x <= xs[0]) return x + to[0] - xs[0];
    if (x >= xs[last]) return x + to[last] - xs[last];
    let i = 0;
    while (x > xs[i + 1]) i++;
    return to[i] + (x - xs[i]) / (xs[i + 1] - xs[i]) * (to[i + 1] - to[i]);
  };
}

// Most plants per area, by how many areas are in focus (index).
const MOST = { desktop: [0, 11, 8, 6, 5], phone: [0, 7, 5, 4, 3] };

// Places, [across 0–1, near 0–1], in the order an area's plants take them:
// the first stands at the heart of its group, the last few cross into
// another's. One list per area, in focus order.
const WIDE = [
  [[.605, .74], [.73, .26], [.535, .2], [.668, .98], [.79, .6], [.695, .5], [.555, 1], [.735, .95], [.47, .82], [.32, .95], [.845, .9]],
  [[.215, .5], [.285, .12], [.17, .8], [.262, .93], [.83, .3], [.2, 1], [.345, .55], [.875, .74], [.11, .9]],
  [[.44, .02], [.487, .16], [.462, .1], [.955, .1], [.41, .22], [.51, .34]],
  [[.985, .3], [.945, .2], [1.015, .56], [.965, .66], [.12, .34]],
];
const TIGHT = [
  [[.665, .6], [.8, .3], [.565, .2], [.735, .93], [.875, .72], [.5, .72], [.62, 1], [.34, .92], [.825, 1], [.42, .5]],
  [[.33, .4], [.405, .12], [.955, .5], [.3, .97], [.375, .85], [.21, .9]],
  [[.925, .06], [.475, .05], [.865, .42], [.955, .2], [.18, .5]],
  [[.515, .02], [.72, .06], [.215, .3], [.29, .16], [.13, .7]],
];
// On a phone the garden keeps open sky at the left (maintainer, 2026-12-23:
// filling the whole width was tried and looked worse). A good spell's words
// stand there, so plants also keep clear of this corner, in px.
const OPEN_SKY = { right: 110, bottom: 50 };

// The part of the scene above the ground that stays blank (maintainer,
// 2026-12-23): no creature goes there. Only a tall plant may, the sun, moon and
// stars, which rise a little higher (SKY_TOP), and the clouds, which drift
// over the treetops (CLOUD_TOP; maintainer, 2026-12-25).
const EMPTY_TOP = .4, SKY_TOP = .24, CLOUD_TOP = .02;
// The sun's own line: under SKY_TOP a winter noon looked like mid-morning
// (maintainer, 2026-12-25). The strip above it stays blank.
const SUN_TOP = .1;
const OVER = -.25; // the depth of the hill's crest

// W: the scene's width. ground: the y of its nearest ground. n: areas in
// focus. clear: how far in from the left the clock needs. gapX: the middle of
// the gap between the columns, or null when they're stacked.
export function clearing({ W, ground, phone, n, clear = 0, gapX = null }) {
  const s = phone ? .62 : 1, top = ground * EMPTY_TOP;
  const back = ground - (phone ? 32 : 48);
  const left = phone ? 6 : clear;
  const end = W - (phone ? 6 : 26);
  const U = Math.min(end - left, 930 + Math.max(0, W - 1700) * .25);
  const tight = phone || U < 600;
  const G0 = Math.max(left, Math.min(end - U, gapX ? gapX - .4 * U : .655 * W - .62 * U));
  const X = u => G0 + u * U;
  // The horizon drops under the clock, so its digits stand on open sky.
  const dip = x => (phone ? 0 : 17 * (1 - smooth(clear * .7, clear * 1.75, x)));
  const Y = (v, x = 1e4) => back + (ground - back) * Math.pow(Math.max(0, v), 1.1) + dip(x) * Math.max(0, 1 - v);
  const K = v => (phone ? .56 : .52) + (phone ? .48 : .71) * v;

  const haze = v => .5 * Math.max(0, 1 - v) ** 1.4;

  const gx = gapX ?? X(.44);
  const stream = curve(tight
    ? [[0, X(.72)], [.22, X(.6)], [.5, X(.435)], [.76, X(.45)], [1, X(.545)], [1.4, X(.6)]]
    : [[0, X(.665)], [.2, X(.575)], [.45, X(.425)], [.72, gx - 34], [1, gx], [1.6, gx + 4]]);
  const wide = v => (phone ? 1.6 + 9 * v * v : 2.5 + 19 * v * v);

  const areas = Math.min(4, Math.max(1, n));
  const lists = tight ? TIGHT : WIDE;
  const most = MOST[phone ? 'phone' : 'desktop'][areas];
  const room = !phone && U < 600 ? Math.max(1, Math.round((W - clear - 20) / 32 / areas)) : most;

  // Where area `rank`'s `i`-th plant stands: { x, y, k (size), haze }.
  function place(rank, i, item) {
    const p = lists[rank] && lists[rank][i];
    if (!p) return null;
    const v = item.sprout ? Math.max(p[1], .5) : p[1]; // a sprout starts nearer, where it can be seen
    let x = X(p[0]);
    const c = stream(v), w = wide(v) + (item.z === 2 ? 14 : 8) * s;
    if (Math.abs(x - c) < w) x = c + (x < c ? -w : w); // the light stays clear
    return { x, v, y: Y(v, x), k: K(v) * (item.z || item.sprout ? 1 : 1.2), haze: haze(v) };
  }

  const hill = x => back + dip(x) - 2 * s - 11 * s * Math.exp(-(((x - X(.73)) / (.3 * U)) ** 2))
    - 6 * s * Math.exp(-(((x - X(.22)) / (.2 * U)) ** 2)) - 2 * s * Math.sin(x / 90);
  const lea = x => back + dip(x) + 7 * s + 3 * s * Math.sin(x / 150 + 1);
  return {
    perArea: Math.min(most, room),
    // Two layouts of one kind differ only by warp(a.knots, b.knots): plants keep
    // their places in the grove.
    kind: `${phone} ${tight} ${areas}`,
    knots: [0, G0, G0 + U, W],
    place,
    top,
    skyTop: ground * SKY_TOP,
    cloudTop: ground * CLOUD_TOP,
    openSky: phone ? OPEN_SKY : null,
    layers: [
      { ground: hill, fade: 46 * s, tone: .28, grass: 0 },
      { ground: lea, fade: phone ? 56 : 92, tone: .62, grass: phone ? 1.6 : 1.5, spread: (v, x) => ({ y: Y(v, x), k: K(v) }) },
    ],
    // The ground the creatures walk (life.js), in the plants' own perspective.
    // v: how near, as in WIDE. Above 0 it is meadow; from 0 back to OVER, the
    // hill's far slope; further still they are going down behind it.
    land: {
      far: .1, near: 1, over: OVER, // no nearer than the ground line: the cards below would cut off its feet
      at(v, x) {
        // Level as it passes the crest, or whoever goes over would bounce on it.
        const past = OVER - v, y = v >= 0 ? Y(v, x) : past <= 0 ? Y(0, x) + (hill(x) - Y(0, x)) * smooth(0, OVER, v) : hill(x) + 60 * s * past * past / (past + .1);
        return { y, k: K(v) / K(1), haze: haze(v) };
      },
      crest: hill,
      // The water's banks at a depth, for whoever comes to drink or cross.
      banks: v => ({ left: stream(v) - wide(v), right: stream(v) + wide(v) }),
    },
    stream: { x: stream, Y, wide, end: phone ? 1.22 : 1.5 },
    // How solid the ground is across the page: thinner under the clock.
    solid: x => (phone ? 1 : .3 + .7 * smooth(clear * .5, clear * 1.7, x)),
    // The path the sun and moon take, east (left) to west (right): a low one,
    // so that even at its highest the whole disc is under SKY_TOP (the moon) or
    // SUN_TOP (the sun). How they climb it: scene.js lightAt().
    arc: { x0: phone ? .34 : Math.max(.3, (clear + 30) / W), x1: phone ? .9 : .95, top: ground * SKY_TOP + (phone ? 9 : 13), sunTop: ground * SUN_TOP + (phone ? 9 : 13), hor: back - 4 * s },
  };
}

// A smooth curve through [t, x] points (cubic, tangents from the neighbours).
function curve(pts) {
  return t => {
    let i = 0;
    while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
    const [a, p] = pts[i], [b, q] = pts[i + 1];
    const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
    const slope = j => {
      const c = pts[Math.max(0, j - 1)], d = pts[Math.min(pts.length - 1, j + 1)];
      return (d[1] - c[1]) / (d[0] - c[0]) * (b - a);
    };
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * slope(i) + (3 * u2 - 2 * u3) * q + (u3 - u2) * slope(i + 1);
  };
}
