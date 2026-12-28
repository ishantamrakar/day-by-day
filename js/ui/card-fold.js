// UI: folding cards on Today. Every card folds to one slim row (its
// .card-slim in index.html): the card's icon, its title, what's inside in a
// few words, and a + or a caret.
//
// DOM. Not portable.
//
// Two ways a card gets there:
// - By itself, while empty (maintainer, 2026-12-16: "a quieter Today"): 5 to
//   Avoid, Journal, Backlog and This week. Opened by hand it stays open until
//   the page reloads, even while still empty: folding it back on blur would
//   pull the add row out from under a click on its own + button.
// - By hand, with the caret in its corner (maintainer, 2026-12-28: every
//   card, Top 5 included). That is remembered on this device
//   (FOLDED_CARDS_KEY) and holds until it's opened by hand: adding something
//   only changes the words. Folding a card that would fold by itself anyway
//   isn't remembered: it looks the same as one never opened, so it must turn
//   whole on its first item like one.
//
// Each card's own renderer says whether it's empty and what's in it
// (syncFold), so the row follows every path that changes a card, not just
// the ones that pass through app.js render().
//
// Tapping an empty card's row: on a computer the card opens and its add row
// takes focus. Phones have no add rows (style.css § Dock: they add through
// the dock's +), so there it opens the + sheet's matching choice instead,
// and the card turns whole once the item lands. A card with something in it,
// or nothing to add, only opens.
//
// Card drag (docs/drag-drop.md) needs nothing here: a folded card is the
// same .draggable-card, and its handle stays (style.css § Folding cards).
// The tour needs nothing either: it runs on a sandbox, where no card has
// been folded.

import { storageGet, storageSet } from '../platform/storage.js';
import { FOLDED_CARDS_KEY } from '../core/keys.js';
import { icon } from './icons.js';

let _ctx = null;
const opened = new Set();  // by hand, while empty: until reload
let byHand = new Set();    // folded by hand
const now = new Map();     // id → what its renderer last said: { empty, words }

// The add row each card opens to, by data-card-id. This week has none.
const ADD_INPUT = {
  distractions: 'distraction-input',
  journal: 'success-input',
  backlog: 'backlog-input',
};

const cardEl = id => document.querySelector(`.draggable-card[data-card-id="${id}"]`);
const isFolded = id => byHand.has(id) || (!!(now.get(id) || {}).empty && !opened.has(id));

// ctx: {
//   isPhone(): true where cards have no add rows (≤800px),
//   addOnPhone(cardId): open the + sheet's choice for that card,
// }
export function configure(c) {
  _ctx = c;
  try { byHand = new Set(JSON.parse(storageGet(FOLDED_CARDS_KEY)) || []); } catch (e) { /* damaged: none folded */ }
  document.querySelectorAll('.draggable-card').forEach(card => {
    const id = card.dataset.cardId, title = card.querySelector('.card-header h2').textContent;
    const fold = document.createElement('button');
    fold.type = 'button';
    fold.className = 'card-fold-btn';
    fold.setAttribute('aria-expanded', 'true');
    fold.setAttribute('aria-label', `Fold ${title}`);
    fold.title = 'Fold';
    fold.innerHTML = icon('caret-down', 16);
    fold.addEventListener('click', () => foldCard(id));
    card.querySelector('.card-header').after(fold);
    card.querySelector('.card-slim-btn').addEventListener('click', () => openCard(id));
  });
}

// Called by the card's renderer after it has drawn the card. empty: it folds
// by itself. words: what's inside, "3 left"; none for an empty card that
// folds by itself.
export function syncFold(id, empty, words = '') {
  now.set(id, { empty, words });
  apply(id);
}

function apply(id) {
  const card = cardEl(id);
  if (!card) return;
  const { empty, words } = now.get(id) || {}, folded = isFolded(id);
  const slim = card.querySelector('.card-slim'), btn = slim.querySelector('.card-slim-btn');
  const changed = card.classList.contains('card-folded') !== folded;
  const held = changed && card.contains(document.activeElement);

  card.classList.toggle('card-folded', folded);
  slim.hidden = !folded;
  slim.querySelector('.card-slim-words').textContent = words;
  const title = slim.querySelector('.card-slim-title').textContent;
  if (words) btn.setAttribute('aria-label', `${title}, ${words}`); else btn.removeAttribute('aria-label');
  // + only where a tap starts adding.
  slim.querySelector('.card-slim-action').innerHTML = icon(empty && ADD_INPUT[id] ? 'plus-bold' : 'caret-down', 16);
  // What had focus is gone: it moves to the other way in, never to <body>.
  if (held) (folded ? btn : card.querySelector('.card-fold-btn')).focus({ preventScroll: true });
}

function save() { storageSet(FOLDED_CARDS_KEY, JSON.stringify([...byHand])); }

function foldCard(id) {
  opened.delete(id);
  if (!isFolded(id)) { byHand.add(id); save(); }
  apply(id);
}

function openCard(id) {
  const { empty } = now.get(id) || {};
  const input = empty && ADD_INPUT[id] ? document.getElementById(ADD_INPUT[id]) : null;
  if (input && _ctx && _ctx.isPhone()) { _ctx.addOnPhone(id); return; }
  opened.add(id);
  if (byHand.delete(id)) save();
  apply(id);
  // An empty card was opened to put something in it. preventScroll: the card
  // opens where the row was.
  const target = input || (empty && cardEl(id).querySelector('.week-card-open'));
  if (target) target.focus({ preventScroll: true });
}
