// UI: the running focus session on a phone: "one quiet row".
//
// Why (maintainer, 2026-12-22): the version before this rested on two boxes,
// two buttons and an X that threw the session away. Now the screen rests on
// the task, its intention, the garden and one row: Note, Tools, Done.
//
//   - Note and Tools each open one soft sheet from the bottom. So does the
//     task's name (or intention): this session's notes.
//   - A tap outside, a swipe down, Escape or a minute left alone closes it. A
//     half-written note stays in its box. Box breathing keeps the sheet open.
//   - No X: Done leads to the wrap-up, the one place a session can be discarded.
//
// focus-mode.js builds the same three columns for every screen. This moves
// their pieces into the sheet on a phone and back on a computer, so crossing
// 800px (a phone turned on its side) keeps everything, half-written note and
// all. The sheet must stay inside the session's screen: a tap in there is a
// checkpoint (js/core/checkpoints.js). Styles: style.css § "The running
// session on phones".

import { icon } from './icons.js';

export const FOCUS_SHEET_IDLE_MS = 60 * 1000;
const IDLE_CHECK_MS = 5 * 1000;
const SETTLE_MS = 8000;   // left alone this long, the row and the intention soften
const SAVED_MS = 1800;    // how long the Note button says "Saved"
const SWIPE_CLOSE_PX = 90;

const TITLES = { note: 'Note', tools: 'Focus tools', session: 'This session' };

function make(tag, cls, html = '') {
  const el = document.createElement(tag);
  el.className = cls;
  if (tag === 'button') el.type = 'button';
  el.innerHTML = html;
  return el;
}

// overlay: the full-screen overlay `screen` goes into; grid: the three columns.
// left, right, note: the pieces the sheet shows (session, tools, note box);
// noteHome: what the note box stands before on a computer. nameEl: the task's.
// aim(): the line under the task's name. isBreathing(), stopBreathing().
// onDone(): "Done". Returns { refresh, noteSaved }.
export function setUpFocusPhone({ overlay, screen, grid, left, right, note, noteHome, nameEl, catEl, aim, isBreathing, stopBreathing, onDone }) {
  const narrow = window.matchMedia('(max-width: 800px)');
  const field = note.querySelector('textarea');
  const parts = { note, tools: right, session: left };

  // The name is the button for keyboards and screen readers; the area's icon
  // and the intention open the same sheet for a thumb.
  const taskName = nameEl.textContent;
  const nameBtn = make('button', 'focus-name-btn');
  nameBtn.textContent = taskName;
  nameBtn.setAttribute('aria-haspopup', 'dialog');
  const aimEl = make('p', 'focus-aim');
  nameEl.after(aimEl);
  [nameEl, catEl, aimEl].forEach(el => el.addEventListener('click', () => { if (narrow.matches) open('session', nameBtn); }));

  const row = make('div', 'focus-row');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'This session');
  const rowBtn = (cls, picture, label, onClick) => {
    const b = make('button', cls, `${picture}<span>${label}</span>`);
    b.addEventListener('click', onClick);
    row.append(b);
    return b;
  };
  const noteBtn = rowBtn('focus-row-btn focus-row-note', icon('note-pencil', 20), TITLES.note, () => open('note', noteBtn));
  const toolsBtn = rowBtn('focus-row-btn focus-row-tools', icon('flower-lotus', 20), 'Tools', () => open('tools', toolsBtn));
  // .focus-done-btn, like the computer's: it isn't counted as a checkpoint.
  rowBtn('focus-row-btn focus-row-done focus-done-btn', icon('check', 20), 'Done', () => onDone());
  noteBtn.setAttribute('aria-live', 'polite'); // "Saved"

  const scrim = make('div', 'focus-sheet-scrim');
  const sheet = make('div', 'focus-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.tabIndex = -1;
  sheet.inert = true;
  const grab = make('button', 'focus-sheet-grab');
  grab.setAttribute('aria-label', 'Close');
  const title = make('h2', 'focus-sheet-title');
  const body = make('div', 'focus-sheet-body');
  // The one written way in to the notes, for whoever doesn't try the name.
  const toSession = make('button', 'focus-sheet-link', `<span>${TITLES.session}</span>${icon('caret-right', 14)}`);
  toSession.addEventListener('click', () => open('session', nameBtn));
  sheet.append(grab, title, body);
  screen.append(row, scrim, sheet);

  let showing = null;   // 'note' | 'tools' | 'session'
  let openedBy = null;
  let byKeyboard = false;
  let lastTouch = Date.now(), settleTimer = null;

  // ── phone ⇄ computer ──
  function arrange() {
    if (!screen.isConnected && arranged) { narrow.removeEventListener('change', arrange); return; }
    arranged = true;
    close();
    if (narrow.matches) {
      nameEl.replaceChildren(nameBtn);
      body.append(note, toSession, right, left);
    } else {
      nameEl.replaceChildren(taskName);
      toSession.remove();
      grid.prepend(left);
      grid.append(right);
      noteHome.before(note);
      for (const k in parts) parts[k].hidden = false;
    }
    fit();
  }
  let arranged = false;

  // ── the sheet ──
  function open(part, by) {
    showing = part;
    openedBy = by;
    sheet.dataset.part = part;
    for (const k in parts) parts[k].hidden = k !== part;
    toSession.hidden = part !== 'tools' || isBreathing();
    refresh();
    body.scrollTop = 0;
    grid.inert = row.inert = true;
    sheet.inert = false;
    screen.classList.add('focus-sheet-open');
    touched();
    // Straight away, not after the slide: iOS only raises the keyboard inside the tap.
    (part === 'note' ? field : sheet).focus({ preventScroll: true });
  }

  function close() {
    if (!showing) return;
    showing = null;
    if (isBreathing()) stopBreathing();
    sheet.style.transform = '';
    screen.classList.remove('focus-sheet-open');
    if (sheet.contains(document.activeElement)) document.activeElement.blur(); // the keyboard goes too
    sheet.inert = true;
    grid.inert = row.inert = false;
    if (byKeyboard && openedBy) openedBy.focus({ preventScroll: true });
    wake();
  }

  function refresh() {
    aimEl.textContent = aim();
    const breathing = isBreathing();
    toSession.hidden = showing !== 'tools' || breathing;
    title.textContent = breathing ? 'Box breathing' : TITLES[showing] || '';
    if (showing) sheet.setAttribute('aria-label', title.textContent);
  }

  let savedTimer = null;
  function noteSaved() {
    refresh();
    if (showing !== 'note') return;
    close();
    const label = noteBtn.querySelector('span');
    label.textContent = 'Saved';
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { label.textContent = TITLES.note; }, SAVED_MS);
  }

  scrim.addEventListener('click', close);
  grab.addEventListener('click', close);

  // ── swipe down: from anywhere that isn't scrolled ──
  let y0 = null, t0 = 0, dy = 0;
  sheet.addEventListener('touchstart', e => {
    const scrolled = body.scrollTop > 0 && body.contains(e.target);
    if (e.touches.length > 1 || scrolled || (e.target === field && field.scrollTop > 0)) { y0 = null; return; }
    y0 = e.touches[0].clientY;
    t0 = Date.now();
    dy = 0;
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy < 5) return;
    sheet.classList.add('focus-sheet-dragged');
    sheet.style.transform = `translateY(calc(var(--focus-keyboard, 0px) * -1 + ${dy}px))`;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const letGo = () => {
    if (y0 === null) return;
    y0 = null;
    sheet.classList.remove('focus-sheet-dragged');
    const fast = dy > 24 && dy / Math.max(1, Date.now() - t0) > .5;
    if (dy > SWIPE_CLOSE_PX || fast) close(); else sheet.style.transform = '';
  };
  sheet.addEventListener('touchend', letGo);
  sheet.addEventListener('touchcancel', letGo);

  function onKey(e) {
    if (!screen.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (e.key === 'Tab') { byKeyboard = true; wake(); }
    // Not while something stands over this screen (the backlog window, "Still
    // working on this?"): that Escape is theirs.
    const at = document.activeElement;
    if (e.key !== 'Escape' || !showing || !(at === document.body || screen.contains(at))) return;
    e.preventDefault();
    close();
  }
  document.addEventListener('keydown', onKey);

  // ── left alone ──
  function wake() {
    screen.classList.remove('focus-settled');
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => { if (!showing) screen.classList.add('focus-settled'); }, SETTLE_MS);
  }
  function touched() { lastTouch = Date.now(); }
  ['pointerdown', 'keydown', 'wheel', 'input', 'scroll'].forEach(type =>
    screen.addEventListener(type, () => { touched(); if (type === 'pointerdown') wake(); }, { capture: true, passive: true }));
  const idleTimer = setInterval(() => {
    if (!screen.isConnected) { clearInterval(idleTimer); return; }
    if (!showing || Date.now() - lastTouch < FOCUS_SHEET_IDLE_MS) return;
    if (isBreathing()) touched(); else close();
  }, IDLE_CHECK_MS);

  // ── the keyboard ──
  // The overlay shrinks to stay above it (keyboard-fit.js). The scene behind
  // keeps its size, or the garden would jump up the screen; only the sheet
  // rises. Told apart from Safari's own bars by a text field having focus.
  let full = 0;
  function fit() {
    const h = overlay.clientHeight, a = document.activeElement;
    const typing = narrow.matches && a && a.matches('textarea, input');
    if (!typing || h > full) full = h;
    screen.style.height = narrow.matches ? `${full}px` : '';
    screen.style.setProperty('--focus-keyboard', `${full - h}px`);
  }
  const sized = new ResizeObserver(() => { if (screen.isConnected) fit(); else if (full) sized.disconnect(); });
  sized.observe(overlay);

  narrow.addEventListener('change', arrange);
  arrange();
  refresh();
  wake();
  return { refresh, noteSaved };
}
