// Core: focus-session records, and what to do with one left running overnight.
//
// PORTABLE — no DOM, no browser APIs. Storage is injected.
//
// A session belongs to the day it STARTED on, all of it, even the part after
// midnight (maintainer, 2026-12-10). Normally the app keeps that day open
// until the session ends (app.js checkForNewDay, state.js loadState), so the
// session closes through its own wrap-up screen. What's here is for a
// session that is retired instead (an old snapshot with nothing on screen):
// filed on its own day, counted only as far as it is certain.
//
// An untended clock reads as 14h when the real work was maybe two. The
// snapshot carries the session's last checkpoint (js/core/checkpoints.js): the
// last moment you were certainly working on it. The session is counted up to
// there and no further, so the figure is confirmed, not guessed, and is
// recorded as `confirmedMins`. Snapshots from before checkpoints have no such
// moment; they keep a deliberately conservative OVERNIGHT_CREDIT_HOURS and the
// journal shows them as an estimate. Erring low is the only honest direction:
// overstating hours is the one outcome that would make the whole log
// untrustworthy — see docs/features.md § Focus Mode.

import { HISTORY_KEY, FOCUS_SNAPSHOT_KEY } from './keys.js';
import { getTodayString } from './day.js';

export const OVERNIGHT_CREDIT_HOURS = 1;

let storageGet = () => null;
let storageSet = () => {};
let storageRemove = () => {};

export function configureStorage({ get, set, remove }) {
  storageGet = get;
  storageSet = set;
  storageRemove = remove;
}

// How much of an unattended session to credit: from its start to its last
// checkpoint, past midnight too (the whole session is its first day's; before
// 2026-12-10 it stopped at 23:59:59 and lost the rest). Snapshots without a
// checkpoint (from before they existed) fall back to the elapsed time, capped
// at OVERNIGHT_CREDIT_HOURS. Returns 0 when there is nothing to credit, which
// callers treat as "drop it".
export function unattendedHours(snap, now = Date.now()) {
  if (!snap || !snap.sessionStartTime || !snap.date) return 0;
  if (snap.lastCheckpoint != null) {
    const until = Math.min(snap.lastCheckpoint, now);
    return Math.max(0, Math.round((until - snap.sessionStartTime) / 36000) / 100);
  }
  const ranMs = Math.max(0, now - snap.sessionStartTime);
  return Math.min(OVERNIGHT_CREDIT_HOURS, Math.round(ranMs / 36000) / 100);
}

// The session record written for an unattended session. Shared by both
// retirement paths (reloaded-next-day and live-at-midnight) so the two can't
// drift into recording different shapes for the same situation.
export function makeUnattendedSession(snap, hours) {
  return {
    timestamp: snap.sessionStartTime,
    startedAt: snap.sessionStartTime,
    goalName: snap.goalName,
    category: snap.category || 'general',
    totalMins: Math.round(hours * 60),
    focusPct: 100,
    focusMins: Math.round(hours * 60),
    distractMins: 0,
    isWin: false,
    ultraFocus: !!snap.ultraFocus,
    unattended: true, // closed automatically, not by the user
    // Counted up to the last checkpoint: confirmed time, not an estimate.
    // Absent on records from snapshots without one (the capped estimate).
    ...(snap.lastCheckpoint != null ? { confirmedMins: Math.round(hours * 60) } : {}),
    intention: snap.sessionIntention || null,
    entryTag: snap.sessionEntryTag || null,
    entryNote: snap.sessionEntryNote || null,
    midNotes: Array.isArray(snap.sessionNotes) ? snap.sessionNotes.slice() : [],
    exitTag: null,
    exitNote: null,
  };
}

// Add the credited hours to a goal on the given day, capped at 24h. Returns
// the actual gain, which the caller feeds to category totals (the cap can make
// it smaller than `hours`).
export function creditGoalHours(day, goalName, hours) {
  const goal = (day.goals || []).find(g => g && g.name === goalName);
  if (!goal) return 0;
  const before = goal.hours || 0;
  goal.hours = Math.round(Math.min(24, before + hours) * 100) / 100;
  return goal.hours - before;
}

// Path 1: a snapshot older than the open day (the open day is normally held
// for its session, so this is a leftover).
// Attach the session to its own day in history. Returns the goal-hours gain
// (0 if nothing was credited) for the caller to add to the category total.
export function retireStaleFocusSession(snap, { loadHistory }, now = Date.now()) {
  if (!snap || !snap.sessionStartTime || !snap.date) return 0;
  if (snap.date >= getTodayString(new Date(now))) return 0;
  const hours = unattendedHours(snap, now);
  if (hours <= 0) return 0;

  try {
    const h = loadHistory();
    const day = h.find(d => d && d.date === snap.date);
    // No archived day to attach to (the rollover never ran) — drop it rather
    // than inventing a day.
    if (!day) return 0;

    const gain = creditGoalHours(day, snap.goalName, hours);
    day.focusSessions = day.focusSessions || [];
    day.focusSessions.push(makeUnattendedSession(snap, hours));
    storageSet(HISTORY_KEY, JSON.stringify(h));
    return gain;
  } catch (e) { return 0; }
}

// Path 2: the day is rolling over with a snapshot but no session on screen
// (app.js closeFocusSessionForRollover). Write the session straight into
// `prevDay` — the state object about to be archived — so the hours settle on
// the day they were worked. Returns the goal-hours gain for category totals.
//
// Reads the snapshot rather than any live session state: the snapshot is the
// session's serialised truth, kept current on every meaningful change.
export function retireSessionIntoDay(prevDay, snap, now = Date.now()) {
  if (!snap || !snap.sessionStartTime || !prevDay || snap.date !== prevDay.date) return 0;
  const hours = unattendedHours(snap, now);
  if (hours <= 0) return 0;
  const gain = creditGoalHours(prevDay, snap.goalName, hours);
  prevDay.focusSessions = prevDay.focusSessions || [];
  prevDay.focusSessions.push(makeUnattendedSession(snap, hours));
  return gain;
}

export function readSnapshot() {
  const raw = storageGet(FOCUS_SNAPSHOT_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

export function writeSnapshot(snap) {
  storageSet(FOCUS_SNAPSHOT_KEY, JSON.stringify(snap));
}

export function clearSnapshot() {
  storageRemove(FOCUS_SNAPSHOT_KEY);
}
