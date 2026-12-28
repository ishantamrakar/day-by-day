// UI: the dock's + (rail on desktop, bottom bar on phones). One button that
// opens a small sheet: add a Task, a Done, a Distraction, a Backlog task, a
// Win or a Lesson, from anywhere.
//
// DOM. Not portable.
//
// Each choice opens the flow its card already uses (maintainer, 2026-12-10:
// reuse, don't rebuild): the task window for Top 5, Backlog and 5 to Avoid,
// "Log completed task" for Done. Wins and lessons have no window of their
// own (the card's field is the whole flow), so they get a one-field window
// here, saved through the journal's own add functions.
//
// From History, a choice first switches to Today: everything here is added
// to today, and the window then opens over the card it lands in, so you see
// it arrive. Back returns to History. (History is read-only by design: it's
// for looking back, not for adding.)
//
// The sheet and the journal window follow the modal rules
// (docs/design-system.md § Modals): `modal-overlay` + their own class,
// appended to body, closed by removal. Layout: style.css § Dock.

import { icon } from './icons.js';

let _ctx = null;
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

// ctx: {
//   openAddGoal(), openLogDone(), openAddDistraction(), openAddBacklog(),
//   addWin(text), addLesson(text),
//   isTop5Full(), isAvoidFull(), startFocus(), hasTasks(),
//   currentView(), showView(view),
// }
export function configure(c) {
  _ctx = c;
  document.querySelectorAll('[data-add-sheet]').forEach(btn => {
    btn.addEventListener('click', () => openAddSheet(btn));
  });
}

// Icons are the cards' own badge icons where there is one (target, check,
// prohibit, archive), so each choice maps onto the card it lands in; tiles
// wear that card's tint (style.css § DOCK). Hints stay one short line: two
// columns leave little room.
const ITEMS = [
  {
    // Not an adding, but this is where a phone's thumb goes to begin something
    // (maintainer, 2026-12-27). Its own row, first.
    id: 'focus', label: 'Start focus', icon: 'play-fill', card: '#goals-section',
    hint: () => (ctx.hasTasks() ? 'On one of your Top 5, starting now' : 'Add a task to Top 5 first'),
    noField: true, // nothing to type next: no keyboard
    disabled: () => !ctx.hasTasks(),
    run: () => ctx.startFocus(),
  },
  {
    // A full Top 5 sends the task to the backlog, so that's the card to show
    // (it scrolled to Top 5 until 2026-12-15, where the task never appeared).
    id: 'task', label: 'Task', icon: 'target-bold',
    card: () => (ctx.isTop5Full() ? '#backlog-section' : '#goals-section'),
    hint: () => (ctx.isTop5Full() ? 'Top 5 is full: it goes to the backlog' : 'For today\'s Top 5'),
    run: () => ctx.openAddGoal(),
  },
  {
    id: 'done', label: 'Done', icon: 'check-circle-bold', card: '#done-section',
    hint: () => 'Already finished today',
    run: () => ctx.openLogDone(),
  },
  {
    id: 'distraction', label: 'Distraction', icon: 'prohibit-bold', card: '#distractions-section',
    hint: () => (ctx.isAvoidFull() ? '5 to Avoid is full today' : 'To keep off your plate'),
    disabled: () => ctx.isAvoidFull(),
    run: () => ctx.openAddDistraction(),
  },
  {
    id: 'backlog', label: 'Backlog', icon: 'archive-bold', card: '#backlog-section',
    hint: () => 'For another day',
    run: () => ctx.openAddBacklog(),
  },
  {
    id: 'win', label: 'Win', icon: 'sparkle-bold', card: '#journal-section',
    hint: () => 'What went well',
    run: () => openJournalEntry('win'),
  },
  {
    id: 'lesson', label: 'Lesson', icon: 'lightbulb-bold', card: '#journal-section',
    hint: () => 'What to do differently',
    run: () => openJournalEntry('lesson'),
  },
];

const CLOSE_ICON = icon('x', 14);

export function openAddSheet(anchor) {
  document.querySelectorAll('.add-sheet-overlay').forEach(el => el.remove());

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay add-sheet-overlay';

  const sheet = document.createElement('div');
  sheet.className = 'add-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-labelledby', 'add-sheet-title');

  const header = document.createElement('div');
  header.className = 'add-sheet-header';
  const title = document.createElement('h2');
  title.className = 'add-sheet-title';
  title.id = 'add-sheet-title';
  title.textContent = 'Add to today';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'cat-modal-close';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = CLOSE_ICON;
  header.append(title, closeBtn);

  let restoreFocus = true;
  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (restoreFocus && anchor && anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  closeBtn.addEventListener('click', close);

  const grid = document.createElement('div');
  grid.className = 'add-sheet-grid';
  ITEMS.forEach(item => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `add-sheet-item add-sheet-item--${item.id}`;
    b.dataset.add = item.id;
    b.disabled = item.disabled ? item.disabled() : false;
    // A Phosphor icon on its card's tint (emoji until 2026-12-15).
    const tile = document.createElement('span');
    tile.className = 'add-sheet-icon';
    tile.setAttribute('aria-hidden', 'true');
    tile.innerHTML = icon(item.icon, 20);
    const label = document.createElement('span');
    label.className = 'add-sheet-label';
    label.textContent = item.label;
    const hint = document.createElement('span');
    hint.className = 'add-sheet-hint';
    hint.textContent = item.hint();
    b.append(tile, label, hint);
    b.addEventListener('click', () => {
      // The chosen flow takes focus; don't pull it back to the +.
      restoreFocus = false;
      if (!item.noField) primeKeyboard();
      close();
      // After the modal observer in app.js has seen the sheet go and let the
      // page scroll again (its callback is a microtask queued by the
      // removal, so it runs before this one). Scrolling while the page is
      // still pinned does nothing, and the next window would pin it where
      // it was.
      queueMicrotask(() => runItem(item));
    });
    grid.appendChild(b);
  });

  sheet.append(header, grid);
  overlay.appendChild(sheet);
  // Tapping the dimmed page closes; taps inside the sheet don't.
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  document.body.appendChild(overlay);
  placeBeside(sheet, anchor);
  addCollapse(overlay, sheet, anchor, close);
  const first = grid.querySelector('button:not(:disabled)');
  if (first) first.focus({ preventScroll: true });
}

function runItem(item) {
  if (ctx.currentView() !== 'today') ctx.showView('today');
  revealCard(typeof item.card === 'function' ? item.card() : item.card);
  item.run();
}

// One choice without the sheet: a folded card's slim row on a phone opens
// its own choice straight away (js/ui/card-fold.js). Called from a tap, so
// the keyboard is primed the same way.
export function runChoice(id) {
  const item = ITEMS.find(i => i.id === id);
  if (!item || (item.disabled && item.disabled())) return;
  primeKeyboard();
  runItem(item);
}

// iPhone Safari opens the keyboard only for a field focused during the tap
// itself. The task windows focus their name a moment after they open
// (modals.js focusFirstField), so from the sheet the keyboard came up for
// Win and Lesson (focused at once) but not Task, Done, Distraction or Backlog
// (maintainer, 2026-12-12). So the tap focuses a hidden field first, which
// brings the keyboard up; the window's own field takes focus from it a
// moment later and the keyboard stays. The stand-in goes once it loses
// focus, or after a second if nothing took it.
function primeKeyboard() {
  const stand = document.createElement('input');
  stand.type = 'text';
  stand.className = 'keyboard-stand-in';
  stand.setAttribute('aria-hidden', 'true');
  stand.tabIndex = -1;
  document.body.appendChild(stand);
  stand.focus({ preventScroll: true });
  const drop = () => {
    if (document.activeElement === stand) stand.blur();
    stand.remove();
  };
  stand.addEventListener('blur', () => stand.remove(), { once: true });
  setTimeout(drop, 1000);
}

// Phones: the sheet covers the dock, so the + turns into a collapse button
// in the very same place (maintainer, 2026-12-12): an accidental open closes
// with a second tap where the thumb already is. It replaces the header's ✕
// (CSS hides it when the sheet has one). Desktop keeps the ✕: its sheet
// sits beside the rail and the + stays visible.
function addCollapse(overlay, sheet, anchor, close) {
  const disc = anchor && anchor.closest('#dock-bar') && anchor.querySelector('.dock-bar-add-disc');
  if (!disc || !disc.getClientRects().length) return;
  const r = disc.getBoundingClientRect();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'add-sheet-collapse';
  btn.setAttribute('aria-label', 'Close');
  btn.innerHTML = disc.innerHTML;
  Object.assign(btn.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  btn.addEventListener('click', close);
  overlay.appendChild(btn);
  sheet.classList.add('has-collapse');
  // Room under the tiles for the button, so it never covers one.
  sheet.style.setProperty('--add-sheet-collapse-room', `${Math.ceil(window.innerHeight - r.top + 12)}px`);
}

// Desktop: the sheet floats beside the rail, level with the + that opened
// it. Phones: CSS makes it a bottom sheet and ignores `top`.
function placeBeside(sheet, anchor) {
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  const h = sheet.offsetHeight;
  const top = Math.max(12, Math.min(r.top - 8, window.innerHeight - h - 12));
  sheet.style.setProperty('--add-sheet-top', `${Math.round(top)}px`);
}

// Brings the card the new item lands in into view (without animation: the
// page is about to be pinned behind the window that opens next, and a
// smooth scroll would be cut off midway). A card already on screen stays put.
function revealCard(sel) {
  const card = document.querySelector(sel);
  if (!card) return;
  const r = card.getBoundingClientRect();
  const bar = document.getElementById('dock-bar');
  const bottom = window.innerHeight - (bar && bar.getClientRects().length ? bar.offsetHeight : 0);
  if (r.top >= 0 && r.top < bottom - 120) return;
  window.scrollTo(0, Math.max(0, window.scrollY + r.top - 24));
}

// A one-field window for a win or a lesson, in the task window's look.
function openJournalEntry(kind) {
  const isWin = kind === 'win';
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay quick-add-modal-overlay journal-entry-overlay';
  const modal = document.createElement('div');
  modal.className = 'quick-add-modal journal-entry-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  const header = document.createElement('div');
  header.className = 'quick-add-header';
  const title = document.createElement('div');
  title.className = 'quick-add-title';
  title.textContent = isWin ? 'A win from today' : 'A lesson from today';
  modal.setAttribute('aria-label', title.textContent);
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'cat-modal-close';
  closeBtn.style.marginLeft = 'auto';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = CLOSE_ICON;
  header.append(title, closeBtn);

  const inputRow = document.createElement('div');
  inputRow.className = 'quick-add-input-row';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'quick-add-input';
  // The card's own placeholders, so both ways in ask the same question.
  input.placeholder = isWin ? 'What went well today?' : 'What would you do differently?';
  input.maxLength = 200;
  inputRow.appendChild(input);

  const actions = document.createElement('div');
  actions.className = 'cat-modal-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'btn btn-ghost';
  cancel.textContent = 'Cancel';
  const save = document.createElement('button');
  save.type = 'button';
  save.className = 'btn btn-primary';
  save.textContent = isWin ? 'Add win' : 'Add lesson';
  actions.append(cancel, save);

  const close = () => overlay.remove();
  const confirm = () => {
    const text = input.value.trim();
    if (!text) { input.focus({ preventScroll: true }); return; }
    close();
    if (isWin) ctx.addWin(text); else ctx.addLesson(text);
  };
  closeBtn.addEventListener('click', close);
  cancel.addEventListener('click', close);
  save.addEventListener('click', confirm);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); confirm(); }
    if (e.key === 'Escape') close();
  });
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });

  modal.append(header, inputRow, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  input.focus({ preventScroll: true });
}
