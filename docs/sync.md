# Multi-device Sync — Design

→ [CLAUDE.md](../CLAUDE.md) | [product-plan.md](product-plan.md) | [data-model.md](data-model.md) | [architecture.md](architecture.md)

*Decided 2026-12-02. Status: **design only — nothing built.** Read this before touching the save path, the store schema, or day rollover.*

## Goal

The same data on laptop and phone, kept in step automatically, **without giving up offline use** (standing rule 1 in
product-plan.md: the app always works with zero account and zero network). Simple to reason about, testable in
`js/core`, and able to grow from one user to many without a redesign.

## Decision: server-authoritative command log + sync token

The standard pattern for offline-capable task apps (Todoist's public Sync API is the closest analogue):

1. The device keeps its **local store** as today. The UI reads and writes it, so the app stays instant and offline-capable.
2. Every change is a small **command** with a unique id, applied locally at once and appended to an **outbox**.
3. When online, the device sends its outbox to **our own server**, which applies commands in arrival order. That order is the
   one true order, so device clocks never decide anything.
4. In the same round trip the device receives **every change since its last sync token** and applies them.
5. Retries are safe: the server ignores a command id it has already seen.

### Considered and not chosen

| Option | Why not |
|---|---|
| Upload the whole store, last write wins | Simple, and silently loses one device's changes. Exactly the G2 failure mode |
| Per-device logs in Google Drive (no server) | Workable for one user, but each device merges everyone's files and device clocks order events. Weaker than a server, and Google sign-in friction on iOS |
| Firebase Firestore offline persistence | Fastest start, but data format and future tied to one vendor's pricing |
| CRDT libraries (Automerge, Yjs) | Built for collaborative text; heavy for one person's tasks and hours, and a dependency in a no-build app |
| Hosted sync engines (Replicache/Zero, PowerSync, ElectricSQL) | Same pattern as ours, with more moving parts than a single-user app needs |

## Commands

Envelope, same for every command:

```js
{ id /* uuid, idempotency key */, device /* device id */, seq /* per-device counter */,
  at /* device clock, informational only */, type, payload }
```

Initial catalogue (names may change; the *rules* in the next section are what matter):

| Type | Payload | Notes |
|---|---|---|
| `entity.create` | full entity incl. client-made `id` | Ids are minted on the device, so an offline create needs no server round trip |
| `entity.set` | `{ id, fields: { name?, progress?, category?, repeatable?, … } }` | Field-level, not whole-entity |
| `entity.addHours` | `{ id, delta, category }` | Hours are **always deltas**, never totals |
| `entity.delete` | `{ id }` | Leaves a tombstone |
| `day.order` / `backlog.order` | `{ day?, ids: [...] }` | Membership + order of a list |
| `day.rollover` | `{ fromDay, toDay, carried: [...] }` | See § Day rollover |
| `category.create` / `.set` / `.archive` | category fields | `totalHours` is never sent |
| `session.add` / `session.delete` | session record with an `id` | Sessions need ids (today keyed by timestamp) |
| `journal.add` / `.set` / `.delete` | `{ id, date, kind, text }` | Journal items need ids (today plain arrays per date) |
| `garden.choose` | one garden action `{ type: convert \| clear \| replant \| place, on, …fields }` | Today each is appended to `daybyday_garden` (2026-12-16, [data-model.md](data-model.md) § Garden choices). Append-only, so it maps one to one |

### Conflict rules

- **Fields:** the later command in server order wins, per field. A rename on the phone and a progress change on the laptop
  both survive.
- **Counters:** hours are deltas and simply add up, in any order. A life area's `totalHours` becomes **the sum of its hour
  deltas, cached in the store**. This deliberately reverses the "running accumulator, never recompute" rule in
  roadmap.md; the cache can now be rebuilt and checked. **Since 2026-12-10 this holds locally:** every hours change is
  an entry in the hours record (`daybyday_ledger`, [data-model.md](data-model.md) § Hours record), each one an
  `entity.addHours` delta in all but name (`{ entity: ledgerId, delta100, category }`, plus the day, source and session),
  and `reconcileHours()` proves each area's `totalHours` equals the sum of its deltas. Corrections to a past day
  (2026-12-10) are entries too (`source: 'correction'`, with the reason), never edits of the archive, so two devices
  correcting the same day both keep their change: deltas add.
- **Deletes win:** a command on a tombstoned id is ignored, so a deleted task can't come back from another device.
- **List order:** the later `*.order` wins for the whole list. Ids in it that no longer exist are dropped, and ids that exist
  but are missing are appended. Acceptable for one person; finer-grained ordering only if it ever bites.
- **Garden choices replay, they don't merge:** `daybyday_garden` (2026-12-16) is an append-only log, and the garden is
  recomputed from history plus the log in server order. Two devices' choices interleave. One that no longer fits (the
  plant was converted on the other device, the points were spent there) is skipped by `computeGarden` and listed in
  its `skipped`, so no special conflict rule is needed. **To fix at S2:** a replanted seedling's id comes from its
  action's index in the log, which merging can shift. Under sync it must come from the command's own `id`.

### Device-local, never synced

`daybyday_layout`, `daybyday_sidebar`, `daybyday_place` (the Garden's city; it does ride along in backups, and a device in another time zone ignores it: `resolvePlace` in js/core/places.js), `daybyday_visitors` (when rare creatures last came to the garden), the in-progress focus session snapshot (`daybyday_focus_session`; only the finished
session syncs, as `session.add`), and the sync bookkeeping keys below. The device id must **not** be carried by
export/import, or a restored backup would clone another device's identity.

## Day rollover

The sharpest edge. Each device detects midnight on its own, so two devices could both carry yesterday's goals into today and
**duplicate them**. Rollover must therefore be idempotent:

- One `day.rollover` command per `toDay`. The server keeps the first and rejects later ones, and the losing device adopts
  the winner's result when it syncs.
- Carried items get ids derived deterministically from `(source id, toDay)`, so even a replayed rollover can't mint duplicates.

**This affects the rollover edge-case work happening now:** write that code so a rollover is one pure, repeatable function
of `(store, fromDay, toDay)`. Then it becomes this command later without a rewrite.

## Sync protocol

One endpoint does it all, which keeps the failure modes few:

```
POST /sync
  → { device, token, commands: [ ...outbox ] }
  ← { accepted: [ids], rejected: [{ id, reason }], changes: [ ...commands since token ], token }
```

A device's first sync gets a **snapshot** plus a token instead of the full history. The server writes snapshots
periodically, which is also how the command log stays small (compaction).

Client keys: `daybyday_outbox` (pending commands), `daybyday_device` (device id), `daybyday_sync` (token, last-synced time).

## Where code goes

| Layer | Module | Does |
|---|---|---|
| `js/core/commands.js` | `apply(store, cmd)` | Pure. The only way the store changes. **Also runs on the server** (Node), so client and server can't disagree |
| `js/core/sync.js` | outbox, merge of incoming changes, rebase of pending local commands | Pure |
| `js/platform/sync-transport.js` | `fetch` to `/sync` | The only network code |
| `js/ui/` | calm status line ("Synced · 2 min ago" / "Offline — saved on this device") | Never blocks, never alarms |

## Server (minimal)

- One `commands` table: `server_seq` (bigserial), `user_id`, `id` (uuid, unique), `device`, `type`, `payload` (jsonb),
  `at`, `received_at`. Plus a `snapshots` table. The relational schema in data-model.md § Future database schema becomes
  an optional read model built from commands, not the source of truth.
- Node, so it imports `js/core/commands.js` unchanged to validate and build snapshots.
- Hosting: open question (see below). Free tier is fine for one user.

### Sign-in

Sign-in answers **who you are** and gives each person a stable `user_id`. It does not encrypt anything. Keep the layers apart:

| Layer | Done by | Protects against |
|---|---|---|
| Authentication (who are you?) | Magic link, Sign in with Apple / Google | Someone pretending to be you |
| Authorization (what may you see?) | Server returns only rows where `user_id` matches the signed-in user | Other users reading your data |
| Transport + at-rest encryption | HTTPS; database encryption | Network snooping, a stolen disk |
| End-to-end encryption | Keys that never leave the user's devices | The operator (us), a breached server, legal requests |

Without end-to-end encryption, whoever runs the server can read synced data, whatever sign-in method is used.

- **S3 (maintainer only):** magic-link email (product-plan.md Stage 2). Simplest, no Apple/Google developer setup.
- **S4 (beta users, mostly on phones):** add Sign in with Apple and Google for one-tap sign-up. The app never stores passwords, users
  get a verified email, and Apple offers a private relay address. Pick an auth service that maps all three to **one** `user_id`,
  so adding a provider is configuration, not redesign.
- **Native iOS later:** App Store rules require an app that offers Google sign-in to also offer a privacy-focused equivalent,
  in practice Sign in with Apple. Plan for both from S4.
- **Journal privacy is a separate decision from sign-in**: settle it before beta users' journal entries reach the server (see
  Open questions).

## Phases

| # | What | When | Gate |
|---|---|---|---|
| S0 | This design; rollover written as a pure repeatable function | Now | — |
| S1 | Retire the legacy localStorage keys (closes G3) | After 2027-01-01 | G2's 30-day window closed clean |
| S2 | **Command layer, local only.** Every save produces commands and the outbox fills, but nothing is sent. Hours become deltas; sessions and journal items get ids | Jan 2027 | S1; pinned with regression tests first |
| S3 | Personal server + `/sync`, laptop ↔ phone | ~Feb 2027 | S2 has run clean for a few weeks |
| S4 | PWA install on the phone; beta users get sync from day one | After S3 | Stage 1 in product-plan.md |

**S2 migration path, cheapest first:** the existing reconcile step (`syncDayToStore` / `syncBacklogToStore` in
`js/core/store.js`) already diffs views against the store by entity id. Make it *emit* `create` / `set` / `delete` commands
instead of writing directly. Hours changes need no diff: the hours record's entries (2026-12-10, `js/core/ledger.js`)
already are the `entity.addHours` commands, written by the one door every change goes through; S2 gives them a device
and seq and puts them in the outbox. Its `ledgerId` already survives promote/demote, which is the stable id that
`entity.addHours` needs. Then replace diff-generated commands with
explicit ones where intent matters (rollover, promote/demote, undo). Today promote/demote mints a new entity; under sync
that is a delete + create, which is acceptable but worth keeping as one id later.

## Testing

- **Convergence:** generate random command streams on two or three simulated devices, deliver them in shuffled orders, and
  assert every device ends with an identical store.
- **Idempotency:** applying any command twice equals applying it once.
- **Hours invariant:** a category's cached `totalHours` equals the sum of its deltas after any sequence.
- **Rollover:** two devices roll over the same day offline and sync; no duplicates.
- All of these go into `npm run test:regression` as a new `scripts/test-sync.mjs`.

## Open questions

- Hosting and database: managed Postgres (Supabase / Neon) + a small Node service, or a single provider for both?
- Auth service: which one handles magic link + Apple + Google under one `user_id` (and fits the hosting choice)?
- Journal privacy: end-to-end encrypt journal text before it leaves the device (product-plan.md Stage 2 raises this)?
- `daybyday_history` (archived day snapshots): sync it, rebuild it from commands, or retire it with the legacy keys?
- Time zones: is a day the device's local date (today), or a per-user setting once two devices can disagree?
- UI framework: product-plan.md reopens this at sync. Current lean is to stay vanilla, since the UI still reads the local store.
