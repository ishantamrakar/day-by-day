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
import { icon } from './icons.js';
import { syncFold } from './card-fold.js';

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
}

// The task window, adding to Top 5. Also the dock's + → Task. With Top 5
// full the task goes to the backlog (addFromModal), and the window says so
// up front: it said "Add to Today's Top 5" until 2026-12-15.
export function openAddGoalModal(name = '') {
  const full = ctx.getActiveGoals().length >= ctx.MAX_GOALS;
  ctx.openTaskDetailModal({ name, category: null, repeatable: false,
    ...(full ? { title: 'Top 5 is full: add to Backlog' } : {}) }, addFromModal);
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
  // Phones only (style.css): with no add row, an empty Top 5 says where
  // adding lives.
  const hint = document.getElementById('goals-empty-hint');
  if (hint) hint.hidden = active.length > 0;
}

function createGoalElement(goal, index, displayNumber) {
  const item = document.createElement('div');
  item.className = 'task-item';
  item.dataset.goalIndex = index;

  const topRow = document.createElement('div');
  topRow.className = 'task-top-row';

  const dragHandle = document.createElement('span');
  dragHandle.className = 'task-drag-handle';
  dragHandle.innerHTML = icon('dots-six-vertical-bold', 14);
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
  deleteBtn.innerHTML = icon('x', 12);
  deleteBtn.title = 'Remove';
  deleteBtn.addEventListener('click', () => { ctx.permanentlyDeleteGoal(index); });

  const focusBtn = document.createElement('button');
  focusBtn.className = 'task-focus-btn in-row-menu';
  focusBtn.title = 'Focus on this task';
  focusBtn.innerHTML = icon('radio-button', 13);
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
  demoteBtn.innerHTML = icon('arrow-down', 11) + ' Backlog';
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

  // The hover buttons, together: on a computer they float over the row's
  // top edge instead of taking room from the name (style.css § One line per
  // Top 5 task); elsewhere the wrapper is display: contents.
  const tools = document.createElement('span');
  tools.className = 'task-row-tools';
  tools.append(demoteBtn, focusBtn, deleteBtn);
  trailing.push(tools);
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

  // No "Progress" word beside it (maintainer, 2026-12-16): the slider and its
  // % say it, and the aria-label names it.
  const pg = document.createElement('div'); pg.className = 'log-group';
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
  pg.append(ps, pv);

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
  syncFold('distractions', ctx.state.distractions.length === 0);
}

function createDistractionElement(dist, index) {
  const item = document.createElement('div');
  item.className = 'task-item distraction';
  item.dataset.distIndex = index;

  const topRow = document.createElement('div');
  topRow.className = 'task-top-row';

  const dragHandle = document.createElement('span');
  dragHandle.className = 'task-drag-handle';
  dragHandle.innerHTML = icon('dots-six-vertical', 14);

  const number = document.createElement('span');
  number.className = 'task-number';
  number.textContent = index + 1;

  const name = document.createElement('span');
  name.className = 'task-name';
  name.textContent = dist.name;
  makeEditable(name, newVal => { ctx.state.distractions[index].name = newVal; ctx.saveState(); });

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'task-delete';
  deleteBtn.innerHTML = icon('x', 12);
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
