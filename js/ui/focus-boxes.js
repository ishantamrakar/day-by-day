// UI: the running focus session on a phone — three floating boxes.
//
// Why (2026-12): the desktop's three columns (This session / Task / Focus
// tools) were unusable on a tall, narrow screen. Decided with the
// maintainer 2026-12-04:
//   - Resting: three boxes stacked, each one line (title + a summary).
//   - Tap a box: the other two go, it fills the screen, and a Back button at
//     the bottom returns to the three boxes.
//   - A minute with no tap, key or scroll: back to the three boxes. The
//     resting "This session" box shows the intention, so idling lands on a
//     quiet reminder of why you sat down.
//
// The columns themselves are built by focus-mode.js; this only adds the box
// headers, the Back button and the state classes. All of it is laid out by
// style.css § "Focus mode on phones"; on a wider screen the headers and
// buttons are hidden and the columns show as before.

export const FOCUS_BOX_IDLE_MS = 60 * 1000;
const IDLE_CHECK_MS = 5 * 1000;

// boxes: [{ col, icon, title, summary: () => string }]
// opts.isBusy(): true while the open box is doing something the user is
//   watching without touching (box breathing), so idling doesn't hide it.
// opts.onDone(): the resting screen's "I'm done for now".
// Returns { refresh } to re-read the summaries.
export function setUpFocusBoxes(screen, grid, boxes, opts = {}) {
  const heads = boxes.map(box => {
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'focus-box-head';
    const icon = document.createElement('span');
    icon.className = 'focus-box-icon';
    icon.textContent = box.icon;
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

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'focus-box-back';
  back.textContent = 'Back';
  back.addEventListener('click', rest);

  // The done button lives in the Task box; without this one, finishing would
  // mean opening a box first. Shares .focus-done-btn so, like the original,
  // it isn't counted as a checkpoint.
  const doneRest = document.createElement('button');
  doneRest.type = 'button';
  doneRest.className = 'focus-done-btn focus-done-rest';
  doneRest.textContent = 'I\'m done for now';
  doneRest.addEventListener('click', () => opts.onDone && opts.onDone());

  grid.after(back, doneRest);

  function refresh() {
    heads.forEach(({ box, summary }) => { summary.textContent = box.summary(); });
  }

  function open(box) {
    boxes.forEach(b => b.col.classList.toggle('focus-box-active', b === box));
    screen.classList.add('focus-box-open');
    box.col.scrollTop = 0;
    lastTouch = Date.now();
  }

  function rest() {
    if (!screen.classList.contains('focus-box-open')) return;
    // Put the keyboard away with the box it was typing into.
    const a = document.activeElement;
    if (a && screen.contains(a)) a.blur();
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
  return { refresh };
}
