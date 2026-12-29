// UI: small seedable random streams for the garden (mulberry32).
//
// Each part of the scene gets a stream of its own, so adding one thing can
// never change another, and a garden redrawn looks the same as before.

export function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const split = (rng) => stream(Math.floor(rng() * 4294967296));
export const between = (rng, a, b) => a + (b - a) * rng();
