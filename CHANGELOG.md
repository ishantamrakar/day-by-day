# Changelog

The developer record of each release. What users read is in `js/core/releases.js` (shown in the app as "What's
new"); how to cut a release is in [docs/dev-workflow.md](docs/dev-workflow.md) § Releasing. Versions follow
major.minor.patch: minor for features, patch for fixes only. Earlier history: `git log`.

## 0.13.0 — 2026-12-15

One set of icons and no emoji anywhere, Settings as a window with pages, a calmer good-spell glow, and phone fixes.

### Added
- Settings is a window with pages (#68): General, Appearance, Data & backup, About, as grouped cards; on phones a
  list that opens each page, with a back link. Escape closes it.
- Life-area icons (#71): each area wears one of 48 Phosphor icons, duotone, in its own colour, picked in the New
  area window or the inline edit (`js/core/area-icons.js`, `js/ui/area-icon.js`, `buildIconGrid`). Old areas get
  the icon their emoji maps to at load, before the defaults merge; the `emoji` field stays for older versions
  (data-model.md § Categories). New suite test-area-icons.mjs.

### Changed
- The good-spell glow breathes, sits centred, and can be turned off in Settings → Appearance; the phone dock is
  taller with a softer + (#67).
- Every icon comes from one Phosphor sprite, `icons.svg`, with Phosphor's MIT notice at its top (#69); the app's
  own emoji became icons (#70). `npm run check:icons` guards the sprite and fails on any emoji in the code.
- Growth stages are Phosphor plants in the area's colour (#72): seed, seedling, potted, budding, blooming, tree,
  evergreen (labels changed with them).

### Fixed
- With Top 5 full, the task window says the task goes to the backlog and the + sheet shows the backlog card (#73).
- Phones: the page is pinned behind the open areas drawer (`scroll-lock.js` now has 'modal' and 'drawer'
  holders), and a swipe starting on the bottom bar no longer opens it (#73).

## 0.12.1 — 2026-12-15

### Fixed
- On a phone, each focus-mode screen slid in with a transform, which carried the pinned close button with it for a
  third of a second (#65). Phones fade between screens now. The test-touch check that measured it waited in the
  280ms gap before the next screen and failed under load: it blocked the 0.12.0 Pages deploy, which went out with
  this release. It now waits for the next screen's text box, and a new check fails if a phone screen ever slides.

## 0.12.0 — 2026-12-15

Insights on top of History (good spells, your best hours, days you did what you set out to), dark mode, History
using a computer's width, and a phone layout built around the dock's +.

### Added
- Strong stretches and days that did what they set out to (#57): `js/core/insights.js` (`goodSpells`,
  `bestHours`), `js/core/intentions.js` (`dayIntentionsOutcome`); the day's area intentions and journal times are
  now archived. A quiet dot in Week and Month; "Your good spells tend to fall between…" in both.
- Good spells, live and in History (#58): `activeSpell`, `dayRhythm`; a glow at the top of the app while in one
  (`js/ui/today-spell.js`), today's rhythm in the Life Areas panel, a band on History's timeline, a one-off toast.
  New suite test-history-insights.mjs.
- Dark mode (#60): palette "Evergreen night, green halved" as `:root[data-theme="dark"]` token overrides; Settings →
  Appearance → Theme (System / Light / Dark, key `daybyday_theme`); index.html's head script sets it before first
  paint. `js/core/theme.js`, `js/ui/theme.js`. Covered in test-appearance.mjs.
- A past day's task progress in History → Day (#61): a slider and Mark done; done takes the leftover out of the
  backlog (`finishedLeftoverIndex`), undoable; the day's hours never move. New suite test-history-progress.mjs.

### Changed
- History on a computer (#59, #62): each tab two columns from 820px of panel width (a container query), and no
  width cap, so it fills the page like Today.
- Phones (#59, #62): add through the dock's + (cards drop their add rows, the title goes); the + sheet's ✕ sits where
  the + was; every choice opens the keyboard at once (`primeKeyboard`). The dock is 80px with a rounded-square +.
- The good-spell glow (#62) is a full-width neon line in the colour of the spell's current life area
  (`spellArea`), tuned separately for light and dark.
- Today's columns (#62) are `minmax(0, 1fr)`, equal at every width, and stack below 760px of page width (a
  container query on `#main-content`).

### Fixed
- A 30-minute session's name was cut in half on History's timeline; short blocks use one line (#61).
- Today's columns went unequal after moving the window between displays (#62).
- Every reload on a phone painted the Life Areas drawer open and slid it away; `html.booting` hides it until boot
  has placed it (#62).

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
