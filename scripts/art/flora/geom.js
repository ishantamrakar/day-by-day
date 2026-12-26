/* Geometry toolkit for the glass flora. World units = display px at the
   reference size (a tree is about 110 tall). y is up, +z faces the viewer.

   Everything is one of four closed solids, so the renderer can cull back
   faces and count each pane once:
     blade  a flattened, tapering tube: petals, leaves, needles, scales
     tube   stems, along a grown path
     orb    berries, buds, beads
     lathe  bells

   W (wilt, 0..1) belongs to the plant, not to the image: stems lose their
   stiffness and blades sag and roll, so a wilting pose is the same plant. */
import * as THREE from '../vendor/three.module.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = V(0, 1, 0);
export const KIND = { glass: 0, stem: 1, orb: 2, gold: 3, bead: 4, soil: 5, bell: 6 };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 7;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// a unit vector perpendicular to d, as close to `hint` as possible
export function perp(d, hint) {
  const n = hint.clone().addScaledVector(d, -hint.dot(d));
  if (n.lengthSq() < 1e-6) { n.set(d.y, d.z, d.x); n.addScaledVector(d, -n.dot(d)); }
  return n.normalize();
}
// direction at polar angle `tilt` from axis, azimuth `az` round it
export function around(axis, tilt, az, ref = V(0, 0, 1)) {
  const a = axis.clone().normalize(), e1 = perp(a, ref), e2 = V().crossVectors(a, e1);
  return a.multiplyScalar(Math.cos(tilt)).addScaledVector(e1, Math.sin(tilt) * Math.cos(az)).addScaledVector(e2, Math.sin(tilt) * Math.sin(az)).normalize();
}

// width along a blade, v 0..1 from base to tip, peak 1
export const PROFILE = {
  leaf: v => Math.pow(Math.sin(Math.PI * Math.pow(v, .72)), .85),          // broad, widest low
  lance: v => Math.pow(Math.sin(Math.PI * Math.pow(v, .62)), 1.05),        // long point
  petal: v => Math.pow(Math.sin(Math.PI * Math.pow(v, 1.25)), .62) * .98,  // widest high
  coin: v => 2 * Math.sqrt(Math.max(0, v * (1 - v))),
  heart: v => Math.pow(clamp(v * 5.5), .55) * Math.pow(Math.cos(Math.PI / 2 * clamp((v - .12) / .88)), .9),
  fan: v => .1 + .9 * Math.pow(v, .95),                                    // open edge: needs `ext`
  strap: v => Math.pow(clamp(v * 5), .5) * Math.pow(clamp((1 - v) * 1.6), .75),
  hex: v => (v < .27 ? lerp(.12, 1, Math.pow(v / .27, .8)) : v > .73 ? lerp(1, .12, Math.pow((v - .73) / .27, 1.25)) : 1),
  scale: v => Math.pow(clamp(v * 3.2), .6) * Math.sqrt(clamp((1 - v) * 1.9)),
};

export class Plant {
  constructor(seed, wilt = 0) {
    this.r = rng(seed); this.W = wilt;
    this.pos = []; this.nor = []; this.uv = []; this.a = []; this.b = []; this.idx = [];
    this.perches = []; this.part = 0;
    this.clear = .3;                                                // how clear this plant's panes are, 0..1
  }
  j(x, k = .15) { return x * (1 + (this.r() * 2 - 1) * k); }       // jitter
  s(k = 1) { return (this.r() * 2 - 1) * k; }                       // signed random
  perch(p, lift = 0) { this.perches.push([p.x, p.y + lift, p.z]); }

  // run fn, then throw its triangles away: the dice still roll, so everything grown after it stays where it was
  dry(fn) { const n = this.idx.length; fn(); this.idx.length = n; }

  // rings: array of arrays of Vector3, all the same length (closed loops)
  loft(rings, uvOf, o) {
    const nr = rings[0].length, nv = rings.length, base = this.pos.length / 3;
    const P = rings.flat(), N = P.map(() => V());
    const tri = [];
    for (let i = 0; i < nv - 1; i++) for (let k = 0; k < nr; k++) {
      const a = i * nr + k, b = i * nr + (k + 1) % nr, c = a + nr, d = b + nr;
      tri.push([a, b, d], [a, d, c]);
    }
    const e1 = V(), e2 = V(), n = V();
    for (const [a, b, c] of tri) { n.crossVectors(e1.subVectors(P[b], P[a]), e2.subVectors(P[c], P[a])); N[a].add(n); N[b].add(n); N[c].add(n); }
    // collapsed ends share one normal, or the tips sparkle
    for (const ri of [0, nv - 1]) {
      const s = V(); let rad = 0; for (let k = 0; k < nr; k++) { s.add(N[ri * nr + k]); rad = Math.max(rad, P[ri * nr + k].distanceTo(P[ri * nr])); }
      if (rad < 1e-3) for (let k = 0; k < nr; k++) N[ri * nr + k].copy(s);
    }
    const tone = o.tone ?? this.r(), id = (this.part++ * .61803) % 1;
    P.forEach((p, i) => {
      const m = N[i].lengthSq() > 1e-12 ? N[i].normalize() : N[i].set(0, 0, 1);
      this.pos.push(p.x, p.y, p.z); this.nor.push(m.x, m.y, m.z);
      const [u, v] = uvOf(i % nr, Math.floor(i / nr)); this.uv.push(u, v);
      this.a.push(o.thick ?? 1, o.kind ?? 0, tone, o.vein ?? 0);
      this.b.push(o.clear ?? ((o.kind ?? 0) === KIND.glass ? this.clear : 0), o.c2 ? 1 : 0, id, o.half ?? 1);
    });
    for (const t of tri) this.idx.push(base + t[0], base + t[1], base + t[2]);
  }

  /* A pane. p base, dir growth, face the side turned to the light.
     L length, w half width. curl bends it back (away from face), cup folds
     the sides toward the face, fold is a V along the midrib, sag is gravity,
     twist turns it, ruffle waves the edge, ext(u) shapes an open far edge. */
  blade(p, dir, face, L, w, o = {}) {
    const W = this.W * (o.flex ?? 1);
    const nv = o.nv ?? 18, nr = o.nr ?? 22;
    const prof = PROFILE[o.shape || 'leaf'], ext = o.ext;
    const curl = (o.curl ?? .3) + W * (o.wcurl ?? .5), sag = (o.sag ?? .15) + W * (o.wsag ?? 1.6);
    const cup = (o.cup ?? .25) + W * .55, fold = o.fold ?? 0, twist = (o.twist ?? 0) + W * this.s(.8);
    const th = o.th ?? Math.max(.32, w * .13), ruf = (o.ruffle ?? 0) + W * .1, rf = o.rf ?? 2.5, ph = this.r() * 6;
    w = w * (1 - W * .22);
    const d = dir.clone().normalize(); let n = perp(d, face);
    // the spine, marched so gravity acts in world space
    const N = 24, sp = [p.clone()], ds = [d.clone()], ns = [n.clone()];
    for (let i = 0; i < N; i++) {
      const s = V().crossVectors(d, n);
      d.addScaledVector(n, -curl / N); d.y -= sag / N * (.4 + 1.2 * i / N) * (1 - Math.abs(Math.min(0, d.y)) * .9); d.normalize();
      n = perp(d, n).addScaledVector(s, twist / N); n = perp(d, n);
      sp.push(sp[i].clone().addScaledVector(d, L / N)); ds.push(d.clone()); ns.push(n.clone());
    }
    const at = v => { const x = clamp(v) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i; return [sp[i].clone().lerp(sp[i + 1], f), ds[i].clone().lerp(ds[i + 1], f).normalize(), ns[i].clone().lerp(ns[i + 1], f).normalize()]; };
    const rings = [], vs = [];
    for (let i = 0; i <= nv; i++) {
      // denser toward both ends, where outlines turn
      const v = .5 - .5 * Math.cos(Math.PI * i / nv); vs.push(v);
      const wv = w * prof(v), ring = [];
      for (let k = 0; k < nr; k++) {
        const a = -k / nr * Math.PI * 2, u = Math.cos(a), h = Math.sin(a);
        const [c, dd, nn] = at(ext ? v * ext(u) : v);
        const s = V().crossVectors(dd, nn);
        const thv = th * (.45 + .55 * Math.min(1, wv / (w * .6 + 1e-6))) * (ext ? 1 - .55 * v : 1) * (i === 0 || i === nv ? .25 : 1);
        const lift = cup * wv * u * u + fold * wv * Math.abs(u) + ruf * w * u * u * v * Math.sin(v * rf * 6.28 + ph + (u > 0 ? 1.7 : 0)) + (o.wave ? o.wave * w * v * Math.sin(u * 7 + ph) : 0);
        ring.push(c.addScaledVector(s, wv * u).addScaledVector(nn, lift + h * thv));
      }
      rings.push(ring);
    }
    this.loft(rings, (k, i) => [Math.cos(k / nr * Math.PI * 2), vs[i]], o);
    return { tip: at(1)[0], mid: at(.55)[0], at };
  }

  tube(pts, rad, o = {}) {
    const n = pts.length, nr = o.nr ?? 10, rings = [];
    let e = null;
    for (let i = 0; i < n; i++) {
      const d = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      e = perp(d, e || V(0, 0, 1)); const f = V().crossVectors(d, e);
      const t = i / (n - 1), e0 = clamp((t - .94) / .06), R = rad(t) * Math.sqrt(1 - e0 * e0 * .85), ring = []; // rounded ends: no sawn-off limbs
      for (let k = 0; k < nr; k++) { const a = k / nr * Math.PI * 2; const q = R * (1 + (o.lump ?? 0) * Math.sin(a * 2 + t * 9) * .5 + (o.lump ?? 0) * Math.sin(a * 3 - t * 23) * .5); ring.push(pts[i].clone().addScaledVector(e, Math.cos(a) * q).addScaledVector(f, Math.sin(a) * q)); }
      rings.push(ring);
    }
    const end = pts[n - 1]; rings.push(rings[n - 1].map(() => end.clone())); rings.unshift(rings[0].map(() => pts[0].clone()));
    this.loft(rings, (k, i) => [Math.cos(k / nr * 6.283), (i - 1) / (n - 1)], { kind: KIND.stem, thick: 1.4, tone: .5, ...o });
  }

  /* A stem that grows: starts along dir, turns toward `aim` (light) by `turn`,
     wanders a little, and hangs by `droop`. Returns points along it. */
  stem(p, dir, L, r0, r1, o = {}) {
    const n = o.n ?? 26, d = dir.clone().normalize(), pts = [p.clone()], ds = [d.clone()];
    const aim = (o.aim || UP).clone().normalize(), turn = o.turn ?? .5, wander = o.wander ?? .12, droop = (o.droop ?? 0) + this.W * (o.wdroop ?? 1.1);
    const f1 = this.r() * 6, f2 = this.r() * 6;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      d.addScaledVector(aim, turn / n); d.y -= droop / n * (t * 2.2);
      d.x += Math.cos(t * 7 + f1) * wander * 7 / n; d.z += Math.cos(t * 6 + f2) * wander * 5 / n;
      if (this.W && o.lean) d.x += o.lean * this.W * t * 2 / n;
      d.normalize(); pts.push(pts[i].clone().addScaledVector(d, L / n)); ds.push(d.clone());
    }
    if (!o.hidden) this.tube(pts, o.rad || (t => lerp(r0, r1, Math.pow(t, .8)) * (1 + (o.flare ?? (p.y > 1 ? .06 : .5)) * Math.exp(-t * 14))), o);
    const at = t => { const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)); return pts[i].clone().lerp(pts[i + 1], x - i); };
    const dirAt = t => { const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)); return ds[i].clone().lerp(ds[i + 1], x - i).normalize(); };
    return { at, dir: dirAt, tip: pts[n], tipDir: ds[n], len: L };
  }

  orb(c, R, o = {}) {
    const nv = o.nv ?? 14, nr = o.nr ?? 20, ax = (o.axis || UP).clone().normalize(), e = perp(ax, V(0, 0, 1)), f = V().crossVectors(ax, e).negate();
    const sq = o.squash ?? 1, rings = [], ph = this.r() * 6;
    for (let i = 0; i <= nv; i++) {
      const t = Math.PI * i / nv, y = -Math.cos(t), r = Math.sin(t), ring = [];
      for (let k = 0; k < nr; k++) {
        const a = k / nr * 6.28318, q = R * r * (1 + (o.lump ?? .03) * Math.sin(a * 2 + ph));
        const dip = o.dimple ? -o.dimple * R * Math.exp(-r * r * 9) * Math.sign(y) : 0;
        ring.push(c.clone().addScaledVector(ax, y * R * sq + dip).addScaledVector(e, Math.cos(a) * q).addScaledVector(f, -Math.sin(a) * q));
      }
      rings.push(ring);
    }
    this.loft(rings, (k, i) => [Math.cos(k / nr * 6.283), i / nv], { kind: KIND.orb, thick: 1, ...o });
  }

  // profile: [[r, y], ...] down the outside and back up the inside
  lathe(c, axis, profile, scale, o = {}) {
    const nr = o.nr ?? 40, ax = axis.clone().normalize(), e = perp(ax, V(0, 0, 1)), f = V().crossVectors(ax, e), lobes = o.lobes ?? 6, ph = o.ph ?? this.r() * 6;
    const rings = profile.map(([r, y]) => {
      const ring = [];
      for (let k = 0; k < nr; k++) {
        const a = k / nr * 6.28318, low = clamp((-y - .45) / .55), c1 = Math.cos(a * lobes + ph);
        const q = scale * r * (1 + (.03 + .05 * low * low) * c1);
        ring.push(c.clone().addScaledVector(ax, scale * (y - .07 * low * low * c1)).addScaledVector(e, Math.cos(a) * q).addScaledVector(f, Math.sin(a) * q));
      }
      return ring;
    });
    this.loft(rings, (k, i) => [Math.cos(k / nr * 6.28318 * lobes / 2), clamp(-profile[i][1])], { kind: KIND.bell, ...o });
  }
}
