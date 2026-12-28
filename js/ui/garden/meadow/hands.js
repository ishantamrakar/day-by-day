// Moving about the meadow by hand, as on a map (maintainer, 2026-12-28): the
// ground you touch stays under your finger, a flick glides on and dies away,
// two fingers pinch, and with one finger you double tap, hold and slide: down
// to come nearer, up to step back. A double tap alone comes a step nearer.
//
// Only the sums: no DOM, no clock of its own. The page passes in pointers and
// asks step() each frame where to stand. The first trial moved by a guessed
// speed, and the land leapt about; always go through the ground (zAt, s).

const TAP = 250, AGAIN = 320, SLOP = 10, NEAR = 44; // ms, ms, px, px
const FOLLOW = 55, SETTLE = 130; // ms: how closely it follows a finger, and a tap or the wheel
const GLIDE = 280, FASTEST = 1.6; // ms a flick lasts, about; px per ms
const SPARE = .6;                 // trees you can look past the outermost area
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// far, near: the cameras all the way out and all the way in. still: no glides.
export function createHands({ view, far, near, still = false }) {
  const { W, H, horizon, reach, spots } = view;
  const ratio = near.dist / far.dist, deepest = Math.max(far.frontZ, ...spots.map(s => s.z));
  const want = { x: far.x, u: 0, z: far.frontZ }, at = { ...want }; // u: 0 all out, 1 all in
  const camOf = p => view.camera(p.x, far.dist * ratio ** p.u, p.z, far.foot);
  // Far rows are many trees to the pixel, so a finger up there holds the
  // ground a little below it, or a small drag would cross the whole meadow.
  const row = y => clamp(y, horizon + (H - horizon) * .3, H);
  const fingers = new Map();
  let ease = SETTLE, glide = null, lastTap = null, slide = null, gap = 0, trail = [];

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
    glide = null;
    Object.assign(want, at); // a touch stops it where it is
    fingers.set(id, { x, y, x0: x, y0: y, t, moved: false });
    trail = [];
    slide = fingers.size === 1 && lastTap && t - lastTap.t < AGAIN && Math.hypot(x - lastTap.x, y - lastTap.y) < NEAR ? { x, y } : null;
    lastTap = null;
    gap = fingers.size === 2 ? middle()[2] : 0;
  }
  function move(id, x, y, t) {
    const f = fingers.get(id);
    if (!f) return;
    const before = fingers.size === 2 ? middle() : null, { x: px, y: py } = f;
    if (!f.moved) {
      if (Math.hypot(x - f.x0, y - f.y0) < SLOP && fingers.size === 1) return;
      f.moved = true;
      if (fingers.size === 1) { f.x = x; f.y = y; trail = [{ x, y, t }]; return; } // from here, so it doesn't leap the slop
    }
    f.x = x;
    f.y = y;
    ease = FOLLOW;
    if (before) {
      const [mx, my, d] = middle();
      pan(before[0], before[1], mx, my);
      if (gap > 20 && d > 20) zoom(Math.log(d / gap) / -Math.log(ratio), mx, my);
      gap = d;
    } else if (slide) zoom((y - py) / (H * .4), slide.x, slide.y);
    else {
      pan(px, py, x, y);
      trail.push({ x, y, t });
      trail = trail.filter(p => t - p.t < 90);
    }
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
      if (slide) { ease = SETTLE; zoom(.4, f.x, f.y); } else { lastTap = { x: f.x, y: f.y, t }; tapped = { x: f.x, y: f.y }; }
    } else if (f.moved && !slide && !fingers.size && !still && trail.length > 1 && t - trail.at(-1).t < 50) {
      const a = trail[0], b = trail.at(-1), dt = Math.max(16, b.t - a.t), v = [(b.x - a.x) / dt, (b.y - a.y) / dt], fast = Math.hypot(...v), k = Math.min(1, FASTEST / (fast || 1));
      if (fast > .08) glide = { x: b.x, y: b.y, vx: v[0] * k, vy: v[1] * k };
    }
    if (!fingers.size) slide = null;
    // The finger left after a pinch pans from where it is.
    fingers.forEach(g => { g.moved = true; });
    trail = [];
    return tapped;
  }
  function wheel(dx, dy, x, y, zooming) {
    glide = null;
    ease = SETTLE;
    if (zooming) zoom(-dy * .006, x, y); else pan(x, H * .75, x - dx, H * .75 - dy);
  }

  // Where to stand now, or null when nothing has moved. dt: ms since the last.
  function step(dt) {
    dt = clamp(dt, 0, 50);
    if (glide) {
      const k = Math.exp(-dt / GLIDE), go = GLIDE * (1 - k);
      pan(glide.x, glide.y, glide.x + glide.vx * go, glide.y + glide.vy * go);
      glide.vx *= k;
      glide.vy *= k;
      if (Math.hypot(glide.vx, glide.vy) < .012) glide = null;
    }
    const d = Math.abs(want.x - at.x) + Math.abs(want.u - at.u) + Math.abs(want.z - at.z);
    if (!d) return null;
    const k = still || d < .0008 ? 1 : 1 - Math.exp(-dt / ease);
    for (const i of ['x', 'u', 'z']) at[i] = k === 1 ? want[i] : at[i] + (want[i] - at[i]) * k;
    return camOf(at);
  }
  return { down, move, up, wheel, step, camera: () => camOf(at), zoomed: () => at.u, held: () => fingers.size > 0 };
}
