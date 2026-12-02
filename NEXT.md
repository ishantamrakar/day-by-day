# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-02*

## Where things stand

- **Release PR #18 (`develop` → `main`) is open**, CI was running. It ships 20 commits: bug fixes, add-to-backlog from focus mode,
  journal/modal theming, shared session time, checkpoints. Merge once CI is green; the Pages deploy (~12 min) re-runs all checks.
  After it's live, hard reload (Cmd+Shift+R).
- Once live, **gate G2's 30-day clean window starts** (product-plan.md). Note the release date here when it ships.
- **Uncommitted:** `docs/lessons.md` (lessons from building with Claude, mined from history) and this file. Not yet on a branch.

## Next up (agreed plan)

1. **Day-rollover edge cases** on `feature/rollover-edge-cases`: several tabs open at midnight, timezone change, laptop
   asleep across midnight. Stage 0 item 6 *and* a launch-checklist must-do. Pin current behaviour with tests first.
2. **Retire the four old storage keys** (`daybyday_data` / `_backlog` / `_categories` / `_history`). This closes gate G3.
   See data-model.md § Legacy keys.
3. Then **launch readiness** (docs/launch-checklist.md): first-run experience, phone-browser pass, analytics, export reminder.

## Open threads / loose ends

- Idle dialog trim label and crash-prompt wrap-up label were never screenshot-checked. Glance at them in a real focus session.
- CLAUDE.md says `npm run check` = "lint + html-validate + smoke"; it also runs the invariant checks and all regression suites.
- Small known bug: undoing a goal delete doesn't restore its `_carryover` entry (roadmap.md § Known Bugs).

## Decisions waiting on the maintainer

- G5 weekly time budget, feedback channel, and what "success" means for a launch post (launch-checklist.md § Decide before posting).
