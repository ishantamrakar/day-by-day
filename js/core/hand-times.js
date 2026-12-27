// Core: when hand-added time happened.
//
// PORTABLE — no DOM, no browser APIs.
//
// Time added by hand has an amount; since 2026-12-26 it can also say when.
// Its entry in the hours record carries `startedAt` and `endedAt`, and `about`
// when nobody confirmed them: the app offers "just now" by default, and must
// never pass that guess off as what the user said (maintainer). An exact time
// can say how you work (the garden); an "about" one can't.
//
// Times are ms. A span is { start, end }. A day's time never overlaps itself:
// a new span goes in the room its sessions and earlier hand-added time leave.

export const MIN = 60000;
export const STEP_MIN = 5;      // what a drag snaps to
const JUST_NOW_MS = 5 * MIN;

const floorMin = t => Math.floor(t / MIN) * MIN;

// The free stretches between `from` and `to`, earliest first.
export function freeStretches({ from, to, busy = [] }) {
  const out = [];
  let at = from;
  [...busy].filter(b => b.end > from && b.start < to).sort((a, b) => a.start - b.start).forEach(b => {
    if (b.start > at) out.push({ start: at, end: b.start });
    at = Math.max(at, b.end);
  });
  if (to > at) out.push({ start: at, end: to });
  return out;
}

// Where `mins` fit: each free stretch as the range its start may take.
const starts = (day, mins) => freeStretches(day)
  .map(s => ({ min: s.start, max: s.end - mins * MIN }))
  .filter(r => r.max >= r.min);
const spanAt = (start, mins) => ({ start, end: start + mins * MIN });

// The latest room for `mins`: ending now, or before whatever is already there.
// null when no free stretch is long enough.
export function latestSpan(day, mins) {
  const last = mins > 0 && starts(day, mins).pop();
  return last ? spanAt(Math.max(last.min, floorMin(last.max)), mins) : null;
}

// The room nearest to starting at `start`.
export function nearestSpan(day, mins, start) {
  let best = null;
  if (mins > 0) starts(day, mins).forEach(r => {
    const at = Math.min(r.max, Math.max(r.min, start));
    if (best === null || Math.abs(at - start) < Math.abs(best - start)) best = at;
  });
  return best === null ? null : spanAt(best, mins);
}

// One step earlier (-1) or later (1), over whatever is in the way.
export function stepSpan(day, span, dir) {
  const mins = (span.end - span.start) / MIN, want = span.start + dir * STEP_MIN * MIN;
  const rooms = starts(day, mins);
  const here = rooms.find(r => span.start >= r.min && span.start <= r.max);
  if (here && here[dir < 0 ? 'min' : 'max'] !== span.start) return spanAt(Math.min(here.max, Math.max(here.min, want)), mins);
  const next = dir < 0 ? rooms.filter(r => r.max < span.start).pop() : rooms.find(r => r.min > span.start);
  return next ? spanAt(dir < 0 ? next.max : next.min, mins) : span;
}

// An edge pulled to `t`: the span keeps its other end, at least `STEP_MIN` of
// length and no more than `maxMins`, and stops at what's beside it.
export function stretchSpan(day, span, edge, t, maxMins) {
  const room = freeStretches(day).find(s => s.start <= span.start && s.end >= span.end);
  if (!room) return span;
  const least = STEP_MIN * MIN, most = maxMins * MIN;
  if (edge === 'start') return { start: Math.max(room.start, span.end - most, Math.min(span.end - least, t)), end: span.end };
  return { start: span.start, end: Math.min(room.end, span.start + most, Math.max(span.start + least, t)) };
}

export const endsNow = (span, now) => now - span.end < JUST_NOW_MS;

// What's left of the time each item was given, from the hours record alone:
// Map of `kind|entity` → { chunks: [{ left, entry }], category }.
//
// The record is only appended to, so time taken away is a later entry. One that
// names what it takes (`of`, the Add time window) takes exactly that, and its
// undo puts it back. Anything else that goes down (hours typed over, before
// 2026-12-26; a corrected day) comes off the newest first, so the times never
// add up to more than the item has.
function replay(entries) {
  const items = new Map();
  entries.forEach(e => {
    const key = `${e.kind}|${e.entity}`;
    if (!items.has(key)) items.set(key, { chunks: [], taken: null, one: new Map(), category: null });
    const it = items.get(key);
    // Filed under another area: its times go along (app.js moveHours).
    if (e.source === 'move') { if (e.delta100 > 0) it.category = e.category; return; }
    if (e.source === 'undo' && e.of) {
      const was = it.one.get(e.of);
      if (was) it.chunks.splice(was.i, 0, was.c); // back where it was
      it.one.delete(e.of);
      return;
    }
    if (e.source === 'undo' && it.taken) { it.chunks = it.taken; it.taken = null; return; }
    if (e.delta100 > 0) {
      it.chunks.push({ left: e.delta100, entry: e });
      it.taken = null;
    } else if (e.of) {
      const i = it.chunks.findIndex(x => x.entry.id === e.of);
      if (i !== -1) it.one.set(e.of, { i, c: it.chunks.splice(i, 1)[0] });
    } else if (e.delta100 < 0) {
      it.taken = e.source === 'delete' ? it.chunks.map(c => ({ ...c })) : null;
      let off = -e.delta100;
      // A deleted focus session takes its own time, not the newest.
      const own = c => !!e.sessionId && c.entry.sessionId === e.sessionId;
      [...it.chunks].reverse().sort((a, b) => own(b) - own(a))
        .forEach(c => { const n = Math.min(off, c.left); c.left -= n; off -= n; });
      it.chunks = it.chunks.filter(c => c.left > 0);
    }
  });
  return items;
}

// When a chunk happened, or null when nobody knows.
function chunkSpan({ left, entry: e }) {
  if (!Number.isFinite(e.startedAt) || !(e.endedAt > e.startedAt)) return null;
  const end = left >= e.delta100 ? e.endedAt : e.startedAt + Math.round((e.endedAt - e.startedAt) * left / e.delta100);
  return { start: e.startedAt, end, about: !!e.about };
}

// The day's hand-added times that say when, earliest first:
// [{ id, entity, kind, name, category, start, end, about }].
export function handSpans(ledger, date) {
  const out = [];
  replay((ledger || []).filter(e => e && e.day === date && e.entity)).forEach(it => it.chunks.forEach(c => {
    const span = chunkSpan(c), e = c.entry;
    if (span) out.push({ id: e.id, entity: e.entity, kind: e.kind, name: e.name || '', category: it.category || e.category || 'general', ...span });
  }));
  return out.sort((a, b) => a.start - b.start);
}

// Everything one item's hours are made of, newest first:
// [{ id, hours100, at, source, sessionId, start?, end?, about? }]. Adds up to
// the item's hours. noItem entries (a corrected past day) aren't the item's.
export function itemTimes(ledger, entity) {
  if (!entity) return [];
  const out = [];
  replay((ledger || []).filter(e => e && e.entity === entity && !e.noItem)).forEach(it => it.chunks.forEach(c => {
    out.push({ id: c.entry.id, hours100: c.left, at: c.entry.at, source: c.entry.source, sessionId: c.entry.sessionId || null, ...chunkSpan(c) });
  }));
  return out.reverse().sort((a, b) => b.at - a.at);
}
