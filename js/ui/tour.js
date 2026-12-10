// UI: a guided tour engine — welcome cards, then a spotlight + coach card that
// walk through real UI, one step at a time.
//
// Generic on purpose: it knows nothing about Day by Day's screens. The
// first-run tour's content lives in js/ui/tour-steps.js; later one-off hints
// can reuse runSteps() with a single step.
//
// How a step works
//   { id?, target, text, title?, next?, advance?, tapToContinue?, skip?, back?,
//     onEnter?, onExit? }
//   target   — a selector or a function returning an element, an array of
//              elements (highlighted together as one area: a thin bar plus
//              its caption), or null. Looked
//              up again on every tick, so it survives re-renders, and a
//              function can pick a different element per layout (phone ⋯
//              menu vs desktop hover buttons) or per moment (a modal opened).
//   text     — string or function (so copy can follow what's on screen).
//   next     — label for a "Next" button, for steps that only explain.
//   advance  — predicate polled every tick: the step ends by itself when the
//              user has done the thing (picked an area, added a task, …).
//   cardBeside — () => element: on wide screens, float the card beside this
//              instead of the target (a drag step must not cover the rows
//              the user drags across). Inside a pop-up window this
//              defaults to the window itself.
//   motion   — () => [fromEl, toEl]: a looping "press and drag" hint, a
//              dot travelling from one element to the other (drag to
//              reorder on desktop).
//   motionAxis — 'y' keeps that dot on a straight vertical line, down (or
//              up) to the other element's height, the way a reorder drag
//              actually moves.
//   tapToContinue — for steps that only explain: a tap on the highlighted
//              area moves on (and doesn't reach the UI under it).
//   skip     — predicate: the step no longer applies, so pass it (pressing
//              Enter in the task window adds the task, which makes the
//              "pick a life area" step moot).
//   back     — { when, to }: return to the step with id `to` (the user
//              closed the task window halfway through).
//   A step needs `next`, `advance` or `tapToContinue`.
//
// The layer is NOT a .modal-overlay: it must not trigger the modal scroll lock
// or count as a modal.
//
// Only the highlighted element takes taps (2026-12, from the first phone
// test): four invisible blockers cover the rest of the screen, so the user
// can't wander off mid-step (tap Focus in a menu, or the scrim that closes
// the sidebar). The highlight itself is an outline ON the target element
// (.tour-target), not a box placed by coordinates: on an iPhone the keyboard
// pans the page, and a coordinate-placed box drifted off the text field.
// While a text field is focused (keyboard up), the dimming and blockers step
// aside so typing is never obstructed; the outline stays on the field.

const TICK_MS = 150;

// State, published on <html> for anything outside the engine that must know
// where the tour is (the regression tests wait on it instead of on timers):
//   data-tour-seq   — counts step changes (a step can come back: Back).
//   data-tour-ready — set by a tick that found the step still current (its
//                     advance/skip/back checked) and its target where the
//                     previous tick left it: scrolled there, laid out, still.
//                     Cleared on every step change and whenever it moves.
// A test that clears data-tour-ready and waits for it again knows a full
// tick has judged the step since (how "this tap did NOT move on" is checked).
const root = document.documentElement;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Above this width the coach card floats beside its target (see place()).
// Matches the app's phone breakpoint (800px).
const FLOAT_MIN_WIDTH = 800;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// ── Welcome cards ──────────────────────────────────────────
// cards: [{ title, text }]. Resolves 'start' or 'skip'.
export function showWelcome(cards, { startLabel, skipLabel }) {
  return new Promise(resolve => {
    const layer = el('div', 'tour-welcome');
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    const card = el('div', 'tour-welcome-card');
    const title = el('h2', 'tour-welcome-title');
    const text = el('p', 'tour-welcome-text');
    const dots = el('div', 'tour-dots');
    const primary = el('button', 'tour-btn tour-btn-primary');
    const skip = el('button', 'tour-btn tour-btn-quiet', skipLabel);
    primary.type = skip.type = 'button';
    cards.forEach(() => dots.appendChild(el('span', 'tour-dot')));
    card.append(title, text, dots, primary, skip);
    layer.appendChild(card);
    document.body.appendChild(layer);

    let i = 0;
    const show = () => {
      title.textContent = cards[i].title;
      text.textContent = cards[i].text;
      [...dots.children].forEach((d, k) => d.classList.toggle('active', k === i));
      primary.textContent = i === cards.length - 1 ? startLabel : 'Next';
      card.classList.remove('tour-fade');
      void card.offsetWidth; // restart the fade
      card.classList.add('tour-fade');
    };
    const done = how => { layer.remove(); resolve(how); };
    primary.addEventListener('click', () => {
      if (i < cards.length - 1) { i++; show(); } else done('start');
    });
    skip.addEventListener('click', () => done('skip'));
    show();
    primary.focus({ preventScroll: true });
  });
}

// ── Steps ──────────────────────────────────────────────────
// Resolves 'done' after the last step, or 'skip'.
// `hint`: a one-off tip (js/ui/hints.js), not a tour: no "Skip tour" and no
// progress bar; its one step ends on its own Next ("Got it").
export function runSteps(steps, { skipLabel = 'Skip tour', hint = false } = {}) {
  return new Promise(resolve => {
    const layer = el('div', 'tour-layer');
    const ring = el('div', 'tour-ring');
    const card = el('div', 'tour-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-live', 'polite');
    const title = el('p', 'tour-card-title');
    const text = el('p', 'tour-card-text');
    const foot = el('div', 'tour-card-foot');
    const count = el('span', 'tour-card-count');
    const bar = el('span', 'tour-card-bar');
    count.appendChild(bar);
    const skip = el('button', 'tour-btn tour-btn-quiet tour-skip', skipLabel);
    const next = el('button', 'tour-btn tour-btn-primary tour-next');
    skip.type = next.type = 'button';
    foot.append(count, skip, next);
    card.append(title, text, foot);
    if (hint) { skip.hidden = true; count.hidden = true; card.classList.add('tour-card-hint'); }
    const blockers = [0, 1, 2, 3].map(() => el('div', 'tour-blocker'));
    const motion = el('div', 'tour-motion');
    layer.append(...blockers, motion, card);
    document.body.append(layer, ring);

    let i = -1;
    let step = null;
    let lastTarget = null;
    let scrolled = false;
    let timer = null;
    let onPage = false; // target scrolls with the page (vs. sits in a fixed window)
    let lastRect = '';  // where the target was at the last place(), for data-tour-ready

    // Does `el` scroll with the page, or does it sit in something pinned to
    // the screen (a modal, the phone sidebar drawer, a pinned page)?
    const scrollsWithPage = el => {
      for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
        const pos = getComputedStyle(n).position;
        if (pos === 'fixed' || pos === 'sticky') return false;
      }
      return true;
    };

    // Every visible element the step points at (usually one).
    const resolveTargets = t => {
      if (!t) return [];
      const found = typeof t === 'function' ? t() : document.querySelector(t);
      return [].concat(found || []).filter(e => e && e.getClientRects().length);
    };
    // One rectangle around them all.
    const unionRect = els => {
      const rs = els.map(e => e.getBoundingClientRect());
      const top = Math.min(...rs.map(r => r.top)), left = Math.min(...rs.map(r => r.left));
      const bottom = Math.max(...rs.map(r => r.bottom)), right = Math.max(...rs.map(r => r.right));
      return { top, left, bottom, right, width: right - left, height: bottom - top };
    };
    const textOf = v => (typeof v === 'function' ? v() : v) || '';

    const typing = () => {
      const a = document.activeElement;
      return !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'range') || a.isContentEditable);
    };

    // Covers everything but `r` (or everything, when r is null).
    function block(r) {
      const W = window.innerWidth, H = window.innerHeight;
      const boxes = r
        ? [
          [0, 0, W, Math.max(0, r.top)],                         // above
          [0, r.bottom, W, Math.max(0, H - r.bottom)],           // below
          [0, r.top, Math.max(0, r.left), r.height],             // left
          [r.right, r.top, Math.max(0, W - r.right), r.height],  // right
        ]
        : [[0, 0, W, H], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      blockers.forEach((b, k) => {
        const [x, y, w, h] = boxes[k];
        Object.assign(b.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
      });
    }

    // Right of the target if it fits, else left, else below, else above;
    // then kept inside the window.
    function floatBeside(r, level = r.top) {
      const W = window.innerWidth, H = window.innerHeight;
      const cw = card.offsetWidth, ch = card.offsetHeight, gap = 18, m = 16;
      let left, top;
      if (r.right + gap + cw <= W - m) { left = r.right + gap; top = level; }
      else if (r.left - gap - cw >= m) { left = r.left - gap - cw; top = level; }
      else if (H - r.bottom - gap >= ch + m) { left = r.left; top = r.bottom + gap; }
      else { left = r.left; top = r.top - gap - ch; }
      card.style.left = `${Math.max(m, Math.min(W - cw - m, left))}px`;
      card.style.top = `${Math.max(m, Math.min(H - ch - m, top))}px`;
      card.style.bottom = '';
    }

    // The drag hint: from the centre of one element to the other's.
    function placeMotion() {
      const pair = step.motion && !typing() ? step.motion() : null;
      if (!pair || !pair[0] || !pair[1]) { motion.style.display = 'none'; return; }
      const a = pair[0].getBoundingClientRect(), b = pair[1].getBoundingClientRect();
      const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
      Object.assign(motion.style, {
        display: 'block', left: `${x0}px`, top: `${y0}px`,
      });
      motion.style.setProperty('--dx', step.motionAxis === 'y' ? '0px' : `${b.left + b.width / 2 - x0}px`);
      motion.style.setProperty('--dy', `${b.top + b.height / 2 - y0}px`);
    }

    function place() {
      const els = resolveTargets(step.target);
      const target = els[0] || null;
      // One element: the outline goes on it (rigid). Several: the cut-out
      // draws the outline around the group instead.
      const grouped = els.length > 1;
      ring.classList.toggle('tour-ring-outlined', grouped);
      if (target !== lastTarget) {
        if (lastTarget) lastTarget.classList.remove('tour-target');
        lastTarget = target;
        if (target) {
          onPage = scrollsWithPage(target);
          if (!grouped) target.classList.add('tour-target');
          // Once per step. A re-render (the sidebar rebuilds its cards)
          // swaps in a new element; scrolling to it again each time made
          // the sidebar step jump around.
          if (!scrolled) { scrolled = true; target.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); }
        }
      }
      const relaxed = typing();
      layer.classList.toggle('tour-typing', relaxed);
      ring.classList.toggle('tour-typing', relaxed);
      // The part of the screen the user can see. On a phone with the keyboard
      // up, iOS doesn't shrink fixed elements, so a card pinned to the
      // window's bottom would sit under the keyboard: measure the visual
      // viewport and pin the card to its edges instead.
      const vv = window.visualViewport;
      const visTop = vv ? vv.offsetTop : 0;
      const visBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      card.style.top = card.style.bottom = card.style.left = '';
      if (target) {
        const r = unionRect(els);
        const pad = 6;
        // Rigid while scrolling: a target on the page gets a cut-out placed
        // on the page too (position: absolute, in document coordinates), so
        // the browser scrolls both together with nothing to lag. A target in
        // a fixed window gets a fixed cut-out, re-measured every scroll frame.
        const dx = onPage ? window.scrollX : 0;
        const dy = onPage ? window.scrollY : 0;
        Object.assign(ring.style, {
          display: 'block',
          position: onPage ? 'absolute' : 'fixed',
          top: `${r.top - pad + dy}px`, left: `${r.left - pad + dx}px`,
          width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`,
        });
        // The hole matches the highlight's margin, not the bare element: a
        // hovered task row lifts 1px, and a flush hole put the pointer on a
        // blocker, which ended the hover, which dropped the row… (jitter).
        block(relaxed ? null : { top: r.top - pad, left: r.left - pad, bottom: r.bottom + pad, right: r.right + pad, height: r.height + pad * 2 });
        // The card goes in the larger free space, above or below the target.
        const below = visBottom - r.bottom > r.top - visTop;
        card.classList.toggle('tour-card-bottom', below);
        card.classList.toggle('tour-card-top', !below);
      } else {
        ring.style.display = 'none';
        block(null);
        card.classList.add('tour-card-bottom');
        card.classList.remove('tour-card-top');
      }
      if (vv && (visTop > 0 || visBottom < window.innerHeight - 1)) {
        if (card.classList.contains('tour-card-bottom')) card.style.bottom = `${window.innerHeight - visBottom + 12}px`;
        else card.style.top = `${visTop + 12}px`;
      }
      // Wide screens: the card floats right beside the highlighted element
      // (maintainer, 2026-12: edge-pinned cards felt far from what they
      // describe on a desktop). Phones keep the edge-pinned card: there's no
      // room beside anything.
      const float = !!target && window.innerWidth > FLOAT_MIN_WIDTH;
      card.classList.toggle('tour-card-float', float);
      if (float) {
        // A target inside a pop-up window: float beside the WINDOW, level
        // with the target, so the card never covers the window's controls.
        const box = (step.cardBeside && step.cardBeside()) || target.closest('.modal-overlay > *');
        floatBeside(box ? box.getBoundingClientRect() : unionRect(els), unionRect(els).top);
      }
      placeMotion();
      layer.classList.toggle('tour-no-target', !target);
      title.textContent = textOf(step.title);
      title.hidden = !title.textContent;
      text.textContent = textOf(step.text);
      // Moved since the last place() (mid-scroll, a re-render, a drawer
      // sliding in)? Then not ready; tick() decides when it is.
      const now = target ? JSON.stringify(unionRect(els)) : 'none';
      const still = now === lastRect;
      lastRect = now;
      if (!still) delete root.dataset.tourReady;
      return still;
    }

    function tick() {
      if (!step) return;
      if (step.back && step.back.when()) {
        const to = steps.findIndex(s => s.id === step.back.to);
        if (to >= 0) { go(to); return; }
      }
      if ((step.skip && step.skip()) || (step.advance && step.advance())) { go(i + 1); return; }
      if (place()) root.dataset.tourReady = '1';
    }

    function go(n) {
      if (step && step.onExit) step.onExit();
      if (lastTarget) lastTarget.classList.remove('tour-target');
      i = n;
      if (i >= steps.length) { finish('done'); return; }
      step = steps[i];
      lastTarget = undefined;
      scrolled = false;
      lastRect = '';
      delete root.dataset.tourReady;
      root.dataset.tourSeq = String(Number(root.dataset.tourSeq || 0) + 1);
      if (step.skip && step.skip()) { go(i + 1); return; }
      if (step.onEnter) step.onEnter();
      bar.style.width = `${Math.round(((i + 1) / steps.length) * 100)}%`;
      count.setAttribute('aria-label', `Step ${i + 1} of ${steps.length}`);
      ring.classList.toggle('tour-ring-tap', !!step.tapToContinue);
      next.hidden = !step.next;
      next.textContent = step.next || '';
      card.classList.remove('tour-fade');
      void card.offsetWidth;
      card.classList.add('tour-fade');
      place();
    }

    function finish(how) {
      clearInterval(timer);
      if (lastTarget) lastTarget.classList.remove('tour-target');
      window.removeEventListener('resize', tick);
      document.removeEventListener('scroll', onScroll, { capture: true });
      cancelAnimationFrame(frame);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', tick);
      layer.remove();
      ring.remove();
      delete root.dataset.tourReady;
      delete root.dataset.tourSeq;
      resolve(how);
    }

    next.addEventListener('click', () => go(i + 1));
    ring.addEventListener('click', () => { if (step && step.tapToContinue) go(i + 1); });
    skip.addEventListener('click', () => finish('skip'));
    // Re-place on every scroll frame (any scroller: the page, a modal, the
    // sidebar drawer), not just on the TICK_MS tick.
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; if (step) place(); });
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', tick);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', tick);
    timer = setInterval(tick, TICK_MS);
    go(0);
  });
}

// One card, no spotlight: the tour's last word. Resolves when tapped.
export function showFinish({ title, text, label }) {
  return new Promise(resolve => {
    const layer = el('div', 'tour-welcome');
    layer.setAttribute('role', 'dialog');
    const card = el('div', 'tour-welcome-card tour-fade');
    const btn = el('button', 'tour-btn tour-btn-primary', label);
    btn.type = 'button';
    card.append(el('h2', 'tour-welcome-title', title), el('p', 'tour-welcome-text', text), btn);
    layer.appendChild(card);
    document.body.appendChild(layer);
    btn.addEventListener('click', () => { layer.remove(); resolve(); });
    btn.focus({ preventScroll: true });
  });
}
