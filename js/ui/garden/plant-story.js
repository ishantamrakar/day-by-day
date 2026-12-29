// UI: the Garden page's one card: a plant's story, or a question about it (trade
// it, clear the plot, bring a kind back). Beside the plot
// where there is room, else in a sheet from the bottom that follows the modal
// rules (docs/design-system.md § Modals).
//
// DOM. The words are plot-words.js; the picture is drawn by the caller.

import { icon } from '../icons.js';

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
};

// draw(canvas) paints the plant, or null for no picture. actions: [{ label, run,
// main }], a question's answers; choices: the same, as a list to pick from.
// → the element
export function storyCard({ title, lines }, { draw, onClose, actions = [], choices = [] }) {
  const box = el('div', 'garden-story'), pic = el('span', 'garden-story-pic'), canvas = el('canvas');
  const h = el('h3', 'garden-story-title', title), close = el('button', 'cat-modal-close garden-story-close');
  pic.setAttribute('aria-hidden', 'true');
  pic.append(canvas);
  h.id = 'garden-story-title';
  close.type = 'button';
  close.dataset.keep = 'story-close';
  close.setAttribute('aria-label', 'Close');
  close.innerHTML = icon('x', 14);
  close.addEventListener('click', onClose);
  if (draw) box.append(pic);
  box.append(h, ...lines.map((line, i) => el('p', i === lines.length - 1 ? 'garden-story-now' : '', line)));
  const answer = (className, { label, run }) => {
    const b = el('button', className, label);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  };
  if (choices.length) {
    const list = el('div', 'garden-story-choices');
    list.append(...choices.map(c => answer('btn btn-ghost', c)));
    box.append(list);
  }
  if (actions.length) {
    const row = el('div', 'garden-story-actions');
    row.append(...actions.map(a => answer(a.main ? 'btn btn-primary' : 'btn btn-ghost', a)));
    box.append(row);
  } else box.append(close);
  if (draw) draw(canvas);
  return box;
}

let sheet = null; // takes the open one away

// onClose: asked for by the ×, a tap outside or Escape. It calls closeStorySheet().
export function openStorySheet(card, onClose) {
  closeStorySheet();
  const overlay = el('div', 'modal-overlay garden-story-overlay'), panel = el('div', 'garden-story-sheet');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'garden-story-title');
  panel.append(card);
  overlay.append(panel);
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
  overlay.addEventListener('click', e => { if (e.target === overlay) onClose(); });
  document.addEventListener('keydown', onKey, true);
  document.body.append(overlay);
  card.querySelector('button').focus({ preventScroll: true });
  sheet = () => { overlay.remove(); document.removeEventListener('keydown', onKey, true); };
}

export function closeStorySheet() {
  if (sheet) sheet();
  sheet = null;
}
