// UI: "Your best hours" (H7b, 2026-12-11), in History → Week and Month. When
// your good spells of focus tend to happen, as a strip of the day's hours,
// so you can plan the hardest work for then.
//
// DOM. Not portable. The numbers come from js/core/insights.js (goodSpells,
// bestHours). Shown only once there's enough to say (spells on at least
// BEST_HOURS_MIN_DAYS days); otherwise the section isn't there at all.

import { goodSpells, bestHours } from '../../core/insights.js';
import { dayStartMs } from '../../core/history.js';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const hourName = (h) => {
  if (h === 0 || h === 24) return 'midnight';
  if (h === 12) return 'noon';
  return new Date(2026, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' });
};

// `days`: a week's or month's days ({ date, rec }). Returns the section, or
// null when there's not enough to say.
export function buildBestHours(days) {
  const best = bestHours(days.filter(d => d.rec).map(d => ({ dayStart: dayStartMs(d.date), spells: goodSpells(d.rec.sessions) })));
  if (!best.peak) return null;
  const sec = el('section', 'history-day-section history-best-hours history-col-main');
  sec.appendChild(el('h4', 'history-day-section-title', 'Your best hours'));
  sec.appendChild(el('p', 'history-day-insight history-day-spell',
    `Your good spells tend to fall between ${hourName(best.peak.from)} and ${hourName(best.peak.to)}.`));

  // From 6 AM (or earlier, if a spell was) to midnight.
  const first = Math.min(6, best.byHour.findIndex(m => m > 0));
  const top = Math.max(...best.byHour);
  const strip = el('div', 'history-best-strip');
  strip.setAttribute('aria-hidden', 'true'); // the sentence above says it
  for (let h = first; h < 24; h++) {
    const cell = el('span', 'history-best-hour');
    cell.dataset.hour = String(h);
    cell.style.setProperty('--level', String(top ? best.byHour[h] / top : 0));
    if (h >= best.peak.from && h < best.peak.to) cell.classList.add('peak');
    strip.appendChild(cell);
  }
  // Labels placed at their hour's own edge, so they line up with the strip.
  const axis = el('div', 'rhythm-axis');
  axis.setAttribute('aria-hidden', 'true');
  [first, 12, 18].filter((h, i) => i === 0 || h > first + 2).forEach(h => {
    const label = el('span', null, hourName(h));
    label.style.left = `${((h - first) / (24 - first)) * 100}%`;
    axis.appendChild(label);
  });
  sec.append(strip, axis);
  return sec;
}
