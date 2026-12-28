/* UI: the garden's wind, the ONE source of sway. No DOM.
   wind(x, t) → bend, no unit. 0 is upright; ±0.1–0.3 is the air's own idle
   movement, enough to see (it was half that, and the garden looked frozen
   between gusts: maintainer, 2026-12-23); ±1 is a strong gust; two stacked can reach about 1.6. x in scene px, t in seconds.
   For a given seed it is a pure function of (x, t), so plants and
   creatures always move in the same air. */
import { split, between } from './rng.js';

const hash = (n, seed) => { let h = Math.imul(n | 0, 0x27d4eb2d) ^ seed; h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
// value noise 0..1; hashed rather than looped, so it never repeats
const noise = (x, seed) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u; };

// A stem as a damped spring: its answer to a push that starts at u = 0. Because
// a gust is (push on) minus (push off), the overshoot on settling is real spring
// behaviour, not a keyframe.
const spring = (u, w, d) => (u <= 0 ? 0 : 1 - Math.exp(-d * u) * (Math.cos(w * u) + (d / w) * Math.sin(w * u)));

/* How long until the next gust. Three habits mixed: a second gust on the heels of
   the last, the ordinary one, and a long lull. A single uniform or exponential
   gap was tried on paper: its gaps bunch round the mean and read as a timer. */
export function nextGap(rng) {
  const k = rng();
  if (k < .24) return between(rng, 2.5, 8);
  if (k < .76) { const n = Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng()); return Math.min(170, Math.max(9, 42 * Math.exp(.62 * n))); }
  return between(rng, 110, 330);
}

// gusts: true for wind that only comes in gusts, the air quite still between
// them, each over one stretch of the ground and passing some plants by (Today
// and the Garden page: maintainer, 2026-12-28). There wind() takes who, a plant's number,
// and is exactly 0 when nothing blows, so a painter can do less.
const SETTLED = 6; // s after a gust has passed: too little left to see
export function createWind({ rng, width = 1000, still = false, gusts: only = false }) {
  const r = split(rng), seed = Math.floor(rng() * 4294967296);
  const W = typeof width === 'function' ? width : () => width;
  const gusts = [], nudges = [];
  let next = between(r, 4, 30), dir = r() < .5 ? -1 : 1;
  const grow = (t) => {
    while (next <= t) {
      if (r() < .28) dir = -dir; // there is a prevailing side, and it changes its mind
      const strength = .28 + .72 * Math.pow(r(), 1.7); // most are mild, a few are proper
      gusts.push({
        t0: next, dir, strength,
        len: between(r, .7, 3.6),
        speed: between(r, 170, 330) * (.8 + .5 * strength),
        w: between(r, 2.3, 3.4), // rad/s: how springy the stems feel in this one
        ...(only && { middle: r(), reach: between(r, .22, .6), some: between(r, .4, .85), own: Math.floor(r() * 1e6) }),
      });
      next += nextGap(r);
    }
    while (gusts.length > 12) gusts.shift(); // long settled: a day left open mustn't pile them up
  };
  function wind(x, t, who = 0) {
    if (still) return 0;
    grow(t);
    // idle air: two unrelated slow swings, whose size itself wanders over minutes
    const calm = noise(t / 47, seed), amp = .1 + .2 * calm * calm;
    const own = Math.sin(x * .0131 + 4.7) * 2.2; // neighbours nearly in step, far plants not
    let v = only ? 0 : amp * (Math.sin(t * .83 + own) * .65 + (noise(t * .55 + x * .004, seed ^ 77) - .5) * 1.5);
    for (let i = gusts.length - 1; i >= 0; i--) {
      const g = gusts[i], age = t - g.t0;
      if (age > 40) break; // long settled, and so is everything before it
      const u = age - (g.dir > 0 ? x : W() - x) / g.speed;
      if (u <= 0) continue;
      let k = 1;
      if (only) {
        const off = Math.abs(x / W() - g.middle) / g.reach;
        if (off >= 1 || u > g.len + SETTLED || hash(who, g.own) > g.some) continue;
        k = Math.min(1, (1 - off) * 2.5) * (.6 + .4 * hash(who, g.own + 1));
      }
      const w = g.w * (1 + .13 * Math.sin(x * .071)); // each stem has its own stiffness
      const push = spring(u, w, 1.25) - spring(u - g.len, w, 1.05);
      v += k * g.dir * g.strength * push * (1 + .16 * (noise(t * 2.1 + x * .01, seed ^ 191) - .5) * 2);
    }
    for (const n of nudges) {
      const u = t - n.t0; if (u <= 0 || u > 6) continue;
      const dx = (x - n.x) / n.reach; if (dx * dx > 6) continue;
      v += n.strength * Math.exp(-dx * dx) * Math.exp(-1.9 * u) * Math.sin(5.2 * u);
    }
    return v;
  }
  return {
    wind,
    /** A creature landing or taking off rocks its own plant, through the same wind. */
    nudge(x, t, strength = .3, reach = 16) { if (still) return; nudges.push({ x, t0: t, strength, reach }); if (nudges.length > 8) nudges.shift(); },
  };
}
