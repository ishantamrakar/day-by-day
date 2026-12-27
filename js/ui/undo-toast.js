// UI: "Task deleted · Undo" — the touch-screen way to undo.
//
// Why (2026-12): undo was Cmd+Z only, so on a phone a delete from the ⋯ menu
// (or a demote, or a journal delete) couldn't be taken back. Every undoable
// action already lands on one undo stack (app.js); this shows a calm toast
// for the newest entry, and its button runs the same undo as Cmd+Z.
//
// One toast at a time: a newer action replaces it. It fades after a few
// seconds; the entry stays on the stack (Cmd+Z still works with a keyboard).

const SHOW_MS = 6000;

const LABELS = {
  goal: 'Task deleted',
  time: 'Time removed',
  demote: 'Moved to backlog',
  backlog: 'Removed from backlog',
  quickDone: 'Quick win deleted',
  distraction: 'Removed',
  successes: 'Entry deleted',
  failures: 'Entry deleted',
  focusSession: 'Session deleted',
  pastProgress: 'Progress updated',
};

let current = null; // { el, timer }

export function dismissUndoToast() {
  if (!current) return;
  clearTimeout(current.timer);
  current.el.remove();
  current = null;
}

// entry: the undo-stack entry just pushed. undo(): undoes the top of the
// stack. isTop(entry): whether `entry` is still the top (only then does the
// button undo; anything newer has its own toast).
export function showUndoToast(entry, { undo, isTop }) {
  dismissUndoToast();
  const el = document.createElement('div');
  el.className = 'undo-toast';
  el.setAttribute('role', 'status');

  const text = document.createElement('span');
  text.className = 'undo-toast-text';
  text.textContent = entry.label || LABELS[entry.type] || 'Done';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'undo-toast-btn';
  btn.textContent = 'Undo';
  btn.addEventListener('click', () => {
    if (isTop(entry)) undo();
    dismissUndoToast();
  });

  el.append(text, btn);
  document.body.appendChild(el);
  current = { el, timer: setTimeout(dismissUndoToast, SHOW_MS) };
}

// The same toast with no button: a quiet note that something good happened
// (a strong stretch after a focus session, H7, 2026-12-11). One slot with the
// undo toast: whichever came last is shown.
export function showNoteToast(message) {
  dismissUndoToast();
  const el = document.createElement('div');
  el.className = 'undo-toast note-toast';
  el.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.className = 'undo-toast-text';
  text.textContent = message;
  el.appendChild(text);
  document.body.appendChild(el);
  current = { el, timer: setTimeout(dismissUndoToast, SHOW_MS) };
}
