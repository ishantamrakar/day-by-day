# Features

→ [CLAUDE.md](../CLAUDE.md) | [architecture.md](architecture.md) | [drag-drop.md](drag-drop.md)

## Implemented (v0.9)

- Live clock — synced to system minute boundary, no seconds
- **Top 5 goals** — hour logging, progress slider, rank badges (#1–#5), intra-list drag reorder
- **Goal completion** — slider hits 100% → `.task-completing` animation → moves to Done Today. The re-render that removes it waits for any drag or inline edit in progress to finish (see drag-drop.md § The completion window)
- **Done today** — two groups (finished Top 5 goals, then quick wins; no group headers since 2026-12-16, the rows' looks tell them apart), top 3 visible, `+ N more` toggle, entrance animation on newest item (`js/ui/done-today.js`)
- **Quick wins** — ad-hoc completed tasks with optional hours; hours badge is inline-editable; clickable category pill assigns/changes the life area (reuses the shared `createCategoryPill` picker)
- **5 Distractions** — hour logging, drag reorder
- **Progress card** (titled "Progress") — 4 SVG rings, no per-goal bars under them (2026-12-16): avg progress (green), goal hours (mint), distraction hours (rose), quick wins hours (orange). Painted by `js/ui/summary.js`; totals, average and fill fractions come from `js/core/summary.js`
- **Journal** — wins + lessons, mood/sentiment tracking, and today's focus sessions as collapsed pills with an expandable detail panel (`js/ui/journal.js`)
- **Backlog** — unlimited items. **Adding:** Enter in the card's input and the card's **+** both open the task modal (name, life area, repeatable), pre-filled with anything already typed, the same modal Top 5's + uses, titled "Add to Backlog" (`openAddToBacklogModal` in `js/ui/backlog.js`, shared with focus mode); promote (→ Top 5) / demote (→ backlog); `fromBacklog: true` flag on promoted goals. **Hours and progress survive the round trip** — shelve a part-done task and resume exactly where you left off. All four demote paths (Backlog button, cross-card drag, `rescueCarryoverToBacklog`) and all three promote paths (Promote button, backlog-card drag, sidebar drag) carry `hours` + `progress` + `prevHours` (earlier days' hours, the goal's "Xh prev" badge); backlog entities persist `progress` and `prevHours` in the store. Every promote/demote copy is built by `goalToBacklogItem` / `backlogItemToGoal` in `js/core/backlog.js`, so no route can drop a field. Category totals are unaffected — they accumulate on hours-editor deltas only, so a round trip can't double-count. The card shows items in today's focus categories (`state.focusCategoryIds`) **plus everything in General**; with no focus set it shows all. General is the backlog's inbox — newly typed items are stamped `category: 'general'` and are never hidden by the focus filter, so a task can't vanish the moment it's entered. File it into a life area via the category picker whenever you like. Hidden items stay reachable via the sidebar category expansions (no note counts them, 2026-12-16; with nothing to show the card folds to its slim row) (`isBacklogItemVisible` / `backlogVisibleSlotToIndex` in `js/core/backlog.js` decide visibility and map visible drop slots back to array indices; `app.js` keeps thin wrappers bound to the live state)
- **Day carryover** — archives every day for good (tasks, Done Today, distractions, journal, sessions); incomplete goals carried forward
- **A quieter Today** (maintainer, 2026-12-16; proposal "B" of three mock-ups, keeping the Progress card) — fewer words: no quote/nudge banner (the feature is gone: `js/ui/nudges.js`, `js/core/nudges.js`, the "All 5 goals set" line), no tagline, no card subtitles, no green encouragement card, no "Progress" word on each task, no per-goal bars in Progress, no backlog "N more" note, no sidebar helper sentences or "1 active · 1 backlog" counts. Short titles: Top 5, Done today, Progress, This week, Journal (5 to Avoid and Backlog unchanged).
  - **Folding cards** (`js/ui/card-fold.js`): every card folds to one slim row: its icon, its title, what's inside in a few words ("2 left") and a caret. 5 to Avoid, Journal, Backlog and This week (a week with no hours or tasks done) fold by themselves while empty; any card, Top 5 included, folds by hand with the caret in its corner (maintainer, 2026-12-28). Folded by hand is remembered on this device (`daybyday_folded_cards`) and holds when something is added: only the words change. Folding an empty card that folds by itself isn't remembered, so it opens on its first item. Each card's renderer reports whether it's empty and what's in it (`syncFold(id, empty, words)`). Tapping an empty card's row (a +) opens it at its add row on a computer, or the + sheet's matching choice on a phone (`runChoice` in `js/ui/add-sheet.js`); any other row just opens the card. Folded cards drag like any other, and tasks can be dropped on them.
  - **"+ Lesson"**: an empty Lessons block is a quiet "+ Lesson" button in the open Journal (computers only; phones use the + sheet), which opens the block at its field.
  - **Phones**: an empty Top 5 shows "Tap + to add what matters today" (`#goals-empty-hint`, toggled by `renderGoals`).
  - **One-line Top 5 rows on a computer** (min-width 801px): name, hours, slider and % on one line; the drag handle sits in the row's left padding; the hover buttons (`.task-row-tools`: Backlog, delete) float on the gap above the row on hover or focus, clear of both rows' controls whatever the names' length (2026-12-25), and never take room (in the row they took ~160px of a ~400px column, more than the name had). A long name wraps beside the controls. Phones keep two lines.
- **Undo** — Cmd/Ctrl+Z for goals, distractions, journal (wins/lessons and focus sessions), backlog, quick wins, and **demoting a goal** to the backlog (button or drag): the goal returns to its old Top 5 position and the backlog copy is removed. Skipped if that copy is gone or Top 5 is full
- **Inline editing** — all text items editable in place (Enter saves, Escape cancels)
- **Modal lock** — while any modal is open the page behind it is inert: no scroll, no clicks, no Cmd+Z (see [design-system.md](design-system.md) § Modals for the rules new modals must follow)
- **Drag & drop** — card reorder + task row reorder + cross-card goal↔backlog (see [drag-drop.md](drag-drop.md))
- **Responsive** — two equal columns on a computer, one on a phone (800px) and whenever the page is too narrow for
  two (under 760px of page width, a container query: a smaller display, a narrow window, the life areas panel open).
  The columns are `minmax(0, 1fr)`, never `1fr`: a `1fr` column can't shrink below its content, so after a display
  switch one stayed wider (maintainer, 2026-12-14).
- **Ambient background blobs** — three blurred colour fields drift slowly behind the cards in wandering arcs (`js/ui/blobs.js`). They wear today's focus areas' colours, padded by a date-seeded shuffle of the other active areas so the palette holds steady for the day (`js/core/blob-colors.js`). Adding a goal or quick win plays a short swirl on all three, adding a distraction swirls only the third, and completing a goal plays a longer convergent swirl. Motion stops while the tab is hidden or a focus session is fullscreen, and entirely under `prefers-reduced-motion` (the shapes stay, still). **Settings → Appearance → Background shapes** turns them off for a plain background (2026-12-09): the layer is hidden (`html.no-blobs`), the drift loop and swirls stop, and the choice is kept in `daybyday_background` (`'plain'`; absent = on). The tour always shows them (its sandbox has no such key). See [design-system.md](design-system.md) § Depth & Glass for the performance rules
- **Dark mode** (2026-12-12; palette chosen by the maintainer from mock-ups: "Evergreen night, green halved", a
  near-neutral charcoal with a hint of green; green only where it means something). Settings → Appearance → Theme:
  **System** (default: follows the device, live as it switches), **Light**, **Dark**, kept in `daybyday_theme`. The
  theme is on `<html data-theme="dark">`, set by a small script in index.html's `<head>` before first paint, so a dark
  device never flashes light; `js/ui/theme.js` takes over at boot. Colours: style.css § Dark theme, only token
  overrides plus a few component touches (design-system.md § Dark theme). Focus mode and the undo toast keep their
  night colours in both themes; life-area colours are content and never change. The background shapes are dimmed.
- **Life Areas (Categories)** — 5 defaults + unlimited custom; all-time hours per category. **Distraction hours count too:** editing a distraction's hours adds the change to its area's `totalHours`, the same as goal time. This is deliberate (maintainer decision, 2026-11), not a leak: an area's total is all the time that went into that part of life, not only the focused part. Since 2026-12-10 it holds everywhere: a focus session's unfocused share counts toward the distraction's area too, and deleting a distraction takes its hours back out (undo puts them back). **Every change of hours is recorded** (§ Hours record below)
- **Archive a life area** — "Archive this area" at the bottom of an expanded sidebar card sets `archived: true` (never deletes): the area disappears from the rail, cards, every picker (`activeCategories()` helper), blob colors, and today's focus, while `totalHours` and all history keep resolving via `getCategoryById`. A muted "Archived" section at the panel bottom lists archived areas with their hours and a one-click Restore. `general` is the fallback category and can't be archived
- **Area icons** (maintainer, 2026-12-15: no emojis) — every area wears a Phosphor icon in its own colour, picked from 48 in the New area window and the pencil's inline edit (picking one suggests its colour). Areas from before keep their look: each old emoji maps to the nearest icon on load (`js/core/area-icons.js`; an unknown one gets a circle until picked), and the emoji stays in the data for older versions. Guarded by `scripts/test-area-icons.mjs`
- **Delete a life area** — trash icon on an Archived row (archive first = cooling-off), behind an inline confirm. Deletion is a **tombstone** (`deleted: true`, never removed from the array): past sessions/journal/history keep resolving the real name/icon/color via `getCategoryById`, and the `DEFAULT_CATEGORIES` merge in `loadCategories()` can't resurrect it. Only live references move to General — backlog items (else unreachable) and today's *active* goals (future logging must not flow into a deleted area); completed items and all past records stay untouched. Deleted areas free their color for reuse; archived ones keep holding theirs
- **Repeatable tasks** — flagged goals/backlog items carry forward automatically; ↻ badge in log row
- **Sidebar** — fixed left rail (52px) + expandable panel (320px, total width 372px); category cards with hours bar, task counts, inline edit
- **Today's focus editor** — pencil button on the sidebar's "Today's focus" section header (header always renders; with no focus set, every area follows it and the pencil is the way in) opens a picker (`openEditFocusModal`, same chips + up-to-3 rule as the day-transition modal). Covers a skipped day-start modal or a mid-day change of plan; saving updates `state.focusCategoryIds`, the backlog card filter, sidebar focus split, and blob colors. Zero selected = no filter
- **Day Transition Modal** — shown on new day: yesterday summary, category insights, focus area picker (max 3), repeatable task checklist
- **Start focus** (maintainer, 2026-12-27: nobody found it) — a play button in front of every Top 5 task, where its number
  was; filled on the first, faint on the rest. Always visible, on phones too, and straight into the session's first
  question. Also in the + sheet, the ⋯ menu and the Add time window ("Doing it now?"). In front rather than at the end,
  where it took the name's room. In a narrow column a row's controls drop to a second line.
- **Focus on anything** (maintainer, 2026-12-28; `js/ui/focus-anything.js`): the + sheet's Start focus offers the unfinished Top 5
  tasks, then "Something else…" (straight there with none); on a computer in a panel beside the +, on a phone as a bottom sheet. Pick a life area (today's focus first, none picked beforehand), name it if
  you like, Start; without a name it's called after the area. The session is like any other (checkpoints, shared time, crash recovery,
  midnight), but on Save its hours go to a **Done today** entry, never the Top 5; the same name and area that day adds to one entry.
  Nothing focused makes no entry. Deleting the session takes its hours back out, and the entry too if only sessions made it and no time
  is left; undo restores both. It's never matched to a Top 5 task by name (`quick`, `doneId`: data-model.md § Session).
- **Add time** (2026-12-26; the window: `js/ui/add-time.js`, the picker: `js/ui/time-picker.js`) — the one way time is
  entered by hand (maintainer). It replaced typed boxes on rows, a ring and an hours field. Tapping the hours on a Top 5
  task, a 5 to Avoid item or anything in Done today opens it; "Log completed task" has the same picker in its own window.
  - **How long:** a chip (10m to 2h) sets the amount, never adds to it; − and + go to the next 5 minutes; 24h at most on an
    item. Nothing reaches the task until Add: dismissing (×, Escape, the backdrop) adds nothing.
  - **Nothing picked yet:** "Doing it now? Start focus" sits where the strip goes, so nothing moves when a time is picked.
  - **What it has already** ("1h 30m so far", Change): each time added, with a remove button and Undo in place (Cmd+Z and
    the toast too). Hours are never typed over: a wrong one is removed and added again. Focus sessions are listed but
    deleted in the journal.
  - Not part of it: a focus session's wrap-up, and "Correct hours" on past days (it asks for a reason).
- **When it happened** (2026-12-26; `js/ui/day-strip.js`, rules in `js/core/hand-times.js`) — under the chips: a strip of
  today with its sessions and hand-added time on it, and the time being added as a block. Drag its middle to move
  it, or the grip at either end to make it longer or shorter in 5-minute steps (2026-12-28; the amount follows, the times show above
  the strip meanwhile); press elsewhere on the strip and it goes there. Arrow keys work on the block and on each grip (Shift on the
  block for length). It never overlaps, or goes past now.
  - **Nothing has to be answered** (maintainer): left alone it sits at the latest free moment and saves as "about". Moving
    it, "Just now" or "That's right" makes it exact; "Not sure when" goes back. "About" is a guess by the app, so it
    must never count as how someone works. No room that long: it saves without a time.
  - The strip shows at least six hours; a block taken to its start brings three more.
- **Focus Mode** — per-goal fullscreen session (`openFullFocusMode` in `js/ui/focus-mode.js`): intention → mind check-in → ambient screen ("Working on more than one thing?" lets you bring in other Top 5 tasks; notes with no length limit, the box growing as you write and the session's list scrolling without scrollbars; wall clock; focus tools, sized to fit the column without scrolling: a wisdom line, box breathing and 5-4-3-2-1 grounding as two compact side-by-side tiles, "Working on more than one thing?", and **"Remembered something?"**, which opens the task modal over the session (dark, in the session's colour) to park an unrelated task in the backlog without leaving focus; the card briefly confirms the task by name) → exit reflection (with **shared time**: "Did you work on anything else?" lets you pick other active Top 5 tasks and split the focused time by percent, each shown as hours; every task and its own life area is credited its share, and the journal keeps one entry, "Essay + 2 tasks", with the split in its details) where a focus-% slider splits wall-clock time into goal hours vs distraction hours (the unfocused share is always logged exactly once: to the typed distraction if one was captured, else the first "5 to Avoid" item, else a generic "Drifted time" entry); sessions saved to `state.focusSessions` and shown in the journal. Mid-session notes save on Enter (Shift+Enter for a newline) as timestamped bullets. A running session is snapshotted to localStorage (`daybyday_focus_session`) — if the tab crashes or reloads, a same-day prompt offers to resume it (notes, ultra state, and start time intact), wrap it up on the reflection screen, or discard it
- **A session counts on the day it began** (maintainer, 2026-12-10) — all of it, including the part after midnight. While a session is on screen the day stays open: `checkForNewDay` waits, and runs again the moment the session ends (saved, skipped or discarded), so the session closes through its normal wrap-up (focus %, notes), which says "It's past midnight, so this session counts on Tuesday, the day it began", and only then does the new day and its day-start modal begin. After a reload the next morning, `loadState` keeps the session's day open too (`focusSessionHoldsDay`), and the crash prompt reads "Your session from last night is still open": resume it or wrap it up, counted to the last activity. Why: until 2026-12-10 midnight closed the session silently, counted it only up to 23:59:59 and the last activity, and filed it in history where no screen shows it; the maintainer lost a night's hours from view that way. Splitting at midnight was rejected: the new day has no tasks until its day-start modal is answered, so the after-midnight part would land on nothing. A leftover snapshot with nothing on screen is still filed on its own day (`closeFocusSessionForRollover`, `retireStaleFocusSession` in `js/core/sessions.js`): counted to its last checkpoint, past midnight too, marked `unattended` (a moon icon); snapshots from before checkpoints keep `OVERNIGHT_CREDIT_HOURS` (1h) at most, marked `~`. Session records carry `startedAt` (2026-12-10) for the coming History timeline. Guarded by `scripts/test-midnight-session.mjs` and test-checkpoints case G.
- **Settings** — the gear (rail, phone dock, drawer header) opens a window of its own with pages (maintainer, 2026-12-15; `openSettingsModal` and `PAGES` in `js/ui/settings.js`). A computer: a left panel of pages and the open page on the right, its settings in grouped cards; it reopens on the page last looked at. A phone: the list of pages fills the screen and each page opens over it with a "‹ Settings" back link; rows with buttons put them under their words. Escape closes it, unless What's new is open on top. Pages: **General** (Replay the tour, What's new, and **Garden → Your city**: see below), **Appearance** (theme, background shapes, good-spell glow), **Data & backup** (export = all `daybyday_*` keys verbatim as JSON; import with an in-window confirm showing the backup's date and contents, then reload), **About** (version, where data lives). New app-level options go in a group on their page; settings never scatter elsewhere
- **The garden on Today** (2026-12-23; `js/ui/garden/today-garden.js`) — glass plants across the top of the page, grown
  from the real hours of **today's focus areas** (rules: data-model.md § the garden; only those areas show, unlabelled).
  "The clearing": one grove round a stream of light, lit by the real sun or moon. It replaced the "Day by Day" title: the
  clock is at the left on the open sky, and the name is at the sidebar's foot with the app's mark. Top 5 starts exactly
  where it did on a computer. **On a phone** the garden has an 80px strip of its own above all cards, whatever order
  they're in, with open sky at the left (filling the width was tried and looked worse, 2026-12-23). No focus areas: an empty meadow, so cards never jump.
  - Each area shows its biggest plants, different kinds first, and always one that's growing: a **seed** until its first
    hours, then a **seedling** (`js/ui/garden/showcase.js`). Wilting and withered plants show as they are.
  - It redraws when hours, focus areas, the theme, the width or the light change (every 5 minutes), and stops moving
    when the tab is hidden, it's scrolled away, on History and in a focus session. Reduced motion: one still picture.
  - **Wind** comes in gusts at random, seconds to minutes apart, and the air between them is still (maintainer,
    2026-12-28; `gusts` in `wind.js`). A gust crosses one stretch and passes some plants by; whoever sits on a plant
    moves with it. The strip in a focus session keeps its slight constant sway.
  - **Shadows** start at the stem and come towards you, away from the point on the horizon under the sun or moon
    (`shadowFall` in `scene.js`), longer when it's low.
  - **The sky keeps low** (maintainer, 2026-12-23): the sun and moon take their real path but on a low arc
    just over the hills, whole once they are 8° up (`lightAt`, scene.js), then climbing fast at first, so a low
    winter noon still stands high (2026-12-25). The sun stops at `SUN_TOP` (10%), the moon and stars at `SKY_TOP` (24%),
    and the clouds drift over the treetops (`CLOUD_TOP`, 2%; 2026-12-25). Nothing else but the tallest plants is up there.
    They cross by their hour angle (`acrossSky`, sky.js), so steadily anywhere on Earth. South of the equator you face
    north: they go right to left, and the moon's lit side is the other one (2026-12-26). The plots on the Garden page
    are lit from the same side.
  - **Sunrise and sunset** (2026-12-25; `gold` in `skyLight`, scene.js): from about 12° up until the sun is well below the
    horizon, the plants stand against the light (`backlight`: deep in their own colour, never black, their edges lit on the
    sun's side), the sky goes gold, rose and cool blue in bands, the clouds are lit pink from below, and creatures dim too.
    The sun or moon also glitters on the stream (`drawGlitter`), on the side it stands.
  - **Clouds** (`js/ui/garden/clouds.js`): up to four thin veils of haze, painted, not baked, drifting very slowly high over the trees. Light on purpose (maintainer, 2026-12-25: white ones couldn't be seen, solid ones were blobs). Each crossing has its own shape, size, height and pace; placed from the time, so a redraw never moves them.
  - **Opening the areas panel, a resize, a new theme** (2026-12-25): the garden slides over with the page frame by frame (`follow`, scene.js; `warp`, clearing.js), then melts into its fresh painting. Creatures stay and carry on; only switching between the computer and phone layouts sends them away.
  - **Creatures live here, they don't pass through** (2026-12-28): everyday ones stay about five to ten minutes, mostly at
    rest, and wander: nearer and further off (smaller and hazier), behind plants, round and back again. They come and go by
    the sides, over the hill or from behind a plant. Nothing snaps: poses melt into each other, speed swells and dies away,
    and turning round is an action of its own (`actor.js`, `path.js`). One alone for a while gets company; two visits at
    once at most (`schedule.js`). Where the ground is, and how size and haze change with distance, comes from the scene
    (`land`, `clearing.js`). Only the fox is orange: the squirrel is grey-brown, the bluebird has a rusty breast.
  - **Creatures** (2026-12-23; `js/ui/garden/life.js`): robins, bluebirds and squirrels by day, butterflies outside
    winter, moths at dusk and night, fireflies on summer nights. Rare: owl, fox, hummingbird, reindeer (December to
    5 January), a sleigh on the nights of the 24th and 25th. Two visits at once at most.
    - **The top of the scene stays empty** (maintainer): nobody goes above 40% of its height (`EMPTY_TOP` in
      `clearing.js`), so everyone comes and goes low. No passing flocks; the sleigh skims the grass.
    - **Nothing is a routine** (maintainer): each visit draws what it does, where, how long and in what order (`potter` in
      `visitors.js`). A bird flies down, walks, hops, pecks, drinks from the stream (it tips its head back to swallow),
      sits on a branch, crosses the water, flies off; sometimes it brings a friend. Squirrels, foxes and reindeer
      wander and drink too.
    - **The first comes within about ten seconds of arriving** (and again after 10 minutes away: an empty stage read as
      broken); after that by chance, a few minutes apart. A rare visit cut short by a resize doesn't count.
  - Decoration only: `aria-hidden`, takes no clicks. History shows neither it nor the clock.
- **The Garden page** (`#garden`; `js/ui/garden/garden-page.js`): every life area in one meadow that fills the screen, under
  the real sky (maintainer, 2026-12-28; a card per area before). Areas keep their places: a new one moves nobody, never in
  a line (`areaSpots`, meadow/land.js). An archived one stays while it has plants. Each has a glass pill with its icon and name (only
  the icon when many are far off); how many plants, or how a neglected one comes back ("Thirsty. Any time brings it back"),
  is there for a screen reader and once it's opened. A neglected patch pales; an empty one is bare soil and a seed. It's for
  looking at: nothing on it asks for anything.
  - **Moving about** (`meadow/hands.js`): drag, swipe, scroll or the arrow keys; pinch, Ctrl/Cmd and the wheel, − and +, or a
    double tap held and slid. It stops when the finger lifts: no gliding on, no bounce (maintainer, 2026-12-28). Up to five
    areas it opens on all of them, with more on today's focus.
  - **Light on a battery** (`meadow/stage.js`): the land is painted once and kept; at rest only what sways or glints is
    drawn, at most 30 times a second, half that once left alone. Nothing runs when hidden, on another page or behind a
    focus session, and under reduced motion it only draws when moved. **Measure in Safari's engine**, not only in Chromium,
    which hides what a curved `clip()` or a shared canvas costs there.
  - **Tap an area and the view glides in** (`#garden/<area id>`, so Back and links work; a tall plant in front softens), beside **Growing now** (over the dock on a phone): the small, the shrub and
    the tree growing at once, each with its hours and days. The kind is said once, above them (`growingKind`: "Looks like
    Dawnpane. Most of your time here is in the morning."), and on a row only when that one differs. Until 3 days and 3
    sessions, or 5 days without them, it's "Too early to tell" (`sayLeaning`, core; 2026-12-26: two days out of two read
    as Evenleaf for everyone). One that has its hours
    but not its time yet says "Nearly grown".
  - A new plant comes up anywhere there's room in its patch and stays there (maintainer, 2026-12-28; `freeSpot`, core: its id
    throws the dice, so every device agrees), where its seedling was seen. One you moved stays where you put it.
    Lit from the real sun's or moon's side; lanterns glow from dusk. The wind comes in gusts, still between
    them, and misses some plants.
  - **A plant's story** (2026-12-26): tap a plant, and beside the plot (on a phone, a sheet from the bottom)
    it says when it grew, from how many hours and days, what about the work made it its kind, and how it is now
    (`plantStory`, plot-words.js). A ring marks it. A tap goes to the plant whose glass is under it (`plantAt`, meadow.js), as
    their boxes overlap; each also has a button over it for the keyboard and screen readers. A seedling has none: "Growing
    now" is its story.
  - **Collection** (a tab, `#garden-collection`, 2026-12-26): a card for every kind, showing the finest one grown, its area
    and day. Found first, then lost (an empty outline, with the day), then "Not found yet" with how it's grown but not its
    name. An Heirloom can't be grown, so it's counted only for those who have one.
    A lost kind says what brings it back: with the points, a button to choose an area with room (`wayBack`), where a
    seedling starts, fed by any time in that area and shown first under "Growing now".
  - **Edit** (on an open plot, 2026-12-26): dots show where plants can stand. Drag one, and a dashed ring shows the nearest
    free place, which it takes (`nearestPlace`, core/garden.js); off the plot it goes back. The arrow keys move a focused
    one. A tap asks to **trade** it for points (the word for `convert`), and "Clear this plot" trades all of them; both ask
    first, as neither can be undone. Points show only here and on lost kinds. Each choice is saved at once
    (`daybyday_garden`); Done, Escape or leaving the page ends it.
  - **Animals** come as they do on Today (the same `life.js`, and one memory of which rare ones came). They leave when the view
    moves, and others come once it rests; a redraw in place keeps them.
- **What an hour grows** (rules: `GARDEN_RULES`, `js/core/garden.js`): every life area grows a small, a shrub and a tree at once,
  and any hour given to it feeds all three, whether or not it's in today's focus (maintainer, 2026-12-28: focus only sets
  intentions, and a day can turn out differently). Focus sessions, time added by hand and time added later all count. They are separate plants, not ages: every species comes in all three
  sizes, and how the hours were worked picks the species. An area's first small is quick (5h over 5 days), the later
  ones take 10h over 8 days, so a plot doesn't fill with sprigs (2026-12-25). No fixed order of sizes: tried and dropped.
  - **Effort shows at once:** the seedling is drawn a little taller after every session (`sproutScale`, showcase.js), and
    the focus wrap-up has one line on what the session grew ("Your seedling grew. It looks like Dawnpane."),
    following the focus slider. It says nothing when nothing grew.
- **The garden in a focus session** (2026-12-24; `js/ui/garden/focus-garden.js`): only the area being worked on, small, along
  the foot of the screen (about 15% of a computer's), with what's growing now in the middle in its own light, called "a
  seedling" until it has a species. It sways; no sun, no creatures: company, not something to watch. In a short window it
  keeps clear of the buttons and the tools column, or isn't there. Any area's session grows, in today's focus or not.
- **Your city** (Settings → General → Garden, 2026-12-16) — where the Garden's real sun and moon are drawn for. A search box over an offline list of ~290 cities (`js/core/places.js`; accents optional, best match first, arrows + Enter, Escape clears the search before it closes Settings); the chosen city shows above it with **Use my time zone** to go back. No geolocation, no network. Kept in `daybyday_place`. The city counts only while it's in the device's own time zone (maintainer, 2026-12-16): otherwise, and with no city, the device's zone stands in (a representative city per zone, `TZ_FALLBACK`), and a quiet note under the search says so. The sky itself (sunrise/sunset, sun and moon position, moon phase, season, dawn/day/dusk/night) is `js/core/sky.js`
- **Category hours integrity** — `totalHours` is a running accumulator kept honest everywhere hours change: goal/quick-done hour edits accumulate deltas, changing a quick-done's category moves its hours between category totals, focus-session saves accumulate the capped goal-hours gain, `prevHours` accumulates across multi-day carryovers, and **deleting a quick win, a goal (active or completed) or a focus session takes its hours back out**. A deleted focus session hands back what it gave its goal: the exact `goalHoursAdded` it recorded at save (after the 24h/day cap), or its focused minutes for sessions saved before 2026-11, never more than the goal still holds. If the goal is gone, nothing is handed back, because deleting the goal already took its hours out. Undo re-adds exactly what was taken. For a carried-over goal only today's `hours` come out; `prevHours` were credited on earlier days and stay
- **Checkpoints, attention check and Ultra Focus** — rules in `js/core/checkpoints.js`. Every **click, key press or scroll inside a running session** is a *checkpoint*: proof you were there, working on it. Starting the session is the first. Mouse movement and returning to the tab never count, and neither do the "I'm done for now" button and the X. Time up to the last checkpoint counts as **certain**; only the time since it can be in question. **An hour with no checkpoint** opens a calm "Still working on this?" dialog ("Your last activity here was at 11:42, 1h 5m ago") with four choices: **keep counting** (all of it confirmed; session becomes Ultra Focus), **don't count the time since the last activity** (only that stretch is trimmed, session continues), **wrap up with custom hours** (prefilled with the confirmed time, 0–24h validated, then the normal exit flow), or **scrap the session**. A new checkpoint can't silently bridge an hour-long gap: the first click after a laptop wakes from sleep asks the question instead. **Ultra Focus (a flame icon) turns on by itself once an hour is confirmed** (the first action past the hour mark), with no question: gold accent, badge under the clock, `ultraFocus: true` on the record, a flame in the journal. It waits for a checkpoint rather than the clock alone, so trimming away-time can never leave the badge on a session under an hour. The **exit screen** shows a quiet reference line, e.g. "40m confirmed by your activity · 30m since your last activity"; nothing is applied automatically. The **crash prompt** names the last activity and offers "Wrap it up — log 1h (up to your last activity)"; a resumed session asks straight away if it's been an hour since then. The last checkpoint is saved to the crash snapshot within 10s of each action

## Today, History and the dock (2026-12-10)

The app has two views in `#main-content`, and a dock to move between them and to add things (maintainer, 2026-12-10).

- **Views** (`js/ui/views.js`): **Today** (the cards, unchanged) and **History**. The URL hash decides: `#history` is
  History, no hash is Today, so Back/Forward work and History can be linked. The dock's buttons push a history entry;
  popstate and hashchange bring a Back or a typed hash in. `<html data-view>` drives the CSS: `.today-only` (the cards)
  hides on History, `#history-view` shows only there. Nothing is rebuilt on a switch, and Today's
  scroll position is kept for the way back. The tour always runs on Today (`showView('today', { replace: true })`
  before it starts).
- **History** (`js/ui/history/history-page.js`, built on first visit): a title and three tabs, **Day / Week / Month**
  (WAI-ARIA tabs: arrow keys move, the panel is labelled by its tab). Each filled tab is its own module in
  `js/ui/history/` (day.js, week.js, month.js). The open tab redraws on every visit.
  **On a wide screen** (2026-12-12): the title and tabs share one row (from 900px), and once the panel itself is
  820px wide (a container query, so it follows the sidebar) each tab becomes two columns: `.history-col-main` (the
  timeline, chart or calendar, and best hours) beside `.history-col-side` (the day's lists, or where the week/month
  went); everything else spans both. Phones keep one column.
- **History → Day** (2026-12-10, `js/ui/history/day.js`, worked out in `js/core/history.js`): any day back to a year ago, or to the first recorded one. Opens on today (live), or the day last looked at. ‹ › step through the days that hold a record (a gap of
  a week isn't seven taps), but ‹ from today always stops at yesterday; the date field jumps to any day; a day with nothing recorded is "A quiet day".
  - **Hours by life area** for the day, largest first, from its tasks, Done Today and 5 to Avoid. Distraction time
    counts toward its area, as everywhere, and is also named ("15m of it drifted").
  - **The timeline:** each focus session as a block from its start to its end, tinted with its area. Sessions from
    before 2026-12-10 have no recorded start: they're placed from their end and length, drawn dashed and marked
    "approx." (maintainer, 2026-12-10). A session closed automatically says so. A session past midnight runs past
    the "Midnight" line (it counts on the day it began). Sessions under 3 hours apart share a stretch of the hour
    scale; a longer empty gap folds into one line ("12 hours between") instead of hours of blank grid.
  - **The lists:** Top 5 (Done or its %, with hours), Done Today, 5 to Avoid, Wins, Lessons; empty ones are left out.
  - **Time added by hand** is a block too, where it says it happened (`rec.placed`, 2026-12-28): solid when the user
    said when, faint with "About" when the app guessed. Time from before starts and ends were kept has no place, so it
    stays a small dot at the moment it was logged (`rec.logs`). Neither counts toward focus %, good spells or best hours.
  - Short blocks close together stand side by side (`sideBySide`): at their least height they would cover each other.
  - A block too short for two lines (under ~40 minutes) puts the name and times on one line, the name first, so a
    30-minute session isn't cut in half (2026-12-14). Its note moves to the tooltip.
- **Adding what was forgotten** (2026-12-28, `js/ui/history/timeline.js`, `timeline-drag.js`): "Add something you did" on History → Day,
  opened that day or not: a name, the time picker, and a pill each for the area and (today) "A Top 5 task", whose lists open one at a time (all
  open at once made the window too long; maintainer, 2026-12-28). No reason asked. On a past day it is a `past` entry in the hours record,
  shown under Done Today with an × (and Undo); the archive is never touched. On today it is an ordinary Done today item, or time on one
  of today's tasks. Dragging across empty hours opens the same window with that exact span; a finger holds first, so scrolling still
  works. Folded gaps and the earlier and later hours open when tapped. An "about" block can be dragged to when it was: exact from then
  on, its amount unchanged. Exact times count towards which plant grows, "about" ones only as hours and days; neither counts in focus %,
  good spells or best hours.
- **Changing what was added** (maintainer, 2026-12-28; app.js `editableTime`, `editTime`, `deleteTime`): tapping a block added by hand (Enter
  on the keyboard, or the pencil in a past day's Done Today list) opens the same window filled in, with Save and Delete, and one Undo. What
  was added to a past day, and today's Done today items, change whole: name, area, length, when. For one of today's tasks only the time
  changes, and "Delete this time" leaves the task. In the hours record a change is a `delete` naming the old entry and a new entry. A
  guess stays "about" until its time is moved. A block from when a past day was open is archived: tapping it opens Correct hours at that
  item, which asks for a reason as before.
- **A past day's task progress** (maintainer, 2026-12-14). On a past day each Top 5 task's progress is a button:
  it opens Today's slider (saved when let go) and **Mark done**. Only progress changes; the day's hours stay as they
  were. Marking a task done also takes its leftover out of the backlog (the copy with the same name and life area
  that isn't finished: `finishedLeftoverIndex` in `js/core/carryover.js`), so a task finished that day but never
  marked doesn't wait there. Today's Top 5 is left alone, even if it was carried there (maintainer's call). A note
  says what happened ("Marked done · taken off your backlog"); Cmd+Z, or Undo on a phone, puts both back.
- **Reviewing and correcting a past day** (H4b, 2026-12-10, `js/ui/history/correct.js`). A past day is never edited;
  its hours change only through the hours record (data-model.md § Hours record):
  - **Needs a look:** each session the app closed by itself ("left running and closed automatically, with 2h
    counted. Does that look right?") is listed above the timeline and ringed on it until reviewed. **Looks right**
    records a `review` (0h). **Correct it** opens the correction window on that session.
  - **Correct hours,** tucked away at the end of a past day (never on today, which is edited on the Today page):
    pick a task, Done Today item, distraction or auto-closed session; set the hours and minutes it should show
    (0–24h; raising covers time never logged); the window shows exactly what changes ("Tax forms, on this day:
    3h 30m → 2h 45m. Chores, all time: 10h → 9h 15m.") and saves only with a reason ("What happened?"). Correcting
    a session corrects the task its time went to as well. Escape or Cancel saves nothing.
  - History then shows the corrected numbers only (maintainer, 2026-12-10); the record keeps the original and the
    reason. The area's all-time total follows.
- **History → Week** (H5, 2026-12-11, `js/ui/history/week.js`; numbers from `weekRecord` / `compareWeeks` in
  `js/core/history.js`, built from the Day view's own day records, corrections included, so the two always agree).
  Weeks run Monday to Sunday. ‹ › step a week (not past the earliest week with a record, nor past this one).
  - **Summary:** the week's hours across its life areas ("so far" for this week), things done, focus sessions and
    their time, time drifted.
  - **Last week, fairly:** the current week is compared with last week *up to the same weekday* ("by this point last
    week"), a past week with the whole week before. Within a tenth (and at least half an hour) it reads "About the
    same"; otherwise "1h more" or "1h less … Lighter weeks count too." Never "better" or "worse".
  - **Day by day:** a column per day, its bar stacked by life area (largest at the bottom), scaled to the busiest day
    but never below 4h. A day's column opens it in the Day tab; days still ahead are faint and closed.
  - **Where the week went:** hours per area, as bars of the largest.
- **History → Month** (H6, 2026-12-11, `js/ui/history/month.js`; numbers from `monthRecord` / `shadeLevel` in
  `js/core/history.js`, which share `spanRecord` with the week, so a month always adds up its days). ‹ › step a month
  (not past the first month with a record, nor past this one).
  - **Summary:** the month's hours across its life areas ("so far" for this month), "You showed up on N days" (days
    with any hours: each day counts on its own, no streak), things done, time drifted.
  - **Calendar:** Monday first, like the Week. Each day is shaded in one hue by its hours against the month's busiest
    day (`SHADE_LEVELS`, never against less than `MIN_SHADE_SCALE_HOURS`, so a light month stays light); any hours
    at all get the lightest shade. An empty day is just unshaded, never marked missed. Today is outlined; days ahead
    are faint and closed; a day opens it in the Day tab. Desktop shows each day's hours; phones show only the shade
    (the hours are in its label). A small legend: Fewer hours ▢▢▢▢▢ More.
  - **Where the month went:** hours per area, drawn like the Week's.
- **Insights** (H7, 2026-12-11; definitions agreed with the maintainer). Said only when they happened: nothing
  marks a day that didn't count, and there is no run to break.
  - **Good spell** (`goodSpells`, `js/core/insights.js`): a run of focus sessions at least `SPELL_MIN_MINS` (2h)
    from first start to last end, no break over `SPELL_MAX_BREAK_MINS` (20m), at least `SPELL_MIN_FOCUSED` (75%) of
    the span focused. Breaks are part of it. A run that falls short as a whole may still hold one (a scattered start
    or tail is left out). Evidence (maintainer): focus sessions, and **journal entries**, whose times split a break
    (`journalAt` on the day, recorded since 2026-12-11; entries themselves stay plain strings). Focused minutes are
    a session's length × its focus %, two sessions at once can't count a minute twice. Left out: hand-typed hours
    (logged when typed, not worked), approximate and auto-closed sessions. Replaced H7a's "strong stretch" (50 of
    any 60 minutes), which the maintainer found too short to call a good spell.
  - **In History → Day:** "A good spell: 9:00 AM–11:55 AM, 2h 20m focused." in the summary, one warm band behind the
    whole spell (breaks included), and small dots at the timeline's edge for hours that don't say when and journal
    entries (`rec.logs`).
  - **Live** (`js/ui/today-spell.js`): while you're in a spell (`activeSpell`: your last session or journal entry
    was no more than the break limit ago), a neon line glows across the full width of the top of the screen, its
    light breathing down over the page, in the background layer (`#blob-layer`, kept when background shapes are
    off; maintainer, 2026-12-15: the soft orange patch was too quiet), and "Good spell since 9:00 AM" shows. **Its colour is the life area the spell is in now**: that of
    its latest session (`spellArea` in js/core/insights.js), so switching areas mid-spell moves the glow with you.
    It is a neon version of that colour, boosted relative to itself (`--spell-neon`, style.css § good spell, 2026-12-25), so
    a deep green glows and a grey stays a grey, whatever colour an area has; light and
    dark mode tune it separately. It **breathes**: line and light glow in and fade out together, never steadily lit
    (2026-12-15; still under reduced motion). The words **take the date's line** under the clock,
    so nothing moves when they come (maintainer, 2026-12-22); on a phone, which has no clock, they stand in the open
    sky at the garden's left. **Settings →
    Appearance → Good-spell glow** turns the glow off (key `daybyday_spell_glow`); the words stay. Both fade by themselves when the break runs out. Not on the focus screen (Ultra Focus is there).
    After saving the session that makes a spell, a quiet toast names it once (`showNoteToast`).
  - **Today's rhythm** in the Life Areas panel (`#sidebar-rhythm`): focus per quarter hour (`dayRhythm`), from 6 AM
    (or earlier) to midnight; a spell's quarters warm. Moved off History → Day, where it was too distracting.
  - **Your best hours** (`bestHours`, `js/ui/history/best-hours.js`) in Week and Month: when your spells fall, as
    a strip of the day's hours, with "Your good spells tend to fall between 9 AM and 11 AM." Only once spells
    happened on at least two days.
  - **Did what you set out to** (`dayIntentionsOutcome`, `js/core/intentions.js`): a day counts when at least
    two-thirds of its area intentions were met (one or two set: all of them), against its tasks' and quick wins'
    corrected hours (not distractions). No intentions: neutral. Day: "You did what you set out to: 2 of 3 intentions
    met."; Week and Month: "on N days" (never "of how many"); a small dot on the day in the Month calendar and on
    the This Week card. The archive keeps each day's `focusIntentions` from 2026-12-11.
- **This week card on Today** (H5, `js/ui/week-card.js`, after Progress): seven small stacked bars (today
  marked, days ahead faint) and **See the week**, which opens History → Week. Redrawn with the
  summary card (`renderSummary` in app.js), so it follows every hours change. A card added since a saved card layout
  now goes to the end of its own column (`restoreCardLayout`); before, it jumped to the top.
- **The dock.** Desktop: the top of the left rail, above the life areas: Today, History, Garden, and a filled **+**, then a
  hairline, then the rail as before (the sidebar toggle, area icons, Settings at the bottom). Phones (≤800px): a bar
  along the bottom, **Today · History · + · Garden · Areas**, replacing the round drawer button; Areas opens the
  drawer (`#dock-areas-btn`, same `setSidebarOpen` path; swiping still works). On phones **+ is the way to add**
  (maintainer, 2026-12-12): a softly rounded 60px square in the middle of the bar, standing just above it (2026-12-15), and the cards have no add rows there (the space
  goes back to the cards). Five items, so + sits centred; Garden took
  Settings' place (2026-12-25), and on phones Settings is the gear at the top of the Areas drawer. The top of the
  page is the garden's (below). The view you're on is marked
  (`aria-current="page"`). Sizes and behaviour: [design-system.md](design-system.md) § Dock.
- **The + sheet** (`js/ui/add-sheet.js`): one button. **Start focus** first (asks which Top 5 task, or something else), then six things to add: **Task** (Top 5), **Done** (log a finished task),
  **Distraction**, **Backlog**, **Win**, **Lesson**. Each opens the flow its card already uses: the task window
  (`openAddGoalModal` / `openAddDistractionModal` in `js/ui/tasks.js`, `openAddToBacklogModal`), Log completed task
  (`openLogDoneModal`); wins and lessons, which have no window of their own, get a one-field window in the task window's
  look, saved through the journal's `addSuccess` / `addFailure`. A full Top 5 says the task will wait in the backlog
  (the task window's own rule); a full 5 to Avoid greys Distraction out. Desktop: a panel beside the rail, level with
  the +. Phones: a bottom sheet, closed by tapping the + again: it turns into an ✕ in the same place. Every choice
  opens the keyboard at once: the tap focuses a hidden stand-in field (`primeKeyboard`), since iPhone Safari opens
  the keyboard only for a field focused during the tap and the task windows focus theirs a moment later.
- **Adding from History switches to Today first**, then opens the window over the card the item lands in (scrolled
  into view if it isn't), so you see it arrive; Back returns to History. Something forgotten on another day is added there, on its own day.
- **Enter in a card's add row asks for the life area** (2026-12-10). Top 5, Backlog and 5 to Avoid open the task
  window pre-filled with what was typed; Done Today opens Log completed task (area and hours). Before, Enter filed the
  item under General without asking, and time logged on it went to the wrong area. Wins and lessons have no area, so
  Enter there still adds at once. The rows are desktop only since 2026-12-12 (phones add through the dock's +).
  Distractions gained the window too (title "Add to 5 to Avoid", no Repeatable: a distraction never carries forward).

## First run (2026-12)

A visitor with **no Day by Day data at all** (`isFirstRun` in `js/core/onboarding.js`: no `daybyday_*` key) gets a guided tour of the daily loop, phone first. The full design is in the approved plan summarised in NEXT.md.

- **It runs on example data that can't leak.** Before anything loads, `app.js` calls `startSandbox(mockSeed())` (`js/platform/storage.js`): every read and write then goes to an in-memory copy, and real localStorage is never touched. Since every save in the app passes through that one file, no code path can write the example tasks for real. Closing the tab or reloading discards the copy, and the tour starts again; the end of the tour will set `daybyday_onboarded` in real storage and reload into an empty app.
- **The seed is a made-up yesterday** (a done walk, a 40% proposal, an untouched call, a short backlog, and some hours in every area). Boot finds a day to roll over from, so the **real day modal** opens through its normal path, with no tour special-case in it.
- **Short on purpose** (maintainer, 2026-12-15): one welcome card, four steps and a finish card, each saying one short sentence. It shows the daily loop and leaves the rest to be obvious. Anything that needs explaining gets a one-off tip (below), not a tour step.
- **Welcome** (`showWelcome` in `js/ui/tour.js`): one calm full-screen card, "Welcome to Day by Day: You'll never do it all. Choose a few things that matter today, and begin.", one soft button, **"I'll take it one day at a time"**, and a quiet "Skip the tour". (Several cards would show dots; one shows none.)
- **Guided steps** (`runSteps`): the real element gets an outline (`.tour-target`, drawn on the element itself so it can't drift when the iPhone keyboard pans the page), everything else is dimmed, and a coach card has a title, one sentence, a slim progress bar and "Skip tour". **Only the highlighted element takes taps**: four invisible blockers cover the rest, so nobody wanders into Focus or closes the sidebar mid-step. While a text field is focused, the dimming and blockers step aside so typing is never obstructed. A step moves on by a Next button, by tapping the highlighted area (`tapToContinue`, for explain-only steps), or **by itself when the user does the thing** (`advance`, polled every 150 ms). `skip` passes a step that no longer applies; `back` returns to an earlier one. A step that takes several taps stays one step: its target, text and Next (`next` may be a function) follow what's on screen. The card sits in the visible part of the screen, above the keyboard. The page scrolls to each step's target once (a re-render doesn't scroll it again). **The highlight is rigid while scrolling:** for a target on the page, the dimmed cut-out is placed on the page too (absolute, document coordinates), so the browser scrolls both together; for a target in a fixed window (a modal, the phone sidebar) it's fixed and re-measured every scroll frame. No position animation. A target may be an array, highlighted as one area (the cut-out draws a rounded outline around the group).
- **The steps** (`js/ui/tour-steps.js`):
  1. **Start the day**, at the day modal's Start my day ("Each morning starts here, with a few life areas to focus on. Tap Start."). Moves on when the modal closes.
  2. **Your Top 5**: the + ("Five things at most: what matters today. Tap + to add one."; the card's own + on desktop, the dock's on a phone, then "Tap Task." in its sheet), then in the task window the name field ("Name one thing that matters today.") and, once named and the keyboard is down, the life areas down to Add Task as one area ("Pick its life area, then add it."). Not the whole window: on a phone the card then covered Add Task. Cancelling goes back to the +; Enter in the name field adds the task. Adding fills Top 5 with examples up to full (`exampleGoals(…, MAX_GOALS)`; yesterday's leftovers count), the two with logged time first.
  3. **Log your time** ("Time is what grows your life areas. Tap the hours on a task."). In the window: the chips ("Tap 15m, for time you've spent."), then, once there's time to add, the Add button ("Now add it to the task."). Focus Mode, between them, is never in the tap hole. Moves on once time is logged.
  4. **Your life areas**: on a phone, the dock's Areas ("Tap Areas, or swipe right, to open them.", no Next yet; the swipe works through the blockers on this step only, and no swipe can close the drawer during the tour); then the first focus card ("Time you give an area grows its plants in your garden.") with Next. The desktop sidebar is already open, so it starts at the card. If the drawer closes (a rotation), the highlight goes back to Areas. Two example tasks bring 30m/15m of logged time so today's bars have something in them.
- **Ending:** skipping at any point, or finishing (`showFinish`: "That's the day", "Your real day starts empty. Replay this tour any time from Settings.", **"Start my first real day"**), writes `daybyday_onboarded` to real storage and reloads into an empty app. The tour never returns.
- **Replay** (Settings → General → **The tour → Replay**): reloads with `?tour` in the address. That page boots on the sandbox exactly like a new visitor's (`isReplay` in `js/core/onboarding.js`), so the user's real data is never read or written during it; finishing or skipping returns to the plain address (`location.replace`), back to their own day.
- **Desktop** (2026-12-08): the coach card floats right beside the highlighted element (right, else left, else below or above) on screens wider than 800px; phones keep it pinned to the top or bottom edge. For a target inside a pop-up window (the time chips), the card floats beside the window, never over it. A highlighted row shows its hover-only buttons. The tap hole has the highlight's 6px margin: flush, a hovered row's 1px lift put the pointer on a blocker and the hover jittered. Step text says "tap" and reads "click" with a mouse (`forDevice`).
- Existing users never see the tour unless they replay it.
- **Tips as you go** (2026-12-10; `js/ui/hints.js`): the tour stops short, and these pick up where it stops. Two screens the tour can't open get a one-off tip, the first time they appear: a running focus session ("Your focus session": jot a stray thought in a note; anything you tap or type shows you're still at it, and an hour without that brings a gentle check-in) and its wrap-up ("How focused were you?", on the slider: only the focused part is added to the task and its area). Same engine as the tour (`runSteps(…, { hint: true })`: one step, "Got it", no Skip tour or progress bar). Each shows once per browser (`daybyday_hints_seen`, marked when shown), never during the tour or a replay (the sandbox), never two at once, and not on a crash-resumed session (which may open with "Still working on this?").
- A finished or skipped tour also records the current release notes as seen (`daybyday_last_seen_version`), so a new
  visitor never gets a "What's new" card for the version they started on. A replay leaves that record alone.

## What's new (2026-12-09)

Someone who already uses the app, including from the home screen, learns what changed after an update.

- **Notes live in `js/core/releases.js`** (`RELEASES`, newest first: version, date, and 1-6 items tagged New / Better
  / Fixed). They are written by hand for users at release time, in plain words, never copied from commits. The newest
  entry's version is the app's version (`APP_VERSION`, shown in Settings → About, under Settings' panel, and stamped into exports).
- **The card** (`js/ui/whats-new.js`): if this browser's `daybyday_last_seen_version` is older than the newest
  release, a card sits at the top of the page, above the day, with the newest release's notes. **Got it** records the
  version and removes it; it never comes back for that release. After a long break, "See all N updates" opens the
  list. With no record at all (someone from before notes existed), only the latest release shows, not the history.
- **It's part of the page, not a pop-up.** An update often lands on the same boot as the morning day modal; the card
  waits underneath it instead of stacking a second dialog.
- **Settings → General → What's new** lists every release. Opening it changes nothing.
- **Never** on the tour's example data, and never for a new visitor (the tour marks the notes seen).
- Today's home-screen icon is a plain shortcut (no manifest or service worker yet), so the app is always fresh when
  opened. Once the PWA beta adds a service worker, an "update ready, reload" prompt will be needed as well.

## Day Transition Modal

Shown on first load after a new day (or at midnight mid-session). Source data is `state._carryover` set during `loadState()`.

1. **Last active day summary** — tasks done, hours focused, hours distracted. Distraction pill → red if ≥ 2h. This summarises the last day you actually *worked*, not simply the last day the app was open: `findLastActiveDay()` (`js/core/day.js`) walks back through history for the most recent day passing `dayHasWork()` (any goal hours/progress, quick wins, distraction hours, or successes). Without this, skipping days — or opening the app and logging nothing — saves an empty day that would otherwise be summarised as a blank "yesterday".
2. **Gap note** — when returning after ≥1 missed day, a quiet amber note states how long it's been ("That was 4 days ago…"). Singular phrasing for exactly one day. Never shown on a normal consecutive day.
3. **Return encouragement** — after a gap, a reflective line in the insights block leading with "Good luck today." Drawn from `RETURN_NOTES`, picked by a date-derived seed so it stays stable if the modal is reopened the same day. Tone follows the *4,000 Weeks* idea that missed days aren't a debt — you can't do everything, so choose a few things and let the rest go. Never guilt-trips.
4. **Category insights** — shown when 2+ categories have data. Flags lagging (<50% of avg) and thriving (>150%) areas.
5. **Focus picker** — all categories shown; up to 3 selectable; pre-selects least-hours cats that have backlog/repeatable work. Selecting a 4th auto-deselects the first.
6. **Repeatable checklist** — repeatable items from `_carryover` + backlog, filtered to selected categories. All pre-checked.
7. **Left unfinished** — lists yesterday's incomplete tasks by name (area icon, name, `%` progress, carried hours), with a note that any not started today wait in the backlog. Completed tasks are excluded; the whole section is hidden when nothing was left over. Rendered *above* the focus picker: it's a review of yesterday, unfiltered.
8. **Waiting in backlog** — existing backlog items surfaced alongside the leftovers, so shelved work isn't invisible on a fresh morning. Rendered *below* the focus picker and filtered to the selected areas (`updateBacklogWaiting()`, re-run on every chip click like the repeatable checklist), so it only shows what's relevant to today's plan. Shares a two-column **planning row** (`.day-modal-planning-row`) with the intention fields — both are readings of the same chip selection, so they sit side by side rather than stacked. The grid uses `auto-fit`/`minmax`, so when one column hides itself the other spans the full width, and both columns hiding collapses the row. Excludes repeatables (already in the checklist above) and anything by that name already listed in Left unfinished. Hidden when nothing matches — including when no focus is selected. Styled in a cool neutral rather than the leftover amber: parked work is a calm reminder, not something urgent.
9. **"Start my day →"** — adds checked repeatables to goals, carries non-repeatable carryover in selected cats (up to MAX_GOALS), then `rescueCarryoverToBacklog()` sweeps the remainder into the backlog, saves, renders.
10. **"Start fresh"** — carries nothing into Top 5, but still rescues every unfinished task to the backlog before closing. (Renamed from "Skip, start fresh" — it no longer discards anything.)

**Invariant:** Modal reads `_carryover`, writes to `state.goals` + `backlog`, then clears `_carryover` **via `rescueCarryoverToBacklog()`**. After close, `_carryover` is gone and every unfinished task is either in Top 5 or the backlog — never dropped.

### Unfinished task rollover

Unfinished Top 5 tasks used to be lost on three paths: "Skip, start fresh" discarded them outright; "Start my day" silently dropped any task whose category wasn't in today's focus; and Top 5 overflow had nowhere to go. `rescueCarryoverToBacklog()` (rule: `rescueItems()` in `js/core/carryover.js`) is now the **single** exit for `_carryover` — every path routes through it, and anything not already live in Top 5 (and not already in the backlog) is appended there.

Deliberately **not** filtered by focus categories: the focus picker decides what gets pre-loaded into Top 5, not what is allowed to survive the day. A task now disappears only when the user explicitly deletes it.

The day-transition modal is the **only** carryover UI (the old "Continue These Goals" banner was removed 2026-11). Reloading before answering it brings the modal back (`settlePendingCarryover()`), so leftovers are never left pending unseen, where the next rollover would drop them.

### When a new day begins

- **Only forward.** A new day starts when the calendar date is *later* than the open day (`isNewDay()` in `js/core/day.js`). If the clock goes back (flying west, a manual clock change), the open day stays open until the calendar passes it. Before 2026-12 the app "rolled back" to the earlier date, which showed that date's finished goals as today's and could overwrite tasks stored under either date. The focus-session crash snapshot is stamped with the open day too, so a session in that window is restored, not discarded.
- **On waking, not up to a minute later.** Besides the once-a-minute check, `checkForNewDay()` runs when the tab becomes visible, the window regains focus, or the page is restored from the back/forward cache. A laptop that slept across midnight rolls over the moment it's back in front of you.
- Both rollover paths (reload, and the tab open past midnight) build the new day with the same `nextDayState()` (`js/core/state.js`).

Guarded by `scripts/test-rollover-edges.mjs`.

## One active tab

Day by Day runs in **one tab at a time** (decided 2026-12-02). Opening it in a new tab makes that tab active; the older tab is covered by a calm overlay, *"Day by Day is open in another tab"*, with a **Use here** button that reloads it and takes back over. An inactive tab can't save anything, so it can never overwrite the active tab's work. Before this, every tab saved its own in-memory copy of the day and the last save won; at midnight both tabs showed the day-transition modal.

While a **focus session** is running in the active tab, a new tab does not take over by itself: it shows *"A focus session is running in another tab"*. Choosing **Use here** anyway moves over, and the new tab offers to pick the session up (the usual crash recovery). Reloading the active tab mid-session keeps it active. Internals: architecture.md § One active tab. Guarded by `scripts/test-tabs.mjs`.

## Categories System

- `loadCategories()` — merges saved + defaults. `{ ...def, ...saved }` so user edits always win.
- `totalHours` changes only through the hours door (`logHours()` in `app.js`), live on every hours change, never recalculated from history. Delete paths store what they took on their undo entry (`hoursTaken`), so undo puts back exactly that. No clamp at zero since 2026-12-10 (§ Hours record).
- **Changing an item's life area takes its hours along** (2026-12-10): out of the old area, into the new, for tasks, quick wins, distractions and backlog items alike (`moveHours`), and when a deleted area's active tasks move to General. Before, only quick wins did; a re-filed task left its hours behind and deleting it later took them from the wrong area.
- Category pill lives in the **bottom log row** of each goal, next to hours/progress inputs.
- `createCategoryPill()` tracks `currentCatId` in closure — picker always reflects current state.

## Hours record

The maintainer's rule (2026-12-10): **no tracked time is ever lost or changed without a record.** Every way hours change goes through one door, `logHours()` in `app.js`, which changes the item, its life area's all-time total and appends an entry to `daybyday_ledger` in one call. Nothing the user does changes: today's hours stay freely changeable and adding time stays quick; each change is simply recorded, with when, which day it belongs to, how much and why:

| How the hours changed | `source` |
|---|---|
| A focus session's wrap-up: its task, shared-time shares, the unfocused share on a distraction | `timer` |
| Added by hand: the Add time window, or with a finished task | `hand` |
| One added time taken back in that window (`of` names it) | `delete`, then `undo` |
| An hours pill typed over (until 2026-12-26; old entries only) | `edit` |
| A session left running and retired onto the day it began | `auto-closed` |
| A task, quick win, distraction or focus session deleted | `delete`, and `undo` when undone |
| An item filed under another life area | `move` (a pair: out of the old area, into the new) |
| The first boot with the record (or a restored older backup) | `opening` |
| The tour's example tasks (sandbox) | `example` |

Moving a task to or from the backlog, and carrying it to the next day, create or destroy no hours and write nothing. `window.DayByDayApp.reconcileHours()` checks that every area's total and every live item's hours equal the sum of their entries; the regression harness runs it after every suite, and `npm run check:hours` fails the build on an hours assignment outside the door. Schema and invariants: [data-model.md](data-model.md) § Hours record. Guarded by `scripts/test-ledger.mjs`.

## Sidebar

- Two zones: **rail** (`--sidebar-rail-w`, 52px, always visible) + **panel** (`--sidebar-panel-w`, 320px, toggle via hamburger). Total `--sidebar-w` is 372px; widen that one var and the panel and content offset follow.
- Rail: the dock on top (Today, History, +; see § Today, History and the dock), then the hamburger + one icon button per category (the area's icon in its colour) → opens quick-add modal
- Panel: category cards with the area's all-time hours and a ✓N for goals done today; focus cards add today's time (the `N active · N backlog` line went 2026-12-16)

### Daily intentions

Optionally, "I'd like to give this area about N hours today" — set when picking focus areas, shown as a quiet pipe on the sidebar card.

- Set in **both** focus pickers (the day-transition modal and the sidebar's pencil editor) via `makeIntentionFields()` (`js/ui/intentions.js`), so a morning plan can be adjusted mid-day. Rows appear only for currently-selected areas and follow the selection live. In the day-transition modal the fields are a column of the planning row, paired with "Waiting in backlog"; in the sidebar editor they still sit directly under the chips.
- **Every intention is optional.** No default, no suggestion — leave a row blank and that card simply shows today's hours with no bar.
- **− / + buttons** either side of each field (both pickers, phone and desktop; added 2026-12 because a phone could only type). One whole hour per tap via `stepIntention()` (`js/core/intentions.js`): + from empty gives 1h, − at 1h clears the row back to "—" rather than storing 0h; − is disabled when empty, + at 24h. The row is a `div`, not a `<label>`, so tapping a button doesn't focus the field and pop up the phone keyboard. The browser's own spinner arrows are hidden.
- **Whole hours only** — `step="1"` drives the spinner arrows and `parseIntentionInput()` (`js/core/intentions.js`) rounds typed values, since `step` alone doesn't constrain typing. An intention is a rough gesture at the day, not a schedule.
- Stored in `state.focusIntentions` (`{catId: hours}`), which rides along with the day's state, so a Tuesday intention never leaks into Wednesday. No store version bump: an absent key means no intentions. Deselecting an area drops its intention (`collect()` filters to the current selection via `keepSelectedIntentions()`).
- **Meeting them all earns one quiet toast.** When every intention set for today has been met, the sidebar shows a `✓` toast (`intentionsAllMetToday()`), held up for `TOAST_MS` across re-renders (logging hours renders the sidebar more than once in a tick, which used to drop it before it painted). With the panel closed it waits. Fires at most once a day: `state._intentionsMetSeen` rides the day's state, so it resets at rollover with no cleanup. Skips archived areas, whose intentions would otherwise be permanently unmeetable and block the toast forever. With **no** intentions set there is no toast — there was no bar to clear.
- **The bar never signals shortfall.** It fills toward the intention and stops where it stops — no red, no "behind", no percent-of-target. A day that fell short looks exactly like a day still in progress. Meeting it adds a quiet ✓, nothing more. This is the tone rule applied literally: a target you can fail is precisely what *4,000 Weeks* argues against, so the visual carries the information without the judgment.

### Sidebar card anatomy

- **Name, all-time hours, and on a focus card today's time** ("30m of 1h today" under its intention pipe, or just "1h
  today"). Nothing else (maintainer, 2026-12-26): until then a focus card also had a plant that grew a stage every 24h, a
  bar and "24h to seedling" under it, and a toast for each stage. The garden shows what an area's time has grown, and the
  two disagreed.
- **Tinted to its own life area.** A focused card sets `--cat-color-rgb` from `cat.color` (via `hexToRgb`) and washes its background in it at 0.07, with the border and lift shadow picking up the same hue. The tint layers *over* an opaque white base rather than replacing it — the rail sits on the drifting blob background, and a translucent colour alone would let the blobs read through and shift as they move. `hexToRgb` assumes `#rrggbb`, so an unparseable colour leaves the variable unset and the CSS `var()` fallback (app green) takes over. Non-focused cards are never tinted: colouring all of them would turn the rail into a colour chart and cost the focused ones their distinction.
- Card click → expand detail (Active / Done Today / Backlog sections)
- Backlog rows in the detail carry a **↑ promote** and **× delete** button (fade in on hover; always semi-visible on touch). Dragging to Top 5 still works but is undiscoverable on its own, so both actions are now explicit. Promote respects `MAX_GOALS` — disabled with a tooltip when Top 5 is full — and carries hours/progress like every other promote path. Delete pushes to `undoStack` (Cmd/Ctrl+Z restores it, and undo now re-renders the sidebar too). `setupSidebarBacklogDrag` ignores pointerdown originating in `.sidebar-detail-actions`, or its pointer capture would swallow the button clicks.
- Pencil edit (fades in on hover) → inline form: icon picker (the area icon grid; picking one suggests its colour) + name input
- `sidebarCollapsed` persisted to localStorage; `expandedCatId` is session-only

### Mobile (≤800px)

The sidebar stops being a column beside the content and becomes a **drawer over it** — at 390px the old always-on rail plus open panel left ~90px for the app.

- The 52px rail is hidden entirely; `#main-content` gets the full width back (no left padding reservation).
- **Areas** on the dock bar (`#dock-areas-btn`, 2026-12-10; it replaced a round button bottom right) opens the drawer. The drawer and its scrim cover the bar like the rest of the page.
- The panel slides in via `transform` at 300px / `max-width: 88vw`, over a dimmed **scrim**. The page behind is **pinned** while it's open (`lockPageScroll('drawer')`, js/ui/scroll-lock.js, 2026-12-15: on an iPhone it scrolled under the finger), and returns to where it was on close; a modal opened from the drawer holds its own lock, so closing it doesn't free the page. Closes on: scrim tap, the panel's ×, Escape, or a swipe left. The × is display:none on desktop and only appears here. Closing slides it out too (its `visibility: hidden` waits for the 0.3s slide).
- **Swipe to open and close** (`js/ui/swipe.js`, 2026-12; phones with touch only): swipe right from anywhere in the left 40% of the screen to open, swipe left on the open drawer or the scrim to close. The drawer follows the finger and the scrim fades in with it; on release it settles open past 35% of its width or on a flick (faster than 500px/s), and snaps back otherwise. Vertical swipes, sliders, text fields, the dock bar, modals and the tour's other steps are left alone. The rules and why are in design-system.md § Touch. The FAB still opens it.
- The panel gets a **solid** `--bg` background on mobile — the desktop glass gradient is designed to sit on the app background and is unreadable floating over content.
- Collapsed state is `visibility: hidden` + `pointer-events: none`, so nothing in the off-canvas drawer is tabbable or tappable.
- **The drawer always starts closed on a phone**, ignoring a saved `open` preference — restoring it would bury the app behind a drawer on load. It's hidden from the very first paint, not painted open and slid away (every reload showed that until 2026-12-15): index.html's head script sets `html.booting`, which hides the drawer on phones and turns sidebar transitions off everywhere, and app.js removes it two frames after `initSidebar()`. Mobile drawer toggles pass `persist: false`, so opening the drawer on a phone never rewrites the desktop preference.
- `setSidebarOpen(open, { persist })` is the single path for every open/close (rail button, Areas, scrim, ×, Escape, swipe, resize), so the scrim, Areas' `aria-expanded`, and the toast can't drift apart. A resize across the breakpoint closes the drawer and clears the scrim.
- Quick-add lives inside the drawer: tap a category card there (the rail's one-tap area buttons are a desktop affordance).
- Opening sidebar: `#main-content` gets `.sidebar-open` → padding-left transitions, content slides right
- **Settings has a gear in the drawer header** (`#sidebar-settings-btn`, phones only). The rail's gear is hidden on phones, so before 2026-12 Settings, and with it export, was unreachable there.
- The drawer is `100dvh` tall: on iPhone Safari `100vh` put its bottom behind the toolbar.
- **No clock or date in the header on phones** (`.header-right` hidden ≤800px): the phone's status bar already shows them. The garden has that space.
- **The page behind any modal is pinned**, not just `overflow: hidden`, which iPhone Safari ignores for touch scrolling (found on a real iPhone 2026-12: the page scrolled behind the ⋯ menu and showed through focus mode). See design-system.md § Modals.
- **Focus mode on phones** scrolls itself (the page behind stays pinned), keeps the entry screens' close button pinned at the top, and is sized to the visible screen so the keyboard doesn't cover the text box (`js/ui/keyboard-fit.js`). Text fields are 16px on touch screens so iPhone doesn't zoom in when one is tapped.
- **The running focus session on phones: "one quiet row"** (maintainer, 2026-12-22; built 2026-12-24; `js/ui/focus-phone.js`, styles in style.css § "The running session on phones"). At rest: the area's icon, the task, its intention, the garden, and one row, **Note · Tools · Done**. No boxes, and no X.
  - **Note** and **Tools** open a soft sheet from the bottom. The **task's name** (or the intention) opens **This session**: intention, state of mind, notes; Tools has a line to it too. The line under the task counts the notes.
  - A tap outside, a swipe down, Escape or **a minute left alone** closes a sheet; a half-written note stays in its box. Saving a note closes the sheet and the button says "Saved" for a moment. The keyboard lifts the sheet only: the garden behind doesn't move.
  - **Box breathing** has the sheet to itself, with a ring that opens and closes with the words. Idling doesn't close it; closing the sheet stops it.
  - It moves the computer's columns into the sheet and back at 800px, so turning a phone on its side loses nothing. Computers keep the three columns.
- **Focus mode's wrap-up** (2026-12-24, computers too): **Save & close**, **Back to the session** (it goes on from when it began, and the wrap-up is as you left it when you return), and a small **Discard this session**, which asks once. The X and "Skip — just close" are gone: both threw the session away without saying so. On a computer the running session's X now leads to the wrap-up, like "I'm done for now"; a note still in its box is kept. On phones the feeling tags (and the "How's your mind" tags) sit in an even two-column grid, a lone last one spanning both.
- **One button size in modals on touch screens** — see design-system.md § Touch.

### Phones and touch (2026-12)

**The drawer stays open while scrolling** (fixed 2026-12-07): it used to close on every window `resize`, meant for crossing the phone/desktop breakpoint, but scrolling on an iPhone shows and hides Safari's toolbar, which fires `resize` too. It now closes only on an actual breakpoint crossing.

Focus and Add time are two entries in the ⋯ menu since 2026-12-27 (one, "Focus / Add time", before): doing it now and having done it are different things.

**No zoom on phones** (2026-12-07): the page fits the screen and only scrolls. Pinch and double-tap zoom are off via the viewport meta, `touch-action: pan-x pan-y` on `<html>` under `(hover: none)`, and an iOS `gesturestart` guard (`js/ui/no-zoom.js`).


Two different questions, answered by two kinds of CSS query (style.css § PHONE & TOUCH):

- **Layout follows screen width** (`max-width: 800px`): one column (`minmax(0, 1fr)`, so a wide row can't push cards off the screen), task names wrap with their buttons below rather than being squeezed, the progress slider takes the row's spare width, and Settings' buttons wrap.
- **Interaction follows the input** (`hover: none`), not the device: a phone can't hover, so the hover-revealed row buttons were invisible there. A touchscreen laptop used with a trackpad keeps the hover UI; an iPad switches live when a trackpad connects.

On touch screens:
- **Top 5 and Backlog rows show one ⋯ button** that opens a bottom sheet (`js/ui/row-menu.js`): *Start focus · Add time · Move up · Move down · Move to backlog · Delete* for goals; *Move to Top 5 · Move up · Move down · Delete* for the backlog. The hover buttons (`.in-row-menu`) and drag handles are hidden; **Move up/down replaces dragging**. Moves step over rows not shown there, completed goals and backlog items hidden by today's focus areas (`neighbourIndex`/`moveOne` in `js/core/order.js`).
- **Rows whose only action is delete** (Avoid, Done Today, Journal) keep a visible, quiet (60%) delete button instead of a menu.
- Tap targets are at least 36–40px; the progress slider's touch area is 28px tall while its drawn track stays 6px (`background-clip`, which is why `updateSliderFill` sets `backgroundImage`, never the `background` shorthand).

**Undo on touch screens** (2026-12): every undoable action (delete, Move to backlog, journal and quick-win deletes, focus-session deletes) shows a calm toast, e.g. "Task deleted · Undo", for 6 seconds (`js/ui/undo-toast.js`). Its Undo runs `undoLast()` in app.js, the same code as Cmd+Z, and only if that action is still the newest on the stack. A newer action replaces the toast. Hooked on `undoStack.push`, so no push site changed; shown only under `(hover: none)`, so a computer keeps Cmd+Z and gets no toast. Guarded by `scripts/test-touch.mjs`.
