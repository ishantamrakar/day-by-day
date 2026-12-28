# Drag & Drop

→ [CLAUDE.md](../CLAUDE.md) | [architecture.md](architecture.md)

All drag uses Pointer Events API. No HTML5 drag, no touch hacks. Single module-level `activeDrag` object holds all state. Three systems, distinguished by `activeDrag.dragType`.

---

## 1. Card reorder — `dragType: 'card'`

**Functions:** `setupCardDrag`, `onCardDragMove`, `onCardDragEnd`

Drags entire `.draggable-card` elements between `.col-left` / `.col-right`. Clones the card as a ghost, shows `.card-drop-indicator` (animated green line, only re-renders on slot change). Saves order to `LAYOUT_KEY` on drop.

A card folded to its slim row (`js/ui/card-fold.js`) is the same `.draggable-card` and drags the same way; its handle sits centred left of the row's + or caret. A folded card is still a drop target for the systems below: a task lands at the end of it, and it stays folded. `test-quiet-today.mjs` drags one across columns.

---

## 2. Task row reorder — `dragType: 'task'`

**Functions:** `setupTaskDrag`, `startTaskDrag`, `onTaskDragMove`, `onTaskDragEnd`

Reorders rows within Top 5 or Distractions list. Item stays in DOM (`position: relative`) and moves via `translateY`. Siblings get `translateY` shifts with a spring transition.

**Two indices — critical distinction:**
- `displayIndex` — position among DOM task items (0-based), **excluding rows with `.task-completing`**. All slot math and sibling shifting use this.
- `stateIndex` — position in `state.goals` / `state.distractions`. May differ from `displayIndex` if completed goals sit earlier in the array. Identifies *which* goal is being moved.

**On drop:** Reorder operates on `getActiveGoals()` only, then rebuilds: `state.goals = [...activeGoals, ...completedGoals]`. The moved goal is found **by identity** (`state.goals[stateIndex]`), never by `displayIndex`; the target slot is a display position. The Top 5 re-entry drop does the same with `goalData`.

**Rows differ in height** (one to three lines), so a slot is found from each row's own middle (`middles`, `slotAt`), never from one row's height times a number. Before 2026-12-28 a three-line task could not reach the top.

**The completion window.** When a slider hits 100 the row plays `.task-completing` for ~350 ms before Top 5 re-renders. During that window the row is done (not in `getActiveGoals()`) but still drawn. So: it can't be grabbed, every Top 5 row query in `js/ui/drag.js` skips `.task-completing`, and the delayed re-render waits while a drag (`isDragging()`) or an inline editor is open. Before 2026-11, dragging the row *below* a completing one moved the wrong goal.

**Cross-card transition:** If pointer leaves the parent card while `dragType: 'task'`, transitions to `dragType: 'cross'` (see below).

---

## 3. Cross-card drag — `dragType: 'cross'`

**Triggered by:** dragging a Top 5 goal outside its card bounds.
**Also:** `setupSidebarBacklogDrag` — dragging from sidebar backlog rail into Top 5 (separate implementation, similar pattern). It bails out when the pointerdown starts inside `.sidebar-detail-actions`, so the row's ↑/× buttons stay clickable — without that guard, `preventDefault()` + `setPointerCapture` on the row swallows their clicks.

### Flow

1. Pointer leaves Top 5 card → `activeDrag` transitions task → cross
2. Source item is **removed from the DOM entirely** (not hidden — hiding leaves compositor artifacts)
3. Ghost pill follows cursor via `transform: translate()` — pinned at `left:0;top:0`, moved only via transform
4. `overGoals` / `overBacklog` flags updated every pointermove
5. Over backlog card → `.goals-drop-target` highlight + `.backlog-placeholder` slot indicator. An empty backlog is a slim row: the row lights up, the placeholder sits in its hidden list, and the drop still demotes (the hit-test is on the card); test-backlog.mjs drags onto it
6. Re-enter Top 5 card → `.task-reentry-placeholder` (full task-row height, dashed border, pulse animation) at target slot
7. Drop → use **fresh `getBoundingClientRect` hit-test** at pointerup, not just flags (pointermove may not fire on final frame in Safari)
8. Cancel (drop on neither) → item re-inserted before its original `nextSibling`

### State stored on `activeDrag` during cross mode
```
goalIndex, goalData          — what's being dragged (goalIndex = stateIndex)
originalItem                 — the removed DOM element
itemParent, itemNextSibling  — for cancel re-insertion
originalDisplayIndex         — for re-entry drop positioning
crossPlaceholderEl, crossSlot
goalsPlaceholderEl, goalsSlot
overGoals, overBacklog
ghostW, ghostH               — measured once after append, reused each frame
```

### Ghost — do not use backdrop-filter

The ghost **must not** use `backdrop-filter`. Compositing a blur layer and repositioning it via `left`/`top` causes XOR-style paint artifacts — every position the ghost ever occupied stays visible on screen (the Windows 98 icon drag effect). Use a plain opaque background + `box-shadow` instead. Move via `transform: translate()`, never `left`/`top`.

---

## Closed bug — cross-card drop unreliable

**Status:** Closed 2026-10. Passed an automated check (5/5 goal→backlog drops, two speeds, no ghost trail, no console errors) and has not recurred in real daily use. Never fixed directly — most likely resolved by the blob re-raster perf work in PR #7. The diagnosis below is kept in case it comes back.

**Symptoms (as originally reported):**
- Ghost still shows a paint trail in some cases
- Drop on backlog does not consistently register
- Re-entry placeholder may not appear

**Most likely root cause — pointer capture:**
`handle.setPointerCapture(e.pointerId)` is called on drag start. On cross-card transition, `handle.releasePointerCapture(e.pointerId)` is called. If this fails silently (element already detached, wrong pointerId, etc.), all subsequent pointer events route to the now-removed handle element. `pointermove` and `pointerup` on `document` never fire.

**Debugging approach if it recurs:**
1. Add `console.log` at the top of `onTaskDragEnd` — confirm it fires at all during cross-card drop
2. Log `activeDrag.overBacklog`, `e.clientX/Y`, and `backlogCard.getBoundingClientRect()` — confirm coords overlap
3. Try registering the `pointerup` listener on `window` with `{ capture: true }` instead of `document`
4. Try wrapping `releasePointerCapture` in a try/catch and logging the error
5. As a fallback: skip `setPointerCapture` entirely during intra-list drag — it's only needed to keep events on the handle while the pointer moves fast, which isn't required when events are on `document` anyway

---

## CSS classes

| Class | Purpose |
|-------|---------|
| `.card-dragging` | Opacity 0.15 on dragged card |
| `.card-drop-indicator` | Green line showing card drop slot |
| `.task-lifted` | `position:relative; z-index:10; will-change:transform` on dragged row |
| `.task-shifting` | `transition: transform 0.2s spring` on sibling rows |
| `.goals-drop-target` | Green tint on a card that accepts a drop |
| `.backlog-placeholder` | Dashed slot in backlog during cross-card drag |
| `.sidebar-placeholder` | Dashed slot in Top 5 during sidebar→goals drag |
| `.task-reentry-placeholder` | Full-height dashed slot in Top 5 on goal re-entry |
