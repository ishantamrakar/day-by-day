// UI: focus mode — the per-goal fullscreen session.
//
// DOM. Not portable; a native build rebuilds these screens.
//
// Two modals, easily confused:
//   openFocusModal      — the small per-goal sheet (hours pill, staged time
//                         ring, "Focus Mode" / "Add"). Staged time is committed
//                         before entering focus mode so taps are never lost.
//   openFullFocusMode   — the fullscreen session: intention -> mind check-in ->
//                         ambient screen -> exit reflection, where a focus-%
//                         slider splits wall-clock time into goal hours and
//                         distraction hours.
//
// A session that has started is never thrown away silently (maintainer,
// 2026-12-22): the wrap-up is the one way out of it, and only its "Discard
// this session" (which asks once) and the idle question's "Scrap" drop it.
//
// THE SNAPSHOT INVARIANT: while a session runs, its state is mirrored to
// localStorage. Every DELIBERATE close clears it, so a snapshot that survives
// means the tab crashed or reloaded mid-session. Break that pairing and the
// app will offer to resume sessions the user actually finished. The retirement
// rules for a snapshot found on a later day live in js/core/sessions.js.

import { formatHours, hexToRgb } from '../core/format.js';
import { DEFAULT_AREA_COLOR, ULTRA_FOCUS_COLOR } from '../core/palette.js';
import { fitToVisibleViewport } from './keyboard-fit.js';
import { setUpFocusPhone } from './focus-phone.js';
import { startFocusGarden } from './garden/focus-garden.js';
import { currentGarden, gardenWithSession } from './garden/garden-data.js';
import { growthLine } from './garden/plot-words.js';
import * as Sessions from '../core/sessions.js';
import { splitHours, evenPercents, rebalancePercents } from '../core/shared-time.js';
import { attentionCheck, canAdvanceCheckpoint, trimToCheckpoint, confirmedMinutes } from '../core/checkpoints.js';
import { hintWhenShown } from './hints.js';
import { genId } from '../core/store.js';
import { dayRecord } from '../core/history.js';
import { goodSpells } from '../core/insights.js';
import { showNoteToast } from './undo-toast.js';
import { icon } from './icons.js';
import { areaIcon, areaLabel } from './area-icon.js';

let _ctx = null;
const shortTime = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// After a session is saved: if it made a good spell of focus (js/core/
// insights.js), say so once, quietly (H7, 2026-12-11). Only the session that
// makes the spell says it: later sessions that extend it would repeat the
// same news. A session that wasn't part of one gets no message.
function noteGoodSpell(session) {
  const rec = dayRecord(ctx.state.date, { today: ctx.state });
  if (!rec) return;
  const end = session.timestamp, start = session.startedAt || end;
  const within = list => list.find(x => x.end >= start && x.start <= end);
  const sp = within(goodSpells(rec.sessions, rec.marks));
  if (!sp) return;
  const before = goodSpells(rec.sessions.filter(s => s.session !== session), rec.marks);
  if (before.some(x => x.end >= sp.start && x.start <= sp.end)) return;
  showNoteToast(`✦ A good spell of focus: ${shortTime(sp.start)}–${shortTime(sp.end)}`);
}


export function configure(c) { _ctx = c; }
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

const storageGet = (k) => _ctx.storageGet(k);
const storageSet = (k, v) => _ctx.storageSet(k, v);
const storageRemove = (k) => _ctx.storageRemove(k);
const FOCUS_SNAPSHOT_KEY = 'daybyday_focus_session';


// Exported for test-backlog.mjs, which checks the tools column fits with each.
export const FOCUS_WISDOM = [
  "The anxiety of not starting is always worse than the discomfort of doing the work.",
  "Distraction isn't random — it's your mind flinching away from the discomfort of real work. Lean in.",
  "You don't need to feel ready. The leap is what creates the readiness.",
  "Stop waiting for motivation. Action creates motivation, not the other way around.",
  "The discomfort you feel when starting? That's the feeling of doing something that matters.",
  "You'll never clear the decks. The question is: are you doing what matters?",
  "Every time you choose your goal over a distraction, you're voting for the person you want to become.",
];

const ENTRY_STATES = [
  { icon: 'hourglass-medium', label: 'Hard to start',     prompt: 'What\'s making it hard to begin? Is it the task itself, or something else on your mind?' },
  { icon: 'brain', label: 'Mind is scattered',  prompt: 'What\'s pulling your attention? Sometimes naming it is enough to set it aside.' },
  { icon: 'mountains', label: 'Feels too big',      prompt: 'What feels overwhelming about this? What would the smallest possible first step look like?' },
  { icon: 'device-mobile', label: 'Tempted to scroll',  prompt: 'What are you avoiding by reaching for distraction? What feels uncomfortable about diving in?' },
  { icon: 'battery-low', label: 'Low energy',         prompt: 'Is this tiredness physical, mental, or emotional? What does your body actually need right now?' },
  { icon: 'sparkle', label: 'Actually ready',      prompt: null },
  { icon: 'pencil-simple', label: 'Something else…',    prompt: 'Describe what\'s going on for you right now.', custom: true },
];

const EXIT_STATES = [
  { icon: 'target', label: 'Got into flow',               prompt: 'What helped you get there? Capture it so you can recreate it.' },
  { icon: 'waves', label: 'Some resistance, made progress', prompt: 'What created the friction? What kept you going despite it?' },
  { icon: 'wall', label: 'Kept hitting walls',           prompt: 'What wall did you keep running into? Is it a blocker you can remove, or something to work around?' },
  { icon: 'spiral', label: 'Got distracted',               prompt: 'What pulled you away? No judgment — just notice it. What would you do differently next time?' },
  { icon: 'pencil-simple', label: 'Something else…',              prompt: 'What was the experience like? Write whatever comes up.', custom: true },
];

const LESSON_SUGGESTIONS = {
  'Hard to start':     'When it\'s hard to start, try committing to just 5 minutes.',
  'Mind is scattered': 'When my mind is scattered, writing down what\'s distracting me first helps.',
  'Feels too big':     'When a task feels too big, break it into one next action and start there.',
  'Tempted to scroll': 'When I want to scroll, putting my phone out of reach for 20 minutes works.',
  'Low energy':        'When my energy is low, a short walk before starting helps more than I expect.',
};

let activeFocusOverlay = null;


// Attention: how often a running session re-checks its checkpoints (the
// thresholds themselves live in js/core/checkpoints.js), and how long a new
// checkpoint may wait before it's saved to the crash snapshot.
const FOCUS_IDLE_CHECK_MS = 30 * 1000;
const CHECKPOINT_PERSIST_MS = 10 * 1000;

// "11:42 AM" — how checkpoints and session times are shown.
const clockTime = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
// "Tuesday" for a YYYY-MM-DD date (noon, so no time zone edge flips the day).
const weekdayName = date => new Date(`${date}T12:00:00`).toLocaleDateString([], { weekday: 'long' });


export function openFocusModal(goal, index) {
  if (activeFocusOverlay) activeFocusOverlay.remove();

  const cat = ctx.getCategoryById(goal.category || 'general');
  const catColor = cat ? cat.color : DEFAULT_AREA_COLOR;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay focus-modal-overlay';
  activeFocusOverlay = overlay;

  const modal = document.createElement('div');
  modal.className = 'focus-modal';
  modal.style.setProperty('--focus-cat-color-rgb', hexToRgb(catColor));

  // Header
  const header = document.createElement('div');
  header.className = 'focus-modal-header';

  const catTag = document.createElement('span');
  catTag.className = 'focus-modal-cat-tag';
  catTag.style.setProperty('--cat-color', catColor);
  catTag.append(areaLabel(cat || ctx.getCategoryById('general'), cat ? cat.name : 'General', 14));

  const closeBtn = document.createElement('button');
  closeBtn.className = 'focus-modal-close';
  closeBtn.innerHTML = icon('x', 14);
  closeBtn.addEventListener('click', () => { overlay.remove(); activeFocusOverlay = null; });
  header.append(catTag, closeBtn);

  // Task name
  const taskName = document.createElement('h2');
  taskName.className = 'focus-modal-task-name';
  taskName.textContent = goal.name;

  // Hours pill — same pattern as goal card, clickable to edit
  const hoursDisplay = document.createElement('span');
  hoursDisplay.className = 'goal-hours-pill focus-modal-hours-pill';

  const updateHoursDisplay = () => {
    const h = ctx.state.goals[index] ? (ctx.state.goals[index].hours || 0) : (goal.hours || 0);
    if (hoursDisplay.querySelector('input')) return;
    // Reads as the existing total, distinct from the ring below it (which
    // is only what's about to be added).
    hoursDisplay.textContent = h === 0 ? 'Nothing logged yet' : `${formatHours(h)} logged today`;
    hoursDisplay.classList.toggle('goal-hours-pill--empty', h === 0);
  };
  updateHoursDisplay();

  ctx.makeInlineHoursEditor(hoursDisplay, {
    getValue: () => ctx.state.goals[index].hours,
    onCommit: (v) => {
      ctx.setHours(ctx.state.goals[index], 'task', v);
      ctx.saveState();
      ctx.renderSummary();
      // Sync card pill too
      const cardPill = ctx.goalsListEl.querySelector(`.goal-hours-pill[data-goal-index="${index}"]`);
      if (cardPill && !cardPill.querySelector('input')) {
        cardPill.textContent = formatHours(v);
        cardPill.classList.toggle('goal-hours-pill--empty', v === 0);
      }
    },
    render: updateHoursDisplay,
  });

  // ── Time to add ──
  // Staged, not live: the ring counts only what this visit is about to log
  // and starts at zero. Nothing reaches the task until "Add" is pressed, so
  // dismissing the modal adds nothing.
  const chipsSection = document.createElement('div');
  chipsSection.className = 'focus-modal-chips-section';

  const chipsLabel = document.createElement('p');
  chipsLabel.className = 'focus-modal-chips-label';
  chipsLabel.textContent = 'Log time on this task';

  // Declared before the ring: constructing it paints once, which fires
  // onChange before this button would otherwise exist.
  let addBtn = null;
  const ring = ctx.makeTimeAddRing({
    onChange: pending => {
      if (!addBtn) return;
      addBtn.disabled = pending <= 0;
      addBtn.textContent = pending > 0 ? `Add ${formatHours(pending, '0m')}` : 'Add time';
    },
  });

  chipsSection.append(chipsLabel, ring.el);

  // Divider
  const divider = document.createElement('div');
  divider.className = 'focus-modal-divider';

  // Commits the staged time onto the task. Shared by the Add button and by
  // entering focus mode, so staged time is never silently dropped.
  function commitPendingTime() {
    const pending = ring.getHours();
    if (pending <= 0) return 0;
    const delta = ctx.addHours(ctx.state.goals[index], 'task', pending, 'hand');
    ctx.saveState();
    ctx.renderSummary();
    updateHoursDisplay();
    const cardPill = ctx.goalsListEl.querySelector(`.goal-hours-pill[data-goal-index="${index}"]`);
    if (cardPill && !cardPill.querySelector('input')) {
      const h = ctx.state.goals[index].hours || 0;
      cardPill.textContent = formatHours(h);
      cardPill.classList.toggle('goal-hours-pill--empty', h === 0);
    }
    ring.reset();
    return delta;
  }

  const actions = document.createElement('div');
  actions.className = 'focus-modal-actions';

  const focusModeBtn = document.createElement('button');
  focusModeBtn.className = 'focus-enter-btn focus-enter-btn--secondary';
  focusModeBtn.innerHTML = icon('radio-button', 15) + ' Focus Mode';
  focusModeBtn.addEventListener('click', () => {
    // Don't discard staged time just because they chose to focus instead.
    commitPendingTime();
    overlay.remove();
    activeFocusOverlay = null;
    openFullFocusMode(goal, index, catColor, cat);
  });

  addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary focus-add-time-btn';
  addBtn.textContent = 'Add time';
  addBtn.disabled = true;
  addBtn.addEventListener('click', () => {
    commitPendingTime();
    overlay.remove();
    activeFocusOverlay = null;
  });

  actions.append(focusModeBtn, addBtn);

  modal.append(header, taskName, hoursDisplay, chipsSection, divider, actions);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  overlay.addEventListener('pointerdown', e => {
    if (e.target === overlay) { overlay.remove(); activeFocusOverlay = null; }
  });

  // Escape closes it like the ✕, as it does every other modal (it once didn't:
  // roadmap.md, 2026-12-09). Not from a text field: Escape in the time ring's
  // custom-time box cancels that edit (js/ui/time-ring.js), and a second press
  // then closes. Self-removing: every other way out removes the overlay.
  const onKey = e => {
    if (!overlay.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (e.key !== 'Escape' || (e.target && e.target.matches && e.target.matches('input, textarea'))) return;
    e.preventDefault();
    overlay.remove();
    activeFocusOverlay = null;
    document.removeEventListener('keydown', onKey);
  };
  document.addEventListener('keydown', onKey);
}

// `resume` (optional): a crash-recovery snapshot from FOCUS_SNAPSHOT_KEY —
// { snap, toExit }. Restores session state and boots straight to the
// ambient screen (or the exit screen when toExit is set).
export function openFullFocusMode(goal, index, catColor, cat, resume) {
  if (activeFocusOverlay) activeFocusOverlay.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay focus-fullscreen-overlay';
  overlay.style.setProperty('--focus-cat-color', catColor);
  overlay.style.setProperty('--focus-cat-color-rgb', hexToRgb(catColor));
  activeFocusOverlay = overlay;
  document.body.appendChild(overlay);
  // Stay above the on-screen keyboard (stops by itself when the overlay goes).
  fitToVisibleViewport(overlay);

  // Shared session state — carries through all screens
  const snap = resume ? resume.snap : null;
  let sessionIntention = snap ? (snap.sessionIntention || '') : '';
  let sessionEntryTag = snap ? (snap.sessionEntryTag || null) : null;
  let sessionEntryNote = snap ? (snap.sessionEntryNote || '') : '';
  let sessionNotes = snap ? (snap.sessionNotes || []) : [];
  let sessionStartTime = snap ? (snap.sessionStartTime || null) : null; // set when ambient screen opens
  let ultraFocus = snap ? !!snap.ultraFocus : false; // an hour confirmed (or "count it all" after the idle check)
  // The last checkpoint: the latest moment this session was certainly being
  // worked on (js/core/checkpoints.js). The session's start is the first;
  // restored from the snapshot on resume (older snapshots: when last saved).
  let lastCheckpoint = snap ? (snap.lastCheckpoint || snap.savedAt || snap.sessionStartTime || null) : null;
  // Set when a crashed session is wrapped up: it's counted to its last
  // checkpoint, and the exit screen says so.
  let wrappedToCheckpoint = false;
  // Other Top 5 tasks this session's time is shared with, by name (names are
  // how the snapshot identifies tasks, so a crash-resumed session keeps them).
  let sharedWith = snap ? (snap.sharedWith || []) : [];
  // The other active Top 5 tasks, the one in focus excluded.
  const otherActiveGoals = () => {
    const main = ctx.state.goals[index];
    return ctx.state.goals.filter(g => g !== main && (g.progress || 0) < 100);
  };
  // Chips for picking tasks to share time with, in the focus screens' tag
  // style. `onChange(names)` runs after every toggle.
  const makeShareChips = (onChange) => {
    const grid = document.createElement('div');
    grid.className = 'focus-entry-tags focus-share-chips';
    otherActiveGoals().forEach(g => {
      const chip = document.createElement('button');
      chip.className = 'focus-entry-tag focus-entry-tag--compact' + (sharedWith.includes(g.name) ? ' selected' : '');
      const label = document.createElement('span');
      label.className = 'focus-tag-label';
      label.textContent = g.name;
      chip.appendChild(label);
      chip.addEventListener('click', () => {
        sharedWith = sharedWith.includes(g.name)
          ? sharedWith.filter(n => n !== g.name)
          : [...sharedWith, g.name];
        chip.classList.toggle('selected', sharedWith.includes(g.name));
        onChange(sharedWith);
      });
      grid.appendChild(chip);
    });
    return grid;
  };
  // What was entered on the wrap-up, kept while you're back in the session.
  let wrapUpDraft = null;
  let overrideTotalMins = null; // set when user logs custom hours from the idle dialog

  // Crash backup: while a session runs, a snapshot lives in localStorage.
  // Written at ambient start and on every meaningful change; cleared on
  // every deliberate close so it only survives crashes/reloads.
  function persistSnapshot() {
    storageSet(FOCUS_SNAPSHOT_KEY, JSON.stringify({
      // The app's current day, not the calendar date: they differ while the
      // clock is behind the open day (see isNewDay in js/core/day.js), and
      // the session belongs to the day it was worked in.
      date: ctx.state.date,
      goalName: goal.name,
      category: goal.category || null,
      sessionStartTime, sessionIntention, sessionEntryTag, sessionEntryNote,
      sessionNotes, ultraFocus, sharedWith, lastCheckpoint,
      savedAt: Date.now(),
    }));
  }
  function clearSnapshot() { storageRemove(FOCUS_SNAPSHOT_KEY); }

  // ── helpers ──────────────────────────────────────────────

  function transition(fromEl, buildNext) {
    if (fromEl.classList.contains('focus-full-screen')) {
      fromEl.classList.add('focus-screen-exit');
    } else {
      // Ambient screen uses inline style transitions
      fromEl.style.opacity = '0';
      fromEl.style.transform = 'translateY(-12px)';
    }
    setTimeout(() => {
      fromEl.remove();
      const next = buildNext();
      overlay.appendChild(next);
      if (next.classList.contains('focus-full-screen')) {
        requestAnimationFrame(() => next.classList.add('focus-screen-enter'));
      }
    }, 280);
  }

  function makeScreen(extraClass) {
    const s = document.createElement('div');
    s.className = 'focus-full-screen' + (extraClass ? ' ' + extraClass : '');
    return s;
  }

  function makeLabel(text, cls) {
    const el = document.createElement('p');
    el.className = cls || 'focus-entry-label';
    el.textContent = text;
    return el;
  }

  function makeTextarea(placeholder, rows, cls) {
    const ta = document.createElement('textarea');
    ta.className = cls || 'focus-lesson-input';
    ta.placeholder = placeholder;
    ta.rows = rows || 3;
    return ta;
  }

  function makeTagGrid(states, onSelect) {
    const grid = document.createElement('div');
    grid.className = 'focus-entry-tags';
    states.forEach(({ icon: iconName, label, custom }) => {
      const btn = document.createElement('button');
      btn.className = 'focus-entry-tag';
      btn.dataset.label = label;
      if (custom) {
        btn.innerHTML = `<span class="focus-tag-icon">${icon(iconName, 24)}</span><span class="focus-tag-label">${label}</span>`;
        btn.addEventListener('click', () => {
          grid.querySelectorAll('.focus-entry-tag').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          onSelect(label, true);
        });
      } else {
        btn.innerHTML = `<span class="focus-tag-icon">${icon(iconName, 24)}</span><span class="focus-tag-label">${label}</span>`;
        btn.addEventListener('click', () => {
          grid.querySelectorAll('.focus-entry-tag').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
          onSelect(label, false);
        });
      }
      grid.appendChild(btn);
    });
    return grid;
  }

  // For the screens before the session starts: there is nothing to lose yet.
  function makeCloseBtn() {
    const btn = document.createElement('button');
    btn.className = 'focus-fullscreen-close';
    btn.title = 'Close focus mode';
    btn.innerHTML = icon('x', 16);
    btn.addEventListener('click', () => {
      clearSnapshot(); overlay.remove(); activeFocusOverlay = null;
    });
    return btn;
  }

  // ── Screen 1: Intention ──────────────────────────────────

  function buildIntentionScreen() {
    const screen = makeScreen('focus-intention-screen');

    const label = makeLabel('What do you want to achieve in this session?');
    const sub = makeLabel('Set an intention — even a rough one. It helps.', 'focus-entry-sublabel');

    const intentionInput = makeTextarea('e.g. "Get the first draft of the intro written" or "figure out why the bug is happening"', 3, 'focus-lesson-input focus-intention-input');

    const nextBtn = document.createElement('button');
    nextBtn.className = 'focus-enter-btn focus-entry-start';
    nextBtn.textContent = 'Next →';
    nextBtn.addEventListener('click', () => {
      sessionIntention = intentionInput.value.trim();
      transition(screen, buildEntryScreen);
    });

    const skipBtn = document.createElement('button');
    skipBtn.className = 'focus-skip-btn';
    skipBtn.textContent = 'Skip intention';
    skipBtn.addEventListener('click', () => transition(screen, buildEntryScreen));

    screen.append(makeCloseBtn(), label, sub, intentionInput, nextBtn, skipBtn);
    return screen;
  }

  // ── Screen 2: Entry check-in ─────────────────────────────

  function buildEntryScreen() {
    const screen = makeScreen('focus-entry-screen');

    const label = makeLabel('How\'s your mind right now?');
    const sub = makeLabel('Pick what fits — or skip straight in.', 'focus-entry-sublabel');

    // Journaling area — revealed after tag pick (if prompt exists)
    const journalArea = document.createElement('div');
    journalArea.className = 'focus-journal-area hidden';
    const journalPrompt = document.createElement('p');
    journalPrompt.className = 'focus-lesson-label';
    const journalInput = makeTextarea('Write freely…', 3);
    journalArea.append(journalPrompt, journalInput);

    // Custom label input — shown when "Something else…" picked
    const customLabelArea = document.createElement('div');
    customLabelArea.className = 'focus-journal-area hidden';
    const customInput = makeTextarea('Describe how you\'re feeling…', 2);
    customLabelArea.appendChild(customInput);

    const tagGrid = makeTagGrid(ENTRY_STATES, (label, isCustom) => {
      sessionEntryTag = label;
      if (isCustom) {
        journalArea.classList.add('hidden');
        customLabelArea.classList.remove('hidden');
        customInput.focus({ preventScroll: true });
      } else {
        customLabelArea.classList.add('hidden');
        const stateObj = ENTRY_STATES.find(s => s.label === label);
        if (stateObj && stateObj.prompt) {
          journalPrompt.textContent = stateObj.prompt;
          journalArea.classList.remove('hidden');
          journalInput.focus({ preventScroll: true });
        } else {
          journalArea.classList.add('hidden');
        }
      }
    });

    const beginBtn = document.createElement('button');
    beginBtn.className = 'focus-enter-btn focus-entry-start';
    beginBtn.textContent = 'Begin →';
    beginBtn.addEventListener('click', () => {
      if (sessionEntryTag === 'Something else…') {
        sessionEntryNote = customInput.value.trim();
        sessionEntryTag = sessionEntryNote || 'Something else';
      } else {
        sessionEntryNote = journalInput.value.trim();
      }
      transition(screen, buildAmbientScreen);
    });

    const skipBtn = document.createElement('button');
    skipBtn.className = 'focus-skip-btn';
    skipBtn.textContent = 'Skip';
    skipBtn.addEventListener('click', () => transition(screen, buildAmbientScreen));

    screen.append(makeCloseBtn(), label, sub, tagGrid, journalArea, customLabelArea, beginBtn, skipBtn);
    return screen;
  }

  // ── Screen 3: Ambient (3-column) ─────────────────────────

  function buildAmbientScreen() {
    if (!sessionStartTime) sessionStartTime = Date.now(); // preserved on crash-resume
    if (!lastCheckpoint) lastCheckpoint = sessionStartTime; // starting is the first checkpoint
    persistSnapshot();
    overlay.scrollTop = 0; // back from a wrap-up that was scrolled down (phones)

    const screen = document.createElement('div');
    screen.className = 'focus-ambient-screen';
    screen.style.setProperty('--cat-color', catColor);

    // Computers only (phones have Done in reach). It once threw the session
    // away without a word; now it leads to the wrap-up, like the done button.
    const closeBtn = document.createElement('button');
    closeBtn.className = 'focus-fullscreen-close focus-ambient-close';
    closeBtn.title = 'Finish this session';
    closeBtn.setAttribute('aria-label', closeBtn.title);
    closeBtn.innerHTML = icon('x', 16);
    closeBtn.addEventListener('click', () => finish());
    screen.appendChild(closeBtn);

    // ── LEFT: Journal log ──────────────────────────────────
    const leftCol = document.createElement('div');
    leftCol.className = 'focus-col focus-col-left';

    const leftTitle = document.createElement('p');
    leftTitle.className = 'focus-col-title';
    leftTitle.textContent = 'This session';

    // Intention block
    if (sessionIntention) {
      const intentBlock = document.createElement('div');
      intentBlock.className = 'focus-journal-block';
      const intentLabel = document.createElement('span');
      intentLabel.className = 'focus-journal-block-label';
      intentLabel.textContent = 'Intention';
      const intentText = document.createElement('p');
      intentText.className = 'focus-journal-block-text';
      intentText.textContent = sessionIntention;
      intentBlock.append(intentLabel, intentText);
      leftCol.append(leftTitle, intentBlock);
    } else {
      leftCol.appendChild(leftTitle);
    }

    // Entry state block
    if (sessionEntryTag) {
      const entryBlock = document.createElement('div');
      entryBlock.className = 'focus-journal-block';
      const entryLabel = document.createElement('span');
      entryLabel.className = 'focus-journal-block-label';
      entryLabel.textContent = 'State of mind';
      const entryText = document.createElement('p');
      entryText.className = 'focus-journal-block-text';
      entryText.textContent = sessionEntryTag + (sessionEntryNote ? ` — "${sessionEntryNote}"` : '');
      entryBlock.append(entryLabel, entryText);
      leftCol.appendChild(entryBlock);
    }

    // Live notes list — updates as notes are saved
    const notesListEl = document.createElement('div');
    notesListEl.className = 'focus-notes-list';
    const renderNotesList = () => {
      notesListEl.innerHTML = '';
      if (sessionNotes.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'focus-notes-empty';
        empty.textContent = 'Notes you add will appear here.';
        notesListEl.appendChild(empty);
      } else {
        sessionNotes.forEach(n => {
          // Notes are { text, at } — but tolerate plain strings from
          // snapshots written before timestamps existed.
          const noteEl = document.createElement('div');
          noteEl.className = 'focus-note-item';
          const dot = document.createElement('span');
          dot.className = 'focus-note-dot';
          const txt = document.createElement('span');
          txt.textContent = typeof n === 'string' ? n : n.text;
          noteEl.append(dot, txt);
          if (n.at) {
            const time = document.createElement('span');
            time.className = 'focus-note-time';
            time.textContent = new Date(n.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            noteEl.appendChild(time);
          }
          notesListEl.appendChild(noteEl);
        });
      }
    };
    renderNotesList();
    leftCol.appendChild(notesListEl);

    // ── CENTER: Task + clock + add note ───────────────────
    const centerCol = document.createElement('div');
    centerCol.className = 'focus-col focus-col-center';

    const catEl = document.createElement('div');
    catEl.className = 'focus-ambient-cat';
    // The area's icon, large, above the task (an emoji until 2026-12-15).
    catEl.innerHTML = areaIcon(cat || ctx.getCategoryById('general'), 40);

    const nameEl = document.createElement('h1');
    nameEl.className = 'focus-ambient-name';
    nameEl.textContent = goal.name;

    const clockEl = document.createElement('div');
    clockEl.className = 'focus-ambient-clock';
    const tick = () => { clockEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
    tick();
    const clockInterval = setInterval(tick, 10000);

    // ── Attention: checkpoints, the idle question, Ultra Focus ──
    // Every click, key press or scroll inside the running session is a
    // checkpoint (js/core/checkpoints.js): proof you were here, working.
    // Mouse movement and returning to the tab are not. Nor are the done
    // button and the X: finishing says nothing about the time before it, and the exit
    // screen shows how much of the session the checkpoints confirm. The idle
    // dialog sits outside this screen, so its clicks never count either; its
    // answers set the checkpoint themselves.
    //
    // Timestamp-based throughout, so a late tick after machine sleep still
    // sees the full gap. The isConnected guards self-clear on every teardown
    // path, including the midnight rollover, which removes the overlay.
    let idleDialogEl = null;
    let checkpointPersistTimer = null;

    function markCheckpoint() {
      if (idleDialogEl) return;
      const now = Date.now();
      // An hour or more since the last one (say, the first click after the
      // laptop wakes): ask about that time rather than counting it silently.
      if (!canAdvanceCheckpoint(lastCheckpoint, now)) { showIdleDialog(); return; }
      lastCheckpoint = now;
      // Saved to the crash snapshot within CHECKPOINT_PERSIST_MS: a crash or
      // the midnight rollover loses seconds of certainty, not more.
      if (!checkpointPersistTimer) {
        checkpointPersistTimer = setTimeout(() => {
          checkpointPersistTimer = null;
          if (screen.isConnected) persistSnapshot();
        }, CHECKPOINT_PERSIST_MS);
      }
      checkAttention();
    }
    const onExplicitAction = e => {
      if (e.target && e.target.closest && e.target.closest('.focus-done-btn, .focus-ambient-close')) return;
      markCheckpoint();
    };
    ['pointerdown', 'keydown', 'wheel'].forEach(type =>
      screen.addEventListener(type, onExplicitAction, { capture: true, passive: true }));

    // An hour without a checkpoint → ask; an hour confirmed → Ultra Focus,
    // quietly, with no question.
    function checkAttention() {
      if (!screen.isConnected || idleDialogEl) return;
      const verdict = attentionCheck({ sessionStart: sessionStartTime, lastCheckpoint, now: Date.now(), ultra: ultraFocus });
      if (verdict === 'ask') showIdleDialog();
      else if (verdict === 'ultra') applyUltraFocus();
    }
    const attentionInterval = setInterval(() => {
      if (!screen.isConnected) { clearInterval(attentionInterval); return; }
      checkAttention();
    }, FOCUS_IDLE_CHECK_MS);
    // Once on arrival too, so a session resumed after a long gap asks straight
    // away. Deferred: this screen isn't in the document until it's returned.
    setTimeout(checkAttention, 50);

    function stopAmbientIntervals() {
      clearInterval(attentionInterval);
      clearInterval(clockInterval);
      if (breatheInterval) clearInterval(breatheInterval);
      // Leaving the running session: save a checkpoint still waiting to be.
      if (checkpointPersistTimer) {
        clearTimeout(checkpointPersistTimer);
        checkpointPersistTimer = null;
        persistSnapshot();
      }
    }

    function applyUltraFocus() {
      // Guard on this screen's badge, not the flag: a session resumed after a
      // crash, or returned to from the wrap-up, has ultraFocus=true but still
      // needs its visuals.
      if (clockEl.nextElementSibling?.classList.contains('focus-ultra-badge')) return;
      ultraFocus = true;
      overlay.classList.add('focus-ultra');
      overlay.style.setProperty('--focus-cat-color', ULTRA_FOCUS_COLOR);
      overlay.style.setProperty('--focus-cat-color-rgb', hexToRgb(ULTRA_FOCUS_COLOR));
      const badge = document.createElement('span');
      badge.className = 'focus-ultra-badge';
      badge.innerHTML = `${icon('fire-fill', 12)}<span>Ultra focus</span>`;
      clockEl.insertAdjacentElement('afterend', badge);
      persistSnapshot();
    }

    function showIdleDialog() {
      // Anchored to the last checkpoint, frozen here until a choice is made:
      // everything before it is certain, only the time since is in question.
      const awayStart = lastCheckpoint;

      const scrim = document.createElement('div');
      scrim.className = 'focus-idle-scrim';
      idleDialogEl = scrim;

      const dialog = document.createElement('div');
      dialog.className = 'focus-idle-dialog';

      const title = document.createElement('p');
      title.className = 'focus-idle-title';
      title.textContent = 'Still working on this?';

      const away = document.createElement('p');
      away.className = 'focus-idle-away';
      const updateAway = () => {
        away.textContent = `Your last activity here was at ${clockTime(awayStart)}, ${formatHours((Date.now() - awayStart) / 3600000, 'a little while')} ago.`;
      };
      updateAway();
      const awayInterval = setInterval(() => {
        if (!scrim.isConnected) { clearInterval(awayInterval); return; }
        updateAway();
      }, 10000);

      function closeIdleDialog() {
        clearInterval(awayInterval);
        scrim.remove();
        idleDialogEl = null;
        ctx.markActivity(); // answering means the user is back
      }

      function makeIdleBtn(text, extraClass) {
        const b = document.createElement('button');
        b.className = 'focus-idle-btn' + (extraClass ? ' ' + extraClass : '');
        b.textContent = text;
        return b;
      }

      // 1. Keep counting — this is a marathon. Acknowledge it.
      const stillBtn = makeIdleBtn('I\'m still focusing — count it all', 'focus-idle-btn--primary');
      stillBtn.addEventListener('click', () => {
        lastCheckpoint = Date.now(); // all of it counts, so all of it is confirmed
        applyUltraFocus();
        persistSnapshot();
        closeIdleDialog();
      });

      // 2. Trim the time since the last checkpoint, keep the session going.
      const trimBtn = makeIdleBtn(`I stepped away — don't count the time since ${clockTime(awayStart)}`);
      trimBtn.addEventListener('click', () => {
        const now = Date.now();
        sessionStartTime = trimToCheckpoint(sessionStartTime, awayStart, now);
        lastCheckpoint = now; // back now
        persistSnapshot();
        closeIdleDialog();
      });

      // 3. End now, logging hours the user chooses.
      const customBtn = makeIdleBtn('Wrap up — I\'ll log the hours myself');
      const hoursArea = document.createElement('div');
      hoursArea.className = 'focus-idle-hours-area hidden';
      const hoursInput = document.createElement('input');
      hoursInput.type = 'number';
      hoursInput.className = 'focus-idle-hours-input';
      hoursInput.min = '0'; hoursInput.max = '24'; hoursInput.step = '0.25';
      const hoursConfirm = makeIdleBtn('End session', 'focus-idle-btn--primary');
      hoursArea.append(hoursInput, hoursConfirm);
      customBtn.addEventListener('click', () => {
        hoursArea.classList.remove('hidden');
        // Prefill with the time before the away gap began.
        const activeHours = Math.max(0, Math.round((awayStart - sessionStartTime) / 36000) / 100);
        hoursInput.value = String(activeHours);
        hoursInput.focus({ preventScroll: true });
        hoursInput.select();
      });
      hoursConfirm.addEventListener('click', () => {
        const v = parseFloat(hoursInput.value);
        if (!isFinite(v) || v < 0 || v > 24) {
          hoursInput.classList.add('focus-idle-input-error');
          setTimeout(() => hoursInput.classList.remove('focus-idle-input-error'), 600);
          return;
        }
        overrideTotalMins = Math.round(v * 60);
        closeIdleDialog();
        finish();
      });
      hoursInput.addEventListener('keydown', e => { if (e.key === 'Enter') hoursConfirm.click(); });

      // 4. Scrap — same discard path as the close button.
      const scrapBtn = makeIdleBtn('Scrap this session', 'focus-idle-btn--quiet');
      scrapBtn.addEventListener('click', () => {
        stopAmbientIntervals();
        closeIdleDialog();
        clearSnapshot();
        overlay.remove();
        activeFocusOverlay = null;
      });

      const actions = document.createElement('div');
      actions.className = 'focus-idle-actions';
      actions.append(stillBtn, trimBtn, customBtn, hoursArea, scrapBtn);

      dialog.append(title, away, actions);
      scrim.appendChild(dialog);
      overlay.appendChild(scrim);
    }

    // Add note area — always visible in center
    const noteInputWrapper = document.createElement('div');
    noteInputWrapper.className = 'focus-note-input-wrapper';
    const noteInput = makeTextarea('Capture a thought, a blocker, a breakthrough…', 3, 'focus-lesson-input focus-notes-input');
    // No length limit: the box grows with what you write (up to a cap, past
    // which it scrolls with its scrollbar hidden), rather than hiding the
    // text in a fixed little window.
    const fitNoteInput = () => {
      noteInput.style.height = 'auto';
      noteInput.style.height = Math.min(noteInput.scrollHeight + 2, window.innerHeight * 0.4) + 'px';
    };
    noteInput.addEventListener('input', fitNoteInput);
    const saveNoteBtn = document.createElement('button');
    saveNoteBtn.className = 'focus-note-save-btn';
    saveNoteBtn.textContent = 'Save note';
    saveNoteBtn.addEventListener('click', () => {
      if (keepNote()) phone.noteSaved(); // phones: the sheet closes once saved
    });
    function keepNote() {
      const text = noteInput.value.trim();
      if (!text) return false;
      sessionNotes.push({ text, at: Date.now() });
      noteInput.value = '';
      noteInput.style.height = '';
      renderNotesList();
      persistSnapshot();
      return true;
    }
    // Enter saves the note as a new bullet; Shift+Enter makes a newline.
    noteInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        saveNoteBtn.click();
      }
    });
    noteInputWrapper.append(noteInput, saveNoteBtn);

    const doneBtn = document.createElement('button');
    doneBtn.className = 'focus-done-btn';
    doneBtn.textContent = 'I\'m done for now';
    doneBtn.addEventListener('click', () => finish());

    // To the wrap-up. A note still in its box is kept, not lost with the screen.
    let finishing = false;
    function finish() {
      if (finishing) return; // a second tap while the screen fades
      finishing = true;
      keepNote();
      stopAmbientIntervals();
      transition(screen, buildExitScreen);
    }

    centerCol.append(catEl, nameEl, clockEl, noteInputWrapper, doneBtn);

    // ── RIGHT: Focus tools ─────────────────────────────────
    const rightCol = document.createElement('div');
    rightCol.className = 'focus-col focus-col-right';

    const rightTitle = document.createElement('p');
    rightTitle.className = 'focus-col-title';
    rightTitle.textContent = 'Focus tools';

    const wisdomCard = document.createElement('div');
    // Icon beside the quote, not above it: the whole tools column has to fit
    // in 640px with the longest quote (three lines at 1400px wide).
    wisdomCard.className = 'focus-tool-card focus-wisdom-card';
    const wisdomIcon = document.createElement('span');
    wisdomIcon.className = 'focus-tool-icon';
    wisdomIcon.innerHTML = icon('lightbulb', 16);
    const wisdomText = document.createElement('p');
    wisdomText.className = 'focus-tool-text';
    wisdomText.textContent = FOCUS_WISDOM[Math.floor(Math.random() * FOCUS_WISDOM.length)];
    wisdomCard.append(wisdomIcon, wisdomText);

    // Box breathing and grounding sit side by side as compact tiles (little
    // text each), so the whole tools column fits without scrolling.
    const BREATHE_HINT = 'In 4 · Hold 4 · Out 4 · Hold 4';
    const breatheCard = document.createElement('div');
    breatheCard.className = 'focus-tool-card focus-tool-card--tile focus-breathe-card';
    const breatheIcon = document.createElement('span');
    breatheIcon.className = 'focus-tool-icon';
    breatheIcon.innerHTML = icon('wind', 16);
    const breatheTitle = document.createElement('p');
    breatheTitle.className = 'focus-tool-label';
    breatheTitle.textContent = 'Box breathing';
    const breatheDesc = document.createElement('p');
    breatheDesc.className = 'focus-tool-text';
    breatheDesc.textContent = BREATHE_HINT;
    const breatheBtn = document.createElement('button');
    breatheBtn.className = 'focus-tool-btn';
    breatheBtn.textContent = 'Start';
    let breatheInterval = null;
    let breathePhase = 0;
    const breathePhases = ['Breathe in…', 'Hold…', 'Breathe out…', 'Hold…'];
    // Phones: a ring that opens, holds, closes and holds with the words
    // (style.css, by data-phase), while the other tools step aside.
    const breatheRing = document.createElement('span');
    breatheRing.className = 'focus-breathe-ring';
    breatheRing.setAttribute('aria-hidden', 'true');
    const showPhase = () => {
      breatheDesc.textContent = breathePhases[breathePhase];
      breatheRing.dataset.phase = String(breathePhase);
    };
    function stopBreathing() {
      clearInterval(breatheInterval);
      breatheInterval = null;
      breatheBtn.textContent = 'Start';
      breatheDesc.textContent = BREATHE_HINT;
      breatheDesc.classList.remove('focus-breathe-active');
      rightCol.classList.remove('focus-breathing');
      delete breatheRing.dataset.phase;
      phone.refresh();
    }
    breatheBtn.addEventListener('click', () => {
      if (breatheInterval) { stopBreathing(); return; }
      breathePhase = 0;
      breatheDesc.classList.add('focus-breathe-active');
      rightCol.classList.add('focus-breathing');
      breatheBtn.textContent = 'Stop';
      void breatheRing.offsetWidth; // drawn small first, so the first breath opens it
      showPhase();
      breatheInterval = setInterval(() => {
        breathePhase = (breathePhase + 1) % 4;
        showPhase();
      }, 4000);
      phone.refresh();
    });
    breatheTitle.prepend(breatheIcon); // icon beside the title, as on every tool card
    breatheCard.append(breatheRing, breatheTitle, breatheDesc, breatheBtn);

    const groundCard = document.createElement('div');
    groundCard.className = 'focus-tool-card focus-tool-card--tile';
    const groundIcon = document.createElement('span');
    groundIcon.className = 'focus-tool-icon';
    groundIcon.innerHTML = icon('leaf', 16);
    const groundTitle = document.createElement('p');
    groundTitle.className = 'focus-tool-label';
    groundTitle.textContent = 'Grounding';
    const groundText = document.createElement('p');
    groundText.className = 'focus-tool-text';
    groundText.textContent = '5 see · 4 touch · 3 hear · 2 smell · 1 taste';
    groundTitle.prepend(groundIcon);
    groundCard.append(groundTitle, groundText);

    const tilePair = document.createElement('div');
    tilePair.className = 'focus-tool-pair';
    tilePair.append(breatheCard, groundCard);

    // Something else surfaced mid-session? Park it in the backlog through the
    // usual task modal (it stacks above this screen) and carry on — no need to
    // hold it in your head or write it down somewhere else.
    const parkCard = document.createElement('div');
    parkCard.className = 'focus-tool-card focus-park-card';
    const parkIcon = document.createElement('span');
    parkIcon.className = 'focus-tool-icon';
    parkIcon.innerHTML = icon('note-pencil', 16);
    const parkTitle = document.createElement('p');
    parkTitle.className = 'focus-tool-label';
    parkTitle.textContent = 'Remembered something?';
    const PARK_HINT = 'Park it in the backlog and come back to this.';
    const parkText = document.createElement('p');
    parkText.className = 'focus-tool-text';
    parkText.textContent = PARK_HINT;
    const parkBtn = document.createElement('button');
    parkBtn.className = 'focus-tool-btn';
    parkBtn.textContent = 'Add to backlog';
    let parkResetTimer = null;
    parkBtn.addEventListener('click', () => {
      // Dressed to match this session: dark, in its colour — read live, so an
      // Ultra Focus session's gold carries through too.
      const rgb = getComputedStyle(overlay).getPropertyValue('--focus-cat-color-rgb').trim();
      const theme = { dark: true, accent: rgb ? `rgb(${rgb})` : catColor };
      ctx.openAddToBacklogModal('', item => {
        markCheckpoint(); // the modal sits outside this screen; adding is still work
        parkText.textContent = `“${item.name}” is in your backlog ✓`;
        clearTimeout(parkResetTimer);
        parkResetTimer = setTimeout(() => { parkText.textContent = PARK_HINT; }, 5000);
      }, theme);
    });
    parkTitle.prepend(parkIcon);
    parkCard.append(parkTitle, parkText, parkBtn);

    // Working on more than this task? Pick the others now and the session's
    // time is split between them at the end (the exit screen asks how much).
    const shareCard = document.createElement('div');
    shareCard.className = 'focus-tool-card focus-share-card';
    const shareIcon = document.createElement('span');
    shareIcon.className = 'focus-tool-icon';
    shareIcon.innerHTML = icon('link', 16);
    const shareTitle = document.createElement('p');
    shareTitle.className = 'focus-tool-label';
    shareTitle.textContent = 'Working on more than one thing?';
    const shareText = document.createElement('p');
    shareText.className = 'focus-tool-text';
    const shareHint = () => {
      shareText.textContent = sharedWith.length
        ? `Sharing this session with ${sharedWith.join(', ')}. You'll split the time at the end.`
        : 'Bring in other Top 5 tasks and split this session\'s time at the end.';
    };
    shareHint();
    const shareBtn = document.createElement('button');
    shareBtn.className = 'focus-tool-btn';
    shareBtn.textContent = 'Bring in a task';
    let shareChips = null;
    shareBtn.addEventListener('click', () => {
      if (shareChips) { shareChips.remove(); shareChips = null; shareBtn.textContent = 'Bring in a task'; return; }
      if (otherActiveGoals().length === 0) {
        shareText.textContent = 'No other tasks in Top 5 right now.';
        return;
      }
      shareChips = makeShareChips(() => { shareHint(); persistSnapshot(); });
      shareCard.insertBefore(shareChips, shareBtn);
      shareBtn.textContent = 'Done';
    });
    shareTitle.prepend(shareIcon);
    shareCard.append(shareTitle, shareText, shareBtn);

    rightCol.append(rightTitle, wisdomCard, tilePair, shareCard, parkCard);

    const grid = document.createElement('div');
    grid.className = 'focus-ambient-grid';
    grid.append(leftCol, centerCol, rightCol);
    screen.appendChild(grid);

    // On phones: the task, the garden and one row (js/ui/focus-phone.js).
    const noteCount = n => `${n} note${n === 1 ? '' : 's'}`;
    const phone = setUpFocusPhone({
      overlay, screen, grid, left: leftCol, right: rightCol, note: noteInputWrapper, noteHome: doneBtn, nameEl, catEl,
      aim: () => [sessionIntention, sessionNotes.length ? noteCount(sessionNotes.length) : ''].filter(Boolean).join('  ·  '),
      isBreathing: () => !!breatheInterval,
      stopBreathing,
      onDone: finish,
    });

    // Crash-resumed ultra session → re-apply the gold visuals
    if (ultraFocus) applyUltraFocus();

    startFocusGarden(screen, { id: goal.category || 'general', color: catColor });

    // Animate in
    screen.style.opacity = '0';
    screen.style.transition = 'opacity 0.35s ease';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      screen.style.opacity = '1';
    }));

    // First session ever: a one-off tip (js/ui/hints.js). Not on a resumed
    // one, which may open with "Still working on this?" straight away.
    if (!snap) hintWhenShown(screen, 'focus-session');
    return screen;
  }

  // ── Screen 4: Exit check-in ──────────────────────────────

  function buildExitScreen() {
    const screen = makeScreen('focus-exit-screen');

    // Compute total session minutes (idle dialog may have set an override)
    const sessionMs = sessionStartTime ? (Date.now() - sessionStartTime) : 0;
    const totalMins = overrideTotalMins !== null ? overrideTotalMins : Math.round(sessionMs / 60000);

    const label = makeLabel('How did it go?');
    const sub = makeLabel('No judgment — just honest.', 'focus-entry-sublabel');
    // Past midnight, the session's day is still open (app.js checkForNewDay):
    // say which day the time goes to, so it isn't a surprise tomorrow.
    if (ctx.getTodayString() !== ctx.state.date) {
      sub.textContent += ` It's past midnight, so this session counts on ${weekdayName(ctx.state.date)}, the day it began.`;
      sub.classList.add('focus-day-note');
    }

    // ── Focus % slider ───────────────────────────────────────
    const sliderSection = document.createElement('div');
    sliderSection.className = 'focus-pct-section';

    const sliderLabel = document.createElement('p');
    sliderLabel.className = 'focus-lesson-label';
    sliderLabel.textContent = 'How much of this session were you actually focused?';

    const sliderRow = document.createElement('div');
    sliderRow.className = 'focus-pct-row';

    const slider = document.createElement('input');
    slider.type = 'range'; slider.min = '0'; slider.max = '100'; slider.step = '5'; slider.value = '80';
    slider.className = 'focus-pct-slider';

    const sliderVal = document.createElement('span');
    sliderVal.className = 'focus-pct-value';
    sliderVal.textContent = '80%';

    const updateSlider = () => {
      const pct = parseInt(slider.value);
      sliderVal.textContent = pct + '%';
      const focused = Math.round(totalMins * pct / 100);
      const distracted = totalMins - focused;
      timeBreakdown.textContent = totalMins > 0
        ? `${focused}m focused · ${distracted}m distracted`
        : 'Set time via the hours pill after closing';
      slider.style.background = `linear-gradient(to right, rgba(var(--focus-cat-color-rgb, var(--accent-rgb)),0.8) 0%, rgba(var(--focus-cat-color-rgb, var(--accent-rgb)),0.8) ${pct}%, rgba(var(--on-night-rgb),0.12) ${pct}%)`;
      // Show distraction capture if ≥50% distracted
      distractionCapture.classList.toggle('hidden', pct > 50);
      if (sharePcts.length) renderShareAmounts();
      showGrowth();
    };

    slider.addEventListener('input', updateSlider);
    sliderRow.append(slider, sliderVal);

    const timeBreakdown = document.createElement('p');
    timeBreakdown.className = 'focus-entry-sublabel';

    // What the checkpoints confirm: a quiet reference while setting the
    // focus %, nothing applied automatically. Hidden when hours were typed in.
    const confirmedLine = document.createElement('p');
    confirmedLine.className = 'focus-entry-sublabel focus-confirmed-line';
    const asTime = m => formatHours(m / 60, '0m');
    if (wrappedToCheckpoint) {
      confirmedLine.textContent = `Counted up to your last activity at ${clockTime(lastCheckpoint)}.`;
    } else if (overrideTotalMins === null && totalMins > 0 && sessionStartTime && lastCheckpoint) {
      const confirmed = Math.min(totalMins, confirmedMinutes(sessionStartTime, lastCheckpoint));
      const since = totalMins - confirmed;
      confirmedLine.textContent = confirmed === 0
        ? `No activity here since you started, ${asTime(since)} ago`
        : since === 0
          ? `${asTime(confirmed)} confirmed by your activity`
          : `${asTime(confirmed)} confirmed by your activity · ${asTime(since)} since your last activity`;
    } else {
      confirmedLine.classList.add('hidden');
    }

    sliderSection.append(sliderLabel, sliderRow, timeBreakdown, confirmedLine);

    // ── Shared time: did this session cover other tasks too? ──
    // Pick them and split the focused time by percent; each task (and its own
    // life area) is credited its share. Starts with tasks brought in during
    // the session; none picked means the main task gets it all, as before.
    const shareSection = document.createElement('div');
    shareSection.className = 'focus-share-section';
    const shareLabel = document.createElement('p');
    shareLabel.className = 'focus-lesson-label';
    shareLabel.textContent = 'Did you work on anything else?';
    const shareRows = document.createElement('div');
    shareRows.className = 'focus-share-rows';
    let sharePcts = [];
    const shareNames = () => [goal.name, ...sharedWith];
    const focusedHours = () => {
      const mins = Math.round(totalMins * parseInt(slider.value) / 100);
      return Math.round(mins / 60 * 100) / 100;
    };
    function renderShareAmounts() {
      const hours = splitHours(focusedHours(), sharePcts);
      shareRows.querySelectorAll('.focus-share-row').forEach((row, i) => {
        const range = row.querySelector('.focus-pct-slider');
        range.value = String(sharePcts[i]);
        range.style.background = `linear-gradient(to right, rgba(var(--focus-cat-color-rgb, var(--accent-rgb)),0.8) 0%, rgba(var(--focus-cat-color-rgb, var(--accent-rgb)),0.8) ${sharePcts[i]}%, rgba(var(--on-night-rgb),0.12) ${sharePcts[i]}%)`;
        row.querySelector('.focus-share-amount').textContent = `${sharePcts[i]}% · ${formatHours(hours[i], '0m')}`;
      });
    }
    function renderShareRows() {
      shareRows.innerHTML = '';
      if (sharedWith.length === 0) { sharePcts = []; return; }
      sharePcts = evenPercents(shareNames().length);
      shareNames().forEach((name, i) => {
        const row = document.createElement('div');
        row.className = 'focus-share-row';
        const nameEl = document.createElement('span');
        nameEl.className = 'focus-share-name';
        nameEl.textContent = name;
        const range = document.createElement('input');
        range.type = 'range'; range.min = '0'; range.max = '100'; range.step = '1';
        range.className = 'focus-pct-slider';
        range.setAttribute('aria-label', `Share of this session for ${name}`);
        range.addEventListener('input', () => {
          sharePcts = rebalancePercents(sharePcts, i, parseInt(range.value));
          renderShareAmounts();
          showGrowth();
        });
        const amount = document.createElement('span');
        amount.className = 'focus-share-amount';
        row.append(nameEl, range, amount);
        shareRows.appendChild(row);
      });
      renderShareAmounts();
    }
    if (otherActiveGoals().length > 0) {
      const shareChipsEl = makeShareChips(() => { renderShareRows(); showGrowth(); });
      shareSection.append(shareLabel, shareChipsEl, shareRows);
      renderShareRows();
    }

    // ── What it grew ─────────────────────────────────────────
    // One line, so effort shows at once (maintainer, 2026-12-25). It follows
    // the slider and the shares, and says nothing when nothing grew: the
    // area isn't in today's focus, or no time was focused.
    const growth = makeLabel('', 'focus-entry-sublabel focus-growth-line');
    // Tasks are found by name (the list may have changed since the session
    // began); one that has since gone is undefined.
    const sharedGoals = () => {
      const used = new Set([ctx.state.goals[index]]);
      return shareNames().map((name, i) => {
        const g = i === 0 ? ctx.state.goals[index] : ctx.state.goals.find(x => x.name === name && !used.has(x));
        if (g) used.add(g);
        return g;
      });
    };
    const areaId = goal.category || 'general';
    const plotIn = garden => garden && garden.plots.find(p => p.areaId === areaId);
    let gardenBefore = null, growthFrame = 0;
    // Once a frame at most: a drag of the slider fires faster than that.
    const showGrowth = () => {
      cancelAnimationFrame(growthFrame);
      growthFrame = requestAnimationFrame(() => {
        gardenBefore = gardenBefore || currentGarden();
        const goals = sharePcts.length > 1 ? sharedGoals() : [ctx.state.goals[index]];
        const each = sharePcts.length > 1 ? splitHours(focusedHours(), sharePcts) : [focusedHours()];
        const hours = {};
        goals.forEach((g, i) => { if (g) hours[ctx.state.goals.indexOf(g)] = each[i]; });
        const after = focusedHours() > 0 && gardenWithSession({
          startedAt: sessionStartTime || null, timestamp: Date.now(), category: areaId, totalMins,
          focusPct: parseInt(slider.value),
          ...(goals.length > 1 ? { shares: goals.map(g => ({ category: g ? (g.category || 'general') : null })) } : {}),
        }, hours);
        const area = ctx.getCategoryById(areaId);
        growth.textContent = after ? growthLine(plotIn(gardenBefore), plotIn(after), area ? area.name : 'General') : '';
      });
    };

    // ── Distraction capture (shown when focus < 50%) ─────────
    const distractionCapture = document.createElement('div');
    distractionCapture.className = 'focus-journal-area hidden';
    const distLabel = document.createElement('p');
    distLabel.className = 'focus-lesson-label';
    distLabel.textContent = 'What pulled you away? (will be added to 5 to Avoid)';
    const distInput = makeTextarea('e.g. phone, email, thoughts about X…', 2);
    distractionCapture.append(distLabel, distInput);

    // ── Reflection area ──────────────────────────────────────
    const reflectionArea = document.createElement('div');
    reflectionArea.className = 'focus-journal-area hidden';
    const reflectionPrompt = document.createElement('p');
    reflectionPrompt.className = 'focus-lesson-label';
    const reflectionInput = makeTextarea('Write what comes up…', 4);
    reflectionArea.append(reflectionPrompt, reflectionInput);

    const customExitArea = document.createElement('div');
    customExitArea.className = 'focus-journal-area hidden';
    const customExitInput = makeTextarea('What was the experience like?', 4);
    customExitArea.appendChild(customExitInput);

    let selectedExitTag = null;

    const tagGrid = makeTagGrid(EXIT_STATES, (tagLabel, isCustom) => {
      selectedExitTag = tagLabel;
      if (isCustom) {
        reflectionArea.classList.add('hidden');
        customExitArea.classList.remove('hidden');
        customExitInput.focus({ preventScroll: true });
      } else {
        customExitArea.classList.add('hidden');
        const stateObj = EXIT_STATES.find(s => s.label === tagLabel);
        reflectionPrompt.textContent = sessionIntention && tagLabel === 'Got into flow'
          ? `You set out to: "${sessionIntention}" — did you get there? What helped?`
          : (stateObj ? stateObj.prompt : 'What did you notice?');
        reflectionArea.classList.remove('hidden');
        reflectionInput.focus({ preventScroll: true });
      }
    });

    // ── Save ─────────────────────────────────────────────────
    const saveBtn = document.createElement('button');
    saveBtn.className = 'focus-enter-btn focus-entry-start';
    saveBtn.textContent = 'Save & close';
    saveBtn.addEventListener('click', () => {
      const focusPct = parseInt(slider.value);
      const focusMins = Math.round(totalMins * focusPct / 100);
      const distractMins = totalMins - focusMins;
      const focusHours = Math.round(focusMins / 60 * 100) / 100;
      const distractHours = Math.round(distractMins / 60 * 100) / 100;

      // Every entry this wrap-up writes to the hours record carries the
      // session's id, so the record says which session the time came from.
      const sessionId = genId();

      // Add hours to a goal, capped at 24h/day, through the hours door: the
      // goal, its own life area and the record take what it actually gained
      // (the cap may truncate it) — same rule as the time-add chips.
      const credit = (g, h) => ctx.addHours(g, 'task', h, 'timer', { sessionId });

      // Shared with other tasks: each gets its share of the focused hours.
      // A task that has since gone is simply skipped.
      let shares = null;
      if (sharePcts.length > 1) {
        const hoursEach = splitHours(focusHours, sharePcts);
        const goals = sharedGoals();
        shares = shareNames().map((name, i) => {
          const g = goals[i];
          return { goalName: name, category: g ? (g.category || 'general') : null, pct: sharePcts[i], hoursAdded: credit(g, hoursEach[i]) };
        });
      }

      // Log focus hours to the goal
      let goalHoursAdded = shares ? shares[0].hoursAdded : 0;
      if (!shares && focusHours > 0 && ctx.state.goals[index]) {
        goalHoursAdded = credit(ctx.state.goals[index], focusHours);
        // Sync the pill on the card
        const cardPill = ctx.goalsListEl.querySelector(`.goal-hours-pill[data-goal-index="${index}"]`);
        if (cardPill && !cardPill.querySelector('input')) {
          const h = ctx.state.goals[index].hours;
          const hr = Math.floor(h), mn = Math.round((h - hr) * 60);
          cardPill.textContent = h === 0 ? '+ hrs' : (hr > 0 && mn > 0 ? `${hr}h ${mn}m` : hr > 0 ? `${hr}h` : `${mn}m`);
          cardPill.classList.toggle('goal-hours-pill--empty', h === 0);
        }
      }

      // Log distraction time — the unfocused share of the session always
      // lands in the day's distraction hours, exactly once:
      // a named distraction if one was typed, else the first existing
      // item, else a generic "Drifted time" entry.
      // Recorded like any distraction time, so it counts toward the
      // distraction's life area too (maintainer, 2026-12-10: distraction
      // hours count consistently; before, this share skipped the area while
      // typed distraction hours didn't). Not capped, as it never was.
      if (distractHours > 0) {
        const distText = distInput.value.trim();
        let target;
        if (distText && ctx.state.distractions.length < ctx.MAX_DISTRACTIONS) {
          target = { name: distText, hours: 0 };
          ctx.state.distractions.push(target);
        } else if (ctx.state.distractions.length > 0) {
          target = ctx.state.distractions[0];
        } else {
          target = { name: 'Drifted time', hours: 0 };
          ctx.state.distractions.push(target);
        }
        ctx.logHours({ item: target, kind: 'distraction', delta: distractHours, source: 'timer', sessionId });
      }

      // Build exit reflection text
      const exitNote = selectedExitTag === 'Something else…'
        ? customExitInput.value.trim()
        : reflectionInput.value.trim();

      // Save focus session object
      if (!ctx.state.focusSessions) ctx.state.focusSessions = [];
      const session = {
        id: sessionId,
        timestamp: Date.now(),
        // When it began, so History can place it on a timeline (2026-12-10;
        // older records only have `timestamp`, the end).
        startedAt: sessionStartTime || null,
        goalName: goal.name,
        goalIndex: index,
        // Store only the category id; emoji/color are resolved live at render
        // so category edits reflect in the journal (no frozen snapshot).
        category: goal.category || 'general',
        totalMins,
        focusPct,
        focusMins,
        distractMins,
        // What the goal actually gained (after the cap), so deleting this
        // session can hand back exactly that.
        goalHoursAdded,
        // When the time was shared: every task's share, main task first.
        ...(shares ? { shares } : {}),
        // Minutes the checkpoints confirm (start → last checkpoint). For the
        // record: the logged time is still the session × focus %.
        confirmedMins: sessionStartTime && lastCheckpoint
          ? Math.min(totalMins, confirmedMinutes(sessionStartTime, lastCheckpoint)) : null,
        isWin: focusPct >= 70,
        ultraFocus,
        intention: sessionIntention || null,
        entryTag: sessionEntryTag || null,
        entryNote: sessionEntryNote || null,
        midNotes: [...sessionNotes],
        exitTag: selectedExitTag || null,
        exitNote: exitNote || null,
      };
      ctx.state.focusSessions.push(session);

      ctx.saveState();
      clearSnapshot();
      ctx.renderSummary();
      ctx.renderJournal();
      ctx.render(); // refresh goal card hours pill
      overlay.remove();
      activeFocusOverlay = null;
      noteGoodSpell(session);
    });

    // The other two ways on. "Skip — just close" and an X stood here until
    // 2026-12-24, and both threw the session away without saying so.
    const quietBtn = (text, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'focus-quiet-btn';
      b.textContent = text;
      b.addEventListener('click', onClick);
      return b;
    };
    const backBtn = quietBtn('Back to the session', () => {
      wrapUpDraft = {
        pct: slider.value, tag: selectedExitTag, distraction: distInput.value,
        reflection: reflectionInput.value, custom: customExitInput.value,
      };
      // Time wrapped up by hand, or to the last activity, is an open question
      // again: the running session asks it (checkAttention).
      overrideTotalMins = null;
      wrappedToCheckpoint = false;
      transition(screen, buildAmbientScreen);
    });
    const discardBtn = quietBtn('Discard this session', () => {
      choices.replaceWith(ask);
      keepBtn.focus({ preventScroll: true });
      ask.scrollIntoView({ block: 'nearest' });
    });
    const choices = document.createElement('div');
    choices.className = 'focus-exit-choices';
    choices.append(backBtn, discardBtn);

    const ask = document.createElement('div');
    ask.className = 'focus-exit-choices focus-discard-ask';
    ask.setAttribute('role', 'group');
    const askText = makeLabel('Discard it? Its time and notes won\'t be kept.', 'focus-discard-question');
    ask.setAttribute('aria-label', askText.textContent);
    const keepBtn = quietBtn('Keep it', () => { ask.replaceWith(choices); discardBtn.focus({ preventScroll: true }); });
    const dropBtn = quietBtn('Discard', () => { clearSnapshot(); overlay.remove(); activeFocusOverlay = null; });
    dropBtn.classList.add('focus-discard-yes');
    ask.append(askText, keepBtn, dropBtn);

    const actions = document.createElement('div');
    actions.className = 'focus-exit-actions';
    actions.append(saveBtn, choices);

    // Been here already, and went back to the session: as it was left.
    if (wrapUpDraft) {
      slider.value = wrapUpDraft.pct;
      if (wrapUpDraft.tag) tagGrid.querySelector(`[data-label="${CSS.escape(wrapUpDraft.tag)}"]`).click();
      distInput.value = wrapUpDraft.distraction;
      reflectionInput.value = wrapUpDraft.reflection;
      customExitInput.value = wrapUpDraft.custom;
    }

    // Init slider display
    updateSlider();

    screen.append(label, sub, sliderSection, shareSection, distractionCapture, tagGrid, reflectionArea, customExitArea, growth, actions);
    hintWhenShown(screen, 'focus-wrapup');
    return screen;
  }

  // ── Boot ─────────────────────────────────────────────────

  if (resume && resume.toExit) {
    // Crash recovery, "wrap up": straight to the reflection screen, counted
    // up to the last checkpoint. The time after it is unknown: the tab may
    // have been closed, the laptop asleep.
    if (sessionStartTime && lastCheckpoint) {
      overrideTotalMins = confirmedMinutes(sessionStartTime, lastCheckpoint);
      wrappedToCheckpoint = true;
    }
    const exitScreen = buildExitScreen();
    overlay.appendChild(exitScreen);
    requestAnimationFrame(() => exitScreen.classList.add('focus-screen-enter'));
  } else if (resume) {
    // Crash recovery, "resume": back into the running session.
    // buildAmbientScreen keeps the snapshot's sessionStartTime and
    // re-applies ultra visuals; it animates itself in.
    overlay.appendChild(buildAmbientScreen());
  } else {
    const firstScreen = buildIntentionScreen();
    overlay.appendChild(firstScreen);
    requestAnimationFrame(() => firstScreen.classList.add('focus-screen-enter'));
  }
}

// Crash recovery: a snapshot in FOCUS_SNAPSHOT_KEY means the tab crashed
// or reloaded mid-session (deliberate closes always clear it). Offer to pick
// the session back up, or wrap it up counted to its last activity. That holds
// for a session from last night too: its day is kept open for it (js/core/
// state.js loadState), since a session counts on the day it began. Only a
// snapshot older than the open day (a leftover) is retired onto its own day
// in history (retireStaleFocusSession), counted only as far as it's certain.
export function checkForCrashedFocusSession() {
  const raw = storageGet(FOCUS_SNAPSHOT_KEY);
  if (!raw) return;
  let snap = null;
  try { snap = JSON.parse(raw); } catch (e) { snap = null; }
  if (!snap || !snap.sessionStartTime) {
    storageRemove(FOCUS_SNAPSHOT_KEY);
    return;
  }
  if (snap.date !== ctx.state.date) {
    // Older than the open day: retire it onto the day it was worked (js/core/
    // sessions.js) rather than resuming a clock that has been running unwatched.
    // The hours go to the goal on its own day; the life area's all-time total
    // takes them too, as the live midnight path does (app.js creditAutoClosed).
    Sessions.retireStaleFocusSession(snap, { loadHistory: ctx.loadHistory, credit: ctx.creditAutoClosed });
    storageRemove(FOCUS_SNAPSHOT_KEY);
    return;
  }

  const catObj = ctx.getCategoryById(snap.category || 'general');
  const catColor = (catObj && catObj.color) || DEFAULT_AREA_COLOR;
  const goalIdx = ctx.state.goals.findIndex(g => g.name === snap.goalName);
  // Goal may have been completed/deleted since — a stub still lets the
  // session be logged (exit save guards state.goals[index] itself).
  const goalObj = goalIdx !== -1 ? ctx.state.goals[goalIdx] : { name: snap.goalName, category: snap.category || null };

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay focus-restore-overlay';
  overlay.style.setProperty('--focus-cat-color-rgb', hexToRgb(catColor));

  const dialog = document.createElement('div');
  dialog.className = 'focus-idle-dialog';

  const title = document.createElement('p');
  title.className = 'focus-idle-title';
  // From before midnight: say so, and which day it counts on.
  const fromEarlierDay = snap.date !== ctx.getTodayString();
  title.textContent = fromEarlierDay ? 'Your session from last night is still open' : 'Pick up where you left off?';

  const info = document.createElement('p');
  info.className = 'focus-idle-away';
  // The last checkpoint (older snapshots: when last saved) is as far as the
  // session is certain; the time after it is unknown.
  const lastAt = snap.lastCheckpoint || snap.savedAt || snap.sessionStartTime;
  info.textContent = `A focus session on “${snap.goalName}” has been running since ${clockTime(snap.sessionStartTime)}. Your last activity in it was at ${clockTime(lastAt)}.`
    + (fromEarlierDay ? ` It counts on ${weekdayName(snap.date)}, the day it began.` : '');
  const confirmed = confirmedMinutes(snap.sessionStartTime, lastAt);

  function makeBtn(text, extraClass) {
    const b = document.createElement('button');
    b.className = 'focus-idle-btn' + (extraClass ? ' ' + extraClass : '');
    b.textContent = text;
    return b;
  }

  const resumeBtn = makeBtn('Resume the session', 'focus-idle-btn--primary');
  resumeBtn.addEventListener('click', () => {
    overlay.remove();
    openFullFocusMode(goalObj, goalIdx, catColor, catObj, { snap });
  });

  const wrapBtn = makeBtn(confirmed > 0
    ? `Wrap it up — log ${formatHours(confirmed / 60)} (up to your last activity)`
    : 'Wrap it up');
  wrapBtn.addEventListener('click', () => {
    overlay.remove();
    openFullFocusMode(goalObj, goalIdx, catColor, catObj, { snap, toExit: true });
  });

  const discardBtn = makeBtn('Discard it', 'focus-idle-btn--quiet');
  discardBtn.addEventListener('click', () => {
    storageRemove(FOCUS_SNAPSHOT_KEY);
    overlay.remove();
  });

  const actions = document.createElement('div');
  actions.className = 'focus-idle-actions';
  actions.append(resumeBtn, wrapBtn, discardBtn);

  dialog.append(title, info, actions);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
}

