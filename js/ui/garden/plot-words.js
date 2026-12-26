// UI: what the Garden page says about a plot. No DOM.
//
// One calm line each. A neglected plot is told how it comes back, never how
// long it was left (CLAUDE.md § Philosophy & Tone).

import { SIZES, SPECIES, replantCost, speciesInfo, freeSpot, layoutPlot } from '../../core/garden.js';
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
  if (fed(plot) || plot.seedlings.length) return 'A seedling, growing';
  if (plot.nursery) return 'A seed, waiting for its first hour';
  return 'Open ground';
}

// What's drawn on a plot, back to front: its plants where the user has them,
// any replanted seedling, and one sprout for what's growing now.
export function plotItems(plot) {
  const placed = layoutPlot(plot);
  const items = placed.map(p => (p.seedling
    ? { id: p.id, key: p.days > 0 ? 'seedling' : 'seed', species: null, z: 0, sprout: true, grow: grownBy(p), ...off(p) }
    : { id: p.id, key: `${p.species}-${Z[p.size]}${p.status === 'healthy' ? '' : `-${p.status}`}`, species: p.species, z: Z[p.size], sprout: false, ...off(p) }));
  // The spot the next plant would take, so it grows up where it stood.
  const spot = plot.nursery && freeSpot('small', placed);
  if (spot) items.push({ key: fed(plot) ? 'seedling' : 'seed', species: null, z: 0, sprout: true, grow: grownBy(plot.nursery.small), x: spot.x, y: spot.y });
  return items.sort((a, b) => a.y - b.y);
}

const LABEL = { small: 'Small', shrub: 'Shrub', tree: 'Tree' };

// What is growing in a plot: any kind brought back, then its own three at once:
// [{ size, label, species, done (0–1), amount, note, back }], or [] when none are.
export function growingRows(plot) {
  const progress = n => `${formatHours(Math.min(n.hours, n.needHours), '0h')} of ${n.needHours}h, ${Math.min(n.days, n.needDays)} of ${n.needDays} days`;
  const back = plot.seedlings.map(s => ({
    size: 'small', label: speciesInfo(s.species).name, species: s.species, back: true, note: 'Brought back. Any time here feeds it',
    done: Math.min(1, s.hours / s.needHours, s.days / s.needDays), amount: progress(s),
  }));
  if (!plot.nursery) return back;
  return back.concat(SIZES.map(size => {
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
      amount: settling ? 'Nearly grown' : progress(n),
    };
  }));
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

// '3 October', with the year only when it isn't this one's.
export const dayWords = (date, today) => new Date(`${date}T12:00:00`).toLocaleDateString([],
  { day: 'numeric', month: 'long', ...(today && today.slice(0, 4) !== date.slice(0, 4) ? { year: 'numeric' } : {}) });

// What about the work made the species (the rule: decideSpecies, core/garden.js).
const WHY = {
  mendvine: ({ area }) => `You came back to ${area} after a while away.`,
  braidstem: () => 'Most of that was shared with another area.',
  hearthorb: () => 'Most of that was on weekends.',
  spirereed: () => 'Most of that was in long sessions of an hour and a half or more.',
  prismfern: () => 'Most of that was in short sessions, two or more a day.',
  dawnpane: () => 'Most of that was in the morning.',
  lanternbell: () => 'Most of that was in the evening or at night.',
  clearbloom: ({ facts }) => `Your sessions were clear and focused, ${Math.round(facts.focusPct)}% on average.`,
  evenleaf: () => 'You gave it time nearly every day.',
  meadowglass: () => 'It was a mix of everything, with no one habit standing out.',
};

// A plant's story → { title, lines }. today: the open day.
export function plantStory(plant, areaName, { today, tendedOn }) {
  const { name } = speciesInfo(plant.species), title = nameOf(plant), on = d => dayWords(d, today);
  const hours = count(Math.max(1, Math.round(plant.hours)), 'hour'), days = count(plant.days || 0, 'day');
  const lines = [];
  if (plant.heritage) {
    lines.push(`Here from the start, for the ${hours} you gave ${areaName} before the garden began.`,
      `${/^[AEIOU]/.test(name) ? 'An' : 'A'} ${name} isn't grown. It only comes with the hours you brought.`);
  } else if (plant.replanted) {
    lines.push(`Brought back on ${on(plant.grownFrom)}, and grown by ${on(plant.grownTo)} from ${hours} in ${areaName} over ${days}.`);
  } else {
    lines.push(`Grown ${on(plant.grownFrom)} to ${on(plant.grownTo)}, from ${hours} in ${areaName} over ${days}.`,
      `${WHY[plant.species]({ area: areaName, facts: plant.facts })} That's what makes ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}.`);
  }
  // Neglect: how it comes back, never how long it was left.
  if (plant.status === 'healthy') lines.push(tendedOn === today ? 'Tended today.' : 'Doing well.');
  else lines.push(`${plant.status === 'withered' ? 'Withered' : 'Thirsty'}. Any time in ${areaName} brings it back.`);
  return { title: title.charAt(0).toUpperCase() + title.slice(1), lines };
}

// The Collection, one card a species: what's alive (or traded away) first,
// then the lost, then those still to find. A kind not found yet keeps its name
// to itself and says how it's grown.
// → { found, total, cards: [{ species, state: 'found' | 'lost' | 'unknown',
//     size, areaId, name, line, note }] }
export function collectionCards(collection, areaName, today) {
  const cards = SPECIES.map(({ id, name, rarity, pattern }) => {
    const sizes = collection.filter(c => c.species === id);
    const all = sizes.flatMap(c => c.plants.map(p => ({ ...p, size: c.size })));
    // Nobody can grow an Heirloom, so without one it isn't something to find.
    if (!all.length) return id === 'heirloom' ? null : { species: id, state: 'unknown', size: 'tree', areaId: null, name: 'Not found yet', line: pattern, note: '' };
    const kept = all.filter(p => !p.lostOn), living = kept.filter(p => !p.converted);
    // The one shown is the finest: the biggest, then the first grown.
    const best = [...(living.length ? living : kept.length ? kept : all)]
      .sort((a, b) => Z[b.size] - Z[a.size] || (a.plantedOn < b.plantedOn ? -1 : 1))[0];
    const where = areaName(best.areaId), day = d => dayWords(d, today);
    const lost = !kept.length, last = all.map(p => p.lostOn).filter(Boolean).sort().pop();
    let line = [where, day(best.plantedOn)].filter(Boolean).join(', ');
    if (lost) line = `Lost on ${day(last)}`;
    else if (id === 'heirloom') line = pattern;
    return {
      species: id, state: lost ? 'lost' : 'found', size: best.size, areaId: best.areaId, name, line,
      note: id === 'heirloom' ? 'One for each older area' : `${rarity === 'rare' ? 'Rare, ' : ''}${all.length} grown`,
    };
  }).filter(Boolean);
  const rank = { found: 0, lost: 1, unknown: 2 };
  return {
    found: cards.filter(c => c.state !== 'unknown').length, total: cards.length,
    cards: cards.sort((a, b) => rank[a.state] - rank[b.state]), // stable: catalogue order within each
  };
}

// Trading: asked before it's done, since it can't be undone.
export const tradeWords = plant => ({
  title: plantStory(plant, '', {}).title,
  lines: [`Trade it for ${count(plant.points, 'point')}?`,
    `It leaves the plot for good and stays in your Collection.${plant.status === 'healthy' ? '' : ' It\'s worth more when it\'s well.'}`],
});
export const clearWords = plants => ({
  title: 'Clear this plot',
  lines: [`Trade ${plants.length === 1 ? 'its one plant' : `all ${plants.length} plants`} for ${count(plants.reduce((n, p) => n + p.points, 0), 'point')}?`,
    'They leave for good and stay in your Collection. What\'s growing now carries on.'],
});

// Bringing a lost kind back. where: how many areas have room.
export const bringBackWords = (species, balance, where) => ({
  title: `Bring back ${speciesInfo(species).name}`,
  lines: [`It takes ${replantCost(species)} of your ${balance} points.`,
    where ? 'A seedling starts in the area you choose, and any time you give that area feeds it.' : 'Every plot is full. Make room in one first.'],
});
