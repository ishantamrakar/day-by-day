// UI: the life-areas sidebar — rail, panel, category cards, the toast for a
// day's intentions met.
//
// DOM. Not portable.
//
// TOAST STATE LIVES HERE, and it is subtle. Logging hours triggers several
// renderSidebar() passes in one tick (app.js logHours renders, then
// the render() that follows). A toast marked seen in the pass that built it
// is therefore destroyed before it ever paints — that was a real bug. So a
// live toast is held in _liveToast and replayed across re-renders until its
// timer retires it. Guarded by scripts/test-sidebar.mjs.
//
// No plant and no "24h to seedling" on the cards (maintainer, 2026-12-26):
// the garden shows what an area's time has grown, and two kinds of growth
// told two stories.

import { formatHours, hexToRgb } from '../core/format.js';
import { SIDEBAR_KEY } from '../core/keys.js';
import { backlogItemToGoal } from '../core/backlog.js';
import { initSidebarSwipe } from './swipe.js';
import { lockPageScroll, unlockPageScroll } from './scroll-lock.js';
import { icon } from './icons.js';
import { areaIcon, areaLabel } from './area-icon.js';

let _ctx = null;
export function configure(c) {
  _ctx = c;
  // Restore the collapsed preference HERE, not at module load and not in
  // initSidebar(). Module load is too early (ctx.storageGet doesn't exist
  // yet); initSidebar() is too late (it runs after the boot render, which
  // would then see the sidebar as open, and mark a toast seen that nobody
  // saw — scripts/test-sidebar.mjs covers exactly that). configure() is called before the first render, which is right.
  sidebarCollapsed = loadCollapsedPreference();
}
const ctx = new Proxy({}, { get: (_, k) => _ctx[k] });

// --- Sidebar state ---
// Read in initSidebar(), NOT at module load: this file is imported before
// app.js calls configure(), so ctx.storageGet doesn't exist yet. Reading it
// here would throw into the catch and silently default to "open", quietly
// discarding the user's saved preference.
let sidebarCollapsed = false;

function loadCollapsedPreference() {
  try { return ctx.storageGet(SIDEBAR_KEY) === 'collapsed'; } catch (e) { return false; }
}
let expandedCatId = null; // which sidebar card is currently expanded
let archivedSectionOpen = false; // Archived areas list — collapsed by default

const TOAST_MS = 8000;
let _liveToast = null;      // { met, until } while the toast is up
let _toastTimer = null;
let _toastPainted = false;  // its entrance plays once, not on every re-render

// Below this width the sidebar is a drawer over the content, not a column
// beside it. Must match the max-width in style.css's mobile block.
const MOBILE_BREAKPOINT = 800;
export function isMobileLayout() {
  return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`).matches;
}

// Single path for every way the sidebar opens or closes, so the drawer's
// scrim, the dock's Areas button (phones), and the toast can never
// drift apart.
// `persist: false` for mobile drawer toggles — a drawer opened on a phone
// shouldn't decide how the sidebar sits next time on a desktop.
export function setSidebarOpen(open, { persist = true } = {}) {
  sidebarCollapsed = !open;
  ctx.lifeSidebar.classList.toggle('collapsed', sidebarCollapsed);
  document.getElementById('main-content').classList.toggle('sidebar-open', open);
  if (ctx.sidebarScrim) ctx.sidebarScrim.hidden = !(open && isMobileLayout());
  // Phones: the open drawer covers the page, so the page holds still behind
  // it, like behind a modal (js/ui/scroll-lock.js).
  if (open && isMobileLayout()) lockPageScroll('drawer'); else unlockPageScroll('drawer');
  if (ctx.dockAreasBtn) ctx.dockAreasBtn.setAttribute('aria-expanded', String(open));
  if (persist) ctx.storageSet(SIDEBAR_KEY, open ? 'open' : 'collapsed');
  // Opening is what surfaces a waiting toast; closing must clear it.
  renderSidebar();
}

export function initSidebar() {
  // On a phone the sidebar always starts closed: it covers the content, so
  // restoring a saved "open" would bury the app behind a drawer on load.
  if (isMobileLayout()) sidebarCollapsed = true;
  setSidebarOpen(!sidebarCollapsed, { persist: false });

  if (ctx.sidebarExpandBtn) {
    ctx.sidebarExpandBtn.addEventListener('click', () => {
      setSidebarOpen(sidebarCollapsed, { persist: !isMobileLayout() });
    });
  }

  // ── Mobile drawer ──
  if (ctx.dockAreasBtn) {
    ctx.dockAreasBtn.addEventListener('click', () => setSidebarOpen(true, { persist: false }));
  }
  if (ctx.sidebarScrim) {
    ctx.sidebarScrim.addEventListener('click', () => setSidebarOpen(false, { persist: false }));
  }
  if (ctx.sidebarCloseBtn) {
    ctx.sidebarCloseBtn.addEventListener('click', () => setSidebarOpen(false, { persist: false }));
  }
  // Phones: swipe right to open, left to close (js/ui/swipe.js).
  initSidebarSwipe({
    sidebar: ctx.lifeSidebar,
    scrim: ctx.sidebarScrim,
    isOpen: () => !sidebarCollapsed,
    setOpen: open => setSidebarOpen(open, { persist: false }),
    isMobileLayout,
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    // Modals own Escape while they're up.
    if (ctx.isModalOpen() || ctx.isFocusFullscreenOpen()) return;
    if (isMobileLayout() && !sidebarCollapsed) setSidebarOpen(false, { persist: false });
  });

  // Crossing the breakpoint (rotation, resize) leaves the drawer's scrim
  // stranded over a desktop layout — close it and start clean.
  //
  // Only on an actual CROSSING (2026-12): on an iPhone, scrolling shows and
  // hides Safari's toolbar, which fires `resize` without the layout
  // changing, and closing on every resize shut the drawer mid-scroll.
  let wasMobile = isMobileLayout();
  window.addEventListener('resize', () => {
    const mobile = isMobileLayout();
    if (mobile === wasMobile) return;
    wasMobile = mobile;
    if (mobile && !sidebarCollapsed) setSidebarOpen(false, { persist: false });
    if (!mobile && ctx.sidebarScrim) ctx.sidebarScrim.hidden = true;
    if (!mobile) unlockPageScroll('drawer'); // the drawer is a sidebar again
  });

  ctx.addCategoryBtn.addEventListener('click', () => ctx.openNewCategoryModal(null));
}

export function renderSidebar() {
  if (!ctx.sidebarCategoriesEl) return;
  ctx.sidebarCategoriesEl.innerHTML = '';
  if (ctx.sidebarCatDots) ctx.sidebarCatDots.innerHTML = '';

  // ── Intentions-met toast ──
  // Only while the panel is open: collapsing it takes the toast along.
  //
  // Marked seen on state (not on a category) so it rides the day's state
  // and resets itself tomorrow — no cleanup, and a Tuesday's toast can
  // never fire again on Wednesday.
  let met = null;
  if (sidebarCollapsed) {
    _liveToast = null;
    clearTimeout(_toastTimer);
  } else if (!ctx.state._intentionsMetSeen) {
    met = ctx.intentionsAllMetToday();
    if (met) {
      ctx.state._intentionsMetSeen = true;
      ctx.saveState();
      _liveToast = { met, until: Date.now() + TOAST_MS };
      _toastPainted = false;
      clearTimeout(_toastTimer);
      _toastTimer = setTimeout(() => {
        _liveToast = null;
        renderSidebar();
      }, TOAST_MS);
    }
  } else if (_liveToast && Date.now() < _liveToast.until) {
    met = _liveToast.met;
  }
  if (met) {
    const toast = document.createElement('div');
    toast.className = 'sidebar-toast' + (_toastPainted ? '' : ' sidebar-toast-enter');
    _toastPainted = true;
    const mark = document.createElement('span');
    mark.className = 'sidebar-toast-mark';
    mark.textContent = '✓';
    const text = document.createElement('div');
    text.className = 'sidebar-toast-text';
    // Says what happened, and stops. No "keep it up", no streak to
    // protect — the day's intentions were a gesture, not a quota, and
    // the tone rule says meeting one earns a quiet acknowledgement.
    text.textContent = met.count === 1
      ? `You gave today's life area the time you meant to.`
      : `All ${met.count} life areas got the time you meant to give them.`;
    toast.append(mark, text);
    ctx.sidebarCategoriesEl.appendChild(toast);
  }

  // Goals finished and hours given per area today
  const todayCompleted = {};
  const todayHours = {};
  ctx.state.goals.forEach(g => {
    const id = g.category || 'general';
    if ((g.progress || 0) >= 100) todayCompleted[id] = (todayCompleted[id] || 0) + 1;
    if ((g.hours || 0) > 0) todayHours[id] = (todayHours[id] || 0) + (g.hours || 0);
  });
  (ctx.state.quickDone || []).forEach(q => {
    const id = q.category || 'general';
    if ((q.hours || 0) > 0) todayHours[id] = (todayHours[id] || 0) + (q.hours || 0);
  });

  const liveCats = ctx.activeCategories();
  const archivedCats = ctx.categories.filter(c => c.archived && !c.deleted);

  // Split into today's focus vs the rest (rest sorted by totalHours asc)
  const focusIds = new Set(ctx.state.focusCategoryIds || []);
  const focusCats = liveCats.filter(c => focusIds.has(c.id));
  const restCats = liveCats
    .filter(c => !focusIds.has(c.id))
    .sort((a, b) => (a.totalHours || 0) - (b.totalHours || 0));

  // Rail emoji buttons — keep original order
  liveCats.forEach(cat => {
    if (ctx.sidebarCatDots) {
      const emojiBtn = document.createElement('button');
      emojiBtn.className = 'sidebar-emoji-btn';
      emojiBtn.innerHTML = areaIcon(cat, 20);
      emojiBtn.title = cat.name;
      emojiBtn.style.setProperty('--cat-color', cat.color);
      emojiBtn.addEventListener('click', () => ctx.openQuickAddModal(cat));
      ctx.sidebarCatDots.appendChild(emojiBtn);
    }
  });

  function buildCard(cat, isFocused) {
    const card = document.createElement('div');
    card.className = 'sidebar-cat-card' + (isFocused ? ' sidebar-cat-focused' : '');
    // Focused cards carry their own area's colour so the card can wash
    // itself in it. Only on focused cards: tinting all of them would turn
    // the rail into a colour chart and cost the focused ones their
    // distinction, which is the whole point of the split.
    if (isFocused && cat.color) {
      card.style.setProperty('--cat-color', cat.color);
      // Only set the rgb triple when it actually parsed. hexToRgb assumes
      // #rrggbb and yields "NaN,NaN,NaN" for anything else — and since the
      // variable would still be *set*, the CSS var() fallback wouldn't fire
      // and the tint would silently vanish. Leaving it unset lets the
      // fallback do its job.
      const rgb = hexToRgb(cat.color);
      if (!rgb.includes('NaN')) card.style.setProperty('--cat-color-rgb', rgb);
    }

    const top = document.createElement('div');
    top.className = 'sidebar-cat-top';

    const emojiEl = document.createElement('span');
    emojiEl.className = 'sidebar-cat-emoji';
    emojiEl.innerHTML = areaIcon(cat, 18);

    const nameEl = document.createElement('span');
    nameEl.className = 'sidebar-cat-name';
    nameEl.textContent = cat.name;

    const hoursEl = document.createElement('span');
    hoursEl.className = 'sidebar-cat-hours';
    const todayH = todayHours[cat.id] || 0;
    const totalH = cat.totalHours || 0;
    // On a focused card today's hours are on the line below, so this row
    // shows the all-time total alone rather than repeating them.
    if (isFocused) {
      // Wrapped in the same span the two-figure form uses, so the total
      // renders at an identical weight and colour on every card.
      if (totalH > 0) hoursEl.innerHTML = `<span class="sidebar-hours-total">${totalH.toFixed(1)}h</span>`;
      else hoursEl.textContent = '—';
    } else if (todayH > 0) {
      hoursEl.innerHTML = `<span class="sidebar-hours-today">${todayH.toFixed(1)}h</span><span class="sidebar-hours-sep"> | </span><span class="sidebar-hours-total">${totalH.toFixed(1)}h</span>`;
    } else {
      hoursEl.textContent = totalH > 0 ? `${totalH.toFixed(1)}h` : '—';
    }

    const editBtn = document.createElement('button');
    editBtn.className = 'sidebar-cat-edit-btn';
    editBtn.title = 'Edit';
    editBtn.innerHTML = icon('pencil-simple', 11);
    editBtn.addEventListener('click', e => {
      e.stopPropagation();
      ctx.openCatInlineEdit(cat, card, top, editBtn);
    });

    top.append(emojiEl, nameEl, hoursEl);

    const completed = todayCompleted[cat.id] || 0;
    if (completed > 0) {
      const compBadge = document.createElement('span');
      compBadge.className = 'sidebar-cat-completed';
      compBadge.textContent = `✓${completed}`;
      top.appendChild(compBadge);
    }
    top.appendChild(editBtn);

    // No "1 active · 1 backlog" line on the card (maintainer, 2026-12-16):
    // tapping the card lists them.

    // ── Today's intention pipe ──
    // Only on focused cards, and only when an intention was actually set.
    //
    // It fills toward the intention and stops where it stops. No red state,
    // no "behind", no percent-of-target — a day that fell short looks exactly
    // like a day still in progress. That restraint is the point.
    let intentionBar = null;
    const intention = isFocused ? ctx.getIntentionFor(cat.id) : null;
    if (intention) {
      const met = todayH >= intention;
      intentionBar = document.createElement('div');
      intentionBar.className = 'sidebar-intention-container'
        + (met ? ' sidebar-intention--met' : '');
      const fill = document.createElement('div');
      fill.className = 'sidebar-intention-fill';
      fill.style.width = Math.min(100, (todayH / intention) * 100) + '%';
      fill.style.background = `linear-gradient(90deg, ${cat.color}, ${cat.color}aa)`;
      intentionBar.appendChild(fill);
      intentionBar.title = met
        ? `Intention met — ${formatHours(todayH, '0m')} of ${formatHours(intention, '0m')} on ${cat.name} today`
        : `${formatHours(todayH, '0m')} of ${formatHours(intention, '0m')} on ${cat.name} today`;
    }

    card.appendChild(top);
    if (isFocused) {
      // Today's time, under the bar it describes. No intention set: just the
      // figure, no empty track. An unset intention shouldn't leave a hollow
      // slot demanding to be filled.
      const todayLabel = document.createElement('div');
      todayLabel.className = 'sidebar-bar-label';
      if (intentionBar) {
        card.appendChild(intentionBar);
        todayLabel.innerHTML =
          `<span class="sidebar-hours-today">${formatHours(todayH, '0m')}</span>`
          + `<span class="sidebar-hours-of"> of ${formatHours(intention, '0m')} today</span>`;
        if (todayH >= intention) {
          const tick = document.createElement('span');
          tick.className = 'sidebar-bar-tick';
          tick.textContent = '✓';
          todayLabel.appendChild(tick);
        }
      } else {
        todayLabel.textContent = formatHours(todayH, '0h') + ' today';
      }
      card.appendChild(todayLabel);
    }

    const isExpanded = expandedCatId === cat.id;
    if (isExpanded) {
      card.classList.add('sidebar-cat-expanded');
      const detail = document.createElement('div');
      detail.className = 'sidebar-cat-detail';

      const activeGoals = ctx.state.goals.filter(g => (g.category || 'general') === cat.id && (g.progress || 0) < 100);
      const doneGoals   = ctx.state.goals.filter(g => (g.category || 'general') === cat.id && (g.progress || 0) >= 100);
      const backlogItems = ctx.backlog.filter(b => (b.category || 'general') === cat.id);

      function addSection(label, items, itemClass, draggable) {
        if (!items.length) return;
        const sec = document.createElement('div');
        sec.className = 'sidebar-detail-section';
        const secLabel = document.createElement('div');
        secLabel.className = 'sidebar-detail-label';
        secLabel.textContent = label;
        sec.appendChild(secLabel);
        items.forEach(item => {
          const row = document.createElement('div');
          row.className = 'sidebar-detail-item ' + itemClass;
          if (draggable) {
            const handle = document.createElement('span');
            handle.className = 'sidebar-backlog-drag-handle';
            handle.innerHTML = icon('dots-six-vertical', 10);
            const nameSpan = document.createElement('span');
            nameSpan.className = 'sidebar-backlog-item-name';
            nameSpan.textContent = item.name;

            // Explicit buttons beside the drag handle — dragging to Top 5 is
            // invisible unless you already know it's there.
            const rowActions = document.createElement('span');
            rowActions.className = 'sidebar-detail-actions';

            const topFull = ctx.getActiveGoals().length >= ctx.MAX_GOALS;
            const upBtn = document.createElement('button');
            upBtn.className = 'sidebar-detail-promote';
            upBtn.innerHTML = icon('arrow-up', 10);
            upBtn.disabled = topFull;
            upBtn.title = topFull
              ? `Top 5 is full (${ctx.MAX_GOALS} tasks) — finish or demote one first`
              : 'Move to Top 5';
            upBtn.addEventListener('click', e => {
              e.stopPropagation();
              if (ctx.getActiveGoals().length >= ctx.MAX_GOALS) return;
              const i = ctx.backlog.indexOf(item);
              if (i === -1) return;
              ctx.state.goals.push(backlogItemToGoal(item));
              ctx.backlog.splice(i, 1);
              ctx.saveState(); ctx.saveBacklog(); ctx.render(); renderSidebar();
            });

            const delBtn = document.createElement('button');
            delBtn.className = 'sidebar-detail-delete';
            delBtn.textContent = '×';
            delBtn.title = 'Delete';
            delBtn.addEventListener('click', e => {
              e.stopPropagation();
              const i = ctx.backlog.indexOf(item);
              if (i === -1) return;
              ctx.undoStack.push({ type: 'backlog', item: ctx.backlog[i], index: i });
              ctx.backlog.splice(i, 1);
              ctx.saveBacklog(); ctx.renderBacklog(); renderSidebar();
            });

            rowActions.append(upBtn, delBtn);
            row.append(handle, nameSpan, rowActions);
            ctx.setupSidebarBacklogDrag(row, item);
          } else {
            row.textContent = item.name;
          }
          sec.appendChild(row);
        });
        detail.appendChild(sec);
      }

      addSection('Active', activeGoals, 'sidebar-detail-active', false);
      addSection('Done Today', doneGoals, 'sidebar-detail-done', false);
      addSection('Backlog', backlogItems, 'sidebar-detail-backlog', true);

      if (!activeGoals.length && !doneGoals.length && !backlogItems.length) {
        const empty = document.createElement('div');
        empty.className = 'sidebar-detail-empty';
        empty.textContent = 'No tasks here yet';
        detail.appendChild(empty);
      }

      // Quiet archive action — hides the area from daily UI, keeps its
      // hours and history. Restorable from the Archived section below.
      if (cat.id !== 'general') {
        const archiveBtn = document.createElement('button');
        archiveBtn.className = 'sidebar-archive-btn';
        archiveBtn.innerHTML = icon('archive', 11) + ' Archive this area';
        archiveBtn.title = 'Hide from daily view — hours and history are kept';
        archiveBtn.addEventListener('click', e => {
          e.stopPropagation();
          ctx.archiveCategory(cat.id);
        });
        detail.appendChild(archiveBtn);
      }

      card.appendChild(detail);
    }

    card.style.cursor = 'pointer';
    card.addEventListener('click', () => {
      expandedCatId = expandedCatId === cat.id ? null : cat.id;
      renderSidebar();
    });

    return card;
  }

  // ── Today's focus section ──
  // Header always renders, with an edit pencil on the right — set focus
  // if the day-start modal was skipped, or change it mid-day.
  const focusHeader = document.createElement('div');
  focusHeader.className = 'sidebar-section-header sidebar-focus-header';
  const focusHeaderText = document.createElement('span');
  focusHeaderText.textContent = "Today's focus";
  const editFocusBtn = document.createElement('button');
  editFocusBtn.className = 'sidebar-focus-edit-btn';
  editFocusBtn.title = "Change today's focus areas";
  editFocusBtn.innerHTML = icon('pencil-simple', 12);
  editFocusBtn.addEventListener('click', ctx.openEditFocusModal);
  focusHeader.append(focusHeaderText, editFocusBtn);
  ctx.sidebarCategoriesEl.appendChild(focusHeader);

  if (focusCats.length > 0) {
    focusCats.forEach(cat => ctx.sidebarCategoriesEl.appendChild(buildCard(cat, true)));

    const restHeader = document.createElement('div');
    restHeader.className = 'sidebar-section-header sidebar-section-header--muted';
    restHeader.textContent = 'Other areas';
    ctx.sidebarCategoriesEl.appendChild(restHeader);

    restCats.forEach(cat => ctx.sidebarCategoriesEl.appendChild(buildCard(cat, false)));
  } else {
    // No focus set: every card under the header, and its pencil (titled
    // "Change today's focus areas") is the way to pick them.
    [...liveCats].sort((a, b) => (a.totalHours || 0) - (b.totalHours || 0))
      .forEach(cat => ctx.sidebarCategoriesEl.appendChild(buildCard(cat, false)));
  }

  // ── Archived areas — collapsed by default; hours kept, one click to restore ──
  if (archivedCats.length > 0) {
    const archHeader = document.createElement('button');
    archHeader.className = 'sidebar-section-header sidebar-section-header--muted sidebar-archived-toggle';
    archHeader.innerHTML = `<span>Archived (${archivedCats.length})</span>${icon('caret-down', 10, `style="transform: rotate(${archivedSectionOpen ? 180 : 0}deg)"`)}`;
    archHeader.addEventListener('click', () => {
      archivedSectionOpen = !archivedSectionOpen;
      renderSidebar();
    });
    ctx.sidebarCategoriesEl.appendChild(archHeader);

    if (archivedSectionOpen) archivedCats.forEach(cat => {
      const row = document.createElement('div');
      row.className = 'sidebar-archived-row';

      function renderNormal() {
        row.innerHTML = '';
        row.classList.remove('sidebar-archived-row--confirm');
        const label = document.createElement('span');
        label.className = 'sidebar-archived-label';
        label.append(areaLabel(cat, cat.name, 14));
        const hours = document.createElement('span');
        hours.className = 'sidebar-archived-hours';
        hours.textContent = (cat.totalHours || 0) > 0 ? `${(cat.totalHours).toFixed(0)}h` : '';
        const restoreBtn = document.createElement('button');
        restoreBtn.className = 'sidebar-restore-btn';
        restoreBtn.textContent = 'Restore';
        restoreBtn.title = 'Bring this area back into daily view';
        restoreBtn.addEventListener('click', () => ctx.restoreCategory(cat.id));
        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'sidebar-archived-delete-btn';
        deleteBtn.title = 'Delete forever';
        deleteBtn.innerHTML = icon('trash', 12);
        deleteBtn.addEventListener('click', renderConfirm);
        row.append(label, hours, restoreBtn, deleteBtn);
      }

      // Inline confirm — delete is the one destructive action here.
      function renderConfirm() {
        row.innerHTML = '';
        row.classList.add('sidebar-archived-row--confirm');
        const q = document.createElement('span');
        q.className = 'sidebar-archived-label';
        q.textContent = `Delete ${cat.name} forever? Past entries keep its name.`;
        const yesBtn = document.createElement('button');
        yesBtn.className = 'sidebar-restore-btn sidebar-delete-confirm-btn';
        yesBtn.textContent = 'Delete';
        yesBtn.addEventListener('click', () => ctx.deleteCategory(cat.id));
        const noBtn = document.createElement('button');
        noBtn.className = 'sidebar-restore-btn';
        noBtn.textContent = 'Keep';
        noBtn.addEventListener('click', renderNormal);
        const btnRow = document.createElement('div');
        btnRow.className = 'sidebar-archived-confirm-actions';
        btnRow.append(yesBtn, noBtn);
        row.append(q, btnRow);
      }

      renderNormal();
      ctx.sidebarCategoriesEl.appendChild(row);
    });
  }
}

