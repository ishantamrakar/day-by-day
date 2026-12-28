// UI: the "Correct hours" window for a past day (H4b, 2026-12-10).
//
// DOM. Not portable. The numbers are worked out in js/core/history.js
// (correctionPlan); saving goes through app.js correctPastHours, which adds a
// 'correction' entry to the hours record. The archived day is never edited.
//
// The maintainer's rule: changing a finished day's hours is possible but never
// casual. So the window explains what a correction is, shows exactly what
// changes before anything is saved, and asks for a reason, which is kept with
// the entry. Raise or lower, 0–24h per item (maintainer, 2026-12-10).
//
// A modal (docs/design-system.md § Modals): a body-level .modal-overlay, so
// the page behind is inert; Escape and the backdrop close it.

import { correctionPlan, itemKey } from '../../core/history.js';
import { formatHours } from '../../core/format.js';
import { icon } from '../icons.js';
import { areaLabel } from '../area-icon.js';

const CLOSE_SVG = icon('x', 14);

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const hm = h => formatHours(h, '0m');

// What can be corrected on the day: every task, Done Today item and
// distraction (raising one from 0 covers time never logged), and every
// session the app closed by itself. A session's time was credited to its
// task, so correcting the session corrects that task too.
function choices(rec, getCategoryById) {
  const out = [];
  // Plain text: these are <option>s, which can't hold an icon.
  const label = (x, extra = '') => `${x.name}${extra}`;
  rec.tasks.forEach(t => out.push({ id: `item:${t.key}`, label: label(t), kind: 'task', item: t, current: t.hours }));
  rec.quick.forEach(q => out.push({ id: `item:${q.key}`, label: label(q, ' (Done Today)'), kind: 'quick', item: q, current: q.hours }));
  rec.distractions.forEach(d => out.push({ id: `item:${d.key}`, label: label(d, ' (5 to Avoid)'), kind: 'distraction', item: d, current: d.hours }));
  rec.sessions.filter(s => s.session.unattended).forEach(s => {
    const ses = s.session;
    const name = ses.goalName || 'Focus session';
    const category = ses.category || 'general';
    // What the session's time went to, if it's on that day: its task, or its
    // Done Today entry when it wasn't on a Top 5 task.
    const task = (ses.quick ? rec.quick.find(q => q.ledgerId && q.ledgerId === ses.doneId) : rec.tasks.find(t => t.name === name)) || null;
    const item = task || { name, category, ledgerId: null };
    out.push({
      id: `session:${s.key}`,
      label: label({ name, category }, ' (auto-closed session)'),
      kind: ses.quick ? 'quick' : 'task', item, task, sessionKey: s.key, current: s.minutes / 60,
    });
  });
  return out;
}

export function openCorrection({ rec, sessionKey = null, entity = null, longDate, getCategoryById, onSave }) {
  const options = choices(rec, getCategoryById);
  if (!options.length) return;

  const overlay = el('div', 'modal-overlay history-correct-overlay');
  const modal = el('div', 'quick-add-modal history-correct');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'history-correct-title');

  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
  };
  const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey, true);

  // Header
  const header = el('div', 'quick-add-header');
  const titles = el('div');
  const title = el('div', 'quick-add-title', 'Correct hours');
  title.id = 'history-correct-title';
  titles.append(title, el('div', 'quick-add-subtitle', longDate));
  const closeBtn = el('button', 'cat-modal-close');
  closeBtn.type = 'button';
  closeBtn.style.marginLeft = 'auto';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = CLOSE_SVG;
  closeBtn.addEventListener('click', close);
  header.append(titles, closeBtn);

  const explain = el('p', 'history-correct-explain',
    'Past days are kept as they were. A correction doesn\'t erase anything: it is added to your hours record with your reason, and from then on this day and the life area\'s total show the corrected time.');

  // What, and how much
  const whatLabel = el('label', 'history-correct-label', 'What needs correcting');
  const what = el('select', 'history-correct-what');
  what.id = 'history-correct-what';
  whatLabel.htmlFor = what.id;
  options.forEach(o => {
    const opt = el('option', null, o.label);
    opt.value = o.id;
    what.appendChild(opt);
  });

  const timeLabel = el('div', 'history-correct-label', 'Time it should show');
  const timeRow = el('div', 'history-correct-time');
  const hours = el('input', 'history-correct-hours');
  hours.type = 'number'; hours.min = '0'; hours.max = '24'; hours.step = '1'; hours.inputMode = 'numeric';
  hours.setAttribute('aria-label', 'Hours');
  const mins = el('input', 'history-correct-mins');
  mins.type = 'number'; mins.min = '0'; mins.max = '59'; mins.step = '5'; mins.inputMode = 'numeric';
  mins.setAttribute('aria-label', 'Minutes');
  timeRow.append(hours, el('span', 'history-correct-unit', 'h'), mins, el('span', 'history-correct-unit', 'm'));

  const effect = el('div', 'history-correct-effect');
  effect.setAttribute('aria-live', 'polite');

  const reasonLabel = el('label', 'history-correct-label', 'What happened?');
  const reason = el('textarea', 'history-correct-reason');
  reason.id = 'history-correct-reason';
  reasonLabel.htmlFor = reason.id;
  reason.rows = 3;
  reason.maxLength = 300;
  reason.placeholder = 'For example: I left the session running while I made dinner.';

  const actions = el('div', 'quick-add-actions');
  const cancel = el('button', 'btn btn-ghost', 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', close);
  const save = el('button', 'btn btn-primary history-correct-save', 'Save correction');
  save.type = 'button';
  actions.append(cancel, save);

  modal.append(header, explain, whatLabel, what, timeLabel, timeRow, effect, reasonLabel, reason, actions);
  overlay.appendChild(modal);

  const chosen = () => options.find(o => o.id === what.value);
  const setTime = h => {
    const total = Math.round(h * 60);
    hours.value = String(Math.floor(total / 60));
    mins.value = String(total % 60);
  };
  const target = () => (Number(hours.value) || 0) + (Number(mins.value) || 0) / 60;

  // Works out the correction and says what it changes; null when it can't be saved.
  function plan() {
    const o = chosen();
    const cat = getCategoryById(o.item.category);
    const p = correctionPlan({ current: o.current, target: target(), areaTotal: cat.totalHours });
    // A session's correction also moves its task: that must stay in range too.
    if (p.ok && o.task) {
      const t = correctionPlan({ current: o.task.hours, target: o.task.hours + p.delta100 / 100, areaTotal: cat.totalHours });
      if (!t.ok) return { ok: false, why: `${o.task.name} would go out of range (0–24h).` };
    }
    return { ...p, o, cat };
  }

  function update() {
    const p = plan();
    effect.innerHTML = '';
    if (!p.ok) {
      effect.classList.add('muted');
      effect.appendChild(el('p', null, p.why));
    } else {
      effect.classList.remove('muted');
      const name = p.o.sessionKey ? `The session for ${p.o.item.name}` : p.o.item.name;
      effect.appendChild(el('p', null, `${name}, on this day: ${hm(p.before)} → ${hm(p.after)}.`));
      if (p.o.task) effect.appendChild(el('p', null, `${p.o.task.name}, on this day: ${hm(p.o.task.hours)} → ${hm(p.o.task.hours + p.delta100 / 100)}.`));
      const areaLine = el('p');
      areaLine.append(areaLabel(p.cat, p.cat.name, 14), `, all time: ${hm(p.areaBefore)} → ${hm(p.areaAfter)}.`);
      effect.appendChild(areaLine);
    }
    save.disabled = !p.ok || !reason.value.trim();
  }

  what.addEventListener('change', () => { setTime(chosen().current); update(); });
  [hours, mins, reason].forEach(x => x.addEventListener('input', update));

  save.addEventListener('click', () => {
    const p = plan();
    const why = reason.value.trim();
    if (!p.ok || !why) return;
    const o = p.o;
    onSave({
      day: rec.date,
      kind: o.kind,
      // The archived item (or the session's task); the window never changes it.
      item: { name: o.item.name, category: o.item.category, ledgerId: o.item.ledgerId || null },
      key: itemKey(o.kind, o.item),
      delta100: p.delta100,
      reason: why,
      sessionId: o.sessionKey || undefined,
    });
    close();
  });

  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });

  // Opened from a session, or from an item's time on the timeline (`entity`).
  const asked = options.find(o => (sessionKey ? o.sessionKey === sessionKey : entity && !o.sessionKey && o.item.ledgerId === entity));
  what.value = (asked || options[0]).id;
  setTime(chosen().current);
  update();
  document.body.appendChild(overlay);
  // preventScroll: focusing must not scroll the page behind (§ Modals).
  (asked ? hours : what).focus({ preventScroll: true });
}
