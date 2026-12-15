// UI: the "This Week" card on the Today page (H5, 2026-12-11). The week at
// a glance: a strip of seven small bars, the hours so far and what got done,
// and a way into History → Week (maintainer, 2026-12-10: "a card on the page
// for an entire summary").
//
// DOM. Not portable. The numbers are History's own (js/core/history.js
// weekRecord), so the card and the Week tab always agree. Redrawn with the
// summary card (app.js renderSummary), so it follows every hours change.

import { weekRecord, weekStart } from '../core/history.js';
import { formatHours } from '../core/format.js';

let ctx = null;
// Bars fill the strip at the week's busiest day, never less than this.
const MIN_SCALE_HOURS = 4;
const STRIP_PX = 56;

export function configure(c) { ctx = c; }

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const hm = h => formatHours(h, '0m');
// One letter per day under the strip: "M T W T F S S".
const initial = date => new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'narrow' });
const longDay = date => new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'long' });

export function renderWeekCard() {
  if (!ctx) return; // before boot has wired it
  const body = document.getElementById('week-card-body');
  if (!body) return;
  const state = ctx.getState();
  const wk = weekRecord(weekStart(state.date), {
    history: ctx.loadHistory(), today: state, ledger: ctx.getLedger(), upTo: state.date,
  });

  const subtitle = document.getElementById('week-card-subtitle');
  if (subtitle) {
    subtitle.textContent = wk.totalHours > 0
      ? `${hm(wk.totalHours)} so far${wk.tasksDone ? ` · ${wk.tasksDone} done` : ''}`
      : 'Day by day, it adds up';
  }

  body.innerHTML = '';
  const strip = el('div', 'week-card-strip');
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', wk.days.map(d =>
    `${longDay(d.date)}: ${d.counted ? (d.hours > 0 ? hm(d.hours) : 'nothing logged') : 'still ahead'}${
      d.rec && d.rec.intentions && d.rec.intentions.counted ? ', did what you set out to' : ''}`).join(', '));
  const scale = Math.max(MIN_SCALE_HOURS, ...wk.days.map(d => d.hours));
  wk.days.forEach(d => {
    const col = el('div', 'week-card-day');
    col.dataset.date = d.date;
    if (d.date === state.date) col.classList.add('today');
    if (!d.counted) col.classList.add('ahead');
    // A dot under a day that did what it set out to (H7); nothing otherwise.
    if (d.rec && d.rec.intentions && d.rec.intentions.counted) col.classList.add('met');
    const track = el('span', 'week-card-bar');
    track.style.height = `${STRIP_PX}px`;
    d.areas.forEach(a => {
      const seg = el('span', 'week-card-seg');
      seg.style.setProperty('--cat-color', ctx.getCategoryById(a.category).color);
      seg.style.height = `${(a.hours / scale) * STRIP_PX}px`;
      track.appendChild(seg);
    });
    col.append(track, el('span', 'week-card-initial', initial(d.date)));
    strip.appendChild(col);
  });
  body.appendChild(strip);

  const actions = el('div', 'summary-actions');
  const open = el('button', 'btn btn-ghost week-card-open', 'See the week');
  open.type = 'button';
  open.addEventListener('click', () => ctx.openWeek());
  actions.appendChild(open);
  body.appendChild(actions);
}
