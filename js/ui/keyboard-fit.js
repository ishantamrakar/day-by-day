// UI: keep a full-screen overlay inside the part of the screen the user can
// see, above the on-screen keyboard.
//
// Why (2026-12): on a real iPhone, typing in focus mode put the text box
// under the keyboard. iOS doesn't shrink `position: fixed` elements when the
// keyboard opens; it pans the "visual viewport" over the page instead, so a
// fixed full-screen overlay keeps its full height and its lower part sits
// behind the keyboard. `window.visualViewport` reports the visible rectangle,
// so the overlay is sized and placed to match it, and the focused field is
// scrolled into view inside the overlay (which is its own scroll area on
// phones; see style.css § PHONE & TOUCH).
//
// Harmless where there is no on-screen keyboard: the visual viewport then
// equals the window, and nothing changes.

// Starts fitting `el` and returns a function that stops. Also stops by
// itself once `el` leaves the page, so no caller can leak the listeners.
export function fitToVisibleViewport(el) {
  const vv = window.visualViewport;
  if (!vv) return () => {};

  const fit = () => {
    if (!el.isConnected) { stop(); return; }
    el.style.height = `${vv.height}px`;
    el.style.transform = vv.offsetTop ? `translateY(${vv.offsetTop}px)` : '';
  };

  const isField = t => t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'range'));
  // Once the keyboard has finished opening (and the viewport resized), bring
  // the field to the middle of what's left.
  let revealTimer = null;
  const reveal = () => {
    const t = document.activeElement;
    if (!isField(t) || !el.contains(t)) return;
    clearTimeout(revealTimer);
    revealTimer = setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
  };
  const onFocusIn = e => { if (isField(e.target)) reveal(); };
  const onResize = () => { fit(); reveal(); };

  function stop() {
    vv.removeEventListener('resize', onResize);
    vv.removeEventListener('scroll', fit);
    el.removeEventListener('focusin', onFocusIn);
    clearTimeout(revealTimer);
  }

  vv.addEventListener('resize', onResize);
  vv.addEventListener('scroll', fit);
  el.addEventListener('focusin', onFocusIn);
  fit();
  return stop;
}
