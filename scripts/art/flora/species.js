/* The eleven species, as they grow. z: 0 small (30-42 display px tall), 1 shrub
   (58-72), 2 tree (75-122). Each size is its own stage of life, not a scale:
   the small one is a young plant, the shrub branches or clumps, the tree has
   a trunk and a crown. Shapes follow the approved 2D art (garden-flora.html). */
import { V, UP, Plant, KIND, around, perp, lerp, clamp, rng, PROFILE } from './geom.js';
const { PI, sin, cos } = Math, GA = 2.39996;
const G = { }; export const BUILD = G;

// surface roots, so a trunk grips the ground instead of being cut off by it
function roots(P, r, n = 5, lean = 0) {
  for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + P.s(.35) + .3, L = r * P.j(2.3, .25), d = V(cos(a), 0, sin(a) * .8);
    P.tube([V(lean * r * 1.5, r * 1.5, 0).addScaledVector(d, r * .2), V(lean * r * .6, r * .62, 0).addScaledVector(d, r * .72), V(0, r * .18, 0).addScaledVector(d, L * .62), V(0, -r * .35, 0).addScaledVector(d, L)], t => r * lerp(.62, .2, t), { nr: 8, tone: .5 }); }
}
const SOLE = V(0, -1.5, 0);
// ── Dawnpane: scallop fans of ginkgo-like panes, opening toward the light ──
function fan(P, p, dir, R, n, o = {}) {
  const W = P.W, spread = (o.spread ?? 2.75) * (1 - W * .25);
  const side = perp(dir, V(1, 0, 0)), front = perp(dir, V(0, .15, 1));
  // back whorl tall, middle, front whorl short and leaning out: a half-open cup
  for (const [row, m, len, depth] of [[0, n, 1, -.30], [1, Math.max(2, n - 1), .84, .16], [2, Math.max(1, n - 4), .58, .66]]) {
    if (row === 2 && n < 4) continue;
    for (let i = 0; i < m; i++) {
      if (W > .8 && P.r() < .22) continue;             // withered: some panes have dropped
      const f = m === 1 ? 0 : i / (m - 1) - .5, th = f * spread * (row === 2 ? .7 : row === 1 ? .86 : 1) + P.s(.09);
      const d = dir.clone().multiplyScalar(cos(th)).addScaledVector(side, sin(th)).addScaledVector(front, depth + P.s(.1)).normalize();
      const L = P.j(R * len * (.88 + .16 * cos(th * 1.1)), .07), w = L * P.j(n > 5 ? .30 : .34, .08);
      const face = front.clone().multiplyScalar(row === 2 ? -.6 : 1).addScaledVector(dir, row === 2 ? 1 : .35).addScaledVector(side, -sin(th) * .5);
      P.blade(p, d, face, L, w, { shape: 'fan', ext: u => (1 - .36 * Math.pow(Math.abs(u), 2.3)) * (1 - .10 * Math.exp(-u * u * 60)), curl: row === 2 ? -.5 : .38, cup: .34, sag: .1, vein: 2, thick: .8 + .25 * row, ruffle: .06, wave: .05, twist: P.s(.25), th: Math.max(.35, w * .1), nr: 28 });
    }
  }
  // the calyx the panes sit in
  P.orb(p.clone().addScaledVector(dir, R * .03), R * .095, { axis: dir, squash: 1.25, kind: KIND.stem, thick: 1 });
  P.perch(p.clone().addScaledVector(dir, R * .9 * (1 - W * .5)));
}
function ginkgoLeaf(P, p, d, L) {
  const pet = P.stem(p, d, L * .7, .38, .28, { turn: .3, n: 8, droop: .2 });
  P.blade(pet.tip, pet.tipDir, V(P.s(.4), .7, .8), L, L * .38, { shape: 'fan', ext: u => 1 - .34 * Math.pow(Math.abs(u), 2.2) - .16 * Math.exp(-u * u * 50), curl: .5, cup: .15, sag: .4, vein: 2, thick: 1.25, ruffle: .1, nr: 24 });
}
G.dawnpane = (P, z) => {
  if (z === 0) {
    const s = P.stem(V(), V(-.10, 1, .05), 23, .95, .62, { wander: .16, lean: .7 });
    ginkgoLeaf(P, s.at(.28), V(.95, .45, .3), 7); ginkgoLeaf(P, s.at(.45), V(-.9, .55, .2), 6);
    fan(P, s.tip, s.tipDir, 14.5, 4, { spread: 1.9 });
  } else if (z === 1) {
    const defs = [[V(-.06, 1, 0), 45, 19, 6, .9], [V(.42, 1, .18), 32, 14, 5, .8], [V(-.5, 1, .12), 25, 11.5, 4, -.8]];
    for (const [d, L, R, n, ln] of defs) {
      const s = P.stem(V(d.x * 2, 0, d.z * 3), d, L, 1.15, .7, { turn: .55, wander: .12, lean: ln });
      fan(P, s.tip, s.tipDir.clone().add(V(d.x * .5, .1, 0)).normalize(), R, n);
      ginkgoLeaf(P, s.at(.42), V(d.x >= 0 ? .9 : -.9, .5, .4), 7.5);
      if (L > 40) ginkgoLeaf(P, s.at(.62), V(.8, .6, .1), 6.5);
    }
  } else {
    roots(P, 3); const t = P.stem(SOLE, V(.05, 1, 0), 40, 3.1, 1.9, { wander: .10, lean: .5, flare: .7, lump: .16, wdroop: .35 });
    const limb = (p, d, L, r, R, n, kids) => {
      const s = P.stem(p, d, L, r, .75, { turn: .62, wander: .16, lean: d.x >= 0 ? .4 : -.4, lump: .1 });
      fan(P, s.tip, s.tipDir.clone().add(V(d.x * .35, 0, .12)).normalize(), R, n);
      for (const [tt, dd, l, RR, nn] of kids || []) { const k = P.stem(s.at(tt), dd, l, .95, .6, { turn: .5, wander: .2 }); fan(P, k.tip, k.tipDir.clone().add(V(dd.x * .5, 0, .2)).normalize(), RR, nn); }
    };
limb(t.at(.97), V(-.02, 1, -.05), 33, 1.9, 25, 7, [[.36, V(.85, .55, .55), 13, 10.5, 5]]);
    limb(t.at(.80), V(.98, .55, .05), 34, 1.6, 20, 6, [[.46, V(.85, .1, .6), 11, 10, 4]]);
    limb(t.at(.68), V(-.98, .55, .12), 36, 1.6, 20.5, 6, [[.44, V(-.8, .1, .6), 11, 10, 4], [.60, V(-.1, 1, .4), 13, 10.5, 5]]);
    limb(t.at(.93), V(.62, .75, -.65), 23, 1.2, 13, 5);
    ginkgoLeaf(P, t.at(.5), V(.9, .5, .5), 6.5);
  }
};

// ── Lanternbell: arching stems hung with bells; strap leaves at the foot ──
function bell(P, p, h, tilt = 0, hang = 1, fore = .35) {
  const W = P.W, L = (h * P.j(.40, .55) + .8) * hang;
  const a = P.stem(p, V(tilt * .6, -.55, fore), L, .34, .28, { aim: V(0, -1, 0), turn: 1.6, n: 8, wander: .05, wdroop: 0 });
  const ax = a.tipDir.clone().multiplyScalar(-1).addScaledVector(V(1, 0, 0), tilt * .22).normalize(), c = a.tip, k = h * (1 - W * .10), q = 1 - W * .22;
  P.lathe(c, ax, [[.03, .02], [.16, .01], [.30, -.05], [.385, -.18], [.41, -.36], [.425, -.55], [.47, -.72], [.565, -.88], [.66, -.985], [.70, -1.02], [.675, -1.015], [.60, -.93], [.48, -.78], [.41, -.62], [.375, -.45], [.35, -.28], [.26, -.12], [.03, -.06]].map(([r, y]) => [r * q, y]), k, { thick: .85, clear: .62, lobes: 6, vein: 3, tone: P.r() * .7 });
  // sepals: the cap the bell hangs from
  for (let i = 0; i < 5; i++) { const d = around(ax.clone().negate(), .95, i * 1.257 + .4); P.blade(c.clone().addScaledVector(ax, h * .05), d, ax, h * .34, h * .1, { shape: 'lance', curl: -.9, sag: 0, wsag: 0, kind: KIND.stem, thick: 1, nr: 10, nv: 8 }); }
  const bead = c.clone().addScaledVector(ax, -h * .62);
  P.tube([c.clone().addScaledVector(ax, -h * .1), bead], () => .16);
  P.orb(bead, h * .15 * (1 - W * .3), { kind: KIND.bead, thick: 1 });
  (P.beads ||= []).push([bead.x, bead.y, bead.z, h * .5]);
}
function arch(P, p, dir, L, r, reach, n, h, o = {}) {
  const s = P.stem(p, dir, L, r, .5, { aim: V(reach, -.25, .1), turn: 1.0, droop: .95, wander: .05, wdroop: .7, lump: o.lump });
  // bells don't queue: they bunch and gap, hang long or short, in front of the stem or behind it, and swing their own way.
  // Own dice, so the stems and leaves keep the shape they had.
  const Q = rng(Math.round(L * 31 + n * 7 + reach * 5)), q = k => (Q() * 2 - 1) * k, gap = (1 - (o.from ?? .52)) / Math.max(1, n - 1);
  for (let i = 0; i < n; i++) {
    const dt = q(.42) * gap, big = 1 + q(.24), hang = [.7, 2.0, 1.1, 2.5, .8, 1.6][(i + n) % 6] * (L < 60 ? .6 : 1) * (1 + q(.2)), fore = (i % 2 ? -.5 : .75) + q(.25), sw = q(.75);
    if (P.W > .8 && i % 3 === 1) continue;
    const t = n === 1 ? 1 : lerp(o.from ?? .52, 1, i / (n - 1)) + (i && i < n - 1 ? P.s(.022) : 0);
    bell(P, s.at(i === n - 1 ? t : t + dt), h * lerp(1.12, .56, n === 1 ? 0 : i / (n - 1)) * P.j(1, .09) * (i ? big : Math.min(1, big)), (reach > 0 ? 1 : -1) * (.2 + P.r() * .5) + sw, i === n - 1 ? 1 : hang, fore);
  }
  P.perch(s.at(.45)); P.perch(s.at(.6)); return s;
}
function strap(P, x, dir, L, w) { const b = P.blade(V(x, 0, dir.z * 1.5), dir, V(-dir.x * .8, .5, .9), L, w, { shape: 'strap', curl: 1.0, cup: .5, fold: .25, sag: .45, vein: 3, thick: 1.25, twist: P.s(.5), nv: 20 }); return b; }
G.lanternbell = (P, z) => {
  if (z === 0) {
    arch(P, V(), V(-.22, 1, 0), 36, .8, .95, 2, 9.5, { from: .74 });
    strap(P, -.6, V(-.62, 1, .2), 19, 2.3); strap(P, .6, V(.6, 1, .45), 14, 2.1);
  } else if (z === 1) {
    arch(P, V(.5, 0, 0), V(-.16, 1, 0), 70, 1.05, 1, 5, 11.5, { from: .5 });
    arch(P, V(-1, 0, .8), V(-.2, 1, .1), 46, .85, -1, 3, 10, { from: .58 });
    strap(P, -1.5, V(-.72, 1, .2), 29, 3.1); strap(P, 1.4, V(.7, 1, .3), 26, 3); strap(P, .4, V(.25, 1, .7), 18, 2.6); strap(P, -1, V(-.3, 1, -.3), 32, 2.7);
  } else {
    // old clumps turn woody at the foot and throw arches from a short trunk
    roots(P, 3); const t = P.stem(SOLE, V(.02, 1, 0), 34, 3.1, 2.1, { wander: .1, lump: .16, flare: .8, wdroop: .3, lean: .3 });
    arch(P, t.at(.97), V(-.10, 1, -.05), 84, 1.7, 1, 6, 13, { from: .46 });
    arch(P, t.at(.95), V(-.10, 1, .1), 70, 1.5, -1, 5, 12.5, { from: .46 });
    arch(P, t.at(.72), V(.75, .85, .35), 47, 1.15, 1, 4, 11, { from: .42 });
    arch(P, t.at(.60), V(-.8, .8, .3), 45, 1.1, -1, 4, 11, { from: .42 });
    arch(P, t.at(.9), V(.12, 1, .45), 47, 1.1, .75, 3, 11, { from: .6 });
    for (const [x, d, L, w] of [[-1.6, V(-.9, 1, .3), 30, 3.4], [1.6, V(.85, 1, .35), 28, 3.3], [.5, V(.3, 1, .8), 19, 3], [-1, V(-.4, 1, .7), 21, 3], [1, V(.5, 1, -.4), 33, 3]]) strap(P, x, d, L, w);
  }
};

// ── Spirereed: slim blades spiralling up to a point ──
function reed(P, p, dir, H, r, n, o = {}) {
  const s = P.stem(p, dir, H, r, .32, { turn: .35, wander: .07, lean: dir.x >= 0 ? .9 : -.9, wdroop: .85 });
  for (let i = 0; i < n; i++) {
    const t = lerp(.05, .97, Math.pow(i / (n - 1), .92)), d0 = s.dir(t), az = i * GA + (o.az || 0);
    // broad and arching low down, short and upright near the tip
    const open = lerp(.62, .20, t), L = H * lerp(o.long ?? .30, .13, t) * P.j(1, .12), w = L * lerp(.088, .115, t);
    const d = around(d0, open, az), out = d.clone().addScaledVector(d0, -d.dot(d0)).normalize();
    P.blade(s.at(t), d, d0.clone().addScaledVector(out, -.7).add(V(0, 0, .25)), L, w, { shape: 'lance', curl: lerp(.75, .1, t), cup: .45, fold: .35, sag: lerp(.55, .05, t), vein: 3, thick: lerp(1.35, .8, t), twist: P.s(.7), nv: 18, nr: 14, wsag: 1.9 });
  }
  // the spike: a plume of tight scales, the reed's flower
  const m = o.plume ?? 9;
  for (let i = 0; i < m; i++) { const t = i / m, q = s.tip.clone().addScaledVector(s.tipDir, H * .10 * t); P.blade(q, around(s.tipDir, .30 * (1 - t * .7), i * GA), around(s.tipDir, 1.5, i * GA), H * .055 * (1.2 - .5 * t), H * .0095 * (1.3 - .5 * t), { shape: 'lance', curl: .2, cup: .4, sag: 0, thick: .6, nr: 10, nv: 10 }); }
  P.perch(s.at(.98)); P.perch(s.at(.66)); return s;
}
G.spirereed = (P, z) => {
  if (z === 0) reed(P, V(), V(.05, 1, 0), 35, .75, 11, { long: .38, plume: 5 });
  else if (z === 1) { reed(P, V(), V(.02, 1, 0), 60, .95, 21, { long: .32 }); reed(P, V(2.2, 0, .8), V(.18, 1, .1), 40, .75, 14, { long: .36, az: 1, plume: 6 }); reed(P, V(-2, 0, 1), V(-.24, 1, .15), 29, .65, 10, { long: .4, az: 2, plume: 5 }); }
  else {
    reed(P, V(0, 0, 0), V(.02, 1, 0), 106, 1.7, 40, { long: .235, plume: 13 });
    reed(P, V(3.4, 0, -1.5), V(.10, 1, -.05), 80, 1.25, 28, { long: .27, az: 1, plume: 10 });
    reed(P, V(-3.4, 0, -1), V(-.13, 1, 0), 68, 1.15, 24, { long: .28, az: 2.2, plume: 9 });
    reed(P, V(2.2, 0, 2.5), V(.24, 1, .2), 45, .9, 16, { long: .34, az: .6, plume: 7 });
    reed(P, V(-2.2, 0, 2.8), V(-.30, 1, .22), 37, .8, 13, { long: .36, az: 4, plume: 6 });
  }
};

// ── Prismfern: arching fronds of cut-glass leaflets, croziers at the heart ──
function frond(P, p, dir, L, o = {}) {
  const s = P.stem(p, dir, L, o.r ?? .75, .22, { aim: V(dir.x * 1.2, .1, dir.z * 1.2), turn: .35, droop: o.droop ?? 1.15, wander: .05, wdroop: 1.2, n: 30, flare: .3 });
  const n = o.n ?? 13, T = V();
  for (let i = 0; i < n; i++) {
    const t = lerp(.16, .97, i / (n - 1)), d0 = s.dir(t);
    let nrm = perp(d0, UP); if (Math.abs(d0.y) > .9) nrm = perp(d0, V(-dir.x, 0, -dir.z));
    const sd = T.crossVectors(d0, nrm).normalize().clone();
    const l = L * (o.w ?? .27) * Math.pow(sin(PI * Math.pow(lerp(.09, .985, i / (n - 1)), .62)), .8) + .6;
    for (const k of [-1, 1]) {
      if (P.W > .8 && P.r() < .3) continue;
      const d = sd.clone().multiplyScalar(k).addScaledVector(d0, .42 + .35 * t).addScaledVector(nrm, .12 - P.W * .3).normalize();
      // each leaflet is a long prism: keeled, so one half is always lit and one is not
      P.blade(s.at(t + (k > 0 ? .012 : 0)), d, nrm, P.j(l, .08), l * .15 + .3, { shape: 'lance', curl: .25, cup: 0, fold: -.75, sag: .22, thick: .95, vein: 0, nr: 12, nv: 10, th: .3, tone: P.r() });
    }
  }
  P.blade(s.tip, s.tipDir, perp(s.tipDir, UP), L * .07 + .6, .5, { shape: 'lance', nr: 10, nv: 8, thick: .8 });
  return s;
}
function crozier(P, p, dir, L, r) {
  // a young frond, still rolled
  const pts = [], d = dir.clone().normalize(), e = perp(d, V(dir.x >= 0 ? 1 : -1, 0, .3)); let q = p.clone();
  for (let i = 0; i <= 12; i++) pts.push(q.clone().addScaledVector(d, L * i / 12).addScaledVector(e, -L * .06 * sin(i / 12 * PI)));
  q = pts[pts.length - 1].clone(); const R = r;
  for (let i = 1; i <= 34; i++) { const a = i / 34 * PI * 3.1, k = R * (1 - .72 * i / 34); pts.push(q.clone().addScaledVector(e, R - k * cos(a)).addScaledVector(d, k * sin(a) * .98)); }
  P.tube(pts, t => lerp(.55, .8, clamp(t * 2)) * (t > .5 ? lerp(1, .45, t * 2 - 1) : 1), { kind: KIND.orb, thick: 1.5, nr: 10 });
}
G.prismfern = (P, z) => {
  const crown = (c, L, n, nl, o = {}) => {
    for (let i = 0; i < n; i++) {
      const az = i * GA + .5, ring = i / n, up = lerp(o.up ?? 1.5, o.low ?? .45, Math.sqrt(ring));
      const cx = cos(az), d = V(Math.sign(cx) * Math.pow(Math.abs(cx), .7), up, sin(az) * .55);
      const s = frond(P, c.clone().add(V(cos(az) * .8, 0, sin(az) * .8)), d, L * P.j(lerp(1.0, .86, ring), .07) * (sin(az) > .5 ? .74 : 1), { n: nl, droop: o.droop, r: o.r });
      if (i < 3) P.perch(s.at(.45));
    }
  };
  if (z === 0) { crown(V(), 34, 7, 11, { up: 3.2, low: 1.25, droop: .95, r: .55 }); crozier(P, V(.3, 0, .6), V(.12, 1, .1), 17, 2.1); }
  else if (z === 1) { crown(V(), 62, 13, 15, { up: 3.6, low: .8, droop: 1.05, r: .8 }); crozier(P, V(.6, 0, 1.2), V(.14, 1, .15), 31, 3); crozier(P, V(-1, 0, 1), V(-.2, 1, .2), 22, 2.5); }
  else {
    // an old one stands on a trunk of its own shed frond-bases
    roots(P, 3.4); const t = P.stem(SOLE, V(.06, 1, 0), 43, 3.7, 2.9, { wander: .1, flare: .45, lump: .1, wdroop: .2 });
    for (let i = 0; i < 46; i++) { const q = i / 46, d0 = t.dir(q), d = around(d0, .55, i * GA); P.blade(t.at(q).addScaledVector(d, lerp(3, 2.2, q)), around(d0, .33, i * GA), d, P.j(4.6, .2), 1.15, { shape: 'scale', curl: -.2, cup: .4, sag: 0, kind: KIND.stem, thick: 1, nr: 10, nv: 8, wsag: 0 }); }
    crown(t.tip, 53, 21, 15, { up: 2.7, low: .02, droop: 1.2, r: .8 });
    crozier(P, t.tip.clone().add(V(.5, 0, 1)), V(.15, 1, .2), 15, 2.7); crozier(P, t.tip.clone().add(V(-1, 0, .6)), V(-.28, 1, .1), 11, 2.3);
    P.perch(t.tip, 14);
  }
};

// ── Evenleaf: coin leaves in even pairs, like silver-dollar eucalyptus ──
function ladder(P, s, pairs, R, o = {}) {
  for (let i = 0; i < pairs; i++) {
    const t = lerp(o.from ?? .22, .94, i / Math.max(1, pairs - 1)), d0 = s.dir(t), rr = R * lerp(1.06, .56, t);
    // pairs hold to the plane that faces you, turning a little from one to the next
    const side = perp(d0, V(cos((i % 2 ? .55 : -.25) + (o.yaw || 0)), 0, sin((i % 2 ? .55 : -.25) + (o.yaw || 0))));
    for (const k of [-1, 1]) {
      if (P.W > .8 && P.r() < .25) continue;
      const d = side.clone().multiplyScalar(k).addScaledVector(d0, .55).normalize(), q = s.at(t), pet = q.clone().addScaledVector(d, rr * .24);
      P.tube([q, pet], () => .3);
      P.blade(pet, d, V(-d.x * .45 + P.s(.22), .38 + P.s(.2), 1), P.j(rr * 1.86, .05), rr * P.j(.93, .05), { shape: 'coin', curl: .28 + P.s(.12), cup: .18, sag: .12, vein: 1, thick: lerp(1.2, .75, t), twist: P.s(.2), th: rr * .09 + .15, nr: 26, nv: 16 });
    }
  }
  P.blade(s.tip.clone().addScaledVector(s.tipDir, -.4), s.tipDir, V(P.s(.3), .1, 1), R * .98, R * .42, { shape: 'coin', cup: .5, thick: .6 });
  P.blade(s.tip.clone().addScaledVector(s.tipDir, -.4), around(s.tipDir, .5, 1), V(-.5, .1, .8), R * .8, R * .34, { shape: 'coin', cup: .5, thick: .6 });
  P.perch(s.tip, R * .5);
}
G.evenleaf = (P, z) => {
  if (z === 0) ladder(P, P.stem(V(), V(.03, 1, 0), 31, .85, .5, { wander: .06, lean: .8 }), 3, 6.2, { from: .3 });
  else if (z === 1) {
    ladder(P, P.stem(V(), V(.01, 1, 0), 58, 1.15, .55, { wander: .05, lean: .7 }), 6, 7.2, { from: .24 });
    ladder(P, P.stem(V(1.6, 0, .6), V(.42, 1, .15), 38, .9, .5, { turn: .5, wander: .06, lean: .8 }), 4, 6, { from: .36, yaw: .3 });
    ladder(P, P.stem(V(-1.6, 0, .6), V(-.44, 1, .1), 34, .9, .5, { turn: .5, wander: .06, lean: -.8 }), 4, 5.8, { from: .38, yaw: -.3 });
  } else {
    roots(P, 2.9); const t = P.stem(SOLE, V(.03, 1, 0), 95, 3.0, .6, { wander: .045, lump: .1, flare: .6, wdroop: .8, lean: .5 });
    ladder(P, t, 8, 7.4, { from: .50 });
    // candelabra: limbs leave the trunk in even pairs, each its own ladder
    for (const [tt, L, out, n, R] of [[.24, 54, 1.05, 6, 6.6], [.38, 45, .85, 5, 6.2], [.52, 33, .7, 4, 5.8]]) for (const k of [-1, 1]) {
      const s = P.stem(t.at(tt), V(k * out, .55, k * (tt * 7 % 1 - .5) * .7), L * P.j(1, .04), 1.35, .5, { turn: 1.05, wander: .06, lean: k * .5 });
      ladder(P, s, n, R, { from: .34, yaw: k * .3 });
    }
    for (const [tt, k] of [[.3, -1], [.44, 1]]) ladder(P, P.stem(t.at(tt), V(k * .4, .6, .9), 24, .9, .45, { turn: .9 }), 3, 5.6, { from: .4 });
  }
};

// ── Mendvine: a winding vine of six-sided leaves; some mended with gold ──
function hexLeaf(P, p, d, R, o = {}) {
  const pet = P.stem(p, d, R * .55, .32, .26, { turn: .2, n: 6, droop: .3 });
  const face = V(-d.x * .4 + P.s(.35), .45 + P.s(.25), 1), ph = P.r();
  const b = P.blade(pet.tip, pet.tipDir, face, R * 2, R * .96, { shape: 'hex', curl: .35 + P.s(.2), cup: .10, fold: .22, sag: .3, vein: 1, thick: P.j(1.05, .2), twist: P.s(.35), th: R * .09 + .15, nr: 24, nv: 20 });
  if (o.gold) {
    // the mend: a seam of gold that wanders across the pane, and one short branch
    const line = (a, bb, w, wob) => {
      const pts = []; for (let i = 0; i <= 14; i++) {
        const t = i / 14, v = lerp(a[1], bb[1], t), u = lerp(a[0], bb[0], t) + sin(t * 9 + ph * 6) * wob * sin(t * PI);
        const [c, dd, nn] = b.at(v), s = V().crossVectors(dd, nn), wv = R * .96 * .97;
        pts.push(c.addScaledVector(s, wv * u).addScaledVector(nn, .10 * wv * u * u + .22 * wv * Math.abs(u) + (R * .09 + .15) * .9));
      } P.tube(pts, () => w, { kind: KIND.gold, nr: 8 });
    };
    const k = ph > .5 ? 1 : -1; line([-.86 * k, .3], [.84 * k, .72], .40, .10); line([.05 * k, .53], [.42 * k, .22], .30, .06);
    // and the whole pane is edged in gold, or the mend is lost at 110px
    const rimPts = []; for (let i = 0; i <= 44; i++) { const a = i / 44 * 2, side = a < 1 ? 1 : -1, v = lerp(.04, .97, a < 1 ? a : 2 - a), [c, dd, nn] = b.at(v), sd = V().crossVectors(dd, nn), wv = R * .96 * PROFILE.hex(v) * (1 - P.W * .22); rimPts.push(c.addScaledVector(sd, wv * side).addScaledVector(nn, .32 * wv)); }
    P.tube(rimPts, () => .46, { kind: KIND.gold, nr: 7 });
  }
  return b;
}
function tendril(P, p, d, L, k) {
  const pts = [], a = d.clone().normalize(), e = perp(a, UP), f = V().crossVectors(a, e);
  for (let i = 0; i <= 40; i++) { const t = i / 40, c = clamp((t - .35) / .65), R = L * .13 * c * (1.15 - c * .6); pts.push(p.clone().addScaledVector(a, L * (t * .8)).addScaledVector(e, R * cos(c * 15 * k) - .1 * L * t * t).addScaledVector(f, R * sin(c * 15 * k))); }
  P.tube(pts, t => lerp(.34, .16, t), { nr: 7 });
}
function vinePath(P, H, amp, turns, ph = 0, lean = 0, o = {}) {
  const pts = [], W = P.W, n = 70;
  for (let i = 0; i <= n; i++) { const t = i / n, g = Math.min(1, t * 5), a = t * turns * 2 * PI + ph, A = amp * g * lerp(1, .62, t); pts.push(V(sin(a) * A - sin(ph) * amp * g * (1 - g) + lean * t * t + W * (o.fall ?? .3) * H * t * t, t * H * (1 - W * .30 * t), cos(a) * A * .55 * g)); }
  const at = t => { const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)); return pts[i].clone().lerp(pts[i + 1], x - i); };
  return { pts, at, dir: t => at(Math.min(1, t + .03)).sub(at(Math.max(0, t - .03))).normalize(), tip: pts[n] };
}
G.mendvine = (P, z) => {
  const dress = (v, n, R, o = {}) => {
    for (let i = 0; i < n; i++) {
      const t = lerp(o.from ?? .2, .98, i / (n - 1)), p = v.at(t), k = i % 2 ? 1 : -1, az = i * GA;
      const d = V(k * (.75 + P.r() * .4), .35 + P.s(.3), .35 * sin(az) + .3);
      hexLeaf(P, p, d, R * lerp(1.08, .66, t) * P.j(1, .08), { gold: i % 4 === (o.g ?? 1) });
      if (i === 1 || i === n - 3) P.perch(p);
    }
  };
  if (z === 0) { const v = vinePath(P, 30, 4.6, .8); P.tube(v.pts, t => lerp(.85, .4, t)); dress(v, 5, 5.2, { from: .3, g: 2 }); tendril(P, v.at(.8), V(-.8, .8, .2), 8, 1); P.perch(v.tip, 4); }
  else if (z === 1) {
    const v = vinePath(P, 56, 7, 1.25), w = vinePath(P, 40, 5.5, 1, PI, -4); P.tube(v.pts, t => lerp(1.25, .45, t), { lump: .08 }); P.tube(w.pts, t => lerp(1, .4, t));
    dress(v, 12, 6.4, { from: .2 }); dress(w, 6, 5.6, { from: .4, g: 3 });
    tendril(P, v.at(.93), V(.9, .7, .2), 11, 1); tendril(P, v.at(.45), V(-.9, .4, .5), 9, -1); P.perch(v.tip, 5);
  } else {
    // two old vines have wound into one trunk, then let their crowns spill over
    roots(P, 2.6); const v = vinePath(P, 80, 8.5, 1.35, 0, 0, { fall: .16 }), w = vinePath(P, 74, 8, 1.35, PI * .8, 2, { fall: .16 });
    P.tube(v.pts, t => lerp(2.9, 1.1, Math.pow(t, .8)) * (1 + .7 * Math.exp(-t * 16)), { lump: .14 }); P.tube(w.pts, t => lerp(2.1, .9, t), { lump: .12 });
    const spill = (p, d, L, n, R, g) => { const s = P.stem(p, d, L, .95, .35, { turn: .1, droop: 1.35, wander: .12, wdroop: .9 }); dress({ at: s.at, dir: s.dir, tip: s.tip }, n, R, { from: .12, g }); return s; };
    spill(v.tip, V(.35, 1, .1), 30, 9, 7, 1); spill(v.at(.93), V(-.8, .9, .15), 38, 10, 7, 2); spill(w.tip, V(1, .75, .1), 40, 11, 7, 0);
    spill(v.at(.86), V(.4, .7, .9), 27, 8, 6.6, 3); spill(w.at(.9), V(-.6, .8, .8), 28, 8, 6.4, 1); spill(v.at(.95), V(.1, 1, -.7), 26, 7, 6.6, 9);
    spill(v.at(.60), V(-1, .6, .4), 21, 6, 6, 2); spill(w.at(.46), V(1, .55, .4), 20, 5, 5.8, 3);
    for (const [t, k] of [[.3, 1], [.42, -1]]) hexLeaf(P, v.at(t), V(k, .5, .6), 5.2, { gold: k > 0 });
    tendril(P, w.at(.52), V(-.95, .35, .5), 12, 1); tendril(P, v.at(.99), V(.2, 1, .3), 13, -1); P.perch(v.tip, 13);
  }
};

// ── Clearbloom: star flowers of nearly clear glass with coloured rims ──
function star(P, p, axis, R, n = 6) {
  const W = P.W, cup = W * .75;
  for (const [row, k, open] of [[0, 1, 1.18], [1, .82, .80]]) for (let i = 0; i < n; i++) {
    if (W > .8 && P.r() < .3) continue;
    const az = (i + row * .5) / n * 2 * PI + P.s(.07) + .2, d = around(axis, open - cup * .55 + P.s(.1), az);
    P.blade(p, d, axis, P.j(R * k, .07), R * k * .215, { shape: 'petal', curl: .50 - row * .3, cup: .42, sag: .06, clear: 1, vein: 1, thick: .8, twist: P.s(.25), th: R * .032 + .16, nr: 26, nv: 18, ruffle: .05 });
  }
  // stamens and a vivid heart
  const m = Math.round(clamp(R * .8, 6, 12));
  if (W < .8) for (let i = 0; i < m; i++) { const s = P.stem(p, around(axis, .42 + P.s(.12), i * 2 * PI / m), R * .40, .16, .13, { turn: .1, n: 6, hidden: false }); P.orb(s.tip, R * .042 + .22, { kind: KIND.orb, thick: 2.2, nr: 10, nv: 8 }); }
  P.orb(p.clone().addScaledVector(axis, R * .07), R * .145, { axis, squash: .9, thick: 2.4 });
  P.perch(p.clone().addScaledVector(axis, R * .2), R * .15);
}
function bud(P, p, d, R) { for (let i = 0; i < 5; i++) P.blade(p, around(d, .22, i * 1.257), around(d, 1.5, i * 1.257).negate(), R, R * .24, { shape: 'petal', curl: -.55, cup: .7, sag: 0, clear: .7, thick: 1, nr: 14, nv: 12 }); P.orb(p, R * .16, { kind: KIND.stem, axis: d, squash: 1.3 }); }
function spear(P, p, d, L) { P.blade(p, d, V(-d.x * .5 + P.s(.3), .8, .8), L, L * .2, { shape: 'lance', curl: .5, cup: .3, fold: .3, sag: .4, vein: 1, thick: 1.35, twist: P.s(.4) }); }
G.clearbloom = (P, z) => {
  if (z === 0) { const s = P.stem(V(), V(-.08, 1, 0), 25, .75, .48, { wander: .16, lean: .9 }); star(P, s.tip, V(.12, .55, .85).normalize(), 11.5, 6); spear(P, s.at(.12), V(-.9, .75, .3), 13); spear(P, s.at(.2), V(.9, .8, .3), 11); }
  else if (z === 1) {
    for (const [d, L, R, ax] of [[V(-.03, 1, 0), 49, 13.5, V(.08, .45, .9)], [V(.5, 1, .15), 36, 11, V(.55, .45, .75)], [V(-.52, 1, .2), 30, 10.5, V(-.5, .45, .8)]]) {
      const s = P.stem(V(d.x * 2, 0, 0), d, L, .95, .5, { turn: .5, wander: .14, lean: d.x >= 0 ? .8 : -.8 }); star(P, s.tip, ax.clone().add(V(0, -P.W * .9, 0)).normalize(), R);
      spear(P, s.at(.18), V(d.x > 0 ? .9 : -.9, .7, .4), 15); spear(P, s.at(.42), V(d.x > 0 ? -.5 : .9, .8, .35), 12);
    }
    const b = P.stem(V(.4, 0, -.5), V(.22, 1, -.1), 53, .8, .4, { wander: .12 }); bud(P, b.tip, b.tipDir, 8);
  } else {
    roots(P, 2.6); const t = P.stem(SOLE, V(-.06, 1, 0), 38, 2.7, 1.7, { wander: .16, lump: .15, flare: .7, wdroop: .35, lean: .3 });
    const twig = (p, d, L, r, R, ax, kids = []) => {
      const s = P.stem(p, d, L, r, .55, { turn: .55, wander: .22, lump: .1, lean: d.x >= 0 ? .4 : -.4 });
      if (R) star(P, s.tip, ax.clone().add(V(0, -P.W * .8, 0)).normalize(), R, 6); else bud(P, s.tip, s.tipDir, 8);
      spear(P, s.at(.7), V(d.x + P.s(.8), .5, .5), 9); spear(P, s.at(.45), V(-d.x + P.s(.8), .6, .4), 8.5);
      for (const q of kids) twig(s.at(q[0]), ...q.slice(1));
    };
    twig(t.at(.97), V(.02, 1, 0), 35, 1.5, 14.5, V(.05, .5, .85), [[.45, V(.75, .8, .3), 17, .9, 11.5, V(.45, .35, .85)], [.35, V(-.8, .8, .3), 17, .9, 11.5, V(-.4, .3, .9)], [.7, V(-.55, 1, -.4), 15, .7, 0, UP], [.6, V(.6, 1, -.5), 17, .7, 9.5, V(.4, .85, .4)]]);
    twig(t.at(.78), V(1, .6, .1), 35, 1.3, 13, V(.55, .5, .7), [[.5, V(.7, .15, .7), 12, .8, 10.5, V(.3, -.02, 1)], [.62, V(.5, 1, -.2), 14, .7, 0, UP]]);
    twig(t.at(.64), V(-1, .62, .1), 37, 1.3, 13, V(-.5, .5, .72), [[.48, V(-.6, .1, .8), 12, .8, 10.5, V(-.3, 0, 1)], [.7, V(-.7, .9, -.2), 12, .7, 8.5, V(-.7, .7, .3)]]);
    twig(t.at(.9), V(.12, .5, .95), 13, .9, 10.5, V(.05, .05, 1));
  }
};

// ── Hearthorb: dewy glass berries, low mound first, round topiary when old ──
function cluster(P, c, R, n, r, o = {}) {
  // berries on short stalks over a dome, fibonacci-packed, big ones low and in front
  const sq = o.squash ?? .86;
  const pts = []; for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * (o.cut ?? 1.75), q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GA; pts.push(V(cos(a) * q, y, sin(a) * q)); }
  pts.forEach((d, i) => {
    if (P.W > .8 && P.r() < .25) return;
    const k = P.j(1, .16), rr = r * P.j(1, .30) * (1 - P.W * .25), p = c.clone().add(V(d.x * R * k, d.y * R * sq * k - P.W * R * .22 * (1 + d.x * .6), d.z * R * k * .85));
    if (i % 2 === 0 || n < 14) P.tube([c.clone().addScaledVector(d, R * .1), c.clone().lerp(p, .55).add(V(0, R * .04, 0)), p], t => lerp(.55, .3, t) * (o.tw ?? 1), { nr: 6 });
    const ax = d.clone().add(V(P.s(.3), .25 + P.s(.3), .3)).normalize();
    P.orb(p, rr, { axis: ax, squash: .92 - P.W * .16, dimple: P.W * .2, clear: .85 * (1 - P.W * .4), thick: P.j(1.1, .25), lump: .02 + P.W * .08 });
    // no calyx: a bubble of glass, not a berry. (The old one's dice are still rolled, so the rest of the plant keeps its shape.)
    if (rr > 2.2 && i % 3) P.dry(() => { for (let q = 0; q < 5; q++) P.blade(p.clone().addScaledVector(ax, rr * .86), around(ax, 1.0, q * 1.257), ax, rr * .27, rr * .085, { shape: 'lance', kind: KIND.stem, curl: -.3, sag: 0, wsag: 0, nr: 8, nv: 6, th: .16 }); });
  });
  const m = o.leaves ?? 0;
  for (let i = 0; i < m; i++) { const d = around(UP, lerp(.5, 1.9, i / m), i * GA + 1), p = c.clone().add(V(d.x * R * .9, d.y * R * .8 * sq, d.z * R * .85)); P.blade(p, d.clone().add(V(0, .15, .1)), V(-d.x * .4, .8, .8), P.j(o.ll ?? 8, .2), P.j((o.ll ?? 8) * .27, .1), { shape: 'leaf', curl: .5, cup: .25, fold: .2, sag: .5, vein: 1, thick: 1.5, twist: P.s(.5) }); }
}
G.hearthorb = (P, z) => {
  const rosette = (n, L, up = .55) => { for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + .3; P.blade(V(cos(a) * L * .12, .3, sin(a) * L * .12), V(cos(a), up + P.s(.15), sin(a)), V(-cos(a) * .4, 1, .5), P.j(L, .12), L * .23, { shape: 'leaf', curl: .7, cup: .3, fold: .2, sag: .5, vein: 1, thick: 1.5 }); } };
  if (z === 0) { rosette(6, 13, .5); P.orb(V(.6, 7.5, 6.4), 4.5, { axis: V(.1, .5, 1), squash: .93, clear: .85 }); cluster(P, V(0, 9, 0), 9.6, 11, 4.3, { cut: 1.35, squash: .95 }); P.perch(V(0, 21, 0)); }
  else if (z === 1) { rosette(9, 23, .42); cluster(P, V(0, 14.5, 0), 18.5, 34, 5.4, { cut: 1.35, squash: .95, leaves: 9, ll: 12 }); P.perch(V(1, 36, 0)); P.perch(V(-11, 27, 6)); }
  else {
    roots(P, 3); const t = P.stem(SOLE, V(.07, 1, 0), 46, 3.1, 2, { wander: .15, lump: .14, flare: .7, wdroop: .25, lean: .25 });
    for (const [tt, d, L] of [[.92, V(.9, .8, .2), 17], [.88, V(-.9, .85, .2), 18], [.98, V(-.1, 1, .4), 17], [.97, V(.2, 1, -.6), 17]]) P.stem(t.at(tt), d, L, 1.3, .7, { turn: .3, wander: .2 });
    const c = t.tip.clone().add(V(0, 25, 0));
    // a lobed crown, five masses, so the outline is a tree's and not a ball's
    cluster(P, c.clone().add(V(0, 8, 0)), 17.5, 32, 4.5, { leaves: 11, ll: 10, cut: 1.7 });
    cluster(P, c.clone().add(V(19, -5, 2)), 13.5, 21, 4.4, { leaves: 9, ll: 10, cut: 1.7 });
    cluster(P, c.clone().add(V(-19, -4, 1)), 14, 22, 4.4, { leaves: 9, ll: 10, cut: 1.7 });
    cluster(P, c.clone().add(V(1, -9, 9)), 12, 17, 4.6, { leaves: 8, ll: 9.5, cut: 1.7 });
    P.perch(c, 25); P.perch(c.clone().add(V(20, 0, 3)), 9); P.perch(c.clone().add(V(-20, 0, 3)), 10);
  }
};

// ── Braidstem: two vines, two colours, one braid ──
function twine(P, H, amp, turns, ph, r, o = {}) {
  const pts = [], n = 90, W = P.W;
  for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * 2 * PI + ph, A = amp * lerp(1, .6, t); pts.push(V(sin(a) * A + W * t * t * H * .30, t * H * (1 - W * .26 * t), cos(a) * A)); }
  P.tube(pts, t => lerp(r, r * .5, t) * (1 + .5 * Math.exp(-t * 14)), { c2: o.c2, lump: .08 });
  const at = t => { const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)); return pts[i].clone().lerp(pts[i + 1], x - i); };
  return { at, tip: pts[n], dir: t => at(Math.min(1, t + .02)).sub(at(Math.max(0, t - .02))).normalize() };
}
function heartLeaf(P, p, d, L, c2) {
  const pet = P.stem(p, d, L * .42, .36, .28, { turn: .25, n: 7, droop: .25, c2 });
  P.blade(pet.tip, pet.tipDir.clone().add(V(d.x * .3, -.25, .1)), V(-d.x * .25 + P.s(.3), .35, 1), P.j(L, .1), L * P.j(.37, .08), { shape: 'heart', curl: .45, cup: .12, fold: .10, sag: .45, vein: 1, thick: 1.05, twist: P.s(.35), ruffle: .05, c2, nr: 22, nv: 18 });
}
G.braidstem = (P, z) => {
  const dress = (vines, n, L, from = .16, to = .95) => { for (let i = 0; i < n; i++) { const t = lerp(from, to, i / (n - 1)), c2 = i % 2 === 1, v = vines[c2 ? 1 : 0], p = v.at(t), k = Math.floor(i / 2) % 2 ? -1 : 1; if (P.W > .8 && P.r() < .25) continue; heartLeaf(P, p, V((c2 ? -k : k) * .95, .5 + P.s(.15), .35 + P.s(.5)), L * lerp(1.1, .72, t), c2); if (i % 5 === 1) P.perch(p); } };
  const top = (v, c2, k, L) => { for (const [q, e] of [[k * .5, 1], [-k * .15, .8]]) P.blade(v.tip, V(q, 1, .1), V(-q, .1, 1), L * e, L * .24 * e, { shape: 'heart', curl: .3, cup: .5, fold: .3, sag: .1, vein: 1, thick: .75, c2 }); };
  if (z === 0) { const a = twine(P, 29, 2.0, 1.1, 0, .85), b = twine(P, 28, 2.0, 1.1, PI, .85, { c2: 1 }); dress([a, b], 6, 9, .28, .88); top(a, 0, 1, 7.5); top(b, 1, -1, 7); P.perch(a.tip, 6); }
  else if (z === 1) { const a = twine(P, 53, 2.9, 1.9, 0, 1.2), b = twine(P, 51, 2.9, 1.9, PI, 1.2, { c2: 1 }); dress([a, b], 15, 11.5, .14, .95); top(a, 0, 1, 10); top(b, 1, -1, 9); P.perch(a.tip, 8); }
  else {
    roots(P, 2.4, 4); const a = twine(P, 74, 4.4, 1.75, 0, 2.6), b = twine(P, 74, 4.4, 1.75, PI, 2.6, { c2: 1 });
    dress([a, b], 12, 11.5, .2, .8);
    // at the top the braid opens, and each vine makes half the crown
    const limb = (v, t, d, L, c2, n, ll = 11) => {
      const s = P.stem(v.at(t), d, L, 1.25, .45, { turn: .75, wander: .2, c2, lean: d.x > 0 ? .5 : -.5 });
      for (let i = 0; i < n; i++) { if (P.W > .8 && P.r() < .25) continue; const q = lerp(.2, 1, i / (n - 1)); heartLeaf(P, s.at(q), around(s.dir(q), .95, i * GA + (c2 ? 1 : 0)).add(V(0, 0, .35)), ll * lerp(1.05, .8, q), c2); }
      P.perch(s.tip, 5);
    };
    limb(a, .99, V(.42, 1, .1), 29, 0, 8); limb(b, .99, V(-.42, 1, .1), 28, 1, 8); limb(a, .84, V(1, .62, .2), 33, 0, 9); limb(b, .84, V(-1, .62, .2), 33, 1, 9);
    limb(a, .72, V(.9, .4, .55), 24, 0, 7, 10.5); limb(b, .70, V(-.9, .4, .55), 24, 1, 7, 10.5); limb(b, .94, V(.25, 1, .55), 20, 1, 6, 10); limb(a, .93, V(-.3, 1, .5), 19, 0, 6, 10);
  }
};

// ── Heirloom: a cloud-pruned old tree, layered pads, one gilded crown ──
function pad(P, c, R, o = {}) {
  // a cloud of overlapping scale-leaves: a real dome, tight on top, tipping over at the lip
  const n = o.n ?? Math.round(R * 9.5), h = R * (o.h ?? .56), W = P.W;
  P.orb(c.clone().add(V(0, h * .12, 0)), R * .80, { squash: h * .78 / R, thick: 2.6, lump: .05, kind: KIND.glass, clear: 0, vein: -1 });
  for (let i = 0; i < n; i++) {
    if (W > .8 && P.r() < .28) continue;
    // y runs from the crown of the dome to just under the lip
    const y = lerp(.99, -.20, (i + .5) / n), q = Math.sqrt(1 - y * y), a = i * GA + P.s(.2), x = cos(a), zz = sin(a);
    const p = c.clone().add(V(x * R * q * .80, h * y * .86 + h * .1, zz * R * q * .66));
    const out = V(x * q, y * 1.25 + .1, zz * q).normalize(), k0 = Math.min(1, q * 1.5), d = out.clone().multiplyScalar(.30).add(V(x * .60 * k0, .78 - .86 * (1 - y), zz * lerp(.12, .5, clamp(1 - y)) * k0));
    const L = R * lerp(.27, .36, q) * P.j(1, .16) * (o.k ?? 1);
    const b = P.blade(p, d, out.clone().add(V(0, .5, .35)), L, L * .36, { shape: 'scale', curl: .75, cup: .4, fold: .1, sag: .25, vein: 1, thick: lerp(.62, 1.35, clamp(q * q)) * P.j(1, .15), twist: P.s(.35), nr: 16, nv: 12, th: .4 });
    if (o.gold && y < .03 && zz > -.35) { // gilded: the lip of the crown pad is rimmed in gold, leaf by leaf
      const e = [], w = L * .36, sc = v => Math.pow(clamp(v * 3.2), .6) * Math.sqrt(clamp((1 - v) * 1.9));
      for (let j = 0; j <= 16; j++) { const t = j / 16 * 2 - 1, v = 1 - .62 * t * t, [q0, dd, nn] = b.at(v), sd = V().crossVectors(dd, nn), wv = w * sc(v) * Math.sign(t); e.push(q0.addScaledVector(sd, wv).addScaledVector(nn, .4 * Math.abs(wv) + .34)); }
      P.tube(e, () => clamp(R * .032, .36, .48), { kind: KIND.gold, nr: 7 });
    }
  }
  // twigs under the pad
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + .5; P.tube([c.clone().add(V(0, -h * .55, 0)), c.clone().add(V(cos(a) * R * .3, -h * .28, sin(a) * R * .25)), c.clone().add(V(cos(a) * R * .62, h * .02, sin(a) * R * .45))], t => lerp(R * .05, R * .018, t), { nr: 6 }); }
  P.perch(c.clone().add(V(0, h * 1.05, 0)));
}
function ring(P, s, t, r) { const c = s.at(t), d = s.dir(t), e = perp(d, V(1, 0, 0)), f = V().crossVectors(d, e), pts = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * 2 * PI; pts.push(c.clone().addScaledVector(e, cos(a) * r).addScaledVector(f, sin(a) * r)); } P.tube(pts, () => .55, { kind: KIND.gold, nr: 8 }); }
G.heirloom = (P, z) => {
  const W = P.W, dip = (p, k = 1) => p.clone().add(V(0, -W * 5 * k, 0));
  if (z === 0) {
    const t = P.stem(V(), V(.28, 1, 0), 21, 1.9, 1.1, { aim: V(-.5, 1, 0), turn: 1.1, wander: .12, lump: .14, flare: .6, wdroop: .5 });
    const b = P.stem(t.at(.55), V(1, .5, .2), 9, .95, .6, { turn: .5 }); pad(P, dip(b.tip.clone().add(V(1, 1, 0))), 7.2, { n: 58, k: 1.12 });
    pad(P, dip(t.tip.clone().add(V(-.5, 2, 0))), 10.5, { n: 86, h: .62, gold: 1, k: 1.08 });
  } else if (z === 1) {
    const t = P.stem(V(), V(-.42, 1, 0), 45, 2.9, 1.3, { aim: V(.5, 1, 0), turn: 1.2, wander: .2, lump: .16, flare: .7, wdroop: .4 });
    const b1 = P.stem(t.at(.42), V(-1, .42, .25), 15, 1.4, .8, { turn: .35 }), b2 = P.stem(t.at(.60), V(1, .35, .1), 17, 1.4, .8, { turn: .3 });
    pad(P, dip(b1.tip.clone().add(V(-1, 1.5, 0))), 11.5); pad(P, dip(b2.tip.clone().add(V(1, 1.5, 0))), 12.5);
    pad(P, dip(t.tip.clone().add(V(0, 2, 0))), 14.5, { h: .62, gold: 1 }); ring(P, t, .27, 2.55);
  } else {
    roots(P, 4.4, 5, .5); const t = P.stem(SOLE, V(.46, 1, 0), 78, 4.8, 1.7, { aim: V(-.38, 1, 0), turn: 1.35, wander: .30, lump: .2, flare: .75, n: 40, wdroop: .3 });
    const L = (tt, d, l, r = 2) => P.stem(t.at(tt), d, l, r, 1, { turn: .32, wander: .2, lump: .14, wdroop: .6 });
    for (const [tt, d, l, R, dy] of [[.36, V(-1, .32, .25), 25, 16, 2], [.47, V(1, .28, .2), 25, 17, 2], [.63, V(-1, .34, -.1), 20, 14.5, 2], [.76, V(1, .38, 0), 17, 13.5, 2], [.70, V(.1, .4, 1), 12, 11.5, 1.5]]) { const s = L(tt, d, l, lerp(2.4, 1.5, tt)); pad(P, dip(s.tip.clone().add(V(Math.sign(d.x), dy, 0))), R); }
    pad(P, dip(t.tip.clone().add(V(0, 3, 0))), 17.5, { h: .64, gold: 1 }); ring(P, t, .19, 4.05); ring(P, t, .215, 3.95);
  }
};

// ── Meadowglass: a wild tuft, a bit of everything: slender blades, small flowers, seed heads ──
function grass(P, x, z, d, L, w = 1, o = {}) { return P.blade(V(x, 0, z), d, V(-d.x * .9, .4, .8), L, L * .022 * w + .5, { shape: 'lance', curl: (.75 + P.r() * .5) * (o.stiff ?? 1), cup: .45, fold: .3, sag: .35 * (o.stiff ?? 1), thick: 1.15, clear: .42, twist: P.s(1.1), nv: 24, nr: 14, wsag: 1.9 }); }
function daisy(P, p, ax, R, n = 10) {
  for (let i = 0; i < n; i++) { if (P.W > .8 && P.r() < .4) continue; P.blade(p, around(ax, 1.22 - P.W * .9 + P.s(.13), i / n * 2 * PI + P.s(.08)), ax, P.j(R, .1), R * .19, { shape: 'petal', curl: .35, cup: .3, sag: .08, clear: .9, thick: .8, twist: P.s(.3), nr: 18, nv: 14, th: .3 }); }
  P.orb(p.clone().addScaledVector(ax, R * .10), R * .27, { axis: ax, squash: .62, thick: 2.3 }); P.perch(p.clone().addScaledVector(ax, R * .2), R * .3);
}
function chalice(P, p, ax, R) { // a poppy: five wide thin petals, half closed
  for (let i = 0; i < 5; i++) { if (P.W > .8 && i % 2) continue; P.blade(p, around(ax, (i % 2 ? .50 : .72) - P.W * .3, i * 1.257 + .3), around(ax, 1.5, i * 1.257 + .3).negate(), P.j(R, .08), R * .52, { shape: 'fan', ext: u => 1 - .22 * u * u, curl: -.25, cup: .55, sag: 0, clear: .82, thick: 1.0, ruffle: .06, nr: 24, nv: 16 }); }
  P.orb(p, R * .16, { kind: KIND.stem, axis: ax, squash: 1.2 }); P.perch(p.clone().addScaledVector(ax, R * .9));
}
function puff(P, p, R, n) { // a seed clock: a ball of tiny glass drops, each on its own thread
  for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 1.86, k = Math.sqrt(1 - y * y), a = i * GA; if (P.W > .4 && P.r() < P.W * .55) continue;
    const q = p.clone().add(V(cos(a) * k, y, sin(a) * k).multiplyScalar(P.j(R, .07))); P.tube([p, p.clone().lerp(q, .5), q], () => .13, { nr: 5 }); P.orb(q, R * .145 + .2, { clear: .7, thick: 1.1, nr: 12, nv: 9 }); }
  P.orb(p, R * .22, { kind: KIND.stem }); P.perch(p, R);
}
function oats(P, s, from, n, r) { // quaking oats: a loose plume of drops, each trembling on its own thread
  for (let i = 0; i < n; i++) {
    const t = lerp(from, 1, i / (n - 1)) + (i && i < n - 1 ? P.s(.02) : 0), p = s.at(t), d0 = s.dir(t), last = i === n - 1;
    // side branches leave the stem all round it, long low down and short at the tip, and fork
    const L = r * lerp(5.4, 1.5, i / (n - 1)) * P.j(1, .25), b = P.stem(p, last ? d0 : around(d0, .75 + P.s(.25), i * GA + P.s(.4)), L, .30, .17, { n: 10, turn: 0, droop: .7, wander: .12, nr: 6, flare: 0 });
    for (const [q, k] of i < n * .7 ? [[1, 1], [.66, -1], [.4, 1]] : [[1, 1], [.55, -1]]) {
      if (P.W > .8 && P.r() < .4) continue;
      const a = b.at(q), e = a.clone().add(V(k * r * (.25 + P.r() * .5), -r * (.35 + P.r() * .7) - P.W * r, P.s(r * .8)));
      P.tube([a, a.clone().lerp(e, .5).add(V(k * r * .16, r * .10, 0)), e], () => .15, { nr: 5 });
      P.orb(e.clone().add(V(0, -r * .62, 0)), r * P.j(.40, .2), { axis: V(P.s(.35) + k * .12, 1, P.s(.2)), squash: 1.75, clear: .60, thick: 1.5, nr: 14, nv: 11 });
    }
  }
  P.perch(s.at(from * .9)); P.perch(s.at(.86));
}
function plume(P, s, from, n, L) { // feather grass: fine clear strands streaming off the top of the stem
  for (let i = 0; i < n; i++) { if (P.W > .8 && P.r() < .35) continue; const t = lerp(from, .99, i / (n - 1)), d0 = s.dir(t), l = L * lerp(.75, 1, sin(PI * Math.pow(i / (n - 1), .7))) * P.j(1, .2);
    P.blade(s.at(t), around(d0, lerp(.50, .16, i / (n - 1)) + P.s(.1), i * GA), V(0, .3, 1), l, l * .042 + .26, { shape: 'lance', curl: P.s(.3), cup: .2, sag: .55, thick: 1.0, clear: .46, twist: P.s(.8), nr: 8, nv: 14, th: .24 }); }
  P.perch(s.at(.9)); P.perch(s.at(from));
}
function ear(P, s, H) { // barley: plaited scales, long fine awns
  const m = 11; for (let i = 0; i < m; i++) { const t = i / m, q = s.tip.clone().addScaledVector(s.tipDir, H * .8 * t), az = i % 2 ? 0 : PI, d = around(s.tipDir, .42 * (1 - t * .5), az, V(1, 0, .25));
    P.blade(q, d, around(s.tipDir, 1.5, az, V(1, 0, .25)), H * .30, H * .055, { shape: 'leaf', curl: -.3, cup: .5, sag: 0, thick: 1.4, clear: .35, nr: 12, nv: 10 }); if (P.W < .8) P.blade(q, around(s.tipDir, .30 * (1 - t * .5), az, V(1, 0, .25)), V(0, 0, 1), H * .85, .24, { shape: 'lance', curl: 0, sag: .1, thick: .9, th: .2, nr: 6, nv: 10 }); }
  P.perch(s.tip, H * .5);
}
G.meadowglass = (P, z) => {
  const st = (x, zz, d, L, r, o = {}) => P.stem(V(x, 0, zz), d, L, r, r * .5, { turn: .35, wander: .10, lean: d.x >= 0 ? .9 : -.9, wdroop: 1, ...o }), face = (s, a = .75) => V(s.tipDir.x * .7, .55 - P.W * 1.1, a).normalize();
  const tuft = (n, L, wide, sx, stiff = 1) => { for (let i = 0; i < n; i++) { const f = n === 1 ? 0 : i / (n - 1) * 2 - 1, k = ((i * 7) % 5) / 4; grass(P, f * sx, ((i * 3) % 4 - 1.5) * .8, V(f * wide + P.s(.08), 1, .25 * Math.sin(i * 2.1)), L * lerp(1, .55, Math.abs(f)) * lerp(.72, 1.08, k), 1, { stiff }); } };
  if (z === 0) {
    tuft(11, 31, .75, 2);
    const a = st(-.2, .3, V(-.13, 1, .1), 29, .6); daisy(P, a.tip, face(a), 6.6, 9);
    const b = st(.6, 0, V(.24, 1, 0), 36, .5, { aim: V(1, -.1, 0), turn: .6, droop: .3 }); oats(P, b, .56, 6, 2.2);
  } else if (z === 1) {
    tuft(21, 58, .78, 4.5);
    const a = st(-1, .5, V(-.10, 1, .1), 53, .8); daisy(P, a.tip, face(a), 8.6, 11);
    const b = st(1, 0, V(.17, 1, 0), 70, .7, { aim: V(1, -.1, 0), turn: .65, droop: .35 }); oats(P, b, .56, 10, 2.7);
    const c = st(-2, 0, V(-.42, 1, .1), 41, .7); chalice(P, c.tip, V(-.35, .85 - P.W, .5).normalize(), 9);
    const d = st(2.2, .8, V(.46, 1, .2), 35, .65); daisy(P, d.tip, face(d), 6.4, 9);
    const e = st(0, -1, V(.05, 1, -.1), 60, .6); ear(P, e, 13);
  } else {
    // full grown, a tuft becomes a stand: a fountain of tall grasses with the flowers standing in it at every height
    tuft(33, 92, .46, 8, .55); tuft(17, 50, 1.05, 9);
    for (const [x, d, L, n, l] of [[-.5, V(-.07, 1, -.1), 104, 46, 19], [2.5, V(.17, 1, -.1), 92, 40, 17], [-4, V(-.30, 1, -.05), 82, 36, 16]]) plume(P, st(x, -1, d, L, .75, { turn: .1, aim: V(Math.sign(d.x), 0, 0) }), .66, n, l);
    for (const [x, d, L, n, r] of [[4.5, V(.20, 1, .05), 90, 13, 2.7], [-6, V(-.30, 1, .1), 76, 11, 2.6]]) { const s = st(x, -.5, d, L, .8, { aim: V(Math.sign(d.x), -.15, 0), turn: .42, droop: .32, wander: .08 }); oats(P, s, .56, n, r); }
    ear(P, st(3, -1, V(.05, 1, -.1), 77, .65), 14);
    const p1 = st(-1, 1, V(-.17, 1, .1), 76, .7); puff(P, p1.tip, 7.8, 46); const p2 = st(5, 1.4, V(.34, 1, .15), 58, .65); puff(P, p2.tip, 6.4, 36);
    for (const [x, d, L, R] of [[1, V(.10, 1, .15), 70, 10], [-5, V(-.42, 1, .2), 58, 9], [-1.5, V(-.12, 1, .3), 47, 8], [7, V(.62, 1, .25), 43, 7.5]]) { const s = st(x, 2, d, L, .65); daisy(P, s.tip, face(s), R, 11); }
    for (const [x, d, L, R] of [[3, V(.24, 1, .3), 41, 9.5], [-7, V(-.75, 1, .2), 41, 9]]) { const s = st(x, 2.5, d, L, .65); chalice(P, s.tip, V(d.x * .7, .85 - P.W, .5).normalize(), R); }
  }
};

// ── before a species: seed and seedling ──
function mound(P, R, h) {
  P.orb(V(0, -h * .35, 0), R, { squash: h * 1.35 / R, kind: KIND.soil, lump: .06, nr: 40, nv: 24 });
  for (let i = 0; i < 46; i++) { // crumbs, thinning outward, so the edge breaks up instead of ending
    const a = i * GA, q = R * Math.sqrt(P.r()) * 1.12, k = 1 - Math.pow(q / R, 2); P.orb(V(cos(a) * q, Math.max(0, k) * h * .78 + .15, sin(a) * q * .9), P.j(.62, .5), { kind: KIND.soil, squash: .8, lump: .2, nr: 9, nv: 7 }); }
}
G.seed = P => {
  mound(P, 10, 2.9);
  P.orb(V(.2, 4.1, .6), 4.5, { axis: V(.32, 1, .12), squash: 1.28, thick: .8, lump: .015, clear: .7, nr: 36, nv: 28 });
  P.orb(V(.3, 4.2, .6), .9, { kind: KIND.bead, squash: 1.5 }); P.beads = [[.3, 4.2, .6, 3.2]];
  P.perch(V(.6, 9.6, .8));
};
G.seedling = P => {
  mound(P, 8.5, 2.3);
  const s = P.stem(V(0, .5, 0), V(-.28, 1, .1), 17, .95, .62, { aim: V(.25, 1, 0), turn: .9, wander: .1 });
  // two seed-leaves, one a little ahead of the other, and the point of the next shoot
  P.blade(s.tip, V(.95, .62, .25), V(-.35, .95, .55), 12.5, 3.9, { shape: 'leaf', curl: .75, cup: .35, fold: .12, sag: .2, vein: 1, thick: .95, nr: 28, nv: 22 });
  P.blade(s.tip, V(-.85, .85, .3), V(.4, .85, .6), 10.5, 3.4, { shape: 'leaf', curl: .65, cup: .42, fold: .12, sag: .15, vein: 1, thick: .9, nr: 28, nv: 22 });
  P.blade(s.tip, V(.05, 1, .05), V(0, 0, 1), 4.6, .9, { shape: 'lance', curl: .1, cup: .6, sag: 0, thick: .7 });
  P.perch(s.tip, 1);
};
export const SPECIES = ['dawnpane', 'lanternbell', 'spirereed', 'prismfern', 'evenleaf', 'mendvine', 'clearbloom', 'hearthorb', 'braidstem', 'heirloom', 'meadowglass'];
export const WILT = { healthy: 0, wilting: .5, withered: 1 };
const SEEDS = {};
/* How clear each plant's thin glass is (0 solid, 1 a window). Clearbloom, Hearthorb's bubbles (set in cluster), Evenleaf,
   Lanternbell's bells and Meadowglass are the clear ones; the rest are only a little glassy. */
const CLEAR = { dawnpane: .54, lanternbell: .34, spirereed: .42, prismfern: .42, evenleaf: .56, mendvine: .48, clearbloom: 1, hearthorb: .4, braidstem: .46, heirloom: .42, meadowglass: .5, seedling: .5 };
export function grow(sp, z = 0, state = 'healthy') {
  const P = new Plant((SEEDS[sp + z] ?? 11) + z * 17 + sp.length * 131, WILT[state] ?? 0);
  P.clear = CLEAR[sp] ?? .3; G[sp](P, z); return P;
}
