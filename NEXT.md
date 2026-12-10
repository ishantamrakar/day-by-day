# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-09*

## Where things stand

- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format (new independent keys are fine).
- **Releases are batched (maintainer, 2026-12-09):** features merge into `develop` one by one; `develop → main` only
  when the maintainer says. On develop, unreleased (0.10.0): type scale + phone density (#30), What's new (#31),
  swipe (#32), deterministic tests (#34).
- **#33 merged (Settings → Appearance → Background shapes, key `daybyday_background`).**
- **Merged: batches 1–4 (#35, #37, #38, #39) and lighter CI (#36).** Batch 3 found a test that tested nothing (the
  time ring's Escape "dismiss"); Escape not closing that modal is in roadmap.md § Known Bugs.
- **`fix/deterministic-tests-6` (2026-12-10, uncommitted), batch 5, the last:** day-logic, rollover-edges, growth,
  rollover, tabs and whats-new have no fixed waits, so no `waitForTimeout` is left in any test file. Reloads wait for
  boot; everything else the app does inside its handlers. Tabs: "the inactive tab never saves" ran on 1.5s of real
  time, too short for the minute check; it now runs a fake clock 2 minutes ahead (mutation-checked: a minute timer
  that writes the store fails it; the old wait couldn't see it).
  Also found where the long suites spent their time: `clock.runFor()` over minutes plays every animation frame.
  `fastForward` instead (tabs, rollover-edges, the phone suite's idle-close checks), mutation-checked each time.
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

1. **Commit batch 5 (`fix/deterministic-tests-6`), PR into develop.**
2. **Batch 6, the guard:** a source check like check-type-scale: no `waitForTimeout` in scripts/test-*.mjs without a
   reason comment, so the fixed waits can't creep back. Then #33 is unblocked.
3. **`feature/tour-backlog-promote`:** the tour adds 3 examples, then "Bring one up" from Backlog and a "Full again"
   step; plus the commit convention (Conventional Commits, CI check on PR subjects).
4. **Release 0.10.0 when the maintainer says:** set the notes' date, add the CHANGELOG date, tag `v0.10.0`.
5. **After 2027-01-01:** retire the four legacy storage keys (G3, sync S1), then the local-only command layer (S2).

## Open threads / loose ends

- Idle dialog trim label and crash-prompt wrap-up label were never screenshot-checked. Glance at them in a real focus session.
- Small known bug: undoing a goal delete doesn't restore its `_carryover` entry (roadmap.md § Known Bugs).
- Phone screenshot scripts live in `test-results/` (gitignored).
- Lesson from test-touch: in emulated-phone tests, use `p.tap()` only where the tap itself is under test; it scrolls
  the target into view first. Open things by direct click when the check is about something else.
- `test-tabs.mjs` "inactive tab never overwrites the store" is a weak check (no timer saves within its 1.5s wait); the
  "can no longer write" check is the one that catches a broken write-stop (verified by mutation).
- Rollover is one builder (`nextDayState`); making it a pure `(store, fromDay, toDay)` function is sync S2 work.
- sync.md § Open questions: hosting/database, journal end-to-end encryption, fate of `daybyday_history`, time zones.

## Decisions waiting on the maintainer

- G5 weekly time budget, feedback channel, and what "success" means for a launch post (launch-checklist.md § Decide before posting).
- Sync hosting choice (needed before S3, not before).
