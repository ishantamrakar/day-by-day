// UI: one-off tips, each shown once, the first time its screen appears.
//
// The first-run tour is short on purpose (js/ui/tour-steps.js): these pick
// up where it stops. Each covers a screen the tour can't open for you (a
// running focus session, its wrap-up). Same engine as the tour (runSteps,
// one step, "Got it"), so they look and behave alike. Which have been shown is kept in
// HINTS_SEEN_KEY (js/core/onboarding.js).
//
// Never during the tour or its replay (example data in the sandbox, and one
// coach card at a time), and never two at once.

import { runSteps } from './tour.js';
import { storageGet, storageSet, isSandboxed } from '../platform/storage.js';
import { HINTS_SEEN_KEY, parseHintsSeen, withHintSeen } from '../core/onboarding.js';

const touchUI = () => window.matchMedia('(hover: none)').matches;

const HINTS = {
  'focus-session': {
    title: 'Your focus session',
    text: () => `Stray thought? Jot it in a note and come back to the task. Anything you ${touchUI() ? 'tap' : 'click'} or type here shows you're still at it; after an hour without that, it gently checks in.`,
    target: null,
  },
  'focus-wrapup': {
    title: 'How focused were you?',
    text: 'Only the focused part is added to the task and its life area. A rough, honest guess is plenty.',
    target: () => document.querySelector('.focus-pct-section'),
  },
};

let showing = false;

export function showHintOnce(id) {
  const hint = HINTS[id];
  if (!hint || showing || isSandboxed()) return;
  if (document.querySelector('.tour-layer, .tour-welcome')) return;
  if (parseHintsSeen(storageGet(HINTS_SEEN_KEY)).has(id)) return;
  showing = true;
  // Marked when shown, not when dismissed: a reload mid-tip mustn't repeat it.
  storageSet(HINTS_SEEN_KEY, withHintSeen(storageGet(HINTS_SEEN_KEY), id));
  runSteps([{ ...hint, next: 'Got it' }], { hint: true }).then(() => { showing = false; });
}

// For a screen still being built: shows the tip once `el` is on the page.
export function hintWhenShown(el, id) {
  let frames = 0;
  const check = () => {
    if (el.isConnected) showHintOnce(id);
    else if (++frames < 120) requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}
