// UI: how long, and when: the one way time is entered by hand.
//
// Every place that takes time by hand uses this (maintainer, 2026-12-26):
// before, there were typed boxes on rows, a ring, chips and an hours field, all
// different. One question at a time: how long (a chip, or − and +), then the
// day strip answers "when" by itself (js/ui/day-strip.js). Don't add a second
// control for length: the ring and the strip competed.
//
// SELF-CONTAINED: nothing here reads app state or saves. It stages an amount
// and the caller commits it, so dismissing a window adds nothing.

import { formatHours } from '../core/format.js';
import { STEP_MIN } from '../core/hand-times.js';
import { makeDayStrip } from './day-strip.js';
import { icon } from './icons.js';

const PRESETS = [[10, '10m'], [15, '15m'], [30, '30m'], [60, '1h'], [120, '2h']];

// day, color, maxMins: as makeDayStrip. empty (optional): what shows where the
// strip goes while there's no amount; the room is kept, so nothing moves under
// the finger when one is picked.
// span (optional): the time it opens with, as said (or `about`). length
// (optional): the minutes it opens with, where they aren't the span's.
// Returns { el, getMins, getHours, getSpan, refresh }; refresh: the day changed.
export function makeTimePicker({ day, color, maxMins, empty = null, span = null, length = 0, onChange = () => {} }) {
  let mins = 0;

  const el = document.createElement('div');
  el.className = 'time-picker';

  const amountRow = document.createElement('div');
  amountRow.className = 'time-picker-amount-row';
  const step = (dir, glyph, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'time-picker-step';
    b.innerHTML = glyph;
    b.setAttribute('aria-label', label);
    // To the next 5 minutes, whatever it was (an edge can stop at 11:42).
    b.addEventListener('click', () => set((dir > 0 ? Math.floor(mins / STEP_MIN) + 1 : Math.ceil(mins / STEP_MIN) - 1) * STEP_MIN));
    return b;
  };
  const less = step(-1, icon('minus-bold', 16), `${STEP_MIN} minutes less`);
  const more = step(1, icon('plus-bold', 16), `${STEP_MIN} minutes more`);
  const amount = document.createElement('output');
  amount.className = 'time-picker-amount';
  amountRow.append(less, amount, more);

  const chips = document.createElement('div');
  chips.className = 'time-picker-chips';
  const chipEls = PRESETS.map(([m, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'time-chip';
    b.textContent = label;
    // Sets the amount, never adds to it: what's lit is what you get. Again: none.
    b.addEventListener('click', () => set(mins === m ? 0 : m));
    chips.appendChild(b);
    return [m, b];
  });

  const strip = makeDayStrip({ day, color, maxMins, onLength: m => { mins = m; paint(); } });
  const when = document.createElement('div');
  when.className = 'time-picker-when';
  when.append(strip.el);
  if (empty) when.append(empty);

  el.append(amountRow, chips, when);

  function paint() {
    amount.textContent = formatHours(mins / 60, '0m');
    el.classList.toggle('time-picker--empty', !mins);
    less.disabled = !mins;
    more.disabled = mins >= maxMins();
    chipEls.forEach(([m, b]) => b.setAttribute('aria-pressed', String(m === mins)));
    if (empty) { strip.el.hidden = !mins; empty.hidden = !!mins; }
    onChange(mins);
  }

  function set(next) {
    mins = Math.max(0, Math.min(maxMins(), next));
    strip.setLength(mins);
    paint();
  }

  paint();
  if (span) strip.place(span);
  if (length && length !== mins) set(length);
  return { el, getMins: () => mins, getHours: () => mins / 60, getSpan: strip.getSpan, refresh: () => set(mins) };
}
