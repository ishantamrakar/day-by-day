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
- **On `feature/rollover-edge-cases`:** step 1 done (forward-only rollover; new-day check on wake). Step 2, one active tab, is next.

## Next up (agreed plan)

1. **One active tab** (decided 2026-12-02), same branch. Web Locks with `steal`: the newest tab takes over, older tabs
   stop writing (blocked in `js/platform/storage.js`) and show a calm "open in another tab · Use here" overlay. A new
   tab doesn't take over while a focus session runs elsewhere unless asked. "Use here" reloads, so no stale state.
   Then the branch's PR. Rollover is already one builder (`nextDayState`); making it a pure `(store, fromDay, toDay)`
   function is sync S2 work (sync.md § Day rollover).
2. **After 2027-01-01:** retire the four legacy storage keys (closes G3, sync S1), then the local-only command layer (S2).
3. **~Feb 2027:** personal sync server, laptop ↔ phone (S3). Then the PWA beta, with sync included (S4).

## Open threads / loose ends

- Idle dialog trim label and crash-prompt wrap-up label were never screenshot-checked. Glance at them in a real focus session.
- CLAUDE.md says `npm run check` = "lint + html-validate + smoke"; it also runs the invariant checks and all regression suites.
- Small known bug: undoing a goal delete doesn't restore its `_carryover` entry (roadmap.md § Known Bugs).
- sync.md § Open questions: hosting/database, journal end-to-end encryption, fate of `daybyday_history`, time zones.

## Decisions waiting on the maintainer

- G5 weekly time budget, feedback channel, and what "success" means for a launch post (launch-checklist.md § Decide before posting).
- Sync hosting choice (needed before S3, not before).
