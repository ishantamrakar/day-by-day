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
import { genId } from './store.js';
import { doneEntryFor } from './done-today.js';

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
    // Ties the session to its entries in the hours record (js/core/ledger.js).
    id: genId(),
    timestamp: snap.sessionStartTime,
    startedAt: snap.sessionStartTime,
    goalName: snap.goalName,
    category: snap.category || 'general',
    ...(snap.quick ? { quick: true } : {}),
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

// Credit the hours to the goal of that name on the given day. The adding is
// the caller's `credit(item, hours, { day, sessionId, kind })`, which returns
// the actual gain: app.js passes its hours door (logHours), so the change lands
// on the item, its life area and the hours record together, capped at 24h. Core
// never writes hours itself (scripts/check-hours.mjs).
//
// A session outside the Top 5 (`quick`) goes to its Done today entry instead,
// even when a task has the same name: that task wasn't what was worked on.
function creditSession(day, snap, hours, credit, session) {
  if (!credit) return 0;
  if (snap.quick) {
    day.quickDone = day.quickDone || [];
    const item = doneEntryFor(day.quickDone, snap.goalName, snap.category);
    const gain = credit(item, hours, { day: day.date, sessionId: session.id, kind: 'quick' }) || 0;
    session.doneId = item.ledgerId;
    return gain;
  }
  const goal = (day.goals || []).find(g => g && g.name === snap.goalName);
  if (!goal) return 0;
  return credit(goal, hours, { day: day.date, sessionId: session.id, kind: 'task' }) || 0;
}

// Path 1: a snapshot older than the open day (the open day is normally held
// for its session, so this is a leftover).
// Attach the session to its own day in history. Returns the goal-hours gain
// (0 if nothing was credited); `credit` has already recorded it.
export function retireStaleFocusSession(snap, { loadHistory, credit }, now = Date.now()) {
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

    const session = makeUnattendedSession(snap, hours);
    const gain = creditSession(day, snap, hours, credit, session);
    day.focusSessions = day.focusSessions || [];
    day.focusSessions.push(session);
    storageSet(HISTORY_KEY, JSON.stringify(h));
    return gain;
  } catch (e) { return 0; }
}

// Path 2: the day is rolling over with a snapshot but no session on screen
// (app.js closeFocusSessionForRollover). Write the session straight into
// `prevDay` — the state object about to be archived — so the hours settle on
// the day they were worked. Returns the goal-hours gain (recorded by `credit`).
//
// Reads the snapshot rather than any live session state: the snapshot is the
// session's serialised truth, kept current on every meaningful change.
export function retireSessionIntoDay(prevDay, snap, { credit }, now = Date.now()) {
  if (!snap || !snap.sessionStartTime || !prevDay || snap.date !== prevDay.date) return 0;
  const hours = unattendedHours(snap, now);
  if (hours <= 0) return 0;
  const session = makeUnattendedSession(snap, hours);
  const gain = creditSession(prevDay, snap, hours, credit, session);
  prevDay.focusSessions = prevDay.focusSessions || [];
  prevDay.focusSessions.push(session);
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
