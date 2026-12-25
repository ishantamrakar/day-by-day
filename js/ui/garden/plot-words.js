// UI: what the Garden page says about a plot. No DOM.
//
// One calm line each. A neglected plot is told how it comes back, never how
// long it was left (CLAUDE.md § Philosophy & Tone).

import { SIZES, speciesInfo, freeSpot, layoutPlot } from '../../core/garden.js';
import { formatHours } from '../../core/format.js';
import { grownBy } from './showcase.js';

export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fed = plot => plot.nursery && SIZES.some(s => plot.nursery[s].days > 0);
// Plants stand on a grid, and a full plot drew as rows of crops. Each stands
// a little off its point, always the same way (from its id). Drawing only.
const OFF = .028;
function off(p) {
  let h = 7;
  for (const c of p.id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0;
  return { x: p.pos.x + ((h % 97) / 48 - 1) * OFF, y: p.pos.y + ((h % 89) / 44 - 1) * OFF };
}
const Z = { small: 0, shrub: 1, tree: 2 };

export function plotLine(plot) {
  const { plants } = plot;
  if (plants.some(p => p.status === 'withered')) return 'Withered. Any time brings it back';
  if (plants.some(p => p.status === 'wilting')) return 'Thirsty. Any time brings it back';
  if (plants.length) return count(plants.length, 'plant');
  if (fed(plot)) return 'A seedling, growing';
  if (plot.nursery) return 'A seed, waiting for its first hour';
  return 'Open ground';
}

// What's drawn on a plot, back to front: its plants where the user has them,
// any replanted seedling, and one sprout for what's growing now.
export function plotItems(plot) {
  const placed = layoutPlot(plot);
  const items = placed.map(p => (p.seedling
    ? { key: p.days > 0 ? 'seedling' : 'seed', species: null, z: 0, sprout: true, grow: grownBy(p), ...off(p) }
    : { id: p.id, key: `${p.species}-${Z[p.size]}${p.status === 'healthy' ? '' : `-${p.status}`}`, species: p.species, z: Z[p.size], sprout: false, ...off(p) }));
  // The spot the next plant would take, so it grows up where it stood.
  const spot = plot.nursery && freeSpot('small', placed);
  if (spot) items.push({ key: fed(plot) ? 'seedling' : 'seed', species: null, z: 0, sprout: true, grow: grownBy(plot.nursery.small), x: spot.x, y: spot.y });
  return items.sort((a, b) => a.y - b.y);
}

const LABEL = { small: 'Small', shrub: 'Shrub', tree: 'Tree' };

// The three plants growing in a plot at once:
// [{ size, label, species, done (0–1), amount, note }], or [] when none are.
export function growingRows(plot) {
  if (!plot.nursery) return [];
  return SIZES.map(size => {
    const n = plot.nursery[size], info = speciesInfo(n.leaning);
    const wait = n.needSpanDays - n.spanDays, settling = n.hours >= n.needHours && n.days >= n.needDays && wait > 0;
    let note = 'Starts with the first hour';
    // The one rule the two numbers can't show: a tree also takes its time.
    if (settling) note = `It has its hours. It needs ${count(wait, 'more day')} to settle`;
    else if (info) note = `Leaning towards ${info.name}: ${info.pattern.charAt(0).toLowerCase()}${info.pattern.slice(1)}`;
    return {
      size, label: LABEL[size], species: n.leaning, note,
      done: Math.min(1, n.hours / n.needHours, n.days / n.needDays, n.needSpanDays ? n.spanDays / n.needSpanDays : 1),
      // Never past what's asked: "111h of 60h" reads as a mistake.
      amount: settling ? 'Nearly grown' : `${formatHours(Math.min(n.hours, n.needHours), '0h')} of ${n.needHours}h, ${Math.min(n.days, n.needDays)} of ${n.needDays} days`,
    };
  });
}

const nameOf = p => `${p.size === 'small' ? 'small ' : ''}${speciesInfo(p.species).name}${p.size === 'small' ? '' : ` ${p.size}`}`;

// What a session did for its area's garden, in one line for the wrap-up, or
// '' when it did nothing. before, after: the area's plot without and with it.
// The rarest news wins: something finished, then something revived, then the
// seedling that every session grows.
export function growthLine(before, after, areaName) {
  if (!after) return '';
  const had = new Set(before ? before.plants.map(p => p.id) : []);
  const done = after.plants.filter(p => !had.has(p.id)).sort((a, b) => Z[b.size] - Z[a.size])[0];
  if (done) return `Your ${nameOf(done)} is fully grown.`;
  const poorly = plot => plot.plants.some(p => p.status !== 'healthy');
  if (before && poorly(before) && !poorly(after)) return `Your ${areaName} plants are well again.`;
  const now = after.nursery && after.nursery.small, was = before && before.nursery ? before.nursery.small : { hours: 0, days: 0 };
  if (!now || now.hours <= was.hours) return '';
  if (!was.days) return 'Your seed is a seedling now.';
  // One day says little about how you work: the lean waits for a second.
  return `Your seedling grew.${now.days > 1 && now.leaning ? ` It's leaning towards ${speciesInfo(now.leaning).name}.` : ''}`;
}
