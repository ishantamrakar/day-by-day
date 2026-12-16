// Core: the first-run tour's example data, and who counts as a new visitor.
//
// PORTABLE — no DOM, no browser APIs.
//
// The tour (js/ui/tour.js) runs the real app on a storage sandbox
// (js/platform/storage.js) seeded from mockSeed(). The seed is a made-up
// YESTERDAY, in the legacy keys the app migrates from, so the very first boot
// finds a day to roll over from and opens the real day modal through its
// normal path: no special case anywhere for the tour. Everything the tour
// creates lives in that sandbox and vanishes when it ends.

import { getTodayString, getDefaultState } from './day.js';
import { STORAGE_KEY, BACKLOG_KEY, CATEGORIES_KEY, KEY_PREFIX } from './keys.js';

// Outlives the tour, in real storage: its presence means "don't show the
// tour again". A new, independent key; nothing existing changes shape.
export const ONBOARDED_KEY = 'daybyday_onboarded';

// One-off tips shown the first time a screen the tour can't open appears
// (js/ui/hints.js). Their ids, once shown, are kept here in real storage: a
// JSON array. A new, independent key (2026-12-10); nothing existing changes.
export const HINTS_SEEN_KEY = 'daybyday_hints_seen';
export const HINT_IDS = ['focus-session', 'focus-wrapup'];
export function parseHintsSeen(raw) {
  try {
    const list = JSON.parse(raw || '[]');
    return new Set(Array.isArray(list) ? list : []);
  } catch (e) { return new Set(); }
}
export function withHintSeen(raw, id) {
  const seen = parseHintsSeen(raw);
  seen.add(id);
  return JSON.stringify([...seen]);
}

// "Replay the tour" (Settings) reloads the page with this in the address.
// That page boots on the sandbox like a new visitor's; finishing returns to
// the plain address, where the user's real data is untouched.
export const REPLAY_PARAM = 'tour';
export function isReplay(search) {
  return new URLSearchParams(search || '').has(REPLAY_PARAM);
}

// A brand-new visitor: no Day by Day data of any kind. Anyone who has used
// the app (or finished or skipped the tour) has at least one key.
export function isFirstRun(appKeys) {
  return (appKeys || []).filter(k => k.indexOf(KEY_PREFIX) === 0).length === 0;
}

// The day before `today` (YYYY-MM-DD), by calendar, not by 24 hours.
export function dayBefore(today) {
  const [y, m, d] = today.split('-').map(Number);
  return getTodayString(new Date(y, m - 1, d - 1));
}

// Storage contents for the tour: a lived-in yesterday, a short backlog, and
// some invested hours so two areas have visible plants (24h per stage).
export function mockSeed(today = getTodayString()) {
  const yesterday = Object.assign(getDefaultState(dayBefore(today)), {
    focusCategoryIds: ['career', 'fitness'],
    goals: [
      // Not repeatable: a repeatable done task also shows as "left unfinished"
      // (it comes back daily), which confuses a first look at the day modal.
      { name: 'Morning walk', hours: 0.5, progress: 100, category: 'fitness' },
      { name: 'Draft the project proposal', hours: 1.5, progress: 40, category: 'career' },
      { name: 'Call a friend', hours: 0, progress: 0, category: 'relationships' },
    ],
    successes: ['Started the proposal'],
  });
  return {
    [STORAGE_KEY]: JSON.stringify(yesterday),
    [BACKLOG_KEY]: JSON.stringify([
      { name: 'Plan the weekend', category: 'general' },
      { name: 'Book a dentist appointment', category: 'chores' },
    ]),
    // Merged over the defaults by id (loadCategories), so partial is fine.
    // Every area the day modal is likely to suggest (the least-invested ones
    // with backlog tasks: Chores, General) is past 24h, so the sidebar step
    // can show a real plant rather than a seed.
    [CATEGORIES_KEY]: JSON.stringify([
      { id: 'career', totalHours: 52 },        // potted
      { id: 'fitness', totalHours: 30 },       // seedling
      { id: 'chores', totalHours: 25 },        // seedling
      { id: 'general', totalHours: 26 },       // seedling
      { id: 'relationships', totalHours: 8 },
    ]),
  };
}

// After the user adds their own task, the tour fills Top 5 with examples so
// the next steps (reorder, ⋯ menu, progress) have something to work on.
// Returns the goals to add: up to `max` active goals in all, skipping names
// already there. Spread over areas so the list looks like a real day.
const EXAMPLE_GOALS = [
  // A little time already logged, so the sidebar's "today" bars (in the
  // areas the day modal suggests) have something in them to explain. First:
  // the list is cut to the room left (one Top 5 spot stays free for the
  // tour's "Bring one up", and leftovers from yesterday take some), so these
  // go in before the rest.
  { name: 'Tidy the kitchen', category: 'chores', hours: 0.5 },
  { name: 'Read for half an hour', category: 'general', hours: 0.25 },
  { name: 'Reply to the important emails', category: 'career' },
  { name: '20-minute workout', category: 'fitness' },
  { name: 'Text an old friend', category: 'relationships' },
];
export function exampleGoals(goals, max) {
  const active = (goals || []).filter(g => (g.progress || 0) < 100);
  const names = new Set((goals || []).map(g => g.name));
  return EXAMPLE_GOALS
    .filter(g => !names.has(g.name))
    .slice(0, Math.max(0, max - active.length))
    .map(g => ({ name: g.name, hours: g.hours || 0, progress: 0, category: g.category }));
}

// "5 to Avoid" is pre-filled when the tour reaches it, so the step shows a
// lived-in list rather than asking the user to invent traps on the spot.
const EXAMPLE_DISTRACTIONS = [
  'Doomscrolling',
  'Checking email every ten minutes',
  'One more YouTube video',
];
export function exampleDistractions(distractions, max) {
  const names = new Set((distractions || []).map(d => d.name));
  return EXAMPLE_DISTRACTIONS
    .filter(n => !names.has(n))
    .slice(0, Math.max(0, max - (distractions || []).length))
    .map(name => ({ name, hours: 0 }));
}
