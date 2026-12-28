// === Day by Day — Core Application Logic ===
//
// MIGRATION IN PROGRESS: this file is being split into js/core (portable,
// no DOM), js/platform (browser APIs, swapped per target) and js/ui (DOM).
// See docs/architecture.md § Module map. Code still living here has not been
// moved yet; new code belongs in a module, not at the bottom of this file.

import {
  storageGet, storageSet, storageRemove, isStorageAvailable, storageKeysWithPrefix,
  stopWrites, canWrite, startSandbox, realStorageSet,
} from './js/platform/storage.js';
import * as Onboarding from './js/core/onboarding.js';
import { startFirstRunTour } from './js/ui/tour-steps.js';
import { APP_VERSION, LAST_SEEN_KEY } from './js/core/releases.js';
import { showWhatsNewIfUnseen, openWhatsNewModal } from './js/ui/whats-new.js';
import * as TabLock from './js/platform/tab-lock.js';
import { showTabElsewhere } from './js/ui/tab-elsewhere.js';
import { lockPageScroll, unlockPageScroll } from './js/ui/scroll-lock.js';
import { preventZoom } from './js/ui/no-zoom.js';
import {
  intentionsAllMetToday as coreIntentionsAllMet,
  getIntentionFor as coreGetIntentionFor,
} from './js/core/intentions.js';
import {
  getTodayString, getDefaultState, dayHasWork, isNewDay,
  findLastActiveDay as coreFindLastActiveDay,
} from './js/core/day.js';
import {
  STORAGE_KEY, LAYOUT_KEY, BACKLOG_KEY, CATEGORIES_KEY, FOCUS_SNAPSHOT_KEY,
  BACKGROUND_KEY, THEME_KEY, SPELL_GLOW_KEY,
} from './js/core/keys.js';
import { themeChoice } from './js/core/theme.js';
import { setThemeChoice, getThemeChoice } from './js/ui/theme.js';
import * as CoreState from './js/core/state.js';
import * as CoreStore from './js/core/store.js';
import {
  applyBlobColors, DayByDayBlobs, setBlobsOn, blobsOn,
  configureColorSource as configureBlobColorSource,
} from './js/ui/blobs.js';
import * as AddTime from './js/ui/add-time.js';
import { itemTimes, usualStart } from './js/core/hand-times.js';
import { addDays, dayRecord, dayStartMs } from './js/core/history.js';
import * as CoreBackup from './js/core/backup.js';
import * as DayTransition from './js/ui/day-transition.js';
import * as Drag from './js/ui/drag.js';
import * as FocusMode from './js/ui/focus-mode.js';
import { openFocusAnything } from './js/ui/focus-anything.js';
import * as Sidebar from './js/ui/sidebar.js';
import * as Modals from './js/ui/modals.js';
import * as Settings from './js/ui/settings.js';
import * as DoneToday from './js/ui/done-today.js';
import * as Journal from './js/ui/journal.js';
import * as Backlog from './js/ui/backlog.js';
import * as Tasks from './js/ui/tasks.js';
import * as Editable from './js/ui/editable.js';
import * as Summary from './js/ui/summary.js';
import * as CoreSessions from './js/core/sessions.js';
import * as CoreLedger from './js/core/ledger.js';
import {
  isBacklogItemVisible as coreIsBacklogItemVisible,
  backlogVisibleSlotToIndex as coreBacklogVisibleSlotToIndex,
} from './js/core/backlog.js';
import * as CoreCarryover from './js/core/carryover.js';
import * as IntentionsUI from './js/ui/intentions.js';
import { showUndoToast, showNoteToast, dismissUndoToast } from './js/ui/undo-toast.js';
import * as Views from './js/ui/views.js';
import * as AddSheet from './js/ui/add-sheet.js';
import * as CardFold from './js/ui/card-fold.js';
import { mountHistoryPage } from './js/ui/history/history-page.js';
import { configureDay } from './js/ui/history/day.js';
import { configureWeek } from './js/ui/history/week.js';
import { configureMonth } from './js/ui/history/month.js';
import { showTab as showHistoryTab, refreshHistory } from './js/ui/history/history-page.js';
import * as WeekCard from './js/ui/week-card.js';
import * as TodaySpell from './js/ui/today-spell.js';
import * as GardenData from './js/ui/garden/garden-data.js';
import { initTodayGarden, refreshGarden } from './js/ui/garden/today-garden.js';
import { initGardenPage, refreshGardenPage, showGardenPage } from './js/ui/garden/garden-page.js';

// Settings → Appearance: the theme. Before the tab lock, so a second tab
// (which boots nothing else) still follows the device's light and dark; and
// before the tour's sandbox, so the tour shows your theme. Read only: it's
// written from Settings in the active tab.
setThemeChoice(themeChoice(storageGet(THEME_KEY)));

// =========================================================
// ONE ACTIVE TAB — js/platform/tab-lock.js
// =========================================================
// Claimed before anything boots: a tab that isn't active must not load,
// migrate or save anything. When a newer tab takes over later, this one stops
// writing at once (stopWrites) and shows the overlay; "Use here" reloads.
const tab = await TabLock.claimTab({
  // The focus snapshot exists only while a session runs in the active tab. A
  // crashed tab has already released the lock, so its leftover snapshot can't
  // make this check say "busy".
  isBusyElsewhere: () => !!storageGet(FOCUS_SNAPSHOT_KEY),
  onLost: () => {
    stopWrites();
    showTabElsewhere({ onUseHere: TabLock.useHere });
  },
});
if (!tab.active) {
  stopWrites();
  showTabElsewhere({ reason: tab.reason, onUseHere: TabLock.useHere });
}

if (tab.active) (function () {
  'use strict';

  preventZoom(); // phones: fitted to the screen, scroll only (js/ui/no-zoom.js)

  // =========================================================
  // FIRST RUN — the tour runs on a sandbox (js/core/onboarding.js)
  // =========================================================
  // A visitor with no Day by Day data at all gets the first-run tour. It runs
  // the real app on an in-memory copy of storage seeded with a made-up
  // yesterday, so the boot below finds a day to roll over from and opens the
  // real day modal. Nothing the tour does reaches real storage. Must happen
  // before ANY read below.
  //
  // "Replay the tour" (Settings) reloads with ?tour: same sandbox, same tour,
  // and the user's real data is never read or written meanwhile.
  const replay = Onboarding.isReplay(location.search);
  const firstRun = replay || Onboarding.isFirstRun(storageKeysWithPrefix('daybyday_'));
  if (firstRun) startSandbox(Onboarding.mockSeed());

  const MAX_GOALS = 5;
  const MAX_DISTRACTIONS = 5;
  // RING_CIRCUMFERENCE: js/ui/summary.js, next to the only code that uses it.
  // Storage keys and STORE_VERSION: js/core/keys.js (imported above).

  // =========================================================
  // BLOB CONTROLLER — wiring only
  // =========================================================
  // Colour selection: js/core/blob-colors.js. Motion and painting:
  // js/ui/blobs.js. All that remains here is handing the UI module a way to
  // read the colour inputs, so it never reaches into app state itself.
  //
  // The getter body runs on demand, not now — `state` and `categories` are
  // declared further down and would be in the temporal dead zone if this
  // dereferenced them immediately.
  configureBlobColorSource(() => (state && categories) ? {
    focusIds: state.focusCategoryIds || [],
    categories,
    activeCats: activeCategories(),
    getCategoryById,
    today: getTodayString(),
  } : null);

  // Deferred: state isn't loaded yet at this point in the IIFE.
  setTimeout(applyBlobColors, 0);

  // Settings → Appearance: background shapes off. Read after the FIRST RUN
  // block, so the tour (on its sandbox) always shows them.
  setBlobsOn(storageGet(BACKGROUND_KEY) !== 'plain');
  function setBackgroundShapes(on) {
    setBlobsOn(on);
    if (on) storageRemove(BACKGROUND_KEY); else storageSet(BACKGROUND_KEY, 'plain');
  }
  // Settings → Appearance: the good-spell glow off (a class on <html>, so
  // the glow keeps working underneath and comes back as it was).
  const spellGlowOn = () => !document.documentElement.classList.contains('no-spell-glow');
  function setSpellGlow(on) {
    document.documentElement.classList.toggle('no-spell-glow', !on);
    if (on) storageRemove(SPELL_GLOW_KEY); else storageSet(SPELL_GLOW_KEY, 'off');
  }
  document.documentElement.classList.toggle('no-spell-glow', storageGet(SPELL_GLOW_KEY) === 'off');
  function setTheme(choice) {
    setThemeChoice(choice);
    if (choice === 'system') storageRemove(THEME_KEY); else storageSet(THEME_KEY, choice);
  }

  // =========================================================
  // UNIFIED STORE (Phase 3, step 1)
  //
  // One normalized shape every part of the app will read/write:
  //   store = {
  //     version,
  //     entities: { [id]: Entity },        // every task-like thing, by id
  //     days:     { [YYYY-MM-DD]: [id] },  // ordered membership per day
  //     backlogIds: [id],                  // backlog (day-less queue)
  //     categories: [ {id,name,emoji,color,totalHours,vision?} ],
  //     sessions:  [ Session ],            // focus sessions
  //     journal:   { [date]: { successes:[], failures:[] } },
  //     history:   [ archived day snapshot ],   // kept verbatim for now
  //     layout?: ...
  //   }
  //   Entity = { id, type:'goal'|'distraction'|'quickDone'|'backlog',
  //              name, category, hours, progress?, repeatable?, prevHours?,
  //              fromBacklog?, createdAt, updatedAt, completedAt? }
  //
  // This step ONLY builds + persists the store from the legacy keys; the app
  // still reads from the legacy state/backlog/categories. Legacy keys are left
  // untouched as a one-version backup, so the migration is reversible.
  // =========================================================
  // ---- Store: thin bindings over js/core/store.js ----
  // The core module is stateless about *which* store it operates on — every
  // function takes it explicitly, which is what keeps it portable. These
  // wrappers supply this module's live `store` / `state` / `backlog` so the
  // ~40 call sites throughout app.js stay unchanged.
  const hydrateDayType = (day, type) => CoreStore.hydrateDayType(store, day, type);
  const hydrateBacklogFromStore = () => CoreStore.hydrateBacklogFromStore(store);
  const hydrateSessionsFromStore = () => CoreStore.hydrateSessionsFromStore(store);
  const syncDayToStore = (day) => CoreStore.syncDayToStore(store, day, state);
  const syncBacklogToStore = () => CoreStore.syncBacklogToStore(store, backlog);
  const syncSessionsToStore = () => CoreStore.syncSessionsToStore(store, state);
  const saveStore = () => CoreStore.saveStore(store);

  // --- Categories ---
  // Composition root: core modules take storage as an injected dependency so
  // they never import js/platform (the boundary rule — see
  // docs/architecture.md § Module map). Wiring happens here, before any core
  // function that persists is called.
  CoreState.configureStorage({ get: storageGet, set: storageSet });
  CoreStore.configureStorage({ get: storageGet, set: storageSet });
  CoreSessions.configureStorage({ get: storageGet, set: storageSet, remove: storageRemove });
  CoreLedger.configureStorage({ get: storageGet, set: storageSet });
  CoreBackup.configureStorage({
    get: storageGet, set: storageSet, remove: storageRemove,
    keysWithPrefix: storageKeysWithPrefix,
  });

  // initState() loads categories + today's state + backlog, and returns the
  // previous day when it detected a rollover. Returning it beats the old
  // shared `_prevDayForModal`: loading's second output is now visible in the
  // signature rather than arriving as a side effect.
  const _prevDayForModal = CoreState.initState();
  const categories = CoreState.getCategories();

  // `store.categories` is the same array object, so a category change is
  // already live in memory — but the *persisted* store would keep a stale copy
  // until something else happened to save it. Write both.
  function saveCategories() {
    storageSet(CATEGORIES_KEY, JSON.stringify(categories));
    if (typeof store !== 'undefined' && store) saveStore();
  }

  // Thin wrappers over js/core. They supply this module's live state so every
  // existing call site stays unchanged and the core stays free of globals —
  // the rationale for each rule lives with the rule, in js/core/.
  function getCategoryById(id) {
    // Archived categories still resolve — past sessions/journal/pills keep
    // rendering their emoji, name, and color.
    return categories.find(c => c.id === id) || categories.find(c => c.id === 'general');
  }

  // Categories offered in pickers / shown as sidebar cards. Archiving hides
  // an area from daily UI but never deletes it: totalHours and history stay,
  // and it can be restored from the sidebar's Archived section.
  function activeCategories() {
    return categories.filter(c => !c.archived && !c.deleted);
  }

  function archiveCategory(id) {
    const cat = categories.find(c => c.id === id);
    if (!cat || cat.id === 'general') return; // general is the fallback — never archived
    cat.archived = true;
    // Drop it from today's focus if it was focused
    if (state.focusCategoryIds && state.focusCategoryIds.includes(id)) {
      state.focusCategoryIds = state.focusCategoryIds.filter(c => c !== id);
      saveState();
    }
    saveCategories();
    renderSidebar();
    renderBacklog();
    applyBlobColors();
  }

  function restoreCategory(id) {
    const cat = categories.find(c => c.id === id);
    if (!cat) return;
    delete cat.archived;
    saveCategories();
    renderSidebar();
    renderBacklog();
    applyBlobColors();
  }

  // Permanent delete — only reachable from the Archived section, behind an
  // inline confirm. The category becomes a TOMBSTONE (`deleted: true`), never
  // removed from the array: past sessions, journal entries, and history keep
  // resolving its real name/emoji/color via getCategoryById, and the
  // DEFAULT_CATEGORIES merge in loadCategories() can't resurrect it. Only
  // live, still-actionable references move to General: backlog items (they'd
  // become unreachable behind a card that no longer renders) and today's
  // active goals (future logging must not flow into a deleted area).
  // Completed items and all past records stay untouched.
  function deleteCategory(id) {
    const cat = categories.find(c => c.id === id);
    if (!cat || cat.id === 'general') return;
    cat.deleted = true;
    cat.archived = true;

    let backlogTouched = false;
    backlog.forEach(b => {
      if ((b.category || 'general') === id) {
        moveHours(b, 'task', id, 'general'); // its hours go with it, as on any change of area
        b.category = 'general'; backlogTouched = true;
      }
    });
    let stateTouched = false;
    (state.goals || []).forEach(g => {
      if ((g.category || 'general') === id && (g.progress || 0) < 100) {
        // Today's hours follow the task, as on any change of area.
        moveHours(g, 'task', id, 'general');
        g.category = 'general';
        stateTouched = true;
      }
    });
    if (state.focusCategoryIds && state.focusCategoryIds.includes(id)) {
      state.focusCategoryIds = state.focusCategoryIds.filter(c => c !== id);
      stateTouched = true;
    }

    if (backlogTouched) saveBacklog();
    if (stateTouched) saveState();
    saveCategories();
    renderSidebar();
    renderBacklog();
    render();
    applyBlobColors();
  }

  // =========================================================
  // INTENTIONS — state-bound wrapper
  // =========================================================
  // The rule lives in js/core/intentions.js; this binds it to this module's
  // live `state` / `categories`.
  function intentionsAllMetToday() {
    return coreIntentionsAllMet(state, categories);
  }

  // =========================================================
  // DAILY INTENTIONS — wiring only
  // =========================================================
  // Rules (reading, parsing, which survive a change of selection):
  // js/core/intentions.js. The "how much time?" rows under both focus
  // pickers: js/ui/intentions.js. See docs/features.md § Daily intentions.
  //
  // Function declarations, not consts: Sidebar.configure() and
  // DayTransition.configure() pass these by value, and declarations hoist.
  IntentionsUI.configure({ getCategoryById });

  function getIntentionFor(catId) {
    return coreGetIntentionFor(state, catId);
  }

  function makeIntentionFields(getSelected, initial) {
    return IntentionsUI.makeIntentionFields(getSelected, initial);
  }

  // Adding time by hand: js/ui/add-time.js, js/ui/time-picker.js

  // =========================================================
  // HOURS — the one door every change to tracked hours goes through
  // =========================================================
  // The maintainer's rule (2026-12-10): no tracked time is ever lost or
  // changed without a record. logHours changes the item's hours, its life
  // area's all-time total and appends an entry to the hours record
  // (js/core/ledger.js), in one call; reconcileHours() proves they agree.
  // Callers still save their own state (saveState / the history write), as
  // they did before. scripts/check-hours.mjs fails on an hours assignment
  // anywhere else. Schema and invariants: docs/data-model.md § Hours record.
  //
  // No clamp at zero (there was one until 2026-12-10): it hid a total going
  // negative, which now shows up as a reconcile mismatch instead.
  //
  //   item      the goal / quick win / distraction view object (null: area only)
  //   kind      'task' | 'quick' | 'distraction'
  //   delta     hours to add (negative to take away), or delta100 in hundredths
  //   source    one of CoreLedger.SOURCES
  //   day       the day the hours belong to (default: the open day)
  //   category  the area (default: the item's own)
  // Returns the hours actually applied.
  function logHours({ item = null, kind, delta, delta100, source, day, category, sessionId, note, noArea, noItem, span, of }) {
    const d = delta100 != null ? delta100 : CoreLedger.toHundredths(delta);
    // `of`: about an entry, not an amount, so it's written even at 0h.
    if (!d && !of) return 0;
    // getCategoryById falls back to General for an unknown id, so the entry
    // names the area that really took the hours.
    const cat = getCategoryById(category || (item && item.category) || 'general');
    const entity = item ? (noItem ? (item.ledgerId || null) : CoreLedger.ensureLedgerId(item)) : null;
    const entry = CoreLedger.makeEntry({
      day: day || state.date, kind, entity, name: item ? item.name : '',
      category: cat ? cat.id : 'general', delta100: d, source, sessionId, note, noArea, noItem, span, of,
    });
    CoreLedger.applyEntry(entry, { item, category: noArea ? null : cat });
    ledger.push(entry);
    CoreLedger.saveLedger(ledger);
    if (!noArea) { saveCategories(); renderSidebar(); }
    return d / 100;
  }

  // Add time, capped at 24h on the item (the cap everywhere hours are added).
  // Returns the gain after the cap.
  function addHours(item, kind, hours, source, opts = {}) {
    if (!item || !(hours > 0)) return 0;
    const delta100 = CoreLedger.cappedGain100(item.hours, hours);
    // Cut short by the cap: when it happened is that much shorter too.
    const span = opts.span && delta100 < CoreLedger.toHundredths(hours)
      ? { ...opts.span, start: opts.span.end - delta100 * 36000 } : opts.span;
    return logHours({ ...opts, span, item, kind, delta100, source });
  }

  // A day, for saying when hand-added time happened (js/ui/day-strip.js): its
  // focus sessions and the time already placed by hand. Today so far, or the
  // whole of a past day.
  function dayTimes(date = state.date) {
    const past = date !== state.date, from = dayStartMs(date);
    const rec = dayRecord(date, { history: past ? CoreState.loadHistory() : [], today: state, ledger });
    const taken = (s, category, name) => ({ id: s.id, start: s.start, end: s.end, name, color: getCategoryById(category).color });
    const busy = rec ? [
      ...rec.sessions.map(s => taken(s, s.session.category || 'general', s.session.goalName || 'Focus')),
      ...rec.placed.map(s => taken(s, s.category, s.name)),
    ] : [];
    if (past) return { from, now: dayStartMs(addDays(date, 1)), busy, usual: usualStart({ from, busy }) };
    return { from, now: Math.max(from, Date.now()), busy };
  }

  // The Add time window (js/ui/add-time.js).
  function addTime(kind, item, hours, span) {
    addHours(item, kind, hours, 'hand', { span });
    saveState(); render();
  }
  // One added time taken back (`time`: from itemTimes). Returns what puts it
  // back, which Cmd+Z and the toast do too.
  function removeTime(kind, item, time) {
    const hoursTaken = -logHours({ item, kind, delta100: -time.hours100, source: 'delete', of: time.id });
    const entry = { type: 'time', item, kind, hoursTaken, of: time.id };
    undoStack.push(entry);
    saveState(); render();
    return () => {
      const i = undoStack.indexOf(entry);
      if (i === -1) return;
      undoStack.splice(i, 1);
      dismissUndoToast();
      undoTime(entry);
    };
  }
  // day: on a past day's addition; otherwise the open day.
  function undoTime({ item, kind, hoursTaken, of, day }) {
    logHours({ item, kind, delta: hoursTaken, source: 'undo', of, day });
    saveState(); render(); refreshHistory();
  }

  // ── From History → Day (2026-12-28) ──
  // Undo can be a tap everywhere there, not only on touch: what changed may
  // have been scrolled past.
  function pushWithToast(entry) {
    undoStack.push(entry);
    if (!isTouchScreen()) showUndoToast(entry, { undo: () => undoLast(), isTop: e => undoStack[undoStack.length - 1] === e });
  }

  // Something done and never logged. Today's goes where it always does (a task
  // of today's, or Done today). A past day's is an entry on that day and
  // nothing else: the archive stays as it was (js/core/additions.js).
  function addDone({ day, name, category, hours, span, task }) {
    if (day > state.date) return;
    if (day === state.date) {
      if (task && isLiveItem(task)) addTime('task', task, hours, span);
      else addQuickDone(name, hours, category === 'general' ? null : category, span);
      return;
    }
    // The day may have turned over behind the window, taking `task` with it: it
    // is then something done on the day that was open.
    addHours({ name, category: task ? task.category || 'general' : category, hours: 0 }, 'quick', hours, 'past', { day, span });
    render();
  }

  // An addition taken back. Its hours as they are now: a correction since then
  // goes with it. `item`: as dayRecord lists it.
  function removeAddition(day, item) {
    const standIn = { name: item.name, category: item.category, ledgerId: item.ledgerId, hours: item.hours };
    const hoursTaken = -logHours({ item: standIn, kind: 'quick', delta: -item.hours, source: 'delete', day, of: item.added });
    pushWithToast({ type: 'time', item: standIn, kind: 'quick', hoursTaken, of: item.added, day, label: 'Removed' });
    render();
  }

  // An "about" time dragged to when it was (`block`: from rec.placed): exact
  // from now on, its amount untouched. The record is only appended to, so this
  // is an entry pointing at the first, and so is going back.
  function placeTime(day, block, span) {
    const say = s => logHours({
      item: { name: block.name, category: block.category, ledgerId: block.entity }, kind: block.kind,
      delta100: 0, source: 'placed', day, of: block.id, span: s, noArea: true,
    });
    say({ start: span.start, end: span.end });
    pushWithToast({ type: 'placed', back: () => say({ start: block.start, end: block.end, about: block.about }), label: 'Time moved' });
    render();
  }

  // What an entry on the day's timeline is, for the window that changes it
  // (maintainer, 2026-12-28: what you just added can be changed or deleted
  // where you see it). `entry`: its id, the hours record's.
  //   whole   deleting it takes the thing itself away, not only its time
  //   held    its name and area belong to a task, and are changed on Today
  // null when it can't be changed here: on a past day only what was added
  // afterwards can, the rest is archived and takes a correction, with a reason.
  function editableTime(day, entry) {
    const isToday = day === state.date;
    const rec = dayRecord(day, { history: isToday ? [] : CoreState.loadHistory(), today: state, ledger });
    const block = rec && rec.placed.find(p => p.id === entry);
    const span = block ? { start: block.start, end: block.end, about: block.about } : null;
    if (!isToday) {
      const item = rec && rec.quick.find(q => q.added === entry);
      return item ? { day, entry, name: item.name, category: item.category, hours: item.hours, span, whole: true, held: false, maxHours: 24, item } : null;
    }
    const live = block && liveHoursItems().find(x => x.kind === block.kind && x.item.ledgerId === block.entity);
    const time = live && itemTimes(ledger, block.entity).find(t => t.id === entry);
    if (!time) return null;
    const { item, kind } = live, hours = time.hours100 / 100, quick = kind === 'quick';
    return {
      day, entry, name: item.name, category: item.category || 'general', hours, span, held: !quick,
      whole: quick && CoreLedger.toHundredths(item.hours) === time.hours100, maxHours: 24 - (item.hours - hours), item, kind,
    };
  }

  // Changed: the entry is taken away and a new one says it right, since the
  // record is only appended to. `was`: from editableTime; what: { name,
  // category, hours, span }. One undo for all of it.
  function editTime(was, what) {
    const now = editableTime(was.day, was.entry);
    if (!now) return; // gone or archived behind the window: the day turned over
    const { day, item } = now, kind = now.kind || 'quick', of = now.entry;
    const lastId = () => ledger[ledger.length - 1].id;
    let back;
    if (day !== state.date) {
      const old = { ...item };
      logHours({ item: old, kind, delta: -item.hours, source: 'delete', day, of });
      const next = { name: what.name, category: what.category, hours: 0 };
      addHours(next, kind, what.hours, 'past', { day, span: what.span });
      const id = lastId();
      back = () => {
        logHours({ item: next, kind, delta: -next.hours, source: 'delete', day, of: id });
        logHours({ item: old, kind, delta: item.hours, source: 'undo', day, of });
      };
    } else {
      const from = { name: item.name, category: item.category };
      const refile = to => { moveHours(item, kind, item.category, to.category); item.name = to.name; item.category = to.category; };
      // While it still has its hours: the move is what says its times go along.
      if (!now.held) refile({ name: what.name, category: what.category === 'general' ? null : what.category });
      logHours({ item, kind, delta: -now.hours, source: 'delete', of });
      const added = addHours(item, kind, what.hours, 'hand', { span: what.span }), id = lastId();
      back = () => {
        logHours({ item, kind, delta: -added, source: 'delete', of: id });
        logHours({ item, kind, delta: now.hours, source: 'undo', of });
        if (!now.held) refile(from);
        saveState();
      };
      saveState();
    }
    pushWithToast({ type: 'edited', back, label: 'Changed' });
    render();
  }

  // Deleted from the timeline. A Done today item whose only time this was goes
  // whole; a task only loses the time.
  function deleteTime(was) {
    const now = editableTime(was.day, was.entry);
    if (!now) return;
    const { day, item, hours, entry: of } = now, kind = now.kind || 'quick';
    if (day !== state.date) { removeAddition(day, item); return; }
    if (now.whole) {
      const index = state.quickDone.indexOf(item);
      logHours({ item, kind, delta: -hours, source: 'delete' });
      state.quickDone.splice(index, 1);
      pushWithToast({ type: 'edited', label: 'Deleted', back: () => {
        logHours({ item, kind, delta: hours, source: 'undo' });
        state.quickDone.splice(Math.min(index, state.quickDone.length), 0, item);
        saveState();
      } });
    } else {
      logHours({ item, kind, delta: -hours, source: 'delete', of });
      pushWithToast({ type: 'time', item, kind, hoursTaken: hours, of, label: 'Time deleted' });
    }
    saveState(); render();
  }

  // An item filed under another life area takes its hours with it: out of the
  // old area, into the new; the item itself is unchanged (noItem). Before
  // 2026-12-10 only quick wins did this; a task or distraction left its hours
  // behind, and deleting it later took them from the wrong area.
  function moveHours(item, kind, fromCat, toCat) {
    const from = fromCat || 'general', to = toCat || 'general';
    if (!item || from === to || !(item.hours > 0)) return;
    logHours({ item, kind, delta: -item.hours, source: 'move', category: from, noItem: true });
    logHours({ item, kind, delta: item.hours, source: 'move', category: to, noItem: true });
  }

  // Everything whose hours the record checks item by item (invariant (b)).
  function liveHoursItems() {
    return [
      ...state.goals.map(item => ({ item, kind: 'task' })),
      ...(state.quickDone || []).map(item => ({ item, kind: 'quick' })),
      ...(state.distractions || []).map(item => ({ item, kind: 'distraction' })),
      ...backlog.map(item => ({ item, kind: 'task' })),
    ];
  }

  const isLiveItem = item => liveHoursItems().some(x => x.item === item);

  function reconcileHours() {
    return CoreLedger.reconcile(ledger, { categories, items: liveHoursItems() });
  }

  // History (H4b, 2026-12-10): a past day changes only through the record.
  // A correction goes through the door like any hours change, on that day,
  // flagged noItem: the archived item is frozen (and a live item that shares
  // its ledgerId, e.g. the same task since shelved to the backlog, which keeps
  // it, must not move), so only the area
  // total and the record change; History reads the correction back
  // (js/core/history.js dayAdjustments). `item` is the archived item, or a
  // stand-in { name, category, ledgerId } for a session's task.
  function correctPastHours({ day, item, kind, delta100, reason, sessionId }) {
    if (!day || day >= state.date) return 0; // today is edited directly
    return logHours({ item, kind, delta100, source: 'correction', day, category: item.category, sessionId, note: reason, noItem: true });
  }

  // A past day's task progress, from History → Day (maintainer, 2026-12-14).
  // Marking it done takes its leftover out of the backlog, so a task finished
  // that day doesn't wait there; today's Top 5 is left alone (the rule:
  // CoreCarryover.finishedLeftoverIndex). Hours don't move. Undoable; the
  // note says when the backlog changed, since it's out of sight.
  function setPastProgress({ day, index, name, category, progress }) {
    if (!day || day >= state.date) return; // today is edited on Today
    const from = CoreState.setArchivedProgress(day, index, name, progress);
    if (from == null || from === progress) return;
    let backlogItem = null;
    let backlogIndex = -1;
    if (progress >= 100 && from < 100) {
      backlogIndex = CoreCarryover.finishedLeftoverIndex(backlog, name, category);
      if (backlogIndex !== -1) {
        backlogItem = backlog.splice(backlogIndex, 1)[0];
        saveBacklog(); renderBacklog(); renderSidebar();
      }
    }
    const label = backlogItem ? 'Marked done · taken off your backlog' : 'Progress updated';
    undoStack.push({ type: 'pastProgress', day, index, name, from, item: backlogItem, backlogIndex, label });
    // Touch screens already show it, with Undo (the undoStack.push hook).
    if (!isTouchScreen()) showNoteToast(label);
  }

  // "Looks right" on an auto-closed session: a 0h entry, so the review is
  // kept in the same record (and syncs with it) rather than as a flag on the
  // frozen archive.
  function recordReview({ day, sessionId, name, category }) {
    if (!day || !sessionId) return;
    ledger.push(CoreLedger.makeEntry({ day, kind: 'task', name, category, delta100: 0, source: 'review', sessionId }));
    CoreLedger.saveLedger(ledger);
  }

  // Sidebar + toast state: js/ui/sidebar.js

  // --- State ---
  // Loaded by CoreState.initState() above; mirrored into local bindings so the
  // ~400 existing reads of `state` / `backlog` are unchanged. Reassignment
  // goes through setState/setBacklog so core and app.js can't diverge.
  let state = CoreState.getState();
  let backlog = CoreState.getBacklog();

  // --- Unified store (Phase 3) ---
  // Built once at boot from the legacy keys. The store is the source of truth;
  // goals, distractions, quickDone and backlog are read/written through the
  // adapter above. Sessions still use the legacy path for now.
  const store = CoreStore.migrateToStore({
    loadCategories: CoreState.loadCategories,
    loadHistory: CoreState.loadHistory,
    loadBacklog: CoreState.loadBacklog,
  });

  // Share one categories array between the store and the module so totalHours
  // updates (via logHours, the hours door) stay reflected in the store.
  store.categories = categories;

  // Loading may have changed the areas: a default added, or an icon given to
  // one from before icons (CoreState.loadCategories). Keep that, rather than
  // leave it to whichever save comes next.
  if (storageGet(CATEGORIES_KEY) !== JSON.stringify(categories)) saveCategories();

  // Make the view arrays live over the store for the active day. If the store
  // already has this day (normal same-day boot), the store wins; otherwise (e.g.
  // a fresh new-day state with _carryover) keep the loaded data and let the
  // first save sync it in.
  if (store.days[state.date]) {
    state.goals = hydrateDayType(state.date, 'goal');
    state.distractions = hydrateDayType(state.date, 'distraction');
    state.quickDone = hydrateDayType(state.date, 'quickDone');
    state.focusSessions = hydrateSessionsFromStore();
  } else {
    syncDayToStore(state.date);
    syncSessionsToStore();
  }
  // Reassignment: keep core's binding in step, or the two views diverge and
  // a later CoreState.getBacklog() would hand out the pre-hydration array.
  backlog = hydrateBacklogFromStore();
  CoreState.setBacklog(backlog);
  saveStore();

  // --- Hours record (js/core/ledger.js) ---
  // No record yet (the first boot with it, or a restored backup from before
  // it): write the opening balance, so everything reconciles from now on.
  // The saves persist the ledgerIds it gave today's items and the backlog.
  let ledger = CoreLedger.loadLedger();
  if (!ledger) {
    ledger = CoreLedger.openingEntries({ categories, items: liveHoursItems(), day: state.date });
    CoreLedger.saveLedger(ledger);
    saveState();
    saveBacklog();
  }

  // --- Undo stack ---
  // Every undoable action pushes here; undoLast() (below) reverses the top.
  // On touch screens, where there's no Cmd+Z, each push also shows an
  // "… · Undo" toast (js/ui/undo-toast.js). Hooked on push itself so the
  // many push sites across the modules need no change.
  const undoStack = [];
  const isTouchScreen = () => window.matchMedia('(hover: none)').matches;
  undoStack.push = function (...entries) {
    const n = Array.prototype.push.apply(this, entries);
    if (isTouchScreen()) {
      showUndoToast(entries[entries.length - 1], {
        undo: () => undoLast(),
        isTop: e => this[this.length - 1] === e,
      });
    }
    return n;
  };

  // --- DOM ---
  const timeEl = document.getElementById('time');
  const dateEl = document.getElementById('date');
  const goalsListEl = document.getElementById('goals-list');
  const distractionsListEl = document.getElementById('distractions-list');
  const goalInputEl = document.getElementById('goal-input');
  const addGoalBtn = document.getElementById('add-goal-btn');
  const distractionInputEl = document.getElementById('distraction-input');
  const addDistractionBtn = document.getElementById('add-distraction-btn');
  const addGoalRow = document.getElementById('add-goal-row');
  const addDistractionRow = document.getElementById('add-distraction-row');
  const totalHoursEl = document.getElementById('total-hours');
  const avgProgressEl = document.getElementById('avg-progress');
  const distractionHoursEl = document.getElementById('distraction-hours');
  const resetDayBtn = document.getElementById('reset-day-btn');
  const ringProgress = document.getElementById('ring-progress');
  const ringHours = document.getElementById('ring-hours');
  const ringDistractionHours = document.getElementById('ring-distraction-hours');
  const ringQuickHours = document.getElementById('ring-quick-hours');
  const quickHoursEl = document.getElementById('quick-hours');
  const successesListEl = document.getElementById('successes-list');
  const failuresListEl = document.getElementById('failures-list');
  const successInputEl = document.getElementById('success-input');
  const failureInputEl = document.getElementById('failure-input');
  const addSuccessBtn = document.getElementById('add-success-btn');
  const addFailureBtn = document.getElementById('add-failure-btn');
  const storageWarning = document.getElementById('storage-warning');
  const backlogListEl = document.getElementById('backlog-list');
  const backlogInputEl = document.getElementById('backlog-input');
  const addBacklogBtn = document.getElementById('add-backlog-btn');
  const doneListEl = document.getElementById('done-list');
  const quickInputEl = document.getElementById('quick-input');
  const addQuickBtn = document.getElementById('add-quick-btn');
  const lifeSidebar = document.getElementById('life-sidebar');
  const sidebarCloseBtn = document.getElementById('sidebar-close');
  const sidebarExpandBtn = document.getElementById('sidebar-expand-btn');
  const sidebarCategoriesEl = document.getElementById('sidebar-categories');
  const sidebarCatDots = document.getElementById('sidebar-cat-dots');
  const addCategoryBtn = document.getElementById('add-category-btn');
  const sidebarScrim = document.getElementById('sidebar-scrim');
  const dockAreasBtn = document.getElementById('dock-areas-btn');

  // =========================================================
  // CLOCK
  // =========================================================
  function updateClock() {
    const now = new Date();
    const h = now.getHours();
    const m = String(now.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    timeEl.textContent = `${h % 12 || 12}:${m} ${ampm}`;
    dateEl.textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }
  updateClock();
  const msUntilNextMinute = (60 - new Date().getSeconds()) * 1000 - new Date().getMilliseconds();
  setTimeout(() => { updateClock(); setInterval(updateClock, 60000); }, msUntilNextMinute);

  // =========================================================
  // SIDEBAR — wiring only
  // =========================================================
  // Rendering, rail/panel behaviour and the intentions toast live in
  // js/ui/sidebar.js, along with the toast state it depends on.
  Sidebar.configure({
    get state() { return state; },
    get categories() { return categories; },
    get backlog() { return backlog; },
    saveState, saveBacklog, render, renderBacklog, applyBlobColors,
    getCategoryById, activeCategories, getIntentionFor,
    intentionsAllMetToday,
    archiveCategory, restoreCategory, deleteCategory,
    get openEditFocusModal() { return openEditFocusModal; },
    // Getters: these come from js/ui/modals.js, destructured further down.
    // Reading them eagerly here hits the temporal dead zone (see
    // scripts/check-configure-tdz.mjs).
    get openCatInlineEdit() { return openCatInlineEdit; },
    get openQuickAddModal() { return openQuickAddModal; },
    get openNewCategoryModal() { return openNewCategoryModal; },
    isBacklogItemVisible, getActiveGoals, MAX_GOALS,
    // Getter: this configure() call runs near the top of the IIFE, but the
    // drag bindings are `const`s destructured much further down. Reading the
    // value eagerly here hits the temporal dead zone; a getter defers it to
    // first use, which is always after boot.
    get setupSidebarBacklogDrag() { return setupSidebarBacklogDrag; },
    isModalOpen, isFocusFullscreenOpen, undoStack,
    storageGet, storageSet,
    lifeSidebar, sidebarCategoriesEl, sidebarCatDots, sidebarScrim, dockAreasBtn,
    sidebarExpandBtn, sidebarCloseBtn, addCategoryBtn,
  });
  const { isMobileLayout, initSidebar, renderSidebar } = Sidebar;

  // =========================================================
  // MODALS — wiring only
  // =========================================================
  // Category editing, quick-add, new area, task detail: js/ui/modals.js.
  Modals.configure({
    get state() { return state; },
    get categories() { return categories; },
    get backlog() { return backlog; },
    saveState, saveBacklog, saveCategories, render, renderSidebar, renderBacklog,
    getCategoryById, activeCategories, getActiveGoals, MAX_GOALS,
    get addQuickDone() { return addQuickDone; },
    get quickInputEl() { return quickInputEl; },
    dayTimes,
  });
  const {
    openCatInlineEdit, openQuickAddModal, closeModal,
    openNewCategoryModal, createCategoryPill, openTaskDetailModal,
    openLogDoneModal,
  } = Modals;

  // =========================================================
  // DATE / STATE MANAGEMENT — wiring only
  // =========================================================
  // getTodayString / getDefaultState / dayHasWork / findLastActiveDay:
  // js/core/day.js. Loading, archiving and building the carryover:
  // js/core/state.js. What stays here binds those to the live state, store
  // and undo stack, and persists.

  // Permanently delete a goal by index — scrubs it from state.goals AND _carryover so
  // it never resurfaces in the day transition modal or anywhere else.
  function permanentlyDeleteGoal(index) {
    const goal = state.goals[index];
    // Take today's hours back out of the task and its area (prevHours were
    // credited on earlier days and stay); undo puts back exactly what was taken.
    const hoursTaken = goal ? -logHours({ item: goal, kind: 'task', delta: -(goal.hours || 0), source: 'delete' }) : 0;
    const entry = { type: 'goal', item: goal, index, kind: 'task', hoursTaken };
    undoStack.push(entry);
    state.goals.splice(index, 1);
    // Also remove from _carryover (built at day-rollover, not updated on
    // subsequent deletes). What's taken is kept on the undo entry, so undo
    // brings the leftover back too (it once didn't: roadmap.md, 2026-11).
    if (state._carryover && goal) {
      const r = CoreCarryover.takeOneGoalNamed(state._carryover, goal.name);
      state._carryover = r.list;
      entry.carryoverTaken = r.taken;
    }
    // Also remove from _prevDayForModal so the summary modal doesn't show it
    if (_prevDayForModal && _prevDayForModal.goals && goal) {
      const r = CoreCarryover.takeOneGoalNamed(_prevDayForModal.goals, goal.name);
      _prevDayForModal.goals = r.list;
      entry.prevDayTaken = r.taken;
    }
    saveState();
    render();
  }

  function saveBacklog() {
    syncBacklogToStore();
    saveStore();
    storageSet(BACKLOG_KEY, JSON.stringify(backlog));
  }

  const archiveDay = CoreState.archiveDay;
  const loadHistory = CoreState.loadHistory;

  // findLastActiveDay: js/core/day.js. This binding supplies today's date
  // and the archived history; the rule itself takes both as arguments.
  function findLastActiveDay(fallback) {
    const today = getTodayString();
    return coreFindLastActiveDay(loadHistory(), today, fallback);
  }

  function saveState() {
    // Sync today's goals/distractions/quickDone views back into the store
    // (source of truth), then persist both. Legacy key is still written so the
    // old backup stays current too.
    syncDayToStore(state.date);
    syncSessionsToStore();
    saveStore();
    storageSet(STORAGE_KEY, JSON.stringify(state));
  }

  // =========================================================
  // CARRYOVER — wiring only
  // =========================================================
  // Rules for consuming `_carryover`: js/core/carryover.js (it is built by
  // buildCarryover() in js/core/state.js). The day-transition modal is the only
  // UI that consumes it (js/ui/day-transition.js).

  // Nothing unfinished may be silently discarded. Every path that clears
  // `_carryover` routes through here first: anything not already live in
  // Top 5 lands in the backlog. Returns the number of tasks rescued.
  // backlog is appended to in place, never reassigned.
  function rescueCarryoverToBacklog() {
    const rescued = CoreCarryover.rescueItems(state._carryover, state.goals, backlog);
    rescued.forEach(item => backlog.push(item));
    delete state._carryover;
    if (rescued.length > 0) saveBacklog();
    return rescued.length;
  }


  if (storageWarning && !isStorageAvailable()) storageWarning.classList.remove('hidden');

  // =========================================================
  // INLINE EDITING + PROGRESS SLIDER FILL — wiring only
  // =========================================================
  // js/ui/editable.js. Shared by the Top 5, distraction, backlog, journal and
  // Done Today rows. A hoisted declaration so a configure() call placed above
  // this point could still pass it by value. updateSliderFill has no caller
  // left in this file; js/ui/tasks.js imports it directly.
  function makeEditable(spanEl, onSave) { return Editable.makeEditable(spanEl, onSave); }

  // =========================================================
  // RENDERING
  // =========================================================
  function render() {
    renderGoals();
    renderDistractions();
    renderJournal();
    renderSummary();
    renderBacklog();
    renderDone();
    updateAddButtonVisibility();
    renderSidebar();
    applyBlobColors();
  }

  // Split goals into active (< 100%) and completed (= 100%)
  function getActiveGoals() {
    return state.goals.filter(g => (g.progress || 0) < 100);
  }
  function getCompletedGoals() {
    return state.goals.filter(g => (g.progress || 0) >= 100);
  }

  // Top 5 and distraction rows: js/ui/tasks.js (wired under ADDING TASKS
  // below). Hoisted declarations, so render() can call them from anywhere.
  function renderGoals() { Tasks.renderGoals(); }
  function renderDistractions() { Tasks.renderDistractions(); }

  // =========================================================
  // FOCUS MODE — wiring only
  // =========================================================
  // Screens: js/ui/focus-mode.js. Session-retirement rules (what to do with a
  // session left running overnight): js/core/sessions.js.
  FocusMode.configure({
    get state() { return state; },
    saveState, render, renderSummary, renderJournal, renderSidebar,
    goalsListEl, getCategoryById, logHours, addHours, creditAutoClosed,
    MAX_DISTRACTIONS,
    markActivity,
    loadHistory, getTodayString, storageGet, storageSet, storageRemove,
    openAddToBacklogModal,
  });
  const { startFocus, startFocusOnAnything, checkForCrashedFocusSession } = FocusMode;

  AddTime.configure({
    get ledger() { return ledger; },
    getCategoryById, dayTimes, addTime, removeTime, startFocus, isLiveItem,
  });

  // The day is rolling over with a focus-session snapshot but no session on
  // screen (checkForNewDay waits while one is). File it on the day it was
  // worked: the record is built by js/core/sessions.js, shared with the
  // reloaded-next-day path so the two can't record different shapes.
  // How a retired session's hours reach its goal (js/core/sessions.js calls
  // it, for both retirement paths): through the door, recorded on the day the
  // session began. Area totals are all-time, so they take the gain too.
  function creditAutoClosed(item, hours, { day, sessionId, kind }) {
    return addHours(item, kind, hours, 'auto-closed', { day, sessionId });
  }

  function closeFocusSessionForRollover(prevDay) {
    const snap = CoreSessions.readSnapshot();
    if (!snap) return;

    CoreSessions.retireSessionIntoDay(prevDay, snap, { credit: creditAutoClosed });

    CoreSessions.clearSnapshot();
  }

  // =========================================================
  // DONE TODAY — wiring only
  // =========================================================
  // js/ui/done-today.js. Ordering and the fold arithmetic: js/core/done-today.js.
  DoneToday.configure({
    get state() { return state; },
    doneListEl, quickInputEl, addQuickBtn, undoStack,
    saveState, render, renderSummary, renderSidebar,
    getCompletedGoals, getCategoryById, permanentlyDeleteGoal,
    createCategoryPill, openLogDoneModal, logHours, addHours, moveHours, makeEditable,
  });
  const { renderDone, addQuickDone } = DoneToday;

  // =========================================================
  // BACKLOG — wiring only
  // =========================================================
  // Visibility rules (focus filter, General-as-inbox, visible slot → array
  // index): js/core/backlog.js. These bind them to the live `state` /
  // `backlog`. Function declarations, not consts: Sidebar.configure() and
  // Drag.configure() receive them by value.
  function isBacklogItemVisible(item) {
    return coreIsBacklogItemVisible(item, state.focusCategoryIds);
  }

  function backlogVisibleSlotToIndex(slot) {
    return coreBacklogVisibleSlotToIndex(slot, backlog, state.focusCategoryIds);
  }

  // Card rendering, rows and the add input: js/ui/backlog.js.
  Backlog.configure({
    get state() { return state; },
    get backlog() { return backlog; },
    backlogListEl, backlogInputEl, addBacklogBtn, undoStack,
    saveState, saveBacklog, render, renderSidebar, updateAddButtonVisibility,
    getActiveGoals, MAX_GOALS, createCategoryPill, makeEditable, openTaskDetailModal, moveHours,
    // Getter: destructured from js/ui/drag.js further down (TDZ).
    get setupBacklogItemDrag() { return setupBacklogItemDrag; },
  });
  // A function declaration, not `const { renderBacklog } = Backlog`: the
  // Sidebar, Modals and Settings configure() calls pass renderBacklog by
  // value, and a const here would still be in its temporal dead zone then.
  function renderBacklog() { Backlog.renderBacklog(); }
  // Same reason: FocusMode.configure() above passes it by value.
  function openAddToBacklogModal(name, onAdded, theme) { Backlog.openAddToBacklogModal(name, onAdded, theme); }

  // =========================================================
  // JOURNAL — wiring only
  // =========================================================
  // js/ui/journal.js. Session ordering and detail-panel text:
  // js/core/journal.js.
  Journal.configure({
    get state() { return state; },
    onJournalWritten: () => TodaySpell.renderTodaySpell(),
    successesListEl, failuresListEl, successInputEl, failureInputEl,
    addSuccessBtn, addFailureBtn, undoStack,
    saveState, getCategoryById, makeEditable, logHours, render,
    getLedger: () => ledger,
  });
  // A function declaration, not `const { renderJournal } = Journal`:
  // FocusMode.configure() above passes renderJournal by value, and a const
  // here would still be in its temporal dead zone at that point. Declarations
  // hoist, so every existing call site keeps working unchanged.
  function renderJournal() { Journal.renderJournal(); }

  // =========================================================
  // SUMMARY & RINGS — wiring only
  // =========================================================
  // Totals, average progress and ring fractions: js/core/summary.js. Figures
  // and rings: js/ui/summary.js.
  Summary.configure({
    get state() { return state; },
    totalHoursEl, avgProgressEl, distractionHoursEl, quickHoursEl,
    ringProgress, ringHours, ringDistractionHours, ringQuickHours,
  });
  // A function declaration, not `const { renderSummary } = Summary`: the
  // FocusMode and DoneToday configure() calls above pass renderSummary by
  // value, and a const here would still be in its temporal dead zone then.
  // The week card follows every change the summary does (hours, done).
  function renderSummary() { Summary.renderSummary(); WeekCard.renderWeekCard(); TodaySpell.renderTodaySpell(); refreshGarden(); refreshGardenPage(); }

  function updateAddButtonVisibility() {
    const activeGoalCount = getActiveGoals().length;
    addGoalRow.classList.toggle('hidden', activeGoalCount >= MAX_GOALS);
    addDistractionRow.classList.toggle('hidden', state.distractions.length >= MAX_DISTRACTIONS);
  }

  // =========================================================
  // ADDING TASKS + TASK ROWS — wiring only
  // =========================================================
  // The Top 5 / distraction rows, add inputs and buttons: js/ui/tasks.js. The
  // "Reset day" button stays here because it reassigns `state`.
  Tasks.configure({
    get state() { return state; },
    get backlog() { return backlog; },
    goalInputEl, addGoalBtn, distractionInputEl, addDistractionBtn,
    goalsListEl, distractionsListEl, undoStack,
    saveState, saveBacklog, render, renderSidebar, renderSummary, getCategoryById,
    getActiveGoals, openTaskDetailModal, permanentlyDeleteGoal, startFocus,
    chooseAnything: () => openFocusAnything({
      areas: activeCategories(), focusIds: state.focusCategoryIds || [], onStart: startFocusOnAnything,
    }),
    logHours, moveHours, createCategoryPill,
    MAX_GOALS, MAX_DISTRACTIONS,
    // Getter: destructured from js/ui/drag.js further down (TDZ).
    get setupTaskDrag() { return setupTaskDrag; },
  });

  resetDayBtn.addEventListener('click', () => {
    if (confirm('Archive today and start fresh? Progress will be saved in history.')) {
      archiveDay(state);
      state = getDefaultState();
      CoreState.setState(state); // reassignment — core must not keep the archived day
      saveState(); render();
    }
  });

  // =========================================================
  // DOCK — wiring only
  // =========================================================
  // Today / History (js/ui/views.js, the hash decides), the History page
  // (js/ui/history/), and the + sheet (js/ui/add-sheet.js), whose choices
  // open each card's own add flow. The rail and bottom bar are index.html.
  AddSheet.configure({
    startFocus: () => Tasks.chooseFocus(),
    hasTasks: () => getActiveGoals().length > 0,
    openAddGoal: () => Tasks.openAddGoalModal(),
    openAddDistraction: () => Tasks.openAddDistractionModal(),
    openLogDone: () => openLogDoneModal(),
    openAddBacklog: () => openAddToBacklogModal(''),
    addWin: text => Journal.addSuccess(text),
    addLesson: text => Journal.addFailure(text),
    isTop5Full: () => getActiveGoals().length >= MAX_GOALS,
    isAvoidFull: () => state.distractions.length >= MAX_DISTRACTIONS,
    currentView: Views.currentView,
    showView: Views.showView,
  });
  // Cards fold to a slim row (js/ui/card-fold.js). Before the first render,
  // which folds them. A phone's row opens the + sheet's choice.
  CardFold.configure({
    isPhone: () => Sidebar.isMobileLayout(),
    addOnPhone: id => AddSheet.runChoice({ distractions: 'distraction', journal: 'win', backlog: 'backlog' }[id]),
  });
  // History → Day reads the archive and the open day. What it changes goes
  // through the hours record, never into the archive's hours.
  configureDay({
    getState: () => state,
    loadHistory: CoreState.loadHistory,
    getLedger: () => ledger,
    getCategoryById,
    correctPastHours,
    recordReview,
    setPastProgress,
    dayTimes, addDone, removeAddition, placeTime, editableTime, editTime, deleteTime,
    getGoals: () => state.goals,
    openLogDone: opts => openLogDoneModal(opts),
  });
  configureWeek({
    getState: () => state,
    loadHistory: CoreState.loadHistory,
    getLedger: () => ledger,
    getCategoryById,
  });
  configureMonth({
    getState: () => state,
    loadHistory: CoreState.loadHistory,
    getLedger: () => ledger,
    getCategoryById,
  });
  GardenData.configure({
    getState: () => state,
    getLedger: () => ledger,
    getCategories: () => categories,
    loadHistory: CoreState.loadHistory,
  });
  TodaySpell.configure({ getState: () => state, getLedger: () => ledger, getCategoryById });
  WeekCard.configure({
    getState: () => state,
    loadHistory: CoreState.loadHistory,
    getLedger: () => ledger,
    getCategoryById,
    openWeek: () => { showHistoryTab('week'); Views.showView('history'); },
  });
  initGardenPage({ getCategories: () => categories, getFocusIds: () => state.focusCategoryIds || [] });
  Views.initViews({
    onShow: view => {
      if (view === 'history') mountHistoryPage(document.getElementById('history-view'));
      if (view === 'garden') showGardenPage();
    },
  });

  // =========================================================
  // DRAG & DROP — wiring only
  // =========================================================
  // All three systems live in js/ui/drag.js (see docs/drag-drop.md).
  // state/backlog are getters: app.js reassigns them, and a drag must always
  // act on the current day's arrays.
  Drag.configure({
    get state() { return state; },
    get backlog() { return backlog; },
    goalsListEl, distractionsListEl, backlogListEl,
    saveState, saveBacklog, render, renderSidebar, renderBacklog,
    getCategoryById, saveCardLayout, backlogVisibleSlotToIndex,
    getActiveGoals, getCompletedGoals, MAX_GOALS, undoStack,
  });
  const { setupCardDrag, setupTaskDrag, setupSidebarBacklogDrag, setupBacklogItemDrag } = Drag;

  // =========================================================
  // CARD LAYOUT
  // =========================================================
  function saveCardLayout() {
    const layout = {};
    document.querySelectorAll('.col').forEach(col => {
      const cards = Array.from(col.querySelectorAll('.draggable-card')).map(c => c.dataset.cardId);
      layout[col.id] = cards;
    });
    storageSet(LAYOUT_KEY, JSON.stringify(layout));
  }

  function restoreCardLayout() {
    try {
      const raw = storageGet(LAYOUT_KEY);
      if (!raw) return;
      const layout = JSON.parse(raw);
      const placed = new Set();
      Object.keys(layout).forEach(colId => {
        const col = document.getElementById(colId);
        if (!col) return;
        layout[colId].forEach(cardId => {
          const card = document.querySelector(`[data-card-id="${cardId}"]`);
          if (card) { col.appendChild(card); placed.add(cardId); }
        });
      });
      // A card newer than the saved layout (This Week, 2026-12-11) goes to the
      // end of its own column. Left where it was, the saved cards were all
      // appended after it and it jumped to the top of its column.
      document.querySelectorAll('.col .draggable-card').forEach(card => {
        if (!placed.has(card.dataset.cardId)) card.parentElement.appendChild(card);
      });
    } catch (e) {}
  }

  function initCardDragHandles() {
    document.querySelectorAll('.draggable-card').forEach(card => setupCardDrag(card));
  }

  // =========================================================
  // SETTINGS + FOCUS EDITOR — wiring only
  // =========================================================
  // js/ui/settings.js. Backup rules come from js/core/backup.js; this module
  // only presents them and performs the download.
  // APP_VERSION comes from js/core/releases.js (its newest release notes).
  const collectExportPayload = () => CoreBackup.collectExportPayload({ appVersion: APP_VERSION });
  const applyImportPayload = CoreBackup.applyImportPayload;
  const describeBackup = CoreBackup.describeBackup;

  // Settings → Replay the tour: reloads with ?tour, which boots into the tour
  // on example data (see the FIRST RUN block); real data is never touched.
  function replayTour() {
    const tourUrl = new URL(location.href);
    tourUrl.searchParams.set(Onboarding.REPLAY_PARAM, '1');
    location.assign(tourUrl.toString());
  }
  Settings.configure({
    get state() { return state; },
    get categories() { return categories; },
    get backlog() { return backlog; },
    saveState, renderSidebar, renderBacklog, applyBlobColors,
    activeCategories, getCategoryById, getTodayString, APP_VERSION,
    replayTour,
    openWhatsNew: openWhatsNewModal,
    blobsOn, setBackgroundShapes, spellGlowOn, setSpellGlow,
    getThemeChoice, setTheme,
    get makeIntentionFields() { return makeIntentionFields; },
    get collectExportPayload() { return collectExportPayload; },
    get applyImportPayload() { return applyImportPayload; },
    get describeBackup() { return describeBackup; },
    get closeModal() { return closeModal; },
    get isMobileLayout() { return isMobileLayout; },
  });
  const { openEditFocusModal } = Settings;

  // =========================================================
  // MODAL LOCK — design rule: while any modal overlay is open,
  // the page behind it is inert. Every overlay carries the shared
  // `modal-overlay` class; this observer toggles `modal-open` on
  // <body> (CSS kills page scroll) no matter which code path
  // opens or removes the overlay. Global shortcuts must check
  // isModalOpen() before touching background state.
  // =========================================================
  function isModalOpen() {
    return !!document.querySelector('body > .modal-overlay');
  }
  function isFocusFullscreenOpen() {
    return !!document.querySelector('body > .focus-fullscreen-overlay');
  }
  // A focus session, or the prompt to pick a crashed one back up.
  function focusSessionOnScreen() {
    return !!document.querySelector('body > .focus-fullscreen-overlay, body > .focus-restore-overlay');
  }
  let sessionWasOnScreen = false;
  new MutationObserver(() => {
    // Class goes on <html>: overflow:hidden on body alone doesn't reliably
    // stop viewport wheel scrolling in Chromium.
    const modalOpen = isModalOpen();
    // overflow:hidden alone doesn't stop touch scrolling in iPhone Safari, so
    // the page is also pinned. Order matters: read the scroll position before
    // overflow:hidden lands, and restore it only after it's gone.
    if (modalOpen) lockPageScroll();
    document.documentElement.classList.toggle('modal-open', modalOpen);
    if (!modalOpen) unlockPageScroll();
    // Focus fullscreen hides the blob layer and pauses its drift loop.
    // Driven from here so every overlay.remove() path is covered for free.
    const focusOpen = isFocusFullscreenOpen();
    document.documentElement.classList.toggle('focus-fullscreen-open', focusOpen);
    DayByDayBlobs.setOccluded(focusOpen);
    // A session that held its day open past midnight has just ended (saved,
    // skipped or discarded): roll over now, not at the next minute's check.
    const sessionOn = focusSessionOnScreen();
    if (sessionWasOnScreen && !sessionOn) checkForNewDay();
    sessionWasOnScreen = sessionOn;
  }).observe(document.body, { childList: true });

  // =========================================================
  // ACTIVITY MONITOR — app-wide attention tracking.
  // Keeps a single lastActivityTime timestamp updated from real user
  // interaction (pointer, keyboard). Consumers ask "how long has the
  // user been away?" via getIdleMs(), exposed on window.DayByDayApp.activity
  // for the intelligence systems later. Focus mode doesn't use it: a running
  // session tracks its own checkpoints (js/core/checkpoints.js), where mouse
  // movement doesn't count. It only calls markActivity() when an idle
  // question is answered.
  // =========================================================
  let lastActivityTime = Date.now();
  let lastPointerMoveMark = 0;
  function markActivity() { lastActivityTime = Date.now(); }
  function getLastActivity() { return lastActivityTime; }
  function getIdleMs() { return Date.now() - lastActivityTime; }
  document.addEventListener('pointerdown', markActivity, { capture: true, passive: true });
  document.addEventListener('keydown', markActivity, { capture: true, passive: true });
  // pointermove fires constantly — throttle to one mark per second.
  document.addEventListener('pointermove', () => {
    const now = Date.now();
    if (now - lastPointerMoveMark > 1000) {
      lastPointerMoveMark = now;
      lastActivityTime = now;
    }
  }, { capture: true, passive: true });
  // Note: returning to the tab (visibilitychange) is deliberately NOT
  // activity — only a real interaction ends an away period.

  // =========================================================
  // UNDO — Cmd+Z / Ctrl+Z, and the touch toast's Undo button
  // =========================================================
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) {
      if (isModalOpen()) return; // modal owns the keyboard (native text undo etc.)
      if (!undoStack.length) return;
      e.preventDefault();
      undoLast();
    }
  });

  // Reverses the newest undoable action.
  function undoLast() {
    if (!undoStack.length) return;
    dismissUndoToast();
    const entry = undoStack.pop();
    const { type, item, index, kind, hoursTaken, backlogItem, returns, distractionReturns, carryoverTaken, prevDayTaken } = entry;
    // Deletes that took hours away recorded what they took: exactly that goes
    // back, on the item and its area, recorded as an 'undo'.
    if (type === 'time') { undoTime(entry); return; }
    if (entry.back) { entry.back(); render(); refreshHistory(); return; }
    if (hoursTaken) logHours({ item, kind, delta: hoursTaken, source: 'undo' });
    if (type === 'goal') {
      state.goals.splice(Math.min(index, state.goals.length), 0, item);
      // Its leftover too, but only while the day modal is still unanswered:
      // once answered, _carryover is gone and there's nothing to restore into.
      if (carryoverTaken && state._carryover) state._carryover = CoreCarryover.putBack(state._carryover, carryoverTaken);
      if (prevDayTaken && _prevDayForModal && _prevDayForModal.goals) {
        _prevDayForModal.goals = CoreCarryover.putBack(_prevDayForModal.goals, prevDayTaken);
      }
      saveState(); render();
    } else if (type === 'distraction') {
      state.distractions.splice(Math.min(index, state.distractions.length), 0, item);
      saveState(); render();
    } else if (type === 'successes' || type === 'failures') {
      state[type].splice(Math.min(index, state[type].length), 0, item);
      saveState(); renderJournal();
    } else if (type === 'backlog') {
      backlog.splice(Math.min(index, backlog.length), 0, item);
      // Sidebar too: backlog items are also listed under their life area,
      // and deleting from there is now possible.
      saveBacklog(); renderBacklog(); renderSidebar();
    } else if (type === 'quickDone') {
      state.quickDone.splice(Math.min(index, state.quickDone.length), 0, item);
      saveState(); renderDone(); renderSummary(); // its hours count again
    } else if (type === 'demote') {
      // Take the backlog copy out again and put the goal back where it was.
      // If that copy is gone (promoted or deleted since) or Top 5 has filled
      // up, there's nothing safe to reverse.
      const bi = backlog.indexOf(backlogItem);
      if (bi !== -1 && getActiveGoals().length < MAX_GOALS) {
        backlog.splice(bi, 1);
        state.goals.splice(Math.min(index, state.goals.length), 0, item);
        saveState(); saveBacklog(); render();
      }
    } else if (type === 'pastProgress') {
      CoreState.setArchivedProgress(entry.day, index, entry.name, entry.from);
      if (item) {
        backlog.splice(Math.min(entry.backlogIndex, backlog.length), 0, item);
        saveBacklog(); renderBacklog(); renderSidebar();
      }
      refreshHistory();
    } else if (type === 'focusSession') {
      if (!state.focusSessions) state.focusSessions = [];
      state.focusSessions.splice(Math.min(index, state.focusSessions.length), 0, item);
      // Give each task back what the delete took (found by name: it may
      // have moved since), and its life area the same.
      (returns || []).forEach(r => {
        // A session outside the Top 5: its Done today entry, put back first if
        // it went with the session (js/ui/journal.js).
        if (r.done) {
          if (r.removedFrom != null) state.quickDone.splice(Math.min(r.removedFrom, state.quickDone.length), 0, r.done);
          if (state.quickDone.includes(r.done)) addHours(r.done, 'quick', r.goalHours, 'undo', { sessionId: item && item.id });
          return;
        }
        const goal = state.goals.find(g => g.name === r.goalName);
        if (goal) addHours(goal, 'task', r.goalHours, 'undo', { sessionId: item && item.id });
      });
      (distractionReturns || []).forEach(r => {
        const d = (state.distractions || []).find(x => x.ledgerId === r.ledgerId);
        if (d) logHours({ item: d, kind: 'distraction', delta: r.hours, source: 'undo', sessionId: item && item.id });
      });
      saveState(); render();
    }
  }

  // =========================================================
  // AUTO NEW-DAY DETECTION
  // =========================================================
  // Day transition modal: js/ui/day-transition.js.
  //
  // state/backlog/categories are GETTERS, not values: app.js reassigns `state`
  // at rollover and `backlog` after hydration, so a captured value would go
  // stale and the modal would plan against yesterday's data.
  DayTransition.configure({
    get state() { return state; },
    get backlog() { return backlog; },
    get categories() { return categories; },
    getCategoryById, activeCategories, saveState, saveBacklog,
    render, renderSidebar, applyBlobColors, makeIntentionFields,
    rescueCarryoverToBacklog, getTodayString, MAX_GOALS,
  });
  const showDayTransitionModal = DayTransition.showDayTransitionModal;


  function checkForNewDay() {
    // A tab another tab took over is frozen: no rollover, no modal under the
    // overlay (its writes are stopped anyway).
    if (!canWrite()) return;
    // A focus session counts on the day it began (maintainer, 2026-12-10), so
    // while one is on screen (or its crash prompt is) the day stays open. It
    // rolls over the moment the session ends: the MutationObserver above calls
    // this again when the overlay goes. Rolling over underneath it would point
    // its exit save (`state.goals[index]`) at the new day, which has no tasks
    // until the day-start modal is answered: the hours would be lost. Until
    // 2026-12-10 the session was closed at midnight instead, silently, counting
    // only up to 23:59:59.
    if (focusSessionOnScreen()) return;
    // Forward only: a clock that went back keeps the current day (isNewDay).
    if (isNewDay(state.date, getTodayString())) {
      const prev = state;
      // Safety net: a snapshot with nothing on screen (shouldn't happen; the
      // crash prompt shows at boot) is filed on its own day before archiving.
      closeFocusSessionForRollover(prev);
      archiveDay(prev);
      // The same builder loadState uses on reopen, so both rollover paths
      // (reopen on a later date / tab open past midnight) can't drift apart.
      state = CoreState.nextDayState(prev);
      CoreState.setState(state); // keep core's binding in step (see above)
      saveState();
      render();
      updateClock();
      // Same rule as boot: if `prev` was an idle day (tab left open overnight,
      // nothing logged), summarise the last day that actually had work.
      const { day: lastActive } = findLastActiveDay(prev);
      showDayTransitionModal(dayHasWork(prev) ? prev : (lastActive || prev));
    }
  }
  (function scheduleNewDayCheck() {
    const msLeft = (60 - new Date().getSeconds()) * 1000 - new Date().getMilliseconds();
    setTimeout(() => { checkForNewDay(); setInterval(checkForNewDay, 60000); }, msLeft);
  })();
  // Timers don't run while a laptop sleeps, so waking past midnight would
  // leave up to a minute in which work lands on yesterday. Check the moment
  // the page is back in front of the user instead.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForNewDay();
  });
  window.addEventListener('focus', checkForNewDay);
  window.addEventListener('pageshow', e => { if (e.persisted) checkForNewDay(); });

  // =========================================================
  // PUBLIC API
  // =========================================================
  window.DayByDayApp = {
    getState: () => state,
    getGoals: () => state.goals,
    getDistractions: () => state.distractions,
    getStore: () => store,
    // The hours record, and the proof it adds up: [] when it does (js/core/
    // ledger.js reconcile). The regression harness checks it after every suite.
    getLedger: () => ledger,
    reconcileHours,
    storageGet, storageSet,
    // Attention tracking — for the notifications/intelligence systems (and tests).
    activity: {
      getLastActivity,
      getIdleMs,
      _setLastActivityForTest: ts => { lastActivityTime = ts; },
    },
  };

  // Leftovers can be pending at boot with no new day to announce: the tab
  // crossed midnight (which saves the new day and its _carryover at once) and
  // the page was reloaded before the modal was answered. Bring the modal back
  // for the most recent archived day. Leaving them pending would be silent
  // loss: the next rollover rebuilds _carryover from that day's goals.
  function settlePendingCarryover() {
    if (!state._carryover || state._carryover.length === 0) return;
    // Days before the CURRENT day, which can be later than the calendar date
    // if the clock went back (see isNewDay).
    const latest = loadHistory().filter(d => d && d.date && d.date < state.date)
      .sort((a, b) => (a.date < b.date ? -1 : 1)).pop();
    const { day } = findLastActiveDay(latest || null);
    if (day) { showDayTransitionModal(day); return; }
    // No archived day to show (shouldn't happen): rescue rather than strand.
    rescueCarryoverToBacklog(); saveState(); render();
  }

  // =========================================================
  // BOOT
  // =========================================================
  restoreCardLayout();
  render();
  if (_prevDayForModal) {
    // Show the last day real work happened, not merely the last day the app
    // was opened — skipped (or idle) days would otherwise summarise as blank.
    const { day: lastActive, gapDays } = findLastActiveDay(_prevDayForModal);
    const summaryDay = lastActive || _prevDayForModal;
    const hasData = dayHasWork(summaryDay) ||
                    (summaryDay.goals && summaryDay.goals.length > 0);
    if (gapDays === 1 || hasData) showDayTransitionModal(summaryDay);
    else settlePendingCarryover();
  } else settlePendingCarryover();
  initCardDragHandles();
  checkForCrashedFocusSession();
  initSidebar();
  initTodayGarden({ getFocusIds: () => state.focusCategoryIds || [], getCategoryById });
  // The panel has its place: animations back on, after a frame has painted
  // it there (removed at once, the closing slide could still start).
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('booting')));

  // After an update: a "What's new" card, once per release (js/ui/whats-new.js).
  // Never on the tour's example data.
  if (!firstRun) {
    showWhatsNewIfUnseen({
      lastSeen: storageGet(LAST_SEEN_KEY),
      markSeen: (v) => storageSet(LAST_SEEN_KEY, v),
    });
  }

  // First run: the tour, over the day modal the example yesterday just opened.
  if (firstRun) {
    // The tour walks Today's cards, so it runs there even from a #history link.
    Views.showView('today', { replace: true });
    startFirstRunTour({
      getGoals: () => state.goals,
      addExampleGoals: () => {
        const examples = Onboarding.exampleGoals(state.goals, MAX_GOALS);
        state.goals.push(...examples);
        // Their logged time counts toward the areas, as if logged for real,
        // and is recorded like any other (in the sandbox's own record).
        examples.forEach(g => {
          const h = g.hours || 0;
          g.hours = 0; // check-hours: allow — a fresh example, before its time goes through the door
          logHours({ item: g, kind: 'task', delta: h, source: 'example' });
        });
        saveState(); render();
      },
      // The marker goes to REAL storage (the sandbox would forget it), then a
      // reload drops the sandbox: the user lands in an empty app of their own.
      finish: () => {
        realStorageSet(Onboarding.ONBOARDED_KEY, '1');
        // A new visitor has just seen the whole app: no "What's new" for
        // the version they started on. (A replay is an existing user; their
        // record stays as it was.)
        if (!replay) realStorageSet(LAST_SEEN_KEY, APP_VERSION);
        // A replay goes back to the plain address (dropping ?tour).
        if (replay) location.replace(location.pathname);
        else location.reload();
      },
    });
  }

})();
