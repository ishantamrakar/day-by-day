// UI: progressive cards on Today (maintainer, 2026-12-16: "a quieter
// Today"). 5 to Avoid, Journal, Backlog and This week fold to one slim row
// (their .card-slim in index.html: the card's icon, its title, a + or a
// caret) while they have nothing in them, and are whole cards as soon as
// they do. Top 5, Done today and Progress never fold.
//
// DOM. Not portable.
//
// Each card's own renderer says whether it is empty (syncFold), so the fold
// follows every path that fills or empties a card, not just the ones that
// pass through app.js render().
//
// Tapping a slim row: on a computer the card opens and its add row takes
// focus. Phones have no add rows (style.css § Dock: they add through the
// dock's +), so there it opens the + sheet's matching choice instead, and
// the card turns whole once the item lands. This week has nothing to add:
// it only expands. A card opened by hand stays open until the page reloads,
// even while still empty: folding it back on blur would pull the add row
// out from under a click on its own + button.
//
// Card drag (docs/drag-drop.md) needs nothing here: a folded card is the
// same .draggable-card, and its handle stays (style.css § Progressive cards).

let _ctx = null;
const opened = new Set();

// The add row each card opens to, by data-card-id. This week has none.
const ADD_INPUT = {
  distractions: 'distraction-input',
  journal: 'success-input',
  backlog: 'backlog-input',
};

const cardEl = id => document.querySelector(`.draggable-card[data-card-id="${id}"]`);

// ctx: {
//   isPhone(): true where cards have no add rows (≤800px),
//   addOnPhone(cardId): open the + sheet's choice for that card,
// }
export function configure(c) {
  _ctx = c;
  document.querySelectorAll('.draggable-card .card-slim-btn').forEach(btn => {
    btn.addEventListener('click', () => openCard(btn.closest('.draggable-card').dataset.cardId));
  });
}

// Called by the card's renderer after it has drawn the card.
export function syncFold(id, empty) {
  const card = cardEl(id);
  if (!card) return;
  const folded = empty && !opened.has(id);
  card.classList.toggle('card-folded', folded);
  card.querySelector('.card-slim').hidden = !folded;
}

function openCard(id) {
  const input = ADD_INPUT[id] ? document.getElementById(ADD_INPUT[id]) : null;
  if (input && _ctx && _ctx.isPhone()) { _ctx.addOnPhone(id); return; }
  const card = cardEl(id);
  opened.add(id);
  card.classList.remove('card-folded');
  card.querySelector('.card-slim').hidden = true;
  // The row that had focus is gone: focus moves into the card, never to
  // <body>. preventScroll: the card opens where the row was.
  const target = input || card.querySelector('.week-card-open');
  if (target) target.focus({ preventScroll: true });
}
