// UI: today's Top 5 and distractions lists. The rows of both cards, and the
// add inputs under each.
//
// DOM. Not portable.
//
// Rows edit through an index into the live state array. A Top 5 row's index
// is its position in state.goals, not in the active subset shown, because
// completed goals sit in the Done Today card but stay in the same array.
//
// Enter and the + button both open the task window, pre-filled with
// whatever was typed, so a new task gets its life area on the way in
// (maintainer, 2026-12-10). Enter used to file it under General silently,
// and an area nobody chose is time logged to the wrong place. The same goes
// for 5 to Avoid. Both respect their limits (MAX_GOALS, MAX_DISTRACTIONS).

import { formatHours } from '../core/format.js';
import { pulseBlobEvent } from './blobs.js';
import { makeInlineHoursEditor } from './time-ring.js';
import { makeEditable, updateSliderFill } from './editable.js';
import { goalToBacklogItem } from '../core/backlog.js';
import { isDragging } from './drag.js';
import { makeRowMenuButton } from './row-menu.js';
import { moveOne } from '../core/order.js';

let _ctx = null;
export function configure(c) {
  _ctx = c;
  const { addGoalBtn, goalInputEl, addDistractionBtn, distractionInputEl } = c;

  addGoalBtn.addEventListener('click', () => openAddGoalModal(goalInputEl.value.trim()));
  goalInputEl.addEventListener('keydown', e => {
    // isComposing: Enter that confirms an IME candidate isn't a submit.
    if (e.key !== 'Enter' || e.isComposing) return;
    const n = goalInputEl.value.trim();
    if (!n || ctx.getActiveGoals().length >= ctx.MAX_GOALS) return;
    openAddGoalModal(n);
  });
  addDistractionBtn.addEventListener('click', () => openAddDistractionModal(distractionInputEl.value.trim()));
  distractionInputEl.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const n = distractionInputEl.value.trim();
    if (n) openAddDistractionModal(n);
  });
}
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

// The add-goal modal's confirm. If Top 5 is full by then, the task goes to
// the backlog (the quick-add modal's rule) and the Top 5 card gives the same
// small shake as a drop onto a full Top 5. Nothing typed is thrown away.
function addFromModal(result) {
  if (!result.name) return;
  const goalInputEl = ctx.goalInputEl;
  if (ctx.getActiveGoals().length >= ctx.MAX_GOALS) {
    ctx.backlog.push({ name: result.name, category: result.category || null, repeatable: result.repeatable });
    goalInputEl.value = '';
    ctx.saveBacklog(); ctx.render();
    const goalsCard = document.getElementById('goals-section');
    if (goalsCard) {
      goalsCard.classList.add('goals-drop-full');
      setTimeout(() => goalsCard.classList.remove('goals-drop-full'), 600);
    }
    return;
  }
  ctx.state.goals.push({ name: result.name, hours: 0, progress: 0, category: result.category || null, repeatable: result.repeatable });
  goalInputEl.value = '';
  ctx.saveState(); ctx.render(); pulseBlobEvent('add');
  if (window.DayByDayNotifications) window.DayByDayNotifications.onGoalsUpdated(ctx.state.goals);
}

// The task window, adding to Top 5. Also the dock's + → Task.
export function openAddGoalModal(name = '') {
  ctx.openTaskDetailModal({ name, category: null, repeatable: false }, addFromModal);
}

// The same window, for 5 to Avoid: a name and the life area its time comes
// out of. No repeatable toggle: a distraction never carries forward.
export function openAddDistractionModal(name = '') {
  if (ctx.state.distractions.length >= ctx.MAX_DISTRACTIONS) return;
  ctx.openTaskDetailModal({
    name, category: null, title: 'Add to 5 to Avoid', placeholder: 'What should you avoid?',
    confirmLabel: 'Add', hideRepeatable: true, theme: { accent: 'var(--distraction)' },
  }, result => {
    if (!result.name || ctx.state.distractions.length >= ctx.MAX_DISTRACTIONS) return;
    ctx.state.distractions.push({ name: result.name, hours: 0, category: result.category || 'general' });
    ctx.distractionInputEl.value = '';
    ctx.saveState(); ctx.render();
    pulseBlobEvent('distraction');
  });
}

export function renderGoals() {
  const goalsListEl = ctx.goalsListEl;
  goalsListEl.innerHTML = '';
  const active = ctx.getActiveGoals();
  active.forEach((goal, i) => {
    const realIndex = ctx.state.goals.indexOf(goal);
    goalsListEl.appendChild(createGoalElement(goal, realIndex, i + 1));
  });
}

function createGoalElement(goal, index, displayNumber) {
  const item = document.createElement('div');
  item.className = 'task-item';
  item.dataset.goalIndex = index;

  const topRow = document.createElement('div');
  topRow.className = 'task-top-row';

  const dragHandle = document.createElement('span');
  dragHandle.className = 'task-drag-handle';
  dragHandle.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 256 256" fill="currentColor"><path d="M108,60A16,16,0,1,1,92,44,16,16,0,0,1,108,60Zm56,0a16,16,0,1,1-16-16A16,16,0,0,1,164,60ZM108,128a16,16,0,1,1-16-16A16,16,0,0,1,108,128Zm56,0a16,16,0,1,1-16-16A16,16,0,0,1,164,128ZM108,196a16,16,0,1,1-16-16A16,16,0,0,1,108,196Zm56,0a16,16,0,1,1-16-16A16,16,0,0,1,164,196Z"/></svg>';
  dragHandle.title = 'Drag to reorder';

  const number = document.createElement('span');
  number.className = 'task-number';
  number.textContent = displayNumber;

  const name = document.createElement('span');
  name.className = 'task-name';
  name.textContent = goal.name;
  makeEditable(name, newVal => { ctx.state.goals[index].name = newVal; ctx.saveState(); });

  const deleteBtn = document.createElement('button');
  // `in-row-menu`: hidden on touch screens, where the ⋯ menu offers it.
  deleteBtn.className = 'task-delete in-row-menu';
  deleteBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 256 256" fill="currentColor"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg>';
  deleteBtn.title = 'Remove';
  deleteBtn.addEventListener('click', () => { ctx.permanentlyDeleteGoal(index); });

  const focusBtn = document.createElement('button');
  focusBtn.className = 'task-focus-btn in-row-menu';
  focusBtn.title = 'Focus on this task';
  focusBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 256 256" fill="currentColor"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm0-144a56,56,0,1,0,56,56A56.06,56.06,0,0,0,128,72Zm0,96a40,40,0,1,1,40-40A40,40,0,0,1,128,168Z"/></svg>';
  focusBtn.addEventListener('click', e => { e.stopPropagation(); ctx.openFocusModal(goal, index); });

  const trailing = [];
  if (goal.prevHours > 0) {
    const badge = document.createElement('span');
    badge.className = 'prev-hours-badge';
    badge.title = 'Hours invested in previous sessions';
    badge.textContent = `${goal.prevHours}h prev`;
    trailing.push(badge);
  }

  // Demote button — shown on all goals (fade-in on hover), not just fromBacklog
  const demoteBtn = document.createElement('button');
  demoteBtn.className = 'btn-demote in-row-menu' + (goal.fromBacklog ? '' : ' btn-demote-any');
  demoteBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 256 256" fill="currentColor"><path d="M229.66,149.66l-96,96a8,8,0,0,1-11.32,0l-96-96a8,8,0,0,1,11.32-11.32L120,226.69V40a8,8,0,0,1,16,0V226.69l82.34-88.35a8,8,0,0,1,11.32,11.32Z"/></svg> Backlog';
  demoteBtn.title = 'Move to backlog';
  const demote = () => {
    const goal = ctx.state.goals[index];
    const backlogItem = goalToBacklogItem(goal);
    ctx.backlog.push(backlogItem);
    ctx.state.goals.splice(index, 1);
    ctx.undoStack.push({ type: 'demote', item: goal, index, backlogItem });
    ctx.saveState(); ctx.saveBacklog(); ctx.render(); // render() includes the sidebar
  };
  demoteBtn.addEventListener('click', demote);

  // Touch screens: one ⋯ button in place of the hover buttons and the drag
  // handle (see js/ui/row-menu.js). Moves step over completed goals, which
  // share state.goals but aren't shown in Top 5.
  const isActive = g => (g.progress || 0) < 100;
  const move = dir => () => {
    if (moveOne(ctx.state.goals, index, dir, isActive)) { ctx.saveState(); ctx.render(); }
  };
  const menuBtn = makeRowMenuButton(goal.name, () => {
    const pos = ctx.getActiveGoals().indexOf(ctx.state.goals[index]);
    const count = ctx.getActiveGoals().length;
    return [
      // Named for both jobs (2026-12): the window it opens is where time is
      // logged too, which "Focus" alone hid.
      { label: 'Focus / Add time', onSelect: () => ctx.openFocusModal(goal, index) },
      { label: 'Move up', onSelect: move(-1), disabled: pos <= 0 },
      { label: 'Move down', onSelect: move(1), disabled: pos === -1 || pos >= count - 1 },
      { label: 'Move to backlog', onSelect: demote },
      { label: 'Delete', onSelect: () => ctx.permanentlyDeleteGoal(index), danger: true },
    ];
  });

  trailing.push(demoteBtn);
  trailing.push(focusBtn);
  trailing.push(deleteBtn);
  trailing.push(menuBtn);
  topRow.append(dragHandle, number, name, ...trailing);

  const logRow = document.createElement('div');
  logRow.className = 'task-logging-row';

  // Hours pill — clickable to edit inline, matches done-card badge style
  const hoursPill = document.createElement('span');
  hoursPill.className = 'goal-hours-pill';
  hoursPill.dataset.goalIndex = index;

  function renderHoursPill() {
    const h = ctx.state.goals[index].hours || 0;
    hoursPill.textContent = formatHours(h);
    hoursPill.classList.toggle('goal-hours-pill--empty', h === 0);
  }
  renderHoursPill();

  makeInlineHoursEditor(hoursPill, {
    getValue: () => ctx.state.goals[index].hours,
    onCommit: (v) => {
      ctx.setHours(ctx.state.goals[index], 'task', v);
      ctx.saveState();
      ctx.renderSummary();
    },
    render: renderHoursPill,
  });

  const pg = document.createElement('div'); pg.className = 'log-group';
  const pl = document.createElement('label'); pl.textContent = 'Progress';
  const ps = document.createElement('input');
  ps.type = 'range'; ps.className = 'progress-slider'; ps.setAttribute('aria-label', 'Progress'); ps.min = '0'; ps.max = '100'; ps.step = '5';
  ps.value = goal.progress || 0;
  updateSliderFill(ps);
  const pv = document.createElement('span');
  pv.className = 'progress-value'; pv.textContent = (goal.progress || 0) + '%';
  ps.addEventListener('input', () => {
    const val = parseInt(ps.value);
    pv.textContent = val + '%';
    ctx.state.goals[index].progress = val;
    updateSliderFill(ps);
    ctx.saveState();
    if (val >= 100) {
      item.classList.add('task-completing');
      pulseBlobEvent('complete');
      // Let the completion animation play, then re-render — but never under
      // a drag or an open inline editor, which the rebuild would tear down
      // (losing the edit). Those finish first; then the row leaves Top 5.
      setTimeout(function settle() {
        if (isDragging() || ctx.goalsListEl.querySelector('.inline-edit-input, .done-hours-input')) {
          setTimeout(settle, 200);
          return;
        }
        ctx.render();
      }, 350);
    } else {
      ctx.renderSummary();
    }
  });
  pg.append(pl, ps, pv);

  // Repeat icon — sits in log row, only visible when repeatable
  const repeatIcon = document.createElement('span');
  repeatIcon.className = 'task-repeat-badge' + (goal.repeatable ? '' : ' hidden');
  repeatIcon.title = 'Repeatable — carries forward if not done';
  repeatIcon.textContent = '↻';

  // Category + repeatable pill — opens context popover with both controls
  const catPill = ctx.createCategoryPill(
    goal.category,
    newId => {
      const g = ctx.state.goals[index];
      ctx.moveHours(g, 'task', g.category, newId); // today's hours go with it
      g.category = newId; ctx.saveState(); ctx.renderSidebar();
    },
    () => ctx.state.goals[index].repeatable || false,
    newVal => {
      ctx.state.goals[index].repeatable = newVal;
      ctx.saveState();
      repeatIcon.classList.toggle('hidden', !newVal);
    }
  );

  logRow.append(hoursPill, pg, repeatIcon, catPill);
  item.append(topRow, logRow);

  // Task-level drag & drop — reorder within Top 5, or drag out to backlog
  ctx.setupTaskDrag(item, ctx.goalsListEl, 'goal');

  return item;
}

export function renderDistractions() {
  const distractionsListEl = ctx.distractionsListEl;
  distractionsListEl.innerHTML = '';
  ctx.state.distractions.forEach((d, i) => {
    const el = createDistractionElement(d, i);
    distractionsListEl.appendChild(el);
    ctx.setupTaskDrag(el, distractionsListEl, 'distraction');
  });
}

function createDistractionElement(dist, index) {
  const item = document.createElement('div');
  item.className = 'task-item distraction';
  item.dataset.distIndex = index;

  const topRow = document.createElement('div');
  topRow.className = 'task-top-row';

  const dragHandle = document.createElement('span');
  dragHandle.className = 'task-drag-handle';
  dragHandle.textContent = '☰';

  const number = document.createElement('span');
  number.className = 'task-number';
  number.textContent = index + 1;

  const name = document.createElement('span');
  name.className = 'task-name';
  name.textContent = dist.name;
  makeEditable(name, newVal => { ctx.state.distractions[index].name = newVal; ctx.saveState(); });

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'task-delete';
  deleteBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 256 256" fill="currentColor"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg>';
  deleteBtn.title = 'Remove';
  deleteBtn.addEventListener('click', () => {
    // Its hours leave its life area too, as a deleted task's do; undo puts
    // them back. (Until 2026-12-10 a deleted distraction left them there.)
    const d = ctx.state.distractions[index];
    const hoursTaken = -ctx.logHours({ item: d, kind: 'distraction', delta: -(d.hours || 0), source: 'delete' });
    ctx.undoStack.push({ type: 'distraction', item: d, index, kind: 'distraction', hoursTaken });
    ctx.state.distractions.splice(index, 1); ctx.saveState(); ctx.render();
  });

  topRow.append(dragHandle, number, name, deleteBtn);

  const logRow = document.createElement('div');
  logRow.className = 'task-logging-row';
  const hg = document.createElement('div'); hg.className = 'log-group';
  const hl = document.createElement('label'); hl.textContent = 'Hours spent';
  const hi = document.createElement('input');
  hi.type = 'number'; hi.className = 'hours-input'; hi.min = '0'; hi.max = '24'; hi.step = '0.25';
  hi.value = dist.hours || 0;
  hi.addEventListener('change', () => {
    let v = Math.max(0, Math.min(24, parseFloat(hi.value) || 0));
    hi.value = v;
    // Typed by hand: recorded as 'hand' (the hours pills on tasks are 'edit').
    ctx.setHours(ctx.state.distractions[index], 'distraction', v, 'hand');
    ctx.saveState();
    ctx.renderSummary();
  });
  hg.append(hl, hi);

  // Category pill for distractions
  const catPill = ctx.createCategoryPill(dist.category, newId => {
    const d = ctx.state.distractions[index];
    ctx.moveHours(d, 'distraction', d.category, newId); // its hours go with it
    d.category = newId;
    ctx.saveState();
    ctx.renderSidebar();
  });

  logRow.append(hg, catPill);

  item.append(topRow, logRow);
  return item;
}
