// UI: the page is fitted to the phone's screen and only scrolls; it never
// zooms (maintainer's call, 2026-12: an app, not a document).
//
// Three layers, because iOS Safari ignores user-scalable=no for pinching:
//   1. the viewport meta tag (index.html) — Android and other browsers;
//   2. `touch-action: pan-x pan-y` on <html> (style.css § PHONE & TOUCH) —
//      scrolling allowed, pinch and double-tap zoom not (iOS 13+);
//   3. this: iOS's proprietary gesture events, for older versions.
// Fields are 16px on touch screens, so iOS doesn't zoom into them either.

export function preventZoom() {
  const stop = e => e.preventDefault();
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t =>
    document.addEventListener(t, stop, { passive: false }));
}
