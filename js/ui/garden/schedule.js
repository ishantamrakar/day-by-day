// UI: which creature may turn up in the garden, and when. No DOM, no clock,
// no storage: everything it needs is passed in.
//
// perHour is a chance per hour of garden actually on screen, so nothing is
// ever "due" and looking often doesn't cheat. The one exception is greet():
// chance alone meant minutes of an empty garden, and the maintainer took it
// for broken (2026-12-23). So somebody comes soon after you arrive.
//
// Visits last five to ten minutes (2026-12-28). At the old rates that kept two
// on the stage for good; at rates low enough for one long stay, that one had
// it to itself. So the rates are low, and one that has been alone a while gets
// company: LONELY.

import { split } from './rng.js';

const pad = n => String(n).padStart(2, '0');
const monthDay = d => `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// A visiting day runs from 5am to 5am: the night of the 24th goes on after
// midnight, and must count as one night for limits and for date ranges.
const gardenDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getHours() < 5 ? 1 : 0), 12);
export const dayNumber = date => {
  const d = gardenDay(date);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
};

// from/to are 'MM-DD', both included; from > to means "over the new year".
export function inDates(range, date) {
  if (!range) return true;
  const k = monthDay(gardenDay(date));
  return range.from <= range.to ? k >= range.from && k <= range.to : k >= range.from || k <= range.to;
}

// now: { phase, date, season, tallest }; tallest: the highest perch, in
// reference px (a tree is about 110).
export function canAppear(v, now) {
  return v.when.includes(now.phase)
    && (!v.seasons || v.seasons.includes(now.season))
    && inDates(v.dates, now.date)
    && (!v.perchHeight || (now.tallest ?? 0) >= v.perchHeight);
}

export const MAX_AT_ONCE = 2;
const RARE_WAITS = 1200; // seconds a rare visitor waits for a free place: longer than anybody stays
const EMPTY = [15, 60], LONELY = [110, 340]; // seconds until somebody comes, with nobody or one here

// memory: { id: { day, n } }, how often each came on its last day; onChange
// is told when a rare one came, so its limit can outlive the page.
export function createScheduler({ visitors, rng, memory = {}, onChange = () => {} }) {
  const r = split(rng);
  let quiet = 0;      // seconds until anybody else may turn up
  let greeting = 0;   // seconds until somebody surely does; 0 = nobody's expected
  const before = {};  // what memory held before each one's latest visit
  let waiting = null; // a rare visitor that came while the stage was full
  let last = '';      // who came last: somebody else is likelier next
  let patience = null, had = -1; // seconds left of EMPTY or LONELY, and for how many here

  const allowed = (v, date) => {
    const m = memory[v.id];
    if (!m) return true;
    const ago = dayNumber(date) - m.day;
    if (ago === 0) return m.n < (v.perDay ?? Infinity);
    return ago < 0 || ago >= (v.restDays ?? 0) + 1;
  };
  const take = (v, date) => {
    const day = dayNumber(date), m = memory[v.id];
    before[v.id] = m;
    memory[v.id] = { day, n: m && m.day === day ? m.n + 1 : 1 };
    quiet = 10 + 25 * r();
    greeting = 0;
    last = v.id;
    if (v.rare) onChange(memory);
    return v;
  };
  // One of them, the common ones more often.
  const pickByRate = list => {
    const weight = v => v.perHour * (v.id === last ? .15 : 1);
    let left = r() * list.reduce((sum, v) => sum + weight(v), 0);
    return list.find(v => (left -= weight(v)) < 0) || list[list.length - 1];
  };

  return {
    // Somebody everyday will come within a few seconds.
    greet() { quiet = 0; greeting = 3 + 5 * r(); },
    // A visit cut short (the page changed shape, the art didn't load) never
    // happened: counted, the one sleigh of the year was lost to a resize.
    undo(v) {
      if (before[v.id]) memory[v.id] = before[v.id]; else delete memory[v.id];
      if (v.rare) onChange(memory);
    },
    // dt seconds on screen since the last call; active: ids here now.
    // → a visitor to bring on, or null.
    tick(dt, now, active = []) {
      quiet -= dt;
      // Drawn for everyone, able or not, so that a change of season or a
      // limit being reached doesn't shift everybody else's luck.
      const lucky = visitors.filter(v => r() < 1 - Math.exp(-v.perHour * dt / 3600));
      const free = v => canAppear(v, now) && allowed(v, now.date) && !active.includes(v.id);
      const hits = lucky.filter(free);
      const rare = hits.find(v => v.rare);
      if (rare && !waiting) waiting = { v: rare, left: RARE_WAITS };
      if (waiting && ((waiting.left -= dt) < 0 || !free(waiting.v))) waiting = null;
      if (active.length !== had) {
        had = active.length;
        const [a, b] = had ? LONELY : EMPTY;
        patience = a + (b - a) * r();
      }
      patience -= dt;
      if (active.length >= MAX_AT_ONCE || quiet > 0) return null;
      if (waiting) {
        const { v } = waiting;
        waiting = null;
        return take(v, now.date);
      }
      const common = hits.filter(v => !v.rare);
      if (common.length) return take(pickByRate(common), now.date);
      if ((greeting > 0 && (greeting -= dt) <= 0) || (greeting <= 0 && patience <= 0)) {
        patience = LONELY[0]; // nobody able? ask again in a while
        const able = visitors.filter(v => !v.rare && free(v));
        if (able.length) return take(pickByRate(able), now.date);
      }
      return null;
    },
  };
}
