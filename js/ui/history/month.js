// UI: History → Month (H6, 2026-12-11). A month as a calendar, each day
// shaded by its hours; the days you showed up for; where the month went.
// A day opens it in the Day tab. Read-only, like the Week.
//
// DOM. Not portable. The numbers come from js/core/history.js (monthRecord,
// shadeLevel), built from the same day records as the Day and Week views.
// docs/features.md § History.
//
// Tone (CLAUDE.md): an empty day is just unshaded, never marked missed; no
// streak to break, no comparison with other months.

import { monthRecord, monthStart, addMonths, weekStart, recordedDays, shadeLevel, SHADE_LEVELS } from '../../core/history.js';
import { formatHours } from '../../core/format.js';
import { buildBestHours } from './best-hours.js';

let ctx = null;
let selected = null; // the first day of the month shown, or null for this month
let currentGoToDay = null; // the Day tab opener of the last render, for the arrows' redraws

// Phosphor CaretLeft / CaretRight (regular), as in day.js and week.js (one
// sprite for all of them: roadmap.md § Backlog).
const CARET_LEFT = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M165.66,202.34a8,8,0,0,1-11.32,11.32l-80-80a8,8,0,0,1,0-11.32l80-80a8,8,0,0,1,11.32,11.32L91.31,128Z"/></svg>';
const CARET_RIGHT = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"/></svg>';

export function configureMonth(c) { ctx = c; }

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const hm = h => formatHours(h, '0m');
const at = date => new Date(`${date}T12:00:00`);
const monthLabel = date => at(date).toLocaleDateString([], { month: 'long', year: 'numeric' });
const longDay = date => at(date).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

// Draws the chosen month into `panel`. `goToDay(date)` opens the Day tab.
export function renderMonth(panel, { goToDay } = {}) {
  currentGoToDay = goToDay;
  const state = ctx.getState();
  const history = ctx.loadHistory();
  const thisMonth = monthStart(state.date);
  const start = selected || thisMonth;
  const isThisMonth = start === thisMonth;
  const mo = monthRecord(start, { history, today: state, ledger: ctx.getLedger(), upTo: state.date });

  panel.innerHTML = '';
  const root = el('div', 'history-month');
  root.appendChild(buildNav(start, isThisMonth, recordedDays(history, state.date)));

  if (mo.empty) {
    const quiet = el('div', 'history-day-quiet');
    quiet.appendChild(el('p', 'history-day-quiet-title', isThisMonth ? 'A fresh month' : 'A quiet month'));
    quiet.appendChild(el('p', 'history-day-quiet-text', isThisMonth
      ? 'Each day you work on something will colour in here.'
      : 'Nothing was recorded this month. That\'s part of a life too.'));
    root.appendChild(quiet);
    panel.appendChild(root);
    return;
  }

  root.appendChild(buildSummary(mo, isThisMonth));
  root.appendChild(buildCalendar(mo, state.date, goToDay));
  if (mo.areas.length) root.appendChild(buildAreas(mo));
  const best = buildBestHours(mo.days);
  if (best) root.appendChild(best);
  panel.appendChild(root);
}

function rerender() {
  const panel = document.getElementById('history-panel');
  if (panel) renderMonth(panel, { goToDay: currentGoToDay });
}

function buildNav(start, isThisMonth, days) {
  const nav = el('div', 'history-day-nav');
  const earliest = days.length ? monthStart(days[0]) : start;
  const arrow = (dir, target, label, svg, enabled) => {
    const b = el('button', 'history-day-step');
    b.type = 'button';
    b.dataset.step = dir;
    b.innerHTML = svg;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.disabled = !enabled;
    b.addEventListener('click', () => { selected = target; rerender(); });
    return b;
  };
  const heading = el('div', 'history-day-heading');
  const title = el('h3', 'history-day-title', monthLabel(start));
  title.id = 'history-month-title';
  heading.appendChild(title);
  if (isThisMonth) heading.appendChild(el('span', 'history-day-today', 'This month'));
  nav.append(
    arrow('prev', addMonths(start, -1), 'Earlier month', CARET_LEFT, start > earliest),
    heading,
    arrow('next', addMonths(start, 1), 'Later month', CARET_RIGHT, !isThisMonth),
  );
  return nav;
}

function buildSummary(mo, isThisMonth) {
  const box = el('div', 'history-day-summary');
  const n = mo.areas.length;
  box.appendChild(el('p', 'history-day-total', mo.totalHours > 0
    ? `${hm(mo.totalHours)} across ${n} life area${n === 1 ? '' : 's'}${isThisMonth ? ' so far' : ''}`
    : 'No hours logged'));
  const bits = [];
  // "Showed up", not "active days" or a streak: each day counts on its own.
  if (mo.daysWithHours) bits.push(`You showed up on ${mo.daysWithHours} day${mo.daysWithHours === 1 ? '' : 's'}`);
  if (mo.tasksDone) bits.push(`${mo.tasksDone} thing${mo.tasksDone === 1 ? '' : 's'} done`);
  if (mo.driftedHours > 0) bits.push(`${hm(mo.driftedHours)} drifted`);
  if (bits.length) box.appendChild(el('p', 'history-day-drift', bits.join(' · ')));
  if (mo.countedDays) box.appendChild(countedLine(mo.countedDays));
  return box;
}

// Counted days (H7): only ever how many did, never "of how many".
function countedLine(n) {
  return el('p', 'history-day-insight history-day-counted', `You did what you set out to on ${n} day${n === 1 ? '' : 's'}.`);
}

// Monday-first, like the Week. Blank cells before the 1st line it up.
function buildCalendar(mo, todayDate, goToDay) {
  const sec = el('section', 'history-day-section history-col-main');
  sec.appendChild(el('h4', 'history-day-section-title', 'Day by day'));
  const grid = el('div', 'history-month-grid');
  const monday = weekStart(mo.start);
  for (let i = 0; i < 7; i++) {
    const d = at(monday); d.setDate(d.getDate() + i);
    const head = el('span', 'history-month-weekday', d.toLocaleDateString([], { weekday: 'short' }));
    head.setAttribute('aria-hidden', 'true');
    grid.appendChild(head);
  }
  const lead = (at(mo.start).getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) grid.appendChild(el('span', 'history-month-blank'));

  const busiest = Math.max(0, ...mo.days.map(d => d.hours));
  mo.days.forEach(d => {
    const cell = el('button', 'history-month-day');
    cell.type = 'button';
    cell.dataset.date = d.date;
    cell.dataset.level = String(shadeLevel(d.hours, busiest));
    if (d.date === todayDate) cell.classList.add('today');
    if (d.rec && d.rec.intentions && d.rec.intentions.counted) cell.classList.add('met');
    if (!d.counted) cell.classList.add('ahead');
    cell.disabled = !d.counted;
    const did = cell.classList.contains('met') ? ', did what you set out to' : '';
    cell.setAttribute('aria-label', `${longDay(d.date)}: ${d.counted ? (d.hours > 0 ? hm(d.hours) : 'nothing logged') : 'still ahead'}${did}`);
    cell.appendChild(el('span', 'history-month-num', String(at(d.date).getDate())));
    cell.appendChild(el('span', 'history-month-hours', d.hours > 0 ? hm(d.hours) : ''));
    if (goToDay && d.counted) cell.addEventListener('click', () => goToDay(d.date));
    grid.appendChild(cell);
  });
  sec.appendChild(grid);

  // Less ▢▢▢▢ More: what the shades mean, without numbers to live up to.
  const legend = el('div', 'history-month-legend');
  legend.setAttribute('aria-hidden', 'true');
  legend.appendChild(el('span', null, 'Fewer hours'));
  for (let l = 0; l <= SHADE_LEVELS; l++) {
    const sw = el('span', 'history-month-swatch');
    sw.dataset.level = String(l);
    legend.appendChild(sw);
  }
  legend.appendChild(el('span', null, 'More'));
  sec.appendChild(legend);
  return sec;
}

// Hours per area for the month, drawn like the Week's.
function buildAreas(mo) {
  const sec = el('section', 'history-day-section history-col-side');
  sec.appendChild(el('h4', 'history-day-section-title', 'Where the month went'));
  const ul = el('ul', 'history-week-areas');
  const top = mo.areas[0].hours;
  mo.areas.forEach(a => {
    const cat = ctx.getCategoryById(a.category);
    const li = el('li', 'history-week-area');
    li.dataset.category = a.category;
    li.style.setProperty('--cat-color', cat.color);
    const head = el('div', 'history-week-area-head');
    head.append(el('span', 'history-week-area-name', `${cat.emoji || ''} ${cat.name}`.trim()), el('span', 'history-week-area-hours', hm(a.hours)));
    const bar = el('span', 'history-week-area-bar');
    const fill = el('span', 'history-week-area-fill');
    fill.style.width = `${(a.hours / top) * 100}%`;
    bar.appendChild(fill);
    li.append(head, bar);
    ul.appendChild(li);
  });
  sec.appendChild(ul);
  return sec;
}
