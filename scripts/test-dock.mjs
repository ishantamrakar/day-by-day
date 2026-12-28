// The dock: Today / History, the + sheet, and Enter asking for a life area.
//
// Why this exists (2026-12-10): the app became two views (js/ui/views.js)
// with a dock to move between them: the left rail on a computer, a bar along
// the bottom on a phone, replacing the old round drawer button. Guards that:
// - the view follows the hash both ways, so Back and a #history link work;
// - every choice in the + sheet (js/ui/add-sheet.js) opens its card's own
//   flow and the item lands in that card, from History too;
// - Enter in a card's add row opens the task window instead of filing the
//   item under General without asking (time logged to the wrong area);
// - on a phone the bar never covers the last card, its targets are big
//   enough for a thumb, and Areas opens the drawer.
import { runSuite, markOnboarded, newContext, booted, settled, getBacklog, addGoal, confirmTaskWindow } from './harness.mjs';
import { devices } from 'playwright';

const view = (p) => p.evaluate(() => ({
  view: document.documentElement.dataset.view,
  hash: location.hash,
  today: !!document.querySelector('#today-view')?.getClientRects().length,
  history: !!document.querySelector('#history-view')?.getClientRects().length,
}));
const current = (p) => p.evaluate(() =>
  [...document.querySelectorAll('[data-view-link][aria-current="page"]')]
    .filter((b) => b.getClientRects().length).map((b) => b.dataset.viewLink));
const windowTitle = (p) => p.evaluate(() =>
  document.querySelector('.quick-add-modal .quick-add-title')?.textContent ?? null);
// The second life area in the task window, so a test can tell "chosen" from
// the General default.
const pickSecondArea = (p) => p.evaluate(() => {
  const chip = [...document.querySelectorAll('.task-modal-cat-chip:not(.task-modal-cat-new)')]
    .find((c) => !c.classList.contains('selected'));
  chip.click();
  return [...document.querySelectorAll('.task-modal-cat-chip')].indexOf(chip);
});
const listText = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent || '', sel);
const storedDistraction = (p, name) => p.evaluate((n) =>
  window.DayByDayApp.getDistractions().find((d) => d.name === n) || null, name);
const storedGoal = (p, name) => p.evaluate((n) =>
  window.DayByDayApp.getGoals().find((g) => g.name === n) || null, name);
// Life-area ids in the task window's chip order.
const chipAreaIds = (p) => p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('daybyday_store') || '{}');
  return (s.categories || []).filter((c) => !c.archived && !c.deleted).map((c) => c.id);
});

await runSuite('Dock: views, the + sheet, Enter asks for the area', 8327, async ({ page, check }) => {
  const url = page.url().split('#')[0];

  // ── Computer ─────────────────────────────────────────
  console.log('  — computer');
  check('the dock is the rail: Today, History and + shown, the phone bar not',
    await page.evaluate(() => ['[data-view-link="today"]', '[data-view-link="history"]', '.dock-add-btn', '#dock-bar']
      .map((s) => !!document.querySelector(`.sidebar-rail ${s}, ${s}`)?.getClientRects().length)),
    [true, true, true, false]);
  check('Today is the view at first, marked in the dock', [await view(page), await current(page)],
    [{ view: 'today', hash: '', today: true, history: false }, ['today']]);

  // Today's two columns (maintainer, 2026-12-14): after moving the window to
  // a smaller display and back, one column stayed wider (a 1fr track can't
  // shrink below its content). Equal at every width; stacked when too narrow
  // for two.
  await addGoal(page, 'A task with a name long enough to push its column');
  const cols = () => page.evaluate(() => [...document.querySelectorAll('#today-view > .col')].map((c) => {
    const r = c.getBoundingClientRect();
    return [Math.round(r.left), Math.round(r.width)];
  }));
  const laidOut = {};
  for (const w of [2560, 1280, 1100, 1512]) {
    await page.setViewportSize({ width: w, height: 900 });
    const [a, b] = await cols();
    laidOut[w] = a[1] === b[1] ? (a[0] === b[0] ? 'stacked' : 'equal') : `unequal ${a[1]}/${b[1]}`;
  }
  check('Today\'s columns: equal, stacked when too narrow, equal again after', laidOut,
    { 2560: 'equal', 1280: 'equal', 1100: 'stacked', 1512: 'equal' });

  await page.click('.sidebar-rail [data-view-link="history"]');
  check('History: the hash, the page, the dock', [await view(page), await current(page)],
    [{ view: 'history', hash: '#history', today: false, history: true }, ['history']]);
  check('…titled, with Day / Week / Month, Day first', await page.evaluate(() => ({
    title: document.querySelector('#history-view .history-title')?.textContent,
    tabs: [...document.querySelectorAll('#history-view [role="tab"]')].map((t) => [t.textContent, t.getAttribute('aria-selected')]),
  })), { title: 'History', tabs: [['Day', 'true'], ['Week', 'false'], ['Month', 'false']] });
  await page.click('#history-tab-week');
  check('a tab switches the panel', await page.evaluate(() => ({
    selected: document.querySelector('#history-view [aria-selected="true"]')?.textContent,
    labelledBy: document.querySelector('#history-panel')?.getAttribute('aria-labelledby'),
    text: document.querySelector('#history-panel')?.textContent.includes('week'),
  })), { selected: 'Week', labelledBy: 'history-tab-week', text: true });
  await page.keyboard.press('ArrowRight');
  check('…and arrow keys move between tabs', await page.evaluate(() => document.activeElement?.id), 'history-tab-month');

  await page.goBack();
  await page.waitForFunction(() => document.documentElement.dataset.view === 'today');
  check('Back returns to Today', [await view(page), await current(page)],
    [{ view: 'today', hash: '', today: true, history: false }, ['today']]);
  await page.goForward();
  await page.waitForFunction(() => document.documentElement.dataset.view === 'history');
  check('…and Forward to History again', (await view(page)).history, true);

  await page.goto(`${url}#history`);
  await booted(page);
  check('a #history link opens on History', (await view(page)).view, 'history');

  // ── The + sheet, from History ──
  // Each choice switches to Today and opens its card's own window; what's
  // saved there lands in that card.
  const openSheet = async (choice) => {
    await page.click('.sidebar-rail .dock-add-btn');
    await page.waitForSelector('.add-sheet');
    await page.click(`.add-sheet-item[data-add="${choice}"]`);
  };
  await page.click('.sidebar-rail .dock-add-btn');
  check('+ opens the sheet with Start focus, then six things to add', await page.evaluate(() =>
    [...document.querySelectorAll('.add-sheet-item')].map((b) => b.dataset.add)),
  ['focus', 'task', 'done', 'distraction', 'backlog', 'win', 'lesson']);
  check('…beside the rail, level with the +', await page.evaluate(() => {
    const s = document.querySelector('.add-sheet').getBoundingClientRect();
    const b = document.querySelector('.sidebar-rail .dock-add-btn').getBoundingClientRect();
    return s.left > b.right && s.top <= b.top && s.bottom >= b.bottom;
  }), true);
  await page.keyboard.press('Escape');
  check('Escape closes it, back on the +', await page.evaluate(() =>
    [!!document.querySelector('.add-sheet'), document.activeElement?.classList.contains('dock-add-btn')]), [false, true]);

  await openSheet('task');
  check('Task: back on Today, the Top 5 window open', [(await view(page)).view, await windowTitle(page)],
    ['today', 'Add to Today\'s Top 5']);
  await page.fill('.quick-add-input', 'Dock task');
  let chip = await pickSecondArea(page);
  await page.click('.quick-add-modal .cat-modal-actions .btn-primary');
  check('…the task lands in Top 5 with the area chosen',
    (await storedGoal(page, 'Dock task'))?.category, (await chipAreaIds(page))[chip]);

  await page.click('.sidebar-rail [data-view-link="history"]');
  await openSheet('done');
  check('Done: Log completed task', [(await view(page)).view, await windowTitle(page)], ['today', 'Log completed task']);
  await page.fill('.quick-add-input', 'Dock done');
  await page.click('.quick-add-modal .quick-add-actions .btn-primary');
  check('…it lands in Done Today', (await listText(page, '#done-list')).includes('Dock done'), true);

  await openSheet('distraction');
  check('Distraction: the window for 5 to Avoid, without Repeatable', [await windowTitle(page),
    !!(await page.$('.quick-add-modal .quick-add-repeat-row'))], ['Add to 5 to Avoid', false]);
  await page.fill('.quick-add-input', 'Dock distraction');
  chip = await pickSecondArea(page);
  await page.click('.quick-add-modal .cat-modal-actions .btn-primary');
  check('…it lands in 5 to Avoid with the area chosen',
    (await storedDistraction(page, 'Dock distraction'))?.category, (await chipAreaIds(page))[chip]);

  await openSheet('backlog');
  check('Backlog: the backlog window', await windowTitle(page), 'Add to Backlog');
  await page.fill('.quick-add-input', 'Dock backlog');
  await page.click('.quick-add-modal .cat-modal-actions .btn-primary');
  check('…it lands in the backlog', (await getBacklog(page)).map((b) => b.name).includes('Dock backlog'), true);

  await openSheet('win');
  check('Win: its own small window', await windowTitle(page), 'A win from today');
  await page.keyboard.type('Dock win');
  await page.keyboard.press('Enter');
  check('…it lands under Wins', (await listText(page, '#successes-list')).includes('Dock win'), true);

  await openSheet('lesson');
  check('Lesson: its own small window', await windowTitle(page), 'A lesson from today');
  await page.fill('.quick-add-modal .quick-add-input', 'Dock lesson');
  await page.click('.quick-add-modal .cat-modal-actions .btn-primary');
  check('…it lands under Lessons', (await listText(page, '#failures-list')).includes('Dock lesson'), true);

  // ── Enter in a card's add row asks for the area ──
  await page.fill('#goal-input', 'Typed task');
  await page.press('#goal-input', 'Enter');
  check('Top 5: Enter opens the task window, pre-filled, nothing saved yet',
    [await windowTitle(page), await page.inputValue('.quick-add-input'), await storedGoal(page, 'Typed task')],
    ['Add to Today\'s Top 5', 'Typed task', null]);
  chip = await pickSecondArea(page);
  await page.click('.quick-add-modal .cat-modal-actions .btn-primary');
  check('…and saves with the area chosen, the row cleared',
    [(await storedGoal(page, 'Typed task'))?.category, await page.inputValue('#goal-input')],
    [(await chipAreaIds(page))[chip], '']);

  await page.fill('#distraction-input', 'Typed distraction');
  await page.press('#distraction-input', 'Enter');
  check('5 to Avoid: Enter opens its window, pre-filled',
    [await windowTitle(page), await page.inputValue('.quick-add-input'), await storedDistraction(page, 'Typed distraction')],
    ['Add to 5 to Avoid', 'Typed distraction', null]);
  await page.click('.quick-add-modal .cat-modal-close');
  check('…closing it keeps what was typed in the row', await page.inputValue('#distraction-input'), 'Typed distraction');

  await page.fill('#quick-input', 'Typed done');
  await page.press('#quick-input', 'Enter');
  check('Done Today: Enter opens Log completed task, pre-filled',
    [await windowTitle(page), await page.inputValue('.quick-add-input')], ['Log completed task', 'Typed done']);
  await page.click('.quick-add-modal .cat-modal-close');

  // ── Phone ─────────────────────────────────────────────
  console.log('  — phone');
  const context = await newContext(page.context().browser(), { ...devices['iPhone 13'], reducedMotion: 'reduce' });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await markOnboarded(p);
  await p.goto(url, { waitUntil: 'networkidle' });
  await booted(p);

  check('the dock is a bar along the bottom: Today, History, Add, Garden, Areas; the rail is gone', await p.evaluate(() => ({
    bar: [...document.querySelectorAll('#dock-bar .dock-bar-btn')].map((b) => b.getAttribute('aria-label') || b.textContent.trim()),
    rail: !!document.querySelector('.sidebar-rail')?.getClientRects().length,
    atBottom: Math.round(document.querySelector('#dock-bar').getBoundingClientRect().bottom) === innerHeight,
  })), { bar: ['Today', 'History', 'Add', 'Garden', 'Life areas'], rail: false, atBottom: true });
  // + is how a phone adds (maintainer, 2026-12-12): in the middle, the
  // cards' add rows gone. A softly rounded square standing just proud of the
  // bar, not a circle rising far out of it (maintainer, 2026-12-14/15); under
  // the buttons, room for the iPhone's swipe-up bar (2026-12-15).
  check('…+ is a soft square in the middle, just above the bar; room under the buttons', await p.evaluate(() => {
    const el = document.querySelector('#dock-bar .dock-bar-add-disc');
    const disc = el.getBoundingClientRect();
    const bar = document.querySelector('#dock-bar').getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius);
    return {
      centred: Math.abs((disc.left + disc.right) / 2 - innerWidth / 2) <= 1,
      square: Math.round(disc.width) === Math.round(disc.height),
      big: disc.width >= 56,
      soft: radius > disc.width / 4 && radius < disc.width / 2,
      rise: bar.top - disc.top > 4 && bar.top - disc.top <= 16,
      footRoom: Math.min(...[...document.querySelectorAll('#dock-bar .dock-bar-label')]
        .filter((l) => l.getClientRects().length && l.offsetWidth > 1)
        .map((l) => innerHeight - l.getBoundingClientRect().bottom)) >= 20,
    };
  }), { centred: true, square: true, big: true, soft: true, rise: true, footRoom: true });
  check('…no clock at the top: the garden\'s 80px, and nothing else', await p.evaluate(() => ({
    clock: document.querySelector('#clock').getClientRects().length,
    height: Math.round(document.querySelector('#header').getBoundingClientRect().height),
  })), { clock: 0, height: 80 });
  check('…and no card has an add row', await p.evaluate(() =>
    [...document.querySelectorAll('.add-task-row')].filter((r) => r.getClientRects().length).length), 0);
  check('…each target at least 44px', await p.evaluate(() =>
    [...document.querySelectorAll('#dock-bar .dock-bar-btn')].every((b) => {
      const r = b.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44;
    })), true);
  check('…Today marked', await current(p), ['today']);

  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await settled(p);
  check('scrolled to the end, the last card and the footer end above the bar', await p.evaluate(() => {
    const ends = [...document.querySelectorAll('#today-view .card, #main-content > footer')];
    const last = Math.max(...ends.map((c) => c.getBoundingClientRect().bottom));
    return last <= document.querySelector('#dock-bar').getBoundingClientRect().top;
  }), true);

  await p.tap('#dock-bar [data-view-link="history"]');
  check('History from the bar', [await view(p), await current(p)],
    [{ view: 'history', hash: '#history', today: false, history: true }, ['history']]);

  await p.tap('#dock-bar .dock-bar-add');
  await p.waitForSelector('.add-sheet');
  check('Add opens the sheet from the bottom of the screen', await p.evaluate(() =>
    Math.round(document.querySelector('.add-sheet').getBoundingClientRect().bottom) === innerHeight), true);
  check('…still under reduced motion', await p.evaluate(() =>
    getComputedStyle(document.querySelector('.add-sheet')).animationName), 'none');
  // Phones: the + becomes a collapse button in the same place, so an
  // accidental open closes with a second tap there (maintainer, 2026-12-12).
  check('…where the + was, a button to close it; no ✕ up top', await p.evaluate(() => {
    const a = document.querySelector('#dock-bar .dock-bar-add-disc').getBoundingClientRect();
    const b = document.querySelector('.add-sheet-collapse').getBoundingClientRect();
    const x = document.querySelector('.add-sheet .cat-modal-close');
    const hit = document.elementFromPoint((a.left + a.right) / 2, (a.top + a.bottom) / 2);
    return { same: Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1, onTop: !!hit?.closest('.add-sheet-collapse'),
      noX: !x.getClientRects().length, tilesClear: [...document.querySelectorAll('.add-sheet-item')].every((t) => t.getBoundingClientRect().bottom <= b.top) };
  }), { same: true, onTop: true, noX: true, tilesClear: true });
  await p.tap('.add-sheet-collapse');
  check('…a second tap there closes it', await p.$('.add-sheet'), null);
  await p.tap('#dock-bar .dock-bar-add');
  await p.waitForSelector('.add-sheet');
  // The keyboard (2026-12-12): iPhone Safari opens it only for a field
  // focused during the tap, and the task windows focus theirs a moment later.
  // So the tap itself must leave a text field focused, and then the window's
  // own name field must have it, with the stand-in gone. Every choice.
  for (const kind of ['task', 'done', 'distraction', 'backlog', 'win', 'lesson']) {
    const atTap = await p.evaluate((k) => {
      document.querySelector(`.add-sheet-item[data-add="${k}"]`).click();
      const a = document.activeElement;
      return a.tagName === 'INPUT' && a.type === 'text';
    }, kind);
    await p.waitForFunction(() => document.activeElement?.closest('.quick-add-modal'));
    const after = await p.evaluate(() => ({
      field: document.activeElement.matches('.quick-add-input, input[type="text"]'),
      standIn: !!document.querySelector('.keyboard-stand-in'),
    }));
    check(`${kind}: a text field is focused during the tap, then the window's own`, { atTap, ...after }, { atTap: true, field: true, standIn: false });
    await p.evaluate(() => document.querySelector('.quick-add-modal-overlay').remove());
    await p.tap('#dock-bar .dock-bar-add');
    await p.waitForSelector('.add-sheet');
  }
  // Start focus: nothing to focus on, then the only task, then a choice.
  const focusTile = p.locator('.add-sheet-item[data-add="focus"]');
  const setGoals = async (names) => {
    await p.evaluate((ns) => { const a = window.DayByDayApp; a.getState().goals.splice(0, 9, ...ns.map((name) => ({ name, hours: 0, progress: 0, category: 'general' }))); }, names);
    await p.tap('.add-sheet-collapse');
    await p.tap('#dock-bar .dock-bar-add');
    await p.waitForSelector('.add-sheet');
  };
  const entry = '.focus-skip-btn:text-is("Skip intention")';
  const leave = async () => {
    await p.tap('.focus-fullscreen-close');
    await p.waitForSelector('.focus-fullscreen-overlay', { state: 'detached' });
    await p.tap('#dock-bar .dock-bar-add');
    await p.waitForSelector('.add-sheet');
  };
  await setGoals([]);
  check('Start focus waits for a task', [await focusTile.isDisabled(), await focusTile.locator('.add-sheet-hint').textContent()], [true, 'Add a task to Top 5 first']);
  await setGoals(['Only one']);
  await focusTile.tap();
  await p.waitForSelector(entry);
  check('…with one, it starts that one', await p.locator('.row-menu-sheet').count(), 0);
  await leave();
  await setGoals(['First', 'Second']);
  await focusTile.evaluate((b) => b.click());
  await p.waitForSelector('.row-menu-sheet');
  check('…with more, it asks which, without the keyboard', [await p.locator('.row-menu-action').allTextContents(), await p.evaluate(() => document.activeElement.tagName)], [['First', 'Second'], 'BUTTON']);
  await p.tap('.row-menu-action:text-is("Second")');
  await p.waitForSelector(entry);
  check('…and starts it', await p.evaluate(() => document.querySelector('.focus-fullscreen-overlay').textContent.includes('Second')), true);
  await leave();
  await setGoals([]);

  // Top 5 full (2026-12-15): Task says the task goes to the backlog, so the
  // backlog is the card brought into view, not Top 5, where it never shows.
  await p.tap('.add-sheet-collapse');
  for (let i = 1; i <= 5; i++) {
    await p.tap('#dock-bar .dock-bar-add');
    await p.tap('.add-sheet-item[data-add="task"]');
    await p.waitForFunction(() => document.activeElement?.closest('.quick-add-modal'));
    await p.fill('.quick-add-modal .quick-add-input', `Phone task ${i}`);
    await confirmTaskWindow(p);
  }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.tap('#dock-bar .dock-bar-add');
  await p.tap('.add-sheet-item[data-add="task"]');
  await p.waitForFunction(() => document.activeElement?.closest('.quick-add-modal'));
  check('Top 5 full: Task says so and brings the backlog into view, where the task lands', await p.evaluate(() => {
    const r = document.querySelector('#backlog-section').getBoundingClientRect();
    return { title: document.querySelector('.quick-add-modal .quick-add-title').textContent,
      backlogInView: r.top >= 0 && r.top < innerHeight - document.querySelector('#dock-bar').offsetHeight };
  }), { title: 'Top 5 is full: add to Backlog', backlogInView: true });
  await p.fill('.quick-add-modal .quick-add-input', 'Phone task 6');
  await confirmTaskWindow(p);
  check('…and it does land there', (await getBacklog(p)).map((b) => b.name).includes('Phone task 6'), true);
  await p.tap('#dock-bar .dock-bar-add');
  await p.tap('.add-sheet-item[data-add="lesson"]');
  await p.waitForSelector('.journal-entry-modal');
  await p.fill('.journal-entry-modal .quick-add-input', 'Phone lesson');
  await p.tap('.journal-entry-modal .btn-primary');
  check('a lesson from the sheet lands on Today', [(await view(p)).view,
    (await listText(p, '#failures-list')).includes('Phone lesson')], ['today', true]);

  await p.tap('#dock-areas-btn');
  await p.waitForSelector('#main-content.sidebar-open');
  check('Areas opens the drawer', await p.evaluate(() =>
    document.querySelector('#dock-areas-btn').getAttribute('aria-expanded')), 'true');
  check('…which covers the bar like the rest of the page', await p.evaluate(() => {
    const r = document.querySelector('#dock-bar').getBoundingClientRect();
    const hit = document.elementFromPoint(r.right - 10, r.top + r.height / 2);
    return !!hit && !hit.closest('#dock-bar');
  }), true);
  check('no page errors on the phone', errors, []);
  await context.close();
});

// ── Icons draw (2026-12-15) ──────────────────────────────────────────────
// Why this exists: every icon is a <use> of icons.svg (js/ui/icons.js). If
// the sprite's path or a symbol went wrong, each icon would be an empty
// box, and check:icons, reading the source, couldn't see it. A drawn icon
// has a non-empty bounding box; a missing one measures 0×0.
await runSuite('Icons: drawn from the sprite', 8344, async ({ page, check }) => {
  await addGoal(page, 'Write the report');
  const blank = () => page.evaluate(() => [...document.querySelectorAll('svg.icon use')]
    .filter((u) => u.closest('svg').getClientRects().length)
    .filter((u) => { const b = u.getBBox(); return !(b.width > 0 && b.height > 0); })
    .map((u) => u.getAttribute('href')));
  // The sprite arrives once, after first paint: wait for the rail's sun.
  await page.waitForFunction(() => {
    const u = document.querySelector('.dock-btn[data-view-link="today"] use');
    return u && u.getBBox().width > 0;
  });
  const count = await page.evaluate(() => [...document.querySelectorAll('svg.icon')].filter((s) => s.getClientRects().length).length);
  check('icons are on screen (the rail, the task row)', count >= 6, true);
  check('every icon on screen draws (from the page and from JS)', await blank(), []);
  await page.click('.dock-add-btn');
  await page.waitForSelector('.add-sheet-icon svg.icon');
  check('the + sheet\'s icons draw', await blank(), []);
});
