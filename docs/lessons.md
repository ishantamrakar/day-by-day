# Lessons from Day by Day

Mined from CLAUDE.md, `docs/`, CI config, `scripts/`, and the 116-commit history (2026-04-28 to 2026-11-06).
Stack was vanilla JS ES modules, no build, localStorage, GitHub Pages. No Vite, React, TypeScript or Fastify was ever used,
so stack gotchas below are for what actually ran.

## Working with Claude Code

- **"Stale docs are worse than none."** The CLAUDE.md line telling Claude to update CLAUDE.md and the matching `docs/` file on every change (added `e9c365d`) is why docs track code: nearly every fix commit after it touches `docs/roadmap.md` or `docs/features.md`. It still drifts without a check: CLAUDE.md today says `npm run check` is "lint + html-validate + smoke" while `package.json` also runs two invariant checks and all regression suites.
- **Split CLAUDE.md early.** It reached 442 lines before `e9c365d` cut it to a ~60-line index plus `docs/*.md`. Keep CLAUDE.md to rules, layout and a doc table; push internals into linked files.
- **Manual commits rule** (added `4db39d0`): "Never run `git commit`, `git push`, `git checkout -b`, or open PRs. When work reaches a commit point, output the exact commands (and commit message) for them to run by hand." Kept the maintainer reviewing every commit; read-only git is still allowed.
- **Pipeline rule** (added `bec2cac`): "Never edit `main` or `develop` directly... Prefer small, verifiable steps each with their own commit point." After it, work landed as one-concern commits (`feature/bug-fixes` is 11 commits, one bug each).
- **"Pure move" sessions.** Refactor sessions were told not to fix what they found. They logged 16 bugs to `roadmap.md` instead (`bd6370f`), then the maintainer decided the ambiguous ones ("**Decision:**" entries) and a later branch fixed each with a test. Bugs found mid-refactor and fixed mid-refactor would have been invisible in the diff.
- **Stop and ask on product ambiguity, not on code.** Fixes that change user-visible semantics cite "Per the maintainer's decision" (`0f061c8` session delete hands hours back; `b9f87e4` reload reopens the day modal). Code-level choices were made without asking.
- **Pin, then move.** `e13c770` "pin day-boundary behaviour before extracting it": tests written against unmoved code, then the extraction had to pass them unchanged. Assertions that recorded known gaps were labelled as such, so fixing them later was a visible test edit (`267b6e4` "Two assertions that pinned the old loss are updated").
- **Commit bodies as evidence.** The refactor commits each end with a line count and a check result ("app.js 6986 -> 6732 lines. No behaviour change; all 4 regression suites pass."), and say how anything uncovered by tests was verified ("Verified in a browser, since focus mode has thin regression coverage"). Ask for this format; it makes `git log` the audit trail.
- **Say why a check exists, in the check.** `scripts/check-*.mjs` and `eslint.config.js` open with a comment naming the bug that prompted them. Future sessions then don't "simplify" them away.
- **Parallel sessions on one big file conflict.** A cloud session's `feature/extract-day-logic` (Claude-Session trailer in `e13c770`) merged into `refactor/modularize-app` with conflicts in `app.js` (`3f66426`). Inferred: run parallel sessions only on disjoint files.
- **Instruct against defaults explicitly.** "Do not use Claude's default purples/ambers. Every color must come from this palette." (`docs/design-system.md`) was needed from v0.6 on to keep generated UI on-palette.

## Repo and tooling

- Layout: `index.html`, `style.css`, `app.js` (entry module, composition root), `js/core/` (pure domain logic), `js/platform/storage.js` (only browser-API file), `js/ui/` (DOM), `scripts/` (Node tooling and tests), `docs/`.
- `package.json` has devDependencies only (`eslint`, `globals`, `html-validate`, `playwright`). Description says so, so nobody adds a runtime dep thinking there is a bundler.
- `npm run check` = lint, `check:state-sync`, `check:configure-tdz`, `validate:html`, smoke, regression. (`check:all`, which ran regression a second time, was removed 2026-12: the deploy gate paid ~3 extra minutes for it.)
- `npm run serve` = `python3 -m http.server 8000`. Tests spawn the same server on their own ports (8123 smoke, one per suite), so there is no Node server dependency.
- ESLint config is "errors only" (`no-undef`, dupe keys, unreachable). Its first run (`a66f549`) found two real ReferenceErrors in the cross-card drag path. Permissive lint caught real bugs with zero style churn.
- `html-validate` with `recommended` minus `no-implicit-button-type` and `text-content`, which were noise for this markup.
- CI (`ci.yml`) runs on PRs **and** pushes to `develop`/`main`, `npm ci` (lockfile strict), caches `~/.cache/ms-playwright` keyed on `package-lock.json`. Chromium download was most of the runtime.
- Deploy (`deploy.yml`) has its own `verify` job that `deploy` needs. Added `6c132b4` because the deploy workflow fires on any push to `main`, including admin merges that skip PR checks.
- `run-regression.mjs` runs every suite and reports all failures, instead of `&&`-chaining which hides everything after the first.
- Branches: `main` (prod, protected), `develop`, `feature/*`. `main` was merged back into `develop` once (`14c3d7b`) after direct merges; keep the two in sync after every release.

## Stack-specific gotchas

- **ES modules over `file://`.** Problem: switching `app.js` to `type="module"` (`a772cfd`). Symptom: blank page, CORS error. Fix: always serve over HTTP; it is the first line of CLAUDE.md's stack note.
- **localStorage is per origin.** `file://`, `localhost:8000` and the Pages URL each have separate data. Symptom: "my data is gone" after switching (`54c9d07`). Fix: export at the old origin, import at the new one; documented with a warning box in CLAUDE.md.
- **Safari private mode throws on `setItem`.** Fix: `js/platform/storage.js` wraps every call; reads return `null` on failure, writes swallow.
- **TDZ in object literals.** Problem: `X.configure({ fn })` evaluated before a later `const { fn } = Module`. Symptom: boot crash "Cannot access X before initialization" (`75a72eb`, again `863673e`). Fix: `get fn() { return fn; }` or a hoisted function declaration; guarded by `check:configure-tdz`.
- **try/catch hides init-order bugs.** A module-load read of injected storage threw, the catch defaulted to "open", and the saved preference was silently ignored (`75a72eb`). Do not wrap boot-time reads in catch-all handlers.
- **Captured state goes stale.** Injecting `state` by value into a UI module means a drag mutates yesterday's array after rollover. Fix: inject getters; `js/ui/drag.js` reads through a Proxy so destructuring cannot capture it (`0d60089`).
- **Playwright `page.mouse` omits `isPrimary`/`pointerType`.** Symptom: `setPointerCapture`-based drag does nothing in tests. Fix: verify drag in a real browser; confirmed against the pre-refactor build that the test, not the code, was at fault (`0d60089`).
- **Animating blur.** Writing `left`/`top` on three `blur(60px)` divs every frame re-rastered full-screen blurs and every `backdrop-filter` card (`2459152`). Fix: static blur, motion only via `transform`/`opacity` on a wrapper, throttle to 24fps, pause on `document.hidden`.
- **`backdrop-filter` on a moving drag ghost** leaves XOR-style paint trails. Fix: opaque background, move with `transform` (`docs/drag-drop.md`).
- **`querySelector('.selected')` is DOM order, not pick order.** FIFO deselect evicted the wrong item (`ed7e568`). Fix: keep selection in a `Set`, which preserves insertion order.
- **`<input step=1>` does not constrain typed values.** Fix: round in the handler too (`6aeac10`).
- **Local date, never UTC.** `getTodayString()` builds `YYYY-MM-DD` from local fields; date math anchors at `T12:00:00` to avoid DST edges (`d6e3783`).
- **Browser Notification API** permission worked but delivery was unreliable across browsers; removed entirely (`0891587`). Do not build on it for a web app.

## Data and state

- **Running accumulators are permanent.** `category.totalHours` is `+= delta`, never recomputed. Every leak was forever: four in `9e08e43`, a legacy-key-only save in `6c132b4`, delete paths in `e2d8348` and `0f061c8`, overnight sessions in `858dfd4`. Rule adopted: every create path has a matching delete path that subtracts, and undo re-adds exactly what was removed (the accumulate function returns the applied delta, stored on the undo entry).
- **A total you can't check, you can't trust: record the deltas.** Patching each leak above one by one never ended, because nothing could say a total was wrong. Since 2026-12-10 every hours change goes through one door that appends an entry (`js/core/ledger.js`), and a reconcile after every regression suite proves the totals equal the entries. Routing every path through one door made the inconsistencies the patches had left plain to see: a focus session's distraction share skipped its area, a deleted distraction kept its hours there, a re-filed task left its hours behind, and a clamp at zero would have hidden any total that went negative.
- **Record what was actually applied.** Sessions store `goalHoursAdded` (after the 24h cap), so delete hands back the exact amount rather than recomputing (`0f061c8`).
- **Migrate in reversible steps.** Store migration was 5 commits (`73071fd` to `b71aedf`): build store only, then route one entity type per step. `migrateToStore()` is idempotent; legacy keys kept as a one-version backup and still written today.
- **Live views over a normalized store.** Store is source of truth; `state.goals` etc. are views carrying `_eid`, reconciled on save. Let the existing UI code stay untouched through the migration.
- **IDs for references, snapshots for audit rows.** Sessions store `category` as an id (rename shows everywhere) but `goalName` as a snapshot (goal may be deleted).
- **Tombstone, don't delete.** Deleted life areas get `deleted: true` so history still resolves and the defaults merge cannot resurrect them (`9e08e43`).
- **One shape for "empty".** Enter stored `category: null`, the + button stored `'general'`; reads coped, data did not (`2017398`). Normalize on write.
- **One function per transformation.** Promote/demote copies dropped `hours`/`progress` (`0f15fa4`) then `prevHours` across six sites (`267b6e4`). Fix: `goalToBacklogItem` / `backlogItemToGoal` in `js/core/backlog.js`, used by every route.
- **Two code paths for one event drift.** Day rollover has two (reload on a later date; tab open past midnight). The midnight path had an inline copy of `buildCarryover` (`e0f6a3c`) and overnight sessions were credited on one path only (`858dfd4`). Share the function and test both paths.
- **Exactly one place may clear pending data.** `rescueCarryoverToBacklog()` is the only clearer of `_carryover`, so no exit path drops unfinished tasks.
- **Idle days are still saved.** Summarizing "yesterday" from raw state showed blank days after gaps (`be57756`). Walk history back to the last day with work.
- **Export = every app key, verbatim.** Backup is schema-agnostic, so old backups import across store versions and migration runs on next boot.

## Testing and debugging

- **Tests that paid:** data-integrity suites only (`scripts/test-*.mjs`), driving the real UI in headless Chromium. `test-hours` found a real bug the day it was written (`6c132b4`). `test-growth` caught the sidebar init-order bug (`75a72eb`) and the boot-toast regression (`966f9f6`). UI behaviour was deliberately excluded: "flaky UI tests get ignored."
- **The smoke test paid most per line.** 80 lines: serve, load, fail on any console error, assert the public API exists. It caught the first `configure()` TDZ boot crash.
- **Grep-based invariant checks paid.** `check-state-sync` (every `state =` reassignment paired with `CoreState.setState` within 2 lines) was written after "Reset day" shipped the desync (`0d60089`). Use a script when ESLint cannot express "only when unpaired."
- **Checks have blind spots; test the check.** `check-configure-tdz` missed multi-line destructuring and let the same boot crash through one commit later (`863673e`). Each new check was verified against the bug it targets.
- **Mutation-verify important fixes.** `e0f6a3c`: break `buildCarryover`, confirm both day-boundary suites fail (9 and 6 checks), restore.
- **Fake clocks for time bugs.** `page.clock.install` / `fastForward` / `setSystemTime` drive midnight rollover, multi-day gaps, the 1-hour attention check, and laptop sleep (`test-day-logic`, `test-checkpoints`).
- **Seed state, then reload.** Fixtures write raw localStorage keys and reload, "exactly as if the app had last been closed on `day.date`", exercising the real migration and boot path.
- **Expose a read API for tests.** `window.DayByDayApp.getState()/getGoals()/getStore()` lets tests assert on data without scraping DOM.
- **Fail on console errors inside data tests**: "A page error during a data test invalidates whatever it claims to prove." (`harness.mjs`)
- **Pure core is unit-testable in Node.** Once `js/core` took data as arguments, cases ran via `node --input-type=module -e "import ..."` with no browser (`2d0b321`, 19 cases verified identical).
- **What did not pay:** a direct drag fix. The cross-card drag bug stayed open from `e9c365d` to `54c9d07`, was never fixed directly, and most likely went away with the blob perf work. Inferred: suspect rendering load before rewriting input handling.
- **Mechanical rewrites corrupt text.** Regex `ctx.` prefixing broke string literals (`0d60089`) and an object key (`4d1079c`). Fix: tokenizer that skips strings and comments, then prove the move by stripping the prefix and diffing against the original.

## Mistakes we made more than once

- **Duplicated logic drifting** (`4db39d0`, `b6bec80`, `0f15fa4`, `267b6e4`, `4d1079c`, `e0f6a3c`). Rule: the second copy of a transformation becomes a shared function in the same commit.
- **Accumulator leaks** (`9e08e43`, `6c132b4`, `e2d8348`, `0f061c8`, `858dfd4`). Rule: every mutation of a running total gets a regression test covering create, edit, delete and undo.
- **Init order / TDZ** (`b71aedf` `_prevDayForModal`, `75a72eb`, `863673e`). Rule: wiring happens in one composition root; late bindings are getters; a script checks it.
- **Day boundary bugs** (`c2bf4a9`, `d6e3783`, `b71aedf`, `be57756`, `6aeac10`, `b9f87e4`, `858dfd4`). Rule: any change near rollover runs `test-day-logic` on both paths with a fake clock.
- **Day modal width tuned three times** (`53f5a25`, `ed7e568` 680 to 900px, `6aeac10` 900 to 882px). Inferred rule: size modals from content (`auto-fit` grid) instead of magic widths; `6aeac10` also replaced three lockstep sidebar numbers with CSS variables.
- **The check script that didn't check everything.** `npm run check` skipped regression until `a772cfd`, which is how the growth-toast regression reached CI. Rule: the local check and CI run the same command.

## Rules for the next project

- Set up lint, smoke test, CI and a gated deploy on day one. Here it came after 22 commits and 7 weeks on `main`, and found live bugs immediately.
- Write commit messages with a body from commit one: what broke, why, how verified. Early ones ("fix time sync issues and aesthetics", 600 lines) are useless for mining.
- Define the core/platform/UI boundary before the main file grows. `app.js` reached 7113 lines before the split took ~25 commits over two months.
- Enforce architecture with lint, not docs: "a documented-only boundary decays." Lint rejected the first `js/core` storage import, correctly (`9eb110b`).
- Pass data into domain functions as arguments and inject storage at a composition root (`configureStorage`), so core runs headless in Node.
- Version the store from the first save and ship each schema change with a forward-only, tested migration (`product-plan.md` standing rule 3).
- Scope automated tests to invariants where a regression silently corrupts data; verify visual behaviour by hand and say so in the commit.
- Keep refactors behaviour-neutral; log bugs found during them and fix each in its own commit with a test.
- Give each recurring hazard a named `npm run check:*` script whose header names the incident.
- Use one source of truth for "what does check run" and generate CLAUDE.md's description from it, or omit the description.

## Snippets worth copying

CLAUDE.md header lines that changed behaviour:

```markdown
> **For Claude:** Update this file and the relevant `docs/` file whenever you add a feature, fix a bug, or restructure code. Stale docs are worse than none.
>
> **Commits are manual.** The maintainer makes every git commit and push themselves. Never run `git commit`, `git push`, `git checkout -b`, or open PRs. When work reaches a commit point, output the exact commands (and commit message) for them to run by hand.
>
> **Workflow (required).** Never edit `main` or `develop` directly. Branch `feature/<name>` off `develop`; verify with `npm run check` before handing over. Prefer small, verifiable steps each with their own commit point.
```

ESLint flat config block that makes the portability boundary a build error:

```js
{
  files: ['js/core/**/*.js'],
  languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: {} },
  rules: {
    'no-undef': 'error',
    'no-restricted-globals': ['error',
      { name: 'window', message: 'js/core must stay portable: use js/platform.' },
      { name: 'document', message: 'js/core must stay portable: no DOM.' },
      { name: 'localStorage', message: 'js/core must stay portable: use js/platform/storage.js.' },
    ],
    'no-restricted-imports': ['error', { patterns: [
      { group: ['../ui/*', '../platform/*'], message: 'dependencies point inward.' },
    ] }],
  },
},
```

Deploy gated on its own checks, so admin merges cannot skip them:

```yaml
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: playwright-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
      - run: npx playwright install --with-deps chromium
      - run: npm run check
  deploy:
    needs: verify
```

Run every suite, report every failure:

```js
const failed = [];
for (const suite of SUITES) {
  const code = await new Promise((r) => spawn(process.execPath, [suite], { stdio: 'inherit' }).on('close', r));
  if (code !== 0) failed.push(suite);
}
if (failed.length) { console.error(`${failed.length}/${SUITES.length} failed:`, failed); process.exit(1); }
```

Test harness check helper: compare JSON, log every assertion, collect instead of throwing:

```js
function check(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) console.log(`  ✓ ${label}`);
  else { console.log(`  ✗ ${label}\n      expected: ${e}\n      actual:   ${a}`); failures.push(label); }
}
```

Storage seam that never throws (Safari private mode):

```js
export function storageGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
export function storageSet(key, value) { try { localStorage.setItem(key, value); } catch { /* quota or private mode */ } }
```

Deferring a late binding in an injected context:

```js
Sidebar.configure({
  get setupSidebarBacklogDrag() { return setupSidebarBacklogDrag; }, // declared later; a plain ref throws at boot
  get state() { return state; },                                     // reassigned on rollover; never capture by value
});
```
