// UI: History → Week (H5, 2026-12-11). A week, Monday to Sunday: its hours
// per day by life area, its hours per area, what got done, how much drifted,
// and a calm word on last week. Read-only: a day's hours change only in the
// Day view (corrections).
//
// DOM. Not portable. The numbers come from js/core/history.js (weekRecord,
// compareWeeks), built from the same day records as the Day view, so the two
// can never disagree. docs/features.md § History.
//
// Tone (CLAUDE.md): a picture of where the time went, not a score. No streaks
// to break, no red for a light week; the comparison says "more", "less" or
// "about the same", never "better" or "worse".

import { weekRecord, weekStart, addDays, compareWeeks, recordedDays } from '../../core/history.js';
import { formatHours } from '../../core/format.js';
import { buildBestHours } from './best-hours.js';

let ctx = null;
let selected = null; // the Monday of the week shown, or null for this week
let currentGoToDay = null; // the Day tab opener of the last render, for the arrows' redraws

// Phosphor CaretLeft / CaretRight (regular), as in day.js.
const CARET_LEFT = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M165.66,202.34a8,8,0,0,1-11.32,11.32l-80-80a8,8,0,0,1,0-11.32l80-80a8,8,0,0,1,11.32,11.32L91.31,128Z"/></svg>';
const CARET_RIGHT = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"/></svg>';

// Bar heights: the tallest day fills the chart, but never less than this many
// hours, so a week of one 20-minute session isn't drawn as a full bar.
const MIN_SCALE_HOURS = 4;
const CHART_PX = 160;

export function configureWeek(c) { ctx = c; }
export function showWeek(dateInWeek) { selected = weekStart(dateInWeek); }

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const hm = h => formatHours(h, '0m');
const dayName = date => new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'short' });
const dayNum = date => new Date(`${date}T12:00:00`).toLocaleDateString([], { day: 'numeric' });
const longDay = date => new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
// "December 7 – 13" (or "7–13 December", by language), and across a month
// "November 30 – December 6": Intl's own range format gets each language
// right, where gluing two dates together read "7 – December 13" in English.
function rangeLabel(start, end) {
  const a = new Date(`${start}T12:00:00`), b = new Date(`${end}T12:00:00`);
  const f = new Intl.DateTimeFormat([], { day: 'numeric', month: 'long' });
  return f.formatRange ? f.formatRange(a, b) : `${f.format(a)} – ${f.format(b)}`;
}

// Draws the chosen week into `panel`. `goToDay(date)` opens the Day tab.
export function renderWeek(panel, { goToDay } = {}) {
  const state = ctx.getState();
  const history = ctx.loadHistory();
  const ledger = ctx.getLedger();
  const thisWeek = weekStart(state.date);
  const start = selected || thisWeek;
  const isThisWeek = start === thisWeek;
  const wk = weekRecord(start, { history, today: state, ledger, upTo: state.date });

  panel.innerHTML = '';
  const root = el('div', 'history-week');
  root.appendChild(buildNav(start, isThisWeek, recordedDays(history, state.date)));

  if (wk.empty) {
    const quiet = el('div', 'history-day-quiet');
    quiet.appendChild(el('p', 'history-day-quiet-title', isThisWeek ? 'A fresh week' : 'A quiet week'));
    quiet.appendChild(el('p', 'history-day-quiet-text', isThisWeek
      ? 'What you work on this week will gather here, day by day.'
      : 'Nothing was recorded this week. Weeks like that are part of it too.'));
    root.appendChild(quiet);
    panel.appendChild(root);
    return;
  }

  root.appendChild(buildSummary(wk, isThisWeek, start, history, state, ledger));
  root.appendChild(buildChart(wk, state.date, goToDay));
  if (wk.areas.length) root.appendChild(buildAreas(wk));
  const best = buildBestHours(wk.days);
  if (best) root.appendChild(best);
  panel.appendChild(root);
}

function rerender(goToDay) {
  const panel = document.getElementById('history-panel');
  if (panel) renderWeek(panel, { goToDay });
}

function buildNav(start, isThisWeek, days) {
  const nav = el('div', 'history-day-nav');
  const earliest = days.length ? weekStart(days[0]) : start;
  const arrow = (dir, target, label, svg, enabled) => {
    const b = el('button', 'history-day-step');
    b.type = 'button';
    b.dataset.step = dir;
    b.innerHTML = svg;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.disabled = !enabled;
    b.addEventListener('click', () => { selected = target; rerender(currentGoToDay); });
    return b;
  };
  const heading = el('div', 'history-day-heading');
  const title = el('h3', 'history-day-title', rangeLabel(start, addDays(start, 6)));
  title.id = 'history-week-title';
  heading.appendChild(title);
  if (isThisWeek) heading.appendChild(el('span', 'history-day-today', 'This week'));
  nav.append(
    arrow('prev', addDays(start, -7), 'Earlier week', CARET_LEFT, start > earliest),
    heading,
    arrow('next', addDays(start, 7), 'Later week', CARET_RIGHT, !isThisWeek),
  );
  return nav;
}
function buildSummary(wk, isThisWeek, start, history, state, ledger) {
  const box = el('div', 'history-day-summary');
  const n = wk.areas.length;
  box.appendChild(el('p', 'history-day-total', wk.totalHours > 0
    ? `${hm(wk.totalHours)} across ${n} life area${n === 1 ? '' : 's'}${isThisWeek ? ' so far' : ''}`
    : 'No hours logged'));
  const bits = [];
  if (wk.tasksDone) bits.push(`${wk.tasksDone} thing${wk.tasksDone === 1 ? '' : 's'} done`);
  if (wk.sessions) bits.push(`${wk.sessions} focus session${wk.sessions === 1 ? '' : 's'} (${hm(wk.sessionMins / 60)})`);
  if (wk.driftedHours > 0) bits.push(`${hm(wk.driftedHours)} drifted`);
  if (bits.length) box.appendChild(el('p', 'history-day-drift', bits.join(' · ')));
  // Counted days (H7): only ever how many did, never "of how many".
  if (wk.countedDays) {
    box.appendChild(el('p', 'history-day-insight history-day-counted',
      `You did what you set out to on ${wk.countedDays} day${wk.countedDays === 1 ? '' : 's'}.`));
  }

  // Last week, to the same weekday when this week isn't over: comparing a
  // Wednesday with a whole week would always read as "less".
  const lastStart = addDays(start, -7);
  const upTo = isThisWeek ? addDays(state.date, -7) : null;
  const last = weekRecord(lastStart, { history, today: state, ledger, upTo });
  const cmp = compareWeeks(wk.totalHours, last.totalHours);
  const when = isThisWeek ? 'by this point last week' : 'the week before';
  let text = null;
  if (cmp.kind === 'same') text = `About the same as ${when} (${hm(last.totalHours)}).`;
  else if (cmp.kind === 'more') text = `${hm(cmp.diff)} more than ${when} (${hm(last.totalHours)}).`;
  else if (cmp.kind === 'less') text = `${hm(cmp.diff)} less than ${when} (${hm(last.totalHours)}). Lighter weeks count too.`;
  if (text) {
    const p = el('p', 'history-week-compare', text);
    p.dataset.kind = cmp.kind;
    box.appendChild(p);
  }
  return box;
}

// One column per day: a bar stacked by life area, the day's hours above it.
function buildChart(wk, todayDate, goToDay) {
  currentGoToDay = goToDay;
  const sec = el('section', 'history-day-section history-col-main');
  sec.appendChild(el('h4', 'history-day-section-title', 'Day by day'));
  const chart = el('div', 'history-week-chart');
  const scale = Math.max(MIN_SCALE_HOURS, ...wk.days.map(d => d.hours));
  wk.days.forEach(d => {
    const col = el('button', 'history-week-day');
    col.type = 'button';
    col.dataset.date = d.date;
    if (d.date === todayDate) col.classList.add('today');
    if (!d.counted) col.classList.add('ahead');
    col.disabled = !d.counted;
    col.setAttribute('aria-label', `${longDay(d.date)}: ${d.hours > 0 ? hm(d.hours) : 'nothing logged'}. Open the day.`);
    col.appendChild(el('span', 'history-week-day-hours', d.hours > 0 ? hm(d.hours) : ''));
    const track = el('span', 'history-week-bar');
    track.style.height = `${CHART_PX}px`;
    // Largest area at the bottom, as in the area list below.
    d.areas.forEach(a => {
      const cat = ctx.getCategoryById(a.category);
      const seg = el('span', 'history-week-seg');
      seg.dataset.category = a.category;
      seg.style.setProperty('--cat-color', cat.color);
      seg.style.height = `${(a.hours / scale) * CHART_PX}px`;
      seg.title = `${cat.name}: ${hm(a.hours)}`;
      track.appendChild(seg);
    });
    col.appendChild(track);
    col.appendChild(el('span', 'history-week-day-name', dayName(d.date)));
    col.appendChild(el('span', 'history-week-day-num', dayNum(d.date)));
    if (goToDay && d.counted) col.addEventListener('click', () => goToDay(d.date));
    chart.appendChild(col);
  });
  sec.appendChild(chart);
  return sec;
}

// Hours per area for the week, as bars of the week's total.
function buildAreas(wk) {
  const sec = el('section', 'history-day-section history-col-side');
  sec.appendChild(el('h4', 'history-day-section-title', 'Where the week went'));
  const ul = el('ul', 'history-week-areas');
  const top = wk.areas[0].hours;
  wk.areas.forEach(a => {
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
