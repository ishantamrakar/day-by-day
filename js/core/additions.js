// Core: work added to a past day afterwards (History → Day, 2026-12-28).
//
// PORTABLE — no DOM, no browser APIs.
//
// The archived day is never edited, and a day the app was never opened gets no
// made-up archive (maintainer): an addition is only an entry in the hours
// record, on that day, source 'past', about an item of its own. js/core/
// history.js shows it as a Done Today item of that day. docs/data-model.md §
// Hours record.

// The 'past' entries still standing: one taken away again ('delete' naming it)
// is out, and its undo puts it back.
function standing(entries) {
  const out = new Map();
  const taken = new Set();
  (entries || []).forEach(e => {
    if (!e) return;
    if (e.source === 'past') out.set(e.id, e);
    else if (e.of && e.source === 'delete') taken.add(e.of);
    else if (e.of && e.source === 'undo') taken.delete(e.of);
  });
  taken.forEach(id => out.delete(id));
  return [...out.values()];
}

// As archived Done Today items, in the order they were added. `added`: the
// entry, which is what taking it away again names. `entries`: that day's.
export const dayAdditions = entries => standing(entries)
  .map(e => ({ name: e.name, category: e.category, hours: e.delta100 / 100, ledgerId: e.entity, added: e.id }));

// Every day with something added to it.
export const addedDays = ledger => new Set(standing(ledger).map(e => e.day));
