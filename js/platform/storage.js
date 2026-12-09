// Platform: persistent key/value storage.
//
// PORTING NOTE — this is one of the few files a native build replaces.
// The contract is deliberately minimal so it maps onto any backing store:
//   - keys are opaque strings ('daybyday_*'), values are strings (JSON)
//   - every call is synchronous and total: it never throws, and a failed
//     read is indistinguishable from an absent one (null)
// On React Native, back it with AsyncStorage (async — see the note in
// docs/architecture.md § Porting) or expo-sqlite; on Capacitor, Preferences.
//
// The try/catch on every call is not defensive noise: Safari in private mode
// throws on localStorage.setItem, and a thrown save must never take the app
// down with it.

let storageAvailable = false;
try {
  const k = '__daybyday_test__';
  localStorage.setItem(k, '1');
  if (localStorage.getItem(k) === '1') storageAvailable = true;
  localStorage.removeItem(k);
} catch (e) { /* private mode, disabled cookies, or no localStorage at all */ }

export function isStorageAvailable() { return storageAvailable; }

// One active tab (js/platform/tab-lock.js): a tab that another tab has taken
// over must never write again. Its in-memory day is stale, so any save, even
// a timer's, would overwrite the active tab's work. Stopping writes HERE,
// where every save in the app ends up, makes that a guarantee rather than a
// rule each caller has to remember. One-way: only a reload makes a tab
// active again.
let writesStopped = false;
export function stopWrites() { writesStopped = true; }
export function canWrite() { return !writesStopped; }

// Sandbox (the first-run tour, js/ui/tour.js): while one is active, every
// read and write below goes to an in-memory Map seeded with example data, and
// real storage is never touched. Because every save in the app ends up here,
// the tour's example tasks can't leak into the user's real data, whatever
// code path saves them. Ending a tour reloads the page, which discards the
// Map; closing the tab mid-tour discards it just the same.
let sandbox = null; // Map<string, string> | null

export function startSandbox(seed) {
  sandbox = new Map(Object.entries(seed || {}));
}
export function isSandboxed() { return sandbox !== null; }

// Writes straight to REAL storage, even inside a sandbox: only for what must
// outlive the tour (the "onboarded" marker).
export function realStorageSet(key, value) {
  if (writesStopped) return;
  try { localStorage.setItem(key, value); } catch (e) { /* quota or private mode */ }
}

export function storageGet(key) {
  if (sandbox) return sandbox.has(key) ? sandbox.get(key) : null;
  try { return localStorage.getItem(key); } catch (e) { return null; }
}

export function storageSet(key, value) {
  if (writesStopped) return;
  if (sandbox) { sandbox.set(key, String(value)); return; }
  try { localStorage.setItem(key, value); } catch (e) { /* quota or private mode */ }
}

export function storageRemove(key) {
  if (writesStopped) return;
  if (sandbox) { sandbox.delete(key); return; }
  try { localStorage.removeItem(key); } catch (e) { /* nothing to undo */ }
}

// Every key this app owns, for backup/restore. Enumeration is the one
// operation that isn't a simple get/set, so it lives here rather than
// forcing callers to reach for localStorage directly.
export function storageKeysWithPrefix(prefix) {
  if (sandbox) return [...sandbox.keys()].filter(k => k.indexOf(prefix) === 0);
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf(prefix) === 0) out.push(k);
    }
  } catch (e) { /* enumeration unavailable — treat as empty */ }
  return out;
}
