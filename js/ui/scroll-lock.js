// UI: freeze the page behind an open modal.
//
// Why (2026-12): the modal rule (docs/design-system.md § Modals) says the
// page behind a modal is inert. CSS `overflow: hidden` on <html> enforces that
// on desktop browsers, but iPhone Safari (and so the installed PWA, which is
// WebKit too) ignores it for touch scrolling: behind the ⋯ menu the page still
// scrolled, and in focus mode scrolling showed the main UI underneath.
//
// The fix that works everywhere: pin <body> with position: fixed at the
// current scroll offset, then put the scroll position back on release.
//
// Two holders: 'modal' (the modal observer in app.js, so every modal gets it)
// and 'drawer' (the phone's areas drawer, js/ui/sidebar.js: the page scrolled
// behind it until 2026-12-15). The page stays pinned until both let go: a
// quick-add opened from the drawer must not free the page when it closes.

let lockedAt = null; // scrollY when locked, or null when unlocked
const holders = new Set();

export function lockPageScroll(holder = 'modal') {
  holders.add(holder);
  if (lockedAt !== null) return;
  lockedAt = window.scrollY;
  const b = document.body.style;
  b.position = 'fixed';
  b.top = `-${lockedAt}px`;
  b.left = '0';
  b.right = '0';
}

export function unlockPageScroll(holder = 'modal') {
  holders.delete(holder);
  if (lockedAt === null || holders.size) return;
  const y = lockedAt;
  lockedAt = null;
  const b = document.body.style;
  b.position = '';
  b.top = '';
  b.left = '';
  b.right = '';
  window.scrollTo(0, y);
}
