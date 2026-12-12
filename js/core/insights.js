// Core: day insights (H7, 2026-12-11): strong stretches of focus.
//
// PORTABLE — no DOM, no browser APIs.
//
// A strong stretch ("power hour", maintainer 2026-12-11): any rolling hour
// with at least STRONG_FOCUSED_MINS focused minutes in it. Rolling, not clock
// hours: a great spell from 10:30 to 11:30 sits half in two clock hours and
// would count in neither. A session's focused minutes are its length × its
// focus % (set at wrap-up), spread evenly over its exact start–end.
//
// Left out, because their time of day isn't known: hours typed in by hand,
// sessions recorded before start times were kept (approximate), and sessions
// closed automatically (no focus % was ever given). docs/features.md § History.

export const STRONG_WINDOW_MINS = 60;
export const STRONG_FOCUSED_MINS = 50;

const MIN = 60000;

// `sessions`: a day record's sessions ({ session, start, end, approximate }).
// Returns [{ start, end, focusedMins }] (ms, ms, whole minutes), in order.
export function strongStretches(sessions) {
  const usable = (sessions || []).filter(s => s && !s.approximate && s.end > s.start
    && s.session && !s.session.unattended && Number.isFinite(Number(s.session.focusPct)));
  if (!usable.length) return [];
  const t0 = Math.floor(Math.min(...usable.map(s => s.start)) / MIN) * MIN;
  const t1 = Math.ceil(Math.max(...usable.map(s => s.end)) / MIN) * MIN;
  // At least a full hour of grid: a 55-minute session, fully focused, has
  // 55 focused minutes in the hour that holds it, and counts.
  const n = Math.max(STRONG_WINDOW_MINS, Math.round((t1 - t0) / MIN));

  // Focused share of each minute. Two sessions at once (a second tab) can't
  // make a minute count twice: capped at 1.
  const density = new Float64Array(n);
  usable.forEach(s => {
    const share = Math.min(1, Math.max(0, Number(s.session.focusPct) / 100));
    for (let i = Math.floor((s.start - t0) / MIN); i < Math.ceil((s.end - t0) / MIN); i++) {
      const a = Math.max(s.start, t0 + i * MIN), b = Math.min(s.end, t0 + (i + 1) * MIN);
      if (b > a) density[i] += share * ((b - a) / MIN);
    }
  });
  for (let i = 0; i < n; i++) density[i] = Math.min(1, density[i]);

  // Every minute inside some qualifying hour is in a stretch.
  const inStretch = new Uint8Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += density[i];
    if (i >= STRONG_WINDOW_MINS) sum -= density[i - STRONG_WINDOW_MINS];
    // A hair of slack for float sums (50 minutes made of thirds).
    if (i >= STRONG_WINDOW_MINS - 1 && sum >= STRONG_FOCUSED_MINS - 1e-6) {
      inStretch.fill(1, i - STRONG_WINDOW_MINS + 1, i + 1);
    }
  }

  const out = [];
  for (let i = 0; i < n; i++) {
    if (!inStretch[i]) continue;
    let j = i;
    while (j + 1 < n && inStretch[j + 1]) j++;
    // Trim idle minutes at the edges: a stretch starts and ends in focus.
    let a = i, b = j;
    while (a < b && density[a] === 0) a++;
    while (b > a && density[b] === 0) b--;
    let focused = 0;
    for (let k = a; k <= b; k++) focused += density[k];
    // Whole minutes: times are shown to the minute.
    out.push({ start: t0 + a * MIN, end: t0 + (b + 1) * MIN, focusedMins: Math.round(focused) });
    i = j;
  }
  return out;
}
