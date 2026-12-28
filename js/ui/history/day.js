// UI: History → Day. Any recorded day: its focus sessions on a timeline,
// what got done, and its hours by life area. A past day can't be edited; its
// hours change only through a correction or a review (H4b, 2026-12-10), both
// entries in the hours record (window: ./correct.js). Today is edited on the
// Today page, as always.
//
// DOM. Not portable. What a day holds is worked out in js/core/history.js;
// this file only draws it. docs/features.md § History.

import { dayRecord, recordedDays, stepDay, timelineStretches, sideBySide, dayStartMs } from '../../core/history.js';
import { formatHours } from '../../core/format.js';
import { goodSpells } from '../../core/insights.js';
import { openCorrection } from './correct.js';
import { icon } from '../icons.js';
import { areaLabel } from '../area-icon.js';

// Height of one hour on the timeline. A 15-minute session is then 14px, still
// a visible block; shorter ones get MIN_BLOCK_PX.
const HOUR_PX = 56;
const MIN_BLOCK_PX = 22;
// Below this a block can't hold its name above its times (two lines), so it
// puts them on one line: a 30-minute session used to show half its name.
const TWO_LINE_PX = 40;

let ctx = null;
let selected = null; // YYYY-MM-DD, or null for the open day

// Phosphor CaretLeft / CaretRight (regular).
const CARET_LEFT = icon('caret-left', 18);
const CARET_RIGHT = icon('caret-right', 18);

export function configureDay(c) { ctx = c; }

// The day History opens on: the one last looked at, else the open day.
export const selectedDay = () => selected || ctx.getState().date;

export function showDay(date) { selected = date; }

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const longDate = date => new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
const hourLabel = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric' });
const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Draws the chosen day into `panel` (History's one tab panel).
export function renderDay(panel) {
  const state = ctx.getState();
  const history = ctx.loadHistory();
  const days = recordedDays(history, state.date);
  const date = selectedDay();
  const rec = dayRecord(date, { history, today: state, ledger: ctx.getLedger() });

  panel.innerHTML = '';
  const root = el('div', 'history-day');
  root.appendChild(buildNav(date, days));

  if (!rec || rec.empty) {
    const quiet = el('div', 'history-day-quiet');
    quiet.appendChild(el('p', 'history-day-quiet-title', rec && rec.isToday ? 'Nothing here yet today' : 'A quiet day'));
    quiet.appendChild(el('p', 'history-day-quiet-text', rec && rec.isToday
      ? 'What you work on today will show up here as you go.'
      : 'Nothing was recorded on this day. Rest counts too.'));
    root.appendChild(quiet);
    panel.appendChild(root);
    return;
  }

  root.appendChild(buildSummary(rec));
  const toReview = rec.sessions.filter(s => s.needsReview);
  if (toReview.length) root.appendChild(buildReview(rec, toReview));
  root.appendChild(buildTimeline(rec));
  const lists = el('div', 'history-day-lists history-col-side');
  addList(lists, 'Top 5', rec.tasks, (t, i) => taskRow(t, i, rec));
  addList(lists, 'Done Today', rec.quick, q => itemRow(q));
  addList(lists, '5 to Avoid', rec.distractions, d => itemRow(d));
  addList(lists, 'Wins', rec.wins, w => textRow(w));
  addList(lists, 'Lessons', rec.lessons, l => textRow(l));
  root.appendChild(lists);
  // Tucked away at the end, past days only (maintainer, 2026-12-10): changing
  // a finished day's hours should be possible, never casual.
  if (!rec.isToday) {
    const foot = el('div', 'history-day-correct');
    foot.appendChild(el('span', null, 'Something off in this day\'s hours? '));
    const link = el('button', 'history-day-correct-btn', 'Correct hours');
    link.type = 'button';
    link.addEventListener('click', () => correct(rec, null));
    foot.appendChild(link);
    root.appendChild(foot);
  }
  panel.appendChild(root);
}

function correct(rec, sessionKey) {
  openCorrection({
    rec,
    sessionKey,
    longDate: longDate(rec.date),
    getCategoryById: ctx.getCategoryById,
    onSave: c => { ctx.correctPastHours(c); rerender(); },
  });
}

// Sessions the app closed by itself, waiting for a look: keep, or correct.
function buildReview(rec, sessions) {
  const box = el('section', 'history-review');
  box.appendChild(el('h4', 'history-day-section-title', 'Needs a look'));
  sessions.forEach(s => {
    const ses = s.session;
    const cat = ctx.getCategoryById(ses.category || 'general');
    const card = el('div', 'history-review-item');
    card.dataset.session = s.key;
    card.style.setProperty('--cat-color', cat.color);
    const text = el('p', 'history-review-text');
    text.append(areaLabel(cat, ses.goalName || 'A session', 14),
      ` was left running and closed automatically, with ${formatHours(s.minutes / 60, '0m')} counted. Does that look right?`);
    card.appendChild(text);
    const actions = el('div', 'history-review-actions');
    const keep = el('button', 'btn btn-ghost history-review-keep', 'Looks right');
    keep.type = 'button';
    keep.addEventListener('click', () => {
      ctx.recordReview({ day: rec.date, sessionId: s.key, name: ses.goalName || '', category: ses.category || 'general' });
      rerender();
    });
    const fix = el('button', 'btn btn-primary history-review-fix', 'Correct it');
    fix.type = 'button';
    fix.addEventListener('click', () => correct(rec, s.key));
    actions.append(keep, fix);
    card.appendChild(actions);
    box.appendChild(card);
  });
  return box;
}

function rerender() {
  const panel = document.getElementById('history-panel');
  if (panel) renderDay(panel);
}

// ‹ date › and a date field to jump to any day.
function buildNav(date, days) {
  const nav = el('div', 'history-day-nav');
  const prev = stepDay(days, date, -1);
  const next = stepDay(days, date, 1);

  const arrow = (dir, target, label, svg) => {
    const b = el('button', 'history-day-step');
    b.type = 'button';
    b.dataset.step = dir;
    b.innerHTML = svg;
    b.setAttribute('aria-label', target ? `${label}: ${longDate(target)}` : label);
    b.title = target ? longDate(target) : label;
    b.disabled = !target;
    b.addEventListener('click', () => { if (target) { selected = target; rerender(); } });
    return b;
  };

  const heading = el('div', 'history-day-heading');
  const title = el('h3', 'history-day-title', longDate(date));
  title.id = 'history-day-title';
  heading.appendChild(title);
  if (date === ctx.getState().date) heading.appendChild(el('span', 'history-day-today', 'Today'));

  const pick = el('input', 'history-day-pick');
  pick.type = 'date';
  pick.value = date;
  if (days.length) { pick.min = days[0]; pick.max = days[days.length - 1]; }
  pick.setAttribute('aria-label', 'Go to a day');
  pick.addEventListener('change', () => {
    if (!pick.value) return;
    selected = pick.value;
    rerender();
  });

  nav.append(arrow('prev', prev, 'Earlier day', CARET_LEFT), heading, arrow('next', next, 'Later day', CARET_RIGHT), pick);
  return nav;
}

// "3h 20m across 2 areas", then one chip per area.
function buildSummary(rec) {
  const box = el('div', 'history-day-summary');
  const n = rec.areas.length;
  box.appendChild(el('p', 'history-day-total', rec.totalHours > 0
    ? `${formatHours(rec.totalHours, '0m')} across ${n} life area${n === 1 ? '' : 's'}`
    : 'No hours logged'));
  if (rec.driftedHours > 0) {
    box.appendChild(el('p', 'history-day-drift', `${formatHours(rec.driftedHours, '0m')} of it drifted, and that's part of the day too.`));
  }
  if (n) {
    const chips = el('ul', 'history-day-areas');
    rec.areas.forEach(a => {
      const cat = ctx.getCategoryById(a.category);
      const li = el('li', 'history-day-area');
      li.dataset.category = a.category;
      li.style.setProperty('--cat-color', cat.color);
      li.append(areaLabel(cat, cat.name, 14, 'history-day-area-name'),
        el('span', 'history-day-area-hours', formatHours(a.hours, '0m')));
      chips.appendChild(li);
    });
    box.appendChild(chips);
  }
  // Insights (H7): said when they happened, never when they didn't.
  goodSpells(rec.sessions, rec.marks).forEach(sp => {
    box.appendChild(el('p', 'history-day-insight history-day-spell',
      `A good spell: ${clock(sp.start)}–${clock(sp.end)}, ${formatHours(sp.focusedMins / 60, '0m')} focused.`));
  });
  if (rec.intentions && rec.intentions.counted) {
    const { set, met } = rec.intentions;
    box.appendChild(el('p', 'history-day-insight history-day-counted', set === 1
      ? 'You gave your life area the time you meant to.'
      : `You did what you set out to: ${met} of ${set} intentions met.`));
  }
  return box;
}

// Focus sessions, and time added by hand that says when, as blocks on an hour
// scale: one stretch per cluster, with long empty gaps folded into a line.
function buildTimeline(rec) {
  const wrap = el('section', 'history-day-section history-col-main');
  wrap.appendChild(el('h4', 'history-day-section-title', 'Timeline'));
  // Hours that don't say when, and journal entries, are ticks (H7b): they join
  // the stretches so the timeline reaches them, as zero-length items.
  const ticks = (rec.logs || []).map(l => ({ tick: true, log: l, startMin: l.atMin, endMin: l.atMin }));
  const stretches = timelineStretches([...rec.sessions, ...rec.placed, ...ticks]);
  if (!stretches.length) {
    wrap.appendChild(el('p', 'history-day-none', 'Nothing with a time on it this day.'));
    return wrap;
  }
  const dayStart = dayStartMs(rec.date);
  const spells = goodSpells(rec.sessions, rec.marks);
  stretches.forEach((r, i) => {
    if (i > 0) {
      const gap = r.fromHour - stretches[i - 1].toHour;
      wrap.appendChild(el('div', 'history-timeline-fold', `${gap} hours between`));
    }
    wrap.appendChild(buildStretch(r, dayStart, spells));
  });
  return wrap;
}

function buildStretch(r, dayStart, spells = []) {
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
    const block = s.session ? sessionBlock(s, r.fromHour) : placedBlock(s, r.fromHour), { lane, lanes: of } = lanes.get(s);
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
  else tick.style.setProperty('--cat-color', ctx.getCategoryById(log.category).color);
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
const spanWords = s => `${clock(s.start)}–${clock(s.end)}${s.crossesMidnight ? ' +1' : ''} · ${formatHours(s.minutes / 60, '0m')}`;

// Time added by hand. Fainter with "About" when nobody said when it was: the
// app's own guess must not look like a fact (js/core/hand-times.js).
function placedBlock(s, fromHour) {
  const cat = ctx.getCategoryById(s.category);
  const block = blockAt(s, cat, fromHour);
  block.classList.add('by-hand');
  if (s.about) block.classList.add('about');
  const name = s.name || 'A task', when = `${s.about ? 'About ' : ''}${spanWords(s)}`;
  block.append(areaLabel(cat, name, 13, 'history-session-name'), el('span', 'history-session-meta', when));
  block.title = `${name}, ${when}. Added by hand.`;
  return block;
}

function sessionBlock(s, fromHour) {
  const ses = s.session;
  const cat = ctx.getCategoryById(ses.category || 'general');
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

function addList(parent, title, items, row) {
  if (!items.length) return;
  const sec = el('section', 'history-day-section');
  sec.dataset.list = title;
  sec.appendChild(el('h4', 'history-day-section-title', title));
  const ul = el('ul', 'history-day-list');
  items.forEach((x, i) => ul.appendChild(row(x, i)));
  sec.appendChild(ul);
  parent.appendChild(sec);
}

function itemRow(x) {
  const cat = ctx.getCategoryById(x.category);
  const li = el('li', 'history-day-item');
  li.style.setProperty('--cat-color', cat.color);
  li.append(areaLabel(cat, x.name, 14, 'history-day-item-name'),
    el('span', 'history-day-item-hours', x.hours > 0 ? formatHours(x.hours, '') : ''));
  return li;
}

function taskRow(t, index, rec) {
  const li = itemRow(t);
  if (t.done) li.classList.add('done');
  const label = t.done ? 'Done' : `${t.progress}%`;
  // Today's tasks are changed on the Today page. A past day's progress can be
  // set here (maintainer, 2026-12-14): finished but never marked, it would
  // wait in the backlog. Hours stay as they were.
  if (rec.isToday) {
    li.appendChild(el('span', 'history-day-item-state', label));
    return li;
  }
  const btn = el('button', 'history-day-item-state history-progress-btn', label);
  btn.type = 'button';
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', `${t.name}: ${label}. Change progress`);
  btn.addEventListener('click', () => {
    const open = li.querySelector('.history-progress-edit');
    if (open) { open.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
    li.appendChild(progressEditor(t, index, rec));
    btn.setAttribute('aria-expanded', 'true');
    li.querySelector('.history-progress-slider').focus();
  });
  li.appendChild(btn);
  return li;
}

// The editor under a past task: the same slider as Today's, saved when let
// go, and a one-tap "Mark done".
function progressEditor(t, index, rec) {
  const box = el('div', 'history-progress-edit');
  const slider = el('input', 'progress-slider history-progress-slider');
  slider.type = 'range';
  slider.min = '0'; slider.max = '100'; slider.step = '5';
  slider.value = String(t.progress);
  slider.setAttribute('aria-label', `Progress on ${t.name}`);
  const pct = el('span', 'history-progress-pct', `${t.progress}%`);
  const fill = () => {
    pct.textContent = `${slider.value}%`;
    slider.style.background = `linear-gradient(to right, var(--primary) 0%, var(--accent) ${slider.value}%, rgba(var(--primary-rgb), 0.1) ${slider.value}%)`;
  };
  fill();
  const save = value => {
    ctx.setPastProgress({ day: rec.date, index, name: t.name, category: t.category, progress: value });
    rerender();
  };
  slider.addEventListener('input', fill);
  slider.addEventListener('change', () => save(Number(slider.value)));
  box.append(slider, pct);
  if (!t.done) {
    const done = el('button', 'btn btn-ghost history-progress-done', 'Mark done');
    done.type = 'button';
    done.addEventListener('click', () => save(100));
    box.appendChild(done);
  }
  return box;
}

function textRow(text) {
  return el('li', 'history-day-text', text);
}
