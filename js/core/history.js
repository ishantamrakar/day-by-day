// Core: what History shows for one day, built from what the app stored.
//
// PORTABLE — no DOM, no browser APIs. Pure functions over the archive
// (state.js loadHistory) and the open day (state): same input, same output.
//
// The archive is never edited (maintainer, 2026-12-10). A past day's hours
// change only through the hours record (js/core/ledger.js): a 'correction'
// entry (with the user's reason), a 'review' of an auto-closed session, or
// something added to the day afterwards (js/core/additions.js).
// dayRecord reads those entries and shows the corrected numbers; the stored
// day stays exactly as it was archived.

import { dayIntentionsOutcome } from './intentions.js';
import { handSpans } from './hand-times.js';
import { addedDays, dayAdditions } from './additions.js';

// Where a focus session sits in time.
//   start, end   ms timestamps
//   approximate  true when the start was worked out rather than recorded
//
// What each record kind stores (see focus-mode.js and sessions.js):
//   - a session closed by the user: `timestamp` is its END; `startedAt` its
//     start, recorded only since 2026-12-10;
//   - one closed automatically (`unattended`): `timestamp` is its START, and
//     `totalMins` the time credited.
// A session from before 2026-12-10 has no start: it is placed from its end
// and length, and marked approximate so the timeline doesn't pass a guess
// off as a measurement (maintainer, 2026-12-10). Returns null when there is
// nothing to place.
export function sessionSpan(s) {
  if (!s || !Number.isFinite(s.timestamp)) return null;
  const lengthMs = Math.max(0, Number(s.totalMins) || 0) * 60000;
  if (s.unattended) {
    const start = Number.isFinite(s.startedAt) ? s.startedAt : s.timestamp;
    return { start, end: start + lengthMs, approximate: false };
  }
  if (Number.isFinite(s.startedAt) && s.startedAt <= s.timestamp) {
    return { start: s.startedAt, end: s.timestamp, approximate: false };
  }
  return { start: s.timestamp - lengthMs, end: s.timestamp, approximate: true };
}

// Midnight at the start of a YYYY-MM-DD day, local time.
export function dayStartMs(date) {
  return new Date(`${date}T00:00:00`).getTime();
}

// Hundredths of an hour, as the hours record keeps them, so sums never drift.
const h100 = h => Math.round((Number(h) || 0) * 100);

// How a correction names what it corrects. An item's ledgerId when it has one
// (js/core/ledger.js); items archived before the record existed have none, so
// their kind and name stand in (two same-named items of one kind on one day
// would share a correction; rare enough to accept).
export const itemKey = (kind, item) => (item && item.ledgerId) || `${kind}|${(item && item.name) || ''}`;
const entryKey = e => e.entity || `${e.kind}|${e.name || ''}`;

// How a review or correction names a session: its id, or (records from before
// sessions had ids) its timestamp.
export const sessionKey = s => (s && s.id) || (s && Number.isFinite(s.timestamp) ? `t${s.timestamp}` : null);

// A day's corrections and reviews, from the hours record.
//   byItem     itemKey → hundredths to add to the item
//   bySession  sessionKey → hundredths to add to the session
//   reviewed   sessionKeys looked at (kept, or corrected)
export function dayAdjustments(ledger, date) {
  const byItem = {}, bySession = {}, reviewed = new Set();
  (ledger || []).forEach(e => {
    if (!e || e.day !== date) return;
    if (e.source === 'correction') {
      const k = entryKey(e);
      byItem[k] = (byItem[k] || 0) + e.delta100;
      if (e.sessionId) {
        bySession[e.sessionId] = (bySession[e.sessionId] || 0) + e.delta100;
        reviewed.add(e.sessionId);
      }
    } else if (e.source === 'review' && e.sessionId) {
      reviewed.add(e.sessionId);
    }
  });
  return { byItem, bySession, reviewed };
}

// One day as History shows it, or null if nothing was recorded that day.
// `today` is the open day's state: History shows it live. `ledger` supplies
// the day's corrections: the numbers shown are the corrected ones, and only
// those (maintainer, 2026-12-10: no "corrected from" line; the record keeps
// the original and the reason).
export function dayRecord(date, { history = [], today = null, ledger = [] } = {}) {
  const isToday = !!(today && today.date === date);
  // Once, here: a month reads its days one by one, each through the whole record.
  const entries = (ledger || []).filter(e => e && e.day === date);
  const added = dayAdditions(entries);
  // A day the app was never opened has no archive, only what was added to it.
  const raw = (isToday ? today : (history || []).find(d => d && d.date === date)) || (added.length ? {} : null);
  if (!raw) return null;

  const adj = isToday ? { byItem: {}, bySession: {}, reviewed: new Set() } : dayAdjustments(entries, date);
  const dayStart = dayStartMs(date);
  const sessions = (raw.focusSessions || [])
    .map(session => {
      let span = sessionSpan(session);
      if (!span) return null;
      const key = sessionKey(session);
      const minutes = Math.max(0, (Number(session.totalMins) || 0) + ((adj.bySession[key] || 0) * 60) / 100);
      // A corrected session is as long as its corrected time (only auto-
      // closed sessions are corrected: their length is the time credited).
      if (adj.bySession[key]) span = { ...span, end: span.start + minutes * 60000 };
      return {
        session,
        key,
        minutes,
        // Closed automatically on a past day and not yet looked at.
        needsReview: !isToday && !!session.unattended && !adj.reviewed.has(key),
        ...span,
        // Minutes from this day's midnight. A session can run past the next
        // midnight (it still counts on the day it began, 2026-12-10), so
        // endMin may pass 1440.
        startMin: (span.start - dayStart) / 60000,
        endMin: (span.end - dayStart) / 60000,
        crossesMidnight: span.end > dayStart + 24 * 3600e3,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start);

  const item = kind => x => {
    const key = itemKey(kind, x);
    const hours = Math.max(0, (h100(x.hours) + (adj.byItem[key] || 0)) / 100);
    return { kind, key, ledgerId: x.ledgerId || null, name: x.name || '', category: x.category || 'general', hours };
  };
  const tasks = (raw.goals || []).map(g => ({ ...item('task')(g), done: (g.progress || 0) >= 100, progress: g.progress || 0 }));
  const quick = [...(raw.quickDone || []).map(item('quick')), ...added.map(a => ({ ...item('quick')(a), added: a.added }))];
  const distractions = (raw.distractions || []).map(item('distraction'));

  // Hours by life area. Distraction time counts toward its area, as it does
  // everywhere else (maintainer, 2026-12-10); it is also listed on its own.
  const byArea = {};
  [...tasks, ...quick, ...distractions].forEach(x => {
    const v = h100(x.hours);
    if (v) byArea[x.category] = (byArea[x.category] || 0) + v;
  });
  const areas = Object.entries(byArea)
    .filter(([, v]) => v > 0)
    .map(([category, v]) => ({ category, hours: v / 100 }))
    .sort((a, b) => b.hours - a.hours);
  const total100 = Object.values(byArea).reduce((a, b) => a + b, 0);
  const drifted100 = distractions.reduce((a, d) => a + h100(d.hours), 0);

  // Did the day do what it set out to (js/core/intentions.js)? Against the
  // corrected hours of its tasks and quick wins, the sidebar's own count.
  const given100 = {};
  [...tasks, ...quick].forEach(x => { given100[x.category] = (given100[x.category] || 0) + h100(x.hours); });
  const givenByArea = Object.fromEntries(Object.entries(given100).map(([k, v]) => [k, v / 100]));
  const intentions = dayIntentionsOutcome(raw.focusIntentions, givenByArea);

  // Time added by hand that says when it happened (js/core/hand-times.js):
  // blocks on the timeline, beside the sessions. Kept apart from `sessions`,
  // which feed focus %, good spells and best hours: this has no focus score.
  const placed = handSpans(entries, date).map(p => ({
    ...p,
    minutes: (p.end - p.start) / 60000,
    startMin: (p.start - dayStart) / 60000,
    endMin: (p.end - dayStart) / 60000,
    crossesMidnight: p.end > dayStart + 24 * 3600e3,
  }));

  // The rest of the hours logged by hand or set on a pill that day (task and
  // quick win, not drift): ticks at the moment they were logged (H7b). Not
  // blocks: when they were typed isn't when the work happened.
  const logs = entries
    .filter(e => (e.source === 'hand' || e.source === 'edit') && e.delta100 > 0 && !e.startedAt
      && (e.kind === 'task' || e.kind === 'quick') && Number.isFinite(e.at))
    .map(e => ({ at: e.at, atMin: (e.at - dayStart) / 60000, hours: e.delta100 / 100, name: e.name || '', kind: e.kind, category: e.category || 'general' }));
  // Journal entries, when they were written (recorded since 2026-12-11):
  // ticks too, and evidence for a good spell (js/core/insights.js).
  const marks = (raw.journalAt || []).filter(Number.isFinite).sort((a, b) => a - b);
  marks.forEach(t => logs.push({ at: t, atMin: (t - dayStart) / 60000, kind: 'journal' }));
  logs.sort((a, b) => a.at - b.at);

  const text = x => (typeof x === 'string' ? x : (x && x.text) || '').trim();
  return {
    date,
    isToday,
    sessions,
    tasks,
    quick,
    distractions,
    wins: (raw.successes || []).map(text).filter(Boolean),
    lessons: (raw.failures || []).map(text).filter(Boolean),
    areas,
    totalHours: total100 / 100,
    driftedHours: drifted100 / 100,
    intentions, // null (none set) or { set, met, counted }
    placed,
    logs,
    marks, // journal entry times, for goodSpells
    empty: !sessions.length && !tasks.length && !quick.length && !distractions.length
      && !(raw.successes || []).length && !(raw.failures || []).length,
  };
}

// A correction, worked out before it's saved, so the window can say exactly
// what changes. Hours on an item stay within 0–24 (the cap everywhere), and an
// area's all-time total never goes below zero.
//   current, target   the item's hours on that day, now and as corrected
//   areaTotal         the area's all-time total now
export const MAX_ITEM_HOURS = 24;
export function correctionPlan({ current, target, areaTotal }) {
  const cur = h100(current), want = h100(target), area = h100(areaTotal);
  if (!Number.isFinite(Number(target)) || want < 0 || want > MAX_ITEM_HOURS * 100) {
    return { ok: false, why: `Between 0 and ${MAX_ITEM_HOURS} hours.` };
  }
  const delta100 = want - cur;
  if (delta100 === 0) return { ok: false, why: 'That is what it already says.' };
  if (area + delta100 < 0) return { ok: false, why: 'That would take the life area below zero.' };
  return { ok: true, delta100, before: cur / 100, after: want / 100, areaBefore: area / 100, areaAfter: (area + delta100) / 100 };
}

// Every day that holds something, oldest first: the archive, the open day, and
// days only added to afterwards.
export function recordedDays(history = [], todayDate = null, ledger = []) {
  const set = new Set((history || []).map(d => d && d.date).filter(Boolean));
  addedDays(ledger).forEach(d => set.add(d));
  if (todayDate) set.add(todayDate);
  return [...set].sort();
}

// How far back a day can be opened even with nothing recorded on it, to add
// what was forgotten: a year, or the first recorded day when that's earlier.
export const DAYS_BACK = 365;
export function earliestDay(days, todayDate) {
  const limit = addDays(todayDate, -DAYS_BACK);
  return days.length && days[0] < limit ? days[0] : limit;
}

// The recorded day before / after `date` (which need not be recorded itself),
// or null at either end. Arrows step through days that hold something rather
// than through every calendar day, so a gap of a week isn't seven taps.
export function stepDay(days, date, dir) {
  if (dir < 0) {
    for (let i = days.length - 1; i >= 0; i--) if (days[i] < date) return days[i];
  } else {
    for (let i = 0; i < days.length; i++) if (days[i] > date) return days[i];
  }
  return null;
}

// Blocks drawn at least `leastMins` tall would cover each other when they are
// short and close together (two 10-minute ones in a row), so those stand side
// by side. Each block → { lane, lanes }: which column, out of how many.
export function sideBySide(blocks, leastMins) {
  const out = new Map();
  let group = [], ends = [], until = -Infinity;
  const close = () => { group.forEach(b => { out.get(b).lanes = ends.length; }); group = []; ends = []; };
  [...blocks].sort((a, b) => a.startMin - b.startMin).forEach(b => {
    if (b.startMin >= until) close();
    const end = Math.max(b.endMin, b.startMin + leastMins), free = ends.findIndex(e => e <= b.startMin);
    const lane = free === -1 ? ends.length : free;
    ends[lane] = end;
    until = Math.max(until, end);
    group.push(b);
    out.set(b, { lane, lanes: 1 });
  });
  close();
  return out;
}

// The stretches of the day the timeline draws. Whole hours around each
// session; sessions closer than GAP_FOLD_HOURS share a stretch, and a longer
// empty gap between stretches is folded into one line instead of drawn as
// empty hours (2026-12-10: a 9am and an 11pm session made 16 hours of blank
// grid to scroll past). Each stretch is at least MIN_STRETCH_HOURS tall, so a
// short session isn't a sliver. [] when there are no sessions.
export const GAP_FOLD_HOURS = 3;
export const MIN_STRETCH_HOURS = 2;
export function timelineStretches(sessions) {
  const out = [];
  [...(sessions || [])].sort((a, b) => a.startMin - b.startMin).forEach(s => {
    const from = Math.floor(s.startMin / 60);
    const to = Math.max(Math.ceil(s.endMin / 60), from + 1);
    const last = out[out.length - 1];
    if (last && from - last.toHour < GAP_FOLD_HOURS) {
      last.toHour = Math.max(last.toHour, to);
      last.sessions.push(s);
    } else {
      out.push({ fromHour: from, toHour: to, sessions: [s] });
    }
  });
  // Padding by at most one hour can't reach the next stretch: stretches are
  // at least GAP_FOLD_HOURS apart.
  out.forEach(r => { if (r.toHour - r.fromHour < MIN_STRETCH_HOURS) r.toHour = r.fromHour + MIN_STRETCH_HOURS; });
  return out;
}

// The same stretches with some empty hours opened, to add something in them:
// `ranges` ([{ fromHour, toHour }]) are drawn too, joined to what they touch.
export function withOpened(stretches, ranges) {
  const out = [];
  [...stretches, ...ranges.map(r => ({ ...r, sessions: [] }))].sort((a, b) => a.fromHour - b.fromHour).forEach(r => {
    const last = out[out.length - 1];
    if (last && r.fromHour <= last.toHour) {
      last.toHour = Math.max(last.toHour, r.toHour);
      last.sessions.push(...r.sessions);
    } else out.push({ ...r, sessions: [...r.sessions] });
  });
  return out;
}

// --- Weeks (H5, 2026-12-11) -------------------------------------------------
// A week runs Monday to Sunday (ISO 8601). Dates are YYYY-MM-DD, local time.

const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// The date `n` days after `date` (negative: before). Through noon, so a
// daylight-saving change can't land it on the wrong day.
export function addDays(date, n) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

// The Monday of the week holding `date`.
export function weekStart(date) {
  const dow = new Date(`${date}T12:00:00`).getDay(); // 0 = Sunday
  return addDays(date, -((dow + 6) % 7));
}

// Any run of days added up as History shows it, built from the same day
// records as the Day view (corrections included), so a week or a month can
// never disagree with its days. `upTo` (inclusive) cuts the run short: the
// current week or month counts only to today, "by this point last week" only
// to the same weekday. Days after it are listed but not counted.
export function spanRecord(dates, { history = [], today = null, ledger = [], upTo = null } = {}) {
  const days = [];
  const areaTotals = {};
  let total100 = 0, drifted100 = 0, tasksDone = 0, sessions = 0, sessionMins = 0;
  for (const date of dates) {
    const counted = !upTo || date <= upTo;
    const rec = counted ? dayRecord(date, { history, today, ledger }) : null;
    const areas = rec ? rec.areas : [];
    const hours = rec ? rec.totalHours : 0;
    const done = rec ? rec.tasks.filter(t => t.done).length + rec.quick.length : 0;
    days.push({ date, rec, areas, hours, done, counted });
    if (!rec) continue;
    areas.forEach(a => { areaTotals[a.category] = (areaTotals[a.category] || 0) + h100(a.hours); });
    total100 += h100(rec.totalHours);
    drifted100 += h100(rec.driftedHours);
    tasksDone += done;
    sessions += rec.sessions.length;
    sessionMins += rec.sessions.reduce((a, s) => a + s.minutes, 0);
  }
  const areas = Object.entries(areaTotals)
    .filter(([, v]) => v > 0)
    .map(([category, v]) => ({ category, hours: v / 100 }))
    .sort((a, b) => b.hours - a.hours);
  return {
    days,
    areas,
    totalHours: total100 / 100,
    driftedHours: drifted100 / 100,
    tasksDone,
    sessions,
    sessionMins: Math.round(sessionMins),
    // Days with any hours in them: "the days you showed up for" (Month).
    daysWithHours: days.filter(d => d.hours > 0).length,
    // Days that did what they set out to (H7). No count of the ones that
    // didn't: nothing reports falling short.
    countedDays: days.filter(d => d.rec && d.rec.intentions && d.rec.intentions.counted).length,
    empty: days.every(d => !d.rec || d.rec.empty),
  };
}

// One week, Monday to Sunday.
export function weekRecord(start, opts = {}) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return { start, end: dates[6], ...spanRecord(dates, opts) };
}

// This week next to last week, worded as a picture, never a score: within
// SAME_WEEK_MARGIN either way reads as "about the same". Returns
// { kind: 'none' | 'same' | 'more' | 'less', diff } (diff in hours, ≥ 0).
export const SAME_WEEK_MARGIN = 0.1; // a tenth of last week, and at least half an hour
export function compareWeeks(thisHours, lastHours) {
  if (!(lastHours > 0)) return { kind: 'none', diff: 0 };
  const diff = Math.round((thisHours - lastHours) * 100) / 100;
  if (Math.abs(diff) <= Math.max(0.5, lastHours * SAME_WEEK_MARGIN)) return { kind: 'same', diff: Math.abs(diff) };
  return { kind: diff > 0 ? 'more' : 'less', diff: Math.abs(diff) };
}

// --- Months (H6, 2026-12-11) ------------------------------------------------
// A month is named by its first day, YYYY-MM-01.

export const monthStart = date => `${date.slice(0, 7)}-01`;

// The first day of the month `n` months after the one holding `date`.
export function addMonths(date, n) {
  const d = new Date(`${monthStart(date)}T12:00:00`);
  d.setMonth(d.getMonth() + n);
  return ymd(d);
}

export function monthDates(date) {
  const first = monthStart(date);
  const next = addMonths(first, 1);
  const dates = [];
  for (let d = first; d < next; d = addDays(d, 1)) dates.push(d);
  return dates;
}

export function monthRecord(date, opts = {}) {
  const dates = monthDates(date);
  return { start: dates[0], end: dates[dates.length - 1], ...spanRecord(dates, opts) };
}

// How deeply a day is shaded in the month calendar: 0 for nothing logged,
// then 1–SHADE_LEVELS against `scale` (the month's busiest day, never below
// MIN_SHADE_SCALE_HOURS, so a month of short days isn't painted dark). Any
// hours at all get at least the lightest shade: a small day still shows.
export const SHADE_LEVELS = 4;
export const MIN_SHADE_SCALE_HOURS = 4;
export function shadeLevel(hours, busiest) {
  if (!(hours > 0)) return 0;
  const scale = Math.max(MIN_SHADE_SCALE_HOURS, busiest || 0);
  return Math.min(SHADE_LEVELS, Math.max(1, Math.ceil((hours / scale) * SHADE_LEVELS)));
}
