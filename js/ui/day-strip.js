// UI: when hand-added time happened: a slim strip of today, with what's
// already on it and the time being added as a block.
//
// It never asks for anything (maintainer, 2026-12-26). Left alone, the block
// sits at the latest free moment and saves as "about"; moving it, or "Just
// now", makes it exact. The rules, and why the two differ: js/core/hand-times.js.
//
// Knows no app state: the caller gives it the day, and tells it how long
// (setLength); it tells the caller when an edge changes that (onLength). The
// length itself is picked in js/ui/time-picker.js.

import { MIN, STEP_MIN, endsNow, latestSpan, nearestSpan, snap, stepSpan, stretchSpan } from '../core/hand-times.js';

const HOUR = 60 * MIN;
const SHOWN_HOURS = 6;     // at least this much of the day is on the strip
const REACH_HOURS = 3;     // how much more shows when a block is taken to its start
const REACH_PX = 24;       // how far beside a block still takes hold of an edge
const HOLD_PX = 12;        // at least this much either side of its middle moves it
const DRAG_PX = 4;

export const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const el = (tag, className, text) => {
  const n = document.createElement(tag);
  n.className = className;
  if (text) n.textContent = text;
  return n;
};

// day() → { from, now, busy: [{ start, end, color, name }] }, times in ms.
// On a past day `now` is its midnight, and `usual` is where the block goes until
// it's placed: the whole day shows, and nothing there is "just now".
// color: the area's. maxMins: the longest the caller can take.
export function makeDayStrip({ day, color, maxMins, onLength }) {
  let mins = 0, span = null, about = true, shownFrom = null, drag = null;

  const root = el('div', 'day-strip'), track = el('div', 'day-strip-track'), hours = el('div', 'day-strip-hours');
  const block = el('div', 'day-strip-block'), foot = el('div', 'day-strip-foot'), words = el('span', 'day-strip-words');
  const button = el('button', 'day-strip-btn');
  button.type = 'button';
  words.setAttribute('role', 'status');
  if (color) root.style.setProperty('--cat-color', color);
  block.append(el('span', 'day-strip-edge'), el('span', 'day-strip-edge day-strip-edge--end'));
  foot.append(words, button);
  root.append(track, hours, foot);

  // The day, its end snapped to a whole minute like every time shown.
  const today = () => { const d = day(); return { from: d.from, to: Math.floor(d.now / MIN) * MIN, busy: d.busy, usual: d.usual }; };
  const guess = d => (d.usual == null ? latestSpan(d, mins) : nearestSpan(d, mins, d.usual));
  const isNow = (s, d) => d.usual == null && endsNow(s, d.to);

  function range(d) {
    if (d.usual != null) return { from: d.from, to: d.to };
    if (shownFrom === null) {
      const first = Math.min(d.to - SHOWN_HOURS * HOUR, ...d.busy.map(b => b.start - HOUR), ...(span ? [span.start] : []));
      shownFrom = first;
    }
    if (span && span.start < shownFrom) shownFrom = span.start;
    const h = new Date(Math.max(d.from, shownFrom));
    h.setMinutes(0, 0, 0);
    return { from: h.getTime(), to: Math.max(d.to, h.getTime() + HOUR) };
  }

  function paint() {
    const d = today(), r = range(d), x = t => `${((t - r.from) / (r.to - r.from)) * 100}%`;
    const put = (n, s) => { n.style.left = x(s.start); n.style.width = `${((s.end - s.start) / (r.to - r.from)) * 100}%`; return n; };
    track.replaceChildren(...d.busy.filter(b => b.end > r.from).map(b => {
      const n = put(el('span', 'day-strip-busy'), { start: Math.max(b.start, r.from), end: b.end });
      if (b.color) n.style.setProperty('--cat-color', b.color);
      n.title = `${b.name}, ${clock(b.start)} – ${clock(b.end)}`;
      return n;
    }));
    // The same element throughout, or a drag would lose its pointer.
    if (span) track.append(put(block, span));
    const every = [1, 2, 3, 4, 6].find(n => (r.to - r.from) / HOUR / n <= 5) || 6;
    hours.replaceChildren();
    for (let t = r.from; t < r.to - HOUR / 3; t += every * HOUR) {
      const n = el('span', '', new Date(t).toLocaleTimeString([], { hour: 'numeric' }));
      n.style.left = x(t);
      hours.append(n);
    }
    const when = span && `${clock(span.start)} – ${clock(span.end)}`;
    root.classList.toggle('day-strip--about', about);
    words.textContent = !mins ? (d.usual == null ? 'Your day so far' : 'That day') : span ? (about ? `About ${when}` : when) : `No free stretch that long ${d.usual == null ? 'today' : 'that day'}. It saves without a time.`;
    button.hidden = !span;
    button.textContent = !about ? 'Not sure when' : span && isNow(span, d) ? 'Just now' : 'That\'s right';
    block.setAttribute('aria-valuetext', when ? `${about ? 'about ' : ''}${clock(span.start)} to ${clock(span.end)}` : '');
    if (span) block.setAttribute('aria-valuenow', String(Math.round((span.start - d.from) / MIN)));
    block.setAttribute('aria-valuemax', String(Math.round((d.to - d.from) / MIN)));
  }

  // Longer or shorter: untouched, it stays the latest free moment; placed, it
  // keeps its start, or its end when that was now.
  function setLength(next) {
    mins = Math.round(next);
    const d = today();
    if (!mins) { span = null; about = true; }
    else if (about || !span) { span = guess(d); about = true; }
    else span = nearestSpan(d, mins, isNow(span, d) ? span.end - mins * MIN : span.start);
    if (!span) about = true;
    paint();
  }

  function place(next) {
    if (!next) return;
    const was = mins;
    span = next;
    about = false;
    mins = Math.round((span.end - span.start) / MIN);
    paint();
    if (mins !== was) onLength(mins);
  }

  button.addEventListener('click', () => {
    if (about) about = false;
    else { about = true; span = guess(today()); }
    paint();
  });

  // ── By hand ──
  // Take the block to move it, an edge to change how long; press anywhere else
  // on the strip and the block goes there. Under a finger a short block is a
  // few pixels, so both reach past what's drawn.
  const at = e => { const b = track.getBoundingClientRect(), r = range(today()); return { px: e.clientX - b.left, perMs: b.width / (r.to - r.from), from: r.from }; };
  track.addEventListener('pointerdown', e => {
    if (!span || e.button || !e.isPrimary) return;
    e.preventDefault();
    block.focus({ preventScroll: true });
    const p = at(e), a = (span.start - p.from) * p.perMs, b = (span.end - p.from) * p.perMs;
    const off = p.px - (a + b) / 2, hold = Math.max((b - a) / 2 - 10, HOLD_PX);
    const hit = Math.abs(off) <= hold ? 'move' : Math.abs(off) <= Math.max((b - a) / 2, hold) + REACH_PX ? (off < 0 ? 'start' : 'end') : 'jump';
    drag = { hit, x: e.clientX, span, perMs: p.perMs, moved: false };
    track.setPointerCapture(e.pointerId);
    if (hit === 'jump') place(nearestSpan(today(), mins, snap(p.from + p.px / p.perMs - mins * MIN / 2)));
  });
  track.addEventListener('pointermove', e => {
    if (!drag || drag.hit === 'jump') return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < DRAG_PX) return;
    drag.moved = true;
    root.classList.add('day-strip--dragging');
    const by = dx / drag.perMs, d = today();
    if (drag.hit === 'move') place(nearestSpan(d, mins, snap(drag.span.start + by)));
    else place(stretchSpan(d, drag.span, drag.hit, snap(drag.span[drag.hit] + by), maxMins()));
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    root.classList.remove('day-strip--dragging');
    // Taken to where the strip begins: earlier hours come into view.
    const d = today(), r = range(d);
    if (span && !about && span.start - r.from < STEP_MIN * MIN && r.from > d.from) { shownFrom = r.from - REACH_HOURS * HOUR; paint(); }
  };
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);

  block.tabIndex = 0;
  block.setAttribute('role', 'slider');
  block.setAttribute('aria-label', 'When it happened. Arrow keys move it, Shift and arrow keys change how long');
  block.setAttribute('aria-valuemin', '0');
  block.addEventListener('keydown', e => {
    const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!dir || !span) return;
    e.preventDefault();
    const d = today();
    place(e.shiftKey ? stretchSpan(d, span, 'end', span.end + dir * STEP_MIN * MIN, maxMins()) : stepSpan(d, span, dir));
    block.focus({ preventScroll: true });
  });

  paint();
  // place: a time already chosen elsewhere (a drag on History's timeline).
  return { el: root, setLength, place, getSpan: () => span && { ...span, about } };
}
