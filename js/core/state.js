// Core: the app's mutable data and how it is loaded and persisted.
//
// PORTABLE — no DOM, no browser APIs. Storage arrives via js/platform.
//
// WHY ACCESSORS: `state` and `backlog` are *reassigned* (a day rollover
// replaces the whole state object; backlog is rebuilt from the store at boot).
// An ES module can export a binding, but importers get a live read-only view
// they cannot reassign, and a reassignment here would not be visible to code
// that captured the old value. Accessors sidestep that entirely: every reader
// calls getState() and always sees the current object.
//
// Property mutation (state.goals.push(...), cat.totalHours += x) needs no
// accessor and is used freely — it is only whole-object replacement that has
// to go through setState/setBacklog.

import { STORAGE_KEY, BACKLOG_KEY, CATEGORIES_KEY, HISTORY_KEY, FOCUS_SNAPSHOT_KEY } from './keys.js';
import { getTodayString, getDefaultState, isNewDay } from './day.js';
import { iconForEmoji, FALLBACK_AREA_ICON } from './area-icons.js';

// --- Injected persistence ------------------------------------------------
// Core must not reach into js/platform (dependencies point inward, and ESLint
// enforces it), so the storage functions are handed in at boot instead. This
// is what makes the module portable: a native build calls configureStorage()
// with an AsyncStorage-backed shim and everything below is unchanged.
let storageGet = () => null;
let storageSet = () => {};

export function configureStorage({ get, set }) {
  storageGet = get;
  storageSet = set;
}

// --- Default categories -------------------------------------------------
// `general` is the fallback and can never be archived or deleted: every
// uncategorised task lands there, so something must always answer for it.
// `icon` is a sprite name (js/core/area-icons.js); areas had an emoji before
// 2026-12-15.
export const DEFAULT_CATEGORIES = [
  { id: 'fitness',       name: 'Fitness',       icon: 'barbell', color: '#3a86ff', totalHours: 0 },
  { id: 'career',        name: 'Career',        icon: 'briefcase', color: '#2D6A4F', totalHours: 0 },
  { id: 'relationships', name: 'Relationships', icon: 'heart', color: '#ff6b9d', totalHours: 0 },
  { id: 'chores',        name: 'Chores',        icon: 'broom', color: '#f4a261', totalHours: 0 },
  { id: 'general',       name: 'General',       icon: 'lightning', color: '#8d99ae', totalHours: 0 },
];

// --- The bindings -------------------------------------------------------
let _state = null;
let _backlog = [];
let _categories = [];
let _store = null;

// Set by loadState() when it detects a new day, consumed once by the boot
// path to decide whether to show the day-transition modal. Returned as an
// explicit result rather than written to a shared variable, so the caller can
// see that loadState has this second output.
let _prevDayForModal = null;

export const getState = () => _state;
export const setState = (s) => { _state = s; };
export const getBacklog = () => _backlog;
export const setBacklog = (b) => { _backlog = b; };
export const getCategories = () => _categories;
export const setCategories = (c) => { _categories = c; };
export const getStore = () => _store;
export const setStore = (s) => { _store = s; };

export const takePrevDayForModal = () => { const d = _prevDayForModal; _prevDayForModal = null; return d; };
export const peekPrevDayForModal = () => _prevDayForModal;

// --- Categories ---------------------------------------------------------
// Saved categories are merged over the defaults rather than replacing them:
// a new default category added in a later release must appear for existing
// users, and a user's totalHours must survive that merge.
export function loadCategories() {
  try {
    const raw = storageGet(CATEGORIES_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      // Areas from before 2026-12-15 have an emoji and no icon: give each the
      // icon its emoji maps to, BEFORE merging, or a default area's icon
      // would override the emoji the user had picked for it.
      saved.forEach(c => { if (!c.icon && c.emoji) c.icon = iconForEmoji(c.emoji) || FALLBACK_AREA_ICON; });
      const merged = DEFAULT_CATEGORIES.map(def => {
        const hit = saved.find(c => c.id === def.id);
        return hit ? Object.assign({}, def, hit) : def;
      });
      // Categories the user created themselves aren't in DEFAULT_CATEGORIES.
      saved.forEach(c => { if (!merged.find(m => m.id === c.id)) merged.push(c); });
      return merged;
    }
  } catch (e) { /* corrupt JSON: fall back to defaults rather than dying */ }
  return DEFAULT_CATEGORIES.map(c => Object.assign({}, c));
}

// --- Day state ----------------------------------------------------------
// Returns { state, prevDay }: `prevDay` is the day that just ended, non-null
// only when a rollover was detected, and carries the carryover the modal needs.
export function loadState(archiveDay) {
  try {
    const raw = storageGet(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      p.successes = p.successes || [];
      p.failures = p.failures || [];
      p.quickDone = p.quickDone || [];
      // Not a new day: today, or a stored day LATER than today because the
      // clock went back. Either way the stored day stays open (see isNewDay).
      if (!isNewDay(p.date, getTodayString())) return { state: p, prevDay: null };
      // A focus session still open from that day holds it open: a session
      // counts on the day it began (maintainer, 2026-12-10). The crash prompt
      // offers to resume or wrap it up, and the day rolls over once it ends
      // (app.js checkForNewDay). Rolling over first would strand its hours:
      // the new day has no tasks until the day-start modal is answered.
      if (focusSessionHoldsDay(p.date)) return { state: p, prevDay: null };

      // A new day: archive what just ended and carry the unfinished forward.
      if (archiveDay) archiveDay(p);
      return { state: nextDayState(p), prevDay: p };
    }
  } catch (e) { /* corrupt JSON: start today clean rather than blocking boot */ }
  return { state: getDefaultState(), prevDay: null };
}

// True when the saved focus-session snapshot (js/core/sessions.js) belongs to
// `date`: that session is still open, so its day is too.
export function focusSessionHoldsDay(date) {
  try {
    const snap = JSON.parse(storageGet(FOCUS_SNAPSHOT_KEY) || 'null');
    return !!(snap && snap.sessionStartTime && snap.date === date);
  } catch (e) { return false; }
}

// The day that follows `prev`: blank, plus its unfinished work as _carryover.
// The one builder both rollover paths use (reload on a later date, and the
// tab open past midnight in app.js), so they can't drift apart.
export function nextDayState(prev, today = getTodayString()) {
  const ns = getDefaultState(today);
  ns._carryover = buildCarryover(prev);
  return ns;
}

// Unfinished work from the day that ended, shaped for the transition modal.
// Completed non-repeatables are dropped; repeatables come back reset to 0%.
export function buildCarryover(prev) {
  if (!prev || !prev.goals) return [];
  return prev.goals.map(g => {
    const done = (g.progress || 0) >= 100;
    if (done && !g.repeatable) return null;
    return {
      name: g.name,
      hours: 0,
      progress: done ? 0 : (g.progress || 0),
      // Cumulative across multi-day carries — earlier days' hours must not
      // vanish from the "Xh prev" badge on each rollover.
      prevHours: (g.prevHours || 0) + (g.hours || 0),
      category: g.category || null,
      repeatable: g.repeatable || false,
    };
  }).filter(Boolean);
}

export function loadBacklog() {
  try {
    const raw = storageGet(BACKLOG_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

// --- History ------------------------------------------------------------
export function loadHistory() {
  try { const r = storageGet(HISTORY_KEY); return r ? JSON.parse(r) : []; } catch (e) { return []; }
}

// Archive a finished day. Idempotent by date: re-archiving the same day is a
// no-op, so a double rollover can't duplicate or overwrite an entry.
export function archiveDay(ds) {
  if (!ds || !ds.date) return;
  try {
    const h = loadHistory();
    if (!h.find(d => d.date === ds.date)) {
      // The whole day, kept for good: History shows any past day (docs/
      // features.md § History). Until 2026-12-10 only the last 30 days were
      // kept and "Done Today" was left out, so older days lost their
      // sessions, notes and wins for good. Don't reintroduce a trim: move old
      // days to bigger storage instead if size ever matters.
      h.push({
        date: ds.date,
        goals: ds.goals || [],
        quickDone: ds.quickDone || [],
        distractions: ds.distractions || [],
        successes: ds.successes || [],
        failures: ds.failures || [],
        focusSessions: ds.focusSessions || [],
        // The day's area intentions, so History can tell which days you did
        // what you set out to (H7). Until 2026-12-11 they were dropped here.
        ...(ds.focusIntentions && Object.keys(ds.focusIntentions).length
          ? { focusIntentions: { ...ds.focusIntentions } } : {}),
        // When its journal entries were written (H7b, since 2026-12-11).
        ...(Array.isArray(ds.journalAt) && ds.journalAt.length ? { journalAt: [...ds.journalAt] } : {}),
        // The day's focus areas: only a focus day feeds an area's nursery
        // plant (js/core/garden.js). Kept since 2026-12-22; earlier days
        // never had them, so the garden can't grow backwards.
        ...(Array.isArray(ds.focusCategoryIds) && ds.focusCategoryIds.length
          ? { focusCategoryIds: [...ds.focusCategoryIds] } : {}),
      });
      storageSet(HISTORY_KEY, JSON.stringify(h));
    }
  } catch (e) { /* history is a convenience, never worth failing a save over */ }
}

// Set a past day's task progress (History → Day, 2026-12-14). Only progress
// moves: the day's hours stay frozen (they change through a correction, in
// the hours record). The task is found by its place in that day's Top 5 and
// checked by name, so a stale screen can't change the wrong one. Returns the
// progress it had, or null if nothing changed.
export function setArchivedProgress(date, index, name, progress) {
  try {
    const h = loadHistory();
    const day = h.find(d => d && d.date === date);
    const g = day && day.goals && day.goals[index];
    if (!g || g.name !== name) return null;
    const was = g.progress || 0;
    g.progress = Math.max(0, Math.min(100, Math.round(progress)));
    storageSet(HISTORY_KEY, JSON.stringify(h));
    return was;
  } catch (e) { return null; }
}

// Initialise the bindings at boot. Returns the previous day when a rollover
// was detected, so the caller can decide whether to show the modal.
export function initState() {
  _categories = loadCategories();
  const { state, prevDay } = loadState(archiveDay);
  _state = state;
  _prevDayForModal = prevDay;
  _backlog = loadBacklog();
  return prevDay;
}
