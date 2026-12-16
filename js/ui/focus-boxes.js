// UI: the running focus session on a phone.
//
// Why (2026-12): the desktop's three columns (This session / Task / Focus
// tools) were unusable on a tall, narrow screen. A first version made all
// three tappable boxes; on the phone that hid the task and the note box,
// the two things used all the time. Decided with the maintainer 2026-12-04:
//
//   - The task (area icon + name) always sits at the top.
//   - Two boxes below it: This session (its summary is the intention) and
//     Focus tools. Tap one: the other goes, it fills the space under the
//     task name, and Back returns.
//   - Under the boxes, always: "Add a note" and "I'm done for now". Add a
//     note opens the text box + Save right there (no box); the button turns
//     into Cancel. Saving closes it.
//   - A minute with no tap, key, scroll or typing: back to that resting
//     screen (box closed, note box closed, keyboard away), except while box
//     breathing runs.
//
// focus-mode.js builds the columns; this adds the box headers, the buttons
// and the state classes. style.css § "The running session on phones" lays it
// out, with the centre column flattened (display: contents) so its pieces
// can sit above and below the boxes. Above 800px all of it is hidden and the
// columns show as before.

import { icon as iconMarkup } from './icons.js';

export const FOCUS_BOX_IDLE_MS = 60 * 1000;
const IDLE_CHECK_MS = 5 * 1000;

// boxes: [{ col, icon (a sprite name), title, summary: () => string }]
// opts.composer: the note box (wrapper element) and opts.noteInput its field.
// opts.isBusy(): true while something is running that the user watches
//   without touching (box breathing), so idling doesn't hide it.
// opts.onDone(): "I'm done for now".
// Returns { refresh, closeComposer }.
export function setUpFocusBoxes(screen, grid, boxes, opts = {}) {
  const heads = boxes.map(box => {
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'focus-box-head';
    const icon = document.createElement('span');
    icon.className = 'focus-box-icon';
    icon.innerHTML = iconMarkup(box.icon, 24); // a sprite name (js/ui/icons.js)
    const text = document.createElement('span');
    text.className = 'focus-box-text';
    const title = document.createElement('span');
    title.className = 'focus-box-title';
    title.textContent = box.title;
    const summary = document.createElement('span');
    summary.className = 'focus-box-summary';
    text.append(title, summary);
    head.append(icon, text);
    head.addEventListener('click', () => open(box));
    box.col.prepend(head);
    return { box, summary };
  });

  const makeBtn = (cls, label, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  };

  const back = makeBtn('focus-box-back', 'Back', rest);

  // The phone's own bar. "I'm done" shares .focus-done-btn with the desktop
  // one, so it isn't counted as a checkpoint either.
  const noteBtn = makeBtn('focus-bar-btn focus-bar-note', 'Add a note', () => {
    if (screen.classList.contains('focus-composing')) closeComposer();
    else openComposer();
  });
  const doneBtn = makeBtn('focus-bar-btn focus-done-btn focus-bar-done', 'I\'m done for now',
    () => opts.onDone && opts.onDone());
  const bar = document.createElement('div');
  bar.className = 'focus-phone-bar';
  bar.append(noteBtn, doneBtn);

  grid.after(back, bar);

  function refresh() {
    heads.forEach(({ box, summary }) => { summary.textContent = box.summary(); });
  }

  function putKeyboardAway() {
    const a = document.activeElement;
    if (a && screen.contains(a)) a.blur();
  }

  function openComposer() {
    screen.classList.add('focus-composing');
    noteBtn.textContent = 'Cancel';
    if (opts.noteInput) opts.noteInput.focus();
  }

  function closeComposer() {
    if (!screen.classList.contains('focus-composing')) return;
    putKeyboardAway();
    screen.classList.remove('focus-composing');
    noteBtn.textContent = 'Add a note';
  }

  function open(box) {
    closeComposer();
    boxes.forEach(b => b.col.classList.toggle('focus-box-active', b === box));
    screen.classList.add('focus-box-open');
    box.col.scrollTop = 0;
    lastTouch = Date.now();
  }

  function rest() {
    closeComposer();
    if (!screen.classList.contains('focus-box-open')) return;
    putKeyboardAway();
    screen.classList.remove('focus-box-open');
    boxes.forEach(b => b.col.classList.remove('focus-box-active'));
    refresh();
  }

  // Idle: anything the user does inside the screen resets the minute.
  let lastTouch = Date.now();
  const touched = () => { lastTouch = Date.now(); };
  ['pointerdown', 'keydown', 'wheel', 'input', 'scroll'].forEach(type =>
    screen.addEventListener(type, touched, { capture: true, passive: true }));
  const idleTimer = setInterval(() => {
    if (!screen.isConnected) { clearInterval(idleTimer); return; }
    if (Date.now() - lastTouch < FOCUS_BOX_IDLE_MS) return;
    if (opts.isBusy && opts.isBusy()) { touched(); return; }
    rest();
  }, IDLE_CHECK_MS);

  refresh();
  return { refresh, closeComposer };
}
