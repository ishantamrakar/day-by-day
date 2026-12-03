// UI: the overlay a tab shows when Day by Day is active in another tab.
// The rule and the lock live in js/platform/tab-lock.js.
//
// It follows the modal rules (docs/design-system.md § Modals): the shared
// `modal-overlay` class makes the page behind inert, so a click or Cmd+Z
// can't reach the stale day underneath. It never closes on its own: the only
// way back is "Use here", which reloads.

const COPY = {
  // A newer tab took over.
  elsewhere: {
    title: 'Day by Day is open in another tab',
    body: 'Your day lives in one tab at a time, so nothing gets overwritten.',
  },
  // A focus session is running in the active tab; this tab didn't take over.
  busy: {
    title: 'A focus session is running in another tab',
    body: 'Switch to that tab to keep going, or continue the session here.',
  },
};

export function showTabElsewhere({ reason = 'elsewhere', onUseHere }) {
  document.querySelectorAll('.tab-elsewhere-overlay').forEach(el => el.remove());
  const copy = COPY[reason] || COPY.elsewhere;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay tab-elsewhere-overlay';

  const dialog = document.createElement('div');
  dialog.className = 'tab-elsewhere-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'tab-elsewhere-title');

  const title = document.createElement('p');
  title.className = 'tab-elsewhere-title';
  title.id = 'tab-elsewhere-title';
  title.textContent = copy.title;

  const body = document.createElement('p');
  body.className = 'tab-elsewhere-body';
  body.textContent = copy.body;

  const btn = document.createElement('button');
  btn.className = 'btn btn-primary';
  btn.textContent = 'Use here';
  btn.addEventListener('click', () => onUseHere());

  dialog.append(title, body, btn);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
  btn.focus({ preventScroll: true });
}
