// Core: daily intentions — the optional "I'd like to give this area about N
// hours today", set when picking focus areas.
//
// PORTABLE — no DOM, no browser APIs. The UI that renders these rows lives in
// js/ui; only the rules live here.
//
// Deliberately soft: intentions ride the day's state (a Tuesday intention
// never leaks into Wednesday), every one is optional, and nothing in the UI
// ever reports falling short. An unmet intention looks exactly like mid-morning
// progress — see docs/features.md § Daily intentions.

export const MAX_INTENTION_HOURS = 24;

// Hours logged today per category — goals plus quick wins, the same two
// sources the sidebar cards count.
export function hoursByCategoryToday(state) {
  const out = {};
  ((state && state.goals) || []).forEach(g => {
    if ((g.hours || 0) > 0) {
      const id = g.category || 'general';
      out[id] = (out[id] || 0) + g.hours;
    }
  });
  ((state && state.quickDone) || []).forEach(q => {
    if ((q.hours || 0) > 0) {
      const id = q.category || 'general';
      out[id] = (out[id] || 0) + q.hours;
    }
  });
  return out;
}

// Every intention set for today has been met. Returns null unless the day
// actually has intentions — with none set there is no bar to clear, and
// congratulating someone for meeting nothing would be hollow.
//
// Archived areas are skipped: an intention set before archiving would
// otherwise be permanently unmeetable and silently block the toast forever.
export function intentionsAllMetToday(state, categories) {
  const intentions = (state && state.focusIntentions) || {};
  const ids = Object.keys(intentions).filter(id => {
    const cat = (categories || []).find(c => c.id === id);
    return typeof intentions[id] === 'number' && intentions[id] > 0
      && cat && !cat.archived && !cat.deleted;
  });
  if (ids.length === 0) return null;
  const today = hoursByCategoryToday(state);
  if (!ids.every(id => (today[id] || 0) >= intentions[id])) return null;
  const total = ids.reduce((sum, id) => sum + intentions[id], 0);
  return { count: ids.length, total };
}

// Today's intentions, keyed by category id. Absent on a fresh day: a new day
// starts from getDefaultState(), which has no focusIntentions at all.
export function getIntentions(state) {
  return state.focusIntentions || {};
}

// The intention for one area, or null when none is set. Zero and junk read as
// "no intention", never as a target of nothing.
export function getIntentionFor(state, catId) {
  const v = getIntentions(state)[catId];
  return typeof v === 'number' && v > 0 ? v : null;
}

// What a typed intention field means. Blank, non-numeric and non-positive
// input clears the intention (null); anything else is clamped to
// 0..MAX_INTENTION_HOURS and rounded to whole hours. An intention is a rough
// gesture at the day, not a schedule — half hours invite a precision the
// number doesn't have.
export function parseIntentionInput(raw) {
  const v = parseFloat(raw);
  if (!raw.trim() || isNaN(v) || v <= 0) return null;
  return Math.round(Math.min(MAX_INTENTION_HOURS, Math.max(0, v)));
}

// The − / + buttons beside an intention field: one whole hour per tap.
// Empty (null) is "no intention"; + from empty gives 1h, − at 1h clears it
// back to empty rather than storing a 0h intention. Capped at the maximum.
export function stepIntention(current, dir) {
  const v = (current || 0) + dir;
  if (v <= 0) return null;
  return Math.min(MAX_INTENTION_HOURS, v);
}

// Only keep intentions for areas still selected — deselecting an area
// shouldn't leave an orphaned target behind.
export function keepSelectedIntentions(draft, selectedIds) {
  const ids = new Set(selectedIds);
  const out = {};
  Object.keys(draft).forEach(id => { if (ids.has(id)) out[id] = draft[id]; });
  return out;
}

// A day "counts" (H7, maintainer 2026-12-11) when at least two-thirds of the
// intentions set for it were met: with one or two set, all of them. It is
// History's gentle stand-in for a streak: counted days get a quiet mark, a
// day that didn't count gets nothing at all (the rule above: nothing reports
// falling short), and a day with no intentions is neutral, neither counted
// nor missed. Never a run that breaks.
//   intentions   { [areaId]: hours } as set that day
//   hoursByArea  { [areaId]: hours } given that day (tasks and quick wins,
//                as the sidebar's "30m of 1h today" counts them)
// Returns null when no intentions were set, else { set, met, counted }.
export const COUNTED_SHARE = 2 / 3;
export function dayIntentionsOutcome(intentions, hoursByArea) {
  const ids = Object.keys(intentions || {}).filter(id => typeof intentions[id] === 'number' && intentions[id] > 0);
  if (!ids.length) return null;
  // Hundredths, so 0.1 + 0.2 hours meets a 0.3 intention.
  const c = h => Math.round((Number(h) || 0) * 100);
  const met = ids.filter(id => c((hoursByArea || {})[id]) >= c(intentions[id])).length;
  return { set: ids.length, met, counted: met >= Math.ceil(ids.length * COUNTED_SHARE - 1e-9) };
}
