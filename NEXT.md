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
- **Merged: batch 1 (#35), lighter CI (#36), batch 2 (#37), batch 3 (#38).** Batch 3 found a test that tested
  nothing (the time ring's Escape "dismiss"); Escape not closing that modal is in roadmap.md § Known Bugs.
- **`fix/deterministic-tests-5` (2026-12-10, uncommitted), batch 4:** test-checkpoints.mjs and test-touch.mjs have no
  fixed waits. Checkpoints: flowing clock to get in and out of a session (waiting on screens), paused inside it
  (minutes move only by fastForward). Touch: waits on the ⋯ sheet, boot, overlays; the toolbar-resize check now
  waits for the `resize` event itself (it fires on the next frame, after setViewportSize returns). Mutation-checked:
  a checkpoint bridging an hour, no check on arrival, the drawer closing on every resize.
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

1. **Commit batch 4 (`fix/deterministic-tests-5`), PR into develop.**
2. **Finish deterministic tests:** batch 5 day-logic (18), rollover-edges (5), growth (5), rollover (4), tabs (4), whats-new (2).
   Then a static guard like check-type-scale: no `waitForTimeout` in scripts/test-*.mjs without a reason comment.
   Check each batch in the CI image (dev-workflow.md) before handing over.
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
