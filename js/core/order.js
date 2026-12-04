// Core: moving an item one place up or down a list.
//
// PORTABLE — no DOM, no browser APIs.
//
// The touch alternative to drag-to-reorder (the row ⋯ menu's "Move up" /
// "Move down"). Lists can hold items the user doesn't see in that spot:
// completed goals sit in state.goals after the active ones, and the backlog
// card hides items outside today's focus areas. A move must step over those,
// so "up" lands next to the row the user actually sees above.

// The index `list[index]` swaps with to move one place in `dir` (-1 up,
// +1 down) among the items `include` accepts, or -1 when it can't move.
export function neighbourIndex(list, index, dir, include = () => true) {
  if (index < 0 || index >= list.length || !include(list[index])) return -1;
  let j = index + dir;
  while (j >= 0 && j < list.length && !include(list[j])) j += dir;
  return j >= 0 && j < list.length ? j : -1;
}

// Swap in place, so a caller holding the array (a live view) sees the change.
// Returns false when there was nowhere to move.
export function moveOne(list, index, dir, include) {
  const j = neighbourIndex(list, index, dir, include);
  if (j === -1) return false;
  [list[index], list[j]] = [list[j], list[index]];
  return true;
}
