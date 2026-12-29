// Moving about the meadow by hand, as on a map (maintainer, 2026-12-28): the
// ground you touch stays under your finger and stops when you let go, two
// fingers pinch, and with one finger you double tap, hold and slide: down
// to come nearer, up to step back. A double tap alone comes a step nearer.
//
// Only the sums: no DOM, no clock of its own. The page passes in pointers and
// asks step() each frame where to stand. The first trial moved by a guessed
// speed, and the land leapt about; always go through the ground (zAt, s).
// Nothing glides on or trails behind the finger either: tried, and it felt
// stretchy (maintainer, 2026-12-28). Only a double tap's step is eased.

const TAP = 250, AGAIN = 320, SLOP = 10, NEAR = 44; // ms, ms, px, px
const SETTLE = 130;  // ms: a double tap's step
const SPARE = .6;                 // trees you can look past the outermost area
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// far, near: the cameras all the way out and all the way in. still: a step is a jump.
export function createHands({ view, far, near, still = false }) {
  const { W, H, horizon, reach, spots } = view;
  const ratio = near.dist / far.dist, deepest = Math.max(far.frontZ, ...spots.map(s => s.z));
  const want = { x: far.x, u: 0, z: far.frontZ }, at = { ...want }; // u: 0 all out, 1 all in
  const camOf = p => view.camera(p.x, far.dist * ratio ** p.u, p.z, far.foot);
  // Far rows are many trees to the pixel, so a finger up there holds the
  // ground a little below it, or a small drag would cross the whole meadow.
  const row = y => clamp(y, horizon + (H - horizon) * .3, H);
  const fingers = new Map();
  let easing = false, lastTap = null, slide = null, gap = 0;

  function keep() {
    want.u = clamp(want.u, 0, 1);
    const side = SPARE + reach * want.u;
    want.x = clamp(want.x, -side, side);
    want.z = clamp(want.z, far.frontZ, far.frontZ + (deepest - far.frontZ) * want.u);
  }
  function pan(x0, y0, x1, y1) {
    const c = camOf(want), z = c.zAt(row(y0));
    want.x -= (x1 - x0) / c.s(z);
    want.z += z - c.zAt(row(y1));
    keep();
  }
  // The ground at (x, y) stays there.
  function zoom(du, x, y) {
    const c = camOf(want), z = c.zAt(row(y)), wx = c.xAt(x, z);
    want.u = clamp(want.u + du, 0, 1);
    want.z += z - camOf(want).zAt(row(y));
    keep();
    want.x += wx - camOf(want).xAt(x, z);
    keep();
  }
  const middle = () => { const [a, b] = [...fingers.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)]; };

  function down(id, x, y, t) {
    Object.assign(want, at); // a touch stops it where it is
    fingers.set(id, { x, y, x0: x, y0: y, t, moved: false });
    slide = fingers.size === 1 && lastTap && t - lastTap.t < AGAIN && Math.hypot(x - lastTap.x, y - lastTap.y) < NEAR ? { x, y } : null;
    lastTap = null;
    gap = fingers.size === 2 ? middle()[2] : 0;
  }
  function move(id, x, y) {
    const f = fingers.get(id);
    if (!f) return;
    const before = fingers.size === 2 ? middle() : null, { x: px, y: py } = f;
    if (!f.moved) {
      if (Math.hypot(x - f.x0, y - f.y0) < SLOP && fingers.size === 1) return;
      f.moved = true;
      if (fingers.size === 1) { f.x = x; f.y = y; return; } // from here, so it doesn't leap the slop
    }
    f.x = x;
    f.y = y;
    easing = false;
    if (before) {
      const [mx, my, d] = middle();
      pan(before[0], before[1], mx, my);
      if (gap > 20 && d > 20) zoom(Math.log(d / gap) / -Math.log(ratio), mx, my);
      gap = d;
    } else if (slide) zoom((y - py) / (H * .4), slide.x, slide.y);
    else pan(px, py, x, y);
  }
  // → { x, y } for a plain tap (the page's to act on), else null.
  function up(id, t, cancelled = false) {
    const f = fingers.get(id);
    if (!f) return null;
    fingers.delete(id);
    gap = 0;
    let tapped = null;
    if (cancelled) slide = null;
    else if (!f.moved && !fingers.size && t - f.t < TAP) {
      if (slide) { easing = !still; zoom(.4, f.x, f.y); } else { lastTap = { x: f.x, y: f.y, t }; tapped = { x: f.x, y: f.y }; }
    }
    if (!fingers.size) slide = null;
    // The finger left after a pinch pans from where it is.
    fingers.forEach(g => { g.moved = true; });
    return tapped;
  }
  function wheel(dx, dy, x, y, zooming) {
    easing = false;
    if (zooming) zoom(-dy * .006, x, y); else pan(x, H * .75, x - dx, H * .75 - dy);
  }

  // Asked for by a button, a key or the page, so eased: a step nearer (> 0) or
  // back, a step to the side, or to a place: { x, z, u }, whichever are given.
  function nearer(du) { easing = !still; zoom(du, W / 2, H * .68); }
  function slideBy(dx, dy) { easing = !still; pan(W / 2, H * .7, W / 2 - dx, H * .7 - dy); }
  function look(to, eased = true) {
    easing = eased && !still;
    Object.assign(want, to);
    keep();
    if (!eased) Object.assign(at, want);
  }

  // Where to stand now, or null when nothing has moved. dt: ms since the last.
  function step(dt) {
    const d = Math.abs(want.x - at.x) + Math.abs(want.u - at.u) + Math.abs(want.z - at.z);
    if (!d) return null;
    const k = !easing || d < .0008 ? 1 : 1 - Math.exp(-clamp(dt, 0, 50) / SETTLE);
    for (const i of ['x', 'u', 'z']) at[i] = k === 1 ? want[i] : at[i] + (want[i] - at[i]) * k;
    return camOf(at);
  }
  return { down, move, up, wheel, nearer, slideBy, look, step, camera: () => camOf(at), zoomed: () => want.u, held: () => fingers.size > 0, moved: () => [...fingers.values()].some(f => f.moved) };
}
