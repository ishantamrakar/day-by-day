// UI: which of an area's plants a small scene shows. No DOM.
//
// A plot can hold dozens; the top of Today has room for a handful per area.
// The biggest come first, because a tree is months of work and must never be
// left out for a sprig. Among equals, a kind not shown yet goes before a second
// of the same, then the one planted first, so the scene is varied and stays
// the same from day to day. One place is always kept for
// what's growing now: that is the part today's hours change.

const SIZE = { small: 0, shrub: 1, tree: 2 };

// plot: one of computeGarden's plots (or undefined for an area without one).
// → [{ key (a sprite in art/flora), species, z (0 small … 2 tree), sprout,
//      grow (a sprout's, 0–1: grownBy) }]
export function showcase(plot, max) {
  if (max <= 0) return [];
  const sprout = growing(plot);
  const plants = varied([...((plot && plot.plants) || [])]
    .sort((x, y) => (x.plantedOn < y.plantedOn ? -1 : x.plantedOn > y.plantedOn ? 1 : 0)))
    .slice(0, max - (sprout ? 1 : 0))
    .map(p => ({
      key: `${p.species}-${SIZE[p.size]}${p.status === 'healthy' ? '' : `-${p.status}`}`,
      species: p.species, z: SIZE[p.size], sprout: false,
    }));
  return sprout ? [...plants, sprout] : plants;
}

// Biggest first; within a size, every species' first plant, then the seconds…
// The input is oldest first, and sort is stable, so age settles the rest.
function varied(plants) {
  const seen = {};
  return plants
    .map(p => {
      const kind = `${p.species}|${p.size}`;
      seen[kind] = (seen[kind] || 0) + 1;
      return { p, nth: seen[kind] };
    })
    .sort((a, b) => SIZE[b.p.size] - SIZE[a.p.size] || a.nth - b.nth)
    .map(x => x.p);
}

// How far a nursery plant or a replanted seedling is, 0 to 1. Hours and days
// count half each, so a second session in a day still shows.
export const grownBy = n => Math.round(50 * (Math.min(1, n.hours / n.needHours) + Math.min(1, n.days / n.needDays))) / 100;

// How much larger than a new one a sprout is drawn: it ends about as tall as
// the small plant it turns into, so every session shows (maintainer,
// 2026-12-25) and the change of shape is no jump.
export const sproutScale = item => 1 + .5 * (item.grow || 0);

// A seed until the first hours reach it, then a seedling: so the first time
// logged to an area shows at once.
function growing(plot) {
  if (!plot) return null;
  const fed = plot.seedlings.some(s => s.days > 0) || (plot.nursery && plot.nursery.small.days > 0);
  if (!fed && !plot.seedlings.length && !plot.nursery) return null;
  const grow = Math.max(0, ...plot.seedlings.map(grownBy), plot.nursery ? grownBy(plot.nursery.small) : 0);
  return { key: fed ? 'seedling' : 'seed', species: null, z: 0, sprout: true, grow };
}
