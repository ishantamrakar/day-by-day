// Core: the "Done today" list. Ordering, the collapse arithmetic, and the
// shape of a quick-win record.
//
// PORTABLE — no DOM, no browser APIs.

// Pairs each item with its index in `source` and returns them newest first.
// The card shows the latest item at the top but edits through an index into
// the live array, so it needs both. `source` differs from `items` when the
// list is a filtered view (completed goals are a subset of state.goals).
export function newestFirst(items, source = items) {
  return items.map(item => ({ item, index: source.indexOf(item) })).reverse();
}

// How many rows a group shows and how many sit past the fold. `overflow` is
// counted against the limit even when expanded: it decides whether the group
// has a toggle at all, not what the toggle currently says.
export function collapsedCounts(total, expanded, limit) {
  return {
    shown: expanded ? total : Math.min(limit, total),
    overflow: total - limit,
  };
}

export function makeQuickDone(name, hours, categoryId) {
  return { name, hours: hours || 0, category: categoryId || null };
}

const sameName = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

// The entry in a day's `list` that a focus session outside the Top 5 adds its
// hours to (maintainer, 2026-12-28): the one of that name and area, so several
// sessions on the same thing don't pile up, else a new one, put in the list.
// `fromFocus` marks an entry only a session made: once its sessions are
// deleted and no time is left, it goes too (js/ui/journal.js). One the user
// logged stays, with or without time.
export function doneEntryFor(list, name, categoryId) {
  const hit = list.find(q => q && sameName(q.name, name) && (q.category || 'general') === (categoryId || 'general'));
  if (hit) return hit;
  const made = { ...makeQuickDone(name, 0, categoryId), fromFocus: true };
  list.push(made);
  return made;
}
