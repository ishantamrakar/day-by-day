// UI: today's good spell, live (H7b, 2026-12-11).
//
// While you're in a good spell of focus (js/core/insights.js activeSpell:
// it reached two hours, and your last session or journal entry was no more
// than the allowed break ago), a warm glow breathes slowly along the top of
// the app, like a power-up that's on, with a small "Good spell since
// 9:00" (maintainer: at the top of the app, not on a card; not on the focus
// screen, which has Ultra Focus). It fades away by itself when the break
// runs out. The sidebar shows today's rhythm: focus per quarter hour, the
// spell's quarters warm (the maintainer found it too distracting at the top
// of History → Day).
//
// DOM. Not portable. Redrawn with the summary and the journal (app.js), and
// once more when the spell would end.

import { dayRecord, dayStartMs } from '../core/history.js';
import { activeSpell, goodSpells, dayRhythm, spellArea, RHYTHM_SLOT_MINS } from '../core/insights.js';

let ctx = null;
let endTimer = null;
let glow = null;

export function configure(c) { ctx = c; }

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const hourName = (dayStart, h) => (h === 0 || h === 24 ? 'Midnight' : h === 12 ? 'Noon' : clock(dayStart + h * 3600e3).replace(':00', ''));

export function renderTodaySpell() {
  if (!ctx) return; // before boot has wired it
  const state = ctx.getState();
  const rec = dayRecord(state.date, { today: state, ledger: ctx.getLedger() });
  const sessions = rec ? rec.sessions : [];
  const marks = rec ? rec.marks : [];
  const now = Date.now();
  const active = activeSpell(sessions, marks, now);
  paintGlow(active, active ? spellArea(sessions, active.spell) : null);
  paintRhythm(state.date, sessions, goodSpells(sessions, marks), active);
  clearTimeout(endTimer);
  // Fade out on time even if nothing else redraws.
  if (active) endTimer = setTimeout(renderTodaySpell, Math.max(0, active.until - now) + 1000);
}

// The glow lives in the background layer, behind every card, drawer and
// modal. The words take the date's place under the clock while the spell
// lasts, so nothing moves when it starts; a phone has no clock, so there they
// stand in the open sky at the garden's left (maintainer, 2026-12-22).
// It's a neon line across the top of the screen in the colour of the life
// area the spell is in now (maintainer, 2026-12-15; style.css § good spell).
let status = null;
function paintGlow(active, areaId) {
  if (!glow) {
    glow = el('div', 'spell-glow');
    glow.setAttribute('aria-hidden', 'true');
    (document.getElementById('blob-layer') || document.body).appendChild(glow);
  }
  if (!status) {
    status = el('p', 'spell-status');
    status.setAttribute('role', 'status');
    const header = document.getElementById('header');
    if (header) header.append(status); // after the clock: it takes the date's line (style.css § Header)
  }
  const text = active ? `Good spell since ${clock(active.spell.start)}` : '';
  if (status.textContent !== text) status.textContent = text;
  // Kept when it fades, so it fades out in the colour it had.
  if (areaId) {
    const color = ctx.getCategoryById(areaId).color;
    glow.style.setProperty('--spell-color', color);
    status.style.setProperty('--spell-color', color);
    glow.dataset.area = areaId;
  }
  glow.classList.toggle('active', !!active);
  status.classList.toggle('active', !!active);
}

function paintRhythm(date, sessions, spells, active) {
  const box = document.getElementById('sidebar-rhythm');
  if (!box) return;
  box.innerHTML = '';
  box.hidden = !sessions.length;
  if (!sessions.length) return;
  const dayStart = dayStartMs(date);
  const firstHour = Math.min(6, ...sessions.map(s => Math.floor((s.start - dayStart) / 3600e3)));
  const perHour = 60 / RHYTHM_SLOT_MINS;
  const slots = dayRhythm(sessions, dayStart, 24).slice(Math.max(0, firstHour) * perHour);

  const head = el('div', 'sidebar-rhythm-head');
  head.appendChild(el('span', 'sidebar-rhythm-title', 'Today\'s rhythm'));
  if (active) head.appendChild(el('span', 'sidebar-rhythm-now', '✦ good spell'));
  box.appendChild(head);

  const strip = el('div', 'rhythm-strip');
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', spells.length
    ? `Today's focus, quarter hour by quarter hour, with ${spells.length === 1 ? 'a good spell' : `${spells.length} good spells`}`
    : 'Today\'s focus, quarter hour by quarter hour');
  slots.forEach((mins, i) => {
    const at = dayStart + (Math.max(0, firstHour) * 60 + i * RHYTHM_SLOT_MINS) * 60000;
    const cell = el('span', 'rhythm-slot');
    cell.style.setProperty('--level', String(Math.min(1, mins / RHYTHM_SLOT_MINS)));
    if (mins > 0 && spells.some(sp => at + 60000 > sp.start && at < sp.end)) cell.classList.add('in-spell');
    strip.appendChild(cell);
  });
  // Labels at their hour's own place along the strip.
  const from = Math.max(0, firstHour);
  const axis = el('div', 'rhythm-axis');
  axis.setAttribute('aria-hidden', 'true');
  [from, 12, 18].filter((h, i) => i === 0 || h > from + 2).forEach(h => {
    const label = el('span', null, hourName(dayStart, h));
    label.style.left = `${((h - from) / (24 - from)) * 100}%`;
    axis.appendChild(label);
  });
  box.append(strip, axis);
}
