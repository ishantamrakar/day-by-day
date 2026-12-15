// UI: the History page (#history; see js/ui/views.js). A title and three
// tabs, Day / Week / Month.
//
// DOM. Not portable.
//
// Each tab draws itself through TABS[].render, from a module of its own in
// this folder (day.js, week.js, month.js). A tab without one would show its
// title and text as a calm placeholder. This file stays the frame: heading,
// tabs, the one panel.
//
// Tabs follow the WAI-ARIA tabs pattern: arrow keys move between them
// (roving tabindex), the panel is labelled by the selected tab.

import { renderDay, showDay } from './day.js';
import { renderWeek } from './week.js';
import { renderMonth } from './month.js';

const TABS = [
  { id: 'day', label: 'Day', render: renderDay },
  { id: 'week', label: 'Week', render: renderWeek },
  { id: 'month', label: 'Month', render: renderMonth },
];

let mounted = null; // { tabs: [button], panel }
let selected = 'day';

// Builds the page into `container` the first time History is shown, and
// redraws the open tab on every later visit: the day may have changed since
// (a session saved, a task done, a new day begun).
export function mountHistoryPage(container) {
  if (!container) return;
  if (mounted) { select(selected); return; }

  const head = document.createElement('div');
  head.className = 'history-head';
  const title = document.createElement('h2');
  title.className = 'history-title';
  title.id = 'history-title';
  title.textContent = 'History';
  const sub = document.createElement('p');
  sub.className = 'history-subtitle';
  sub.textContent = 'Your days, looked back on kindly.';
  head.append(title, sub);

  const tabList = document.createElement('div');
  tabList.className = 'history-tabs';
  tabList.setAttribute('role', 'tablist');
  tabList.setAttribute('aria-label', 'Look back by');

  const panel = document.createElement('section');
  panel.className = 'card history-panel';
  panel.id = 'history-panel';
  panel.setAttribute('role', 'tabpanel');

  const tabs = TABS.map((t, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'history-tab';
    b.id = `history-tab-${t.id}`;
    b.dataset.tab = t.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', panel.id);
    b.textContent = t.label;
    b.addEventListener('click', () => select(t.id));
    b.addEventListener('keydown', e => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = TABS[(i + step + TABS.length) % TABS.length].id;
      select(next);
      mounted.tabs.find(x => x.dataset.tab === next).focus();
    });
    tabList.appendChild(b);
    return b;
  });

  // Heading and tabs share a row on a wide screen (style.css), so the day
  // starts higher up the page (maintainer, 2026-12-12).
  const top = document.createElement('div');
  top.className = 'history-top';
  top.append(head, tabList);
  container.append(top, panel);
  mounted = { tabs, panel };
  select(selected);
}

// Redraws the open tab if the page is built (an undo changed a past day).
export function refreshHistory() {
  if (mounted) select(selected);
}

function goToDay(date) {
  showDay(date);
  select('day');
  mounted.tabs.find(b => b.dataset.tab === 'day').focus({ preventScroll: true });
}

// Which tab History opens on next (the Today page's week card opens Week).
// Before the page is built it just sets the starting tab.
export function showTab(id) {
  if (!TABS.some(t => t.id === id)) return;
  selected = id;
  if (mounted) select(id);
}

function select(id) {
  selected = id;
  const tab = TABS.find(t => t.id === id);
  mounted.tabs.forEach(b => {
    const on = b.dataset.tab === id;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  const { panel } = mounted;
  panel.setAttribute('aria-labelledby', `history-tab-${id}`);
  panel.innerHTML = '';
  // A tab can open another: the Week chart's days open the Day tab.
  if (tab.render) { tab.render(panel, { goToDay }); return; }
  const box = document.createElement('div');
  box.className = 'history-placeholder';
  const h = document.createElement('h3');
  h.className = 'history-placeholder-title';
  h.textContent = tab.title;
  const p = document.createElement('p');
  p.className = 'history-placeholder-text';
  p.textContent = tab.text;
  box.append(h, p);
  panel.appendChild(box);
}
