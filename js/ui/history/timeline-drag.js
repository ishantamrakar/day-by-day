// UI: dragging on History → Day's timeline (maintainer, 2026-12-28).
//
// Two things: across an empty stretch, to add something there; and an "about"
// block, to where it really was. Everything else (focus sessions, times the
// user has confirmed) stays put, so nothing exact moves by accident.
//
// A mouse presses and drags. A finger presses and holds first, or the page
// couldn't be scrolled from here: once the hold takes, a block shows under the
// finger, and only then do we stop the page from scrolling (a touchmove that
// is prevented before any scroll has begun; touch-action can't change midway).

import { MIN, dragSpan, nearestSpan, snap } from '../../core/hand-times.js';

const HOUR = 60 * MIN;
const DRAG_PX = 4;       // a mouse further than this is dragging, not clicking
const HOLD_MS = 350;
const HOLD_SLOP_PX = 8;  // a finger further than this before the hold takes is scrolling
const HOLD_MINS = 30;    // what a hold alone draws
const LEAST_MINS = 5;

// opts: times, hourPx, fromHour, toHour, placedOf(id), words(span), onDraw(span),
// onPlace(block, span). See ./timeline.js.
export function makeDraggable(tl, opts) {
  let g = null, dragged = false;
  const dayOf = t => ({ from: t.from, to: t.now, busy: t.busy }); // as js/core/hand-times.js takes it

  const msAt = y => g.day.from + (opts.fromHour + (y - tl.getBoundingClientRect().top) / opts.hourPx) * HOUR;
  const topOf = ms => `${((ms - g.day.from) / HOUR - opts.fromHour) * opts.hourPx}px`;

  tl.addEventListener('pointerdown', e => {
    if (g || e.button || !e.isPrimary) return;
    const node = e.target.closest('.history-session');
    const block = node && opts.placedOf(node.dataset.placed);
    if (node && !block) return;
    const mouse = e.pointerType === 'mouse';
    g = { id: e.pointerId, mouse, x: e.clientX, y: e.clientY, node, block, day: dayOf(opts.times()), on: false, moved: false, span: null };
    g.from = msAt(e.clientY);
    // Nothing to draw on time that's taken, or hasn't come yet.
    if (!block && !dragSpan(g.day, g.from, g.from)) { g = null; return; }
    if (!mouse) g.timer = setTimeout(begin, HOLD_MS);
    document.addEventListener('keydown', onKey, true);
  });

  function begin() {
    g.on = true;
    tl.setPointerCapture(g.id);
    tl.classList.add('history-timeline--dragging');
    if (g.block) {
      g.was = { style: g.node.style.cssText, words: metaOf(g.node).textContent };
      g.node.classList.add('placing');
    } else {
      g.node = document.createElement('div');
      g.node.className = 'history-draft';
      g.node.append(document.createElement('span'));
      tl.append(g.node);
    }
    follow(g.y);
  }
  const metaOf = node => node.querySelector('.history-session-meta') || node.firstChild;

  function follow(y) {
    if (g.block) {
      const mins = (g.block.end - g.block.start) / MIN, by = ((y - g.y) / opts.hourPx) * HOUR;
      // Within the hours drawn here, and its own place is free.
      const room = {
        from: Math.max(g.day.from, g.day.from + opts.fromHour * HOUR), to: Math.min(g.day.to, g.day.from + opts.toHour * HOUR),
        busy: g.day.busy.filter(b => b.id !== g.block.id),
      };
      if (g.moved) g.span = nearestSpan(room, mins, snap(g.block.start + by));
    } else {
      g.span = dragSpan(g.day, g.from, g.moved || g.mouse ? msAt(y) : g.from + HOLD_MINS * MIN);
    }
    const s = g.span || g.block;
    g.node.style.top = topOf(s.start);
    if (!g.block) g.node.style.height = `${((s.end - s.start) / HOUR) * opts.hourPx}px`;
    metaOf(g.node).textContent = opts.words(s);
  }

  tl.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    const far = Math.hypot(e.clientX - g.x, e.clientY - g.y);
    if (!g.on) {
      if (g.mouse && far >= DRAG_PX) begin();
      else if (!g.mouse && far > HOLD_SLOP_PX) stop();
      if (!g || !g.on) return;
    }
    if (far >= (g.mouse ? DRAG_PX : HOLD_SLOP_PX)) g.moved = true;
    follow(e.clientY);
  });

  // Ends it, and puts back what it changed on screen.
  function stop() {
    if (!g) return null;
    const was = g;
    clearTimeout(g.timer);
    document.removeEventListener('keydown', onKey, true);
    tl.classList.remove('history-timeline--dragging');
    if (g.on && g.block) {
      g.node.classList.remove('placing');
      g.node.style.cssText = g.was.style;
      metaOf(g.node).textContent = g.was.words;
    } else if (g.on) g.node.remove();
    g = null;
    return was;
  }
  tl.addEventListener('pointerup', e => {
    if (!g || e.pointerId !== g.id) return;
    const { on, moved, block, span } = stop();
    // Dragged and let go on the same block: not a tap on it (./timeline.js).
    if (on && moved) { dragged = true; setTimeout(() => { dragged = false; }); }
    if (!on || !span) return;
    if (block) { if (span.start !== block.start) opts.onPlace(block, span); }
    else if (span.end - span.start >= LEAST_MINS * MIN) opts.onDraw(span);
  });
  tl.addEventListener('click', e => { if (dragged) e.stopPropagation(); }, true);
  tl.addEventListener('pointercancel', e => { if (g && e.pointerId === g.id) stop(); });
  function onKey(e) {
    if (e.key !== 'Escape' || !g.on) return;
    e.preventDefault();
    e.stopPropagation();
    stop();
  }

  // Holding: the finger draws, so the page doesn't scroll, the areas drawer
  // doesn't follow it (js/ui/swipe.js listens on the document), and Android's
  // long-press menu stays away.
  tl.addEventListener('touchmove', e => { if (g && g.on) { e.preventDefault(); e.stopPropagation(); } }, { passive: false });
  tl.addEventListener('contextmenu', e => { if (g && !g.mouse) e.preventDefault(); });
}
