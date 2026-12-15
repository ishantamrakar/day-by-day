// Core: day insights (H7): good spells of focus, the day's rhythm, and the
// hours your good spells tend to fall in.
//
// PORTABLE — no DOM, no browser APIs.
//
// A good spell (maintainer, 2026-12-11): a run of focus sessions you keep
// coming back to. At least SPELL_MIN_MINS from first start to last end, no
// break longer than SPELL_MAX_BREAK_MINS, and at least SPELL_MIN_FOCUSED of
// that span focused. Breaks are part of good focus, so they don't end it.
// Until H7b (same day) this was a "strong stretch", 50 focused minutes in any
// hour: the maintainer found an hour too short to call a good spell.
//
// The evidence (maintainer, 2026-12-11): focus sessions, and journal entries.
// A session's focused minutes are its length × its focus % (set at wrap-up),
// spread evenly over its exact start–end; two sessions at once can't count a
// minute twice. A journal entry written during a break shows you were still
// at it: the break is measured either side of it (`marks`), though only
// sessions add focused time. Left out: hours typed in by hand (their record's
// time is when they were typed, not worked), sessions recorded before start
// times were kept (approximate), and sessions closed automatically (no focus %
// was ever given). docs/features.md § History.

export const SPELL_MIN_MINS = 120;
export const SPELL_MAX_BREAK_MINS = 20;
export const SPELL_MIN_FOCUSED = 0.75;
export const RHYTHM_SLOT_MINS = 15;

const MIN = 60000;

// Sessions that can be placed and weighed, as { start, end, share }.
function usable(sessions) {
  return (sessions || [])
    .filter(s => s && !s.approximate && s.end > s.start && s.session && !s.session.unattended
      && Number.isFinite(Number(s.session.focusPct)))
    .map(s => ({ start: s.start, end: s.end, share: Math.min(1, Math.max(0, Number(s.session.focusPct) / 100)) }))
    .sort((a, b) => a.start - b.start);
}

// Focused minutes in [from, to): each minute's share capped at 1, so
// overlapping sessions don't add up past the clock.
function focusedIn(list, from, to) {
  let total = 0;
  for (let t = from; t < to; t += MIN) {
    let m = 0;
    list.forEach(s => {
      const a = Math.max(s.start, t), b = Math.min(s.end, t + MIN, to);
      if (b > a) m += s.share * ((b - a) / MIN);
    });
    total += Math.min(1, m);
  }
  return total;
}

// The longest stretch with nothing in it between `from` and `to`: journal
// entries in between split the break.
function longestBreak(from, to, marks) {
  if (to <= from) return 0;
  const points = [from, ...(marks || []).filter(m => m > from && m < to).sort((a, b) => a - b), to];
  let longest = 0;
  for (let i = 1; i < points.length; i++) longest = Math.max(longest, points[i] - points[i - 1]);
  return longest;
}

function spellOf(list) {
  const start = list[0].start;
  const end = Math.max(...list.map(s => s.end));
  const spanMins = (end - start) / MIN;
  const focused = focusedIn(list, start, end);
  return {
    spell: { start, end, spanMins, focusedMins: Math.round(focused), sessions: list.length },
    ok: spanMins >= SPELL_MIN_MINS && focused >= spanMins * SPELL_MIN_FOCUSED - 1e-6,
  };
}

// `sessions`: a day record's sessions ({ session, start, end, approximate }).
// `marks`: times (ms) of journal entries that day.
// Returns [{ start, end, spanMins, focusedMins, sessions }], in order.
//
// Sessions split into runs wherever a break is longer than allowed. A run
// that falls short of the focus share as a whole may still hold a good spell
// (a great morning with a scattered tail): the longest stretch of consecutive
// sessions within it that qualifies is the spell, and what's left either side
// is looked at the same way.
export function goodSpells(sessions, marks = []) {
  const list = usable(sessions);
  const runs = [];
  list.forEach(s => {
    const run = runs[runs.length - 1];
    const runEnd = run ? Math.max(...run.map(x => x.end)) : -Infinity;
    if (run && longestBreak(runEnd, s.start, marks) <= SPELL_MAX_BREAK_MINS * MIN) run.push(s);
    else runs.push([s]);
  });
  const out = [];
  const take = run => {
    if (!run.length) return;
    let best = null;
    for (let i = 0; i < run.length; i++) {
      for (let j = i; j < run.length; j++) {
        const r = spellOf(run.slice(i, j + 1));
        if (r.ok && (!best || r.spell.spanMins > best.spell.spanMins)) best = { i, j, spell: r.spell };
      }
    }
    if (!best) return;
    take(run.slice(0, best.i));
    out.push(best.spell);
    take(run.slice(best.j + 1));
  };
  runs.forEach(take);
  return out.sort((a, b) => a.start - b.start);
}

// The day's rhythm: focused minutes in each RHYTHM_SLOT_MINS slot from
// `dayStart` (local midnight), over `hours` hours. Sessions past the range
// are cut at its end.
export function dayRhythm(sessions, dayStart, hours = 24) {
  const list = usable(sessions);
  const slots = Math.round((hours * 60) / RHYTHM_SLOT_MINS);
  return Array.from({ length: slots }, (_, i) => {
    const from = dayStart + i * RHYTHM_SLOT_MINS * MIN;
    return Math.round(focusedIn(list, from, from + RHYTHM_SLOT_MINS * MIN) * 10) / 10;
  });
}

// When good spells tend to happen, across days. `days`: [{ dayStart, spells }].
// Returns { byHour: [24 minutes], days, peak }: peak is the BEST_HOURS_WINDOW-
// hour window holding the most spell time ({ from, to } in hours), or null
// until there's enough to say, spells on at least BEST_HOURS_MIN_DAYS days.
export const BEST_HOURS_WINDOW = 2;
export const BEST_HOURS_MIN_DAYS = 2;
export function bestHours(days) {
  const byHour = new Array(24).fill(0);
  let withSpells = 0;
  (days || []).forEach(({ dayStart, spells }) => {
    if (!spells || !spells.length) return;
    withSpells++;
    spells.forEach(sp => {
      for (let h = 0; h < 24; h++) {
        const a = Math.max(sp.start, dayStart + h * 3600e3), b = Math.min(sp.end, dayStart + (h + 1) * 3600e3);
        if (b > a) byHour[h] += (b - a) / MIN;
      }
    });
  });
  let peak = null;
  if (withSpells >= BEST_HOURS_MIN_DAYS) {
    let bestSum = 0;
    for (let h = 0; h + BEST_HOURS_WINDOW <= 24; h++) {
      const sum = byHour.slice(h, h + BEST_HOURS_WINDOW).reduce((x, y) => x + y, 0);
      if (sum > bestSum) { bestSum = sum; peak = { from: h, to: h + BEST_HOURS_WINDOW }; }
    }
  }
  return { byHour: byHour.map(m => Math.round(m)), days: withSpells, peak };
}

// The life area a good spell is in right now: that of its latest session
// (by when it ended), so switching areas mid-spell moves the glow with you
// (maintainer, 2026-12-15). `sessions` as for goodSpells. 'general' if a
// session has none.
export function spellArea(sessions, spell) {
  if (!spell) return null;
  let latest = null;
  (sessions || []).forEach(s => {
    if (!s || s.start < spell.start || s.start > spell.end) return;
    if (!latest || s.end >= latest.end) latest = s;
  });
  return latest ? ((latest.session && latest.session.category) || 'general') : null;
}

// The good spell you're still in, between sessions: its last session (or a
// journal entry after it) was no more than SPELL_MAX_BREAK_MINS ago, so the
// next session would continue it. For the glow at the top of the app.
// Returns { spell, until } (until: when it ends if nothing else happens), or
// null.
export function activeSpell(sessions, marks, now) {
  const spells = goodSpells(sessions, marks);
  const sp = spells[spells.length - 1];
  if (!sp || now < sp.start) return null;
  let last = sp.end;
  (marks || []).filter(m => m > sp.end && m <= now).sort((a, b) => a - b).forEach(m => {
    if (m - last <= SPELL_MAX_BREAK_MINS * MIN) last = m;
  });
  const until = last + SPELL_MAX_BREAK_MINS * MIN;
  return now <= until ? { spell: sp, until } : null;
}
