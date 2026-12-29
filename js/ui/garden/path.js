// UI: how a creature gets from one place to another: a line that bends, and a
// speed that swells and dies away. Numbers only, no DOM: life.js gives it the
// ground, visitors.js says where to.
//
// A place is { x, v }: across the scene in px, and how near you (clearing.js
// `land`). Lengths and speeds are in px of the nearest ground, so somebody far
// off crosses fewer px of screen in the same time, as it would.

const { min, max, abs, sin, hypot, PI } = Math;
export const ease = t => t * t * (3 - 2 * t);

// The part of the way done at `k` (0..1) of the time, starting softly over the
// first `up` of it and stopping softly over the last `down`. 0 for either: it
// is already going, or never stops.
export function coast(k, up, down) {
  const ramp = u => u * u * u - u * u * u * u / 2; // ease(), integrated
  const all = 1 - up / 2 - down / 2;
  if (k < up) return up * ramp(k / up) / all;
  if (k > 1 - down) return 1 - down * ramp((1 - k) / down) / all;
  return (k - up / 2) / all;
}

// How long `length` takes at `speed`, taking `up` and `down` seconds to get
// going and to stop. A short way never gets up to speed.
export function timing(length, speed, up, down) {
  const half = (up + down) / 2, top = half && length < speed * half ? length / half : speed;
  const secs = length / top + half;
  return { secs, up: up / secs, down: down / secs };
}

const SAMPLES = 48;

// The way over the ground from one place to another. It sets off level, turns
// away or towards you, and arrives level: these are pictures seen from the
// side, and only a gentle slope looks walked. banks(v) → the water's edges, or
// null; side: which bank it keeps to (-1 left, 1 right, 0 through); room: how
// clear of the water; bow: how far it swings out, in depth.
export function groundPath({ from, to, at, banks, side = 0, room = 0, bow = 0, near = Infinity, far = -Infinity }) {
  const dir = to.x >= from.x ? 1 : -1, pts = [];
  const lo = min(far, from.v, to.v), hi = max(near, from.v, to.v);
  for (let i = 0; i <= SAMPLES; i++) {
    const u = i / SAMPLES, v = min(hi, max(lo, from.v + (to.v - from.v) * ease(u) + bow * sin(PI * u) ** 2));
    let x = from.x + (to.x - from.x) * u;
    if (side && i && i < SAMPLES) {
      const w = banks(v), clear = room * at(v, x).k;
      x = side < 0 ? min(x, w.left - clear) : max(x, w.right + clear);
    }
    pts.push({ x, v });
  }
  // Following a bank must not send it backwards, nor put a corner in its way:
  // evened out in that order, as evening out keeps it going forwards.
  if (side) {
    for (let i = 1; i < SAMPLES; i++) pts[i].x = dir > 0 ? min(to.x, max(pts[i].x, pts[i - 1].x)) : max(to.x, min(pts[i].x, pts[i - 1].x));
    for (let n = 0; n < 40; n++) for (let i = 1; i < SAMPLES; i++) pts[i].x = (pts[i - 1].x + 2 * pts[i].x + pts[i + 1].x) / 4;
  }
  let length = 0, was = at(pts[0].v, pts[0].x);
  pts[0].d = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i], q = pts[i - 1], now = at(p.v, p.x);
    length += hypot(p.x - q.x, now.y - was.y) / ((now.k + was.k) / 2);
    p.d = length;
    was = now;
  }
  return { dir, length, at: d => along(pts, d) };
}

function along(pts, d) {
  let a = 0, b = pts.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (pts[m].d <= d) a = m; else b = m; }
  const p = pts[a], q = pts[b], u = q.d > p.d ? min(1, max(0, (d - p.d) / (q.d - p.d))) : 1;
  return { x: p.x + (q.x - p.x) * u, v: p.v + (q.v - p.v) * u };
}

// Too steep a way for a picture seen from the side: it takes a wider turn, by
// way of one more place. wide(x) keeps that place on the scene and dry.
export const SLOPE = .42;
export function withTurns(from, to, at, wide, out) {
  const rise = abs(at(to.v, to.x).y - at(from.v, from.x).y), run = abs(to.x - from.x);
  if (rise <= SLOPE * run + 1) return [to];
  const v = (from.v + to.v) / 2, mid = (from.x + to.x) / 2 + out * (rise / SLOPE) / 2;
  return [{ x: wide(mid, v), v }, to];
}

// Through the air, from a point to one that may move (a branch in the wind).
// p: { x, y, v }. c1 and c2 pull it, as in any Bézier curve.
export function airPath(p0, c1, c2, goal) {
  const g = { ...goal() }, pts = [];
  const curve = u => {
    const w = 1 - u, a = w * w * w, b = 3 * w * w * u, c = 3 * w * u * u, d = u * u * u;
    return { x: a * p0.x + b * c1.x + c * c2.x + d * g.x, y: a * p0.y + b * c1.y + c * c2.y + d * g.y };
  };
  let length = 0, was = curve(0), heading = null, bend = 0;
  pts.push({ x: 0, v: 0, d: 0 });
  for (let i = 1; i <= SAMPLES; i++) {
    const p = curve(i / SAMPLES);
    const step = hypot(p.x - was.x, p.y - was.y), h = Math.atan2(p.y - was.y, p.x - was.x);
    // At its ends it is slow enough for any bend.
    if (heading !== null && i > SAMPLES * .08 && i < SAMPLES * .92) bend = max(bend, abs(Math.atan2(sin(h - heading), Math.cos(h - heading))) / max(.01, step));
    heading = h;
    length += step;
    pts.push({ x: i / SAMPLES, v: 0, d: length });
    was = p;
  }
  return {
    length,
    bend, // its sharpest, in radians per px
    at(d) {
      const u = along(pts, d).x, p = curve(u), now = goal(), k = u * u * u;
      return { x: p.x + (now.x - g.x) * k, y: p.y + (now.y - g.y) * k, v: p0.v + (now.v - p0.v) * ease(u) };
    },
  };
}
