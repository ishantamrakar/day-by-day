// UI: when hand-added time happened: a slim strip of today, with what's
// already on it and the time being added as a block.
//
// It never asks for anything (maintainer, 2026-12-26). Left alone, the block
// sits at the latest free moment and saves as "about"; moving it, or "Just
// now", makes it exact. The rules, and why the two differ: js/core/hand-times.js.
//
// The block moves by its middle and changes length by the grip at each end
// (maintainer, 2026-12-28: with bare edges, dragging seemed only to move it).
// The grips are the strip's length control: don't add another beside it.
//
// Knows no app state: the caller gives it the day, and tells it how long
// (setLength); it tells the caller when an edge changes that (onLength). The
// length itself is picked in js/ui/time-picker.js.

import { formatHours } from '../core/format.js';
import { MIN, STEP_MIN, endsNow, latestSpan, nearestSpan, snap, stepSpan, stretchSpan } from '../core/hand-times.js';

const HOUR = 60 * MIN;
const SHOWN_HOURS = 6;     // at least this much of the day is on the strip
const REACH_HOURS = 3;     // how much more shows when a block is taken to its start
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
  let home = null; // where a guess goes back to, when it was opened with one

  const root = el('div', 'day-strip'), track = el('div', 'day-strip-track'), hours = el('div', 'day-strip-hours');
  // Everything on the time scale is in `plane`: narrower than the track, so a
  // grip outside a block that ends now still has somewhere to be.
  const plane = el('div', 'day-strip-plane'), taken = el('div', 'day-strip-taken'), scale = el('div', 'day-strip-scale');
  const holder = el('div', 'day-strip-span'), block = el('div', 'day-strip-block'), times = el('div', 'day-strip-times');
  const grips = { start: el('div', 'day-strip-grip'), end: el('div', 'day-strip-grip day-strip-grip--end') };
  const foot = el('div', 'day-strip-foot'), words = el('span', 'day-strip-words');
  const button = el('button', 'day-strip-btn');
  button.type = 'button';
  words.setAttribute('role', 'status');
  if (color) root.style.setProperty('--cat-color', color);
  // Beside each other, not the grips inside the block: a slider's children
  // don't exist for a screen reader.
  holder.append(grips.start, block, grips.end);
  times.setAttribute('aria-hidden', 'true'); // the words under the strip say it
  plane.append(taken, holder, times);
  track.append(plane);
  hours.append(scale);
  foot.append(words, button);
  root.append(track, hours, foot);

  // The day, its end snapped to a whole minute like every time shown.
  const today = () => { const d = day(); return { from: d.from, to: Math.floor(d.now / MIN) * MIN, busy: d.busy, usual: d.usual }; };
  const guess = d => (home !== null ? nearestSpan(d, mins, home) : d.usual == null ? latestSpan(d, mins) : nearestSpan(d, mins, d.usual));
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
    // Only what's behind the block is drawn again: taken off the page, the
    // block would lose the keyboard's place on it.
    taken.replaceChildren(...d.busy.filter(b => b.end > r.from).map(b => {
      const n = put(el('span', 'day-strip-busy'), { start: Math.max(b.start, r.from), end: b.end });
      if (b.color) n.style.setProperty('--cat-color', b.color);
      n.title = `${b.name}, ${clock(b.start)} – ${clock(b.end)}`;
      return n;
    }));
    holder.hidden = !span;
    if (span) {
      put(holder, span);
      times.style.setProperty('--mid', x((span.start + span.end) / 2));
    }
    const every = [1, 2, 3, 4, 6].find(n => (r.to - r.from) / HOUR / n <= 5) || 6;
    scale.replaceChildren();
    for (let t = r.from; t < r.to - HOUR / 3; t += every * HOUR) {
      const n = el('span', '', new Date(t).toLocaleTimeString([], { hour: 'numeric' }));
      n.style.left = x(t);
      scale.append(n);
    }
    const when = span && `${clock(span.start)} – ${clock(span.end)}`;
    root.classList.toggle('day-strip--about', about);
    words.textContent = !mins ? (d.usual == null ? 'Your day so far' : 'That day') : span ? (about ? `About ${when}` : when) : `No free stretch that long ${d.usual == null ? 'today' : 'that day'}. It saves without a time.`;
    button.hidden = !span;
    button.textContent = !about ? 'Not sure when' : span && isNow(span, d) ? 'Just now' : 'That\'s right';
    times.textContent = when || '';
    const said = (n, at, text) => {
      n.setAttribute('aria-valuemax', String(Math.round((d.to - d.from) / MIN)));
      n.setAttribute('aria-valuenow', String(at === null ? 0 : Math.round((at - d.from) / MIN)));
      n.setAttribute('aria-valuetext', at === null ? '' : text);
    };
    said(block, span && span.start, when && `${about ? 'about ' : ''}${clock(span.start)} to ${clock(span.end)}`);
    Object.entries(grips).forEach(([edge, n]) => said(n, span && span[edge], span && `${clock(span[edge])}, ${formatHours(mins / 60)} long`));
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
    span = { start: next.start, end: next.end };
    about = !!next.about;
    if (about) home = span.start;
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
  // Take the block to move it, a grip to change how long; press anywhere else
  // on the strip and the block goes there. What takes hold where, also around
  // a block a few pixels wide, is style.css § day-strip-grip: the cursor and
  // the press can't disagree.
  track.addEventListener('pointerdown', e => {
    if (!span || e.button || !e.isPrimary) return;
    e.preventDefault();
    const hit = e.target === grips.start ? 'start' : e.target === grips.end ? 'end' : e.target === block ? 'move' : 'jump';
    (grips[hit] || block).focus({ preventScroll: true });
    const box = plane.getBoundingClientRect(), r = range(today()), perMs = box.width / (r.to - r.from);
    drag = { hit, x: e.clientX, span, perMs, moved: false };
    track.setPointerCapture(e.pointerId);
    if (hit === 'jump') place(nearestSpan(today(), mins, snap(r.from + (e.clientX - box.left) / perMs - mins * MIN / 2)));
  });
  track.addEventListener('pointermove', e => {
    if (!drag || drag.hit === 'jump') return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < DRAG_PX) return;
    drag.moved = true;
    root.classList.add('day-strip--dragging');
    root.classList.toggle('day-strip--sizing', drag.hit !== 'move');
    const by = dx / drag.perMs, d = today();
    if (drag.hit === 'move') { place(nearestSpan(d, mins, snap(drag.span.start + by))); return; }
    // The length goes in 5s, not the clock time: beside an end at 3:07 the
    // amount would otherwise read 37m.
    const other = drag.span[drag.hit === 'start' ? 'end' : 'start'];
    place(stretchSpan(d, drag.span, drag.hit, other + snap(drag.span[drag.hit] + by - other), maxMins()));
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    root.classList.remove('day-strip--dragging', 'day-strip--sizing');
    // Taken to where the strip begins: earlier hours come into view.
    const d = today(), r = range(d);
    if (span && !about && span.start - r.from < STEP_MIN * MIN && r.from > d.from) { shownFrom = r.from - REACH_HOURS * HOUR; paint(); }
  };
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);

  // Three sliders: when, and each end.
  const slider = (n, label, onStep) => {
    n.tabIndex = 0;
    n.setAttribute('role', 'slider');
    n.setAttribute('aria-label', label);
    n.setAttribute('aria-valuemin', '0');
    n.addEventListener('keydown', e => {
      const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!dir || !span) return;
      e.preventDefault();
      place(onStep(dir, e));
    });
  };
  const pull = (edge, dir) => stretchSpan(today(), span, edge, span[edge] + dir * STEP_MIN * MIN, maxMins());
  slider(block, 'When it happened. Arrow keys move it, Shift and arrow keys change how long', (dir, e) => (e.shiftKey ? pull('end', dir) : stepSpan(today(), span, dir)));
  slider(grips.start, 'Start', dir => pull('start', dir));
  slider(grips.end, 'End', dir => pull('end', dir));

  paint();
  // place: a time already chosen elsewhere (a drag on History's timeline, or an
  // entry being changed, which may still be `about`).
  return { el: root, setLength, place, getSpan: () => span && { ...span, about } };
}
