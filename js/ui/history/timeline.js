// UI: History → Day's timeline: focus sessions, and time added by hand that
// says when, as blocks on an hour scale. One stretch per cluster; long empty
// gaps are folded into a line that opens when tapped, to add something in them.
//
// DOM. Not portable. Dragging on it is ./timeline-drag.js; what a day holds is
// worked out in js/core/history.js. docs/features.md § History.

import { timelineStretches, withOpened, sideBySide, dayStartMs } from '../../core/history.js';
import { formatHours } from '../../core/format.js';
import { goodSpells } from '../../core/insights.js';
import { makeDraggable } from './timeline-drag.js';
import { areaLabel } from '../area-icon.js';
import { icon } from '../icons.js';

// Height of one hour on the timeline. A 15-minute session is then 14px, still
// a visible block; shorter ones get MIN_BLOCK_PX.
export const HOUR_PX = 56;
const MIN_BLOCK_PX = 22;
// Below this a block can't hold its name above its times (two lines), so it
// puts them on one line: a 30-minute session used to show half its name.
const TWO_LINE_PX = 40;
// A day with nothing on it still needs somewhere to drag.
const PLAIN = { fromHour: 8, toHour: 18 };
const PLAIN_TODAY_HOURS = 8;
// What "Earlier hours" and "Later hours" open first; the night only after that.
const EARLY_HOUR = 6, LATE_HOUR = 22;

let categoryOf = null;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const hourLabel = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric' });
export const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// rec: the day's record, or null for a day with nothing.
// times() → { from, now, busy }: the day as app.js dayTimes gives it.
// opened: hours opened so far, [{ fromHour, toHour }]; onOpen(range) adds one.
// onDraw(span, range): a block was drawn, in that stretch. onPlace(block, span): an "about" one was moved.
// onEdit(block): one added by hand was tapped.
export function buildTimeline({ rec, date, times, opened, onOpen, onDraw, onPlace, onEdit, getCategoryById }) {
  categoryOf = getCategoryById;
  const box = el('div', 'history-timeline-all');
  // Hours that don't say when, and journal entries, are ticks (H7b): they join
  // the stretches so the timeline reaches them, as zero-length items.
  const ticks = ((rec && rec.logs) || []).map(l => ({ tick: true, log: l, startMin: l.atMin, endMin: l.atMin }));
  const placed = rec ? rec.placed : [];
  const day = times(), dayStart = dayStartMs(date);
  const lastHour = Math.min(24, Math.max(1, Math.ceil((day.now - day.from) / 3600e3)));
  let stretches = timelineStretches(rec ? [...rec.sessions, ...placed, ...ticks] : []);
  if (!stretches.length) {
    if (rec && !rec.empty) box.appendChild(el('p', 'history-day-none', 'Nothing with a time on it this day.'));
    box.appendChild(el('p', 'history-timeline-hint', matchMedia('(hover: none)').matches
      ? 'Press and hold, then drag, to add something.' : 'Drag across the hours to add something.'));
    stretches = [rec && rec.isToday ? { fromHour: Math.max(0, lastHour - PLAIN_TODAY_HOURS), toHour: lastHour, sessions: [] } : { ...PLAIN, sessions: [] }];
  }
  stretches = withOpened(stretches, opened);
  const spells = rec ? goodSpells(rec.sessions, rec.marks) : [];

  const opener = (cls, text, range) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.insertAdjacentHTML('beforeend', icon('caret-down', 12));
    b.title = 'Show these hours';
    b.addEventListener('click', e => onOpen(range, e.detail === 0));
    return b;
  };
  const first = stretches[0].fromHour, last = stretches[stretches.length - 1].toHour;
  if (first > 0) box.appendChild(opener('history-timeline-more earlier', 'Earlier hours', { fromHour: first > EARLY_HOUR ? EARLY_HOUR : 0, toHour: first }));
  stretches.forEach((r, i) => {
    if (i > 0) {
      const from = stretches[i - 1].toHour;
      box.appendChild(opener('history-timeline-fold', `${r.fromHour - from} hours between`, { fromHour: from, toHour: r.fromHour }));
    }
    const tl = buildStretch(r, dayStart, spells, onEdit);
    makeDraggable(tl, {
      times, hourPx: HOUR_PX, fromHour: r.fromHour, toHour: r.toHour,
      placedOf: id => placed.find(p => p.id === id),
      words: span => `${clock(span.start)}–${clock(span.end)} · ${formatHours((span.end - span.start) / 3600e3, '0m')}`,
      onDraw: span => onDraw(span, { fromHour: r.fromHour, toHour: r.toHour }), onPlace,
    });
    box.appendChild(tl);
  });
  if (last < lastHour) box.appendChild(opener('history-timeline-more', 'Later hours', { fromHour: last, toHour: last < LATE_HOUR ? Math.min(LATE_HOUR, lastHour) : lastHour }));
  return box;
}

function buildStretch(r, dayStart, spells, onEdit) {
  const tl = el('div', 'history-timeline');
  // Good spells (H7b) as one soft band behind their sessions, breaks
  // included, labelled at the top.
  const hourOf = ms => (ms - dayStart) / 3600e3;
  spells.forEach(sp => {
    const from = Math.max(r.fromHour, hourOf(sp.start)), to = Math.min(r.toHour, hourOf(sp.end));
    if (to <= from) return;
    const band = el('div', 'history-spell-band');
    band.style.top = `${(from - r.fromHour) * HOUR_PX}px`;
    band.style.height = `${(to - from) * HOUR_PX}px`;
    band.title = `A good spell: ${clock(sp.start)}–${clock(sp.end)}`;
    tl.appendChild(band);
  });
  tl.dataset.from = String(r.fromHour);
  tl.style.height = `${(r.toHour - r.fromHour) * HOUR_PX}px`;
  for (let h = r.fromHour; h <= r.toHour; h++) {
    const line = el('div', 'history-timeline-hour');
    line.style.top = `${(h - r.fromHour) * HOUR_PX}px`;
    // Hours only ("9 AM"), and the line where the day turns says so: a
    // "12:00 AM +1" label didn't fit the phone's label column (2026-12-10).
    const label = h === 24 || h === 0 ? 'Midnight' : hourLabel(dayStart + h * 3600e3);
    line.appendChild(el('span', 'history-timeline-hour-label', label));
    tl.appendChild(line);
  }
  const blocks = r.sessions.filter(s => !s.tick), lanes = sideBySide(blocks, (MIN_BLOCK_PX / HOUR_PX) * 60);
  r.sessions.filter(s => s.tick).forEach(s => tl.appendChild(logTick(s.log, r.fromHour)));
  blocks.forEach(s => {
    const block = s.session ? sessionBlock(s, r.fromHour) : placedBlock(s, r.fromHour, onEdit), { lane, lanes: of } = lanes.get(s);
    if (of > 1) { block.style.setProperty('--lane', lane); block.style.setProperty('--lanes', of); }
    tl.appendChild(block);
  });
  return tl;
}

// Hours that don't say when, or a journal entry: a small mark at that moment at
// the timeline's edge, saying what on hover/focus.
function logTick(log, fromHour) {
  const tick = el('span', 'history-log-tick');
  if (log.kind === 'journal') tick.classList.add('journal');
  else tick.style.setProperty('--cat-color', categoryOf(log.category).color);
  tick.style.top = `${(log.atMin / 60 - fromHour) * HOUR_PX}px`;
  const label = log.kind === 'journal'
    ? `Journal entry at ${clock(log.at)}`
    : `${formatHours(log.hours, '0m')} logged for ${log.name || 'a task'} at ${clock(log.at)}`;
  tick.title = label;
  tick.setAttribute('aria-label', label);
  tick.setAttribute('role', 'img');
  return tick;
}

// A block at its place on the hour scale, in its area's colour.
function blockAt(s, cat, fromHour) {
  const block = el('div', 'history-session');
  block.style.setProperty('--cat-color', cat.color);
  block.style.top = `${(s.startMin / 60 - fromHour) * HOUR_PX}px`;
  const height = Math.max(MIN_BLOCK_PX, ((s.endMin - s.startMin) / 60) * HOUR_PX);
  block.style.height = `${height}px`;
  if (height < TWO_LINE_PX) block.classList.add('compact');
  return block;
}
export const spanWords = s => `${clock(s.start)}–${clock(s.end)}${s.crossesMidnight ? ' +1' : ''} · ${formatHours(s.minutes / 60, '0m')}`;

// Time added by hand. Fainter with "About" when nobody said when it was: the
// app's own guess must not look like a fact (js/core/hand-times.js).
// Tapping it changes or deletes it (maintainer, 2026-12-28).
function placedBlock(s, fromHour, onEdit) {
  const cat = categoryOf(s.category);
  const block = blockAt(s, cat, fromHour);
  block.classList.add('by-hand');
  if (s.about) { block.classList.add('about'); block.dataset.placed = s.id; }
  const name = s.name || 'A task', when = `${s.about ? 'About ' : ''}${spanWords(s)}`;
  block.append(areaLabel(cat, name, 13, 'history-session-name'), el('span', 'history-session-meta', when));
  block.title = `${name}, ${when}. Added by hand. ${s.about ? 'Drag it to when it really was, or click to change it.' : 'Click to change it.'}`;
  block.dataset.entry = s.id;
  block.tabIndex = 0;
  block.setAttribute('role', 'button');
  block.setAttribute('aria-label', `${name}, ${when}. Change or delete`);
  block.addEventListener('click', () => onEdit(s));
  block.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onEdit(s);
  });
  return block;
}

function sessionBlock(s, fromHour) {
  const ses = s.session;
  const cat = categoryOf(ses.category || 'general');
  const block = blockAt(s, cat, fromHour);
  if (s.approximate) block.classList.add('approximate');
  if (ses.unattended) block.classList.add('auto-closed');
  if (s.needsReview) block.classList.add('needs-review');
  block.dataset.session = s.key || '';

  const shared = ses.shares && ses.shares.length > 1 ? ` + ${ses.shares.length - 1} more` : '';
  block.appendChild(areaLabel(cat, `${ses.goalName || 'Focus'}${shared}`, 13, 'history-session-name'));
  let meta = spanWords(s);
  if (!ses.unattended && ses.focusPct != null) meta += ` · ${ses.focusPct}% focused`;
  block.appendChild(el('span', 'history-session-meta', meta));
  const notes = [];
  if (s.approximate) notes.push('approx.');
  if (ses.unattended) notes.push(s.needsReview ? 'closed automatically · needs a look' : 'closed automatically');
  if (notes.length) block.appendChild(el('span', 'history-session-note', notes.join(' · ')));
  block.title = s.approximate
    ? 'Recorded before start times were kept: placed from when it ended and how long it ran.'
    : ses.unattended ? 'Left running and closed automatically, counted up to your last activity.' : '';
  return block;
}
