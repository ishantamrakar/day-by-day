# Data Model

→ [CLAUDE.md](../CLAUDE.md) | [architecture.md](architecture.md)

The app stores all data **client-side in localStorage** — there is no database yet. Phase 3 reorganized that data into one normalized **store** whose shape maps cleanly to a relational database, so a future backend port (product roadmap Phase 4: sync + accounts) is a translation, not a redesign.

## The unified store (`daybyday_store`)

```js
store = {
  version: 2,
  entities:   { [id]: Entity },        // every task-like thing, keyed by id
  days:       { [YYYY-MM-DD]: [id] },  // ordered membership per day
  backlogIds: [id],                    // the day-less backlog queue (ordered)
  categories: [ Category ],            // shared with the module categories array
  sessions:   [ Session ],             // focus sessions (append-style log)
  journal:    { [date]: { successes:[], failures:[] } },
  history:    [ archived day snapshot ],   // legacy backup, kept verbatim
  layout?:    [...]                    // card column order
}
```

### Entity
One shape for all task-like things, discriminated by `type`:

```js
{
  id, type: 'goal' | 'distraction' | 'quickDone' | 'backlog',
  name, category /* category id, resolved live */, hours,
  progress?, repeatable?, prevHours?, fromBacklog?,
  ledgerId? /* since 2026-12-10: its entries in the hours record */,
  createdAt, updatedAt, completedAt?
}
```
- `goal`: uses `progress`, `repeatable`, optional `prevHours`/`fromBacklog`/`completedAt`.
- `distraction` / `quickDone`: `name`, `category`, `hours`. A `quickDone` made by a focus session outside the Top 5 has `fromFocus: true` (since 2026-12-28): it goes when its last session is deleted and no time is left. One the user logged never does.
- `backlog`: `name`, `category`, `repeatable`, `progress`, optional `prevHours` (no day membership — tracked by `backlogIds`). `hours` is carried generically for every entity type; `progress` and `prevHours` are persisted so a demoted or rescued goal keeps its bar and its "Xh prev" history.

### Session
```js
{
  id? /* since 2026-12-10: ties it to its hours-record entries (sessionId) */,
  timestamp, goalName /* snapshot */, goalIndex, category /* id, resolved live */,
  totalMins, focusPct, focusMins, distractMins, isWin,
  goalHoursAdded? /* since 2026-11: what the goal actually gained */,
  shares? /* since 2026-11, only when time was shared: [{ goalName, category, pct, hoursAdded }], main task first */,
  confirmedMins? /* since 2026-11: start → last checkpoint */, unattended? /* closed automatically overnight */,
  quick?, doneId? /* since 2026-12-28: not on a Top 5 task, see below */,
  intention?, entryTag?, entryNote?, midNotes[], exitTag?, exitNote?
}
```
- `quick: true` is a session on something **outside the Top 5**. `goalIndex` is -1, `goalName` the name it was given (its area's, if none), and its hours are on the Done today entry whose `ledgerId` is `doneId` (absent when nothing was focused). Never look its task up by name: a Top 5 task may have the same one. With `shares`, only the first share is the entry's; the rest are Top 5 tasks.
- `goalHoursAdded` is the goal's real gain after the 24h/day cap, so deleting the session can hand back exactly that (`sessionHoursOnGoal` in `js/core/journal.js`). Older records lack it and fall back to `focusMins / 60`.
- `shares` is present only when the session's time was **shared** across tasks. Each entry records its percent and the hours it actually added (after the cap) to that task, credited to that task's own life area. Percents total 100, and the hours total exactly the session's focused hours (`splitHours` in `js/core/shared-time.js`). Deleting the session hands every share back (`sessionReturns` in `js/core/journal.js`). `goalHoursAdded` still equals the main task's share.
- `confirmedMins` is the time the session's **checkpoints** confirm (`js/core/checkpoints.js`): start to the last click, key press or scroll. On live sessions it's for reference; the logged time is still the session × focus %. On `unattended` records (closed automatically overnight) it *is* the logged time: the session is counted up to its last checkpoint. `unattended` records without it come from snapshots before checkpoints and hold a capped 1h estimate.
- `category` is stored as an **id only**; the icon/color/name are resolved live at render via `getCategoryById`, so renaming or recoloring a category reflects in past journal entries.
- `goalName` is a deliberate **snapshot** — a session is an audit-log row, and the goal may later be renamed or deleted.

### Category
```js
{ id, name, icon, emoji?, color, totalHours, vision? }
```

`icon` is a Phosphor name from `AREA_ICONS` (`js/core/area-icons.js`; 2026-12-15, the app shows no emoji).
Areas saved before then have only `emoji`: `loadCategories` gives each the icon its emoji maps to
(`iconForEmoji`; an unknown one gets `circle`) **before** merging over the defaults, so a default area whose emoji
the user changed keeps theirs, and the next save stores it. `emoji` is never removed, so an older app version
reading the same data still has something to show; nothing reads it except that conversion.
`totalHours` is a running total, changed only through the hours door (below) and checked against the hours record: since 2026-12-10 it equals the sum of the record's entries for that area, so it is rebuildable from them. Under sync it stays a cached sum of hour-delta commands (see [sync.md](sync.md) § Conflict rules).

### Archived day (`daybyday_history` entry)
```js
{
  date, goals, quickDone, distractions, successes, failures, focusSessions,
  focusIntentions? /* since 2026-12-11, only when set: { [catId]: hours } */,
  journalAt?       /* since 2026-12-11, only when set: [ms] */,
  focusCategoryIds? /* since 2026-12-22, only when set: the day's focus areas (intentions) */
}
```
Written once by `archiveDay` (`js/core/state.js`) and never edited (past hours change through the hours record,
below). Optional fields are left out when empty, so an older version reading the archive sees the shape it knows.
`focusCategoryIds` is kept as a record of what the day set out to. The garden used it until 2026-12-28; now any hours
grow an area's plants, so nothing reads it yet.

### Garden: derived, then the choices applied
`computeGarden(input, choices)` (`js/core/garden.js`) works in two layers (maintainer, 2026-12-16):

1. **Derived.** What grows comes from the archive, today's state, the hours record and the categories. Nothing about
   growth is saved, backups and sync already carry its inputs, and a correction to past hours re-grows it. Per-area
   hours per day come from `dayRecord` (corrections applied, distractions counted).
2. **Applied.** What the user chose (convert, clear, replant, place) is the one thing stored, as an append-only log in
   `daybyday_garden` (below). It is replayed day by day on top of the growth: each action on its `on` day, after that
   day's growing and before its neglect, in log order. An action that no longer fits (a plant gone, too few points, a
   stale id after a correction re-grew the plot) is skipped and listed in `skipped`, never thrown. The points balance
   is derived from the log and stored nowhere.

The replay sees the areas as they are now, so archiving or deleting one later must not undo what was done in it: a
deleted area has no plot, but it still grows and replays, and its points and collected plants stay (2026-12-22).

The rules are `GARDEN_RULES`, versioned: changing one re-derives everyone's past, so bump `version` and keep the old
numbers for gardens already grown if that matters. Grid and footprints are `GRID`.

```js
{
  rulesVersion,
  points: { earned, spent, balance },
  plots: [{ areaId, archived, lastTendedDay, daysUntended,
            plants: [{ id, areaId, species, rarity, size, status /* healthy | wilting | withered */, points,
                       heritage, replanted, plantedOn, grownFrom, grownTo, hours, days, spanDays, facts,
                       pos: { x, y } | null /* null: the plot is full; it takes the next spot that frees */ }],
            seedlings: [{ id, areaId, species, seedling: true, size: 'small', plantedOn, pos,
                          hours, needHours, days, needDays, spanDays, needSpanDays }],
            // One each, all fed by the same hours; null for an archived area with nothing growing.
            nursery: { small, shrub, tree /* each { hours, needHours, days, needDays, spanDays, needSpanDays,
                                                    startedOn, leaning (null: too early to say) } */ } | null }],
  collection: [{ species, name, rarity, size, found, count, alive, lost, converted, lostOn,
                 plants: [{ id, areaId, plantedOn, lostOn, converted, convertedOn, points? }] }],
  skipped: [{ index /* in the log */, type, reason }],
}
```

Plant ids: `<areaId>#heritage`, `<areaId>#<size><n>` (the n-th of that size the area grew, lost and converted ones
included), `<areaId>#replant<i>` (i = the replant action's index in the log). `pos` is in the plot's unit disc seen
from above: x across, y depth (−1 back, +1 front). `layoutPlot(plot)` gives plants and seedlings back to front, for a
front view.

### Garden choices (`daybyday_garden`)
```js
{ v: 1, startedOn: 'YYYY-MM-DD', // the day the garden began; written once, the first time a version with a garden opens
  actions: [
  { type: 'convert', plantId, on: 'YYYY-MM-DD', at: ISO }, // → points; it leaves the plot, stays in the collection
  { type: 'clear',   areaId, plants: [ids], on, at },      // converts the plants named: those that stood there then
  { type: 'replant', areaId, species, on, at },            // a seedling of a species lost before, for points
  { type: 'place',   plantId, x, y, on, at },              // snapped to the grid; refused outside or overlapping
] }
```
A day's growth is replayed before its choices, but a plant may finish after a choice made that same day. Such a newcomer
gives way (2026-12-26): it moves off a place chosen that day, and isn't traded by that day's clearing.

Append-only: an action is never edited or removed, so its index is a stable id (the replanted seedling's). `on`
decides when it applies, never earlier than the action before it; `at` is informational. The UI asks `canConvert` /
`canReplant` / `placeOk` before appending, the same checks the replay uses, so the two can't disagree. `readChoices`
turns anything unreadable into an empty log; a log with a newer `v` is not applied (each action skipped as
`version`). Its own independent key (2026-12-16), allowed in the G2 window: the store's format doesn't change.

## Hours record (`daybyday_ledger`)

The maintainer's rule (2026-12-10): **no tracked time is ever lost or changed without a record.** Every change to an item's `hours` or an area's `totalHours` goes through one door, `logHours()` in `app.js` (and its helpers `addHours` / `removeTime` / `moveHours`), which in one call changes the item, changes its area's total and appends an entry here. Rules and sums: `js/core/ledger.js`. `scripts/check-hours.mjs` fails the build on an hours assignment anywhere else.

An append-only array of entries, under its own key (not inside the store: it only grows, and an absent key is how boot knows to write the opening balance):

```js
{
  id,               // genId()
  at,               // ms, when it was written
  day,              // YYYY-MM-DD the hours belong to (a retired session: the day it began)
  kind,             // 'task' | 'quick' | 'distraction' | 'area' (an area's opening balance)
  entity,           // the item's ledgerId (null for 'area')
  name,             // snapshot of the item's name
  category,         // the area id that took (or gave) the hours
  delta100,         // whole hundredths of an hour; negative takes away. Integers, so sums never drift
  source,           // see below
  sessionId?,       // the focus session it came from (Session.id)
  note?,
  startedAt?, endedAt?, // ms: when hand-added time happened (2026-12-26; on 'hand', 'past' and 'placed' entries)
  about?,           // true: nobody confirmed that; the app placed it at the latest free moment
  of?,              // on a 'delete' and its 'undo': the one added entry it takes away / puts back; on a 'placed': the one it says when
  noArea?,          // true: changes the item only (an item's opening balance)
  noItem?,          // true: changes the area only (an area's opening balance; hours following an item to another area)
}
```

`source`: `timer` (focus-session wrap-up, incl. shared-time shares and the distraction share), `hand` (added in the Add time or finished-task window), `edit` (an hours pill typed over, until 2026-12-26), `auto-closed` (a session retired on its own day, `js/core/sessions.js`), `delete` (task / quick win / distraction / focus session deleted), `undo`, `move` (an item filed under another area), `opening` (first run with the record), `example` (the tour's example tasks; sandbox only), `correction` (a past day's hours corrected in History, with the user's reason in `note`), `review` (an auto-closed session looked at and kept: `delta100: 0`, `sessionId`), `past` (something done on a past day, added in History afterwards), `placed` (when an `about` time really happened: `delta100: 0`, `of`, `noArea`).

**When hand-added time happened** (`js/core/hand-times.js`, 2026-12-26). `delta100` stays the only amount: the times never
feed a total. `handSpans(ledger, date)` replays a day's entries into its blocks, `itemTimes(ledger, entity)` one item's into
what its hours are made of (they add up to them): a removal with `of` takes that entry, any other comes off the newest
first, a delete takes an item's blocks and its undo brings them back, a change of area takes them along. Entries from
before, and hours typed on a pill, have no times. The fields are optional, so older versions read the record unchanged.
An `about` time dragged to when it was (2026-12-28) gets a `placed` entry with the new `startedAt` / `endedAt`; the latest
one holds, and undoing it writes another with the old times and `about`.

**Work added to a past day** (maintainer, 2026-12-28; `js/core/additions.js`). An addition is one `past` entry on that
`day`, kind `quick`, whose `entity` is an item of its own that exists nowhere else: the archive isn't edited, and a day the
app was never opened gets no archive record. `dayRecord` lists it as a Done Today item (`added`: the entry's id), and
`recordedDays(history, today, ledger)` counts its day. It can be corrected like any item of a past day; taking it away
writes a `delete` with `of` for its hours as they are by then, corrections included, and `undo` puts them back. No reason
is asked (a correction still asks). Added on today, it's an ordinary quick win or time on a task (`hand`).

**Past days change only here** (maintainer, 2026-12-10, H4b). The archive (`daybyday_history`) is never edited. A correction (`correctPastHours` in app.js, from History → Day's "Correct hours" window or a session's "Correct it") is an entry on that `day`, flagged `noItem`: it changes the area total, never the frozen archived item or a live item that shares its `ledgerId`. `entity` is the item's `ledgerId`, or null for items archived before the record (then `kind` + `name` name it). A session's correction also carries its `sessionId` (the session's `id`, or `t<timestamp>` for records without one). History reads them back (`dayAdjustments` in `js/core/history.js`) and shows only the corrected numbers; the original and the reason stay here. A correction keeps an item within 0–24h and an area at or above zero (`correctionPlan`). Today is never corrected: it's edited directly.

**`ledgerId`.** Each item whose hours the record tracks carries a `ledgerId` (on the view and on its entity). Not its `_eid`: that changes every time a task crosses between Top 5 and the backlog (a new entity each way), while its hours travel with it. `goalToBacklogItem` / `backlogItemToGoal` (`js/core/backlog.js`) copy it, so shelving and promoting write nothing and still reconcile. Minted lazily by the door; an item that never had hours has none. Carried-over goals are new items (hours 0, no ledgerId); their earlier hours are in `prevHours` and already in the area totals.

### Invariants (`reconcile()`, checked after every regression suite)

- **(a) Areas.** Every category's `totalHours` == the sum of its entries without `noArea`, and is never negative. (The old clamp at zero is gone: it hid a total going negative.)
- **(b) Live items.** Every live item — today's goals, quick wins and distractions, and every backlog item — has `hours` == the sum of its entries (by `ledgerId`) without `noItem`, over **all** days: a task shelved yesterday with 2h and promoted today still holds those 2h.
- **(c) Identity.** An item with hours has a `ledgerId`, and no two live items share one.

Archived days (`daybyday_history`) are not checked item by item: they're frozen, and their hours are already counted in (a). A session retired onto an archived day writes its entry with that `day` and that day's goal's `ledgerId`. Moving to and from the backlog, and the day's carryover (goal hours reset to 0, `prevHours +=`), create and destroy no hours, so they write nothing. "Reset day" and deleting a backlog item also write nothing: the area keeps the hours, as before.

**Opening balance.** A boot with no `daybyday_ledger` (the first run of this version, or a restored backup from before it) writes one `opening` entry per area for its current total (`noItem`) and one per live item with hours (`noArea`, since the area totals already include them). From then on everything reconciles; what came before is taken as given.

**Growth.** Entries are small (~200 bytes) and only appended: a heavy user writes a few thousand a year. Like history, if size ever matters, move old entries to bigger storage rather than trimming them.

## Store ⇄ view adapter (js/core/store.js)

The functions below take the store explicitly; app.js keeps same-named bindings that supply its live `store` / `state` / `backlog`.

The store is the **source of truth**; `state.goals` / `state.distractions` / `state.quickDone` / `backlog` / `state.focusSessions` are **live views** over it so the existing rendering/undo/drag code is untouched. Each view object carries its entity id as `_eid`.

- `migrateToStore()` — builds the store from legacy keys at boot; idempotent; keeps legacy keys as a one-version backup.
- `hydrateDayType(day, type)` / `hydrateBacklogFromStore()` / `hydrateSessionsFromStore()` — build views from the store.
- `syncDayToStore(day)` / `syncBacklogToStore()` / `syncSessionsToStore()` — reconcile views back into the store (update by `_eid`, mint new, drop removed). Called from `saveState()` / `saveBacklog()`.

## Backup format (Settings → Data)

Export writes every `daybyday_*` localStorage key **verbatim** into one JSON file:

```js
{ app: 'day-by-day', formatVersion: 1, appVersion, exportedAt, keys: { 'daybyday_store': '…', … } }
```

Import validates `app` + presence of `daybyday_store`/`daybyday_data`, clears all existing `daybyday_*` keys, writes the backup's keys, and reloads. Byte-for-byte round trip — schema-agnostic by design, so old backups keep working across store versions (the store's own `migrateToStore` handles any upgrade on next boot).

Device settings travel too: `daybyday_place` (the Garden's city, 2026-12-16) is restored like any key, and is simply set aside on a device in another time zone (`resolvePlace`, js/core/places.js), so a restored backup can't put the wrong sky over someone's garden.

## Legacy keys (still written as backup)

`daybyday_data`, `daybyday_backlog`, `daybyday_categories`, `daybyday_history` are still written on every save, so the migration is reversible for one version. They can be retired once the store has proven stable.

## Future database schema (not built — design target)

> Since 2026-12-02 the planned source of truth on a server is a **command log** ([sync.md](sync.md)). The tables below remain useful as a read model built from it.

When a backend arrives, the store maps to these tables, all scoped by `user_id`:

| Table | Columns (sketch) |
|-------|------------------|
| `users` | `id`, … |
| `categories` | `id`, `user_id`, `name`, `icon`, `color`, `total_hours`, `vision` (no `emoji`: convert on the way in) |
| `entities` | `id`, `user_id`, `type`, `name`, `category_id` → categories, `hours`, `progress`, `repeatable`, `prev_hours`, `from_backlog`, `created_at`, `updated_at`, `completed_at` |
| `day_entities` | `user_id`, `date`, `entity_id` → entities, `position` (ordered membership; backlog rows use a null/`'backlog'` date or a separate `backlog_items` table) |
| `sessions` | `id`, `user_id`, `entity_id?`, `goal_name`, `category_id` → categories, `total_mins`, `focus_pct`, `focus_mins`, `distract_mins`, `is_win`, `intention`, `entry_tag`, `entry_note`, `mid_notes` (json), `exit_tag`, `exit_note`, `created_at` |
| `journal_entries` | `id`, `user_id`, `date`, `kind` (`success`/`failure`), `text` |

Notes for the intelligence system: `entities` + `day_entities` give per-day effort by category over time; `sessions` give focus quality and the user's own reflections (`intention`, tags, notes) — the richest signal for nudges. Resolve category metadata via `category_id` (never snapshot it), exactly as the client does now.
