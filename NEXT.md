# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-28*

## Where things stand

- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format (new independent keys are fine).
- **Releases are batched (maintainer, 2026-12-09):** features merge into `develop` one by one; `develop → main` only
  when the maintainer says. On develop, unreleased (0.10.0): type scale + phone density (#30), What's new (#31),
  swipe (#32), deterministic tests (#34).
- **#33 merged (Settings → Appearance → Background shapes, key `daybyday_background`).**
- **Deterministic tests: done** (#35–#41, 2026-12-10). No fixed waits; `check:test-waits` keeps them out. A full run:
  ~45s locally, ~105s in the CI image. One unexplained flake seen once in the hours suite (two hour checks read 0);
  if it shows on CI, its full output says which check. Escape not closing the time-ring modal: roadmap.md.
- **Merged: `feature/tour-backlog-promote` (#42):** the tour's "Bring one up" and "Full again" steps; the commit
  convention (dev-workflow.md § Commit messages) checked in CI.
- **Maintainer's call (2026-12-10): hold 0.10.0 and add four features first**, one branch each, in order: small fixes →
  later tour hints → dark mode step 1 (colours into variables, no visible change) → weekly view. User-visible lines
  go into 0.10.0's notes, already at 6 lines: merge, don't add.
- **Merged: `fix/small-fixes` (#43):** Escape closes the time window; the shared hours editor ends an edit once;
  undoing a goal delete restores its leftover; a late first-field focus no longer steals typing (the hours flake).
- **Merged: `feature/tour-hints` (#44):** one-off tips on a first focus session and its wrap-up (`js/ui/hints.js`).
- **Merged: `feature/color-variables`:** every colour is a token (palette → derived → roles), `npm run check:colors`.
- **History program agreed 2026-12-10** (replaces "weekly view"), plan in
  `~/.claude/plans/memoized-soaring-rain-of-afb28d31-4129-4832-831f-1d96f6ed6bfb.md`, one branch each: H1 midnight fix
  → H2 hours record (`daybyday_ledger`, one `logHours` door, reconcile in every suite, `check:hours`) → H3 dock
  (left rail on desktop, bottom bar on phones, one "+" sheet; desktop keeps card add rows, Enter opens the category
  picker) → H4 day timeline (needs-review items, tucked-away corrections) → H5 week + History overview card on Today
  → H6 month → H7 power hours / streaks. Decisions: hours added by hand stay one tap but labelled by source; today's
  hours editable, past days locked; distraction hours count toward areas, consistently.
- **Merged: `fix/midnight-session` (H1, #46):** a focus session counts on the day it began, all of it; the archive
  keeps every day and Done Today; sessions get `startedAt`.
- **Merged: `feature/hours-record` (H2, #47)** (the hours record, `daybyday_ledger`) and **`feature/dock` (H3, #48)**
  (Today / History views, the dock, the + sheet, Enter opens the area picker).
- **Released 0.10.0 (2026-12-10, tag `v0.10.0`).** The commit check now skips commits older than itself
  (`CONVENTION_START`). Small CI/scripts/docs-only changes may go straight to develop (CLAUDE.md).
- **Merged: H4a Day (#51), H4b corrections (#52), H5 Week (#53), H6 Month (#54).** History is complete for 0.11.0.
- **Released 0.11.0 (2026-12-11, #56, tag `v0.11.0`).** The release merge used `--delete-branch` and deleted
  `develop`; recreated from `main`. Release PRs merge with `gh pr merge --merge` only.
- **Merged: H7a insights (#57).**
- **Merged: H7b good spells (#58).**
- **Merged: History on desktop + the phone dock's + (#59, 2026-12-12).** Phones: no add rows or title, a raised +
  that closes its sheet, the keyboard opens at once from every choice.
- **Not recovered, by choice (maintainer, 2026-12-12):** days before 2026-11-10 (the old 30-day trim). Backups hold
  14 Jun–13 Jul and 7 Aug–1 Oct; the maintainer decided to leave them. Area totals still include them.
- **Dark mode (merged #60, 2026-12-13):** palette A2 "Evergreen night, green halved"
  (picked from mock-ups) in style.css § Dark theme; Settings → Appearance → Theme (System / Light / Dark, key
  `daybyday_theme`); head script in index.html sets it before first paint; `js/core/theme.js` + `js/ui/theme.js`.
  Swept every screen dark (Today, History D/W/M, Settings, + sheet, task window, focus window, focus mode, day modal,
  tour, phone menu and drawer). test-appearance covers it. 0.12.0 notes: dark mode added, phone lines merged (6).
- **Parallel work:** agents in worktrees; their base is stale local `main` unless told otherwise. `TEST_PORT_OFFSET`
  shifts all test ports (dev-workflow.md).
- **Lighter CI (2026-12-09, same branch):** CI runs on PRs only (no re-run on the merge push; deploy.yml gates
  main itself); deploy gate runs `check` once (`check:all` ran regression twice, removed); suites start longest first.
  No suite was cut: each guards a bug that shipped, and they run in parallel, so cutting saves almost no time.
- **#34 merged: tests wait for a state, never a duration.** `Math.random` pinned (`newContext`/`pinRandom`); focus
  tools fit all 7 quotes; tour.js publishes `data-tour-seq` / `data-tour-ready`; tour + phone drawer honour reduced
  motion; test-first-run.mjs has no fixed waits (`booted`, `reloadedBy`, `settled` in harness.mjs). Mutation-checked.
- **Root cause of the #33/#34 CI failure:** a quick flick leaves Chromium a fling running, and on Linux the next tap
  only stops the fling, with no click. Reproduced 3/3 in the CI image (`docker run --cpus=2
  mcr.microsoft.com/playwright:v1.61.0-noble`), never on a Mac. Swipes that aren't about speed end with `holdMs`.
  Reproduce CI-only bugs in that container first, not by throttling a Mac.
- Lessons: Playwright's full-page screenshot drops touch emulation; use a tall phone viewport. CI runs in the official
  Playwright container (v1.61.0-noble): bump the image tag in both workflows on a Playwright upgrade.
- **Sync decided 2026-12-02:** own small server, command log + sync token, offline-first. See [docs/sync.md](docs/sync.md).

## Next up (agreed plan)

1. **0.12.0 and 0.12.1 live (2026-12-15):** #64 and #66 to main, deployed together (0.12.0's own deploy failed on
   the flaky check that 0.12.1 fixed, #65). Tags v0.12.0 and v0.12.1; the v0.12.1 tag first went on the wrong
   commit and was moved to main's #66 merge. Next user-visible work starts a 0.13.0 entry.
2. **Lesson for releases:** `git fetch origin` before tagging `origin/main`, or the tag lands on the old main.
3. **Released 0.13.0 (2026-12-15, #74, tag `v0.13.0`).** Check on the iPhone: the page holds still behind the open
   areas drawer (Chromium tests can't reproduce WebKit's scrolling there).
4. **"More inviting, less clutter" (maintainer, 2026-12-16), three branches, built with parallel agents:**
   - Merged: `feature/short-tour` (#75, 2026-12-22): the tour is one welcome card, 4 steps and a finish card, one sentence each
     (was 3 cards + 41 steps). A step that takes several taps stays one step (tour.js: `next` may be a function).
     Started the 0.14.0 entry (package.json bumped).
   - Merged: `feature/quiet-today` (#76, 2026-12-22): empty cards fold to slim rows, helper text gone, rings kept.
   - **The garden (0.15.0)**; plan: the same `~/.claude/plans/` file as History, now rewritten for it. **One branch,
     `feature/garden`, one commit per step, one PR at the end** (maintainer, 2026-12-22). Merge develop into it now
     and then. Steps:
     1. The rules, pure and tested, no UI (`js/core/garden.js`); each archived day now keeps its focus areas, which
        is what plants grow from.
     2. The sky (`js/core/sky.js`, `js/core/places.js`): real sun, moon and seasons, and "Your city" in Settings.
        Nothing draws it yet.
     3. The Today scene (`js/ui/garden/`, art in `art/flora/`), 2026-12-23. Started the 0.15.0 entry.
     3b. Shadows fixed (they pointed at the sun) and the creatures (`art/life/`), moved up from last. Then, on the
        maintainer's word (2026-12-23): the top of the scene stays empty, and every visit is drawn at random.
     3c. The sun and moon keep under that empty top too; clouds are back, and they and the stars go a little higher.
     4. Focus mode, 2026-12-24: the area's garden at the foot of the session, the phone's "one quiet row"
        (`js/ui/focus-phone.js`, replaces focus-boxes.js), and the wrap-up (Save & close, Back to the session, Discard
        asks once). To try on the real iPhone: the note sheet above the keyboard, the swipe, VoiceOver.
     5. The Garden page, in four commits; look approved 2026-12-25 (mock-ups: `garden5/page/`, drawn in the real app):
        a. The page, its plots, one opened with "Growing now", Garden in the dock (Settings left the phone's bar), 2026-12-25.
        a2. The growth rule settled (2026-12-25): sizes side by side, species from how you work (as decided 2026-12-16; don't
           propose a fixed order again), later smalls slower, the seedling taller every session, one line on the wrap-up.
        a3. Today's garden, the maintainer's list (2026-12-25): the areas panel resets nothing, slower creatures that stay for
           minutes, no bird under the cards, clouds as light haze (not blobs), high and slow, a sun and moon clear of the hill, a grey-brown squirrel, the good-spell glow a neon of the area's own colour.
        a4. Top 5 hover buttons lie on the gap above the row, so they never cover a short task's slider (2026-12-25).
        a5. A higher noon sun, and golden sunrises and sunsets: silhouettes, banded sky, light on the stream (2026-12-25).
            Offered next: morning mist, seasons on the ground.
        a6. The sun and moon cross steadily everywhere, right to left south of the equator (`acrossSky`, 2026-12-26).
        b. Built 2026-12-26: a plant's story (`plant-story.js`; a sheet when stacked), the Collection tab
           (`#garden-collection`), a butterfly or two (`PLOT_VISITORS`; none by day in winter, moths from dusk).
        c. Built 2026-12-26: Edit (drag or arrow keys, Trade, Clear this plot) and bringing back a lost kind from the
           Collection. A plant finishing later the same day never undoes a choice (`newcomer`, core/garden.js).
           To try on the real iPhone: dragging a plant with a finger.
        d. Built 2026-12-26: the sidebar cards' old growth stages are gone (plant, 24h bar, toast, `js/core/growth.js`), and
           the art's sources are in `scripts/art/` (rebuilds byte for byte).
        e. "Growing now" says the kind once, and none before 3 days and 3 sessions, or 5 days by hand (2026-12-26): the
           maintainer read Evenleaf on all three rows as a mistake. The kind is how you work, the size how much time.
     **Any hours grow an area's plants, whatever the day's focus (2026-12-28, on `feature/drag-time`; GARDEN_RULES 4).**
     **Next: the one PR, `feature/garden` into `develop`.** Then 0.14.0 and 0.15.0 when the maintainer asks.
     **Then `feature/drag-time`** (on top of the garden; merge after the garden and after 2027-01-01, as it adds optional
     fields to the hours record). 1: one Add time window everywhere, built 2026-12-26 (no typed hours, no ring; chips, then
     the day strip). 2: focus you can see, built 2026-12-27
     (play buttons in front of Top 5 tasks, Start focus in the + sheet and ⋯; the tour points at the hours). 3: blocks on
     History → Day (faint for "about"), built 2026-12-28. 4: forgotten work added to past days, drawn on or dragged along
     the timeline, built 2026-12-28 (to try on the real iPhone: press and hold on the timeline).
     5: focus on anything (+ → Start focus → Something else), built 2026-12-28.
     6: grips on the time bar, every card folds (`daybyday_folded_cards`), built 2026-12-28.
     7: tap anything added by hand on History's timeline to change or delete it, built 2026-12-28.
     8: on a computer Start focus opens in a panel beside the +; the Add window shows the area and "A Top 5 task" as a pill
     each (their lists open one at a time); test runs are gentle on a Mac. Built 2026-12-28.
     9: a three-line task can be dragged to the top of Top 5 (slots come from each row's own place), fixed 2026-12-28.
     Full test runs need the Mac's lid open: asleep, suites fail at random with 30 s timeouts. Livelier animals (`feature/garden-life`) go to `feature/garden-view`, after this branch.
     **The Garden page as one meadow: mock-ups approved 2026-12-28 (`.claude/worktrees/garden6/`).** Conditions: a small about a
     fifth and a shrub under half of a tree's height (the bakes are 35% and 61%), and light on battery. Plan: `~/.claude/plans/afb28d31-…-drafts/plan-for-review.md`. The painter is
     built (`js/ui/garden/meadow/`), not yet the page: `garden-page.js` still shows the old plots. The maintainer's iPhone
     moved it at 36 frames a second, 48, then 27. Measured at last in Safari's own engine (WKWebView; Chromium shows none of
     it): a curved `clip()` was most of it, a phone's frame now 4 ms, not 34. **Measure there, never only in Chromium.** The
     wind on this page is gusts with still air between. Next: their iPhone's answer (hoping for 55 or more), then the page itself,
     with a browser test that the picture while dragging has the same colours as when it settles (they differed, 2026-12-28).
   - Look (2026-12-22): plants baked from 3D as white glass, tinted per area (approved; a little more glassy). Today:
     "the clearing", across the whole top, clock at the left, no header; the name moves to the sidebar's foot. Phones:
     its own space above all cards, never on a card (cards move). Focus mode: only the current area, about the bottom
     15%, a larger "seedling" until it has a species. A good spell replaces the date.
   - Decided 2026-12-22: seed and seedling at the small size; Top 5 stays at y 160 on desktop, plants a little larger;
     the phone strip is 80 px, an empty meadow when no area is in focus; phone focus mode is "one quiet row" (Note,
     Tools, Done, no X), with "Discard this session" on the wrap-up. Built 2026-12-24.
   - **Patches against b943d71 and the mock-ups are in `.claude/worktrees/patches/` and `.claude/worktrees/garden5/`**
     (git-ignored). Not in the session scratchpad: that gets cleaned, and lost them once.
5. **No emojis anywhere: done** (2026-12-15); only area-icons.js's old-emoji map carries `emoji-ok:`.
7. **After 2027-01-01:** retire the four legacy storage keys (G3, sync S1), then the local-only command layer (S2).

## Open threads / loose ends

- Idle dialog trim label and crash-prompt wrap-up label were never screenshot-checked. Glance at them in a real focus session.
- Phone screenshot scripts live in `test-results/` (gitignored).
- Hours record open questions: should deleting a backlog item take its hours off its area (today it doesn't: the work
  was done)? The sidebar's "today" bar leaves out distraction hours. The live-midnight retire path has no test.
- Dark mode step 2 (design the dark palette, mock-ups first) waits until after the weekly view and 0.10.0.
- Lesson from test-touch: in emulated-phone tests, use `p.tap()` only where the tap itself is under test; it scrolls
  the target into view first. Open things by direct click when the check is about something else.
- `test-tabs.mjs` "inactive tab never overwrites the store" is a weak check (no timer saves within its 1.5s wait); the
  "can no longer write" check is the one that catches a broken write-stop (verified by mutation).
- Rollover is one builder (`nextDayState`); making it a pure `(store, fromDay, toDay)` function is sync S2 work.
- sync.md § Open questions: hosting/database, journal end-to-end encryption, fate of `daybyday_history`, time zones.

## Decisions waiting on the maintainer

- G5 weekly time budget, feedback channel, and what "success" means for a launch post (launch-checklist.md § Decide before posting).
- Sync hosting choice (needed before S3, not before).
