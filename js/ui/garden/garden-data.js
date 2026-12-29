// UI: the app's own garden, computed from its live data.
//
// The rules are js/core/garden.js, which is pure; this gathers what they
// need (the archive, the open day, the hours record, the areas, the user's
// choices) and saves the one date they can't derive. Everything that draws a
// garden (Today, focus mode, the Garden page) reads it here, so no two
// screens can disagree about what has grown.

import { GARDEN_KEY, VISITORS_KEY } from '../../core/keys.js';
import { computeGarden, readChoices, gardenStart, addChoice } from '../../core/garden.js';
import { storageGet, storageSet } from '../../platform/storage.js';

let ctx = null;
// { getState, getLedger, getCategories, loadHistory }
// Also begins the garden, the first time: at once, not when it's first drawn,
// so a visit too short to draw anything still counts.
export function configure(c) {
  ctx = c;
  gardenStartedOn();
}

// The day the garden began, saved the first time it's asked for.
export function gardenStartedOn() {
  // The open day, not the wall clock: just after midnight the day on screen
  // is still yesterday's until it's closed.
  const { startedOn, save } = gardenStart(storageGet(GARDEN_KEY), ctx.getState().date);
  if (save) storageSet(GARDEN_KEY, save);
  return startedOn;
}

// The day the garden is as of.
export const openDay = () => ctx.getState().date;

// The garden as of the open day, or null before boot has wired it.
export const currentGarden = () => (ctx ? gardenOf(ctx.getState()) : null);

// Something the user chose to do in it: { type, … } (docs/data-model.md §
// Garden choices). Ask canConvert / canReplant / placeOk first. → was it saved?
export function choose(action) {
  const next = addChoice(storageGet(GARDEN_KEY), { ...action, on: openDay(), at: new Date().toISOString() });
  if (next === null) return false;
  storageSet(GARDEN_KEY, next);
  return storageGet(GARDEN_KEY) === next;
}

// The same with a session that isn't saved yet: what it would do. hours: what
// each of today's goals would gain, by its place in the list. done: the Done
// today entry it would add to, { name, category, hours }, for a session outside
// the Top 5. Nothing is changed or stored.
export function gardenWithSession(session, hours, done = null) {
  if (!ctx) return null;
  const today = ctx.getState();
  return gardenOf({
    ...today,
    goals: today.goals.map((g, i) => (hours[i] ? { ...g, hours: Math.min(24, (g.hours || 0) + hours[i]) } : g)),
    ...(done ? { quickDone: [...(today.quickDone || []), done] } : {}),
    focusSessions: [...(today.focusSessions || []), session],
  });
}

function gardenOf(today) {
  const startDate = gardenStartedOn();
  return computeGarden({
    history: ctx.loadHistory(), today, ledger: ctx.getLedger(), categories: ctx.getCategories(),
    startDate,
  }, readChoices(storageGet(GARDEN_KEY)));
}

// Which rare animals have come, and when: Today's garden and the Garden page
// share it, so a rare one stays rare (schedule.js).
export const visitorMemory = {
  read() {
    try {
      const m = JSON.parse(storageGet(VISITORS_KEY));
      return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
    } catch {
      return {};
    }
  },
  write: m => storageSet(VISITORS_KEY, JSON.stringify(m)),
};
