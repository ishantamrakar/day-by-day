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
  1. ✅ Header clock/date hidden on phones; page pinned behind every modal. (In draft PR #24.)
  2. ✅ Focus mode scrolls itself, sized above the keyboard, 16px fields. Confirmed on the real iPhone 2026-12-04. (In #24.)
  3. ✅ Running session on phones. First version (three boxes) committed; the maintainer found it unappealing, so
     (uncommitted, 2026-12-04) redesigned to their sketch: task name always on top, two boxes (This session, Focus
     tools), a bar with Add a note (opens the note box inline, button turns Cancel) + I'm done. Box open → Back.
     1 min idle → resting screen. −/+ hour steppers in both focus pickers are committed.
  4. ✅ (uncommitted) End screens: wrap-up works on a phone (it scrolls itself); tags now an even 2-column grid; Save &
     Skip a full-width equal pair. Plus the maintainer's ask: one button size in every modal on touch screens
     (actions 48, chips/in-card 40, close 40; ⋯ rows stay 52). Desktop unchanged.
  CI: test-touch's ⋯ tap is now a raw touch at its coordinates (Playwright's tap auto-scrolled ~100px on CI).
  Suites run in parallel, half the cores, max 4 (CI 4). Everything above is committed (2026-12-04).
  (uncommitted) CI + deploy-verify jobs now run in the official Playwright container (v1.61.0-noble) instead of
  `playwright install --with-deps` (~2.5 min of apt per run). Unverified until its first CI run: watch that python3
  is found/installed and that the suites pass with the container's fonts. A guard step fails clearly if the image tag
  and the lockfile's Playwright version drift — bump both workflows on a Playwright upgrade.
- Next: maintainer checks the new running screen, the wrap-up and button sizes on the real iPhone; then mark the draft
  PR ready, merge into develop, release develop → main.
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
