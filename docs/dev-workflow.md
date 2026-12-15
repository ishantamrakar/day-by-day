# Dev Workflow

→ [CLAUDE.md](../CLAUDE.md) | [architecture.md](architecture.md)

How we branch, check, and ship. The **app** stays a no-build vanilla-JS project — everything here is dev tooling and runs in CI, never ships to users.

## Branches

| Branch | Role |
|--------|------|
| `main` | Production. Auto-deploys to GitHub Pages on every push. Changes land via PR only (by rule: GitHub doesn't enforce it, there's no branch protection). |
| `develop` | Integration branch. PRs target this. |
| `feature/*` | Short-lived, branched off `develop`. |

Flow: `feature/x` → PR into `develop` → (after verify) `develop` → PR into `main` → auto-deploy.

**Straight to `develop`, for small non-app changes** (maintainer, 2026-12-10): a change that touches only CI
(`.github/`), `scripts/`, or docs may be committed directly to `develop`, skipping the feature branch and PR. App
code (`index.html`, `style.css`, `app.js`, `js/`) always goes through a PR. Why it's safe: CI runs only on PRs, so a
direct push isn't checked by itself, but the next `develop → main` PR runs full CI over everything before users get
it. Still run `npm run check` before pushing, so a broken script doesn't surface only at release time.

```bash
git checkout develop && git pull
git checkout -b feature/my-thing
# …work…
git push -u origin feature/my-thing      # open PR into develop
```

## Commit messages

Conventional Commits (adopted 2026-12-10; the history already read this way). CI checks every commit a PR adds (`scripts/check-commits.mjs`; locally `npm run check:commits`), except commits older than the check itself (`CONVENTION_START`), which predate the convention:

```
type(scope): summary in the imperative, lowercase, no period

Why the change, as plain paragraphs. Each paragraph is ONE line (no hard
wrap at 72): GitHub's UI shows hard-wrapped lines as broken text.
```

- **type**, one of: `feat` (something new for users), `fix` (a bug a user could hit), `refactor`, `style` (look only), `perf`, `test`, `docs`, `chore`, `ci`, `build`, `revert`. `!` after it marks a breaking change (`feat!: …`).
- **scope**, optional, one of: `tour`, `phone`, `sidebar`, `focus`, `ui`, `data`. Leave it out rather than invent one; a new scope is added to `SCOPES` in the script first.
- **summary**: at most 72 characters in all, imperative ("add", not "added"), lowercase unless an acronym, no full stop. The detail goes in the body.
- **No attribution trailers** (no `Co-Authored-By`, no session links): maintainer's call, 2026-12-10.
- Merge commits (`Merge pull request #…`) are written by GitHub and exempt.

Give commit commands as one quoted message laid out like the result (the line breaks inside the quotes are kept):

```bash
git commit -m "feat(tour): bring one up from the backlog

The tour now leaves one Top 5 spot free and has you promote a backlog task into it."
```

## Checks (CI runs these on every PR)

No build. Pure static checks — see `.github/workflows/ci.yml`.

| Command | What it does |
|---------|--------------|
| `npm run check:commits` | The branch's commit subjects since `origin/develop` follow § Commit messages. CI runs it against the PR's base (needs the full history: `fetch-depth: 0`). Not in `npm run check`, which deploy.yml runs on a shallow clone. |
| `npm run lint` | ESLint (`eslint.config.js`) — errors only: undefined vars, dupe keys, unreachable code. Intentionally permissive. |
| `npm run validate:html` | `html-validate` on `index.html`. |
| `npm run test:smoke` | Serves the app, loads it headless, asserts no console errors and that `window.DayByDayApp` exists (`scripts/smoke-test.mjs`). |
| `npm run check:state-sync` · `check:configure-tdz` · `check:type-scale` · `check:colors` · `check:hours` · `check:test-waits` | Source checks, no browser: state wiring, a boot-order hazard in `app.js`, the type scale (no raw `font-size` below 1.3rem; see [design-system.md](design-system.md) § Type scale), colour tokens (no raw colour outside `:root`; § Colour tokens, added 2026-12-10), the hours door (no assignment to `.hours` / `.totalHours` outside `js/core/ledger.js` unless a `check-hours: allow — <reason>` comment says why; [data-model.md](data-model.md) § Hours record, added 2026-12-10), and no fixed waits in the tests (`waitForTimeout`, or `clock.runFor` over 10s, unless a `fixed wait: <reason>` comment says why; added 2026-12-10). CI runs them as "Static checks" (added 2026-12-08; before that they ran only locally). |
| `npm run check` | Lint, the source checks, HTML validation, the smoke test, then all regression suites. |
| `npm run test:regression` | The data-integrity suites below (`scripts/run-regression.mjs`). |

### Regression suites

These guard **data integrity** — the invariants where a regression silently loses or corrupts logged work. UI-level behaviour is deliberately *not* covered: those breaks are visible and recoverable, and flaky UI tests get ignored. Each drives the app through its own UI in a headless browser, so it exercises the same code paths a user does.

| Suite | Guards |
|-------|--------|
| `test-backlog.mjs` | New entries stay visible (General is never filtered away); hours + progress survive the Top 5 ↔ backlog round trip, including across a reload. |
| `test-rollover.mjs` | The `rescueCarryoverToBacklog()` invariant — no unfinished task is ever dropped, on either modal exit. Completed tasks aren't rescued. |
| `test-first-run.mjs` | First run: a fresh phone browser opens the day modal on the example yesterday; typing and saving tasks works but real localStorage stays empty; on the phone walk a swipe right opens the sidebar on the sidebar step (through the tour's blockers) but not on the step before, and a swipe left can't close it on the step after; a reload restarts the tour; a browser with data never sees it and saves for real; a desktop visitor walks the whole tour by mouse (no ⋯ steps; a real drag reorders Top 5 with the card off the drag path; the card stays clear of the time-chip window; hovering the slider is steady; the sidebar is folded for the user to open; the card floats beside each target; it ends on the rail's gear); Replay from Settings runs on example data, leaves real localStorage byte-for-byte unchanged (even mid-tour), and returns to the plain address. Its pages are deliberately **not** marked onboarded. **No fixed waits** (2026-12, after a tap lost on CI three runs in a row): pages run with reduced motion (the tour scrolls instantly, the drawer doesn't slide), every step is reached by waiting on the state the tour publishes on `<html>` (`data-tour-seq`, `data-tour-ready`: see js/ui/tour.js), a "this tap did nothing" check clears `data-tour-ready` and waits for a tick to set it again, taps go through `locator.tap()`, and reloads wait for the new page to boot (`reloadedBy`, `booted` in harness.mjs). Mutation-checked: blockers that let taps through, and a + that moves the tour on, both fail it. **A tap right after a flick is swallowed on Linux** (Chromium: the tap stops the fling, no click; never on a Mac): a `swipe()` that isn't about speed ends with `holdMs`. That was the real cause of the CI-only failures on #33/#34; reproduce CI-only bugs in the Playwright container (`docker run --cpus=2 mcr.microsoft.com/playwright:v1.61.0-noble`). On a phone the tour adds its task through the dock's + and the sheet's Task (2026-12-12). |
| `test-hints.mjs` | One-off tips (js/ui/hints.js), starting with none seen (every other suite marks them seen, harness.mjs `markOnboarded`): the first focus session gets "Your focus session" and its wrap-up "How focused were you?" on the slider; each looks like a tip (no Skip tour, no progress bar, "Got it"), is recorded as seen as soon as it shows, and never comes back. Mutation-checked: dropping the seen check fails it. |
| `test-midnight-session.mjs` | A focus session running as midnight passes, tab open (fake clock): the day stays open, no day-start modal over the session, the wrap-up names the day it counts on, all 55 minutes (before and after midnight) go to the task on that day and its area, the session records `startedAt`, then the new day starts. The archived day keeps Done Today and nothing is trimmed (36 days). Mutation-checked: closing at midnight, the 30-day trim and dropping Done Today each fail it. |
| `test-whats-new.mjs` | Release notes: version comparison (0.10.0 > 0.9.0) and who sees which notes; an existing user sees the latest notes as a card above the day, which writes nothing until **Got it** records the version (their data byte-for-byte unchanged) and it never returns; older/up-to-date/newer records; under the morning day modal it stays in the page (one dialog, not two); Settings → What's new lists every release and Escape returns to Settings; on a phone it fits and works by touch. Its pages aren't marked onboarded (that marks the notes seen). |
| `test-dock.mjs` | The dock (2026-12-10), computer and phone (emulated iPhone, taps): the view follows the hash both ways (`#history` shows History and marks it in the dock; Back and Forward switch; a `#history` link opens on it); History's Day / Week / Month tabs (click and arrow keys); the + sheet's six choices each open their card's own window, from History too (switching to Today), and the item lands in that card with the area chosen; Escape closes the sheet back on the +; Enter in the Top 5, 5 to Avoid and Done Today rows opens the window pre-filled, saving nothing until confirmed; on a phone the bar holds Today / History / Add / Areas at 44px or more, the last card and the footer end above it, the sheet comes up from the bottom with no animation under reduced motion, and Areas opens the drawer over the bar. Mutation-checked: no bottom padding, Enter adding directly, no popstate/hashchange, no switch to Today, Areas unwired, the sheet animating under reduced motion, and a distraction losing its area each fail it. Phones (2026-12-12): no title, the header flat; + is a circle centred in the bar that rises out of it, and no card shows an add row (mutation-checked: rows back, + not raised); with the sheet open an ✕ sits exactly where the + was, the header ✕ is gone, and a tap there closes it; each of the six choices leaves a text field focused during the tap and then the window's own (mutation-checked). |
| `test-history-day.mjs` | History → Day (2026-12-10). The rules directly (`js/core/history.js`): a session with a start placed exactly, one from before start times were kept placed from its end and marked approximate, one closed automatically read from its start; sessions in time order, one past midnight ending past 24:00; hours by area with distraction time included; the arrows' day steps; the timeline's stretches and folded gaps. Then the page on a fixed clock with seeded days: History opens on today, live; ‹ › step to yesterday (two sessions placed by time, the one past midnight marked, the 12 empty hours folded, hours by area and total, the lists), two days ago (the approximate and the automatic session), over unrecorded days to a quiet day; the arrows stop at both ends; the date field jumps; looking changes nothing stored; returning redraws (a task added meanwhile shows). Mutation-checked: a guess not marked approximate, an automatic session's timestamp read as its end, distraction time left out, no gap folding, clipped block text, and no redraw on return each fail it. |
| `test-history-progress.mjs` | History → Day (2026-12-14): the rule (`finishedLeftoverIndex`: same name and area, not a finished copy, General by default); a 30-minute session drawn on one line with its name whole; today's progress not editable there; a past task's progress opens a slider at its value; Mark done keeps the day's hours, takes only that leftover from the backlog (not another area's), leaves today's Top 5 and the hours record alone, and says so; Cmd+Z restores both; the slider below 100 leaves the backlog. Mutation-checked: no one-line block, no backlog removal, no undo each fail it. |
| `test-history-review.mjs` | Reviewing and correcting a past day (H4b, 2026-12-11). The rules directly (`js/core/history.js`): a day's corrections by item (ledgerId, or kind + name) and by session, other days' and non-correction entries ignored; the day shows corrected hours only, a corrected session as long as its corrected time; reviews and corrections clear "needs a look", today never asks; `correctionPlan` (raise and lower, 0–24h, no-op refused, area never below zero). Then the page, seeded: today has no Correct hours; two auto-closed sessions ask for a look; Looks right records a 0h `review` and changes no hours; Correct it opens the window prefilled, says exactly what changes, refuses over 24h and saving without a reason, and saves one `correction` entry (day, session, reason, `noItem`); the area total follows, today's live copy of the task is untouched and it all reconciles; Correct hours raises a Done Today item; Escape saves nothing; the archive is byte-for-byte unchanged; all of it after a reload. Mutation-checked: corrections not shown, reviews ignored, an area allowed below zero, a correction without `noItem` (moves today's copy), saving without a reason, Escape doing nothing, and Correct hours offered on today each fail it. |
| `test-history-week.mjs` | History → Week and the This Week card (H5, 2026-12-11). The rules directly: weeks start Monday; days add across months, years and the clock change; a week adds up its day records (corrections and today included, days ahead not counted); `compareWeeks` (none / about the same within a tenth and half an hour / more / less). Then the page on a fixed Thursday: a card newer than a saved card layout goes to the end of its column; the card shows the hours so far, things done, today marked and days ahead faint, and follows logging, deleting and undoing a quick win (as does Today's Progress, stale until 2026-12-11); See the week opens History on Week; the summary compares with last week to the same weekday, kindly; columns stack by area, days ahead closed; where the week went; a column opens its day; ‹ › stop at the earliest week and at this week. Mutation-checked: the new card left at the top, the card not redrawn, logging not redrawing, comparing with all of last week, weeks starting Sunday, corrections left out, and columns not opening the day each fail it. On a wide screen (2026-12-12) where the week went sits beside the chart and the title and tabs share a row; a phone keeps one column (mutation-checked: no two columns, no shared row). |
| `test-history-month.mjs` | History → Month (H6, 2026-12-11). The rules directly: a month is named by its first day; months step across the year and from the 31st without skipping one; month lengths incl. leap years; a month adds up only its own days (corrections and today included, days ahead listed but not counted) and the days you showed up for; `shadeLevel` (nothing unshaded, any hours at least the lightest, against the busiest day but never under 4h). Then the page on a fixed Thursday: the summary; a Monday-first calendar with the 1st on its weekday, shades, today marked, days ahead closed; where the month went; a day opens the Day tab; ‹ › stop at the first recorded month and at this one. Mutation-checked: short days left unshaded, no minimum scale, months stepped as 30 days, a Sunday-first offset, days ahead counted, days not opening, and ‹ never stopping each fail it. |
| `test-history-insights.mjs` | Day insights (H7, 2026-12-11). The rules: good spells (sessions with short breaks join, breaks included; one long 80% session counts; not under two hours; not under three-quarters focused; a break over 20 minutes ends it; a scattered start or tail is left out; two at once can't count a minute twice; a journal entry splits a break; approximate, auto-closed and no-% sessions left out); the rhythm per quarter hour; best hours (the peak window, only from two days); `activeSpell` (on through a short break, longer with a journal entry, off after); ticks (journal entries and hand-logged task hours, not drift or timed); counted days (none set is neutral; one or two set need all; three need two; hundredths); intentions met by corrected tasks and quick wins, not distractions; a week counts only the days that did. The page: midnight archives a day's intentions and journal times; dots and counts only for the day that did; the Day view's lines and band, nothing for a day that fell short; best hours in Week and Month; live on Today: no note or glow under two hours, then a note named once, the glow and header status, the sidebar rhythm warm, the glow through a short break and a journal entry, fading after; hand-logged hours and journal entries as ticks. Mutation-checked: double-counted minutes, long breaks not splitting, no two-hour minimum, focus % ignored, no search inside a run, best hours from one day, journal not bridging or not extending the glow, the glow never ending, no fade timer, the glow not redrawn, journal times not recorded or not archived, timed hours as ticks, and a repeated note each fail it. |
| `test-appearance.mjs` | Settings → Appearance: background shapes on and drifting by default; the switch hides them at once, stores `daybyday_background`, leaves data byte-for-byte unchanged, and stops the drift loop and the finish-task swirl (no hidden animation); still off after a reload; back on restores them and removes the key. Theme (2026-12-12): the rule (stored value → choice, choice + device → theme); a dark device is dark by default and follows the device live; Light and Dark from Settings apply at once, are remembered and leave data unchanged; with app.js blocked a dark choice is still set on load (the head script, no light flash); System removes the key. Good-spell glow (2026-12-15): on by default with the line and its light both breathing; the Settings switch hides it at once, remembers it across a reload (`daybyday_spell_glow`), leaves data alone, and on again removes the key. Mutation-checked: a steady line and no off rule each fail it. |
| `test-touch.mjs` | Phones (emulated iPhone, taps only): the ⋯ menu shows and hover buttons hide; Move up/down step over completed goals and hidden backlog items and survive a reload; Move to backlog / Top 5 and Delete; the page is pinned behind an open menu and its scroll position restored; the header clock hidden; the scroll check measures from wherever the ⋯ button sits after scrolling it into view (a fixed offset broke on CI, where fonts render taller); the running session on a phone (task on top, two boxes, Add a note → note box → saved and counted, a box open with Back, the 1-minute idle reset of boxes and note box (fake clock) and its breathing exception, done from the bar); the wrap-up screen's 48px actions, 40px close and even two-column tags; for the scroll-lock check the ⋯ menu is opened by a direct click and awaited, not tapped: Playwright's tap scrolled the page ~100px on CI, and a raw touchscreen press was once read as a long-press under load; focus mode's text fields 16px, the overlay scrollable by touch with the close button in reach, and sized to the visible screen; undo on a phone (a delete and a Move to backlog each show a toast whose Undo restores them), while a desktop delete shows no toast and Cmd/Ctrl+Z still works; Settings reachable from the drawer; **swiping the drawer** (real touch sequences through CDP with set timestamps, `swipe()` in harness.mjs): the drawer follows the finger mid-swipe, a slow swipe right from the left of the page opens it past 35% and a swipe left closes it, a short slow drag snaps back while the same distance flicked opens it, a swipe from the right 60% does nothing, a vertical swipe scrolls the page without the drawer ever tracking, a swipe on a progress slider moves the slider, and nothing opens it while the ⋯ menu is up; nothing overflows sideways on a phone or a narrow desktop window; density: a task's controls on one line, a one-line task row ≤ 130px, Reopen icon-only, and no text under 12px on the page or in the sidebar. Note: a full-page screenshot or a mouse click makes Chromium's emulation report a mouse and switches `(hover: none)` off, so the suite avoids both. |
| `test-tabs.mjs` | One active tab, with real tabs in one browser context: the newest tab takes over, the older one shows the overlay and can't write, "Use here" takes back over with fresh data, a new tab waits while a focus session runs elsewhere, and a mid-session reload keeps the active tab (crash recovery still offered). |
| `test-rollover-edges.mjs` | Rollover edge cases, with Playwright's fake clock: the clock going backwards (reload and tab open) keeps the open day and touches no stored tasks; waking from sleep past midnight rolls over at once on visibility, focus, or a back/forward-cache restore. |
| `test-hours.mjs` | The time ring is *staged* (dismissing adds nothing); `totalHours` gains exactly what was committed and never double-counts. This accumulator is never recomputed from history, so corruption is permanent. |
| `test-growth.mjs` | Pre-existing hours don't fire milestone toasts; a milestone crossed while the sidebar is collapsed waits, unconsumed. Also guards the boot-order dependency: `baselineGrowthStages()` must run after `store.categories` is wired. |
| `test-ledger.mjs` | The hours record (2026-12-10): its rules checked directly (hundredths, the 24h cap, refusing an unknown source, sums by area/item/day, every kind of mismatch reconcile reports, incl. a negative total, the opening balance), then every family of hours changes through the real UI writes the right entry (source, kind, day, amount, area) and reconciles: an opening balance from pre-record data, Add time, a pill edit, a change of area, typed distraction hours, distraction delete + undo, quick win logged/edited/moved/deleted/undone, task delete + undo, backlog round trip (writes nothing), a focus wrap-up's task and distraction shares tied to the session (the distraction share counts toward its area), session delete + undo, all of it after a reload; and a session retired onto an archived day is recorded on that day. Mutation-checked: a distraction delete that skips the door, a distraction share written directly, a retired session recorded on today, the backlog dropping `ledgerId`, and an opening balance without items each fail it. **The harness also reconciles after every suite** (`hoursAddUp` in harness.mjs), so an hours change that skips the door fails whichever suite reaches it (checked: an unrecorded Add time fails test-hours). |
| `test-day-logic.mjs` | What survives a new day, on both rollover paths (reload on a later date, and the tab left open across midnight via Playwright's fake clock): `_carryover` contents (progress kept, `prevHours` cumulative, done one-offs dropped, done repeatables reset), 1-day and multi-day gaps, intentions and focus areas resetting, `totalHours` never double-counted, the summary walking back past an idle day, the delete-scrub of `_carryover`, and the modal coming back after a reload before it was answered. Written before the day-logic extraction and kept unchanged through it. |
| `test-shared-time.mjs` | Sharing one focus session's time across tasks: the split arithmetic (shares total 100%, hours total exactly the session), bringing a task in mid-session, the exit split, each task and life area credited its share, one journal entry, and delete/undo handing every share back. |
| `test-checkpoints.mjs` | Focus checkpoints: the rules (when to ask, when Ultra turns on, trimming, confirmed time, overnight credit) checked directly, then on a fake clock: steady work turns Ultra on with no question; mouse movement isn't a checkpoint; the question comes an hour after the last checkpoint and trimming keeps only confirmed time; the first click after a sleep asks instead of bridging the gap; the exit line; crash wrap-up and resume; overnight retirement counted to the last checkpoint and credited to the life area. |

Every page and context the suites create is marked onboarded first (`markOnboarded` in `scripts/harness.mjs`, an init script that sets `daybyday_onboarded` before any app code runs, on every navigation). Without it, a suite's cleared localStorage counts as a brand-new visitor and the app would run in the tour's sandbox. A new suite that makes its own browser context must call it too, unless it is testing the first run.

**A fake clock starts at a fixed hour, never at the real now** (2026-12-10): `clock.install({ time: noonToday() })` (harness.mjs), or a set hour of today when a suite needs one. `clock.install()` alone starts at the real time, and a suite that skips minutes ahead crosses midnight when CI runs just before it: the app starts a new day and its day-start window blocks the next tap (test-touch, CI at 23:55 UTC).

**Randomness is pinned** (2026-12): every context comes from `newContext()` in `scripts/harness.mjs`, which replaces `Math.random` with a seeded generator before any app code runs (`pinRandom`, restarted on each navigation; `window.__seedRandom(n)` picks another sequence). The same test then always sees the same focus quote, nudge and background layout. Never create a context with `browser.newContext()` directly. Where a random choice matters to a check, check **every** choice rather than the one drawn (test-backlog.mjs measures the focus tools with each of the seven quotes). Part of making the suites deterministic: tests wait for a state, never a duration.

**Writing a deterministic test** (2026-12, learned the hard way):
- **Wait for a state**: `booted`, `reloadedBy`, `settled` (no transition or finite animation running, page scroll still) in harness.mjs, or a `waitForFunction` on what the action changes. Not `waitForTimeout`: `npm run check:test-waits` refuses it unless a `fixed wait: <reason>` comment explains why time passing is the point.
- **App timers go on the fake clock, paused.** `page.clock.install()` alone lets time keep flowing in real time; only `pauseAt()` freezes it, and then `runFor()` moves it. test-backlog.mjs's completion window does this; proven by adding a real 1s pause before the press, which must not matter. A paused clock also stops animation frames, so `settled()` can't be used there.
- **Skip long stretches with `fastForward`, not `runFor`.** `runFor(2 min)` plays every timer and animation frame of those two minutes, in every tab: it cost the tabs suite ~50s and rollover-edges ~40s. `fastForward` jumps and fires each due timer once, which is enough for the app's checks because they compare timestamps (the minute rollover check, the focus boxes' idle close). Keep `runFor` for short, exact steps on a paused clock.
- **The first nudge banner arrives on a timer after boot** (js/ui/nudges.js) and pushes the whole page down. A test that measures a position and then presses there, soon after a reload, waits for `#nudge-banner:not(.hidden)` first (test-backlog.mjs's drag missed its handle on CI when it arrived mid-drag).
- **Hover, then measure.** Hovering a row reveals its controls and moves things; a position measured before the hover is pressed on the wrong element. Hover (Playwright waits until stable), settle, then measure.
- **Swipes that aren't about speed end with `holdMs`.** A flick leaves Chromium a fling running: on Linux the next tap only stops it (no click), and a coasting page can carry the next target away from under the finger.
- **Reproduce CI-only failures in the CI image**: `docker run --rm --cpus=2 -v "$PWD":/src:ro mcr.microsoft.com/playwright:v1.61.0-noble` (copy /src elsewhere, `npm ci`, run). Throttling a Mac never reproduced them.

`scripts/harness.mjs` holds the shared browser/server setup and helpers (`addGoal`, `getBacklog`, `getCategoryHours`, …). New suites go in `scripts/test-*.mjs` and get added to the list in `run-regression.mjs`, which runs **all** suites and reports every failure rather than stopping at the first. Suites run **in parallel** (each has its own port and browser): half the machine's cores, at most 4, because more Chromiums than that fight for the CPU, run slower and max out a laptop. `REGRESSION_JOBS=n` overrides it (CI sets 4). About 70–90s locally instead of ~6 minutes one at a time. A new suite must use a port no other suite uses. `TEST_PORT_OFFSET=n` shifts every suite's port by n, so two copies of the repo (e.g. agents' worktrees) can run the suites at once.

Run locally first:

```bash
npm install                          # one-time, dev tooling only
npx playwright install chromium      # one-time, for the smoke test
npm run check
```

The app itself still needs no install — `npm run serve` (or `python3 -m http.server 8000`) and open `localhost:8000`.

## Releasing

Features merge into `develop` one by one; `develop → main` ships them **in batches, when the maintainer says so**.

**Notes are written as you go, not at release time.** Every PR with a change a user can notice adds its line to the
newest entry in `js/core/releases.js`, in the same PR (rule in CLAUDE.md). So `develop` always carries the notes for
everything waiting to ship, and nothing is forgotten in a batch.

- **What gets a line:** a new feature, a visible improvement, a fix a user could have hit. Not tests, CI, refactors,
  docs, or internal renames.
- **How it's written:** plain words, the user's point of view, tagged New / Better / Fixed. "Phones: tasks take half
  the space, so more of your day fits", not "fix .task-logging-row wrap". At most 6 lines per release: merge small
  related items into one line.
- **Which entry:** the newest one, while it's unreleased. If it has already shipped (its version is tagged), start a
  new entry at the top with the next version (minor for features, patch for fixes only), and bump `package.json`
  and `package-lock.json`'s two root `version` lines to match. `npm run check:releases` fails if they differ.

**At release time:**

1. Run `npm run release:draft`: it lists the `feat:` and `fix:` commits since the last release (the newest `v*` tag,
   or origin/main before the first tag). Check each user-visible one has a line; tidy the wording.
2. Set the entry's `date` to the release day, and add a `CHANGELOG.md` entry (the developer record).
3. Merge `develop → main`. Then tag the merge commit: `git tag v0.10.0 origin/main && git push origin v0.10.0`.
   The tag marks the entry as released and is where the next draft starts.

Every existing user sees the new notes once, as a card ([features.md](features.md) § What's new).

## Deploy

`.github/workflows/deploy.yml` uploads the repo root to GitHub Pages on push to `main`. No build step — static files as-is. Pages source must be set to **GitHub Actions** in repo settings.

**Deploy is gated.** The workflow runs `npm run check` in a `verify` job and the `deploy` job `needs:` it — nothing ships unless lint, HTML validation, the smoke test, and all regression suites are green. The gate lives *inside* the deploy workflow rather than trusting that CI ran, because this workflow fires on any push to `main` — including a direct push or an admin merge that bypassed the PR.

**CI runs on pull requests only** (2026-12). It used to run on pushes to `develop` and `main` too: a merge then ran the whole suite again on the code its PR had just checked (a PR run tests the merge result), and a push to `main` is what this gate already verifies. The regression suites start longest first (`run-regression.mjs`), since with 4 at a time the run ends when the slowest suite does.

Both workflows' check jobs run inside **Playwright's official container** (`mcr.microsoft.com/playwright:v<version>-noble`), which already has Chromium and its system libraries. Before (2026-12), `playwright install --with-deps` spent ~2.5 min in apt on every run, and caching the browser couldn't help with the libraries.

**Upgrading Playwright:** the image tag must match the `playwright` version in `package-lock.json`. Bump it in `ci.yml` **and** `deploy.yml` (two places in each: `container.image` and the guard step's `PLAYWRIGHT_IMAGE`). The first step of each job fails with a clear message if they drift, rather than a "browser executable not found" deep in the tests. A step also installs `python3` if the image lacks it, since the test server is `python3 -m http.server`.
