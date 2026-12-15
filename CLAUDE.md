# Day by Day

> **For Claude:** Update this file and the relevant `docs/` file whenever you add a feature, fix a bug, or restructure code. Stale docs are worse than none.
>
> **Commits are manual.** The maintainer makes every git commit and push themselves. Never run `git commit`, `git push`, `git checkout -b`, or open PRs. When work reaches a commit point, output the exact commands (and commit message) for them to run by hand. Messages follow [docs/dev-workflow.md](docs/dev-workflow.md) § Commit messages: `type(scope): summary`, a blank line, body paragraphs each on one line, no attribution trailers; CI checks the subjects.
>
> **Workflow (required) — use the pipeline for ALL new work.** Never edit `main` or `develop` directly. For any feature or fix:
> 1. Branch `feature/<name>` off `develop` (give the maintainer the `git checkout` commands to run).
> 2. Do the work; verify with `npm run check` (lint + source checks + html-validate + smoke + regression suites) before handing over.
> 3. Hand over commit commands; the maintainer commits, pushes, and opens a PR into `develop`.
> 4. After it merges to `develop`, a `develop → main` PR ships it (push to `main` auto-deploys to Pages).
>
> **One exception (maintainer, 2026-12-10):** a small change that touches only CI, `scripts/`, or docs (no app code:
> nothing in `index.html`, `style.css`, `app.js` or `js/`) may be committed straight to `develop`. CI doesn't run on a
> direct push, so still run `npm run check` first; the next `develop → main` PR runs full CI over it. App code always
> goes through a PR. `main` is never committed to directly. See [docs/dev-workflow.md](docs/dev-workflow.md) § Branches.
>
> **Release notes (required for anything a user can notice).** In the same change, add a line to the newest entry in
> [js/core/releases.js](js/core/releases.js): a new feature, a visible improvement, or a fix a user could have hit.
> Write it for users, in plain words ("Phones: tasks take half the space"), tagged `new` / `better` / `fixed`; never a
> commit message. Skip tests, CI, refactors and docs. If the newest entry has already been released (its version is
> tagged), start a new entry at the top with the next version (minor for features, patch for fixes only) and bump
> `package.json` + `package-lock.json` to match. Keep it to 6 lines per release: merge small items into one line.
> `npm run check:releases` guards the format. See [docs/dev-workflow.md](docs/dev-workflow.md) § Releasing.
>
> Prefer small, verifiable steps each with their own commit point. See [docs/dev-workflow.md](docs/dev-workflow.md).
>
> **Session handoff:** read [NEXT.md](NEXT.md) first in every session — it says where the last one left off and what's planned. Rewrite it at every commit point and before ending a session, and include it in the commit.

Finitude-aware daily focus app. Personal tool first, product eventually. Inspired by Oliver Burkeman's *4,000 Weeks* — embrace limits, act imperfectly, focus on what matters.

**Stack:** Vanilla JS, no framework, no build step. **Must be served over HTTP** (`python3 -m http.server 8000`, then `localhost:8000`) — `app.js` is an ES module, and browsers block module imports over `file://` (CORS), so opening `index.html` directly gives a blank page. `file://` also blocks localStorage.

> ⚠️ **`file://` and `http://localhost:8000` are separate origins with separate localStorage.** Data saved while opening the file directly is invisible from the server and vice versa. If data looks "missing" after switching, it is almost certainly at the other origin — export from there (gear → Export) and import at the new one, rather than assuming it was lost.

```
index.html       — layout & structure
style.css        — all styling (Daily Spark design system)
app.js           — entry ES module: boot, wiring, window.DayByDayApp
js/core/         — portable domain logic. NO DOM, NO browser APIs.
js/platform/     — the only files touching browser APIs (storage)
js/ui/           — DOM rendering & interaction
```

**Refactor in progress:** app.js is being split into the three layers above;
whatever hasn't moved yet still lives in app.js. Put new code in a module.
`js/core/` may not import from `ui/` or `platform/` — dependencies point
inward, and ESLint enforces it (no browser globals in core). See
[docs/architecture.md](docs/architecture.md) § Module map for a
"where do I change X" table and § Porting for the iOS/Android plan.

## Docs

| File | Contents |
|------|----------|
| [CHANGELOG.md](CHANGELOG.md) | Developer record of each release. User-facing notes live in `js/core/releases.js`; steps in dev-workflow.md § Releasing |
| [NEXT.md](NEXT.md) | Session handoff: current state, agreed next steps, loose ends. Rewritten each session |
| [docs/architecture.md](docs/architecture.md) | State shapes, localStorage keys, file internals, key functions |
| [docs/data-model.md](docs/data-model.md) | Unified store schema, store⇄view adapter, future DB design |
| [docs/design-system.md](docs/design-system.md) | Colors, depth/glass system, buttons, typography, guardrails |
| [docs/features.md](docs/features.md) | All implemented features, how each system works |
| [docs/drag-drop.md](docs/drag-drop.md) | Drag & drop deep dive — all three systems, known bugs |
| [docs/roadmap.md](docs/roadmap.md) | Known bugs, backlog, future ideas, product vision |
| [docs/sync.md](docs/sync.md) | Multi-device sync design: command log, conflict rules, rollover idempotency, phases |
| [docs/product-plan.md](docs/product-plan.md) | Product-phase gates and stages: hardening → sync → PWA beta → monetization |
| [docs/dev-workflow.md](docs/dev-workflow.md) | Branch model (`main`/`develop`/`feature/*`), CI checks, GitHub Pages deploy |
| [docs/launch-checklist.md](docs/launch-checklist.md) | What must be true before public/social posting — pursuing gate G4 |

## Code comments

Comment often, but only what the code can't say. The comments are what stop a later session (human or AI) from
"simplifying" something back into a known bug.

- **The why, not the what:** a bug it prevents, a platform quirk, a design call, a trap. Never narrate obvious lines.
- **Date decisions and point to the rest:** "(maintainer, 2026-12)", "see docs/drag-drop.md". One home per explanation:
  a file header doesn't retell a doc, it links to it.
- **No history for its own sake.** Git and CHANGELOG.md keep it. "Don't reintroduce X: it caused Y" stays, in one sentence.
- **Don't copy values that live in code** ("the 350ms window"): name the constant or where it's set, so a change can't
  make the comment wrong.
- **Change a comment in the same change as its code**, or delete it. A stale comment is worse than none.
- **Tests and checks name the bug they guard** ("Why this exists"), so they aren't deleted as redundant.

## Philosophy & Tone

The app must feel **calm and encouraging** — never stressful or micromanaging.

- Hours:minutes only, no seconds
- "Hours invested" not "wasted" — encouraging language throughout
- Spacious layouts, never cramped
- Guilt-trip messages are reflective questions, not attacks
- **No emojis, anywhere in the app** (maintainer, 2026-12-15): every icon is a Phosphor icon from `icons.svg` (see [docs/design-system.md](docs/design-system.md) § Icons). The emojis still in the app are being replaced (NEXT.md)
- Modals get full attention: the page behind an open modal is inert — no scroll, no clicks, no shortcuts (see [docs/design-system.md](docs/design-system.md) § Modals)
