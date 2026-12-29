// UI: which page #main-content shows: Today (the cards), History or Garden.
//
// DOM. Not portable; a native build uses its own navigation.
//
// The view lives in the URL hash so Back works and a view can be linked:
// `#history` is History, `#garden` the Garden (`#garden/<area>` one plot of
// it, `#garden-collection` its Collection, which garden-page.js reads itself), no hash is Today (maintainer,
// 2026-12-10). Three views, so no router: the dock buttons (anything with `data-view-link`)
// push a history entry, Back/Forward and a typed hash come in through
// popstate/hashchange, and one render() applies the result.
//
// What a view shows is decided in CSS from `<html data-view="…">`
// (style.css § Views): `.today-only` shows only on Today, #history-view and
// #garden-view only on theirs. Nothing is rebuilt on a switch, so Today keeps its state
// (an open inline edit, a folded list) while you look elsewhere.

export const VIEWS = ['today', 'history', 'garden'];
const HASHES = { history: '#history', garden: '#garden' };

export function viewFromHash(hash) {
  if (hash === HASHES.garden || hash === `${HASHES.garden}-collection` || hash.startsWith(`${HASHES.garden}/`)) return 'garden';
  return hash === HASHES.history ? 'history' : 'today';
}

let current = null;
let onShowView = () => {};
// Today's scroll position, so coming back to it lands where you were
// rather than at the top of the cards.
let todayScrollY = 0;

export const currentView = () => current;

export function initViews({ onShow } = {}) {
  if (onShow) onShowView = onShow;
  render(viewFromHash(location.hash), { restoreScroll: false });
  // Back/Forward. The browser restores that entry's scroll itself.
  window.addEventListener('popstate', () => render(viewFromHash(location.hash), { restoreScroll: false }));
  // A hash typed or followed from a link (no popstate in some browsers).
  window.addEventListener('hashchange', () => render(viewFromHash(location.hash), { restoreScroll: false }));
  document.querySelectorAll('[data-view-link]').forEach(btn => {
    btn.addEventListener('click', () => showView(btn.dataset.viewLink));
  });
}

// Switches view and records it in the URL. `replace` rewrites the current
// entry instead of adding one (the tour uses it: it always runs on Today,
// and Back shouldn't lead into a History it never showed).
export function showView(view, { replace = false } = {}) {
  if (!VIEWS.includes(view)) return;
  // Today drops the hash but keeps the query (the tour's `?tour`).
  const url = HASHES[view] || location.pathname + location.search;
  // The dock's Garden, from inside a plot, goes back to all of them.
  if (view !== current || (view === 'garden' && location.hash !== url)) {
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
  }
  render(view, { restoreScroll: true });
}

function render(view, { restoreScroll }) {
  if (view === current) {
    if (view === 'garden') onShowView(view); // same page, maybe another plot
    return;
  }
  if (current === 'today') todayScrollY = window.scrollY;
  current = view;
  document.documentElement.dataset.view = view;
  document.querySelectorAll('[data-view-link]').forEach(btn => {
    if (btn.dataset.viewLink === view) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  onShowView(view);
  if (restoreScroll) window.scrollTo(0, view === 'today' ? todayScrollY : 0);
}
