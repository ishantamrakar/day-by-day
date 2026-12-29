// UI: swipe to open and close the phone sidebar drawer.
//
// DOM. Not portable.
//
// Phones only (narrow layout AND a touch screen with no hover). The drawer is
// on the left: swipe right to open it, swipe left to close it.
//
// Why not an edge swipe: iPhone Safari takes a swipe from the very left edge
// for "back", and a page can't stop it. So a rightward swipe that STARTS
// anywhere in the left 40% of the screen opens the drawer. To close, swipe
// left anywhere on the open drawer or on the dimmed page beside it.
//
// The drawer follows the finger (translateX) and the scrim fades in with it.
// On release it settles open past 35% of its width or on a quick flick, and
// snaps back otherwise. With reduced motion there's no tracking: the gesture
// is judged on release and the drawer simply opens or closes.
//
// Direction is decided after 10px of travel. A vertical move (|dy| > |dx|)
// drops the gesture for good, so page scrolling is never touched. Every
// listener is passive: nothing here can delay or block a scroll.
//
// A swipe never starts on a slider, a text field, anything that scrolls
// sideways, a drag handle, the dock bar, inside an open modal (the ⋯ sheet,
// focus mode), or while any modal is up. During the first-run tour it only
// works on the step that asks the user to open the sidebar; on the later
// steps a stray swipe can't close the drawer out from under the tour.

const OPEN_ZONE = 0.4;     // fraction of the screen width a swipe-open may start in
const DECIDE_PX = 10;      // travel before deciding horizontal vs vertical
const COMMIT = 0.35;       // fraction of the drawer's width that commits
const FLICK = 0.5;         // px/ms (500 px/s): a flick commits regardless of distance

const NO_START = [
  'input', 'textarea', 'select', '[contenteditable]:not([contenteditable="false"])',
  '.progress-slider',
  '.modal-overlay', '.row-menu-sheet', '.focus-fullscreen-overlay',
  '.task-drag-handle', '.backlog-drag-handle', '.sidebar-detail-backlog',
  // A gesture that starts on the dock bar belongs to its buttons, not the page (maintainer, 2026-12-15).
  '#dock-bar',
  '.garden-meadow', // a finger there moves the meadow, or a plant (js/ui/garden/meadow/stage.js)
].join(', ');

const phone = (isMobileLayout) =>
  isMobileLayout() && window.matchMedia('(hover: none)').matches;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Something between the touch and the page that scrolls sideways (a chip
// row) owns horizontal swipes.
function inHorizontalScroller(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1) {
      const ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
  }
  return false;
}

export function initSidebarSwipe({ sidebar, scrim, isOpen, setOpen, isMobileLayout }) {
  if (!sidebar || !scrim) return;
  let g = null; // the gesture in progress
  let settleTimer = null;

  function canStart(e) {
    if (e.touches.length !== 1 || !phone(isMobileLayout)) return null;
    if (document.querySelector('body > .modal-overlay, body > .focus-fullscreen-overlay')) return null;
    const t = e.target instanceof Element ? e.target : null;
    if (!t || t.closest(NO_START) || inHorizontalScroller(t)) return null;
    const open = isOpen();
    // The tour: opening only on the step that asks for it, never closing.
    if (document.querySelector('.tour-layer')) {
      if (open || !document.querySelector('#dock-areas-btn.tour-target')) return null;
    }
    const x = e.touches[0].clientX;
    if (open) {
      if (!sidebar.contains(t) && t !== scrim) return null;
    } else if (x > window.innerWidth * OPEN_ZONE) {
      return null;
    }
    return open ? 'close' : 'open';
  }

  function onStart(e) {
    g = null;
    const kind = canStart(e);
    if (!kind) return;
    const { clientX: x, clientY: y } = e.touches[0];
    g = { kind, x0: x, y0: y, dx: 0, decided: false, tracking: false, w: 0, samples: [{ x, t: e.timeStamp }] };
  }

  // 0 = closed, 1 = open, for where the finger has the drawer right now.
  function progress() {
    const f = g.dx / g.w;
    return Math.max(0, Math.min(1, g.kind === 'open' ? f : 1 + f));
  }

  function paint() {
    const p = progress();
    sidebar.style.transform = `translateX(${(p - 1) * g.w}px)`;
    scrim.style.opacity = String(p);
  }

  function beginTracking() {
    g.tracking = true;
    if (reducedMotion()) return; // judged on release, no tracking
    g.w = sidebar.offsetWidth || 300;
    sidebar.classList.add('sidebar-swiping');
    scrim.classList.add('sidebar-swiping');
    scrim.hidden = false;
    paint();
  }

  function onMove(e) {
    if (!g || e.touches.length !== 1) return;
    const { clientX: x, clientY: y } = e.touches[0];
    const dx = x - g.x0, dy = y - g.y0;
    if (!g.decided) {
      if (Math.abs(dx) < DECIDE_PX && Math.abs(dy) < DECIDE_PX) return;
      g.decided = true;
      // Vertical, or the wrong way: not ours. Let go for the whole gesture.
      if (Math.abs(dy) > Math.abs(dx) || (g.kind === 'open' ? dx < 0 : dx > 0)) { g = null; return; }
      beginTracking();
    }
    g.dx = dx;
    g.samples.push({ x, t: e.timeStamp });
    if (g.samples.length > 6) g.samples.shift();
    if (g.w) paint();
  }

  // px/ms over the last ~100ms of the drag (anchored on the sample just
  // before that window). A finger that stopped before lifting has none.
  function velocity(gesture, now) {
    const s = gesture.samples;
    const last = s[s.length - 1];
    if (s.length < 2 || now - last.t > 100) return 0;
    const i = Math.max(0, s.findIndex(p => now - p.t <= 100) - 1);
    const dt = last.t - s[i].t;
    return dt > 0 ? (last.x - s[i].x) / dt : 0;
  }

  function release(commitAllowed, now) {
    const done = g;
    g = null;
    if (!done.tracking) return;
    let commit = false;
    if (commitAllowed) {
      const v = velocity(done, now);
      const w = done.w || sidebar.offsetWidth || 300;
      const travelled = Math.abs(done.dx) / w;
      const along = done.kind === 'open' ? v : -v; // + = toward the goal
      commit = along > FLICK || (travelled > COMMIT && along > -FLICK);
    }
    const open = done.kind === 'open' ? commit : !commit;
    if (done.w) {
      // Clearing the inline transform with the transition back on slides
      // the drawer from where the finger left it to where it settles.
      sidebar.classList.remove('sidebar-swiping');
      sidebar.style.transform = '';
      if (open) {
        scrim.classList.add('sidebar-scrim-settle');
        clearTimeout(settleTimer);
        settleTimer = setTimeout(() => scrim.classList.remove('sidebar-scrim-settle'), 300);
      }
      scrim.classList.remove('sidebar-swiping');
      scrim.style.opacity = '';
    }
    // setSidebarOpen also puts the scrim's [hidden] right.
    setOpen(open);
  }

  document.addEventListener('touchstart', onStart, { passive: true });
  document.addEventListener('touchmove', onMove, { passive: true });
  document.addEventListener('touchend', e => { if (g) release(true, e.timeStamp); }, { passive: true });
  document.addEventListener('touchcancel', e => { if (g) release(false, e.timeStamp); }, { passive: true });
}
