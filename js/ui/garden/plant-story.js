// UI: a plant's story, opened from its plot on the Garden page. Beside the plot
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

// story: plantStory(). draw(canvas) paints the plant. → the element
export function storyCard({ title, lines }, draw, onClose) {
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
  box.append(pic, h, ...lines.map((line, i) => el('p', i === lines.length - 1 ? 'garden-story-now' : '', line)), close);
  draw(canvas);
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
  card.querySelector('.garden-story-close').focus({ preventScroll: true });
  sheet = () => { overlay.remove(); document.removeEventListener('keydown', onKey, true); };
}

export function closeStorySheet() {
  if (sheet) sheet();
  sheet = null;
}
