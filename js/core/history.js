// Core: what History shows for one day, built from what the app stored.
//
// PORTABLE — no DOM, no browser APIs. Pure functions over the archive
// (state.js loadHistory) and the open day (state): same input, same output.
//
// Read-only on purpose (2026-12-10, H4a): History looks back, it never
// changes a day. Fixing hours on a past day is a later branch, through the
// hours record (js/core/ledger.js), never by editing the archive.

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

// One day as History shows it, or null if nothing was recorded that day.
// `today` is the open day's state: History shows it live.
export function dayRecord(date, { history = [], today = null } = {}) {
  const isToday = !!(today && today.date === date);
  const raw = isToday ? today : (history || []).find(d => d && d.date === date);
  if (!raw) return null;

  const dayStart = dayStartMs(date);
  const sessions = (raw.focusSessions || [])
    .map(session => {
      const span = sessionSpan(session);
      if (!span) return null;
      return {
        session,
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

  const item = x => ({ name: x.name || '', category: x.category || 'general', hours: Number(x.hours) || 0 });
  const tasks = (raw.goals || []).map(g => ({ ...item(g), done: (g.progress || 0) >= 100, progress: g.progress || 0 }));
  const quick = (raw.quickDone || []).map(item);
  const distractions = (raw.distractions || []).map(item);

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
    empty: !sessions.length && !tasks.length && !quick.length && !distractions.length
      && !(raw.successes || []).length && !(raw.failures || []).length,
  };
}

// Every day History can show, oldest first: the archive plus the open day.
export function recordedDays(history = [], todayDate = null) {
  const set = new Set((history || []).map(d => d && d.date).filter(Boolean));
  if (todayDate) set.add(todayDate);
  return [...set].sort();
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
