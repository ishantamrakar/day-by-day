// Phones and touch screens: the ⋯ row menu and what it does to your data.
//
// Why this exists (2026-12): on a phone the hover-revealed row buttons were
// invisible, so a task couldn't be focused, shelved, deleted or reordered.
// Rows now offer a ⋯ menu on touch screens (js/ui/row-menu.js), with
// "Move up/down" in place of dragging. Moves must step over rows the user
// can't see there: completed goals (they share state.goals) and backlog items
// hidden by today's focus areas. Also guards the phone layout fixes that
// mattered most: no sideways overflow (phone and narrow desktop window), and
// Settings (export) reachable, and focus mode usable: it scrolls itself, its
// fields don't trigger iOS zoom, and it fits above the keyboard; the running
// session (js/ui/focus-phone.js): the task and one row, sheets that keep a
// half-written note, stay above the keyboard and close after a minute idle; and undo on a phone (a toast after each undoable
// action, js/ui/undo-toast.js), while a computer keeps Cmd+Z and no toast.
// And swiping the sidebar drawer open and closed (js/ui/swipe.js), driven by
// real touch sequences through CDP (swipe() in harness.mjs).
//
// Runs in an emulated iPhone. Taps, not clicks, and no full-page screenshots:
// either makes Chromium's emulation report a mouse, which turns (hover: none)
// off mid-test.
import { runSuite, markOnboarded, swipe, newContext, booted, settled, noonToday, clickRowTool } from './harness.mjs';
import { devices } from 'playwright';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function seed(p, day, backlog = []) {
  await p.evaluate(({ d, b }) => {
    localStorage.clear();
    localStorage.setItem('daybyday_data', JSON.stringify(Object.assign({
      goals: [], distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }, d)));
    localStorage.setItem('daybyday_backlog', JSON.stringify(b));
  }, { d: day, b: backlog });
  await p.reload({ waitUntil: 'networkidle' });
  await booted(p);
}

const goalNames = (p) => p.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name));
const storedBacklog = (p) => p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('daybyday_store') || '{}');
  return (s.backlogIds || []).map((id) => s.entities[id]).filter(Boolean).map((e) => e.name);
});

// The ⋯ sheet opens and closes inside its tap handlers (js/ui/row-menu.js),
// and each action runs in its own: wait for the sheet, not for time.
async function menu(p, rowSelector, action) {
  await p.tap(`${rowSelector} .row-menu-btn`);
  await p.waitForSelector('.row-menu-sheet');
  const state = await p.evaluate((label) => {
    const b = [...document.querySelectorAll('.row-menu-action')].find((x) => x.textContent === label);
    return b ? (b.disabled ? 'disabled' : 'enabled') : 'missing';
  }, action);
  if (state === 'enabled') await p.tap(`.row-menu-action:text-is("${action}")`);
  else await p.tap('.row-menu-cancel');
  await p.waitForSelector('.row-menu-overlay', { state: 'detached' });
  return state;
}

const goalRow = (name) => `#goals-list .task-item:has(.task-name:text-is("${name}"))`;
const backlogRow = (name) => `#backlog-list .backlog-item:has(.backlog-name:text-is("${name}"))`;

const drawerOpen = (p) => p.evaluate(() => !!document.querySelector('#main-content.sidebar-open'));
// Settled: no swipe styling left on the drawer or the scrim.
const drawerSettled = (p) => p.evaluate(() =>
  !document.getElementById('life-sidebar').style.transform
  && !document.getElementById('sidebar-scrim').style.opacity
  && !document.querySelector('.sidebar-swiping'));

await runSuite('Phones: the row menu and layout', 8318, async ({ page, check }) => {
  // The harness page is a desktop one; this suite needs its own phone context.
  const url = page.url();
  const context = await newContext(page.context().browser(), { ...devices['iPhone 13'] });
  await markOnboarded(context);
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' });

  await seed(p, {
    date: today(),
    goals: [
      { name: 'Alpha', hours: 0, progress: 10, category: 'career' },
      { name: 'Done one', hours: 1, progress: 100, category: 'career' },
      { name: 'Beta', hours: 0, progress: 0, category: 'career' },
    ],
  });

  // Every reload painted the drawer open and slid it away (2026-12-15): a
  // phone's drawer starts closed, so no frame may show it. Watched frame by
  // frame from the first, until well past when the slide used to end.
  await context.addInitScript(() => {
    window.__drawerSeen = [];
    const tick = () => {
      const s = document.getElementById('life-sidebar');
      if (s && getComputedStyle(s).visibility !== 'hidden') {
        const r = s.getBoundingClientRect();
        if (r.right > 1) window.__drawerSeen.push(Math.round(r.right));
      }
      if (performance.now() < 4000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await p.reload();
  await booted(p);
  await p.waitForFunction(() => !document.documentElement.classList.contains('booting') && performance.now() > 1500);
  check('reloading never shows the drawer, not for a frame', await p.evaluate(() => window.__drawerSeen.length), 0);

  check('touch: ⋯ shown, hover buttons hidden', await p.evaluate(() => ({
    menu: getComputedStyle(document.querySelector('#goals-list .row-menu-btn')).display !== 'none',
    focus: getComputedStyle(document.querySelector('#goals-list .task-focus-btn')).display !== 'none',
    handle: getComputedStyle(document.querySelector('#goals-list .task-drag-handle')).display !== 'none',
  })), { menu: true, focus: false, handle: false });

  check('nothing runs off the side of the screen', await p.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);

  console.log('  — density (phone layout)');
  // A task is two lines: the name, then hours chip + slider + life area on
  // ONE line. A phone rule once stacked those in a column: 214px+ per task.
  const row = await p.evaluate(() => {
    const r = document.querySelector('#goals-list .task-item');
    const tops = [...r.querySelector('.task-logging-row').children]
      .filter((c) => c.getClientRects().length).map((c) => c.getBoundingClientRect());
    const mid = (b) => b.top + b.height / 2;
    return { height: r.getBoundingClientRect().height, oneLine: tops.every((b) => Math.abs(mid(b) - mid(tops[0])) < 6) };
  });
  check('a task\'s controls sit on one line', row.oneLine, true);
  check('a one-line task row stays compact (≤ 130px)', row.height <= 130 ? 'compact' : `${Math.round(row.height)}px`, 'compact');
  // With the hours badge and ×, the word "Reopen" squeezed a finished
  // task's name onto 2+ struck-through lines; on phones it's an icon.
  check('Reopen is icon-only, so a finished task\'s name keeps its width', await p.evaluate(() => {
    const b = document.querySelector('#done-section .btn-uncomplete');
    return { icon: getComputedStyle(b.querySelector('.btn-label')).display === 'none', narrow: b.getBoundingClientRect().width <= 40, named: b.getAttribute('aria-label') };
  }), { icon: true, narrow: true, named: 'Reopen' });
  // The type scale's smallest step is 12px (docs/design-system.md § Type
  // scale). The sidebar once had 9.9px counts.
  check('no text smaller than 12px, page or sidebar', await p.evaluate(() =>
    [...document.querySelectorAll('#main-content *, #sidebar-panel *')]
      .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 11.9)
      .map((e) => `${e.className || e.tagName} ${getComputedStyle(e).fontSize}`)), []);

  console.log('  — Top 5');
  check('"Move up" is off for the first goal', await menu(p, goalRow('Alpha'), 'Move up'), 'disabled');
  await menu(p, goalRow('Alpha'), 'Move down');
  check('"Move down" steps over the completed goal', await goalNames(p), ['Beta', 'Done one', 'Alpha']);
  check('"Move down" is off for the last active goal', await menu(p, goalRow('Alpha'), 'Move down'), 'disabled');
  await menu(p, goalRow('Alpha'), 'Move up');
  check('"Move up" puts it back', await goalNames(p), ['Alpha', 'Done one', 'Beta']);
  await p.reload({ waitUntil: 'networkidle' });
  await booted(p);
  check('the order survives a reload', await goalNames(p), ['Alpha', 'Done one', 'Beta']);

  await menu(p, goalRow('Beta'), 'Move to backlog');
  check('"Move to backlog" moves it', { goals: await goalNames(p), backlog: await storedBacklog(p) },
    { goals: ['Alpha', 'Done one'], backlog: ['Beta'] });

  await menu(p, goalRow('Alpha'), 'Delete');
  check('"Delete" removes the goal', await goalNames(p), ['Done one']);

  console.log('  — undo on a phone (the toast)');
  await seed(p, { date: today(), goals: [
    { name: 'Keep', hours: 0, progress: 0, category: 'career' },
    { name: 'Report', hours: 1, progress: 40, category: 'career' },
  ] });
  await menu(p, goalRow('Report'), 'Delete');
  check('deleting shows "Task deleted · Undo"', await p.evaluate(() =>
    document.querySelector('.undo-toast-text')?.textContent), 'Task deleted');
  await p.tap('.undo-toast-btn'); // undoes and removes the toast in its handler
  // Undo runs the same code as Cmd+Z; the hours bookkeeping of delete and
  // undo is covered with real logged hours in test-hours.mjs.
  check('Undo puts the task back in its place, with its hours and progress', {
    goals: await p.evaluate(() => window.DayByDayApp.getGoals().map((g) => `${g.name} ${g.hours}h ${g.progress}%`)),
    toast: !!(await p.$('.undo-toast')),
  }, { goals: ['Keep 0h 0%', 'Report 1h 40%'], toast: false });
  await menu(p, goalRow('Report'), 'Move to backlog');
  check('"Move to backlog" offers undo too', await p.evaluate(() =>
    document.querySelector('.undo-toast-text')?.textContent), 'Moved to backlog');
  await p.tap('.undo-toast-btn');
  check('…and Undo brings it back from the backlog', { goals: await goalNames(p), backlog: await storedBacklog(p) },
    { goals: ['Keep', 'Report'], backlog: [] });

  console.log('  — the page behind an open menu');
  await seed(p, { date: today(), goals: [
    { name: 'One', hours: 0, progress: 0, category: 'career' },
    { name: 'Two', hours: 0, progress: 0, category: 'career' },
  ] });
  check('the header clock is hidden (the phone shows the time)',
    await p.evaluate(() => getComputedStyle(document.querySelector('.header-right')).display), 'none');
  // Scrolled down, with the ⋯ button already on screen: Playwright scrolls
  // a tap target into view first, so a hard-coded offset broke wherever
  // fonts render a little taller (CI). Measure wherever we actually are.
  await p.evaluate(() => document.querySelector('#goals-list .task-item .row-menu-btn').scrollIntoView({ block: 'start' }));
  // Back up to 150px, clear of anything pinned at the top, but stay scrolled:
  // with no title on a phone (2026-12-12) the first task sits near the top.
  await p.evaluate(() => window.scrollBy(0, -Math.min(150, window.scrollY - 40)));
  await settled(p);
  const scrolledTo = await p.evaluate(() => Math.round(window.scrollY));
  check('the page is scrolled before opening the menu', scrolledTo > 0, true);
  // Measured on the header: a tap gives the row and its card a 1px hover lift.
  const rowTop = () => p.evaluate(() => Math.round(document.querySelector('#header').getBoundingClientRect().top));
  const before = await rowTop();
  // Opened with a direct click, not a simulated finger. This check is about
  // the scroll lock; tapping is tested throughout the rest of the suite.
  // Both finger simulations failed here on CI: p.tap() scrolled the page
  // ~100px first (moving the position under test), and a raw touchscreen
  // press was once read as a long-press under load and opened nothing.
  await p.evaluate(() => document.querySelector('#goals-list .task-item .row-menu-btn').click());
  await p.waitForSelector('.row-menu-overlay', { timeout: 5000 });
  // iPhone Safari ignores overflow:hidden for touch scrolling, so the page is
  // pinned with position:fixed instead (js/ui/scroll-lock.js).
  check('the page is pinned while the menu is open', await p.evaluate(() => getComputedStyle(document.body).position), 'fixed');
  check('pinning doesn\'t move what you see', await rowTop(), before);
  // Cancel by click too: tapping it would scroll the page into view first.
  await p.evaluate(() => document.querySelector('.row-menu-cancel').click());
  await p.waitForSelector('.row-menu-overlay', { state: 'detached', timeout: 5000 });
  check('closing restores the scroll position', await p.evaluate(() => ({ pinned: getComputedStyle(document.body).position, y: Math.round(window.scrollY) })), { pinned: 'static', y: scrolledTo });

  console.log('  — Backlog, with an item hidden by today\'s focus areas');
  await seed(p, { date: today(), focusCategoryIds: ['fitness'], goals: [] }, [
    { name: 'First', category: 'general' },
    { name: 'Hidden', category: 'career' },
    { name: 'Last', category: 'general' },
  ]);
  check('the career item is hidden', await p.evaluate(() =>
    [...document.querySelectorAll('#backlog-list .backlog-name')].map((e) => e.textContent)), ['First', 'Last']);
  await menu(p, backlogRow('First'), 'Move down');
  check('"Move down" steps over the hidden item', await storedBacklog(p), ['Last', 'Hidden', 'First']);
  await menu(p, backlogRow('Last'), 'Move to Top 5');
  check('"Move to Top 5" promotes it', { goals: await goalNames(p), backlog: await storedBacklog(p) },
    { goals: ['Last'], backlog: ['Hidden', 'First'] });
  await menu(p, backlogRow('First'), 'Delete');
  check('"Delete" removes it', await storedBacklog(p), ['Hidden']);

  console.log('  — swiping the drawer open and closed');
  await seed(p, { date: today(), goals: [
    { name: 'Alpha', hours: 0, progress: 20, category: 'career' },
    { name: 'Beta', hours: 0, progress: 0, category: 'career' },
    { name: 'Gamma', hours: 0, progress: 0, category: 'career' },
  ] }, [{ name: 'Later', category: 'general' }]);
  const cdp = await context.newCDPSession(p);
  const W = p.viewportSize().width;
  // A plain spot in the left part of the page: the Top 5 card's heading.
  const plain = await p.evaluate(() => {
    const r = document.querySelector('#goals-section').getBoundingClientRect();
    return [24, Math.round(r.top + 24)];
  });
  // Slow and held still before lifting: this one opens on distance alone
  // (140px of a 300px drawer, past the 35% mark), not on speed.
  const mid = await swipe(cdp, p, plain, [plain[0] + 140, plain[1] + 6], {
    stepMs: 40, holdMs: 250,
    during:() => p.evaluate(() => {
      const sb = document.getElementById('life-sidebar');
      const m = /translateX\((-?[\d.]+)px\)/.exec(sb.style.transform);
      return {
        x: m ? Math.round(+m[1]) : null, w: sb.offsetWidth,
        visible: getComputedStyle(sb).visibility,
        scrim: +document.getElementById('sidebar-scrim').style.opacity,
      };
    }),
  });
  check('mid-swipe the drawer follows the finger and the scrim fades in', {
    follows: mid.x !== null && mid.x > -mid.w && mid.x < 0,
    visible: mid.visible,
    scrimPartial: mid.scrim > 0 && mid.scrim < 1,
  }, { follows: true, visible: 'visible', scrimPartial: true });
  check('a rightward swipe from the left of the page opens the drawer',
    { open: await drawerOpen(p), settled: await drawerSettled(p) }, { open: true, settled: true });
  await swipe(cdp, p, [200, 420], [40, 425]);
  check('a leftward swipe on the drawer closes it',
    { open: await drawerOpen(p), settled: await drawerSettled(p) }, { open: false, settled: true });
  // Slow and short (60px of a 300px drawer), held still before lifting: no flick.
  await swipe(cdp, p, plain, [plain[0] + 60, plain[1]], { steps: 6, stepMs: 40, holdMs: 250 });
  check('a short slow drag snaps back closed',
    { open: await drawerOpen(p), settled: await drawerSettled(p) }, { open: false, settled: true });
  await swipe(cdp, p, plain, [plain[0] + 60, plain[1]], { steps: 3, stepMs: 16 });
  check('…but the same distance flicked fast opens it', await drawerOpen(p), true);
  await swipe(cdp, p, [250, 300], [190, 300], { steps: 3, stepMs: 16 });
  check('…and a quick short flick left closes it', await drawerOpen(p), false);
  await swipe(cdp, p, [Math.round(W * 0.6), plain[1]], [W - 10, plain[1]]);
  check('a swipe starting past the left 40% doesn\'t open it', await drawerOpen(p), false);
  // Why this exists (2026-12-15): a sideways swipe starting on the dock bar
  // opened the drawer; a gesture there belongs to the bar's buttons.
  const bar = await p.evaluate(() => {
    const r = document.getElementById('dock-bar').getBoundingClientRect();
    return [16, Math.round(r.top + r.height / 2)];
  });
  check('the dock bar sits in the swipe zone', bar[0] < W * 0.4, true);
  await swipe(cdp, p, bar, [bar[0] + 200, bar[1]]);
  check('a rightward swipe starting on the dock bar leaves the drawer closed',
    { open: await drawerOpen(p), settled: await drawerSettled(p) }, { open: false, settled: true });

  const y0 = await p.evaluate(() => Math.round(window.scrollY));
  // Mostly up, but with 180px of drift right: enough to open the drawer if
  // it were read as a sideways swipe. Checked mid-gesture too: once Chromium
  // is scrolling it thins out the touchmoves, so the end state alone can
  // miss a drawer that was wrongly following the finger.
  // The finger holds still before lifting: a flick would leave the page
  // coasting (momentum), and under load that coasting can start after any
  // "has it stopped?" check and carry the slider below out from under the
  // next swipe. The drag alone scrolls the page, which is what's checked.
  const tracked = await swipe(cdp, p, [30, 620], [210, 250], { steps: 10, holdMs: 150,
    during: () => p.evaluate(() => !!document.querySelector('.sidebar-swiping')
      || !!document.getElementById('life-sidebar').style.transform) });
  check('a vertical swipe scrolls the page and leaves the drawer alone', {
    tracked, open: await drawerOpen(p), scrolled: (await p.evaluate(() => Math.round(window.scrollY))) > y0,
  }, { tracked: false, open: false, scrolled: true });

  // Why this exists (2026-12-15): with the drawer open, the page behind it
  // still scrolled under the finger on an iPhone. It's pinned now, like
  // behind a modal (js/ui/scroll-lock.js), and comes back where it was when
  // the drawer closes. A window opened from the drawer (New area) and closed
  // again mustn't free it. Chromium doesn't scroll the page here even
  // unpinned (WebKit does), so the pin itself is what's checked, as for the
  // menu above.
  const y1 = await p.evaluate(() => Math.round(window.scrollY));
  const pageAt = () => p.evaluate(() => Math.round(document.getElementById('goals-section').getBoundingClientRect().top));
  const pageBefore = await pageAt();
  await p.evaluate(() => document.getElementById('dock-areas-btn').click());
  await p.waitForSelector('#main-content.sidebar-open');
  await swipe(cdp, p, [W - 20, 620], [W - 20, 250], { steps: 10, holdMs: 150 });
  const pinned = () => p.evaluate(() => getComputedStyle(document.body).position);
  check('drawer open: the page is pinned, a drag on it scrolls nothing', { open: await drawerOpen(p), pinned: await pinned(), at: await pageAt() },
    { open: true, pinned: 'fixed', at: pageBefore });
  await p.evaluate(() => document.getElementById('add-category-btn').click());
  await p.waitForSelector('.cat-modal');
  await p.evaluate(() => document.querySelector('.cat-modal .btn-ghost').click());
  await p.waitForSelector('.cat-modal', { state: 'detached' });
  await swipe(cdp, p, [W - 20, 620], [W - 20, 250], { steps: 10, holdMs: 150 });
  check('…still pinned after a window from the drawer closes', { open: await drawerOpen(p), pinned: await pinned(), at: await pageAt() },
    { open: true, pinned: 'fixed', at: pageBefore });
  await p.evaluate(() => document.getElementById('sidebar-scrim').click());
  check('…and closing the drawer leaves the page where it was, free again', await p.evaluate(() =>
    ({ open: !!document.querySelector('#main-content.sidebar-open'), y: Math.round(window.scrollY), pinned: document.body.style.position })),
  { open: false, y: y1, pinned: '' });
  // Its slide out ends with visibility: hidden; the next swipe must not land on it mid-slide.
  await p.waitForFunction(() => getComputedStyle(document.getElementById('life-sidebar')).visibility === 'hidden');

  // The first goal's slider, touched in the left part of the screen.
  await p.evaluate(() => document.querySelector('#goals-list .progress-slider').scrollIntoView({ block: 'center' }));
  await settled(p);
  const sl = await p.evaluate(() => {
    const r = document.querySelector('#goals-list .progress-slider').getBoundingClientRect();
    return { x: Math.round(r.left + r.width * 0.2), y: Math.round(r.top + r.height / 2) };
  });
  check('the slider sits in the swipe zone', sl.x < W * 0.4, true);
  await swipe(cdp, p, [sl.x, sl.y], [sl.x + 150, sl.y]);
  check('a swipe on a progress slider moves the slider, not the drawer', {
    open: await drawerOpen(p),
    moved: (await p.evaluate(() => window.DayByDayApp.getGoals()[0].progress)) > 20,
  }, { open: false, moved: true });

  // Opened by a direct click, as in the scroll-lock check above.
  await p.evaluate(() => document.querySelector('#goals-list .task-item .row-menu-btn').click());
  await p.waitForSelector('.row-menu-overlay', { timeout: 5000 });
  await swipe(cdp, p, [24, 200], [220, 205]);
  await swipe(cdp, p, [24, 200], [100, 205], { steps: 3, stepMs: 10 });
  check('no swipe opens the drawer while the ⋯ menu is open', await drawerOpen(p), false);
  await p.evaluate(() => document.querySelector('.row-menu-cancel').click());
  await p.waitForSelector('.row-menu-overlay', { state: 'detached', timeout: 5000 });
  await cdp.detach();

  console.log('  — focus mode\'s entry screens');
  await seed(p, { date: today(), goals: [{ name: 'Report', hours: 0, progress: 0, category: 'career' }] });
  await menu(p, goalRow('Report'), 'Focus / Add time');
  await p.evaluate(() => [...document.querySelectorAll('.modal-overlay button')].find((x) => /start focus/i.test(x.textContent))?.click());
  await p.waitForSelector('.focus-skip-btn:text-is("Skip intention")');
  // iPhone Safari zooms the page into any field under 16px when it's tapped.
  check('text fields are 16px (no zoom on tap)', await p.evaluate(() =>
    [...document.querySelectorAll('textarea, input:not([type=range]):not([type=file]):not([type=checkbox])')]
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.className)), []);
  await p.evaluate(() => [...document.querySelectorAll('.focus-fullscreen-overlay button')].find((x) => /skip/i.test(x.textContent))?.click());
  await p.tap('.focus-entry-tag');
  // The next screen comes in after a delay (focus-mode.js transition()), so
  // wait for its text box first: settled() alone could pass in the gap and
  // measure the screen mid-entrance (this check flaked in CI, 2026-12-15).
  await p.waitForFunction(() => [...document.querySelectorAll('.focus-fullscreen-overlay textarea')].some((t) => t.offsetParent));
  await settled(p); // its entrance, and focus mode's scroll
  // A screen that slides (a transform) carries the pinned close button with
  // it while it moves; on a phone they only fade.
  check('focus mode\'s screens fade on a phone, never slide (close stays pinned)', await p.evaluate(() => {
    const s = document.querySelector('.focus-full-screen');
    const probe = document.createElement('div');
    probe.className = 'focus-full-screen';
    document.body.appendChild(probe);
    const fresh = getComputedStyle(probe).transform;
    probe.remove();
    return { settled: getComputedStyle(s).transform, entering: fresh, animates: getComputedStyle(s).transitionProperty };
  }), { settled: 'none', entering: 'none', animates: 'opacity' });
  // The tag opens a text box below the fold: focus mode must scroll itself
  // (the page behind is pinned), and closing must stay in reach.
  const fs = await p.evaluate(() => {
    const o = document.querySelector('.focus-fullscreen-overlay');
    o.scrollTop = o.scrollHeight;
    const ta = [...o.querySelectorAll('textarea')].find((t) => t.offsetParent);
    const r = ta.getBoundingClientRect();
    return {
      // overflow:hidden still lets a script set scrollTop; only auto lets a finger.
      scrolls: o.scrollTop > 0 && getComputedStyle(o).overflowY === 'auto',
      boxOnScreen: r.top >= 0 && r.bottom <= innerHeight,
      closeOnScreen: document.querySelector('.focus-fullscreen-close').getBoundingClientRect().top >= 0,
      pageStill: window.scrollY === 0,
    };
  });
  check('focus mode scrolls itself to the text box, close stays in reach', fs,
    { scrolls: true, boxOnScreen: true, closeOnScreen: true, pageStill: true });
  check('focus mode is sized to the visible screen', await p.evaluate(() =>
    document.querySelector('.focus-fullscreen-overlay').style.height), `${await p.evaluate(() => Math.round(visualViewport.height))}px`);
  await p.tap('.focus-fullscreen-close');
  await p.waitForSelector('.focus-fullscreen-overlay', { state: 'detached' });

  console.log('  — the running session on a phone');
  await seed(p, { date: today(), goals: [{ name: 'Report', hours: 0, progress: 0, category: 'career' }] });
  // Fake timers from here, to skip the idle minute. Installed before the
  // session starts, so its idle interval and Date.now() are both faked.
  await p.clock.install({ time: noonToday() });
  await menu(p, goalRow('Report'), 'Focus / Add time');
  await p.evaluate(() => [...document.querySelectorAll('.modal-overlay button')].find((x) => /start focus/i.test(x.textContent))?.click());
  await p.clock.runFor(700);
  await p.fill('.focus-intention-input', 'Draft the intro');
  await p.evaluate(() => [...document.querySelectorAll('.focus-fullscreen-overlay button')].find((x) => /next|continue/i.test(x.textContent))?.click());
  await p.clock.runFor(700);
  await p.evaluate(() => [...document.querySelectorAll('.focus-fullscreen-overlay button')].find((x) => /skip/i.test(x.textContent))?.click());
  await p.clock.runFor(900);
  // What can be seen and tapped: the row, or one sheet over everything.
  const view = () => p.evaluate(() => {
    const seen = (sel) => [...document.querySelectorAll(sel)].some((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible');
    const open = document.querySelector('.focus-sheet-open');
    return {
      task: seen('.focus-ambient-name'),
      row: [...document.querySelectorAll('.focus-row-btn')].map((e) => e.textContent).join(' '),
      close: seen('.focus-ambient-close'),
      sheet: open ? document.querySelector('.focus-sheet').dataset.part : null,
      inside: ['.focus-notes-input', '.focus-breathe-card', '.focus-notes-list'].filter(seen).length,
      behindInert: document.querySelector('.focus-ambient-grid').inert && document.querySelector('.focus-row').inert,
    };
  });
  const REST = { task: true, row: 'Note Tools Done', close: false, sheet: null, inside: 0, behindInert: false };
  const SHEET = (part) => ({ ...REST, sheet: part, inside: 1, behindInert: true });
  // A tap's click can arrive just after tap() returns: wait for what it does,
  // then for the slide to end. part: the sheet to expect, or null for none.
  const sheet = async (part) => {
    await p.waitForFunction((want) => (document.querySelector('.focus-sheet-open .focus-sheet')?.dataset.part ?? null) === want, part);
    await settled(p);
  };
  const aim = () => p.evaluate(() => document.querySelector('.focus-aim').textContent);
  const draft = () => p.evaluate(() => document.querySelector('.focus-notes-input').value);
  check('resting: the task and one row, no X', await view(), REST);
  check('the intention stands under the task', await aim(), 'Draft the intro');
  check('the row is finger-sized and on the screen', await p.evaluate(() => [...document.querySelectorAll('.focus-row-btn')].every((b) => {
    const r = b.getBoundingClientRect();
    return r.height >= 44 && r.width >= 44 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  })), true);

  await p.tap('.focus-row-note');
  await sheet('note');
  check('Note opens its sheet, ready to type', {
    ...(await view()), focused: await p.evaluate(() => document.activeElement.classList.contains('focus-notes-input')),
  }, { ...SHEET('note'), focused: true });
  // The task once showed through the sheet: the columns were stacked over it.
  check('the sheet covers what is behind it', await p.evaluate(() => {
    const r = document.querySelector('.focus-sheet').getBoundingClientRect();
    return [.2, .5, .8].every((x) => document.elementFromPoint(r.width * x, r.top + 20).closest('.focus-sheet'))
      && !!document.elementFromPoint(innerWidth / 2, 100).closest('.focus-sheet-scrim');
  }), true);
  await p.keyboard.type('Outline');
  await p.touchscreen.tap(195, 120); // outside
  await sheet(null);
  check('a tap outside closes it…', await view(), REST);
  check('…and the half-written note stays', await draft(), 'Outline');
  // The keyboard makes the visible screen shorter. The scene must not move.
  await p.tap('.focus-row-note');
  await sheet('note');
  const tall = p.viewportSize().height;
  const keyboard = async (h) => {
    await p.evaluate((px) => { document.querySelector('.focus-fullscreen-overlay').style.height = `${px}px`; }, h);
    // Measured by an observer, on the browser's next frame.
    await p.waitForFunction((lift) => document.querySelector('.focus-ambient-screen').style.getPropertyValue('--focus-keyboard') === `${lift}px`, tall - h);
    await settled(p);
    return p.evaluate(() => ({
      garden: Math.round(document.querySelector('.garden-focus').getBoundingClientRect().bottom),
      sheet: Math.round(document.querySelector('.focus-sheet').getBoundingClientRect().bottom),
    }));
  };
  check('the keyboard lifts the sheet and leaves the garden where it is',
    [await keyboard(tall), await keyboard(tall - 300)], [{ garden: tall, sheet: tall }, { garden: tall, sheet: tall - 300 }]);
  await keyboard(tall);
  await p.keyboard.type(' done');
  await p.tap('.focus-note-save-btn');
  await sheet(null);
  check('saving closes the sheet and says so', await view(), { ...REST, row: 'Saved Tools Done' });
  await p.waitForFunction(() => document.querySelector('.focus-row-note').textContent === 'Note');
  check('…and the line under the task counts it', await aim(), 'Draft the intro  ·  1 note');

  await p.tap('.focus-name-btn');
  await sheet('session');
  check('the task\'s name opens this session', await view(), SHEET('session'));
  check('…with its notes', await p.evaluate(() =>
    [...document.querySelectorAll('.focus-note-item')].map((n) => n.firstChild.nextSibling.textContent)), ['Outline done']);
  const finger = await context.newCDPSession(p);
  const top = await p.evaluate(() => document.querySelector('.focus-sheet').getBoundingClientRect().top + 14);
  await swipe(finger, p, [195, top], [195, top + 30], { steps: 6, stepMs: 60 });
  check('a short, slow pull springs back', (await view()).sheet, 'session');
  await swipe(finger, p, [195, top], [195, top + 130]);
  check('a swipe down closes it', (await view()).sheet, null);
  await finger.detach();

  await p.tap('.focus-row-tools');
  await sheet('tools');
  check('Tools opens the tools', await view(), SHEET('tools'));
  await p.tap('.focus-sheet-link');
  await sheet('session');
  check('…with a way to this session\'s notes', await view(), SHEET('session'));
  await p.keyboard.press('Escape');
  await sheet(null);
  check('Escape closes a sheet, not the session', await view(), REST);

  await p.tap('.focus-row-tools');
  // fastForward, not runFor: runFor plays every animation frame of these
  // minutes, which was most of this suite's time. The idle check compares
  // timestamps (js/ui/focus-phone.js), so the one call a jump makes decides
  // it exactly as the many calls of real time would.
  await sheet('tools');
  await p.clock.fastForward(30 * 1000);
  check('half a minute idle: still open', (await view()).sheet, 'tools');
  await p.clock.fastForward(35 * 1000);
  check('a minute idle: back to the resting screen', (await view()).sheet, null);
  await p.tap('.focus-row-tools');
  await sheet('tools');
  await p.tap('.focus-breathe-card .focus-tool-btn');
  check('box breathing has the sheet to itself', await p.evaluate(() => ({
    title: document.querySelector('.focus-sheet-title').textContent,
    ring: document.querySelector('.focus-breathe-ring').getClientRects().length > 0,
    cards: [...document.querySelectorAll('.focus-sheet .focus-tool-card')].filter((c) => c.getClientRects().length).length,
  })), { title: 'Box breathing', ring: true, cards: 1 });
  await p.clock.fastForward(70 * 1000);
  check('…and idling doesn\'t close it', (await view()).sheet, 'tools');
  await p.keyboard.press('Escape');
  await sheet(null);
  check('closing the sheet ends the breathing', await p.evaluate(() =>
    document.querySelector('.focus-breathe-card .focus-tool-btn').textContent), 'Start');

  await p.tap('.focus-row-note');
  await sheet('note');
  await p.keyboard.type('Half a thought');
  await p.setViewportSize({ width: 900, height: 420 }); // turned on its side: the computer's columns
  await p.waitForFunction(() => document.querySelector('.focus-col-center .focus-notes-input'));
  check('crossing to the wide layout keeps the columns and the half-written note', await p.evaluate(() => ({
    order: [...document.querySelector('.focus-ambient-grid').children].map((c) => c.className.split(' ').pop()),
    inert: document.querySelector('.focus-ambient-grid').inert,
    note: document.querySelector('.focus-notes-input').value,
  })), { order: ['focus-col-left', 'focus-col-center', 'focus-col-right'], inert: false, note: 'Half a thought' });
  await p.setViewportSize({ width: 390, height: tall });
  await p.waitForFunction(() => document.querySelector('.focus-sheet .focus-notes-input'));
  check('…and back again', { ...(await view()), row: '' }, { ...REST, row: '' });

  await p.tap('.focus-row-done');
  await p.clock.runFor(700);
  check('Done reaches the wrap-up screen', await p.evaluate(() =>
    !!document.querySelector('.focus-exit-screen')), true);
  // One action-button size in modals on touch screens (style.css § "One
  // button size in every modal"): before, this screen alone had 46px and 24px.
  check('wrap-up: every button is 48px, and there is no X', await p.evaluate(() => ({
    actions: [...document.querySelectorAll('.focus-exit-actions button')].map((el) => Math.round(el.getBoundingClientRect().height)),
    close: !!document.querySelector('.focus-exit-screen .focus-fullscreen-close'),
  })), { actions: [48, 48, 48], close: false });
  check('wrap-up: the feeling tags sit in two even columns', await p.evaluate(() => {
    const w = [...document.querySelectorAll('.focus-exit-screen .focus-entry-tags:not(.focus-share-chips) .focus-entry-tag')]
      .map((t) => Math.round(t.getBoundingClientRect().width));
    return new Set(w.slice(0, -1)).size === 1 && w[w.length - 1] > w[0];
  }), true);
  await p.evaluate(() => document.querySelectorAll('.modal-overlay').forEach((o) => o.remove()));

  console.log('  — The drawer while scrolling');
  await p.tap('#dock-areas-btn'); // the dock bar's Areas
  await p.waitForSelector('#main-content.sidebar-open');
  // Scrolling on an iPhone shows/hides Safari's toolbar, which resizes the
  // window by its height. That used to close the drawer mid-scroll.
  // The browser fires `resize` on its next frame, not when setViewportSize
  // returns: wait for the event itself, or the check runs before the handler.
  const resized = async (s) => {
    await p.evaluate(() => { window.__resized = new Promise((r) => addEventListener('resize', r, { once: true })); });
    await p.setViewportSize(s);
    await p.evaluate(() => window.__resized);
  };
  const size = p.viewportSize();
  await resized({ width: size.width, height: size.height - 80 });
  await resized(size);
  check('the drawer stays open when the toolbar resizes the window', await p.evaluate(() =>
    !!document.querySelector('#main-content.sidebar-open')), true);

  console.log('  — Settings from the drawer');
  await p.tap('#sidebar-settings-btn');
  // On a phone Settings opens on its list of pages (2026-12-15).
  await p.tap('.settings-nav-btn[data-page="data"]');
  await p.waitForSelector('.modal-overlay button:text-is("Export backup")');
  check('Settings (and export) reachable on a phone', await p.evaluate(() =>
    [...document.querySelectorAll('.modal-overlay button')].some((b) => b.textContent === 'Export backup')), true);

  check('no page errors', errors, []);
  await context.close();

  // A computer's browser window dragged narrow: the hover buttons are still
  // there, and their width once pushed every card past the right edge.
  console.log('  — narrow desktop window');
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { date: today(), goals: [
    { name: 'Write the quarterly report draft for the team', hours: 1.5, progress: 60, category: 'career' },
  ] });
  check('narrow desktop: nothing runs off the side', await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);

  // A computer keeps Cmd+Z and gets no toast.
  await page.hover('#goals-list .task-item');
  await clickRowTool(page, '.task-delete'); // a toast would show in this handler
  check('desktop: a delete shows no toast', !!(await page.$('.undo-toast')), false);
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  check('desktop: Cmd/Ctrl+Z still undoes it', (await page.evaluate(() => window.DayByDayApp.getGoals().length)), 1);
});
