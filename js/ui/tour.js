// UI: a guided tour engine — welcome cards, then a spotlight + coach card that
// walk through real UI, one step at a time.
//
// Generic on purpose: it knows nothing about Day by Day's screens. The
// first-run tour's content lives in js/ui/tour-steps.js; later one-off hints
// can reuse runSteps() with a single step.
//
// How a step works
//   { target, text, title?, next?, advance?, onEnter?, onExit? }
//   target   — a selector or a function returning an element (or null). Looked
//              up again on every tick, so it survives re-renders, and a
//              function can pick a different element per layout (phone ⋯
//              menu vs desktop hover buttons) or per moment (a modal opened).
//   text     — string or function (so copy can follow what's on screen).
//   next     — label for a "Next" button, for steps that only explain.
//   advance  — predicate polled every tick: the step ends by itself when the
//              user has done the thing (picked an area, added a task, …).
//   A step needs `next`, `advance`, or both.
//
// The layer is NOT a .modal-overlay: it must not trigger the modal scroll lock
// or count as a modal. Its dim area ignores the pointer, so the user taps the
// real UI underneath; only the coach card takes taps.

const TICK_MS = 150;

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
export function runSteps(steps, { skipLabel = 'Skip tour' } = {}) {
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
    const skip = el('button', 'tour-btn tour-btn-quiet tour-skip', skipLabel);
    const next = el('button', 'tour-btn tour-btn-primary tour-next');
    skip.type = next.type = 'button';
    foot.append(count, skip, next);
    card.append(title, text, foot);
    layer.append(ring, card);
    document.body.appendChild(layer);

    let i = -1;
    let step = null;
    let lastTarget = null;
    let timer = null;

    const resolveTarget = t => {
      if (!t) return null;
      const found = typeof t === 'function' ? t() : document.querySelector(t);
      return found && found.getClientRects().length ? found : null;
    };
    const textOf = v => (typeof v === 'function' ? v() : v) || '';

    function place() {
      const target = resolveTarget(step.target);
      if (target !== lastTarget) {
        lastTarget = target;
        if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      const vh = window.innerHeight;
      if (target) {
        const r = target.getBoundingClientRect();
        const pad = 6;
        Object.assign(ring.style, {
          display: 'block',
          top: `${r.top - pad}px`, left: `${r.left - pad}px`,
          width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`,
        });
        // The card goes in the larger free space, above or below the target.
        const below = vh - r.bottom > r.top;
        card.classList.toggle('tour-card-bottom', below);
        card.classList.toggle('tour-card-top', !below);
      } else {
        ring.style.display = 'none';
        card.classList.add('tour-card-bottom');
        card.classList.remove('tour-card-top');
      }
      layer.classList.toggle('tour-no-target', !target);
      title.textContent = textOf(step.title);
      title.hidden = !title.textContent;
      text.textContent = textOf(step.text);
    }

    function tick() {
      if (!step) return;
      if (step.advance && step.advance()) { go(i + 1); return; }
      place();
    }

    function go(n) {
      if (step && step.onExit) step.onExit();
      i = n;
      if (i >= steps.length) { finish('done'); return; }
      step = steps[i];
      lastTarget = undefined;
      if (step.onEnter) step.onEnter();
      count.textContent = `${i + 1} / ${steps.length}`;
      next.hidden = !step.next;
      next.textContent = step.next || '';
      card.classList.remove('tour-fade');
      void card.offsetWidth;
      card.classList.add('tour-fade');
      place();
    }

    function finish(how) {
      clearInterval(timer);
      window.removeEventListener('resize', tick);
      layer.remove();
      resolve(how);
    }

    next.addEventListener('click', () => go(i + 1));
    skip.addEventListener('click', () => finish('skip'));
    window.addEventListener('resize', tick);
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
