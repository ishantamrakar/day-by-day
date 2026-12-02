# Product Phase Plan

→ [CLAUDE.md](../CLAUDE.md) | [roadmap.md](roadmap.md) § Product Vision | [data-model.md](data-model.md) | [launch-checklist.md](launch-checklist.md)

*Written 2026-07. How and when Day by Day goes from personal tool to product. The decision to stay vanilla JS until Stage 2 is deliberate (see "Framework decision" below).*

## What "product phase" actually means

The switch isn't a feature — it's the moment someone who isn't the maintainer depends on the app: their data, their daily habit. That flips every default:

- Data loss goes from "annoying" to unacceptable
- UI churn goes from "rapid iteration" to breaking someone's muscle memory
- A bug is no longer a note in roadmap.md — it's someone's lost journal entry

So the phases below are separated by **gates, not dates**. The calendar never forces a transition; the gates do.

## The gates — enter product phase when ALL of these are true

| # | Gate | Why it matters |
|---|------|----------------|
| G1 | **Personal proof** — 60+ days of genuine daily use; the day-transition modal has real history behind it | If the maintainer's own streak doesn't hold, nobody else's will |
| G2 | **Data integrity clean** — the Known Bugs that touch data (category `totalHours` double-count on carryover, no-backfill) are fixed or consciously accepted; zero data-loss incidents in the last 30 days | Users forgive UI bugs, never lost data |
| G3 | **Data safety shipped** — JSON export/import exists; the unified store has run 30+ clean days and the legacy backup keys are retired | Export is both a trust feature and the future migration tool |
| G4 | **External pull** — at least ~3 people have asked to use it *unprompted* after seeing it | Ship to pull, don't push. If nobody asks, staying personal is success, not failure. Deliberately pursuing this via social outreach? See [launch-checklist.md](launch-checklist.md) first |
| G5 | **Honest time budget** — product means support, onboarding, infra. Decide the weekly hours it's worth *before* strangers depend on it | The finitude philosophy applies to the maintainer too |

## Stage 0 — Hardening (now → gates; still 100% personal)

Everything here pays off even if the product phase never happens.

1. ~~**Fix the data-integrity bugs**~~ — **done 2026-11** (pending release). The original carryover double-count family was fixed 2026-07/08 and `totalHours` no-backfill was accepted; the set the 2026-11 module split surfaced is fixed on `feature/bug-fixes`, each with a regression test. See roadmap.md § Known Bugs (Fixed entries).
2. ~~**JSON export/import**~~ — **done 2026-07** (Settings → Data). Exports every `daybyday_*` key verbatim, so it is both the backup against "Clear browsing data" and the account-migration path in Stage 2.
3. **Retire legacy keys** once the store has a clean month (data-model.md already plans this).
4. ~~**Split `app.js` into native ES modules**~~ — **mostly done 2026-11.** `app.js` is now the entry module and composition root; the code lives in `js/core/` (portable, no DOM, boundary enforced by ESLint), `js/platform/` (browser APIs) and `js/ui/` (DOM), still with no build step. The nudges were the last classic script. Still in `app.js`: the clock, the category archive/delete rules, the active/completed goal filters, and the add-row visibility toggle. See [architecture.md](architecture.md) § Module map.
5. ~~**Formalize the verification scripts**~~ — **done 2026-08.** Data-integrity suites (`scripts/test-*.mjs`, five as of 2026-11) run via `npm run test:regression`, wired into CI and the deploy gate. Scoped to invariants where a regression loses or corrupts data, not UI behaviour. See [dev-workflow.md](dev-workflow.md) § Regression suites. Still open: crash-recovery and idle-check coverage.
6. **Day-rollover edge cases** — timezone/clock-backwards and laptop-asleep-across-midnight **fixed 2026-12** (`test-rollover-edges.mjs`); multi-tab in progress (one active tab, decided 2026-12-02). Write the rollover as one pure, repeatable function of `(store, fromDay, toDay)` so it can become sync's idempotent `day.rollover` command (sync.md § Day rollover).

**Exit:** G1–G3 all true. **Target window:** through ~Sep 2026, alongside daily use — but gates rule, not the calendar.

## Stage 1 — Private beta as a PWA (first product step)

Roadmap Phase 2. Goal: **5–15 trusted users, still zero backend, zero accounts.** Their data lives in their browser exactly like yours does.

- `manifest.json` + service worker: installable, offline-capable (cache-first static shell — trivial since there's no API)
- Multi-tab safety (`storage` event listener or a single-tab lock) — the first thing real users hit that the maintainer never does
- **First-run experience** — empty states and a gentle intro; today the app assumes the maintainer's knowledge
- Store **migration runner** keyed on `store.version` — beta users will cross schema changes
- In-app feedback link (mailto or GitHub issue link is enough)
- Distribution: GitHub Pages already deploys `main`; beta users just get the URL

**Success metric:** ≥5 people still using it after 3 weeks, unprompted.
**Decision point after:** if retention is real and people ask for *sync* — proceed to Stage 2. If not, the app stays a great personal tool + PWA, and that's a fine terminal state.
**Effort guess:** 2–4 weeks part-time.

## Stage 2 — Accounts + sync (the real product line)

> **Resequenced 2026-12-02.** The maintainer needs laptop ↔ phone sync for their own use, so the *sync* work moves ahead of the Stage 1 beta instead of waiting for beta demand: a personal server first, then the PWA beta ships with sync from day one. Design, phases and gates are in [sync.md](sync.md). The bullets below are updated to match; accounts for *other* users still wait for Stage 1 pull.

Only entered on demonstrated Stage-1 pull. This is the expensive door.

- **Backend:** our own small server with a command log (sync.md § Server). Postgres may be managed (Supabase / Neon), but the sync protocol is ours, not a vendor's. The relational schema in data-model.md becomes a read model, not the source of truth
- **Auth:** magic-link email (calm, passwordless — fits the philosophy)
- **Sync model:** local-first. localStorage stays the working copy. Every change is a command in an outbox; the server orders commands and returns changes since a sync token. Last-write-wins **per field**, hours as deltas, deletes win (sync.md § Conflict rules)
- **Migration:** Stage-0 export/import becomes "import my existing data into my account"
- **Privacy stance decided up front:** journal entries and session reflections are intimate. Minimum: encryption at rest + a written policy. Consider E2E-encrypting journal text — a real differentiator for this kind of app
- **Framework decision reopens here** (and only here): sync introduces loading/error/conflict UI state, which is where declarative rendering earns its cost. If adopted, do the framework and data-layer migrations together — Preact/Svelte before React for footprint. Never rewrite twice
- **Never break local-only mode:** an account must stay optional forever. Free local, paid sync is the natural split

**Effort guess:** 1–2 months part-time + ongoing ops. First real money cost (domain, email, hosting past free tier).

## Stage 3 — Monetization + native (roadmap Phases 3–4)

- **Pricing:** one-time purchase aligns with the finitude philosophy; sync's recurring cost argues subscription. Likely hybrid: free local-only forever, modest subscription for sync + AI nudges
- **Native SwiftUI port** (roadmap Phase 3) only once the web product proves retention — the `js/core` boundary (no DOM, no browser APIs, enforced by ESLint; see architecture.md § Porting) is what keeps this port feasible
- **AI nudges** (the agentic notification framework big-swing) become the paid differentiator; they need the session/journal corpus that Stages 1–2 accumulate — the activity monitor and `sessions` data are already designed to feed it

## Standing rules (every stage)

1. The app must always work with zero account and zero network.
2. Export is always available, always complete.
3. Store schema changes ship with a forward-only, tested migration.
4. Every product decision is filtered through the tone rule: **does this add anxiety?** If yes, redesign it.

## Timeline sketch (gates rule; dates are orientation only)

| When | What |
|------|------|
| Jul–Sep 2026 | Stage 0 hardening alongside daily use |
| ~Oct 2026 | Gate check G1–G5 |
| 2026-12-02 → 2027-01-01 | G2 30-day clean window (release #18); sync design (sync.md S0) |
| Jan 2027 | Retire legacy keys (G3), then the local command layer (sync.md S1–S2) |
| ~Feb 2027 | Personal sync server, laptop ↔ phone (S3) |
| After S3 | Stage 1 PWA private beta, with sync (S4) |
