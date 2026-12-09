# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-09*

## Where things stand

- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format (new independent keys are fine).
- **Releases are batched (maintainer, 2026-12-09):** features merge into `develop` one by one; `develop → main` only
  when the maintainer says. Live on main: the first-run tour (#28). On develop, not yet released: type scale + phone
  density (#30).
- **`feature/whats-new` (uncommitted, 2026-12-09):** release notes for existing users. `js/core/releases.js` holds the
  notes and is now the app's version source (0.10.0; package.json must match, `npm run check:releases`). An inline
  card shows the newest notes once per release (new key `daybyday_last_seen_version`); Settings → What's new lists
  all. New visitors never see it (the tour marks the notes seen). `npm run release:draft` drafts from feat/fix
  commits; CHANGELOG.md is the developer record. Process: docs/dev-workflow.md § Releasing. New suite
  `test-whats-new.mjs` (port 8320). `.gitignore` now ignores `.claude/settings.local.json` and `.claude/worktrees/`.
- **Swipe to open the phone sidebar:** being built in parallel by an agent in a git worktree (2026-12-09); it hands
  back a patch to apply on its own branch, `feature/swipe-sidebar`. When it merges, add a line to the 0.10.0 notes.
- Lessons: a test acting inside a short app timer must verify it did (#29); same for measuring an animating layout
  (focus tools check in test-backlog.mjs now waits for it to settle, 2026-12-09). Playwright's full-page screenshot drops
  touch emulation; use a tall phone viewport (test-results/density-audit.mjs, `VH=3100`).
- CI and the deploy gate run in the official Playwright container (v1.61.0-noble). On a Playwright upgrade, bump the
  image tag in both workflows. Testing iOS: real phone (no Simulator runtime installed yet).
- **Sync decided 2026-12-02:** own small server, command log + sync token, offline-first. See [docs/sync.md](docs/sync.md).

## Next up (agreed plan)

1. **What's new** → PR into develop. **Swipe gesture** → its own branch and PR.
2. **Release 0.10.0 when the maintainer says:** finish the notes (date, swipe line), tag `v0.10.0` after the merge.
3. **Small follow-ups:** tour step for Backlog → Top 5; a suite case for the desktop tour with the sidebar starting
   collapsed; the undo-delete `_carryover` bug.
4. **After 2027-01-01:** retire the four legacy storage keys (closes G3, sync S1), then the local-only command layer (S2).
5. **~Feb 2027:** personal sync server (S3). Then the PWA beta with a service worker (S4): it will need an "update
   ready, reload" prompt next to the What's new card.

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
