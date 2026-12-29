// UI: the Progress card. Hour and progress figures and the four rings.
// No per-goal bars under them: Top 5 already shows each goal (maintainer,
// 2026-12-16).
//
// DOM. Not portable.
//
// The arithmetic comes from js/core/summary.js; this module only paints it.

import { syncFold } from './card-fold.js';
import { totalHours, averageProgress, ringFractions } from '../core/summary.js';

let _ctx = null;
export function configure(c) {
  _ctx = c;
}
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

// Matches r="34" on the ring circles in index.html.
const RING_CIRCUMFERENCE = 2 * Math.PI * 34;

function setRingProgress(el, frac) {
  if (!el) return;
  el.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, frac)));
}

export function renderSummary() {
  const state = ctx.state;
  const allGoals = state.goals;
  const gh = totalHours(allGoals);
  ctx.totalHoursEl.textContent = gh > 0 ? gh.toFixed(1) + 'h' : '0h';
  const dh = totalHours(state.distractions);
  ctx.distractionHoursEl.textContent = dh > 0 ? dh.toFixed(1) + 'h' : '0h';
  const ap = averageProgress(allGoals);
  ctx.avgProgressEl.textContent = ap + '%';

  const qh = totalHours(state.quickDone || []);
  if (ctx.quickHoursEl) ctx.quickHoursEl.textContent = qh > 0 ? qh.toFixed(1) + 'h' : '0h';

  const rings = ringFractions({ avgProgress: ap, goalHours: gh, distractionHours: dh, quickHours: qh });
  setRingProgress(ctx.ringProgress, rings.progress);
  setRingProgress(ctx.ringHours, rings.hours);
  setRingProgress(ctx.ringDistractionHours, rings.distraction);
  setRingProgress(ctx.ringQuickHours, rings.quick);
  syncFold('summary', false, `${ap}%`);
}
