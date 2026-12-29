// Core: the Garden. A plot per life area, grown from the hours you actually
// logged, the choices you made in it, and the collection of every plant ever
// grown.
//
// PORTABLE — no DOM, no browser APIs. A pure function of what the app
// already stores (the archive, today's state, the hours record, the
// categories) plus one log of choices, `daybyday_garden` (convert, clear,
// replant, place). Derive, then apply (maintainer, 2026-12-16, after G1): the
// growing is derived from history, so a correction to past hours re-grows it
// from reality; only what the user chose is stored, append-only, and replayed
// on top. Shapes: docs/data-model.md § Garden; every number is GARDEN_RULES.
//
// How a garden grows, day by day from the garden's startDate:
//   1. Tend. Any hours logged to an area that day tend its plot and feed its
//      replanted seedlings.
//   2. Feed. The same hours feed all three of its nursery plants at once,
//      whatever the day's focus was: focus only sets intentions (maintainer,
//      2026-12-28; before, only areas in focus grew): a small, a shrub and a
//      tree. Each matures on its own tier (hours AND fed days AND span), joins the plot that day,
//      and restarts empty; the others keep growing.
//   3. Choices. That day's actions from the log, in log order.
//   4. Neglect. Each plant's species has a hardiness (wilt / wither / dead, in
//      days since the plot was last tended). When a closed day reaches "dead",
//      every plant of that species in that plot is lost together, for good.

import { dayRecord, recordedDays } from './history.js';

// --- The rules ---------------------------------------------------------------
// Versioned: changing a number here re-grows everyone's past, since the garden
// is derived. Bump `version` with any change, and if a change must not touch
// gardens already grown, key the old numbers by version rather than editing
// them in place (maintainer, 2026-12-16).
export const GARDEN_RULES = Object.freeze({
  // 2: sizes grow in parallel, points, choices, layout (2026-12-16).
  // 3: only an area's first small is quick; the later ones take longer
  //    (2026-12-25, before any garden was released).
  // 4: any hours feed, not only those of the day's focus areas (2026-12-28,
  //    before any garden was released).
  version: 4,

  // What a nursery plant needs to mature: hours AND distinct days it was fed
  // AND (shrub, tree) a span from its first to its last feeding day, both
  // counted. All three, so a binge can't grow a tree in a weekend
  // (maintainer, 2026-12-16).
  // firstSmall: the first small an area ever grows, so the first win comes in
  // the first week; after it, smalls would fill a plot (an hour a day grew one
  // every five days: maintainer, 2026-12-25). A replanted seedling reaches
  // small on that quick tier too, fed by any tending: it was paid for.
  // comebackGapDays: a feeding day after at least this many days with nothing
  // logged to the area makes that plant a comeback (Mendvine). Longer for the
  // bigger sizes: a tree grows for months, and a week away in that time is
  // ordinary, not a comeback (2026-12-16; otherwise most trees were Mendvine).
  tiers: Object.freeze({
    firstSmall: Object.freeze({ hours: 5, days: 5, spanDays: 0, comebackGapDays: 7 }),
    small: Object.freeze({ hours: 10, days: 8, spanDays: 0, comebackGapDays: 7 }),
    shrub: Object.freeze({ hours: 20, days: 12, spanDays: 21, comebackGapDays: 14 }),
    tree: Object.freeze({ hours: 60, days: 25, spanDays: 60, comebackGapDays: 21 }),
  }),

  // Days since the plot was last tended at which a plant wilts, withers, and
  // is lost. Wilting and withered plants revive with any logged time.
  // Nursery plants and seedlings never wilt: an unfed one just waits.
  hardiness: Object.freeze({
    fragile: Object.freeze({ wilt: 5, wither: 14, dead: 30 }),
    moderate: Object.freeze({ wilt: 7, wither: 21, dead: 45 }),
    hardy: Object.freeze({ wilt: 14, wither: 42, dead: 90 }),
  }),

  // How the sessions that fed a plant decide its species (decideSpecies).
  species: Object.freeze({
    minSessions: 3,         // fewer, and the session rules don't apply
    // When a growing plant's kind is first said aloud (sayLeaning). Two days out
    // of two is "nearly every day", so without this everyone began as Evenleaf
    // (maintainer, 2026-12-26). It changes what's said, never what grows.
    sayDays: 3,             // …with minSessions
    sayDaysByHand: 5,       // …with fewer: hand-added time says little about when
    sharedShare: 0.5,       // of session minutes in sessions shared with another area
    weekendShare: 0.6,      // of fed hours on Saturdays and Sundays
    deepSessionMins: 90,    // a "long deep" session
    deepShare: 0.5,         // of session minutes in long deep sessions
    shortSessionMins: 30,   // a "short" session
    shortShare: 0.6,        // of sessions that are short…
    shortPerDay: 2,         // …and at least this many sessions a day it was fed
    morningFromHour: 4,     // sessions starting 4:00–11:59
    morningToHour: 12,
    eveningFromHour: 18,    // sessions starting 18:00–3:59
    eveningToHour: 4,
    timeShare: 0.6,         // of session minutes in the morning / evening
    clearFocusPct: 90,      // minute-weighted focus % of the sessions
    steadyShare: 0.8,       // of days in its span that fed it
  }),

  // Converting a plant: size × rarity × health, rounded (plantPoints).
  // Lost plants are worth nothing and can't be converted. Replanting a lost
  // species costs replantFactor × that species' healthy small value, so a
  // replant is earned by converting a few plants, never free.
  points: Object.freeze({
    size: Object.freeze({ small: 5, shrub: 20, tree: 60 }),
    rarity: Object.freeze({ common: 1, uncommon: 1.5, rare: 2.5 }),
    health: Object.freeze({ healthy: 1, wilting: 0.75, withered: 0.5 }),
    replantFactor: 2,
  }),

  // Long-time users don't start with an empty garden: on startDate each area
  // with hours before it gets one heritage plant, sized by those hours.
  heritage: Object.freeze({
    species: 'heirloom',
    sizes: Object.freeze([
      Object.freeze({ under: 24, size: 'small' }),
      Object.freeze({ under: 100, size: 'shrub' }),
      Object.freeze({ under: Infinity, size: 'tree' }),
    ]),
  }),
});

// The plot is a unit disc seen from above: x across (−1 left, +1 right), y
// depth (−1 back, +1 front). Plants sit on a soft grid of `step`; each takes a
// round footprint by size (trees need the most room), which must lie inside
// the disc and may touch but not overlap another's. A new plant comes up
// anywhere there is room (freeSpot). A seedling takes a small's room.
export const GRID = Object.freeze({
  step: 0.1,
  footprint: Object.freeze({ small: 0.1, shrub: 0.16, tree: 0.24 }),
});

export const SIZES = ['small', 'shrub', 'tree'];

// The catalogue, in collection order. Names approved by the maintainer
// (2026-12-21); display names live only here. Ids are what any stored or
// derived data refers to and must not change.
// Rarity is how hard the pattern is to hit: rare needs a story (a comeback,
// time split across areas), uncommon a strong habit, common is how most days go.
export const SPECIES = Object.freeze([
  { id: 'mendvine', name: 'Mendvine', hardiness: 'hardy', rarity: 'rare', pattern: 'A comeback after a gap' },
  { id: 'braidstem', name: 'Braidstem', hardiness: 'moderate', rarity: 'rare', pattern: 'Tasks shared with another area' },
  { id: 'hearthorb', name: 'Hearthorb', hardiness: 'moderate', rarity: 'uncommon', pattern: 'Mostly on weekends' },
  { id: 'spirereed', name: 'Spirereed', hardiness: 'moderate', rarity: 'uncommon', pattern: 'Long, deep sessions' },
  { id: 'prismfern', name: 'Prismfern', hardiness: 'fragile', rarity: 'uncommon', pattern: 'Many short sessions' },
  { id: 'dawnpane', name: 'Dawnpane', hardiness: 'moderate', rarity: 'common', pattern: 'Mostly mornings' },
  { id: 'lanternbell', name: 'Lanternbell', hardiness: 'moderate', rarity: 'common', pattern: 'Mostly evenings' },
  { id: 'clearbloom', name: 'Clearbloom', hardiness: 'fragile', rarity: 'uncommon', pattern: 'Clear, focused sessions' },
  { id: 'evenleaf', name: 'Evenleaf', hardiness: 'hardy', rarity: 'common', pattern: 'Steady, nearly every day' },
  { id: 'meadowglass', name: 'Meadowglass', hardiness: 'moderate', rarity: 'common', pattern: 'A mix of everything' },
  // Not grown: the one plant each long-time area starts with (heritage).
  // Its own species so it isn't a free find of one you earn by working, and
  // so its loss can't take earned plants with it. Worth an uncommon
  // (maintainer, 2026-12-16).
  { id: 'heirloom', name: 'Heirloom', hardiness: 'hardy', rarity: 'uncommon', pattern: 'The hours before the garden' },
].map(Object.freeze));

const SPECIES_BY_ID = Object.fromEntries(SPECIES.map(s => [s.id, s]));
export const speciesInfo = id => SPECIES_BY_ID[id] || null;

// What the plant of `size` now growing in a plot needs; counts: how many of
// each size its nursery has finished.
const tierFor = (size, counts) => GARDEN_RULES.tiers[size === 'small' && !counts.small ? 'firstSmall' : size];

// --- Days as numbers ------------------------------------------------------
// Whole days since the epoch, from YYYY-MM-DD read as UTC: day arithmetic
// with no daylight-saving or time-zone edge, and fast enough for years.
const dayNum = date => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 864e5);
const dayStr = n => new Date(n * 864e5).toISOString().slice(0, 10);
// 1970-01-01 was a Thursday: (n + 4) % 7 is 0 on Sundays, 6 on Saturdays.
const isWeekend = n => { const w = (n + 4) % 7; return w === 0 || w === 6; };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// --- Species ------------------------------------------------------------
// Decides a matured plant's species from what fed it. First match wins:
//   1. mendvine     a comeback: a feeding day after its tier's
//                   comebackGapDays with nothing logged to the area
//   then, with at least minSessions sessions:
//   2. braidstem    ≥ sharedShare of session minutes in sessions whose time
//                   was shared with another area (shared-time `shares`)
//   then, with any fed hours (typed-in hours count):
//   3. hearthorb    ≥ weekendShare of fed hours on Saturdays and Sundays
//   then, with at least minSessions sessions:
//   4. spirereed    ≥ deepShare of session minutes in sessions ≥ deepSessionMins
//   5. prismfern    ≥ shortShare of sessions under shortSessionMins, and
//                   ≥ shortPerDay sessions per feeding day
//   6. dawnpane     ≥ timeShare of session minutes started in the morning
//   7. lanternbell  ≥ timeShare of session minutes started in the evening
//   8. clearbloom   minute-weighted focus % ≥ clearFocusPct
//   then, with or without sessions:
//   9. evenleaf     ≥ steadyShare of the days in its span fed it
//  10. meadowglass  anything else
// Rarest stories first (a comeback, split work, weekends), then the shape of
// the work (length, time of day) before its quality: most wrap-ups say a high
// focus %, so Clearbloom early would crowd out the rest.
//
// evidence: { sessions: [{ startHour, minutes, focusPct|null, shared }],
//             feedDays: [dayNum], hours100, weekend100, comeback: bool }
// Returns { species, facts }: facts are the numbers behind the decision, for
// the plant's story.
export function decideSpecies({ sessions = [], feedDays = [], hours100 = 0, weekend100 = 0, comeback = false } = {}, rules = GARDEN_RULES.species) {
  const n = sessions.length;
  const mins = sessions.reduce((a, s) => a + s.minutes, 0);
  const share = pick => (mins > 0 ? sessions.filter(pick).reduce((a, s) => a + s.minutes, 0) / mins : 0);
  const inMorning = h => h >= rules.morningFromHour && h < rules.morningToHour;
  const inEvening = h => h >= rules.eveningFromHour || h < rules.eveningToHour;
  const focused = sessions.filter(s => Number.isFinite(s.focusPct));
  const focusMins = focused.reduce((a, s) => a + s.minutes, 0);
  const span = feedDays.length ? feedDays[feedDays.length - 1] - feedDays[0] + 1 : 0;
  const facts = {
    sessions: n,
    sessionMins: Math.round(mins),
    sharedShare: share(s => s.shared),
    weekendShare: hours100 > 0 ? weekend100 / hours100 : 0,
    deepShare: share(s => s.minutes >= rules.deepSessionMins),
    shortShare: n ? sessions.filter(s => s.minutes < rules.shortSessionMins).length / n : 0,
    sessionsPerDay: feedDays.length ? n / feedDays.length : 0,
    morningShare: share(s => inMorning(s.startHour)),
    eveningShare: share(s => inEvening(s.startHour)),
    focusPct: focusMins > 0 ? focused.reduce((a, s) => a + s.focusPct * s.minutes, 0) / focusMins : null,
    steadyShare: span ? feedDays.length / span : 0,
    comeback: !!comeback,
  };
  const enough = n >= rules.minSessions;
  let species = 'meadowglass';
  if (comeback) species = 'mendvine';
  else if (enough && facts.sharedShare >= rules.sharedShare) species = 'braidstem';
  else if (hours100 > 0 && facts.weekendShare >= rules.weekendShare) species = 'hearthorb';
  else if (enough && facts.deepShare >= rules.deepShare) species = 'spirereed';
  else if (enough && facts.shortShare >= rules.shortShare && facts.sessionsPerDay >= rules.shortPerDay) species = 'prismfern';
  else if (enough && facts.morningShare >= rules.timeShare) species = 'dawnpane';
  else if (enough && facts.eveningShare >= rules.timeShare) species = 'lanternbell';
  else if (enough && facts.focusPct != null && facts.focusPct >= rules.clearFocusPct) species = 'clearbloom';
  else if (facts.steadyShare >= rules.steadyShare) species = 'evenleaf';
  return { species, facts };
}

// What a growing plant would be if it matured now, or null while that would
// be a guess.
export function sayLeaning(growing, rules = GARDEN_RULES.species) {
  const days = growing.feedDays.length;
  const enough = growing.sessions.length >= rules.minSessions ? days >= rules.sayDays : days >= rules.sayDaysByHand;
  return enough ? decideSpecies(growing).species : null;
}

// The heritage plant's size for an area's hours before the garden, or null.
export function heritageSize(hours) {
  if (!(hours > 0)) return null;
  return GARDEN_RULES.heritage.sizes.find(s => hours < s.under).size;
}

// How a plant fares `untended` days after its plot was last tended.
export function plantStatus(species, untended) {
  const h = GARDEN_RULES.hardiness[speciesInfo(species).hardiness];
  if (untended >= h.wither) return 'withered';
  if (untended >= h.wilt) return 'wilting';
  return 'healthy';
}

// --- Points -------------------------------------------------------------
// What converting a plant gives: size × rarity × health, rounded.
export function plantPoints(species, size, status = 'healthy') {
  const P = GARDEN_RULES.points;
  const info = speciesInfo(species);
  if (!info || !P.size[size] || !P.health[status]) return 0;
  return Math.round(P.size[size] * P.rarity[info.rarity] * P.health[status]);
}

// What replanting a lost species costs.
// (From the unrounded value, so the factor stays exact: 2 × 7.5 is 15, not 16.)
export function replantCost(species) {
  const P = GARDEN_RULES.points, info = speciesInfo(species);
  return info ? Math.round(P.replantFactor * P.size.small * P.rarity[info.rarity]) : 0;
}

// --- Layout -------------------------------------------------------------
// Positions are kept as whole grid steps internally (no float drift), and
// given out as x, y in the unit disc.
const STEPS = Math.round(1 / GRID.step);
const toPos = (i, j) => ({ x: Math.round(i * GRID.step * 1e6) / 1e6, y: Math.round(j * GRID.step * 1e6) / 1e6 });
const radius = size => GRID.footprint[size] || GRID.footprint.small;
const EPS = 1e-9;

const insideDisc = (x, y, r) => Math.hypot(x, y) + r <= 1 + EPS;
// Does a footprint of radius r at (x, y) overlap any of `others`
// ([{ id, size, pos }]), ignoring the one with id `skip`?
function overlaps(x, y, r, others, skip) {
  for (const o of others) {
    if (!o.pos || o.id === skip) continue;
    const reach = r + radius(o.size);
    const dx = x - o.pos.x, dy = y - o.pos.y;
    if (dx * dx + dy * dy < reach * reach - EPS) return true;
  }
  return false;
}

// Every grid cell a footprint of each size fits in.
const CANDIDATES = Object.fromEntries(Object.keys(GRID.footprint).map(size => {
  const r = radius(size), list = [];
  for (let i = -STEPS; i <= STEPS; i++) {
    for (let j = -STEPS; j <= STEPS; j++) {
      const p = toPos(i, j);
      if (insideDisc(p.x, p.y, r)) list.push(p);
    }
  }
  return [size, list];
}));

// A free spot for a new plant of `size` among `others`, or null (full). Where
// is luck (maintainer, 2026-12-28), but the plant's own id throws the dice, so
// it comes up in the same spot on every replay and every device. Each cell has
// a rank for that id and the best free one wins: another plant coming or going
// elsewhere doesn't move the seedling already seen there.
export function freeSpot(size, others, id) {
  const r = radius(size), seed = hashOf(String(id));
  let best = null, least = Infinity;
  (CANDIDATES[size] || CANDIDATES.small).forEach((p, i) => {
    const rank = mix(seed ^ Math.imul(i + 1, 0x9E3779B1));
    if (rank < least && !overlaps(p.x, p.y, r, others, null)) { least = rank; best = p; }
  });
  return best && { ...best };
}
// FNV-1a, and murmur's finish: ids that differ in one digit land far apart.
const hashOf = text => { let h = 0x811C9DC5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); return h; };
const mix = n => {
  let h = n;
  h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B);
  h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
  return (h ^ (h >>> 16)) >>> 0;
};

// A dropped point snapped to the grid.
export const snapToGrid = (x, y) => toPos(Math.round(x * STEPS), Math.round(y * STEPS));

// Everything in a plot that takes room: its plants and its seedlings.
const occupants = plot => [...(plot.plants || []), ...(plot.seedlings || [])];

// A plot's plants and seedlings for drawing: back to front (y ascending), so
// a front view can paint in this order. (There is no top view: the maintainer
// dropped it, 2026-12-21; arranging happens in the front view.)
// Plants still waiting for room (pos null) are left out.
export function layoutPlot(plot) {
  return occupants(plot).filter(p => p.pos).sort((a, b) => a.pos.y - b.pos.y || a.pos.x - b.pos.x);
}

// --- Validating a choice --------------------------------------------------
// Each check is shared by computeGarden's replay and the UI (which asks
// before appending), so the two can't disagree. All return { ok, reason }.

function placeCheck(plant, others, x, y) {
  if (!plant) return { ok: false, reason: 'gone' };
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, reason: 'invalid' };
  const pos = snapToGrid(x, y);
  const r = radius(plant.size);
  if (!insideDisc(pos.x, pos.y, r)) return { ok: false, reason: 'outside', pos };
  if (overlaps(pos.x, pos.y, r, others, plant.id)) return { ok: false, reason: 'overlap', pos };
  return { ok: true, reason: null, pos };
}

function replantCheck(plot, species, balance, everLost, others) {
  if (!plot) return { ok: false, reason: 'no-plot' };
  if (!speciesInfo(species)) return { ok: false, reason: 'unknown-species' };
  if (!everLost.has(species)) return { ok: false, reason: 'never-lost' };
  const cost = replantCost(species);
  if (balance < cost) return { ok: false, reason: 'points', cost };
  if (!freeSpot('small', others, '')) return { ok: false, reason: 'no-room', cost };
  return { ok: true, reason: null, cost };
}

// Why a plant that isn't living in a plot can't be converted.
const goneReason = rec => (!rec ? 'gone' : rec.lostOn ? 'lost' : rec.convertedOn ? 'converted' : 'gone');

const findIn = (garden, pick) => {
  for (const plot of (garden && garden.plots) || []) {
    const p = pick(plot);
    if (p) return { plot, p };
  }
  return null;
};
const collectionRecord = (garden, id) => {
  for (const c of (garden && garden.collection) || []) {
    const r = c.plants.find(x => x.id === id);
    if (r) return r;
  }
  return null;
};

// May this plant be converted now? Lost plants can't; seedlings aren't
// plants yet.
export function canConvert(garden, plantId) {
  if (findIn(garden, plot => plot.plants.find(p => p.id === plantId))) return { ok: true, reason: null };
  if (findIn(garden, plot => (plot.seedlings || []).find(p => p.id === plantId))) return { ok: false, reason: 'seedling' };
  return { ok: false, reason: goneReason(collectionRecord(garden, plantId)) };
}

// May this species be replanted in this area now? Only one lost at least
// once, anywhere, and only when the balance covers it.
export function canReplant(garden, { areaId, species } = {}) {
  const plot = ((garden && garden.plots) || []).find(p => p.areaId === areaId);
  const lost = new Set(((garden && garden.collection) || []).filter(c => c.lost > 0).map(c => c.species));
  const balance = (garden && garden.points && garden.points.balance) || 0;
  // Asked only here, never in the replay: archiving an area later must not
  // undo a replant made while it was active.
  if (plot && plot.archived) return { ok: false, reason: 'archived' };
  return replantCheck(plot, species, balance, lost, plot ? occupants(plot) : []);
}

// The free cell nearest (x, y) for a plant being moved → pos, or null well off
// the plot. In a full plot the exact cell under a finger is seldom free, so a
// drop takes the nearest that is; its own always counts.
const OFF_PLOT = 1.35;
export function nearestPlace(garden, { plantId, x, y } = {}) {
  const hit = findIn(garden, plot => occupants(plot).find(p => p.id === plantId));
  if (!hit || !(Math.hypot(x, y) <= OFF_PLOT)) return null;
  const others = occupants(hit.plot), r = radius(hit.p.size), far = p => Math.hypot(p.x - x, p.y - y);
  let best = null;
  for (const p of CANDIDATES[hit.p.size]) {
    if (far(p) <= (best ? far(best) - EPS : Infinity) && !overlaps(p.x, p.y, r, others, plantId)) best = p;
  }
  return best && { ...best };
}

// May this plant (or seedling) move to (x, y)? Returns the snapped pos too.
export function placeOk(garden, { plantId, x, y } = {}) {
  const hit = findIn(garden, plot => occupants(plot).find(p => p.id === plantId));
  return placeCheck(hit && hit.p, hit ? occupants(hit.plot) : [], x, y);
}

// The choices log as stored, made safe to read: { v: 1, actions: [] } for
// anything missing or unreadable.
export const CHOICES_VERSION = 1;
export function readChoices(raw) {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  if (!v || typeof v !== 'object' || !Array.isArray(v.actions)) return { v: CHOICES_VERSION, actions: [] };
  return {
    v: Number(v.v) || CHOICES_VERSION,
    ...(typeof v.startedOn === 'string' && DATE_RE.test(v.startedOn) ? { startedOn: v.startedOn } : {}),
    actions: v.actions,
  };
}

// The log with one more choice in it, to save; or null when it mustn't be
// written: unreadable, or from a newer version (as gardenStart).
export function addChoice(raw, action) {
  let known = null;
  try { known = raw ? JSON.parse(raw) : {}; } catch { return null; }
  if (!known || typeof known !== 'object' || (raw && !Array.isArray(known.actions)) || readChoices(raw).v !== CHOICES_VERSION) return null;
  return JSON.stringify({ ...known, v: CHOICES_VERSION, actions: [...(known.actions || []), action] });
}

// The day this garden began, and what to save if that isn't known yet.
// → { startedOn, save: string | null }
//
// The date is stored because nothing else can say it: it is the day this
// person first opened a version with a garden, and every plant is grown from
// it (moving it re-grows the whole garden). It lives with the choices, so a
// backup carries both or neither (2026-12-22).
// Something unreadable, or from a newer version, is never overwritten: the
// garden then begins today, for this visit only.
export function gardenStart(raw, today) {
  const log = readChoices(raw);
  if (log.startedOn) return { startedOn: log.startedOn, save: null };
  let known = null;
  if (raw) { try { known = JSON.parse(raw); } catch { known = undefined; } }
  const mayWrite = !raw || (known && Array.isArray(known.actions) && log.v === CHOICES_VERSION);
  return { startedOn: today, save: mayWrite ? JSON.stringify({ ...known, v: CHOICES_VERSION, startedOn: today, actions: log.actions }) : null };
}

// --- Per-day hours ------------------------------------------------------
// Hours and sessions by area for every recorded day, from history.js's
// dayRecord (corrections applied, distraction time counting toward its area,
// as History shows it): never re-derived here. The archive and the hours
// record are indexed by day first, so each day's record reads only its own
// entries (dayRecord scans what it's given; handing it everything made two
// years quadratic).
function areaDays({ history, today, ledger }) {
  const byDate = new Map();
  (history || []).forEach(d => { if (d && d.date && !byDate.has(d.date)) byDate.set(d.date, d); });
  const ledgerByDay = new Map();
  (ledger || []).forEach(e => {
    if (!e || !e.day) return;
    if (!ledgerByDay.has(e.day)) ledgerByDay.set(e.day, []);
    ledgerByDay.get(e.day).push(e);
  });
  const todayDate = today && today.date;
  const days = new Map(); // dayNum → { hours100: {area: n}, sessions: {area: [...]} }
  recordedDays(history, todayDate, ledger).forEach(date => {
    const entries = ledgerByDay.get(date) || [];
    const rec = dayRecord(date, date === todayDate ? { today, ledger: entries } : { history: [byDate.get(date)], ledger: entries });
    if (!rec) return;
    const hours100 = {};
    rec.areas.forEach(a => { if (a.hours > 0) hours100[a.category] = Math.round(a.hours * 100); });
    const sessions = {};
    rec.sessions.forEach(s => {
      // Closed automatically: no one chose its length or rated its focus, so
      // it says nothing about how you worked.
      if (s.session.unattended || !(s.minutes > 0)) return;
      // A shared session (js/core/shared-time.js; `shares` carry each task's
      // area) is how you worked in each area it was shared with. Shared with
      // another area, it is the Braidstem pattern; shared among tasks of one
      // area, it isn't.
      const areas = new Set([s.session.category || 'general',
        ...(s.session.shares || []).filter(x => x && x.category).map(x => x.category)]);
      const ev = {
        startHour: new Date(s.start).getHours(),
        minutes: s.minutes,
        focusPct: Number.isFinite(Number(s.session.focusPct)) && s.session.focusPct !== null ? Number(s.session.focusPct) : null,
        shared: areas.size > 1,
      };
      areas.forEach(a => { (sessions[a] = sessions[a] || []).push(ev); });
    });
    // Time added by hand says how you work too, but only where the user said
    // when it was: an "about" is the app's own guess (maintainer, 2026-12-28).
    // No one rated its focus, so it has none.
    rec.placed.forEach(p => {
      if (p.about || !(p.minutes > 0)) return;
      (sessions[p.category] = sessions[p.category] || []).push({ startHour: new Date(p.start).getHours(), minutes: p.minutes, focusPct: null, shared: false });
    });
    days.set(dayNum(date), { hours100, sessions });
  });
  return days;
}

// --- The garden ---------------------------------------------------------
// input:
//   history      the archive (state.js loadHistory)
//   today        the open day's state ({ date, goals, …, focusCategoryIds }); the garden is as of its date
//   ledger       the hours record (corrections)
//   categories   life areas. A deleted one has no plot in the result, but still
//                grows and replays: points already earned from it, and plants
//                already collected, are the user's to keep (2026-12-22)
//   startDate    the day the garden began (YYYY-MM-DD)
//   asOf         optional, defaults to today.date
// choices: the `daybyday_garden` log, { v, actions } (readChoices); optional.
//
// Returns {
//   rulesVersion,
//   points: { earned, spent, balance },
//   plots: [{ areaId, archived, plants: [Plant], seedlings: [Seedling],
//             nursery: { small, shrub, tree } | null, lastTendedDay, daysUntended }],
//   collection: [{ species, name, rarity, size, found, count, alive, lost, converted, lostOn,
//                  plants: [{ id, areaId, plantedOn, lostOn, converted, convertedOn, points? }] }],
//   skipped: [{ index, type, reason }],
// }
// Plant: { id, areaId, species, rarity, size, status, points, heritage, replanted,
//          plantedOn, grownFrom, grownTo, hours, days, spanDays, facts, pos: {x, y} | null }
//   (pos null: the plot is full; it takes the next spot that frees)
// Nursery size: { hours, needHours, days, needDays, spanDays, needSpanDays, startedOn, leaning }
// Seedling: { id, areaId, species, seedling: true, size: 'small', plantedOn, pos,
//             hours, needHours, days, needDays, spanDays, needSpanDays }
export function computeGarden({ history = [], today = null, ledger = [], categories = [], startDate, asOf } = {}, choices = null) {
  const endDate = asOf || (today && today.date);
  const areas = (categories || []).filter(c => c && c.id);
  const empty = { rulesVersion: GARDEN_RULES.version, points: { earned: 0, spent: 0, balance: 0 }, plots: [], collection: [], skipped: [] };
  if (!startDate || !endDate) return empty;
  const start = dayNum(startDate), end = dayNum(endDate);
  const days = areaDays({ history, today, ledger });
  const all = [];                 // every plant ever, in planting order
  const byId = new Map();         // plant / seedling id → { p, st }
  const everLost = new Set();
  const points = { earned: 0, spent: 0 };
  const skipped = [];

  const newNursery = () => ({ feedDays: [], hours100: 0, weekend100: 0, sessions: [], comeback: false });

  // Puts a plant or seedling in its plot at the nearest free spot, or queues
  // it for the next spot that frees.
  const settle = (st, p) => {
    p.pos = freeSpot(p.size, occupants(st), p.id);
    if (!p.pos) st.waiting.push(p);
  };
  const addPlant = (st, p) => {
    st.plants.push(p);
    all.push(p);
    byId.set(p.id, { p, st });
    settle(st, p);
  };

  const plots = areas.map(cat => {
    const id = cat.id;
    const st = {
      areaId: id, archived: !!cat.archived, deleted: !!cat.deleted, plants: [], seedlings: [], waiting: [], freed: false,
      lastTend: null, clock: start, counts: { small: 0, shrub: 0, tree: 0 },
      nursery: { small: newNursery(), shrub: newNursery(), tree: newNursery() },
    };

    // Hours before and since the garden began, and the last tend before it
    // (a comeback can reach back past startDate).
    let before100 = 0, since100 = 0, lastTend = null;
    for (const [n, d] of days) {
      const h = d.hours100[id] || 0;
      if (!h) continue;
      if (n < start) { before100 += h; lastTend = n; } else if (n <= end) since100 += h;
    }
    st.lastTend = lastTend;

    // Heritage: all-time hours before startDate. The area's running total
    // minus what the record shows since, so hours from before the archive
    // kept whole days (2026-12-10) still count; never less than the archive
    // itself shows before it. Planted on startDate, and its neglect clock
    // starts there (planting tends the plot).
    const heritageHours = Math.max(before100, Math.round((Number(cat.totalHours) || 0) * 100) - since100) / 100;
    const hSize = heritageSize(heritageHours);
    if (hSize) {
      addPlant(st, {
        id: `${id}#heritage`, areaId: id, species: GARDEN_RULES.heritage.species, size: hSize, heritage: true,
        replanted: false, plantedOn: startDate, grownFrom: null, grownTo: null, hours: heritageHours, days: null,
        spanDays: null, facts: null, lostOn: null, convertedOn: null,
      });
    }
    return st;
  });
  // A deleted area may have been deleted before the garden began, and nothing
  // records when. So its heritage plant counts only if it was converted, which
  // proves the garden had it; otherwise it would be a plant nobody ever saw.
  const phantom = (p, st) => st.deleted && p.heritage && !p.convertedOn;
  const plotById = new Map(plots.map(st => [st.areaId, st]));

  // The log, each action on its day: its `on`, never before the garden began
  // and never before the action logged ahead of it, so the log's order holds
  // even if a device clock went backwards. Actions after the as-of day wait.
  const log = choices ? readChoices(choices) : { v: CHOICES_VERSION, actions: [] };
  const queue = [];
  let lastDay = start;
  log.actions.forEach((a, index) => {
    const type = a && a.type;
    if (log.v !== CHOICES_VERSION) { skipped.push({ index, type, reason: 'version' }); return; }
    if (!a || typeof a !== 'object' || typeof a.on !== 'string' || !DATE_RE.test(a.on)
      || !['convert', 'clear', 'replant', 'place'].includes(type)) {
      skipped.push({ index, type: type || null, reason: 'invalid' });
      return;
    }
    const day = Math.max(dayNum(a.on), lastDay);
    lastDay = day;
    if (day <= end) queue.push({ a, index, day });
  });

  const convert = (st, p, n) => {
    const status = plantStatus(p.species, n - st.clock);
    const pts = plantPoints(p.species, p.size, status);
    p.convertedOn = dayStr(n);
    p.convertedPoints = pts;
    points.earned += pts;
    st.plants = st.plants.filter(x => x !== p);
    st.waiting = st.waiting.filter(x => x !== p);
    st.freed = true;
    return pts;
  };

  // Feeds a seedling (any tending) and grows it to small when its tier is
  // met.
  const feedSeedling = (st, s, n, h) => {
    s.feedDays.push(n);
    s.hours100 += h;
    const tier = GARDEN_RULES.tiers.firstSmall;
    const span = n - s.feedDays[0] + 1;
    if (s.hours100 >= tier.hours * 100 && s.feedDays.length >= tier.days && span >= tier.spanDays) {
      st.seedlings = st.seedlings.filter(x => x !== s);
      const p = {
        id: s.id, areaId: st.areaId, species: s.species, size: 'small', heritage: false, replanted: true,
        plantedOn: dayStr(n), grownFrom: s.plantedOn, grownTo: dayStr(n), hours: s.hours100 / 100,
        days: s.feedDays.length, spanDays: span, facts: null, lostOn: null, convertedOn: null, pos: s.pos,
      };
      st.plants.push(p);
      all.push(p);
      byId.set(p.id, { p, st });
      // It keeps the seedling's spot (a seedling takes a small's room); if it
      // was still waiting for room, it waits on as a plant.
      const w = st.waiting.indexOf(s);
      if (w >= 0) st.waiting[w] = p;
    }
  };

  // A day's hours are replayed before its choices, but a plant can finish
  // growing after a choice was made that day. It wasn't there yet then, so it
  // gives way: it never undoes a move, a replant or a clearing (2026-12-26).
  const newcomer = (p, n) => p.plantedOn === dayStr(n) && !p.replanted && !p.seedling && !p.placed;

  const apply = ({ a, index, day: n }) => {
    const skip = reason => skipped.push({ index, type: a.type, reason });
    if (a.type === 'convert') {
      const hit = byId.get(a.plantId);
      if (!hit || hit.p.seedling) return skip(hit ? 'seedling' : 'gone');
      if (hit.p.lostOn || hit.p.convertedOn) return skip(goneReason(hit.p));
      convert(hit.st, hit.p, n);
    } else if (a.type === 'clear') {
      const st = plotById.get(a.areaId);
      if (!st) return skip('no-plot');
      // `plants`: the ones that stood there when it was asked for.
      const named = Array.isArray(a.plants) ? st.plants.filter(p => a.plants.includes(p.id)) : [...st.plants];
      if (!named.length) return skip('empty');
      named.forEach(p => convert(st, p, n));
    } else if (a.type === 'replant') {
      const st = plotById.get(a.areaId);
      const check = replantCheck(st, a.species, points.earned - points.spent, everLost, st ? occupants(st) : []);
      if (!check.ok && !(check.reason === 'no-room' && st.plants.some(p => newcomer(p, n)))) return skip(check.reason);
      points.spent += check.cost;
      // Its id comes from its place in the log, which never changes
      // (append-only), so a later place or convert can name it.
      const s = {
        id: `${st.areaId}#replant${index}`, areaId: st.areaId, species: a.species, size: 'small', seedling: true,
        plantedOn: dayStr(n), feedDays: [], hours100: 0, cost: check.cost,
      };
      st.seedlings.push(s);
      byId.set(s.id, { p: s, st });
      settle(st, s);
      // The day it's planted counts: the action came during the day, and the
      // day's hours are already known.
      const d = days.get(n);
      const h = d ? d.hours100[st.areaId] || 0 : 0;
      if (h > 0) feedSeedling(st, s, n, h);
    } else if (a.type === 'place') {
      const hit = byId.get(a.plantId);
      const living = hit && !hit.p.lostOn && !hit.p.convertedOn
        && (hit.p.seedling ? hit.st.seedlings.includes(hit.p) : hit.st.plants.includes(hit.p));
      const rest = living ? occupants(hit.st).filter(p => p === hit.p || !newcomer(p, n)) : [];
      const check = placeCheck(living ? hit.p : null, rest, Number(a.x), Number(a.y));
      if (!check.ok) return skip(check.reason);
      if (!hit.p.pos) hit.st.waiting = hit.st.waiting.filter(x => x !== hit.p);
      hit.p.pos = check.pos;
      hit.p.placed = true;
      occupants(hit.st).filter(p => p !== hit.p && p.pos && overlaps(p.pos.x, p.pos.y, radius(p.size), [hit.p], null))
        .forEach(p => settle(hit.st, p));
      hit.st.freed = true;
    }
    return null;
  };

  let qi = 0;
  for (let n = start; n <= end; n++) {
    const d = days.get(n);
    for (const st of plots) {
      const id = st.areaId;
      const h = d ? d.hours100[id] || 0 : 0;
      if (h > 0) {
        // 1. Tend, and feed the seedlings.
        const gap = st.lastTend !== null ? n - st.lastTend : 0;
        st.lastTend = n;
        st.clock = n;
        [...st.seedlings].forEach(s => feedSeedling(st, s, n, h));
        // 2. Feed all three nursery plants.
        const daySessions = d.sessions[id] || [];
        for (const size of SIZES) {
          const tier = tierFor(size, st.counts);
          const nur = st.nursery[size];
          if (gap >= tier.comebackGapDays) nur.comeback = true;
          nur.feedDays.push(n);
          nur.hours100 += h;
          if (isWeekend(n)) nur.weekend100 += h;
          daySessions.forEach(s => nur.sessions.push(s));
          const span = n - nur.feedDays[0] + 1;
          if (nur.hours100 >= tier.hours * 100 && nur.feedDays.length >= tier.days && span >= tier.spanDays) {
            const { species, facts } = decideSpecies(nur);
            st.counts[size]++;
            addPlant(st, {
              id: `${id}#${size}${st.counts[size]}`, areaId: id, species, size, heritage: false, replanted: false,
              plantedOn: dayStr(n), grownFrom: dayStr(nur.feedDays[0]), grownTo: dayStr(n),
              hours: nur.hours100 / 100, days: nur.feedDays.length, spanDays: span, facts, lostOn: null, convertedOn: null,
            });
            // The day's hours all went to the plant that matured: no carry-over.
            st.nursery[size] = newNursery();
          }
        }
      }
    }

    // 3. The day's choices, in log order.
    while (qi < queue.length && queue[qi].day === n) apply(queue[qi++]);

    for (const st of plots) {
      // 4. Neglect. Only a closed day can lose plants: the open day isn't
      // over, and you always have until midnight to tend (maintainer's
      // "revivable at first", 2026-12-16).
      if (n < end && st.plants.length) {
        const untended = n - st.clock;
        const lost = st.plants.filter(p => untended >= GARDEN_RULES.hardiness[speciesInfo(p.species).hardiness].dead);
        if (lost.length) {
          // All of a species at once: same hardiness, same plot clock, so
          // "together" falls out of the rule rather than being forced.
          lost.forEach(p => { p.lostOn = dayStr(n); if (!phantom(p, st)) everLost.add(p.species); });
          st.plants = st.plants.filter(p => !p.lostOn);
          st.waiting = st.waiting.filter(p => !p.lostOn);
          st.freed = true;
        }
      }
      // Room freed today: plants waiting for a spot take one, oldest first.
      if (st.freed) {
        st.freed = false;
        if (st.waiting.length) {
          const still = [];
          st.waiting.forEach(p => {
            p.pos = freeSpot(p.size, occupants(st), p.id);
            if (!p.pos) still.push(p);
          });
          st.waiting = still;
        }
      }
    }
  }

  const outPlots = plots.filter(st => !st.deleted).map(st => {
    const id = st.areaId;
    const untended = end - st.clock;
    const plants = st.plants.map(p => {
      const status = plantStatus(p.species, untended);
      return {
        id: p.id, areaId: p.areaId, species: p.species, rarity: speciesInfo(p.species).rarity, size: p.size, status,
        points: plantPoints(p.species, p.size, status), heritage: p.heritage, replanted: p.replanted,
        plantedOn: p.plantedOn, grownFrom: p.grownFrom, grownTo: p.grownTo, hours: p.hours, days: p.days,
        spanDays: p.spanDays, facts: p.facts, pos: p.pos ? { ...p.pos } : null,
      };
    });
    const small = GARDEN_RULES.tiers.firstSmall;
    const seedlings = st.seedlings.map(s => ({
      id: s.id, areaId: id, species: s.species, seedling: true, size: 'small', plantedOn: s.plantedOn,
      pos: s.pos ? { ...s.pos } : null,
      hours: s.hours100 / 100, needHours: small.hours,
      days: s.feedDays.length, needDays: small.days,
      spanDays: s.feedDays.length ? s.feedDays[s.feedDays.length - 1] - s.feedDays[0] + 1 : 0, needSpanDays: small.spanDays,
    }));
    const growing = SIZES.some(size => st.nursery[size].feedDays.length > 0);
    const nurseryOut = size => {
      const nur = st.nursery[size], tier = tierFor(size, st.counts), fed = nur.feedDays.length > 0;
      return {
        hours: nur.hours100 / 100, needHours: tier.hours,
        days: nur.feedDays.length, needDays: tier.days,
        spanDays: fed ? nur.feedDays[nur.feedDays.length - 1] - nur.feedDays[0] + 1 : 0, needSpanDays: tier.spanDays,
        startedOn: fed ? dayStr(nur.feedDays[0]) : null,
        leaning: sayLeaning(nur), // it can still change
        id: `${id}#${size}${st.counts[size] + 1}`, // the plant it will be, which says where it will stand
      };
    };
    return {
      areaId: id,
      archived: st.archived,
      plants,
      seedlings,
      nursery: growing || !st.archived ? { small: nurseryOut('small'), shrub: nurseryOut('shrub'), tree: nurseryOut('tree') } : null,
      lastTendedDay: st.lastTend !== null ? dayStr(st.lastTend) : null,
      daysUntended: untended,
    };
  });

  // The collection: every species and size ever grown, catalogue order.
  // Converted plants stay in it, marked; seedlings join once they're small.
  const groups = new Map();
  all.forEach(p => {
    if (phantom(p, byId.get(p.id).st)) return;
    const key = `${p.species}|${p.size}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  });
  const order = s => SPECIES.findIndex(x => x.id === s);
  const collection = [...groups.entries()].map(([key, list]) => {
    const [species, size] = key.split('|');
    const lostDates = list.map(p => p.lostOn).filter(Boolean).sort();
    const converted = list.filter(p => p.convertedOn).length;
    return {
      species,
      name: speciesInfo(species).name,
      rarity: speciesInfo(species).rarity,
      size,
      found: list.map(p => p.plantedOn).sort()[0],
      count: list.length,
      alive: list.length - lostDates.length - converted,
      lost: lostDates.length,
      converted,
      lostOn: lostDates.length ? lostDates[lostDates.length - 1] : null,
      plants: list.map(p => ({
        id: p.id, areaId: p.areaId, plantedOn: p.plantedOn, lostOn: p.lostOn,
        converted: !!p.convertedOn, convertedOn: p.convertedOn,
        // What converting it gave, when it was converted.
        ...(p.convertedOn ? { points: p.convertedPoints } : {}),
      })),
    };
  }).sort((a, b) => order(a.species) - order(b.species) || SIZES.indexOf(a.size) - SIZES.indexOf(b.size));

  skipped.sort((a, b) => a.index - b.index);
  return {
    rulesVersion: GARDEN_RULES.version,
    points: { earned: points.earned, spent: points.spent, balance: points.earned - points.spent },
    plots: outPlots,
    collection,
    skipped,
  };
}
