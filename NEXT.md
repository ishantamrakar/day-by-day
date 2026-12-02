# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-02*

## Where things stand

- **Released 2026-12-02** (PR #18): bug fixes, add-to-backlog from focus mode, journal/modal theming, shared session time,
  checkpoints. PR #19 added this file and `docs/lessons.md`.
- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format.
- **Sync decided 2026-12-02:** our own small server with a command log + sync token (Todoist-style), offline-first.
  Design and phases S0–S4 in [docs/sync.md](docs/sync.md); product-plan.md resequenced (sync before the PWA beta).
- **`feature/rollover-edge-cases` is complete, not yet pushed:** forward-only rollover + new-day check on wake (committed),
  and one active tab (Web Locks; this commit). Stage 0 item 6 and the launch-checklist rollover item are done.

## Next up (agreed plan)

1. **Push `feature/rollover-edge-cases` and open its PR into `develop`.** Before merging, try it by hand: open the app
   in two tabs (the older one shows "Use here"), and start a focus session then open a third tab.
2. **Until 2027-01-01 (G2 window), low-risk work only:** launch-readiness UI (first-run experience, phone-browser pass),
   or the small known bugs. No storage-format changes.
3. **After 2027-01-01:** retire the four legacy storage keys (closes G3, sync S1), then the local-only command layer (S2).
4. **~Feb 2027:** personal sync server, laptop ↔ phone (S3). Then the PWA beta, with sync included (S4).

## Open threads / loose ends

- Idle dialog trim label and crash-prompt wrap-up label were never screenshot-checked. Glance at them in a real focus session.
- CLAUDE.md says `npm run check` = "lint + html-validate + smoke"; it also runs the invariant checks and all regression suites.
- Small known bug: undoing a goal delete doesn't restore its `_carryover` entry (roadmap.md § Known Bugs).
- `test-tabs.mjs` "inactive tab never overwrites the store" is a weak check (no timer saves within its 1.5s wait); the
  "can no longer write" check is the one that catches a broken write-stop (verified by mutation).
- Rollover is one builder (`nextDayState`); making it a pure `(store, fromDay, toDay)` function is sync S2 work.
- sync.md § Open questions: hosting/database, journal end-to-end encryption, fate of `daybyday_history`, time zones.

## Decisions waiting on the maintainer

- G5 weekly time budget, feedback channel, and what "success" means for a launch post (launch-checklist.md § Decide before posting).
- Sync hosting choice (needed before S3, not before).
