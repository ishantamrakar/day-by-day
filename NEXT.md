# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-08*

## Where things stand

- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format.
- **First-run tour merged to `develop` (PR #27, 2026-12-08).** Welcome cards + a guided tour on an in-memory sandbox of
  example data, phone and desktop; Replay in Settings. Release PR #28 (`develop` → `main`) is open.
- **#28's CI failed on a flaky test, not a bug** (2026-12-08). "Top 5: the moment a goal completes" in test-backlog.mjs
  pressed a drag handle after measuring it; on a slow runner the 350ms completion window closed in between, the rows
  shifted, and the press grabbed the next row. The test now checks the press landed inside the window and retries up
  to 3 times (branch `fix/completion-window-flake`). Lesson: a test that acts inside a short app timer must verify it
  actually did, or it fails on slow CI with a misleading message.
- Growth plant ("streak emoji"): shown only on today's focus areas, a faint `·` under 24h per area.
- CI and the deploy gate run in the official Playwright container (v1.61.0-noble). On a Playwright upgrade, bump the
  image tag in both workflows. Testing iOS: real phone (no Simulator runtime installed yet).
- **Sync decided 2026-12-02:** own small server, command log + sync token, offline-first. See [docs/sync.md](docs/sync.md).

## Next up (agreed plan)

1. **Ship:** merge the flake fix into `develop`, then #28 re-runs; merge it; try the tour in a Safari private tab.
2. **Phone density pass** (`feature/phone-density`): less white space on phones, consistent font sizes (sidebar
   text is smaller on a phone), desktop stays spacious. Start with screenshots of every section, agree, then change.
3. **Small follow-ups:** tour step for Backlog → Top 5; swipe to open the phone sidebar (then teach it in the tour);
   a suite case for the desktop tour with the sidebar starting collapsed.
4. **After 2027-01-01:** retire the four legacy storage keys (closes G3, sync S1), then the local-only command layer (S2).
5. **~Feb 2027:** personal sync server, laptop ↔ phone (S3). Then the PWA beta, with sync included (S4).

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
