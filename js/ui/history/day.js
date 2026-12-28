// UI: History → Day. Any day: its focus sessions on a timeline
// (./timeline.js), what got done, and its hours by life area. A past day's
// record can't be edited: what changes it is an entry in the hours record, a
// correction or a review (window: ./correct.js), or something forgotten added
// afterwards (2026-12-28). Today's rows are edited on the Today page.
//
// DOM. Not portable. What a day holds is worked out in js/core/history.js;
// this file only draws it. docs/features.md § History.

import { addDays, dayRecord, earliestDay, recordedDays, stepDay } from '../../core/history.js';
import { formatHours } from '../../core/format.js';
import { goodSpells } from '../../core/insights.js';
import { openCorrection } from './correct.js';
import { buildTimeline, clock } from './timeline.js';
import { icon } from '../icons.js';
import { areaLabel } from '../area-icon.js';

let ctx = null;
let selected = null; // YYYY-MM-DD, or null for the open day
let opened = { date: null, ranges: [] }; // empty hours opened on the day shown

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

// Draws the chosen day into `panel` (History's one tab panel).
export function renderDay(panel) {
  const state = ctx.getState();
  const history = ctx.loadHistory();
  const days = recordedDays(history, state.date, ctx.getLedger());
  const date = selectedDay();
  if (opened.date !== date) opened = { date, ranges: [] };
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
    quiet.appendChild(addButton(date));
    root.append(quiet, timelineSection(rec, date));
    panel.appendChild(root);
    return;
  }

  root.appendChild(buildSummary(rec));
  const toReview = rec.sessions.filter(s => s.needsReview);
  if (toReview.length) root.appendChild(buildReview(rec, toReview));
  root.appendChild(timelineSection(rec, date));
  const lists = el('div', 'history-day-lists history-col-side');
  addList(lists, 'Top 5', rec.tasks, (t, i) => taskRow(t, i, rec));
  addList(lists, 'Done Today', rec.quick, q => (q.added ? addedRow(q, date) : itemRow(q)));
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

// The timeline under its title, with the way to add to the day beside it (on
// an empty day that's in the middle of the page instead).
function timelineSection(rec, date) {
  const empty = !rec || rec.empty;
  const sec = el('section', `history-day-section history-timeline-section${empty ? '' : ' history-col-main'}`);
  const head = el('div', 'history-timeline-head');
  head.appendChild(el('h4', 'history-day-section-title', 'Timeline'));
  if (!empty) head.appendChild(addButton(date));
  sec.append(head, buildTimeline({
    rec, date, times: () => ctx.dayTimes(date), opened: opened.ranges, getCategoryById: ctx.getCategoryById,
    onOpen: (range, byKeyboard) => {
      opened.ranges.push(range);
      rerender();
      // The button is gone: leave the keyboard where it was on the page.
      const next = byKeyboard && document.querySelector('.history-timeline-more, .history-timeline-fold, .history-add-btn');
      if (next) next.focus({ preventScroll: true });
    },
    // The hours it was drawn in stay in view, or the timeline would shrink
    // around the new block.
    onDraw: (span, range) => add(date, span, () => opened.ranges.push(range)),
    onPlace: (block, span) => { ctx.placeTime(date, block, span); rerender(); },
    onEdit: block => edit(date, block.id, rec),
  }));
  return sec;
}

function addButton(date) {
  const b = el('button', 'btn btn-ghost history-add-btn');
  b.type = 'button';
  b.innerHTML = `${icon('plus-bold', 13)}<span>Add something you did</span>`;
  b.addEventListener('click', () => add(date, null));
  return b;
}

// Something done and never logged. No reason asked (maintainer, 2026-12-28):
// it adds to the day, where a correction changes what the day said.
function add(date, span, onAdded = () => {}) {
  const isToday = date === ctx.getState().date;
  ctx.openLogDone({
    title: 'Add something you did', subtitle: isToday ? 'Today' : longDate(date),
    day: () => ctx.dayTimes(date), span, needsTime: !isToday,
    tasks: isToday ? ctx.getGoals() : [],
    onSave: what => { ctx.addDone({ day: date, ...what }); onAdded(); rerender(); },
  });
}

// What was added, changed or deleted: the same window, filled in. On a past
// day, time from when that day was open is archived: that takes a correction,
// with its reason, as before.
function edit(date, entry, rec) {
  const was = ctx.editableTime(date, entry);
  if (!was) {
    const block = rec && !rec.isToday && rec.placed.find(p => p.id === entry);
    if (block) correct(rec, null, block.entity);
    return;
  }
  const { span, hours } = was, mins = Math.round(hours * 60);
  ctx.openLogDone({
    title: was.held ? 'Change this time' : 'Change what you added', subtitle: date === ctx.getState().date ? 'Today' : longDate(date),
    // Its own place is free to it.
    day: () => { const d = ctx.dayTimes(date); return { ...d, busy: d.busy.filter(b => b.id !== entry) }; },
    span, needsTime: true, edit: was,
    onSave: what => {
      const s = what.span;
      const sameTime = what.mins === mins && (s ? !!span && s.start === span.start && s.about === !!span.about : !span);
      if (sameTime && (was.held || (what.name === was.name && what.category === was.category))) return;
      // Hours are kept in hundredths: 10 minutes read back isn't exactly 0.17h.
      ctx.editTime(was, { ...what, hours: what.mins === mins ? hours : what.hours });
      rerender();
    },
    onDelete: () => { ctx.deleteTime(was); rerender(); },
  });
}

function correct(rec, sessionKey, entity = null) {
  openCorrection({
    rec,
    sessionKey,
    entity,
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
  // Yesterday is always a stop, recorded or not: it's the day you find you
  // forgot (maintainer, 2026-12-28).
  const today = ctx.getState().date;
  const stops = [...new Set([...days, addDays(today, -1)])].sort();
  const prev = stepDay(stops, date, -1);
  const next = stepDay(stops, date, 1);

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
  if (date === today) heading.appendChild(el('span', 'history-day-today', 'Today'));

  const pick = el('input', 'history-day-pick');
  pick.type = 'date';
  pick.value = date;
  pick.min = earliestDay(days, today);
  pick.max = today;
  pick.setAttribute('aria-label', 'Go to a day');
  // A date typed digit by digit is a date after each one, and going there would
  // take the field away mid-typing: typed, it waits for Enter or leaving.
  let key = false, waiting = false;
  const go = () => {
    waiting = false;
    if (pick.value === date) return;
    if (!pick.value || pick.value < pick.min || pick.value > pick.max) { pick.value = date; return; }
    selected = pick.value;
    rerender();
  };
  pick.addEventListener('keydown', e => {
    if (e.key === 'Enter') go();
    else if (/^(\d|ArrowUp|ArrowDown|Backspace|Delete)$/.test(e.key)) key = true;
  });
  pick.addEventListener('change', () => {
    if (key) waiting = true; else go();
    key = false;
  });
  pick.addEventListener('keyup', () => { key = false; });
  pick.addEventListener('blur', () => { if (waiting) go(); });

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

// Added to this day afterwards: the one kind of row here that can be changed,
// or go again.
function addedRow(q, date) {
  const li = itemRow(q);
  const pen = el('button', 'add-time-remove history-day-item-edit');
  pen.type = 'button';
  pen.innerHTML = icon('pencil-simple', 14);
  pen.title = 'Change';
  pen.setAttribute('aria-label', `Change ${q.name}`);
  pen.addEventListener('click', () => edit(date, q.added, null));
  const x = el('button', 'add-time-remove history-day-item-remove');
  x.type = 'button';
  x.innerHTML = icon('x', 12);
  x.title = 'Remove';
  x.setAttribute('aria-label', `Remove ${q.name}`);
  x.addEventListener('click', () => { ctx.removeAddition(date, q); rerender(); });
  li.append(pen, x);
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
