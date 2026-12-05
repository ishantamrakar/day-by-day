# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-04*

## Where things stand

- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format.
- **Phone pass merged into `develop`** (PRs #23, #24): ⋯ row menu, page pinned behind modals (iOS ignores
  overflow:hidden), focus mode fitted above the keyboard, running session redesigned for phones (task on top, This
  session / Focus tools boxes, Add a note + I'm done bar, 1-min idle reset), even tag grids, one button size in modals on
  touch screens, −/+ hour steppers. Checked on the maintainer's iPhone 2026-12-04.
- **Release PR `develop` → `main` is open; its CI failed once on test-touch** — a flaky test, not the app.
- **`fix/touch-test-flake` (uncommitted):** the scroll-lock check opens the ⋯ menu with a direct click and waits for it.
  Both finger simulations failed on CI: `p.tap()` scrolled ~100px first, and a raw touchscreen press was once read as a
  long-press under load (4 suites on 4 cores) and opened nothing. Mutation-checked: still fails without the lock.
  Same branch, also uncommitted (asked 2026-12-04): **undo on touch screens** — a "Task deleted · Undo" toast after
  every undoable action, running the same `undoLast()` as Cmd+Z (`js/ui/undo-toast.js`). Desktop unchanged.
- CI and the deploy gate run in the official Playwright container (v1.61.0-noble): ~7 min → ~2.5 min. Python is in the
  image. On a Playwright upgrade, bump the image tag in both workflows (the guard step fails clearly if you forget).
- Testing: Xcode installed, but no iOS Simulator runtime yet (`xcodebuild -downloadPlatform iOS`). The real phone is
  the final check for anything iOS.
- **Sync decided 2026-12-02:** own small server, command log + sync token, offline-first. See [docs/sync.md](docs/sync.md).

## Next up (agreed plan)

1. **Merge `fix/touch-test-flake` (test fix + touch undo) into `develop`**, let the release PR's CI re-run green, merge it (ships the phone pass).
2. **Until 2027-01-01 (G2 window), low-risk work only:** first-run experience, or the small known bugs. No storage-format changes.
3. **After 2027-01-01:** retire the four legacy storage keys (closes G3, sync S1), then the local-only command layer (S2).
4. **~Feb 2027:** personal sync server, laptop ↔ phone (S3). Then the PWA beta, with sync included (S4).

## Open threads / loose ends

- Idle dialog trim label and crash-prompt wrap-up label were never screenshot-checked. Glance at them in a real focus session.
- CLAUDE.md says `npm run check` = "lint + html-validate + smoke"; it also runs the invariant checks and all regression suites.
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
