// UI: the History page (#history; see js/ui/views.js). A title and three
// tabs, Day / Week / Month.
//
// DOM. Not portable.
//
// A shell for now (2026-12-10): each tab says, calmly, what it will show.
// Later branches fill one tab each; give each its own module in this folder
// (day.js, week.js, month.js) and swap it in through TABS[].render, so this
// file stays the frame: heading, tabs, the one panel.
//
// Tabs follow the WAI-ARIA tabs pattern: arrow keys move between them
// (roving tabindex), the panel is labelled by the selected tab.

const TABS = [
  {
    id: 'day',
    label: 'Day',
    title: 'One day at a time',
    text: 'Soon you can look back at any single day here: what you gave your time to, what got done, what you learned along the way.',
  },
  {
    id: 'week',
    label: 'Week',
    title: 'A week, gently',
    text: 'Soon: how a week\'s hours spread across your life areas. Not a score to beat, just a picture of where your time went.',
  },
  {
    id: 'month',
    label: 'Month',
    title: 'The shape of a month',
    text: 'Soon: a month at a glance, and the days you showed up for. Every one of them counts.',
  },
];

let mounted = null; // { tabs: [button], panel }
let selected = 'day';

// Builds the page into `container` the first time History is shown.
// Cheap to call on every visit: only the first call builds.
export function mountHistoryPage(container) {
  if (!container || mounted) return;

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

  container.append(head, tabList, panel);
  mounted = { tabs, panel };
  select(selected);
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
