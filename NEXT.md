# Next — session handoff

> **For Claude:** read this at the start of every session. Rewrite it (don't append) at every commit point and before the session ends,
> so it always describes *now*. Keep it under ~40 lines. History lives in git; the backlog lives in [docs/roadmap.md](docs/roadmap.md).

*Last updated: 2026-12-04*

## Where things stand

- **Gate G2's 30-day clean window runs 2026-12-02 → 2027-01-01.** Log any data-loss incident here; it resets the clock.
  Until then: use the app daily, export weekly, and don't change the storage format.
- **Released 2026-12-05:** the phone pass (⋯ menu, focus mode on phones, one button size, undo toast). `main` = `develop`.
- **`feature/first-run`: building the first-run tour** (plan approved 2026-12-07, saved in
  `~/.claude/plans/reflective-singing-bear-of-b370bee9-dda1-4709-9c7d-4446ba82031c.md`). Decisions: the user adds 1 task
  and 4 examples are pre-filled; the tour covers "+ hrs" and points at Focus; the welcome ends with one soft button
  ("I'll take it one day at a time"), no pledge. Phone first; desktop later.
  1. ✅ (uncommitted) Sandbox storage + first-run detection + example yesterday: a new visitor gets the real day modal
     on example data, and nothing reaches real storage. Suites mark themselves onboarded (`markOnboarded`).
     New suite `test-first-run.mjs`; 11 suites pass.
  2. ✅ (uncommitted) Tour engine (`js/ui/tour.js`, generic) + content (`js/ui/tour-steps.js`): welcome cards,
     steps 1–4 (focus areas → hour steppers → Start my day → add a task, then 4 examples), skip and finish land
     in an empty real app. test-first-run.mjs walks it (mutation-checked).
  3. ✅ (uncommitted) The full 22-step tour, reworked from the maintainer's first phone look (2026-12-07): the hour
     steppers wait for Next; the Top 5 card is introduced before the +; the task window is walked field by field
     (name → life area → Repeatable → Add Task); then ⋯, the menu, Focus, + hrs, rename, 100% → Done Today, Backlog,
     5 to Avoid, Journal, the sidebar and a 🌱. Engine gained tapToContinue / skip / back, a progress bar, and
     keyboard-aware card placement. test-first-run.mjs walks every step and the finish.
  3b. ✅ (uncommitted) Second phone round (2026-12-07): highlight drawn on the element (no drift when the keyboard
     opens); only the highlighted element takes taps; ⋯ asks for exactly Move down; time is logged via ⋯ → Focus →
     15m chip → Add (the + hrs step is gone); Reopen is a required tap; 5 to Avoid is pre-filled; the sidebar holds
     open and stops jumping (scroll once per step). Zoom off on phones (js/ui/no-zoom.js).
     `TOUR_SHOTS=1 node scripts/test-first-run.mjs` saves a screenshot of every step to test-results/tour/.
  3f. ✅ (uncommitted) The sidebar tour highlights the focus pencil (its own step) instead of only naming it.
  3e. ✅ (uncommitted) Fixed: the phone sidebar drawer closed while scrolling (Safari's toolbar fires `resize`; it now
     closes only on a breakpoint crossing). Tour life-area steps go back to "open it" if the drawer closes.
  3d. ✅ (uncommitted) Life areas walked part by part: what an area is, today's bar, the long climb, the plant, resting
     areas, + New area (6 steps, each with Next). Group targets (bar + caption as one highlight).
  3c. ✅ Rigid highlight while scrolling (cut-out on the page for page targets, per-frame for fixed
     ones, no transition; a same-frame scroll check guards it). ⋯ menu entry renamed "Focus / Add time".
  4. ✅ (uncommitted) "Replay the tour" in Settings (reload with ?tour onto the sandbox; real data untouched).
  5. ✅ (uncommitted) Desktop pass: floating coach card beside targets; desktop step variants (task row hover
     buttons, round Focus / Add time button, top-left sidebar button); "tap" → "click". Plus a final "Replay any
     time" step on the Settings gear, and the finish card mentions Settings.
  5b. ✅ (uncommitted) Desktop round 2 (2026-12-08): real drag-to-reorder step with a motion hint; card beside the
     time-chip window, not over it; slider hover jitter fixed (padded tap hole); desktop sidebar folded so the user
     opens it from the top-left button. Not done: a swipe-to-open gesture for the phone drawer (the app has none yet;
     noted in roadmap.md).
  6. Maintainer tries it on desktop + phone, then PR feature/first-run → develop, then release.
- Growth plant ("streak emoji") on the phone: shown only on today's focus areas, and a faint `·` under 24h per area.
  Phone data is separate from the laptop's. Confirm with a screenshot in step 4; the tour's sidebar step explains it.
- Fixed in step 2: the day modal's insight read "…lagging behind. *Fitness* already has strong momentum. Consider making
  space for it today." Now: "…Consider making space for them today. *Fitness* already has strong momentum."
- Desktop with a collapsed sidebar: the life-area steps go back to "open it", which points at the rail's expand
  button. Not yet in the suite (the sandbox starts with the sidebar open).
- CI and the deploy gate run in the official Playwright container (v1.61.0-noble). On a Playwright upgrade, bump the
  image tag in both workflows. Testing iOS: real phone (no Simulator runtime installed yet).
- **Sync decided 2026-12-02:** own small server, command log + sync token, offline-first. See [docs/sync.md](docs/sync.md).

## Next up (agreed plan)

1. **Finish `feature/first-run`** (steps 2–4 above), phone-test, PR into `develop`, release.
2. **Phone density pass** (own branch, after first-run): less white space on phones, consistent font sizes (sidebar
   text is smaller on a phone), desktop stays spacious. Details in roadmap.md § Backlog.
3. **Until 2027-01-01 (G2 window), low-risk work only:** the small known bugs. No storage-format changes.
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
