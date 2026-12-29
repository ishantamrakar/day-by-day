# Architecture

→ [CLAUDE.md](../CLAUDE.md) | [features.md](features.md) | [drag-drop.md](drag-drop.md)

## Module map — where to find things

**Refactor in progress.** `app.js` is being split into three layers. Code not
yet moved still lives in `app.js`; new code belongs in a module.

```
app.js              entry module — boot, wiring, window.DayByDayApp
js/
  core/       portable domain logic. NO DOM, NO browser APIs.
              A native (iOS/Android) build reuses these verbatim.
  platform/   the only files that touch browser APIs.
              Swapped per target; everything else imports from here.
  ui/         DOM rendering and interaction. Rewritten for native.
```

**The dependency rule:** `core/` never imports from `ui/` or `platform/` —
dependencies point inward. This is enforced by ESLint (`js/core/**` has no
browser globals and restricted imports), not by convention, because a
documented-only boundary decays. If lint rejects a browser call in `core/`,
the fix is to move that call into `platform/` and pass the result in.

A ✅ module has moved; an arrow means the code still lives in `app.js` under
that section header and is headed for the named file.

| Need to change… | Look in |
|---|---|
| How data is persisted | ✅ `js/platform/storage.js` |
| Freezing the page behind a modal | ✅ `js/ui/scroll-lock.js`, called from the modal observer in `app.js` |
| Keeping an overlay above the on-screen keyboard | ✅ `js/ui/keyboard-fit.js` (`fitToVisibleViewport`), used by focus mode |
| Focus mode's running session on phones (the row, the sheets, swipe, idle, keyboard) | ✅ `js/ui/focus-phone.js`, set up at the end of `buildAmbientScreen` in `js/ui/focus-mode.js` |
| The Garden page: the words on the meadow, an open area, Edit, the Collection | ✅ `js/ui/garden/garden-page.js`; its words `plot-words.js` (no DOM), the meadow `meadow/`: `stage.js` (the page's one door to it: names, zoom, animals, when to draw), `hands.js` (dragging and zooming, no DOM), `meadow.js` (the painter), `ground.js`, `small.js` (grass), `sods.js` (grass while moving), `land.js` (where things are, no DOM); a plant's story card and sheet `plant-story.js`, bending a plant `bend.js` (shared with `scene.js`) |
| The garden at the foot of a focus session | ✅ `js/ui/garden/focus-garden.js` (its own layout, painted by `scene.js`) |
| Intention − / + steppers | ✅ `js/ui/intentions.js`; the step rule is `stepIntention()` in `js/core/intentions.js` |
| First-run tour: who's new, the example data | `js/core/onboarding.js` (`isFirstRun`, `mockSeed`); detected at the top of the boot IIFE in `app.js` |
| Tour engine: welcome cards, spotlight + coach card, finish card | `js/ui/tour.js` (generic: knows nothing about Day by Day's screens; reusable for later one-off hints). Publishes its state on `<html>` for the tests: `data-tour-seq` (step changes), `data-tour-ready` (a tick judged the step and its target is still). Honours reduced motion (instant scroll) |
| The first-run tour's content: welcome copy, each step's target, text and advance check | `js/ui/tour-steps.js`; started at the end of boot in `app.js` |
| No pinch/double-tap zoom on phones | `js/ui/no-zoom.js` + viewport meta in `index.html` + style.css § PHONE & TOUCH |
| Release notes, the app version, who sees which notes | `js/core/releases.js` (`RELEASES`, `APP_VERSION`, `unseenReleases`); the card and the Settings list in `js/ui/whats-new.js`; wired at the end of boot in `app.js`. Release steps: docs/dev-workflow.md § Releasing |
| Replay the tour: the `?tour` flag, the Settings button | `isReplay`/`REPLAY_PARAM` in `js/core/onboarding.js`; `replayTour` wired in `app.js` (Settings.configure); button in `js/ui/settings.js` § General |
| The tour's storage sandbox | `js/platform/storage.js` (`startSandbox`, `isSandboxed`, `realStorageSet`) |
| Undo: the stack, `undoLast()`, Cmd+Z | `app.js` § Undo (`undoStack.push` is hooked to show the touch toast) |
| Undo toast on touch screens | ✅ `js/ui/undo-toast.js` |
| Touch row menu (⋯ bottom sheet) | ✅ `js/ui/row-menu.js`; moves via `js/core/order.js`; wired in `js/ui/tasks.js` and `js/ui/backlog.js` |
| One active tab: the lock, "Use here" | ✅ `js/platform/tab-lock.js`; overlay in `js/ui/tab-elsewhere.js`; claimed at the top of `app.js` before boot |
| Hours/colour formatting | ✅ `js/core/format.js` |
| The Garden's rules: parallel nursery (small, shrub, tree), plots, species and rarity, neglect, heritage, collection, points, choices replay (convert, clear, replant, place), layout grid | ✅ `js/core/garden.js` (`computeGarden(input, choices)`, `GARDEN_RULES`, `GRID`, `SPECIES`, `decideSpecies`, `plantPoints`, `replantCost`, `canConvert`, `canReplant`, `placeOk`, `layoutPlot`, `readChoices`); growth derived from history (per-day hours via `dayRecord`), the user's choices from `daybyday_garden`; `archiveDay` (state.js) keeps `focusCategoryIds`. Tested in node by `scripts/test-garden-core.mjs`. No UI yet |
| Daily intentions rules (reading, input parsing, selection filter) | ✅ `js/core/intentions.js` |
| Intention fields under the focus pickers (`makeIntentionFields`) | ✅ `js/ui/intentions.js` |
| Dates, `dayHasWork`, `findLastActiveDay`, default state | ✅ `js/core/day.js` |
| Storage key names, `STORE_VERSION` | ✅ `js/core/keys.js` |
| Loading/saving state, categories, history, building carryover (`buildCarryover`) | ✅ `js/core/state.js` |
| Consuming carryover: rescue to backlog, delete-scrub | ✅ `js/core/carryover.js` |
| Store shape, entities, hydrate/sync adapter | ✅ `js/core/store.js` |
| Which colours the blobs wear | ✅ `js/core/blob-colors.js` |
| The Garden's sky: sun position, sunrise/sunset, moon phase and position, season, dawn/day/dusk/night, where a body stands across the view (`acrossSky`) | ✅ `js/core/sky.js` (pure; NOAA solar equations, Meeus ch. 47 truncated for the moon). Tested in `scripts/test-sky.mjs` |
| The city list, time-zone stand-ins, city search, which place the sky uses (`resolvePlace`) | ✅ `js/core/places.js` (pure data) |
| The saved city and the device's time zone → the sky's place (`currentPlace`) | ✅ `js/ui/place.js`; the picker is `placePicker` in `js/ui/settings.js` § General |
| The live garden from the app's data, and the day it began | ✅ `js/ui/garden/garden-data.js` (`currentGarden`; every screen reads this one) |
| The garden across the top of Today: when it draws and when it moves | ✅ `js/ui/garden/today-garden.js` |
| Which plants show; where they stand; painting them | ✅ `js/ui/garden/showcase.js`, `clearing.js` (both no DOM), `scene.js` (canvas) |
| The garden's clouds | ✅ `js/ui/garden/clouds.js` (painted by `scene.js`) |
| The garden's creatures: who comes and what they do; when; drawing them | ✅ `js/ui/garden/visitors.js` (add one here, with its art in `art/life/`), `schedule.js` (pure), `life.js` (the stage they are given: ground, water, perches, ways to a place; ticked by today-garden.js's one loop, `meadow/stage.js` on the Garden page), `actor.js` (one creature: a small canvas that melts from pose to pose, behind the plants nearer than it), `path.js` (ways and speeds, no DOM). How far off a place is comes from `clearing.js` `land` (`at(v, x)` → y, size, haze): give another scene its own `land`, or none for one flat line |
| The plants' art and colours; the wind | ✅ `art/flora/` (baked glass, one neutral set) + `js/ui/garden/tint.js`; `js/ui/garden/wind.js`. How the art is baked: `scripts/art/README.md` |
| Blob motion, drift, swirl pulses | ✅ `js/ui/blobs.js` |
| Backup export/import rules | ✅ `js/core/backup.js` |
| Adding time by hand: the window and the hours on rows; the picker (amount, chips, strip) | ✅ `js/ui/add-time.js`; `js/ui/time-picker.js` |
| Day transition (morning review) modal | ✅ `js/ui/day-transition.js` |
| Drag & drop (all three systems) | ✅ `js/ui/drag.js`, see [drag-drop.md](drag-drop.md) |
| Focus mode screens | ✅ `js/ui/focus-mode.js` |
| Start focus on something outside the Top 5 (area, optional name) | ✅ `js/ui/focus-anything.js`; the session: `startFocusOnAnything` in `js/ui/focus-mode.js`; its Done today entry: `doneEntryFor` in `js/core/done-today.js` |
| Today / History / Garden: which view shows, the `#history` and `#garden` hashes, Back | ✅ `js/ui/views.js` (`initViews`, `showView`, `currentView`); wired in `app.js` § DOCK. CSS: style.css § VIEWS |
| The History page: title, Day / Week / Month tabs | ✅ `js/ui/history/history-page.js` (`mountHistoryPage`: built on first visit, redraws the open tab on each). Each tab's content is its own module in `js/ui/history/`, plugged in through `TABS[].render` |
| History → Day: one day's sessions on a timeline, lists, hours by area | ✅ `js/core/history.js` (`dayRecord`, `sessionSpan`, `recordedDays`, `stepDay`, `timelineStretches`, `withOpened`); drawn by `js/ui/history/day.js` (`renderDay`, configured in app.js with `configureDay`) and `js/ui/history/timeline.js` |
| History: adding forgotten work, drawing it on the timeline, moving an "about" block | ✅ `js/core/additions.js` (what was added to a day); `js/ui/history/timeline-drag.js` (mouse, press and hold); the window is modals.js `openLogDoneModal` with options; the writes: app.js `addDone`, `removeAddition`, `placeTime`. data-model.md § Hours record |
| History → Week: hours per day by area, last week compared | ✅ `js/core/history.js` (`weekStart`, `addDays`, `weekRecord`, `compareWeeks`); drawn by `js/ui/history/week.js` (`renderWeek`, `configureWeek`). A day's column opens the Day tab through `goToDay`, which history-page.js passes to every tab's render |
| History → Month: a calendar shaded by hours | ✅ `js/core/history.js` (`monthStart`, `addMonths`, `monthDates`, `monthRecord`, `shadeLevel`; `spanRecord` adds up any run of days for both week and month); drawn by `js/ui/history/month.js` (`renderMonth`, `configureMonth`) |
| Insights: good spells, rhythm, best hours, days that did what they set out to | ✅ `js/core/insights.js` (`goodSpells`, `activeSpell`, `dayRhythm`, `bestHours`); `js/core/intentions.js` (`dayIntentionsOutcome`), read by `dayRecord` as `intentions` (plus `logs` and `marks` for ticks and journal evidence) and summed by `spanRecord` as `countedDays`. Drawn in day.js / week.js / month.js / week-card.js / history/best-hours.js; live glow, header status and sidebar rhythm in `js/ui/today-spell.js` (redrawn with the summary and on a journal entry); the after-session note is focus-mode.js `noteGoodSpell` → undo-toast.js `showNoteToast`. `archiveDay` (state.js) keeps `focusIntentions` and `journalAt`; journal.js records `journalAt` |
| The This Week card on Today | ✅ `js/ui/week-card.js` (`renderWeekCard`, called from app.js `renderSummary`); `index.html` `#week-section`. "See the week" uses history-page.js `showTab('week')` |
| History: needs a look, Correct hours (past days) | ✅ the window: `js/ui/history/correct.js` (`openCorrection`); the numbers: `js/core/history.js` (`dayAdjustments`, `correctionPlan`, `itemKey`, `sessionKey`); the writes: app.js `correctPastHours` (through `logHours`) and `recordReview`. data-model.md § Hours record |
| The dock: rail buttons (desktop), bottom bar (phones) | `index.html` (`.dock-group` in the rail, `#dock-bar`); behaviour in `js/ui/views.js`, `js/ui/add-sheet.js`, Areas in `js/ui/sidebar.js`. CSS: style.css § Dock (rail), the mobile block (bar). See design-system.md § Dock |
| The + sheet and its choices; the win/lesson window | ✅ `js/ui/add-sheet.js`, configured in `app.js` § DOCK with each card's add flow |
| Sidebar rail/panel, category cards, the intentions toast | ✅ `js/ui/sidebar.js` |
| Swipe to open/close the phone sidebar drawer | ✅ `js/ui/swipe.js`, wired from `initSidebar()` in `js/ui/sidebar.js` |
| Category/quick-add/new-area/task-detail modals | ✅ `js/ui/modals.js` |
| Settings dialog, backup UI, focus editor | ✅ `js/ui/settings.js` |
| Icons: the sprite and `icon(name, size)` | ✅ `icons.svg`, `js/ui/icons.js` (design-system.md § Icons) |
| Category colour palette | ✅ `js/core/palette.js` |
| A life area's icon: the picker set, old emoji → icon, the resolver | ✅ `js/core/area-icons.js`; drawn by `js/ui/area-icon.js`, picked in `js/ui/modals.js` (`buildIconGrid`) |
| A colour in the UI (any theme colour) | `style.css` `:root` tokens: [design-system.md](design-system.md) § Colour tokens; `npm run check:colors` |
| Overnight session retirement, snapshot read/write | ✅ `js/core/sessions.js` |
| The hours record: entries, sums, reconcile, opening balance | ✅ `js/core/ledger.js`; the door (`logHours` and helpers) in `app.js` § Hours; the build check `scripts/check-hours.mjs` |
| Checkpoints: when to ask "Still working?", when Ultra turns on, trimming, confirmed time | ✅ `js/core/checkpoints.js` |
| Done Today card (completed Top 5, quick wins) | ✅ `js/ui/done-today.js` |
| Done Today ordering, fold counts, quick-win record | ✅ `js/core/done-today.js` |
| Journal card (focus sessions, wins & lessons) | ✅ `js/ui/journal.js` |
| Session detail text, newest-first session order, what a delete hands back (`sessionReturns`) | ✅ `js/core/journal.js` |
| Sharing a session's time across tasks: even split, slider rebalance, percent → hours | ✅ `js/core/shared-time.js` |
| Backlog card (rows, promote/delete, hidden-items note, add input, `openAddToBacklogModal`) | ✅ `js/ui/backlog.js` |
| Adding Top 5 goals and distractions (inputs, + buttons) | ✅ `js/ui/tasks.js` |
| Top 5 goal rows and distraction rows (`renderGoals`, `renderDistractions`) | ✅ `js/ui/tasks.js` |
| Click-to-edit text (`makeEditable`), progress slider fill (`updateSliderFill`) | ✅ `js/ui/editable.js` |
| Progress card (figures, four rings) | ✅ `js/ui/summary.js` |
| Summary maths (hour totals, average progress, ring fractions and caps) | ✅ `js/core/summary.js` |
| When hand-added time happened: finding room, moving, the day's blocks from the hours record | ✅ `js/core/hand-times.js`; the strip: `js/ui/day-strip.js` |
| Backlog visibility (focus filter, General as inbox, visible slot → index) | ✅ `js/core/backlog.js` |
| Cards folding to a slim row, by themselves or by hand, and opening from it | ✅ `js/ui/card-fold.js` (`syncFold(id, empty, words)`, called by each card's renderer: tasks.js, done-today.js, summary.js, journal.js, backlog.js, week-card.js); `.card-slim` rows in index.html. A phone's row opens add-sheet.js `runChoice` |

**Core modules take their data as arguments.** `getIntentionFor(state, catId)`,
`intentionsAllMetToday(state, categories)` and friends never read module state,
so they stay portable *and* directly unit-testable in Node with no browser:

```
node --input-type=module -e "import {parseIntentionInput} from './js/core/intentions.js'; console.log(parseIntentionInput('2.4'))"
```

`app.js` keeps same-named thin wrappers that bind them to the live `state` /
`categories`, so call sites are unchanged.

### The injected-context pattern

The larger UI modules need many things from `app.js` — `js/ui/drag.js` needs
16. Passing those as parameters would mean 16-argument calls, so they arrive as
one object via `configure(ctx)`.

`state` and `backlog` are declared as **getters** on that object, never plain
values, because `app.js` reassigns those bindings (rollover replaces `state`;
`backlog` is rehydrated at boot). A captured value would silently go stale —
a drag would mutate yesterday's array. `js/ui/drag.js` goes further and reads
through a Proxy, so no destructuring can accidentally capture one.

**Init order inside a module matters.** A `configure(ctx)` module has three
moments it could read injected state, and only one is right: module load is
too early (`ctx` is not set yet — and a `try/catch` there will hide it), while
an `initX()` called from boot may be too late if anything renders before it.
`js/ui/sidebar.js` reads its collapsed preference in `configure()` for exactly
this reason: reading it in `initSidebar()` let the boot render see the sidebar
as open and mark a toast seen that nobody saw.

`npm run check:configure-tdz` guards a related hazard: a `configure({...})`
object literal is evaluated where it appears, so passing a `const`/`let`
declared further down (e.g. one destructured from another module) throws
"Cannot access X before initialization" at boot. Function declarations hoist
and are fine; the fix for the rest is a getter. `npm run check:state-sync`
guards the matching hazard in `app.js`: every
reassignment of `state`/`backlog` must be followed by `CoreState.setState`/
`setBacklog`, or js/core keeps a stale object. That check exists because this
refactor shipped exactly that bug in the "Reset day" path.

### Dependency injection at the composition root

`js/core/state.js` and `js/core/store.js` need persistence but must not import
`js/platform` (dependencies point inward — ESLint rejects it). They declare
what they need instead:

```js
CoreState.configureStorage({ get: storageGet, set: storageSet });
CoreStore.configureStorage({ get: storageGet, set: storageSet });
```

`app.js` is the **composition root** — the one place that knows both halves and
wires them together, before any core function that persists is called. A native
build calls the same two functions with an AsyncStorage-backed shim and every
core module is reused untouched. It also makes core runnable headless: the
rollover and store-reconcile logic can be exercised in Node with an in-memory
object as storage, no browser involved.

### Why accessors, not exported bindings

`state` and `backlog` are *reassigned* — a day rollover replaces the whole
state object, and `backlog` is rebuilt from the store at boot. An importer of
an exported `let` gets a live view it cannot reassign, and code that captured
the old value would keep it. So core owns them behind `getState()`/`setState()`.
`app.js` mirrors them into local `let`s (so ~400 existing reads are unchanged)
and calls `CoreState.setState`/`setBacklog` at the two reassignment sites, which
is the one thing that keeps the two views from diverging.

Property mutation (`state.goals.push(...)`) needs no accessor and is used
freely; only whole-object replacement has to go through the setter.

## Serving (and the file:// trap)

`app.js` is an ES module, so the app **must** be served over HTTP:

```
python3 -m http.server 8000   # from the directory containing index.html
```

Opening `index.html` directly fails with *"Access to script … has been blocked
by CORS policy"* and a blank page. This changed when the module split landed —
before that, `app.js` was a classic script and `file://` happened to work.

**The consequence worth knowing:** `file://` and `http://localhost:8000` are
distinct origins, each with its own localStorage. Data written while opening
the file directly is not visible from the server. It is not lost — recover it
by loading the old origin, exporting (gear → Export), and importing at the new
one. The backup format is every `daybyday_*` key verbatim, so the round trip is
exact.

## Porting to iOS / Android

The layering above exists so a native port is a port, not a rewrite:

- **`js/core/` moves unchanged.** It is already free of DOM and browser APIs,
  verified by lint rather than by inspection.
- **`js/platform/` is reimplemented** per target. `storage.js` is the main one:
  its contract is synchronous, total (never throws), string-keyed and
  string-valued. On React Native, back it with AsyncStorage — note that
  AsyncStorage is **async**, so that port either wraps it in an in-memory cache
  hydrated at boot, or the core's save calls become async. This is the single
  biggest decision a native port faces.
  `tab-lock.js` has no native equivalent: an app has one instance, so a port
  simply treats itself as the active tab.
- **`js/ui/` is rewritten.** Drag & drop in particular is pointer-event based
  and deliberately web-only; a native build would use Gesture Handler /
  Reanimated instead. No effort is spent making it portable.

## localStorage Keys

| Key | Contents |
|-----|----------|
| `daybyday_store` | **Unified store (source of truth, Phase 3).** See [data-model.md](data-model.md). |
| `daybyday_data` | Today's state object — legacy, still written as a backup |
| `daybyday_history` | Every archived day, kept for good: `{date, goals, quickDone, distractions, successes, failures, focusSessions, focusIntentions?, journalAt?, focusCategoryIds?}` (`archiveDay`, `js/core/state.js`). Until 2026-12-10 only the last 30 were kept and `quickDone` was left out; `focusIntentions` and `journalAt` (only when set) since 2026-12-11; `focusCategoryIds` (only when set) since 2026-12-16, for the garden |
| `daybyday_layout` | Card column order (JSON) |
| `daybyday_backlog` | Persistent backlog array |
| `daybyday_categories` | Categories with all-time `totalHours` |
| `daybyday_sidebar` | `'collapsed'` or `'open'` |
| `daybyday_folded_cards` | Today's cards folded by hand: JSON array of `data-card-id` (2026-12-28). Absent = none. `FOLDED_CARDS_KEY` in `js/core/keys.js`; read and written by `js/ui/card-fold.js`. A card folded only because it's empty isn't in it |
| `daybyday_background` | `'plain'` = background shapes off (Settings → Appearance, 2026-12-09). Absent = on. `BACKGROUND_KEY` in `js/core/keys.js`; read at boot, after the FIRST RUN block |
| `daybyday_spell_glow` | `'off'` = no good-spell glow across the top (Settings → Appearance, 2026-12-15); the "Good spell" words stay. Absent = on. `SPELL_GLOW_KEY` in `js/core/keys.js`; read at boot next to the background shapes (app.js `setSpellGlow`, a `no-spell-glow` class on `<html>`) |
| `daybyday_place` | The Garden's city: an id from `js/core/places.js` (Settings → General → Your city, 2026-12-16). Absent = the device's time zone stands in. `PLACE_KEY` in `js/core/keys.js`; read and written by `js/ui/place.js`. Used only while the city's time zone is the device's (`resolvePlace`), so a backup restored elsewhere, or travel, falls back to the device's zone by itself |
| `daybyday_theme` | `'light'` / `'dark'` (Settings → Appearance → Theme, 2026-12-12). Absent = follow the device. `THEME_KEY` in `js/core/keys.js`; read twice: by index.html's head script before first paint (no light flash), then by app.js before the tab lock and the FIRST RUN sandbox (`js/ui/theme.js` keeps `<html data-theme>` in step, live with the device while on System). Rule: `js/core/theme.js` |
| `daybyday_last_seen_version` | The newest release notes this browser has shown, e.g. `"0.10.0"` (2026-12-09; `js/core/releases.js`). Written by "Got it" on the What's new card, and by the end of the first-run tour (real storage). Absent = an existing user from before notes existed: they see the latest release only |
| `daybyday_hints_seen` | JSON array of the one-off tips already shown, e.g. `["focus-session"]` (2026-12-10; `HINT_IDS` in `js/core/onboarding.js`, shown by `js/ui/hints.js`). Written when a tip appears, not when it's dismissed, so a reload can't repeat it. Absent = none shown |
| `daybyday_onboarded` | Present once the first-run tour was finished or skipped (2026-12). Written straight to real storage (`realStorageSet`) even from inside the tour's sandbox. Any `daybyday_*` key means "not a new visitor" (`isFirstRun` in `js/core/onboarding.js`) |
| `daybyday_prefs` | *Retired 2026-11* — held the notification-prompt dismissed flag. No longer read or written; may linger in older browsers' storage (and so in their backups), harmlessly |
| `daybyday_ledger` | The hours record (2026-12-10): an append-only array of every change to tracked hours, `{ id, at, day, kind, entity, name, category, delta100, source, sessionId?, noArea?, noItem? }` (`LEDGER_KEY`, `js/core/ledger.js`). Absent = write the opening balance at boot. See [data-model.md](data-model.md) § Hours record |
| `daybyday_visitors` | When each rare creature last came, `{ id: { day, n } }` (2026-12-23), so its limits outlive a reload. `VISITORS_KEY` in `js/core/keys.js`; a damaged value counts as none |
| `daybyday_garden` | The day the garden began, and its choices (2026-12-16): an append-only log `{ v: 1, startedOn, actions: [{ type: 'convert' \| 'clear' \| 'replant' \| 'place', on, at, … }] }` (`GARDEN_KEY`, `js/core/keys.js`), replayed on top of the garden grown from history; the points balance is derived from it. Absent = no choices yet. See [data-model.md](data-model.md) § Garden choices |
| `daybyday_focus_session` | In-progress focus session snapshot (crash recovery) — written while a session runs, cleared on every deliberate close; same-day snapshots trigger a resume prompt on load |

## Data model

The **unified store** (`daybyday_store`) is the source of truth; `state.goals` /
`state.distractions` / `state.quickDone` / `backlog` / `state.focusSessions` are
live views over it (each carries its entity id as `_eid`). Full schema, the
store⇄view adapter, and the future DB design: **[data-model.md](data-model.md)**.
The legacy state shapes below are still written as a backup and still drive
day-rollover detection in `loadState()`.

## State Shapes

**Daily state** (`daybyday_data`):
```js
{
  date: 'YYYY-MM-DD',
  goals: [{ name, hours, progress, prevHours?, fromBacklog?, category?, repeatable? }],
  distractions: [{ name, hours, category? }],
  successes: [string],
  failures: [string],
  quickDone: [{ name, hours }],
  focusCategoryIds?: [string],   // set by Day Transition Modal
  focusIntentions?: { [catId]: hours },  // optional per-area time intention for TODAY only
  _carryover?: [goal]            // temp — set on new day, consumed by modal
}
```

**Backlog** (`daybyday_backlog`): `[{ name, category?, repeatable?, hours?, progress? }]` — `addBacklogItem()` (`js/ui/backlog.js`) stamps `category: 'general'` on entry; a missing `category` is also treated as General. General items bypass the focus filter (see [features.md](features.md) § Backlog).

**Categories** (`daybyday_categories`):
```js
[{ id, name, icon, emoji?, color, totalHours, vision?, seenStage? }]   // icon: data-model.md § Categories
```
- 5 defaults: fitness, career, relationships, chores, general
- `seenStage`: left on areas by the growth stages retired 2026-12-26. Nothing reads or writes it.
- Custom ids start with `custom_`
- `totalHours` is a **running total** — never recomputed from history; changed only through the hours door (`logHours()` in `app.js`), which records every change in `daybyday_ledger`. The total always equals the sum of its entries there (checked by `reconcileHours()`), so it is rebuildable. See [data-model.md](data-model.md) § Hours record.

## app.js internals

`app.js` is the entry ES module and the composition root. Its body is still one
IIFE in `'use strict'`. What it does, top to bottom:

**Wiring.**
- Injects storage into core: `CoreState` / `CoreStore` / `CoreSessions` / `CoreLedger` / `CoreBackup` `.configureStorage(...)`, before anything persists (see § Dependency injection at the composition root).
- Boots state: `CoreState.initState()` returns the previous day when it detected a rollover (`_prevDayForModal`); `state` / `backlog` are mirrored into local `let`s; the unified store is built by `CoreStore.migrateToStore()` and shares the live `categories` array.
- Calls each UI module's `configure(ctx)` in turn (Sidebar, Modals, Carryover, FocusMode, DoneToday, Backlog, Journal, Summary, Tasks, Drag, Settings, DayTransition, Intentions, blob colour source). `state` / `backlog` / `categories` are always passed as getters (§ The injected-context pattern).
- Thin wrappers that bind core rules to the live data, so call sites stay short: `getCategoryById`, `activeCategories`, `intentionsAllMetToday`, `getIntentionFor`, `isBacklogItemVisible`, `backlogVisibleSlotToIndex`, `findLastActiveDay`, `rescueCarryoverToBacklog`, plus the store bindings (`syncDayToStore`, `hydrateDayType`, …). Several are function declarations rather than consts on purpose: they hoist, so a `configure()` call higher up can pass them by value (`npm run check:configure-tdz`).
- Persistence: `saveState()` (store sync + legacy `daybyday_data`), `saveBacklog()`, `saveCategories()` (legacy key + store).
- Category lifecycle: `archiveCategory` / `restoreCategory` / `deleteCategory` (tombstone: `deleted: true`, live backlog items and today's active goals move to General, taking their hours along via `moveHours`).
- Hours (2026-12-10): `logHours({ item, kind, delta, source, day?, category? })` is the **one door** for every change to an item's `hours` or an area's `totalHours`: it changes both and appends an entry to the hours record (`js/core/ledger.js`) in one call. Helpers: `addHours` (capped at 24h), `addTime` / `removeTime` (the Add time window; a removal names its entry), `moveHours` (an item filed under another area), `creditAutoClosed` (a retired session, on its own day). `reconcileHours()` checks the invariants; both it and `getLedger()` are on `window.DayByDayApp`. The opening balance is written at boot when `daybyday_ledger` is absent. `npm run check:hours` fails on an hours assignment anywhere else.
- `render()` is the orchestrator: it calls each card module's render function in turn. `getActiveGoals()` → `progress < 100`, `getCompletedGoals()` → `progress >= 100`; completed goals render in Done Today, not the goals list, which matters for drag index math (see [drag-drop.md](drag-drop.md)). `updateAddButtonVisibility()` hides the add rows at `MAX_GOALS` / `MAX_DISTRACTIONS`.
- `permanentlyDeleteGoal(index)` takes today's hours back out of the area total, pushes to the undo stack, then scrubs the goal from `state.goals`, `_carryover` and `_prevDayForModal`. The two copies are matched by name and only **one** entry is removed from each (`withoutOneGoalNamed` in `js/core/carryover.js`), so a same-named second task survives.
- The "Reset day" button, kept here because it reassigns `state` (`npm run check:state-sync`).
- Clock: `updateClock()` syncs to the minute boundary via `msUntilNextMinute`, no seconds.

**Undo.** `undoStack` plus a document `keydown` listener for Cmd/Ctrl+Z. Covers goals, distractions, journal (successes / failures), backlog and quick wins. Ignored while a modal is open. Card modules push onto the same `undoStack`, which they receive through `configure()`.

**Card layout.** `saveCardLayout()` / `restoreCardLayout()` persist each column's card order under `daybyday_layout`; `initCardDragHandles()` attaches `setupCardDrag` (from `js/ui/drag.js`) to every `.draggable-card`.

**Modal lock.** `isModalOpen()` / `isFocusFullscreenOpen()` and one body `MutationObserver` that toggles `modal-open` and `focus-fullscreen-open` on `<html>` and calls `DayByDayBlobs.setOccluded()`. See [design-system.md](design-system.md) § Modals.

**Activity monitor.** Document-level `pointerdown` / `keydown` / throttled `pointermove` listeners (capture phase) keep `lastActivityTime` fresh; `getIdleMs` / `getLastActivity` are exposed on `DayByDayApp.activity`, intended to feed notifications/intelligence later. Returning to the tab is deliberately not activity. **Focus mode doesn't use it** (it only calls `markActivity` when an idle question is answered): a running session tracks its own **checkpoints**, meaning `pointerdown` / `keydown` / `wheel` on the ambient screen only, with no mouse movement. `markCheckpoint()` in `buildAmbientScreen` advances `lastCheckpoint` unless an hour has passed (then it asks instead), and `checkAttention()` runs every 30s and once on arrival, applying `attentionCheck()` from `js/core/checkpoints.js` ('ask' → idle dialog, 'ultra' → `applyUltraFocus`).

**New-day detection.** `checkForNewDay()` runs every 60s at the minute boundary, and also when the tab becomes visible, the window regains focus, or the page is restored from the back/forward cache (a laptop waking past midnight). It rolls over only when `isNewDay(state.date, today)` (`js/core/day.js`): the calendar date is *later* than the open day, never earlier. While a focus session (or its crash prompt) is on screen it does nothing: a session counts on the day it began, so that day stays open until the session ends, and the body MutationObserver re-runs the check the moment the overlay goes (2026-12-10). On a new day it files any stray focus snapshot into the outgoing day (`closeFocusSessionForRollover`, *before* archiving), archives it, builds the fresh state with `_carryover` (via `nextDayState` in `js/core/state.js`, the same function the boot path uses), and opens the day-transition modal on the last day that had work (`findLastActiveDay`). The boot path does the same through `initState()`, except that `loadState` keeps the stored day open when a focus snapshot from that day exists (`focusSessionHoldsDay`): the crash prompt then resumes or wraps up the session, and the day rolls over after.

**`window.DayByDayApp`.** `{ getState, getGoals, getDistractions, getStore, storageGet, storageSet, activity }`. Read by the smoke and regression scripts; no module in `js/` depends on it.

**Boot.** Restore card layout → `render()` → day-transition modal or legacy carryover banner → card drag handles → crashed-focus-session check → `initSidebar()`.

## Module internals worth knowing

Notes on code that used to live in `app.js`, kept here because they explain *why*. Each names its file.

**Storage** (`js/platform/storage.js`): `storageGet(key)` / `storageSet(key, value)` — localStorage wrapped in try/catch. `stopWrites()` makes every later set/remove a no-op; it's called when another tab takes over (see One active tab below), so a stale tab can't overwrite anything whatever code path tries.

**One active tab** (`js/platform/tab-lock.js`, decided 2026-12-02). `app.js` awaits `TabLock.claimTab()` at the top level, *before* the boot IIFE, which only runs if the tab is active. The tab holds a Web Lock (`daybyday-active-tab`) for its lifetime; a new tab takes it with `steal: true`, which rejects the old tab's request: that tab calls `stopWrites()`, stops checking for a new day, and shows the overlay. Exception: if the lock is held elsewhere **and** a focus snapshot exists, the new tab doesn't take over (overlay variant "A focus session is running in another tab") and never boots. "Use here" sets a per-tab sessionStorage flag and reloads; the flag also means a reload of the active tab always reclaims, even mid-session, so crash recovery still works. A duplicated browser tab copies sessionStorage and so takes over directly: deliberate enough to allow. No Web Locks (very old browsers): every tab is active, as before.

**Categories:**
- `loadCategories()` (`js/core/state.js`) — merges saved + defaults at boot; saved values win.
- `createCategoryPill()` (`js/ui/modals.js`) — tracks `currentCatId` in closure so the picker always shows the current value.
- `openTaskContextPicker(anchor, catId, repeatable, onConfirm, { showRepeatable })` (`js/ui/modals.js`) — the **single** category/context modal for every task-like row. `showRepeatable: false` gives a category-only picker (used by backlog + distractions); default shows the repeatable toggle (Top 5 goals). There is no separate popover picker.
- `makeTimePicker({ day, color, maxMins, empty, onChange })` (`js/ui/time-picker.js`) → `{ el, getMins, getHours, getSpan, refresh }` — the one staged time picker (amount, chips, day strip). The caller commits. `openAddTime(kind, item)` and `makeHoursButton(kind, item, …)` (`js/ui/add-time.js`) are the window around it and the hours on every row.

**Shared UI helpers** (added to kill duplication — reuse these, don't reimplement):
- `formatHours(h, emptyLabel='+ hrs')` (`js/core/format.js`) — the one h/m pill formatter. For minutes pass `formatHours(mins / 60, '0m')`.
- `makeEditable(spanEl, onSave)` (`js/ui/editable.js`) — click-to-edit text (Enter/blur commit, Escape cancel, empty keeps the old text). The Top 5, distraction, backlog, journal and Done Today rows all use it.
- `updateSliderFill(slider)` (`js/ui/editable.js`) — paints a range input's track up to the thumb.

**Day transition:**
- `getTodayString()` (`js/core/day.js`) — local date `YYYY-MM-DD`, never UTC.
- `loadState(archiveDay)` (`js/core/state.js`) — detects a new day on boot → archives the stored day → builds fresh state with `_carryover` (`buildCarryover`) and returns the previous day, which `initState()` hands to app.js as `_prevDayForModal`.
- `archiveDay()` (`js/core/state.js`) — pushes snapshot to history (every day is kept). Does not touch `totalHours`. The snapshot carries `focusSessions` (added so a session retired at rollover isn't dropped the moment it's recorded); days archived before that change simply have no key, and every reader defaults it to `[]`.
- `dayHasWork(d)` (`js/core/day.js`) — true if a day has any goal hours/progress, quick wins, distraction hours, or successes. Distinguishes a real working day from one where the app was merely opened.
- Demote/promote preserve `hours` + `progress` both ways, so a shelved task resumes where it left off.
- `rescueCarryoverToBacklog()` (app.js wrapper over `rescueItems()` in `js/core/carryover.js`) — **the only place `_carryover` may be cleared.** Moves every leftover unfinished task into `backlog` (skipping ones already in Top 5 or already in the backlog), then deletes `_carryover`. Returns the count rescued. Both exit paths (day-modal "Start my day" / "Start fresh") call it, as does boot's last-resort fallback in `settlePendingCarryover()`, so unfinished work can never be silently dropped. Not filtered by focus categories — see [features.md](features.md) § Unfinished task rollover.
- `findLastActiveDay(fallback)` → `{ day, gapDays, idleDays }` — app.js binding over `findLastActiveDay(history, today, fallback)` in `js/core/day.js`. Walks history backwards for the most recent day passing `dayHasWork()`. **The day-transition modal must use this, not the raw stored state:** an idle day still gets saved and archived, so `_prevDayForModal` alone would summarise a blank day after any skipped stretch. Both the boot path and `checkForNewDay()` route through it.

**Rendering:** `renderGoals()` (`js/ui/tasks.js`) iterates `getActiveGoals()`, passing both `realIndex` (state array position) and display number.

**Background blobs** (motion and painting in `js/ui/blobs.js`, colour choice in `js/core/blob-colors.js`; performance-critical, see [design-system.md](design-system.md) § Depth & Glass):
- **Markup** is `.blob-layer > .blob-drift > .blob`. JS owns the wrapper's `transform`; CSS swirl keyframes own the inner blob's. Splitting them keeps `filter: blur(60px)` **static**, so it rasterizes once instead of every frame, and lets drift and swirl compose with no handoff maths. At module load the blobs' CSS animations are stripped (`animation: none`), so all resting motion is JS.
- **Motion model.** Each blob carries a position `(px, py)` and size `(w, h)` in viewport fractions, a heading `angle`, and a constant `speed` (0.0004 × `_STEP_SCALE` per step). Start positions, headings and oscillation phases are random per page load. Every step, `_driftStep(s)` turns the heading by `turnAmp · sin(2π · frame / turnPeriod)`, a per-blob oscillating turn rate (periods 380 / 520 / 290 steps at 60fps-equivalent), so each blob traces arcs that curve one way and then the other instead of spiralling inward. Within 3% of an edge a quadratic repulsion steers the heading away; a last-resort clamp reflects the heading if a blob still escapes. It is a wander, not a straight-line bounce.
- **Writing.** `_writeBlob(i)` writes `translate3d(px vw, py vh, 0)` to the zero-size wrapper. Never write `left`/`top` here: they trigger layout and force a full-screen blur re-raster.
- **Loop.** `_driftTick` is a rAF loop that only steps physics every `DRIFT_INTERVAL` (`DRIFT_FPS = 24`). After a stall it catches up by at most 2 steps, so a blob can never teleport. Per-step constants are scaled by `_STEP_SCALE = 60 / DRIFT_FPS` so the motion matches the original 60fps feel; change `DRIFT_FPS` and the scaling follows.
- **Ownership.** `_startDrift()` / `_stopDrift()` are the **only** owners of `_rafId`; the `_rafId !== null` guard in `_startDrift` makes a duplicated (uncancellable) rAF chain impossible. `_startDrift` resets `_lastStep`, so a resume takes exactly one step. Call these, never `_driftTick()` directly.
- **Gates.** Three flags stop the loop: `_driftPaused` (a swirl is playing), `_driftHidden` (`document.hidden` or focus fullscreen open, recomputed by `_refreshDriftGate` on `visibilitychange` and on `DayByDayBlobs.setOccluded()`), `_reduceMotion` (a live `prefers-reduced-motion` media query), and `_off` (Settings → Appearance; `setBlobsOn(on)` also toggles `html.no-blobs` and folds into `_driftHidden`, so a hidden layer never animates). Pulses are skipped when `_off`.
- **Swirls.** `pulseBlobEvent(type)` pauses the drift, sets `data-swirl` on the target blobs and clears it after the animation: `'add'` (all three, 1.4s; goal and quick-win adds), `'distraction'` (the `add` swirl on blob 3 only), `'complete'` (all three, 2.2s; a goal reaching 100%). Swirl keyframes end at `translate(0,0)` on the inner blob, so the wrapper's drift position is untouched and the loop simply resumes. A new pulse cancels a pending one; under reduced motion pulses are skipped.
- **Occlusion.** `DayByDayBlobs.setOccluded(bool)` (exported from `js/ui/blobs.js`) is called from app.js's body `MutationObserver` when a `.focus-fullscreen-overlay` is added/removed, covering every `overlay.remove()` path without touching them.
- **Colours.** `applyBlobColors()` asks the source app.js injects via `configureColorSource()` for `{ focusIds, categories, activeCats, getCategoryById, today }` and repaints `--blob1-color` … `--blob3-color` only when the key (sorted focus ids, or today's date when nothing is focused) changes. `getBlobColors()` in core takes today's focus areas first and pads with a date-seeded `dailyShuffle` of the other active areas (with nothing focused it leaves out grey General, as long as three other areas remain); alpha comes from `blobAlpha()`, which raises opacity for dark colours and lowers it for greys, clamped to 0.30–0.55.

**Progress rings:** SVG, `stroke-dasharray: 213.63`. Four rings: progress (green), goal hours (mint, max 8h), distraction (rose, max 4h), quick wins (orange, max 4h). The caps and fractions are in `js/core/summary.js` (`ringFractions`); painting them is `renderSummary()` in `js/ui/summary.js`, which also holds `RING_CIRCUMFERENCE = 2π × 34`.

**Focus session records** (`js/ui/focus-mode.js`; `state.focusSessions[]`, mirrored to `store.sessions`): `{ timestamp, goalName, goalIndex, category, totalMins, focusPct, focusMins, distractMins, goalHoursAdded, isWin, ultraFocus, intention, entryTag, entryNote, midNotes[], exitTag, exitNote }`. `quick` and `doneId` (since 2026-12-28) mark a session outside the Top 5: `goalIndex` is -1 and its hours are on the Done today entry with that `ledgerId`; the crash snapshot carries `quick` too, so it's never matched to a task by name. `goalHoursAdded` (since 2026-11) is what the goal actually gained after the cap; deleting a session hands it back and is undoable. `ultraFocus` is true once an hour of the session was confirmed by checkpoints, or the user chose "keep counting" after an hour-plus idle stretch; `confirmedMins` (since 2026-11) is the start-to-last-checkpoint time, recorded for reference (the logged time is still the session × focus %); the idle dialog can also override `totalMins` (custom hours) or advance `sessionStartTime` (trim). `midNotes` entries are `{ text, at }` (epoch ms) — records saved before timestamps hold plain strings, and all renderers tolerate both. In-progress sessions snapshot to `daybyday_focus_session` (`persistSnapshot`/`clearSnapshot` in `openFullFocusMode`), including `lastCheckpoint` (saved within 10s of each action; older snapshots fall back to `savedAt`); `checkForCrashedFocusSession()` at boot offers Resume / Wrap up / Discard for same-day snapshots and drops stale ones.

## index.html structure

- `<body>` opens with `#blob-layer`, holding the three `.blob-drift > .blob` pairs, before `#app`
- `#app` → `<aside id="life-sidebar">` + `<div id="main-content">`
- Sidebar is `position: fixed` — not in the grid
- `#main-content` padding-left: `calc(var(--sidebar-rail-w) + 40px)` → `calc(var(--sidebar-w) + 40px)` when `.sidebar-open`. Sidebar geometry lives in three `:root` vars — `--sidebar-w` (372px), `--sidebar-rail-w` (52px), and `--sidebar-panel-w` (derived) — so the panel and this offset follow the one width instead of being three magic numbers edited in lockstep.
- Two-column CSS Grid inside `#main-content`: `col-left`, `col-right`
- Cards have `data-card-id` + `draggable-card` for reordering
- Scripts: a single `<script type="module" src="app.js">` (auto-deferred, runs after parse). Everything else is imported from it.
- **No carryover banner** (removed 2026-11). The day-transition modal is the only UI that consumes `_carryover`. If leftovers are pending at boot with no new day to announce (the tab crossed midnight, which saves the new day at once, then the page reloaded before the modal was answered), `settlePendingCarryover()` in app.js reopens the modal for the most recent archived day; if there were none, it rescues to the backlog rather than leave leftovers pending.
