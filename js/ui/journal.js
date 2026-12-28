// UI: the journal card. Today's focus sessions (collapsed pill + expandable
// detail panel) above the manual wins and lessons lists.
//
// DOM. Not portable.
//
// The text of a session's detail panel, and the newest-first ordering, come
// from js/core/journal.js. A session row is an audit-log entry: its goal name
// is a snapshot, but the category emoji is resolved live so renaming or
// recolouring an area reflects in past rows.

import { formatHours } from '../core/format.js';
import { sessionsNewestFirst, sessionDetailBlocks, sessionReturns } from '../core/journal.js';
import { icon } from './icons.js';
import { areaLabel } from './area-icon.js';
import { syncFold } from './card-fold.js';

let _ctx = null;
export function configure(c) {
  _ctx = c;
  const { addSuccessBtn, addFailureBtn, successInputEl, failureInputEl } = c;
  if (addSuccessBtn) { addSuccessBtn.addEventListener('click', addSuccess); successInputEl.addEventListener('keydown', e => { if (e.key === 'Enter') addSuccess(); }); }
  if (addFailureBtn) { addFailureBtn.addEventListener('click', addFailure); failureInputEl.addEventListener('keydown', e => { if (e.key === 'Enter') addFailure(); }); }
  const openLessons = document.getElementById('open-lessons-btn');
  if (openLessons) openLessons.addEventListener('click', () => {
    lessonsOpened = true;
    renderJournal();
    failureInputEl.focus({ preventScroll: true });
  });
}
// An empty Lessons block is a quiet "+ Lesson" until it's asked for
// (maintainer, 2026-12-16); then it stays open until reload, like a card
// opened from its slim row (js/ui/card-fold.js). Computers only: phones add
// lessons through the dock's + (style.css hides the button there).
let lessonsOpened = false;
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

export function renderJournal() {
  const { successesListEl, failuresListEl } = ctx;
  if (!successesListEl || !failuresListEl) return;
  const state = ctx.state;

  // ── Focus sessions section ─────────────────────────────────
  const journalCard = successesListEl.closest('.card-journal');
  let focusSessionsEl = journalCard ? journalCard.querySelector('.focus-sessions-list') : null;

  const sessions = state.focusSessions || [];
  if (journalCard) {
    if (!focusSessionsEl) {
      // Insert before the wins block
      focusSessionsEl = document.createElement('div');
      focusSessionsEl.className = 'focus-sessions-list';
      const winsBlock = journalCard.querySelector('.journal-block');
      if (winsBlock) journalCard.insertBefore(focusSessionsEl, winsBlock);
      else journalCard.appendChild(focusSessionsEl);
    }
    focusSessionsEl.innerHTML = '';
    if (sessions.length > 0) {
      const heading = document.createElement('h3');
      heading.className = 'journal-heading journal-heading-focus';
      heading.textContent = 'Focus Sessions';
      focusSessionsEl.appendChild(heading);
      sessionsNewestFirst(sessions).forEach(({ session, index }) => {
        focusSessionsEl.appendChild(createFocusSessionEntry(session, index));
      });
    }
  }

  // ── Manual wins & lessons ──────────────────────────────────
  successesListEl.innerHTML = '';
  state.successes.forEach((t, i) => successesListEl.appendChild(createJournalEntry(t, i, 'successes')));
  failuresListEl.innerHTML = '';
  state.failures.forEach((t, i) => failuresListEl.appendChild(createJournalEntry(t, i, 'failures')));

  const lessonsFolded = state.failures.length === 0 && !lessonsOpened;
  const lessonsBlock = document.getElementById('lessons-block');
  const openLessons = document.getElementById('open-lessons-btn');
  if (lessonsBlock) lessonsBlock.hidden = lessonsFolded;
  if (openLessons) openLessons.hidden = !lessonsFolded;

  const n = sessions.length + state.successes.length + state.failures.length;
  syncFold('journal', n === 0, n ? `${n} ${n === 1 ? 'entry' : 'entries'}` : '');
}

function createFocusSessionEntry(session, index) {
  const row = document.createElement('div');
  row.className = 'focus-session-entry' + (session.isWin ? ' focus-session-win' : ' focus-session-lesson');

  // ── Collapsed pill ──────────────────────────────────────
  const pill = document.createElement('div');
  pill.className = 'focus-session-pill';

  const pillLeft = document.createElement('div');
  pillLeft.className = 'focus-session-pill-left';

  const badge = document.createElement('span');
  badge.className = 'focus-session-badge';
  badge.innerHTML = icon(session.isWin ? 'trophy' : 'book-open', 14);
  badge.title = session.isWin ? 'Win session (70%+ focused)' : 'Lesson session';

  const pillName = document.createElement('span');
  pillName.className = 'focus-session-name';
  // Resolve the area's icon LIVE from the id so renaming/recoloring a
  // category reflects in past journal entries. goalName stays a snapshot since
  // the goal itself may be renamed or deleted (this is an audit-log row).
  const sessCat = ctx.getCategoryById(session.category || 'general');
  const sharedCount = session.shares && session.shares.length > 1 ? session.shares.length - 1 : 0;
  pillName.append(areaLabel(sessCat, session.goalName +
    (sharedCount ? ` + ${sharedCount} task${sharedCount === 1 ? '' : 's'}` : ''), 14));

  pillLeft.append(badge, pillName);

  if (session.ultraFocus) {
    const ultraMark = document.createElement('span');
    ultraMark.className = 'focus-session-ultra';
    ultraMark.innerHTML = icon('fire-fill', 13);
    ultraMark.title = 'Ultra focus session — kept going past an hour-long stretch';
    pillLeft.appendChild(ultraMark);
  }

  // Left running past midnight and closed automatically — the hours are a
  // conservative estimate, not a measurement. Say so rather than let the
  // number pass as measured time.
  if (session.unattended) {
    const estMark = document.createElement('span');
    estMark.className = 'focus-session-estimate';
    if (session.confirmedMins != null) {
      // Counted up to its last checkpoint: confirmed, not estimated.
      const until = new Date(session.timestamp + session.confirmedMins * 60000)
        .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      estMark.innerHTML = icon('moon', 13);
      estMark.title = `Left running overnight and closed automatically — counted up to your last activity, around ${until}`;
    } else {
      estMark.textContent = '~';
      estMark.title = 'Session was left running overnight and closed automatically — these hours are a conservative estimate';
    }
    pillLeft.appendChild(estMark);
  }

  const pillRight = document.createElement('div');
  pillRight.className = 'focus-session-pill-right';

  const timePill = document.createElement('span');
  timePill.className = 'focus-session-time';
  timePill.textContent = formatHours(session.focusMins / 60, '0m') + ' focused';

  const pctPill = document.createElement('span');
  pctPill.className = 'focus-session-pct' + (session.isWin ? ' pct-win' : ' pct-lesson');
  pctPill.textContent = session.focusPct + '%';

  const expandBtn = document.createElement('button');
  expandBtn.className = 'done-expand-btn focus-session-expand';
  expandBtn.textContent = 'Details';

  const delBtn = document.createElement('button');
  delBtn.className = 'task-delete';
  delBtn.innerHTML = icon('x', 11);
  delBtn.addEventListener('click', e => {
    e.stopPropagation();
    // Hand back the hours this session gave each of its tasks (one, or
    // several if its time was shared) and their life areas; undo restores
    // the session and every share.
    const state = ctx.state;
    const returns = sessionReturns(session, state.goals, state.quickDone).map(({ goalIndex, doneIndex, hours }) => {
      const done = doneIndex >= 0 ? state.quickDone[doneIndex] : null;
      if (done && hours > 0) {
        const taken = -ctx.logHours({ item: done, kind: 'quick', delta: -hours, source: 'delete', sessionId: session.id });
        // An entry only sessions made, with no time left, goes with the last one.
        const removed = !!done.fromFocus && !(done.hours > 0);
        if (removed) state.quickDone.splice(doneIndex, 1);
        return { done, removedFrom: removed ? doneIndex : null, goalHours: taken };
      }
      const goal = goalIndex !== -1 ? state.goals[goalIndex] : null;
      if (!goal || hours <= 0) return null;
      // Off the task and its area, recorded against the session (undo in
      // app.js puts the same amount back).
      const taken = -ctx.logHours({ item: goal, kind: 'task', delta: -hours, source: 'delete', sessionId: session.id });
      return { goalName: goal.name, goalHours: taken };
    }).filter(Boolean);
    // …and the drifted time it gave a distraction, found through the hours
    // record (the session's own entries). Until 2026-12-10 that part stayed
    // behind, so deleting a session left its distraction time counted.
    // Added up per distraction: deleted, undone and deleted again, the record
    // has the time twice, and taking both took another session's drift too.
    const drift = new Map();
    (ctx.getLedger() || [])
      .filter(e => e.sessionId && e.sessionId === session.id && e.kind === 'distraction')
      .forEach(e => drift.set(e.entity, (drift.get(e.entity) || 0) + e.delta100));
    const distractionReturns = [...drift].map(([entity, delta100]) => {
      const d = (state.distractions || []).find(x => x.ledgerId && x.ledgerId === entity);
      const hours = d ? Math.min(delta100 / 100, d.hours || 0) : 0;
      if (hours <= 0) return null;
      const taken = -ctx.logHours({ item: d, kind: 'distraction', delta: -hours, source: 'delete', sessionId: session.id });
      return { ledgerId: d.ledgerId, hours: taken };
    }).filter(Boolean);
    ctx.undoStack.push({ type: 'focusSession', item: session, index, returns, distractionReturns });
    state.focusSessions.splice(index, 1);
    ctx.saveState();
    if (returns.length > 0 || distractionReturns.length > 0) ctx.render(); else renderJournal();
  });

  pillRight.append(timePill, pctPill, expandBtn, delBtn);
  pill.append(pillLeft, pillRight);

  // ── Expanded detail panel ────────────────────────────────
  const detail = document.createElement('div');
  detail.className = 'focus-session-detail hidden';

  sessionDetailBlocks(session).forEach(({ label, text }) => {
    const block = document.createElement('div');
    block.className = 'focus-session-detail-block';
    const lbl = document.createElement('span');
    lbl.className = 'focus-session-detail-label';
    lbl.textContent = label;
    const txt = document.createElement('p');
    txt.className = 'focus-session-detail-text';
    txt.textContent = text;
    block.append(lbl, txt);
    detail.appendChild(block);
  });

  let expanded = false;
  expandBtn.addEventListener('click', e => {
    e.stopPropagation();
    expanded = !expanded;
    detail.classList.toggle('hidden', !expanded);
    expandBtn.textContent = expanded ? 'Hide' : 'Details';
  });

  row.append(pill, detail);
  return row;
}

function createJournalEntry(text, index, type) {
  const row = document.createElement('div');
  row.className = 'journal-entry';
  const span = document.createElement('span');
  span.className = 'journal-text';
  span.textContent = text;
  ctx.makeEditable(span, newVal => { ctx.state[type][index] = newVal; ctx.saveState(); });
  const del = document.createElement('button');
  del.className = 'task-delete';
  del.innerHTML = icon('x', 12);
  del.addEventListener('click', () => {
    const state = ctx.state;
    ctx.undoStack.push({ type, item: state[type][index], index });
    state[type].splice(index, 1); ctx.saveState(); renderJournal();
  });
  row.append(span, del);
  return row;
}

// From the card's own field, or with `text` from the dock's + (js/ui/add-sheet.js).
// A click listener passes an Event, hence the typeof check.
// When each entry was written, kept beside the entries rather than in them
// (they stay plain strings everywhere else): evidence for a good spell, and
// a tick on History's timeline (H7b, 2026-12-11). Only ever appended: a
// deleted entry was still a moment you were at it.
function noteWritten() {
  if (!Array.isArray(ctx.state.journalAt)) ctx.state.journalAt = [];
  ctx.state.journalAt.push(Date.now());
  if (ctx.onJournalWritten) ctx.onJournalWritten(); // it can keep a good spell going
}

export function addSuccess(text) {
  const fromField = typeof text !== 'string';
  const t = (fromField ? ctx.successInputEl.value : text).trim(); if (!t) return;
  ctx.state.successes.push(t); noteWritten(); if (fromField) ctx.successInputEl.value = ''; ctx.saveState(); renderJournal();
}
export function addFailure(text) {
  const fromField = typeof text !== 'string';
  const t = (fromField ? ctx.failureInputEl.value : text).trim(); if (!t) return;
  ctx.state.failures.push(t); noteWritten(); if (fromField) ctx.failureInputEl.value = ''; ctx.saveState(); renderJournal();
}
