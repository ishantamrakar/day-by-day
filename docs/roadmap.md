# Roadmap

→ [CLAUDE.md](../CLAUDE.md)

## Known Bugs

- **`totalHours` not retroactive** — only reflects hours logged after categories feature was added. No backfill.

**Found during the 2026-10/11 module split.** The extraction sessions were
pure moves, so they recorded these instead of fixing them. Product decisions
the maintainer made on the ambiguous ones are marked **Decision**.

*Deliberate behaviour: not a bug*
- Distraction hours count toward the life area's `totalHours`. **Decision:** intended; documented in features.md § Life Areas.

*UX*

*Code consistency (not bugs)*
- `makeEditable` reaches modules two ways: `js/ui/tasks.js` and `js/ui/done-today.js` import it directly, while Backlog and Journal get it through `configure()`. Pick one.
- The encouragement-message choice is pure logic still sitting in `js/ui/summary.js`; it could move to `js/core/summary.js`.

**Fixed (2026-12):** the phone browser. Settings (and so export) was unreachable on a phone; every card ran ~20px off the right edge; task names were squeezed to a word per line by invisible hover buttons, which also meant focus, move-to-backlog, delete and reordering couldn't be done by touch at all; tap targets were 23–28px and the progress slider 6px. Per the maintainer's decision, touch screens get a ⋯ row menu with Move up/down in place of dragging. Guarded in `scripts/test-touch.mjs`.

**Fixed (2026-12):** with two tabs open, each saved its own in-memory copy of the day, so the last save silently erased the other tab's changes, and at midnight both tabs showed the day-transition modal. Per the maintainer's decision, the app now runs in one active tab (Web Locks): older tabs stop writing and show a "Use here" overlay. Guarded in `scripts/test-tabs.mjs`.

**Fixed (2026-12):** the clock going backwards (flying west, a manual clock change) "rolled over" to the earlier date: the app showed that date's finished goals as today's, archived the later day early, and could overwrite tasks stored under either date. Rollover is now forward-only (`isNewDay`). Also, a laptop waking past midnight could log up to a minute of work against yesterday; the new-day check now also runs on visibility, focus and back/forward-cache restore. Guarded in `scripts/test-rollover-edges.mjs`.

**Fixed (2026-11):** a focus session left running overnight and retired on the next day's *reload* added its hours to the goal on its own day but not to the life area's total; the tab-open midnight path always did. Both paths now credit the area. Guarded in `scripts/test-checkpoints.mjs`.

**Fixed (2026-11):** the encouragement line said "All 1 goals done." (now "Your goal is done."), and the Settings backup summary could say "1 tasks · 1 focus sessions". Inline edits (`makeEditable`) no longer save when Escape is pressed or the text is unchanged. Guarded by "Small UI rules" in `scripts/test-backlog.mjs`.

**Fixed (2026-11, defensive):** if Top 5 were full by the time the add-goal modal was confirmed, the task was silently dropped. Not reachable today (the add row hides at five goals and the page behind a modal is inert), but the guard now follows the quick-add modal's rule: the task goes to the backlog, and the Top 5 card gives the same shake as a drop onto a full Top 5. Guarded in `scripts/test-backlog.mjs`.

**Fixed (2026-11):** demoting a goal to the backlog couldn't be undone. Cmd+Z now puts it back in its old Top 5 position, for both the row's Backlog button and a drag onto the backlog card. Also drops a redundant `renderSidebar()` after `render()` on both paths. Guarded in `scripts/test-backlog.mjs`.

**Fixed (2026-12-10):** Escape now closes the time-ring modal (a task's Focus / Add time), as it does every other modal. Found by test-hours.mjs, whose Escape "dismiss" check had passed with the modal still open. Fixing it showed the hours box in that modal ignored Escape and stayed open after Enter: the shared editor (`makeInlineHoursEditor`, js/ui/time-ring.js) now ends an edit exactly once and removes the box itself. Guarded in `scripts/test-hours.mjs`.

**Fixed (2026-12-10):** typing could jump fields in a new window. Each one focused its first field on a short timer, which on a busy device could fire after you'd tapped another field and take focus back: a quick win's hours landed in its name. `focusFirstField` (js/ui/modals.js) only focuses if focus isn't already inside the window. Found as a test-hours.mjs flake seen once on CI and once locally; reproduced by firing the timer mid-typing.

**Fixed (2026-12-10):** undoing a goal delete restores the `_carryover` entry the delete scrubbed, in its place (`takeOneGoalNamed` / `putBack` in js/core/carryover.js). Not reachable by a user yet (leftovers are pending only while the day modal is open, and the page ignores Cmd+Z then), but delete and undo are exact opposites again. Guarded in `scripts/test-day-logic.mjs`.

**Removed (2026-11):** the legacy carryover banner. It wasn't unreachable after all: with the tab open past midnight the new day (and its `_carryover`) is saved at once, and a reload before answering the modal showed the banner instead. Simply deleting it would have left leftovers pending unseen, to be dropped at the next rollover. Per the maintainer's decision, boot now reopens the day-transition modal in that case (`settlePendingCarryover()`), so the modal is the only carryover flow. Guarded in `scripts/test-day-logic.mjs`.

**Fixed (2026-11):** the ~350 ms after a slider hits 100. The completing row is still drawn but no longer an active goal, so drag's screen positions and `getActiveGoals()` disagreed: dragging the row below it moved the *next* goal instead. The delayed re-render also tore down any drag or inline rename in progress, losing the edit. Drag now finds the moved goal by identity and skips completing rows, and the re-render waits for drags and editors. (Delete, slider and rename targeting were checked and were already correct; the original report blamed those.) Guarded by "Top 5: the moment a goal completes" in `scripts/test-backlog.mjs`.

**Fixed (2026-11):** goals added with Enter were stored with `category: null`, while the + button and backlog adds stored `'general'`. Every read already treated null as General, so nothing looked different; the Enter path now stores `'general'` too. Existing null values are left alone. Guarded in `scripts/test-backlog.mjs`.

**Fixed (2026-11):** deleting a goal scrubbed *every* `_carryover` entry with its name, so two leftovers sharing a name both vanished. Only one is removed now (`withoutOneGoalNamed`). Guarded in `scripts/test-day-logic.mjs`.

**Fixed (2026-11):** `checkForNewDay()` (tab open past midnight) built `_carryover` with its own inline copy of `buildCarryover`, so the two rollover paths could drift apart. It now calls the shared function. Verified by mutation: breaking `buildCarryover` used to fail only the reopen suite; now both day-boundary suites fail (9 and 6 checks).

**Fixed (2026-11):** a task's `prevHours` (its "Xh prev" history) was lost whenever it went through the backlog: rescue at rollover, any promote or demote, and repeatables pre-loaded by "Start my day". Backlog items didn't store the field at all. The store now persists it on backlog entities, and all six promote/demote copies go through `goalToBacklogItem` / `backlogItemToGoal` (`js/core/backlog.js`). Category totals were never affected. Guarded in `scripts/test-day-logic.mjs`, including a promote → demote → reload round trip.

**Fixed (2026-11):** deleting a focus session kept its hours on the goal and the area and couldn't be undone. Per the maintainer's decision, delete now hands the hours back and Cmd+Z restores the session and both totals. Sessions now record `goalHoursAdded` so the amount is exact. Guarded by "Hours: focus-session delete and undo" in `scripts/test-hours.mjs`.

**Fixed (2026-11):** deleting a quick win, an active goal or a completed goal left its hours in the life area's `totalHours`, since hours were added on create but never taken out on delete. Delete now subtracts today's hours and undo re-adds exactly what was taken. Guarded by the "Hours: deletes and undo" suite in `scripts/test-hours.mjs`.

**Removed (2026-11):** browser notifications. The permission flow worked but notifications didn't appear in some browsers, so the Notification API code, the "Enable Notifications" prompt and the `daybyday_prefs` dismissed flag were removed. The in-app nudge banner stays. OS notifications come back with the native builds (see Product Vision), where each platform's notification system is reliable.

**Closed (2026-10):** cross-card drag (ghost paint trail, goal→backlog drop not registering). An automated pass (5 goal→backlog drops at two drag speeds) succeeded 5/5 with no ghost trail and no console errors, and the maintainer has not seen it in real daily use since. Most likely fixed incidentally by the blob re-raster perf work in PR #7 — no targeted fix was made, so if it reappears, start from the pointer-capture diagnosis kept in [drag-drop.md](drag-drop.md).

**Fixed (2026-08):** `saveCategories()` wrote only the legacy `daybyday_categories` key, never the unified store — so `store.categories[].totalHours` in localStorage stayed stale until some unrelated action happened to call `saveStore()`. In-memory reads were correct (the two share one array), which is why it went unnoticed. Caught by the new `test-hours.mjs` regression suite the day it was written.

**Fixed (2026-07):** the "category hours on carryover" double-count family. Audit found and fixed four accumulator leaks: quick-done hour edits didn't accumulate their delta; changing a quick-done's category left its hours in the old category's total; the focus-session save accumulated uncapped hours when the 24h/day goal cap truncated the gain; and `prevHours` reset each rollover instead of accumulating across multi-day carries. Goal-card hour edits were already correct (delta-based).

## Backlog

- **Dark mode** (maintainer, 2026-12-09). Its own project, in steps: (1) DONE 2026-12-10: every colour is a token in three
  layers (palette → derived → roles, docs/design-system.md § Colour tokens), guarded by `npm run check:colors`;
  (2) design the dark palette with the maintainer, mock-ups first (dark glass needs its own
  recipe, and the title's gradient text redone); (3) Settings → Appearance: System / Light / Dark, following the phone
  by default; (4) a screenshot check of every screen in both modes. Then, if wanted, a user's own palette: it
  only needs to set the five palette channels; the derived colours follow.
- **History on desktop** (maintainer, 2026-12-11). Phones look fine, but on desktop the History panel is one narrow
  column: a lot of empty space to its right, and you scroll past the chart or calendar to reach the per-area bars
  ("Where the week/month went"). Use the width: e.g. the chart or calendar and the area bars side by side in Week
  and Month, and the timeline beside the lists in Day. Phone layout stays as it is. Screenshots at both sizes
  before and after.
- **Icon sprite** (maintainer, 2026-12-10). The ~56 inline SVG icons are pasted per use across 12 files, and the
  dock's are hand-drawn rather than Phosphor (docs/design-system.md § Icons). Move every icon into one `icons.svg`
  of named Phosphor `<symbol>`s, used as `<svg><use href="icons.svg#sun"/></svg>` (an `icon(name)` helper in
  `js/ui/icons.js` for JS-built ones), plus a check that every icon comes from the sprite. Swap the + sheet's emoji
  for Phosphor icons in the same change. A refactor branch, before/after screenshots.


**Near-term**
- Category hours imbalance in Day Transition Modal — needs more data to be useful, will improve with daily use
- Standalone repeatable task templates — currently repeatables must be tied to a goal or backlog item

**Medium**
- Surface common pitfalls from journal history — "last time you worked on X, you noted Y"

**Larger**
- Merging tasks (idea, 2026-11): drag one Top 5 task onto another in the same life area to combine them ("A + B", hours added together, undoable). Needs a distinct drop-onto zone so reordering doesn't merge by accident. Deferred until shared session time has been used for a while.
- Persistent cross-area task groups sharing one time entry (idea, 2026-11). Deliberately not built: it touches rendering, the 5-goal cap, drag, completion, Done Today and carryover, and shared session time already covers splitting time across areas.
- Task snowball visualization — compounding progress shown as a growing metaphor (fire, sun)
- Weekly/monthly views from archive history — under way as the History program (NEXT.md)
- ~~Export data as JSON~~ — shipped 2026-07 (Settings → Data); CSV still open
- Streak tracking per life area
- Custom nudge frequency

**Big swings (separate projects)**
- Agentic notification framework — fine-tuned model (Qwen + GRPO via [ART](https://github.com/OpenPipe/ART)) for context-aware nudges
- Full SDLC template — feature branches, pre-commit hooks, CI, free-tier hosting

## Product Vision

This is not task management. It's **finitude-aware focus** — helping you feel the weight of limited time gently, not anxiously.

> **The concrete how-and-when plan for going product** — gates, stages, and standing rules — lives in [product-plan.md](product-plan.md).

**Phases:**
1. **Now** — vanilla web app, self-use, rapid iteration. No infra, no accounts.
2. **Sync + PWA** — laptop ↔ phone via our own small sync server (decided 2026-12-02, [sync.md](sync.md)), then offline home-screen install. The app keeps working with no account and no network. (Web push deliberately skipped — browser notifications were unreliable and were removed 2026-11.)
3. **Native iOS/macOS** — SwiftUI, iCloud sync, real OS notifications (the nudge messages in `js/core/nudges.js` are the starting content). The glass design language maps directly to visionOS/iOS 26.
4. **Multi-platform** — subscription for sync + AI nudges.

**Architectural decisions that matter for the future:**
- State shape `{ date, goals, distractions, successes, failures, quickDone }` is portable — keep it clean
- `totalHours` is a running accumulator today; under sync it becomes the cached sum of hour deltas (decided 2026-12-02, see [sync.md](sync.md))
- No DOM-coupled logic — business logic lives in `js/core/`, which ESLint keeps free of DOM and browser APIs, so a React Native or SwiftUI port reuses or transliterates it (see architecture.md § Porting)
- The Day Transition Modal will eventually suggest tasks based on momentum, not just hours imbalance

**Open questions:**
- Goal ordering: drag-only, or smarter signal (time-of-day, streak, effort estimate)?
- Monetization: one-time purchase (aligns with finitude philosophy) vs subscription?
- How much journal/history can feed an on-device model without a backend?
