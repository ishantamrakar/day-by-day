// Core: the hours record (the ledger). Every change to tracked hours, as an
// append-only list of entries, and the proof that the totals add up.
//
// PORTABLE — no DOM, no browser APIs. Storage is injected, like state.js.
//
// The maintainer's rule (2026-12-10): no tracked time is ever lost or changed
// without a record. Before this, ~19 code paths changed hours with a bare
// `+=` plus a separate category update that clamped at zero, so nothing said
// when or why, and a life area's all-time total couldn't be checked. Now each
// change goes through one door (app.js logHours), which changes the item, the
// area total and appends an entry here in the same call; reconcile() proves
// the two still agree. Schema and invariants: docs/data-model.md § Hours
// record. scripts/check-hours.mjs fails the build on an hours assignment
// outside the door.

import { LEDGER_KEY } from './keys.js';
import { genId } from './store.js';

let storageGet = () => null;
let storageSet = () => {};

export function configureStorage({ get, set }) {
  storageGet = get;
  storageSet = set;
}

// What each entry's `source` means. Kept as a list so a typo at a call site
// throws in makeEntry rather than writing an entry nobody can classify.
export const SOURCES = [
  'timer',       // a focus session's wrap-up (and its shared-time shares)
  'hand',        // added by hand: the Add time window, the finished-task window
  'edit',        // an hours pill typed over (until 2026-12-26; kept for old entries)
  'auto-closed', // a session retired on its own day (js/core/sessions.js)
  'delete',      // an item, a focus session or one added time (`of`) deleted
  'undo',        // the reverse of a delete
  'move',        // hours following an item to another life area
  'opening',     // the balance written the first time the ledger runs
  'example',     // the tour's example tasks (sandbox only)
  // History (2026-12-10, H4b). Past days are frozen: what changes them is an
  // entry here, never an edit of the archive (maintainer).
  'correction',  // hours on a past day corrected, with the user's reason (note)
  'review',      // an auto-closed session looked at and kept as is (0h)
  'past',        // something done on a past day, added on History afterwards (2026-12-28, js/core/additions.js)
  'placed',      // when an 'about' time really happened (0h; `of`: its entry, js/core/hand-times.js)
];

// What an entry is about. 'area' is only the opening balance of a life area:
// it belongs to no item.
export const KINDS = ['task', 'quick', 'distraction', 'area'];

// Hours are stored rounded to hundredths across the app. Entries keep whole
// hundredths (integers), so a sum of thousands of entries never drifts.
export const toHundredths = h => Math.round((Number(h) || 0) * 100);
export const fromHundredths = n => n / 100;

// A day's hours on one item never exceed 24 (the same cap as everywhere else).
// Returns the gain in hundredths after the cap, never negative.
export function cappedGain100(current, add, cap = 24) {
  const now = toHundredths(current);
  return Math.max(0, Math.min(toHundredths(cap), now + toHundredths(add)) - now);
}

// Every item whose hours the ledger tracks carries a `ledgerId`. Not its store
// `_eid`: that changes every time a task crosses between Top 5 and the backlog
// (a new entity is minted each way), while its hours travel with it. The
// ledgerId travels too (js/core/backlog.js copies it), so the entries keep
// adding up to the item's hours wherever it is. Minted lazily: an item that
// never had hours needs none.
export function ensureLedgerId(item) {
  if (!item.ledgerId) item.ledgerId = genId();
  return item.ledgerId;
}

// noArea: the entry changes the item only (the area already holds the hours:
// opening balances of today's items). noItem: the area only (an area's
// opening balance, or hours following an item to another area).
export function makeEntry({ at = Date.now(), day, kind, entity = null, name = '', category, delta100, source, sessionId, note, noArea, noItem, span, of }) {
  if (!SOURCES.includes(source)) throw new Error(`ledger: unknown source "${source}"`);
  if (!KINDS.includes(kind)) throw new Error(`ledger: unknown kind "${kind}"`);
  if (!Number.isInteger(delta100)) throw new Error('ledger: delta100 must be whole hundredths');
  const e = { id: genId(), at, day, kind, entity, name, category: category || 'general', delta100, source };
  if (sessionId) e.sessionId = sessionId;
  if (note) e.note = note;
  if (noArea) e.noArea = true;
  if (noItem) e.noItem = true;
  if (of) e.of = of; // the entry a 'delete' takes away, its 'undo' puts back, or a 'placed' says when
  // When hand-added time happened, if it's known (js/core/hand-times.js).
  if (span) {
    e.startedAt = span.start;
    e.endedAt = span.end;
    if (span.about) e.about = true;
  }
  return e;
}

// Apply an entry to the item and the area it names. The only place in the app
// that writes `.hours` / `.totalHours` for a change (scripts/check-hours.mjs).
// `item` and `category` may be null when the entry doesn't touch them.
export function applyEntry(entry, { item, category }) {
  if (item && !entry.noItem) item.hours = fromHundredths(toHundredths(item.hours) + entry.delta100);
  if (category && !entry.noArea) category.totalHours = fromHundredths(toHundredths(category.totalHours) + entry.delta100);
}

// --- Sums ------------------------------------------------------------------
// Each returns { key: hundredths }.
function sumBy(entries, keyOf, counts) {
  const out = {};
  (entries || []).forEach(e => {
    if (!counts(e)) return;
    const k = keyOf(e);
    if (k == null) return;
    out[k] = (out[k] || 0) + e.delta100;
  });
  return out;
}
// What each life area's all-time total should be.
export const sumByCategory = entries => sumBy(entries, e => e.category, e => !e.noArea);
// What each item's hours should be.
export const sumByEntity = entries => sumBy(entries, e => e.entity, e => !e.noItem && !!e.entity);
// Hours that changed on each day (opening balances excluded: they are a
// starting point, not work done on the day they were written).
export const sumByDay = entries => sumBy(entries, e => e.day, e => !e.noArea && e.source !== 'opening');

// --- Opening balance -------------------------------------------------------
// The first boot with the ledger (no LEDGER_KEY yet, which includes a restored
// backup from before it): one entry per area for its current total, and one
// per live item for its current hours, flagged noArea because the area totals
// already include them. Everything reconciles from that moment on; what came
// before is taken as given. Mutates items: gives each one with hours a
// ledgerId.
export function openingEntries({ categories, items, day, at = Date.now() }) {
  const out = [];
  (categories || []).forEach(c => {
    const d = toHundredths(c.totalHours);
    if (d !== 0) out.push(makeEntry({ at, day, kind: 'area', name: c.name || c.id, category: c.id, delta100: d, source: 'opening', noItem: true }));
  });
  (items || []).forEach(({ item, kind }) => {
    const d = toHundredths(item.hours);
    if (d === 0) return;
    out.push(makeEntry({
      at, day, kind, entity: ensureLedgerId(item), name: item.name || '',
      category: item.category || 'general', delta100: d, source: 'opening', noArea: true,
    }));
  });
  return out;
}

// --- Reconcile -------------------------------------------------------------
// The invariants (docs/data-model.md § Hours record):
//   (a) every life area's totalHours == the sum of its area-counting entries
//       (and is never negative);
//   (b) every live item (today's tasks, quick wins and distractions, and the
//       backlog) has hours == the sum of its item-counting entries, over all
//       days: a task shelved yesterday keeps yesterday's hours;
//   (c) an item with hours has a ledgerId, and no two live items share one.
// Archived days are not checked item by item: they're frozen, and the hours
// they hold are already in (a).
// Returns a list of mismatches; empty means it all adds up.
export function reconcile(entries, { categories, items }) {
  const out = [];
  const byCat = sumByCategory(entries);
  const seenCats = new Set();
  (categories || []).forEach(c => {
    seenCats.add(c.id);
    const actual = toHundredths(c.totalHours);
    const recorded = byCat[c.id] || 0;
    if (actual !== recorded) out.push({ what: 'area', id: c.id, recorded: recorded / 100, actual: actual / 100 });
    if (actual < 0) out.push({ what: 'negative area', id: c.id, actual: actual / 100 });
  });
  Object.keys(byCat).forEach(id => {
    if (!seenCats.has(id) && byCat[id] !== 0) out.push({ what: 'area', id, recorded: byCat[id] / 100, actual: null });
  });

  const byEntity = sumByEntity(entries);
  const seenIds = new Set();
  (items || []).forEach(({ item, kind }) => {
    const actual = toHundredths(item.hours);
    if (actual < 0) out.push({ what: 'negative item', kind, name: item.name, actual: actual / 100 });
    if (!item.ledgerId) {
      if (actual !== 0) out.push({ what: 'untracked item', kind, name: item.name, actual: actual / 100 });
      return;
    }
    if (seenIds.has(item.ledgerId)) out.push({ what: 'duplicate item', kind, name: item.name, ledgerId: item.ledgerId });
    seenIds.add(item.ledgerId);
    const recorded = byEntity[item.ledgerId] || 0;
    if (actual !== recorded) out.push({ what: 'item', kind, name: item.name, ledgerId: item.ledgerId, recorded: recorded / 100, actual: actual / 100 });
  });
  return out;
}

// --- Persistence -----------------------------------------------------------
// null when there is no ledger yet: the caller writes the opening balance.
export function loadLedger() {
  const raw = storageGet(LEDGER_KEY);
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) { return null; }
}

export function saveLedger(entries) {
  storageSet(LEDGER_KEY, JSON.stringify(entries));
}
