// Core: persistence keys and schema version.
//
// PORTABLE — no DOM, no browser APIs. These are opaque strings; what backs
// them is js/platform/storage.js's problem, not this module's.
//
// Every key is prefixed `daybyday_` — backup/restore enumerates by that
// prefix (see collectExportPayload), so a new key is included in backups
// automatically as long as it keeps the prefix.

export const STORAGE_KEY = 'daybyday_data';        // legacy: today's state object
export const HISTORY_KEY = 'daybyday_history';     // legacy: archived days, all kept
export const LAYOUT_KEY = 'daybyday_layout';       // card column order
export const BACKLOG_KEY = 'daybyday_backlog';     // legacy: backlog array
export const CATEGORIES_KEY = 'daybyday_categories'; // legacy: categories + totalHours
export const SIDEBAR_KEY = 'daybyday_sidebar';     // 'collapsed' | 'open'
// 'plain' = no background shapes (Settings → Appearance). Absent = shapes on.
// An independent key (2026-12), like the sidebar's: no format change.
export const BACKGROUND_KEY = 'daybyday_background';
// 'light' | 'dark' (Settings → Appearance). Absent = follow the device.
// index.html's head script reads it too, before first paint: keep the name
// in step there.
export const THEME_KEY = 'daybyday_theme';
// 'off' = no good-spell glow across the top (Settings → Appearance,
// 2026-12-15); the "Good spell" words stay. Absent = on.
export const SPELL_GLOW_KEY = 'daybyday_spell_glow';
// The Garden's city: an id from js/core/places.js (Settings → General →
// Your city, 2026-12-16). Absent = the device's time zone stands in. Kept
// for this device, but like every daybyday_ key it rides along in backups;
// a restored city in another time zone is simply ignored (resolvePlace).
export const PLACE_KEY = 'daybyday_place';

// Cards on Today folded by hand: JSON array of data-card-id (js/ui/card-fold.js,
// 2026-12-28). Absent = none. An independent key; like the sidebar's it's
// this device's, but rides along in backups.
export const FOLDED_CARDS_KEY = 'daybyday_folded_cards';

// In-progress focus session. Written while a session runs and cleared on every
// deliberate close, so a value here means the tab crashed or reloaded mid-session.
export const FOCUS_SNAPSHOT_KEY = 'daybyday_focus_session';

// The unified store — the source of truth (see docs/data-model.md). Built from
// the legacy keys above by migrateToStore(); those are still written as a
// one-version backup so the migration stays reversible.
export const STORE_KEY = 'daybyday_store';
export const STORE_VERSION = 2;

// The hours record: every change to tracked hours, append-only (js/core/
// ledger.js). Its own key, not part of the store (2026-12-10): it only grows,
// and an absent key is how boot knows to write the opening balance.
export const LEDGER_KEY = 'daybyday_ledger';

// The garden's choices: an append-only log { v: 1, actions: [...] } of what
// the user did in it (convert, clear, replant, place), replayed on top of the
// garden derived from history (js/core/garden.js readChoices, computeGarden).
// Its own independent key (2026-12-16), which the G2 window allows: the store's
// format doesn't change, and an older version simply never reads it.
export const GARDEN_KEY = 'daybyday_garden';

// When each rare creature last came to the garden, { id: { day, n } }, so "one
// owl every few nights" outlives a reload (js/ui/garden/schedule.js). Its own
// independent key (2026-12-23); losing it only means an owl a night early.
export const VISITORS_KEY = 'daybyday_visitors';

// The prefix backup/restore sweeps. Kept here so it can't drift from the keys.
export const KEY_PREFIX = 'daybyday_';
