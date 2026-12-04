# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-02*

## Where things stand

- **Released 2026-12-02:** PR #18 (bug fixes, focus-mode backlog, shared time, checkpoints) and PR #22 (forward-only
  rollover, new-day check on wake, one active tab). `main` and `develop` match.
- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format.
- **`feature/mobile-pass` — hold the release.** PR #23 (⋯ row menu) is merged into `develop`, but `develop` must not go to
  `main` until the follow-up draft PR (same branch) is done. Real-iPhone
  testing (2026-12-04) found more; fixing on the same branch in steps:
  1. ✅ (committed, pushed; draft PR open into develop) Header clock/date hidden on phones; page pinned behind every modal.
  2. ✅ (uncommitted) Focus mode scrolls itself, close pinned, sized to the visual viewport above the keyboard
     (`js/ui/keyboard-fit.js`); text fields 16px on touch (iOS zooms into smaller ones). Needs a real-iPhone check:
     Chromium can't simulate the keyboard.
  3. Focus-mode running session on phones (decided 2026-12-04): three floating boxes (This session / Task / Focus tools).
     Tap one → the others go, it fills the screen, a bottom button collapses back to the three boxes. After 1 min with no
     tap or key → back to the three boxes. The resting "This session" box shows the intention as one line, if set.
     The time-of-day clock is dropped on phones. Desktop keeps its three columns.
  4. Audit + fix the focus-mode end screens (the maintainer hasn't reached them on the phone yet).
- Testing: Chromium emulation missed both iOS bugs. Xcode's iOS Simulator (real Mobile Safari, keyboard, scriptable via
  safaridriver): Xcode is installed and first-launch done (2026-12-04), but no iOS runtime yet
  (`xcrun simctl list runtimes` is empty; get it via `xcodebuild -downloadPlatform iOS`). The real phone stays the final check.
- **Sync decided 2026-12-02:** own small server, command log + sync token, offline-first. See [docs/sync.md](docs/sync.md).

## Next up (agreed plan)

1. **Finish steps 2–4 above on `feature/mobile-pass`**, phone-test each (same wifi: `python3 -m http.server 8000 --bind
   0.0.0.0`, then the laptop's IP on the phone), merge #23, then release `develop` → `main`.
2. **Until 2027-01-01 (G2 window), low-risk work only:** undo on touch screens (roadmap Near-term), first-run experience,
   or the small known bugs. No storage-format changes.
3. **After 2027-01-01:** retire the four legacy storage keys (closes G3, sync S1), then the local-only command layer (S2).
4. **~Feb 2027:** personal sync server, laptop ↔ phone (S3). Then the PWA beta, with sync included (S4).

## Open threads / loose ends

- Idle dialog trim label and crash-prompt wrap-up label were never screenshot-checked. Glance at them in a real focus session.
- CLAUDE.md says `npm run check` = "lint + html-validate + smoke"; it also runs the invariant checks and all regression suites.
- Small known bug: undoing a goal delete doesn't restore its `_carryover` entry (roadmap.md § Known Bugs).
- Touch has no undo yet (roadmap Near-term). The audit script for phone screenshots lives in `test-results/` (gitignored).
- `test-tabs.mjs` "inactive tab never overwrites the store" is a weak check (no timer saves within its 1.5s wait); the
  "can no longer write" check is the one that catches a broken write-stop (verified by mutation).
- Rollover is one builder (`nextDayState`); making it a pure `(store, fromDay, toDay)` function is sync S2 work.
- sync.md § Open questions: hosting/database, journal end-to-end encryption, fate of `daybyday_history`, time zones.

## Decisions waiting on the maintainer

- G5 weekly time budget, feedback channel, and what "success" means for a launch post (launch-checklist.md § Decide before posting).
- Sync hosting choice (needed before S3, not before).
