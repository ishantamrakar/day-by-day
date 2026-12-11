# Changelog

The developer record of each release. What users read is in `js/core/releases.js` (shown in the app as "What's
new"); how to cut a release is in [docs/dev-workflow.md](docs/dev-workflow.md) § Releasing. Versions follow
major.minor.patch: minor for features, patch for fixes only. Earlier history: `git log`.

## 0.11.0 — 2026-12-11

History: the Day / Week / Month placeholders of 0.10.0 filled in, all read from the same day records and the hours
record, so the three views always agree.

### Added
- History → Day (#51): any day on a timeline of its focus sessions (approximate ones marked, long gaps folded), what
  got done and avoided, wins, lessons, and hours per life area. ‹ › and a date picker step through recorded days.
  `js/core/history.js` (`dayRecord`, `timelineStretches`), `js/ui/history/day.js`. New suite test-history-day.mjs.
- Reviewing and correcting a past day (#52): auto-closed sessions ask for a look ("Looks right" writes a 0h `review`
  entry); Correct hours raises or lowers a past item, shows the effect first, needs a reason, and appends a
  `correction` entry. Past days are never edited in place. `js/ui/history/correct.js`, app.js `correctPastHours` /
  `recordReview`. New suite test-history-review.mjs.
- History → Week and the This Week card on Today (#53): hours per day stacked by area, where the week went, last
  week compared to the same weekday; a day opens in Day. `weekRecord` / `compareWeeks`, `js/ui/history/week.js`,
  `js/ui/week-card.js`. New suite test-history-week.mjs.
- History → Month (#54): a Monday-first calendar shaded by hours, the days you showed up for, where the month went.
  `monthRecord` / `shadeLevel` (week and month share `spanRecord`), `js/ui/history/month.js`. New suite
  test-history-month.mjs.

### Fixed
- Logging, deleting or undoing a Done Today item now redraws Today's Progress (#53).
- A card added since a saved card layout goes to the end of its column instead of jumping to the top (#53).
- The History tabs and day buttons no longer flash a tap highlight on phones (#54).

### Changed
- Fake clocks in the tests start at noon today (`noonToday()` in scripts/harness.mjs), never the real now: a run
  near midnight crossed into the next day and the day-start modal blocked a tap.
- Small changes touching only CI, `scripts/` or docs may be committed straight to `develop` (CLAUDE.md,
  dev-workflow.md § Branches).

## 0.10.0 — 2026-12-10

### Added
- First-run tour on a sandbox of example data, phone and desktop; Replay in Settings (#27, released early in #28).
- "What's new": a card once per release for existing users, and the full list in Settings → About.
  `js/core/releases.js` is now the single source of the app version. New key `daybyday_last_seen_version`.
- `npm run release:draft` and `npm run check:releases`.
- Swipe to open/close the phone sidebar drawer (`js/ui/swipe.js`): starts anywhere in the left 40% (iPhone Safari owns
  the edge swipe), follows the finger, settles past 35% or on a flick; ignores vertical moves, sliders, fields,
  modals and the tour's other steps. The tour's sidebar step mentions it. The closed drawer now slides out on × and
  scrim taps too (its `visibility: hidden` waits for the slide).
- Tour: "Bring one up" and "Full again" steps for the backlog (#42); one-off tips on a first focus session and its
  wrap-up (`js/ui/hints.js`, #44).
- The hours record (#47): every hours change goes through `logHours` (app.js) and is appended to `daybyday_ledger`
  (`js/core/ledger.js`), labelled by source; an opening balance on first boot. Every regression suite ends by
  reconciling it; `npm run check:hours` blocks hours writes anywhere else. New suite test-ledger.mjs.
- The dock (#48): Today / History views on the `#history` hash (`js/ui/views.js`), a History shell with Day / Week /
  Month placeholders (`js/ui/history/`), the dock at the top of the desktop rail and as a phone bottom bar (replacing
  `#sidebar-fab`), and a + sheet (`js/ui/add-sheet.js`). New suite test-dock.mjs.

### Changed
- Settings → Appearance → Background shapes: turn the drifting background off (new key `daybyday_background`); off
  also stops the drift loop and swirls.
- One type scale: 43 font sizes down to four variables (`--fs-label/small/body/title`), on desktop too, guarded by
  `npm run check:type-scale` (#30).
- Denser phone layout: a task's controls on one line, Reopen icon-only on touch screens, tighter cards (#30).
- CI runs the static source checks (state-sync, configure-tdz, type-scale, releases).
- Every colour is a token in three layers (palette → derived → roles), guarded by `npm run check:colors`; no visible
  change, the groundwork for dark mode (#45).
- Distraction time from a focus session counts toward its life area; deleting a distraction or a session takes its
  time back off; re-filing an item moves its hours; the zero clamp on area totals is gone (#47).
- Enter in a card's add row opens the area picker instead of filing under General (#48).
- The archive keeps every day (no 30-day trim) and Done Today; sessions get `startedAt` (#46).
- Tests wait for states, never durations (#34–#41): fake clock, pinned randomness, `npm run check:test-waits`. CI runs
  once per PR (#36), checks commit messages against the convention (#42), and accepts `TEST_PORT_OFFSET`.

### Fixed
- Phone sidebar drawer closing while scrolling (Safari's toolbar fires `resize`) (#27).
- Accidental pinch-zoom on phones (#27).
- A flaky completion-window test on slow CI (#29).
- A focus session running past midnight was closed silently and lost time; it now counts on the day it began, and
  the day rolls over when it ends (#46).
- Escape closes the time window; the shared hours editor ends an edit once; undoing a goal delete restores its
  leftover; a late first-field focus no longer steals typing (#43).
- Phone drawer panel squeezed while sliding in, even with reduced motion (#48).
