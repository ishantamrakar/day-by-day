// UI: the ⋯ menu on task rows, for touch screens.
//
// DOM. Not portable; a native build uses its platform's own action sheet.
//
// Why (2026-12): on a computer a row's actions (move to backlog,
// delete) appear on hover and rows reorder by drag. A phone can't hover, so
// those buttons were invisible yet still took up space, squeezing the task
// name into a sliver. Decision: on touch screens each row shows ONE ⋯ button
// that opens a bottom sheet of its actions, including "Move up/down" as the
// touch alternative to dragging.
//
// Which device sees what is decided in CSS by capability, not screen size:
// `.row-menu-btn` shows and `.in-row-menu` buttons hide under
// `@media (hover: none)`. A touchscreen laptop used with a trackpad keeps the
// hover UI; a phone in landscape still gets the menu.
//
// The sheet follows the modal rules (docs/design-system.md § Modals): shared
// `modal-overlay` class, appended to body, closed by removing it.

import { icon } from './icons.js';
import { placeBeside } from './add-sheet.js';

const DOTS = icon('dots-three', 18);

// A ⋯ button for a row. `getActions()` is called on each open, so the menu
// reflects the row's state at that moment (e.g. "Move up" on the first row).
// Each action: { label, onSelect, danger?, disabled?, lead?, icon?, color? }
// (lead: leads on to another choice rather than being one; icon: its svg,
// shown only beside the rail).
export function makeRowMenuButton(title, getActions) {
  const btn = document.createElement('button');
  btn.className = 'row-menu-btn';
  btn.type = 'button';
  btn.innerHTML = DOTS;
  btn.setAttribute('aria-label', `Actions for ${title}`);
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.addEventListener('click', e => {
    e.stopPropagation();
    openActionSheet(title, getActions(), btn);
  });
  return btn;
}

// The sheet by itself, for any short list of choices. beside: the rail button it
// belongs to. On a computer it then opens there as a panel, like the + sheet it
// comes from: a phone's bottom sheet looked out of place (maintainer, 2026-12-28).
export function openActionSheet(title, actions, returnFocusTo, { beside = null } = {}) {
  document.querySelectorAll('.row-menu-overlay').forEach(el => el.remove());

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay row-menu-overlay';

  const sheet = document.createElement('div');
  sheet.className = 'row-menu-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', title);

  const heading = document.createElement('p');
  heading.className = 'row-menu-title';
  heading.textContent = title;
  sheet.appendChild(heading);
  if (beside) {
    sheet.classList.add('row-menu-sheet--beside');
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'cat-modal-close row-menu-x';
    x.setAttribute('aria-label', 'Close');
    x.innerHTML = icon('x', 14);
    x.addEventListener('click', () => close());
    sheet.appendChild(x);
  }

  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (returnFocusTo && returnFocusTo.isConnected) returnFocusTo.focus({ preventScroll: true });
  };
  const onKey = e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
  };
  document.addEventListener('keydown', onKey, true);

  const list = document.createElement('div');
  list.className = 'row-menu-actions';
  actions.forEach(a => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'row-menu-action' + (a.danger ? ' row-menu-action--danger' : '') + (a.lead ? ' row-menu-action--lead' : '');
    b.textContent = a.label;
    if (beside && a.icon) {
      const tile = document.createElement('span');
      tile.className = 'row-menu-icon';
      tile.setAttribute('aria-hidden', 'true');
      tile.style.setProperty('--cat-color', a.color || 'var(--primary)');
      tile.innerHTML = a.icon;
      b.prepend(tile);
    }
    b.disabled = !!a.disabled;
    // Close first: the action usually re-renders the row this sheet belongs to.
    b.addEventListener('click', () => { close(); a.onSelect(); });
    list.appendChild(b);
  });
  sheet.appendChild(list);

  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'row-menu-cancel';
  cancel.textContent = 'Cancel';
  cancel.addEventListener('click', close);
  sheet.appendChild(cancel);

  // Tapping the dimmed page closes the sheet; taps inside it don't.
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });

  overlay.appendChild(sheet);
  document.body.appendChild(overlay);
  if (beside) placeBeside(sheet, beside);
  const first = list.querySelector('button:not(:disabled)') || cancel;
  first.focus({ preventScroll: true });
}
