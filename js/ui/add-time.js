// UI: the Add time window: add time to a task, a quick win or a distraction,
// and take back time added by mistake.
//
// One window for all of them (maintainer, 2026-12-26); how long and when is
// js/ui/time-picker.js. Hours are never typed over: a wrong entry is removed
// and added again, so what the hours record says happened is what the user said.

import { formatHours } from '../core/format.js';
import { DEFAULT_AREA_COLOR } from '../core/palette.js';
import { itemTimes } from '../core/hand-times.js';
import { makeTimePicker } from './time-picker.js';
import { clock } from './day-strip.js';
import { areaLabel } from './area-icon.js';
import { icon } from './icons.js';

let _ctx = null;
export function configure(c) { _ctx = c; }
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

let open = null; // the window's close()

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  n.className = className;
  if (text) n.textContent = text;
  if (tag === 'button') n.type = 'button';
  return n;
};

// The hours on a row (Top 5, 5 to Avoid, Done today): a button that opens the
// window. `kind` as in the hours record.
export function makeHoursButton(kind, item, className, emptyClass) {
  const b = el('button', className);
  b.textContent = formatHours(item.hours);
  b.classList.toggle(emptyClass, !(item.hours > 0));
  b.title = 'Add time';
  b.setAttribute('aria-label', `${item.hours > 0 ? formatHours(item.hours) : 'No time yet'}. Add time to ${item.name}`);
  b.addEventListener('click', e => { e.stopPropagation(); openAddTime(kind, item); });
  return b;
}

const isSession = t => !!t.sessionId;
function timeWords(t) {
  if (t.start) return `${t.about ? 'About ' : ''}${clock(t.start)} – ${clock(t.end)}`;
  if (isSession(t)) return 'Focus session';
  return t.source === 'hand' || t.source === 'edit' ? `Added at ${clock(t.at)}` : 'Earlier';
}

export function openAddTime(kind, item) {
  if (open) open();

  const cat = ctx.getCategoryById(item.category || 'general');
  const color = cat ? cat.color : DEFAULT_AREA_COLOR;
  const overlay = el('div', 'modal-overlay focus-modal-overlay');
  const modal = el('div', 'focus-modal');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-label', `Add time to ${item.name}`);

  function close() {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    open = null;
  }
  function onKey(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    close();
  }
  // The day can turn over (or the item go) behind an open window: time added
  // then would land on something that's no longer there.
  const stillThere = () => ctx.isLiveItem(item) || (close(), false);

  const header = el('div', 'focus-modal-header');
  const catTag = el('span', 'focus-modal-cat-tag');
  catTag.style.setProperty('--cat-color', color);
  catTag.append(areaLabel(cat, cat ? cat.name : 'General', 14));
  const closeBtn = el('button', 'focus-modal-close');
  closeBtn.innerHTML = icon('x', 14);
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.addEventListener('click', close);
  header.append(catTag, closeBtn);

  // ── What's there already: folded, and only when there is some ──
  const logged = el('div', 'add-time-logged');
  let shown = false, removed = null; // removed: { t, restore }, the last one taken away
  function paintLogged() {
    const times = itemTimes(ctx.ledger, item.ledgerId);
    logged.replaceChildren();
    if (!times.length && !removed) return;
    const head = el('div', 'add-time-logged-head');
    head.append(el('span', '', item.hours > 0 ? `${formatHours(item.hours)} so far` : 'Nothing yet'));
    const change = el('button', 'add-time-link', shown ? 'Done' : 'Change');
    change.setAttribute('aria-expanded', String(shown));
    change.addEventListener('click', () => { shown = !shown; removed = null; paintLogged(); });
    head.append(change);
    logged.append(head);
    if (!shown) return;
    const list = el('ul', 'add-time-list');
    const rows = [...times, ...(removed ? [removed.t] : [])].sort((a, b) => b.at - a.at);
    rows.forEach(t => {
      const gone = removed && removed.t.id === t.id;
      const li = el('li', gone ? 'add-time-gone' : '');
      li.append(el('span', 'add-time-list-when', gone ? 'Removed' : timeWords(t)), el('span', 'add-time-list-hours', formatHours(t.hours100 / 100, '0m')));
      if (gone) {
        const back = el('button', 'add-time-link', 'Undo');
        back.addEventListener('click', () => { if (!stillThere()) return; removed.restore(); removed = null; paintLogged(); picker.refresh(); });
        li.append(back);
      } else if (!isSession(t)) {
        const x = el('button', 'add-time-remove');
        x.innerHTML = icon('x', 12);
        x.setAttribute('aria-label', `Remove ${formatHours(t.hours100 / 100, '0m')}, ${timeWords(t)}`);
        x.addEventListener('click', () => { if (!stillThere()) return; removed = { t, restore: ctx.removeTime(kind, item, t) }; paintLogged(); picker.refresh(); });
        li.append(x);
      }
      list.append(li);
    });
    logged.append(list);
    // A session's time is the session's: taking it away here would leave the
    // journal saying something else.
    if (times.some(isSession)) logged.append(el('p', 'add-time-note', 'Focus sessions are deleted in the journal.'));
  }

  // ── How long, and when ──
  let doNow = null;
  if (kind === 'task' && (item.progress || 0) < 100) {
    doNow = el('div', 'add-time-now');
    doNow.append(el('span', '', 'Doing it now?'));
    const go = el('button', 'add-time-focus');
    go.innerHTML = `${icon('play-fill', 13)}<span>Start focus</span>`;
    go.addEventListener('click', () => { if (!stillThere()) return; close(); ctx.startFocus(item); });
    doNow.append(go);
  }
  const addBtn = el('button', 'btn btn-primary focus-add-time-btn');
  const picker = makeTimePicker({
    day: ctx.dayTimes, color, empty: doNow,
    maxMins: () => Math.max(0, Math.floor((24 - (item.hours || 0)) * 60)),
    onChange: mins => {
      addBtn.disabled = !mins;
      addBtn.textContent = mins ? `Add ${formatHours(mins / 60, '0m')}` : 'Add time';
    },
  });
  addBtn.addEventListener('click', () => {
    if (!stillThere()) return;
    ctx.addTime(kind, item, picker.getHours(), picker.getSpan());
    close();
  });

  paintLogged();
  modal.append(header, el('h2', 'focus-modal-task-name', item.name), logged, picker.el, addBtn);
  overlay.append(modal);
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  document.addEventListener('keydown', onKey);
  open = close;
}
