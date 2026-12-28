// UI: the lie of the Garden page's land: where the areas are, where the stream
// runs, and the camera that looks over it. No DOM; pure and the same each time.
//
// The world is measured in trees: 1 is about a tall tree. x runs across, z away
// from you. The camera only slides and stands nearer or further; it never
// turns, so every row of the screen is one z at one scale. The painter leans on
// that (ground.js): it's why the ground is cheap.

import { stream, between } from '../rng.js';
import { smooth } from '../clearing.js';

export const PATCH = 1.02;       // half an area's patch, across
export const FLAT = .84;         // …and its depth, against that
const GAP = 2.45, ROW = 1.8;     // between patches: across, and row to row
const PHONE_GAP = 1.95;
const HILL = 3.4;                // open meadow behind the last row
export const NEAREST = -3.4;     // the land goes on this far towards you

// Where each area lies, in the order they were made: the middle of the front
// row first, then outward and back. Never a line, and about the shape of the
// screen for any number. Adding one moves nobody (maintainer, 2026-12-28).
export function areaSpots(n, phone = false) {
  const all = [];
  for (let r = 0; r < 14; r++) {
    for (let c = -7; c <= 7; c++) {
      const x = phone ? (r % 2 ? c + .22 : c + .5) * PHONE_GAP : (r % 2 ? c : c + .5) * GAP;
      if (phone && Math.abs(x) >= 1.7 + r * .75) continue;
      all.push({ r, x, cost: phone ? (x / 1.5) ** 2 / (1 + .32 * r) ** 2 + r * .85 : (x / 2) ** 2 / (1 + .6 * r) ** 2 + r });
    }
  }
  all.sort((a, b) => a.cost - b.cost || a.x - b.x);
  return all.slice(0, n).map((p, i) => {
    const q = stream(i * 71 + 9), loose = phone ? .12 : .2;
    return { row: p.r, x: p.x + between(q, -loose, loose), z: p.r * ROW + between(q, -.2, .2), size: phone ? between(q, .92, 1.02) : between(q, .94, 1.1) };
  });
}
export const rowEnd = r => r * ROW + ROW * .55;

// The stream's middle at a depth: it wanders between the patches of each row.
export const brook = z => GAP * .25 - Math.cos(Math.PI * z / ROW) * GAP * .25 + .1 * Math.sin(z * 2.3 + 1);

// ── soft noise, for uneven edges and rolling ground ──
const N = 256, table = new Float32Array(N * N);
{ const q = stream(4); for (let i = 0; i < table.length; i++) table[i] = q(); }
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = i & 255, b = (i + 1) & 255, c = (j & 255) * N, d = ((j + 1) & 255) * N;
  return (table[c + a] * (1 - u) + table[c + b] * u) * (1 - v) + (table[d + a] * (1 - u) + table[d + b] * u) * v;
}
export const rolling = (x, y) => noise(x, y) * .6 + noise(x * 2.1 + 9, y * 2.1 + 4) * .28 + noise(x * 4.7 + 3, y * 4.7 + 8) * .12;

// How much of the ground at (x, z) is area i's: 1 inside, 0 outside, with an
// uneven edge.
export function share(spot, i, x, z, solid, end) {
  const dx = x - spot.x, dz = (z - spot.z) / FLAT, r = PATCH * 1.2 * spot.size;
  if (Math.abs(dx) > r * 1.45 || Math.abs(dz) > r * 1.45) return 0;
  return 1 - smooth(solid, end, Math.hypot(dx, dz) / (r * (.72 + .56 * noise(x * 1.5 + i * 7, z * 1.5))));
}

// ── the camera ──
// dist: how far behind frontZ, the nearest ground on the screen, you stand.
// The hill's crest always comes at `horizon`: near or far, the meadow fills the
// screen from there to the bottom edge.
export function makeView({ W, H, spots, phone }) {
  const F = phone ? 700 : 1350, horizon = H * (phone ? .31 : .29), mid = W / 2 + (phone ? 0 : 26);
  const crest = Math.max(0, ...spots.map(s => s.z)) + HILL, front = -PATCH * 1.12 - (phone ? .2 : 0);
  const reach = Math.max(0, ...spots.map(s => Math.abs(s.x)));

  function camera(x, dist, frontZ = front, foot = phone ? 92 : 0) {
    const cz = frontZ - dist, near = F / (dist - .02), far = F / (crest - cz), B = H - foot, k = (B - horizon) / (near - far), y0 = B - k * near;
    return {
      x, dist, frontZ, foot, cz,
      s: z => F / (z - cz),                          // px per tree
      X: (wx, z) => mid + (wx - x) * F / (z - cz),
      Y: z => y0 + k * F / (z - cz),
      zAt: y => cz + F * k / Math.max(1e-6, y - y0), // the ground under a row of the screen
      xAt: (px, z) => x + (px - mid) * (z - cz) / F,
    };
  }
  // As near as you can stand with every patch inside the sides.
  function fit() {
    for (let d = 3; d < 80; d += .1) {
      const c = camera(0, d);
      if (spots.every(s => Math.abs(c.X(s.x, s.z) - mid) + PATCH * (phone ? 1.1 : 1.24) * c.s(s.z) < W / 2 - (phone ? 2 : 26))) return c;
    }
    return camera(0, 80);
  }
  return { W, H, F, spots, horizon, crest, front, reach, mid, camera, fit };
}
