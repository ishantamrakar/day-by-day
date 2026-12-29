/* The creatures. Each: { px: display px per unit at the reference size (a tree =
   110px), yaw, stride?, clips: { name: { n, fps, pose(i, n) } }, build(pose, K) }.
   They face +x; the runtime mirrors them. K hands out materials. */
import * as THREE from 'three';
import { V, rc, ell, frame, lerp, sculpt, sheet, tube, knee } from './sculpt.js';
const { sin, cos, PI, max, min, abs } = Math, TAU = PI * 2;
const P2 = (a, z = 0) => V(a[0], a[1], z);
const ease = t => t * t * (3 - 2 * t);
const mixc = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), max(0, min(1, t))).getHexString();
const soft = (e0, e1, x) => ease(max(0, min(1, (x - e0) / (e1 - e0))));
const dot2 = (s, c, s0, c0, rs, cc) => 1 - soft(.6, 1.1, Math.hypot((s - s0) / rs, (c - c0) / cc));
const chain = (pts, rs, cols, k = .1) => pts.slice(1).map((p, i) => rc(P2(pts[i]), P2(p), rs[i], rs[i + 1], cols[i], { c2: cols[i + 1], k }));
const seq = (n, f) => ({ n, pose: i => f(i / (n - 1 || 1), i) });
/* Turning round: from the side to facing us. Played forward, mirrored, and played back it is a whole turn (a flipped
   picture was a creature snapping from one way to the other: maintainer, 2026-12-28). It steps as it goes. */
const round = (n, fps, stand, step) => ({ fps, ...seq(n, t => ({ ...stand, ...step?.(sin(PI * t)), round: t })) });
const shuffle = lift => up => ({ legs: [[.02, lift * up], [-.03, 0], [-.04, 0], [.05, lift * up]] });

// ── squirrel ────────────────────────────────────────────────────────────
// A grey squirrel, warm brown-grey: in red it was taken for the fox (maintainer, 2026-12-25).
const SQ = { fur: '#755a49', lite: '#92745f', cream: '#f4ece1', dark: '#46362c', tip: '#c9b7a4' };
const sqSit = { hip: [-.02, .25], chest: [.1, .52], head: [.2, .79], yaw: 0, pitch: -.05, tail: [[-.16, .12], [-.38, .16], [-.5, .45], [-.42, .8], [-.56, 1.02]], tr: [.07, .14, .19, .18, .07], fp: [[.31, .6], [.31, .6]], hf: [[.24, .035], [.24, .035]], hipR: .23 };
const sqUp = { ...sqSit, hip: [-.05, .25], chest: [.0, .6], head: [.06, .92], pitch: .06, fp: [[.17, .55], [.17, .55]], tail: [[-.17, .12], [-.4, .13], [-.55, .36], [-.52, .68], [-.66, .86]] };
const sqRun = t => {
  const e = cos(t * TAU), h = max(0, sin(t * TAU + .9)) * .16; // e 1: stretched, -1: gathered
  return { hip: [-.2 - .06 * e, .28 + h * .8 - .02 * e], chest: [.17 + .09 * e, .3 + h * .9 + .03 * sin(t * TAU)], head: [.42 + .1 * e, .43 + h], yaw: 0, pitch: -.1 + .1 * e,
    tail: [[-.36 - .06 * e, .3 + h * .8], [-.62 - .05 * e, .38 + h * .5], [-.88, .43 + .05 * sin(t * TAU - 1)], [-1.12, .41 + .08 * sin(t * TAU - 1.8)], [-1.32, .36 + .1 * sin(t * TAU - 2.5)]], tr: [.07, .12, .15, .13, .05],
    fp: [[.3 + .3 * e, .04 + h + .06 * (e > 0 ? e : 0)], [.26 + .27 * e, .04 + h + .08 * (e > 0 ? e : 0)]], hf: [[-.12 - .36 * e, .035 + h * (e > 0 ? 1.1 : .6)], [-.08 - .34 * e, .035 + h * (e > 0 ? 1.2 : .6)]], hipR: .2 };
};
const sqDrink = { hip: [-.2, .27], chest: [.16, .25], head: [.47, .155], yaw: 0, pitch: -.5, tail: [[-.36, .28], [-.56, .42], [-.62, .66], [-.54, .88], [-.68, 1.02]], tr: [.07, .13, .17, .16, .06], fp: [[.3, .035], [.27, .035]], hf: [[-.02, .035], [0, .035]], hipR: .21 };
const squirrel = {
  px: 19, yaw: -.45, strideU: 1.35,
  clips: {
    run: { fps: 16, n: 8, pose: i => sqRun(i / 8) },
    rise: { fps: 16, ...seq(6, t => { const q = lerp(sqRun(.5), sqSit, ease(t)); q.hip[1] -= .05 * sin(PI * t); return q; }) },
    nibble: { fps: 11, n: 4, pose: i => { const s = sin(i / 4 * TAU), q = lerp(sqSit, sqSit, 0); q.head = [.2, .785 + .012 * s]; q.pitch = -.12 + .05 * s; q.fp = [[.33, .64 + .025 * s], [.33, .64 - .02 * s]]; return q; } },
    flick: { fps: 15, n: 7, pose: i => { const q = lerp(sqSit, sqSit, 0), a = sin(i / 6 * PI) * (i % 2 ? 1 : .55); q.tail = q.tail.map(([x, y], j) => [x + .055 * j * a, y + .012 * j * a]); return q; } },
    dip: { fps: 14, ...seq(6, t => lerp(sqRun(.5), sqDrink, ease(t))) },
    lap: { fps: 10, n: 4, pose: i => ({ ...sqDrink, head: [.47, .155 + .012 * sin(i / 4 * TAU)] }) },
    look: { fps: 14, ...seq(5, t => { const q = lerp(sqSit, sqUp, ease(t)); q.yaw = -.95 * ease(t); return q; }) },
    round: round(7, 14, sqRun(.5)),
  },
  build(p, K) {
    const f = frame(P2(p.head), { yaw: p.yaw, pitch: p.pitch }), H = f.at, F = SQ;
    const B = [
      ell(P2(p.hip), [p.hipR, p.hipR * 1.02, .2], F.fur, { k: .1 }), rc(P2(p.hip), P2(p.chest), .19, .15, F.fur, { k: .1 }),
      rc(P2([p.hip[0] + .11, p.hip[1] + .02]), P2([p.chest[0] + .075, p.chest[1] - .03]), .13, .105, F.cream, { k: .04 }),
      rc(P2(p.chest), H(-.04, -.05, 0), .13, .11, F.fur, { k: .1 }),
      ell(H(0, 0, 0), [.165, .145, .14], F.fur, { basis: f.basis }), rc(H(.07, -.035), H(.185, -.055), .09, .045, F.lite, { c2: F.cream, k: .06 }), ell(H(.08, -.085), [.09, .05, .08], F.cream, { basis: f.basis, k: .04 }),
      ...chain(p.tail, p.tr, [F.fur, F.fur, F.lite, F.lite, F.tip], .12),
    ];
    for (const [i, z] of [[0, .1], [1, -.1]]) {
      B.push(rc(H(-.045, .11, z * .8), H(-.065, .225, z), .042, .014, F.fur, { c2: F.dark, k: .04 }));
      const el = P2([(p.chest[0] + p.fp[i][0]) / 2 + .02, min(p.chest[1], p.fp[i][1]) - .02 + .3 * abs(p.chest[1] - p.fp[i][1]) * .3], z);
      B.push(rc(P2([p.chest[0] + .04, p.chest[1] - .02], z), el, .062, .045, F.fur, { k: .05 }), rc(el, P2(p.fp[i], z * .45), .042, .034, F.fur, { c2: F.dark, k: .04 }));
      const hz = z * 1.45; B.push(ell(P2([p.hip[0] + .05, p.hip[1] - .04], hz), [.15, .16, .07], F.lite, { k: .06 }), rc(P2([p.hip[0] + .04, p.hip[1] - .1], hz), P2([p.hf[i][0] - .1, p.hf[i][1] + .02], hz), .06, .04, F.fur, { k: .05 }), rc(P2([p.hf[i][0] - .1, p.hf[i][1] + .02], hz), P2(p.hf[i], hz), .04, .03, F.dark, { k: .04 }));
    }
    K.body(sculpt(B, .02));
    for (const z of [1, -1]) K.eye(H(.075, .03, z * .118), .034);
    K.eye(H(.232, -.045), .02);
  },
};

// ── four-legged walkers ─────────────────────────────────────────────────
// A foot in the ground phase moves back at exactly the speed the body moves
// forward, so at runtime, with frames picked by distance walked, feet don't slide.
const foot = (ph, S, duty, lift) => { ph = ((ph % 1) + 1) % 1; if (ph < duty) return [S * duty * (.5 - ph / duty), 0]; const u = (ph - duty) / (1 - duty); return [S * duty * (-.5 + ease(u)), lift * sin(PI * u) ** 1.2]; };
const gaitPose = (t, g) => { const L = g.offs.map(o => foot(t + o, g.S, g.duty, g.lift)); return { legs: L, bob: g.bob * cos(t * TAU * 2 + g.bp), nod: g.nod * sin(t * TAU * 2 + .6), tw: sin(t * TAU) }; };
const still = { legs: [[.02, 0], [-.03, 0], [-.04, 0], [.05, 0]], bob: 0, nod: 0, tw: 0 }; // LH LF RH RF

const FX = { fur: '#ea7f45', lite: '#f49a62', cream: '#fff3e6', sock: '#5a3a34' };
const fxG = { S: 1.15, duty: .5, lift: .13, offs: [0, .5, .5, 0], bob: .022, bp: 0, nod: .012 };
const fxBase = { ...still, head: [.74, .83], yaw: 0, pitch: -.08, tail: 0, crouch: 0, sit: 0 };
const fxSit = { ...fxBase, sit: 1, head: [.44, 1.04], legs: [[.2, 0], [-.12, 0], [.16, 0], [-.08, 0]] };
const fox = {
  px: 19.5, yaw: -.38, strideU: 1.15,
  clips: {
    trot: { fps: 14, n: 10, pose: i => { const g = gaitPose(i / 10, fxG); return { ...fxBase, ...g, head: [.75, .82 + g.nod + g.bob * .6], tail: .05 * g.tw }; } },
    halt: { fps: 14, ...seq(5, t => ({ ...lerp({ ...fxBase, ...gaitPose(0, fxG) }, fxBase, ease(t)), head: [.75 - .05 * ease(t), .82 + .06 * ease(t)] })) },
    look: { fps: 13, ...seq(6, t => ({ ...fxBase, head: [.7 + .0 * t, .88], yaw: -1.05 * ease(t), pitch: -.08 + .06 * t, tail: .06 * ease(t) })) },
    dip: { fps: 12, ...seq(7, t => ({ ...fxBase, head: [.7 + .16 * ease(t), .88 - .66 * ease(t)], pitch: -.08 - .5 * ease(t), crouch: .15 * ease(t) })) },
    lap: { fps: 9, n: 4, pose: i => ({ ...fxBase, head: [.86, .22 + .014 * sin(i / 4 * TAU)], pitch: -.58, crouch: .15 }) },
    sniff: { fps: 12, ...seq(6, t => ({ ...fxBase, head: [.7 + .1 * ease(t), .88 - .52 * ease(t)], pitch: -.08 - .75 * ease(t), crouch: .05 * ease(t) })) },
    round: round(8, 9, { ...fxBase, head: [.7, .88] }, shuffle(.07)),
    sit: { fps: 9, ...seq(7, t => lerp({ ...fxBase, head: [.7, .88] }, fxSit, ease(t))) },
    gaze: { fps: 9, ...seq(6, t => ({ ...fxSit, yaw: -1.05 * ease(t) })) },
  },
  build(p, K) {
    const F = FX, by = p.bob - p.crouch, hip = V(-.4 + .1 * p.sit, .58 + p.bob - .34 * p.sit), sh = V(.36 - .16 * p.sit, .59 + by + .06 * p.sit), f = frame(P2(p.head), { yaw: p.yaw, pitch: p.pitch }), H = f.at;
    const B = [ell(V(hip.x + .02, hip.y - .01), [.2, .165, .14], F.fur, { k: .12 }), rc(hip, sh, .125, .14, F.fur, { k: .12 }), ell(V(sh.x - .04, sh.y - .035), [.23, .185, .145], F.fur, { k: .12 }), rc(V(-.08, .5 + by - .12 * p.sit), V(.38 - .16 * p.sit, .47 + by + .06 * p.sit), .07, .115, F.cream, { k: .05 }), rc(sh, H(-.06, -.05), .16, .12, F.fur, { k: .12 }), rc(V(.45 - .16 * p.sit, .55 + by + .06 * p.sit), H(.02, -.12), .11, .07, F.cream, { k: .05 }),
      ell(H(0, 0), [.155, .13, .14], F.fur, { basis: f.basis }), rc(H(.08, -.035), H(.3, -.075), .075, .03, F.lite, { k: .06 }), rc(H(.05, -.075), H(.26, -.1), .07, .028, F.cream, { k: .03 }),
      ...chain(lerp([[-.52, .6 + p.bob], [-.74, .5 + p.tail], [-1.0, .4 + p.tail * 1.8], [-1.24, .39 + p.tail * 2.6], [-1.42, .44 + p.tail * 3.2]], [[-.44, .2], [-.64, .14], [-.86, .14], [-1.07, .15], [-1.24, .2]], p.sit), [.055, .115, .15, .12, .03], [F.fur, F.fur, F.lite, F.cream, F.cream], .1)];
    for (const z of [.085, -.085]) B.push(rc(H(-.04, .08, z), H(-.055, .27, z * 1.25), .062, .012, F.fur, { c2: F.sock, k: .05 }));
    const leg = (o, z, i, bend) => { const [dx, dy] = p.legs[i], ft = V(o.x + dx + (bend > 0 ? .03 : -.05), .035 + dy, z), top = V(o.x, o.y - .04, z), kn = knee(top, ft, .28, .31, bend); B.push(rc(top, kn, .085, .048, F.fur, { k: .06 }), rc(kn, ft, .045, .03, F.fur, { c2: F.sock, k: .03 }), rc(ft, V(ft.x + .05, ft.y - .005, z), .032, .025, F.sock, { k: .02 })); };
    leg(hip, .1, 0, 1); leg(sh, .1, 1, -1); leg(hip, -.1, 2, 1); leg(sh, -.1, 3, -1);
    K.body(sculpt(B, .021)); for (const z of [1, -1]) K.eye(H(.095, .025, z * .1), .03); K.eye(H(.325, -.07), .027);
  },
};

const RD = { fur: '#a47c62', lite: '#c09a7e', cream: '#fbf1e4', dark: '#6b4c40' };
const rdG = { S: 1.05, duty: .62, lift: .12, offs: [0, .75, .5, .25], bob: .014, bp: .8, nod: .03 };
const rdBase = { ...still, head: [.88, 1.3], yaw: 0, pitch: -.32, ear: 0, dip: 0, air: 0, lie: 0 };
const rdDown = { ...rdBase, legs: [[.02, 0], [.1, 0], [-.04, 0], [-.1, 0]], head: [1.02, .29], pitch: -.95, dip: .07 };
const rdLie = { ...rdBase, lie: 1, head: [.8, .86], pitch: -.22, legs: [[.24, 0], [.3, 0], [.18, 0], [.24, 0]] };
const gallop = t => { const c = cos(t * TAU), s = sin(t * TAU); return { ...rdBase, air: 1, legs: [[-.34 * c - .02, .24 - .1 * s], [.36 * c + .1, .3 + .12 * s], [-.3 * c - .06, .26 - .12 * s], [.32 * c + .16, .27 + .1 * s]], bob: .03 * s, tw: c, nod: 0, head: [.92, 1.28 + .03 * s], pitch: -.2 }; };
const reindeer = {
  px: 20.5, yaw: -.42, strideU: 1.05,
  clips: {
    walk: { fps: 12, n: 14, pose: i => { const g = gaitPose(i / 14, rdG); return { ...rdBase, ...g, head: [.88 + g.nod * .5, 1.29 + g.nod] }; } },
    halt: { fps: 11, ...seq(5, t => lerp({ ...rdBase, ...gaitPose(0, rdG) }, rdBase, ease(t))) },
    lower: { fps: 11, ...seq(9, t => { const e = ease(t), q = lerp(rdBase, rdDown, e); q.head[0] += .2 * sin(PI * e); return q; }) },
    graze: { fps: 5, n: 4, pose: i => ({ ...rdDown, head: [1.02 + .025 * sin(i / 4 * TAU), .29 + .012 * cos(i / 4 * TAU)] }) },
    look: { fps: 12, ...seq(6, t => ({ ...rdBase, yaw: -.95 * ease(t), pitch: -.32 + .1 * t, ear: ease(t) })) },
    fly: { fps: 11, n: 8, pose: i => gallop(i / 8) },
    round: round(8, 7, rdBase, shuffle(.09)),
    lie: { fps: 7, ...seq(9, t => { const q = lerp(rdBase, rdLie, ease(t)); q.head[0] += .1 * sin(PI * t); return q; }) },
    muse: { fps: 7, ...seq(6, t => ({ ...rdLie, yaw: -.95 * ease(t), ear: ease(t) })) },
  },
  build(p, K) {
    const F = RD, down = .5 * p.lie, hip = V(-.42, .86 + p.bob - down), sh = V(.4, .86 + p.bob - p.dip - down), f = frame(P2(p.head), { yaw: p.yaw, pitch: p.pitch }), H = f.at;
    const nb = V(sh.x + .1, sh.y + .06), mid = V((nb.x + p.head[0]) / 2 + .03, (nb.y + p.head[1]) / 2 - .03);
    const B = [rc(hip, sh, .205, .215, F.fur, { k: .12 }), ell(V(sh.x - .1, sh.y - .06), [.3, .25, .195], F.fur, { k: .12 }), ell(V(hip.x + .02, hip.y - .01), [.23, .215, .18], F.fur, { k: .1 }), rc(V(-.12, .74 + p.bob - down), V(.32, .69 + p.bob - p.dip - down), .1, .12, F.lite, { k: .05 }),
      rc(nb, mid, .155, .13, F.lite, { k: .1 }), rc(mid, H(-.06, -.04), .13, .095, F.lite, { k: .1 }), rc(V(sh.x + .15, sh.y - .1), V(mid.x + .04, mid.y - .08), .15, .12, F.cream, { k: .07 }),
      ell(H(0, 0), [.13, .105, .1], F.fur, { basis: f.basis }), rc(H(.06, -.02), H(.28, -.045), .085, .06, F.fur, { c2: F.lite, k: .06 }), rc(H(.27, -.05), H(.31, -.05), .055, .05, F.cream, { k: .03 }),
      ell(V(-.6, .92 + p.bob - down), [.09, .07, .06], F.cream, { k: .05 }), ell(V(-.53, .82 + p.bob - down), [.1, .13, .13], F.cream, { k: .06 })];
    for (const z of [1, -1]) B.push(rc(H(-.07, .05, z * .08), H(-.15, .1 + .04 * p.ear, z * .23), .038, .02, F.fur, { k: .04 }));
    const leg = (o, z, i, bend) => { const [dx, dy] = p.legs[i], ft = V(o.x + dx + (bend > 0 ? .03 : -.06), .05 + dy, z), top = V(o.x, o.y - .04, z), kn = knee(top, ft, .4, .42, bend); B.push(rc(top, kn, .105, .055, F.fur, { k: .07 }), rc(kn, ft, .05, .04, F.fur, { c2: F.dark, k: .03 }), rc(ft, V(ft.x + .045, ft.y - .02, z), .046, .036, F.dark, { k: .02 })); };
    leg(hip, .11, 0, 1); leg(sh, .11, 1, -1); leg(hip, -.11, 2, 1); leg(sh, -.11, 3, -1);
    K.body(sculpt(B, .024));
    for (const z of [1, -1]) {
      const T = (pts, a, b) => K.antler(tube(pts.map(q => H(q[0], q[1], z * q[2])), a, b));
      T([[-.03, .08, .045], [-.14, .25, .13], [-.17, .46, .21], [-.06, .66, .23], [.06, .76, .2]], .034, .017);
      T([[-.13, .24, .13], [.0, .32, .15], [.09, .43, .14]], .024, .014); T([[-.17, .46, .21], [-.27, .56, .23], [-.3, .67, .22]], .022, .013); T([[-.1, .6, .23], [-.13, .73, .24], [-.1, .82, .23]], .02, .012);
      K.eye(H(.055, .025, z * .092), .03);
    }
    K.eye(H(.335, -.035), .03);
  },
};

// ── birds ───────────────────────────────────────────────────────────────
const birdBuild = (F) => (p, K) => {
  const f = frame(V(0, p.y), { pitch: p.tilt, roll: p.fly ? .34 : 0 }) /* banked toward us: level wings are seen edge-on and vanish */, A = f.at, hp = A(.3 + (p.fwd || 0), .14 + p.up), h = frame(hp, { yaw: p.yaw, pitch: p.hp });
  const B = [ell(A(0, 0), [.33, .205, .195], F.back, { basis: f.basis }), ell(A(.1, -.045), [.25, .175, .17], F.breast, { basis: f.basis, k: .05 }), ell(A(-.05, -.1), [.22, .12, .14], F.belly, { basis: f.basis, k: .05 }), rc(A(.18, .05), hp, .15, .13, F.back, { k: .1 }),
    ell(hp, [.155, .145, .14], F.back, { basis: h.basis }), ell(h.at(.055, -.03), [.115, .1, .115], F.face, { basis: h.basis, k: .04 }), rc(A(-.25, .02), A(-.42, .03), .09, .05, F.back, { k: .08 })];
  if (!p.fly) for (const z of [1, -1]) B.push(ell(A(-.08, .03, z * .165), [.27, .13, .055], F.wing, { basis: f.basis, k: .03 }), rc(A(-.2, .02, z * .15), A(-.42, .0, z * .07), .06, .025, F.tip, { k: .04 }));
  K.body(sculpt(B, .02));
  const tail = sheet({ span: .16, root: V(0, 0, 0), lead: s => 0, trail: s => -.36 + .05 * s, ang: () => .05, thick: .016, color: () => F.tip });
  const m2 = new THREE.Matrix4().makeBasis(...f.basis).setPosition(A(-.32, .02)); const g2 = sheet({ span: .16, lead: () => 0, trail: s => -.36 + .05 * s, ang: () => .05, thick: .016, color: () => F.tip, side: -1 }); K.wing(tail.applyMatrix4(m2)); K.wing(g2.applyMatrix4(m2));
  K.beak(h.at(.13, -.01), h.at(.27, -.04), .042);
  for (const z of [1, -1]) K.eye(h.at(.07, .035, z * .118), .026);
  if (p.fly) for (const side of [1, -1]) {
    const W = sheet({ span: .74 * (1 - .18 * p.fold), side, root: V(.04, .09, side * .1), lead: s => .16 - .05 * s - .34 * s * s - p.fold * .22 * s, trail: s => -.2 - .12 * sin(PI * min(1, s * 1.1)) * (1 - s) - .33 * s * s - p.fold * .3 * s, ang: s => p.a + p.b * s, thick: .022, color: (s, c) => mixc(F.wing, F.tip, max(soft(.5, .85, s), soft(.6, .95, c) * .8)) });
    K.wing(W.applyMatrix4(new THREE.Matrix4().makeBasis(...f.basis).setPosition(A(0, 0))));
  } else [.06, -.06].forEach((z, i) => { const [dx, dy] = p.legs ? p.legs[i] : [0, 0], x = .03 + dx; K.dark(tube([A(.02, -.17, z), V(x - .02, .07 + dy + (p.legs ? .05 : 0), z), V(x + .02, .01 + dy, z)], .016, .014)); if (p.legs) K.dark(tube([V(x + .01, .012 + dy, z), V(x + .05, .012 + dy, z), V(x + .1, .012 + dy, z)], .013, .01)); });
};
const bFly = i => { const s = i / 12 * TAU; return { fly: 1, y: .3, tilt: .06, yaw: 0, hp: -.05, up: 0, a: .15 + .85 * cos(s), b: .75 * sin(s), fold: max(0, -sin(s)) * .8 }; };
const bSit = { fly: 0, y: .3, tilt: .62, yaw: 0, hp: .02, up: .0, a: 0, b: 0, fold: 0 };
// On the ground: level, on longer legs. A walking bird's head stays put while the body
// catches up, then darts forward: that is the bob.
const bStand = { ...bSit, y: .37, tilt: .3, hp: .03, fwd: 0, legs: [[0, 0], [-.02, 0]] };
const bDip = { ...bStand, y: .31, tilt: -.5, hp: -.95, up: -.1, fwd: .05 };
const groundClips = {
  walk: { fps: 14, n: 10, pose: i => { const t = i / 10, d = (t * 2) % 1; return { ...bStand, legs: [foot(t, .5, .56, .1), foot(t + .5, .5, .56, .1)], y: .37 + .012 * cos(t * TAU * 2), fwd: d < .6 ? .035 - .07 * d / .6 : -.035 + .07 * ease((d - .6) / .4), tilt: .28 }; } },
  hop: { fps: 14, n: 5, pose: i => [{ ...bStand, y: .3, tilt: .2 }, { ...bStand, y: .42, tilt: .48, legs: [[-.08, 0], [-.1, 0]] }, { ...bStand, tilt: .36, legs: [[-.02, .1], [-.04, .1]] }, { ...bStand, tilt: .22, legs: [[.07, .05], [.05, .05]] }, { ...bStand, y: .31, tilt: .24 }][i] },
  dip: { fps: 16, ...seq(6, t => lerp(bStand, bDip, ease(t))) },
  swallow: { fps: 12, ...seq(6, t => lerp(bStand, { ...bStand, tilt: .62, hp: .85, up: .03 }, ease(t))) }, // birds can't suck: they tip it down
  round: round(6, 14, bStand), glance: { fps: 12, ...seq(5, t => ({ ...bStand, yaw: -1.2 * ease(t), up: .02 * t })) }, peer: { fps: 12, ...seq(5, t => ({ ...bStand, yaw: 1.0 * ease(t), up: .02 * t })) },
};
const birdClips = {
  fly: { fps: 15, n: 12, pose: bFly }, glide: { fps: 1, n: 1, pose: () => ({ ...bFly(0), a: .2, b: -.12, fold: .12 }) },
  flare: { fps: 15, n: 6, pose: i => ({ ...bFly(i * 12 / 6), y: .3, tilt: .75, hp: -.35 }) },
  sit: { fps: 10, ...seq(5, t => ({ ...bSit, yaw: -1.25 * ease(t) })) }, turn: { fps: 10, ...seq(5, t => ({ ...bSit, yaw: 1.0 * ease(t), up: .015 })) },
  bob: { fps: 14, n: 5, pose: i => ({ ...bSit, tilt: .62 - .28 * sin(i / 4 * PI), hp: .02 - .1 * sin(i / 4 * PI) }) },
  about: round(6, 14, bSit), // the same on a branch
  peck: { fps: 13, n: 6, pose: i => ({ ...bSit, tilt: .62 - .95 * sin(i / 5 * PI), hp: -.4 * sin(i / 5 * PI) }) },
};
const bluebird = { px: 17, yaw: -.5, strideU: .5, clips: { ...birdClips, ...groundClips }, build: birdBuild({ back: '#6f97dc', breast: '#e29a72', belly: '#ffffff', face: '#9db8e6', wing: '#9ab4ea', tip: '#5c78b8' }) };
const robin = { px: 17, yaw: -.5, strideU: .5, clips: { ...birdClips, ...groundClips }, build: birdBuild({ back: '#8f7a6c', breast: '#e8693a', belly: '#fdf4ea', face: '#f28350', wing: '#9d8879', tip: '#68564a' }) };

const OW = { back: '#a79a93', lite: '#d8cbc0', cream: '#fff8ee', dark: '#776a66' };
const owSit = { fly: 0, rear: 0, yaw: 0, a: 0, b: 0, fold: 0, lid: 0, lean: 0 };
const owl = {
  px: 24, yaw: -.35,
  clips: {
    fly: { fps: 9, n: 8, pose: i => { const s = i / 8 * TAU; return { ...owSit, fly: 1, a: .12 + .62 * cos(s), b: .6 * sin(s), fold: max(0, -sin(s)) * .5 }; } },
    glide: { fps: 1, n: 1, pose: () => ({ ...owSit, fly: 1, a: .42, b: -.1 }) },
    land: { fps: 10, ...seq(6, t => ({ ...owSit, fly: 1, rear: 1.15 * ease(t), a: .85 - .5 * t, b: .25 * cos(t * TAU), fold: t * .9 })) }, // rears up, wings braking
    turn: { fps: 9, ...seq(11, t => ({ ...owSit, yaw: -1.22 - .95 + 1.9 * t })) }, // left … right; the middle looks out at us
    blink: { fps: 11, n: 5, pose: i => ({ ...owSit, yaw: -1.22, lid: [.4, 1, 1, .6, 0][i] }) },
    settle: { fps: 9, n: 5, pose: i => ({ ...owSit, yaw: -1.22, lean: .12 * sin(i / 4 * PI) }) },
  },
  build(p, K) {
    const F = OW, up = !p.fly, f = frame(V(0, .4), { pitch: up ? PI / 2 - .22 - p.lean : .08 + p.rear, roll: up ? 0 : .5 * (1 - p.rear) }), A = f.at, hc = up ? V(.06 + p.lean * .5, .76) : A(.38, .06), h = frame(hc, { yaw: p.yaw, pitch: 0 }), H = h.at;
    const B = [ell(A(0, 0), [.38, .24, .25], F.back, { basis: f.basis, k: .1 }), ell(A(.03, up ? -.07 : -.06), [.31, .2, .205], F.cream, { basis: f.basis, k: .05 }), ell(hc, [.215, .205, .235], F.back, { basis: h.basis, k: .1 }),
      ...[1, -1].map(z => ell(H(.115, .0, z * .09), [.11, .135, .115], F.cream, { basis: h.basis, k: .03 })), ...[1, -1].map(z => rc(H(.03, .14, z * .12), H(-.01, .235, z * .2), .05, .014, F.dark, { k: .07 }))];
    if (up) { for (const z of [1, -1]) B.push(ell(A(-.06, .05, z * .215), [.32, .16, .06], F.lite, { basis: f.basis, k: .04 }), rc(A(-.2, .06, z * .2), A(-.42, .05, z * .08), .07, .03, F.dark, { k: .05 })); }
    B.push(rc(A(-.3, .06), A(-.5, .06), .1, .055, F.dark, { k: .07 }));
    K.body(sculpt(B, .021));
    for (const z of [1, -1]) { K.amber(H(.185, .015, z * .088), .062); K.eye(H(.222, .015, z * .093), .037); if (p.lid) K.body(sculpt([ell(H(.186, .015 + .07 * (1 - p.lid), z * .088), [.062, .012 + .064 * p.lid, .07], F.lite, { basis: h.basis })], .012)); }
    K.beak(H(.2, -.035), H(.25, -.1), .032);
    if (p.fly) for (const side of [1, -1]) K.wing(sheet({ span: .98 * (1 - .12 * p.fold), side, root: V(.06, .08, side * .14), lead: s => .22 - .3 * s * s - .1 * p.fold * s, trail: s => -.3 - .1 * sin(PI * s) + .02 * s - .1 * p.fold * s, ang: s => p.a + p.b * s, thick: .026, color: (s, c) => mixc(c < .25 ? F.back : F.lite, F.dark, .75 * soft(.55, .9, .5 + .5 * sin(s * 24 + c * 2.2)) * soft(.15, .4, c)) }));
    else for (const z of [.09, -.09]) K.beak(V(.05, .06, z), V(.13, .02, z), .04);
  },
};

const HB = { back: '#4fb598', throat: '#ef5d8f', belly: '#f8fbf2', tip: '#357f74' };
const hummingbird = {
  px: 20, yaw: -.4, clips: { hover: { fps: 22, n: 4, pose: i => ({ a: [.95, .2, -.45, .25][i], b: [-.2, -.5, .3, .5][i], sip: 0 }) }, perch: { fps: 8, ...seq(5, t => ({ still: 1, yaw: -1.1 * ease(t) })) }, about: round(5, 14, { still: 1, yaw: 0 }) },
  build(p, K) {
    const f = frame(V(0, p.still ? .2 : 0), { pitch: p.still ? .95 : .7 }), A = f.at, hp = A(.27, -.0), h = frame(V(hp.x, hp.y), { pitch: .05, yaw: p.yaw || 0 }), H = h.at, F = HB;
    K.body(sculpt([ell(A(0, 0), [.27, .135, .13], F.back, { basis: f.basis }), ell(A(.02, -.055), [.21, .1, .11], F.belly, { basis: f.basis, k: .04 }), ell(hp, [.12, .11, .108], F.back, { basis: h.basis }), ell(A(.18, -.075), [.09, .075, .085], F.throat, { basis: f.basis, k: .04 }), rc(A(-.2, 0), A(-.46, -.02), .06, .022, F.back, { c2: F.tip, k: .07 })], .016));
    K.dark(tube([H(.09, -.01), H(.24, -.015), H(.42, -.035)], .02, .009)); for (const z of [1, -1]) K.eye(H(.045, .02, z * .09), .022);
    if (p.still) for (const z of [1, -1]) K.body(sculpt([ell(A(-.07, .05, z * .115), [.25, .07, .035], F.tip, { basis: f.basis, k: .03 }), rc(A(-.2, .04, z * .1), A(-.4, .0, z * .04), .04, .014, F.tip, { k: .04 })], .016));
    else for (const side of [1, -1]) for (const [d, o] of [[0, .5], [.28, .28], [-.28, .28]]) K.blur(sheet({ span: .56, side, root: A(.1, .07, side * .07), lead: s => .06 - .1 * s, trail: s => -.1 - .06 * sin(PI * s) - .1 * s, ang: s => p.a + d + p.b * s, thick: .008, color: () => '#d9f5ec' }), o);
  },
};

// ── butterflies ─────────────────────────────────────────────────────────
const flyClips = {
  fly: { fps: 40, n: 10, pose: i => ({ a: -.45 + 1.75 * (i / 9), rest: 0 }) },   // wings down → up; the runtime sweeps through them
  rest: { fps: 20, n: 9, pose: i => ({ a: .35 + 1.13 * (i / 8), rest: 1 }) },      // open → shut
};
const butterflyBuild = (F) => (p, K) => {
  const f = frame(V(0, p.rest ? .1 : 0), { pitch: p.rest ? .42 : .5, yaw: p.rest ? 0 : -.35 }), A = f.at, m = new THREE.Matrix4().makeBasis(...f.basis).setPosition(A(0, 0));
  K.body(sculpt([rc(A(.16, 0), A(-.26, -.02), .045, .026, F.body, { k: .04 }), ell(A(.23, .01), [.055, .05, .05], F.body, { k: .03 })], .014));
  for (const z of [1, -1]) K.dark(tube([A(.26, .03, z * .02), A(.38, .13, z * .07), A(.43, .2, z * .11)], .009, .008, 10));
  for (const side of [1, -1]) {
    const w = (o) => K.wing(sheet({ side, thick: .012, camber: .015, N: 26, M: 14, ...o }).applyMatrix4(m), .9);
    w({ span: .62, root: V(0, .015, side * .02), lead: s => .12 + .42 * sin(s * 1.5) - .06 * s ** 6, trail: s => -.02 + .16 * s + .1 * s ** 5 - .1 * sin(PI * s), ang: s => p.a - .1 * s, color: (s, c) => mixc(mixc(mixc(F.in, F.wing, soft(.15, .6, s)), F.edge, max(soft(.8, .95, s), 1 - soft(.02, .1, c))), F.spot, dot2(s, c, .7, .42, .1, .24)) });
    w({ span: .47, root: V(-.02, .01, side * .02), lead: s => .05 - .06 * s, trail: s => -.12 - .42 * sin(PI * min(1, s * .8 + .14)) + .12 * s ** 4, ang: s => p.a * .96 - .06 - .1 * s, color: (s, c) => mixc(mixc(mixc(F.in, F.wing, soft(.15, .6, s)), F.edge, max(soft(.8, .95, c), soft(.85, .97, s))), F.spot, dot2(s, c, .55, .66, .14, .14)) });
  }
};
const bf = (F, px = 14) => ({ px, yaw: -.5, clips: flyClips, build: butterflyBuild(F) });

// ── the sleigh (its reindeer are the reindeer above, small, in "fly") ───
const sleigh = {
  px: 17, yaw: -.4, clips: { ride: { fps: 1, n: 1, pose: () => ({}) } },
  build(p, K) {
    const s = new THREE.Shape(); s.moveTo(-.72, .95); s.bezierCurveTo(-.95, .98, -.98, .72, -.84, .56); s.bezierCurveTo(-.78, .3, -.6, .24, -.4, .24); s.lineTo(.42, .24); s.bezierCurveTo(.74, .26, .84, .5, .78, .74); s.bezierCurveTo(.75, .84, .62, .82, .62, .72); s.bezierCurveTo(.6, .54, .4, .52, .2, .52); s.bezierCurveTo(-.1, .52, -.3, .6, -.42, .78); s.bezierCurveTo(-.5, .92, -.6, .94, -.72, .95);
    const g = new THREE.ExtrudeGeometry(s, { depth: .5, bevelEnabled: true, bevelThickness: .07, bevelSize: .05, bevelSegments: 4, curveSegments: 20 }); g.translate(0, 0, -.25); K.red(g);
    for (const z of [.25, -.25]) { K.gold(tube([V(-.9, .06, z), V(-.3, .04, z), V(.5, .04, z), V(.95, .1, z), V(1.12, .3, z), V(.98, .42, z), V(.88, .34, z)], .034, .028, 40)); for (const x of [-.45, .35]) K.gold(tube([V(x, .05, z), V(x, .16, z), V(x + .02, .27, z)], .024, .024, 6)); }
    const R = '#d93a4a', W = '#fffaf4', S = '#f4c6a8';
    K.body(sculpt([ell(V(-.02, .74), [.24, .27, .23], R, { k: .08 }), rc(V(.04, .86, .16), V(.32, .74, .14), .085, .065, R, { k: .05 }), rc(V(.32, .74, .14), V(.36, .74, .14), .06, .055, W, { k: .02 }), ell(V(.05, 1.07), [.14, .14, .14], S, { k: .03 }), ell(V(.13, .97), [.13, .15, .14], W, { k: .04 }), rc(V(.02, 1.17, -.1), V(.02, 1.17, .1), .065, .065, W, { k: .04 }), rc(V(.0, 1.19), V(-.16, 1.37), .13, .05, R, { k: .05 }), rc(V(-.16, 1.37), V(-.32, 1.29), .05, .03, R, { k: .04 }), ell(V(-.35, 1.27), [.065, .065, .065], W, { k: .01 }),
      ell(V(-.52, .92), [.25, .28, .22], '#b98f63', { k: .05 }), ell(V(-.6, 1.17), [.1, .09, .1], '#c9a377', { k: .06 })], .022));
    K.eye(V(.175, 1.09, .06), .018);
  },
};
export const CREATURES = {
  squirrel, fox, reindeer, bluebird, robin, owl, hummingbird,
  'butterfly-amber': bf({ body: '#6b4a3c', wing: '#ffa94d', in: '#ffd59a', edge: '#b4532a', spot: '#fff2d8' }),
  'butterfly-violet': bf({ body: '#4b4470', wing: '#a78bfa', in: '#dccfff', edge: '#6246b8', spot: '#fdf4ff' }),
  moth: bf({ body: '#b8a894', wing: '#f1e6d4', in: '#fffaf0', edge: '#c9b498', spot: '#d9b98a' }, 12),
  sleigh,
};
