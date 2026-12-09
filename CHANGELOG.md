# Changelog

The developer record of each release. What users read is in `js/core/releases.js` (shown in the app as "What's
new"); how to cut a release is in [docs/dev-workflow.md](docs/dev-workflow.md) § Releasing. Versions follow
major.minor.patch: minor for features, patch for fixes only. Earlier history: `git log`.

## 0.10.0 — 2026-12-09 (unreleased: on develop)

### Added
- First-run tour on a sandbox of example data, phone and desktop; Replay in Settings (#27, released early in #28).
- "What's new": a card once per release for existing users, and the full list in Settings → About.
  `js/core/releases.js` is now the single source of the app version. New key `daybyday_last_seen_version`.
- `npm run release:draft` and `npm run check:releases`.
- Swipe to open/close the phone sidebar drawer (`js/ui/swipe.js`): starts anywhere in the left 40% (iPhone Safari owns
  the edge swipe), follows the finger, settles past 35% or on a flick; ignores vertical moves, sliders, fields,
  modals and the tour's other steps. The tour's sidebar step mentions it. The closed drawer now slides out on × and
  scrim taps too (its `visibility: hidden` waits for the slide).

### Changed
- Settings → Appearance → Background shapes: turn the drifting background off (new key `daybyday_background`); off
  also stops the drift loop and swirls.
- One type scale: 43 font sizes down to four variables (`--fs-label/small/body/title`), on desktop too, guarded by
  `npm run check:type-scale` (#30).
- Denser phone layout: a task's controls on one line, Reopen icon-only on touch screens, tighter cards (#30).
- CI runs the static source checks (state-sync, configure-tdz, type-scale, releases).

### Fixed
- Phone sidebar drawer closing while scrolling (Safari's toolbar fires `resize`) (#27).
- Accidental pinch-zoom on phones (#27).
- A flaky completion-window test on slow CI (#29).
