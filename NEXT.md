# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-02*

## Where things stand

- **Released 2026-12-02:** PR #18 (bug fixes, focus-mode backlog, shared time, checkpoints) and PR #22 (forward-only
  rollover, new-day check on wake, one active tab). `main` and `develop` match.
- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format.
- **`feature/mobile-pass` is complete, uncommitted:** phone-browser pass with a ⋯ row menu on touch screens (decided
  2026-12-03), Settings reachable from the drawer, no sideways overflow, finger-sized targets. New suite `test-touch.mjs`.
- **Sync decided 2026-12-02:** own small server, command log + sync token, offline-first. See [docs/sync.md](docs/sync.md).

## Next up (agreed plan)

1. **Commit `feature/mobile-pass`, PR into `develop`.** Try it on the real phone first (same wifi: `python3 -m http.server
   8000 --bind 0.0.0.0`, then the laptop's IP on the phone), then release `develop` → `main`.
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
