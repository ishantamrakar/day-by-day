// UI: "Something else": start a focus session on anything, in any life area,
// without putting it in the Top 5 first (maintainer, 2026-12-28).
//
// DOM. Not portable. The session itself: js/ui/focus-mode.js
// startFocusOnAnything. Reached from the + sheet's Start focus (js/ui/tasks.js
// chooseFocus). A modal (docs/design-system.md § Modals).
//
// An area and Start are enough. No area is picked beforehand: one nobody chose
// is time logged to the wrong place. The name is optional and never takes focus
// by itself, so a phone's keyboard stays down until it's asked for.

import { icon } from './icons.js';
import { areaLabel } from './area-icon.js';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (cls, text) => { const b = el('button', cls, text); b.type = 'button'; return b; };

// areas: the active life areas. focusIds: today's focus, offered first.
// onStart({ name, category }).
export function openFocusAnything({ areas, focusIds, onStart }) {
  document.querySelectorAll('.focus-anything-overlay').forEach(x => x.remove());

  const overlay = el('div', 'modal-overlay quick-add-modal-overlay focus-anything-overlay');
  const modal = el('div', 'quick-add-modal focus-anything');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'focus-anything-title');

  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
  };
  const onKey = e => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);

  const header = el('div', 'quick-add-header');
  const title = el('div', 'quick-add-title', 'What are you focusing on?');
  title.id = 'focus-anything-title';
  const closeBtn = button('cat-modal-close');
  closeBtn.style.marginLeft = 'auto';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.innerHTML = icon('x', 14);
  closeBtn.addEventListener('click', close);
  header.append(title, closeBtn);

  const name = el('input', 'quick-add-input');
  const start = button('btn btn-primary focus-anything-start');
  start.innerHTML = `${icon('play-fill', 13)}<span>Start</span>`;

  let picked = null;
  const grid = el('div', 'task-modal-cat-grid focus-anything-areas');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Life area');
  const pick = (cat, chip) => {
    picked = cat;
    grid.querySelectorAll('.task-modal-cat-chip').forEach(c => {
      c.classList.toggle('selected', c === chip);
      c.setAttribute('aria-pressed', String(c === chip));
    });
    // What the session is called if nothing is typed.
    name.placeholder = `${cat.name}, or name it`;
    start.disabled = false;
  };
  const first = focusIds.map(id => areas.find(c => c.id === id)).filter(Boolean);
  [...first, ...areas.filter(c => !first.includes(c))].forEach(cat => {
    const chip = button('task-modal-cat-chip');
    chip.dataset.catId = cat.id;
    chip.setAttribute('aria-pressed', 'false');
    chip.style.setProperty('--chip-color', cat.color);
    chip.append(areaLabel(cat, cat.name, 16));
    chip.addEventListener('click', () => pick(cat, chip));
    grid.appendChild(chip);
  });

  const inputRow = el('div', 'quick-add-input-row');
  name.type = 'text';
  name.maxLength = 100;
  name.placeholder = 'Name it, if you like';
  name.setAttribute('aria-label', 'Name, optional');
  name.enterKeyHint = 'go';
  inputRow.appendChild(name);

  start.disabled = true;
  const go = () => {
    if (!picked) { grid.querySelector('button').focus({ preventScroll: true }); return; }
    close();
    onStart({ name: name.value.trim() || picked.name, category: picked.id });
  };
  start.addEventListener('click', go);
  name.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
  const actions = el('div', 'cat-modal-actions');
  const cancel = button('btn btn-ghost', 'Cancel');
  cancel.addEventListener('click', close);
  actions.append(cancel, start);

  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });
  modal.append(header, grid, inputRow, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  grid.querySelector('button').focus({ preventScroll: true });
}
