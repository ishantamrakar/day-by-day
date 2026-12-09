// First run: a brand-new visitor gets the tour on a sandbox, and nothing the
// tour does reaches real storage.
//
// Why this exists (2026-12): the first-run tour (js/core/onboarding.js,
// js/ui/tour.js) runs the real app on example data. If that data ever leaked
// into localStorage, a new user would start their real life with fake tasks,
// and an existing user who replays the tour could lose or mix their data.
// The guarantee lives in one place (the sandbox in js/platform/storage.js);
// this suite proves it from the outside, by reading real localStorage.
//
// Unlike every other suite, these pages are NOT marked onboarded
// (harness.markOnboarded): a fresh browser is exactly the case under test.
import { runSuite, swipe } from './harness.mjs';
import { APP_VERSION } from '../js/core/releases.js';
import { devices } from 'playwright';

const appKeys = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('daybyday_')).sort());

await runSuite('First run: the tour sandbox', 8319, async ({ page, check }) => {
  const url = page.url();
  const browser = page.context().browser();

  console.log('  — a brand-new visitor (phone)');
  const context = await browser.newContext({ ...devices['iPhone 13'] });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  check('the day modal opens, on the example yesterday', await p.evaluate(() =>
    !!document.querySelector('.day-modal') && document.body.textContent.includes('Draft the project proposal')), true);
  check('nothing is written to real storage', await appKeys(p), []);
  check('no "What\'s new" card on the tour\'s example data', !!(await p.$('#whats-new-card')), false);

  check('the welcome comes first', await p.evaluate(() => document.querySelector('.tour-welcome-title')?.textContent), 'Welcome to Day by Day');

  // Through the welcome (3 cards) into the guided steps.
  for (let k = 0; k < 3; k++) await p.tap('.tour-welcome .tour-btn-primary');
  const stepTitle = () => p.evaluate(() => document.querySelector('.tour-card-title')?.textContent);
  // TOUR_SHOTS=1 saves a phone screenshot of every step (test-results/tour/).
  let shotN = 0;
  // Waits for the step to appear (up to 4 s) rather than a fixed pause: the
  // tour updates every 150 ms, which runs slower when the suites share CPU.
  const at = async (label, title) => {
    await p.waitForTimeout(350);
    for (let k = 0; k < 25 && (await stepTitle()) !== title; k++) await p.waitForTimeout(150);
    check(label, await stepTitle(), title);
    if (process.env.TOUR_SHOTS) {
      await p.waitForTimeout(900);
      await p.screenshot({ path: `test-results/tour/${String(++shotN).padStart(2, '0')}.png` });
    }
  };
  await at('step: the focus areas', 'Once a day');
  await p.tap('.tour-next');
  await at('step: the hour steppers, which wait for Next', 'A rough intention');
  await p.tap('.day-modal .intention-step >> nth=1');
  await at('…a tap on + doesn\'t rush on', 'A rough intention');
  await p.tap('.tour-next');
  await p.tap('.day-modal-actions .btn-primary');
  await at('starting the day moves on by itself, to the Top 5 card', 'Your Top 5');
  await p.tap('.tour-ring');
  await at('a tap on the highlighted card moves on', 'Add a task');
  await p.tap('#add-goal-btn');
  await at('opening the task window moves on, to its name field', 'Name it');
  await p.tap('.quick-add-modal .cat-modal-close');
  await at('closing it halfway goes back to the +', 'Add a task');
  await p.tap('#add-goal-btn');
  await p.tap('.quick-add-input');
  await p.keyboard.type('Typed in the tour');
  await p.tap('.tour-next');
  await at('then the life area', 'Its life area');
  await p.tap('.task-modal-cat-chip >> nth=1');
  await at('picking one moves on, to Repeatable', 'Repeatable');
  await p.tap('.tour-next');
  await at('then Add Task', 'Add it');
  await p.tap('.quick-add-modal .cat-modal-actions .btn-primary');
  await at('adding it moves on', 'A few examples');
  const goals = await p.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name));
  check('Top 5 is filled with examples, the user\'s own first', [goals[0], goals.length], ['Typed in the tour', 5]);
  // A real finger at the centre of an element: hit-tested, so a tap the
  // tour blocks really does nothing.
  const touch = async (sel) => {
    // Wait for the tour's smooth scroll to settle, as a person would: the
    // element has stopped moving AND it's what a finger would hit at its
    // centre. "Stopped moving" alone isn't enough: on a slow CI runner two
    // equal readings can come BEFORE the tour starts scrolling to a target
    // that has only just rendered (Reopen appears 350ms after 100%), and the
    // tap then lands where the button used to be.
    const hit = () => p.locator(sel).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return { x, y, onTarget: !!top && (top === el || el.contains(top)) };
    }, null, { timeout: 5000 }).catch(() => null);
    let prev = await hit();
    for (let k = 0; k < 30; k++) {
      await p.waitForTimeout(150);
      const now = await hit();
      if (now && prev && now.onTarget && now.x === prev.x && now.y === prev.y) { prev = now; break; }
      prev = now;
    }
    await p.waitForTimeout(200); // one more engine tick
    await p.touchscreen.tap(prev.x, prev.y);
  };
  const action = (label) => `.row-menu-sheet .row-menu-action:text-is("${label}")`;
  await p.tap('.tour-next');
  await p.tap('#goals-section .row-menu-btn');
  await at('opening ⋯ moves on, to one action', 'Plans change');
  await touch(action('Focus / Add time'));
  await p.waitForTimeout(300);
  check('only the highlighted action takes a tap (Focus does nothing)', {
    focusOpen: !!(await p.$('.focus-modal')), menuOpen: !!(await p.$('.row-menu-sheet')),
  }, { focusOpen: false, menuOpen: true });
  await touch(action('Move down'));
  await at('Move down moves on', 'Log your time');
  check('…and moved the task down', (await p.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name)))[1], 'Typed in the tour');
  await p.tap('#goals-section .row-menu-btn');
  await p.waitForTimeout(300);
  await touch(action('Focus / Add time'));
  await at('this time Focus opens the time chips', 'Pick a duration');
  await touch('.focus-modal .time-ring-chip[title="Add 15m"]');
  await at('a chip moves on to Add', 'Add it');
  await touch('.focus-modal .focus-add-time-btn');
  await at('adding the time moves on', 'Rename');
  check('…and logged 15 minutes', await p.evaluate(() => window.DayByDayApp.getGoals().reduce((t, g) => t + (g.hours || 0), 0)), 0.25 + 0.75);
  await p.tap('.tour-next');
  await p.evaluate(() => {
    const sl = document.querySelector('#goals-section .progress-slider');
    sl.value = 100;
    sl.dispatchEvent(new Event('input', { bubbles: true }));
    sl.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await at('100% moves on, to Reopen', 'Done today');
  await p.waitForTimeout(400);
  await touch('#done-section .btn-uncomplete');
  await at('Reopen moves on', 'Backlog');
  await p.waitForTimeout(1200); // let the scroll to Backlog settle
  check('the highlight is rigid: scrolling moves it with its target, in the same frame', await p.evaluate(() => {
    const gap = () => {
      const t = document.querySelector('.tour-target').getBoundingClientRect();
      const r = document.querySelector('.tour-ring').getBoundingClientRect();
      return Math.round(t.top - r.top);
    };
    const before = gap();
    window.scrollBy(0, -180); // no await: nothing in the tour can run in between
    return [before, gap()];
  }), [6, 6]);
  await p.tap('.tour-next');
  await at('then 5 to Avoid', '5 to Avoid');
  check('…pre-filled with examples', await p.evaluate(() => document.querySelectorAll('#distractions-list > *').length >= 3), true);
  // Swipes (js/ui/swipe.js) go through the tour's blockers: the listener is
  // on the document, so only the step that asks for the sidebar may use one.
  const cdp = await context.newCDPSession(p);
  const drawerOpen = () => p.evaluate(() => !!document.querySelector('#main-content.sidebar-open'));
  await p.tap('.tour-next');
  await at('then Today\'s journal', 'Today\'s journal');
  await swipe(cdp, p, [30, 300], [220, 305]);
  check('a swipe on another step doesn\'t open the sidebar', { open: await drawerOpen(), step: await stepTitle() },
    { open: false, step: 'Today\'s journal' });
  await p.tap('.tour-next');
  await at('then Your life areas', 'Your life areas');
  check('…which mentions the swipe on a phone', await p.evaluate(() =>
    document.querySelector('.tour-card-text')?.textContent.includes('swipe right')), true);
  await swipe(cdp, p, [30, 300], [220, 305]); // over the blockers
  await at('swiping the sidebar open moves on, to what a life area is', 'What\'s a life area?');
  const targetIs = (sel) => p.evaluate((q) => !!document.querySelector('.tour-target')?.matches(q), sel);
  await p.touchscreen.tap(380, 400); // the dimmed page to the right of the drawer
  await p.waitForTimeout(400);
  check('…and a tap beside the sidebar doesn\'t close it', await drawerOpen(), true);
  await swipe(cdp, p, [250, 400], [30, 405]);
  check('…nor a swipe left: the tour stays on the step', { open: await drawerOpen(), step: await stepTitle() },
    { open: true, step: 'What\'s a life area?' });
  await cdp.detach();
  // Each part of a focus card, then the resting areas, then + New area,
  // each with its own Next and its own highlight.
  for (const [t, sel] of [
    ['Today\'s time', '.sidebar-cat-focused .sidebar-intention-container'],
    ['The long climb', '.sidebar-cat-focused .sidebar-cat-bar-container:not(.sidebar-intention-container)'],
    ['Watch it grow', '.sidebar-cat-focused .sidebar-cat-chamber'],
    ['Resting today', '.sidebar-cat-card:not(.sidebar-cat-focused)'],
    ['Change of plans', '.sidebar-focus-edit-btn'],
    ['Make it yours', '#add-category-btn'],
    ['Replay any time', '#sidebar-settings-btn'],
  ]) {
    await p.tap('.tour-next');
    await at(`then ${t}`, t);
    if (!/bar-container|intention/.test(sel)) check(`…highlighting ${sel}`, await targetIs(sel), true);
    else check('…the bar and its caption, outlined as one', await p.evaluate((q) => {
      const bar = document.querySelector(`#life-sidebar ${q}`);
      const ring = document.querySelector('.tour-ring');
      const r = ring.getBoundingClientRect();
      const cap = bar.nextElementSibling.getBoundingClientRect();
      return ring.classList.contains('tour-ring-outlined') && r.top <= bar.getBoundingClientRect().top && r.bottom >= cap.bottom;
    }, sel), true);
  }
  check('the plant step shows a real plant', await p.evaluate(() =>
    document.querySelector('#life-sidebar .sidebar-cat-focused .sidebar-cat-chamber')?.textContent.trim()), '🌱');
  check('…and still nothing reaches real storage', await appKeys(p), []);
  await p.tap('.tour-next');
  check('the finish card', await p.evaluate(() => document.querySelector('.tour-welcome-title')?.textContent), 'That\'s the day');
  await p.tap('.tour-welcome .tour-btn-primary');
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(700);
  const store = await p.evaluate(() => JSON.parse(localStorage.getItem('daybyday_store') || '{}'));
  check('finishing lands in an empty app of their own', {
    tour: !!(await p.$('.tour-welcome, .tour-layer')),
    goals: await p.evaluate(() => window.DayByDayApp.getGoals().length),
    entities: Object.keys(store.entities || {}).length,
    hours: (store.categories || []).reduce((t, c) => t + (c.totalHours || 0), 0),
    onboarded: (await appKeys(p)).includes('daybyday_onboarded'),
  }, { tour: false, goals: 0, entities: 0, hours: 0, onboarded: true });
  // They just saw the whole app: no "What's new" for the version they
  // started on (js/core/releases.js).
  check('…with this version\'s notes marked seen, so no "What\'s new" card', {
    seen: await p.evaluate(() => localStorage.getItem('daybyday_last_seen_version')),
    card: !!(await p.$('#whats-new-card')),
  }, { seen: APP_VERSION, card: false });

  // Back to a brand-new visitor, for the reload and skip checks.
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  for (let k = 0; k < 3; k++) await p.tap('.tour-welcome .tour-btn-primary');
  await p.tap('.tour-next');
  await p.tap('.tour-next');
  await p.tap('.day-modal-actions .btn-primary');
  await p.waitForTimeout(300);
  await p.fill('#goal-input', 'Typed in the tour');
  await p.press('#goal-input', 'Enter');
  await p.waitForTimeout(300);

  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  check('a reload mid-tour starts the tour again, from the welcome', await p.evaluate(() =>
    !!document.querySelector('.tour-welcome') && !window.DayByDayApp.getGoals().some((g) => g.name === 'Typed in the tour')), true);

  console.log('  — skipping');
  await p.tap('.tour-welcome .tour-btn-quiet');
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(700);
  check('skip lands in an empty app of their own', {
    tour: !!(await p.$('.tour-welcome, .tour-layer')),
    dayModal: !!(await p.$('.day-modal')),
    goals: await p.evaluate(() => window.DayByDayApp.getGoals().length),
  }, { tour: false, dayModal: false, goals: 0 });
  const realStore = await p.evaluate(() => JSON.parse(localStorage.getItem('daybyday_store') || '{}'));
  check('real storage holds the marker and an empty store, no examples', {
    onboarded: (await appKeys(p)).includes('daybyday_onboarded'),
    entities: Object.keys(realStore.entities || {}).length,
    backlog: (realStore.backlogIds || []).length,
    hours: (realStore.categories || []).reduce((t, c) => t + (c.totalHours || 0), 0),
  }, { onboarded: true, entities: 0, backlog: 0, hours: 0 });
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(500);
  check('…and the tour never comes back', !!(await p.$('.tour-welcome, .tour-layer')), false);
  check('a skipped tour also marks the notes seen', {
    seen: await p.evaluate(() => localStorage.getItem('daybyday_last_seen_version')),
    card: !!(await p.$('#whats-new-card')),
  }, { seen: APP_VERSION, card: false });
  check('no page errors', errors, []);
  await context.close();

  console.log('  — a brand-new visitor (desktop)');
  {
    const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const d = await dctx.newPage();
    const derr = [];
    d.on('pageerror', (e) => derr.push(e.message));
    await d.goto(url, { waitUntil: 'networkidle' });
    await d.waitForTimeout(600);
    for (let k = 0; k < 3; k++) await d.click('.tour-welcome .tour-btn-primary');
    const seen = [];
    const facts = {};
    const titleOf = () => d.evaluate(() => document.querySelector('.tour-card-title')?.textContent);
    // Walks the whole tour the way a mouse user would.
    for (let guard = 0; guard < 45; guard++) {
      let t = await titleOf();
      for (let k = 0; k < 25 && t === seen[seen.length - 1]; k++) { await d.waitForTimeout(150); t = await titleOf(); }
      if (!t) break;
      await d.waitForTimeout(900); // the smooth scroll to the target
      seen.push(t);
      const has = async (q) => !!(await d.$(q));
      const targetIs = (q) => d.evaluate((x) => !!document.querySelector('.tour-target')?.matches(x), q);
      if (t === 'A few examples') facts.floats = await d.evaluate(() => {
        const c = document.querySelector('.tour-card');
        const r = document.querySelector('.tour-ring').getBoundingClientRect();
        const cr = c.getBoundingClientRect();
        // Gap between the card and the highlight, on whichever side it sits.
        const gapX = Math.max(0, cr.left - r.right, r.left - cr.right);
        const gapY = Math.max(0, cr.top - r.bottom, r.top - cr.bottom);
        return c.classList.contains('tour-card-float') && Math.max(gapX, gapY) <= 30;
      });
      if (t === 'Start the day') await d.click('.day-modal-actions .btn-primary');
      else if (t === 'Add a task') {
        facts.click = await d.evaluate(() => document.querySelector('.tour-card-text').textContent);
        await d.click('#add-goal-btn');
      }
      else if (t === 'Name it') { await d.fill('.quick-add-input', 'Desk task'); await d.click('.tour-next'); }
      else if (t === 'Its life area') await d.click('.task-modal-cat-chip >> nth=1');
      else if (t === 'Add it' && await has('.quick-add-modal')) await d.click('.quick-add-modal .cat-modal-actions .btn-primary');
      else if (t === 'Plans change') {
        // A real mouse drag: press the handle, move below the next row, let go.
        facts.hint = await d.evaluate(() => getComputedStyle(document.querySelector('.tour-motion')).display);
        facts.straightDown = await d.evaluate(() => {
          const m = document.querySelector('.tour-motion');
          return m.style.getPropertyValue('--dx') === '0px' && parseFloat(m.style.getPropertyValue('--dy')) > 0;
        });
        facts.pathClear = await d.evaluate(() => {
          const a = document.querySelector('.tour-card').getBoundingClientRect();
          const b = document.querySelector('#goals-section').getBoundingClientRect();
          return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;
        });
        const first = await d.evaluate(() => window.DayByDayApp.getGoals()[0].name);
        const h = await d.locator('#goals-section .task-item .task-drag-handle').first().boundingBox();
        const row2 = await d.locator('#goals-section .task-item').nth(1).boundingBox();
        await d.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
        await d.mouse.down();
        for (let k = 1; k <= 12; k++) await d.mouse.move(h.x + h.width / 2, h.y + h.height / 2 + ((row2.y + row2.height * 0.8 - h.y) * k) / 12);
        await d.mouse.up();
        await d.waitForTimeout(500);
        facts.dragged = (await d.evaluate(() => window.DayByDayApp.getGoals()[0].name)) !== first;
      }
      else if (t === 'Quick actions') { facts.row = await targetIs('#goals-section .task-item'); await d.click('.tour-next'); }
      else if (t === 'Log your time') { facts.circle = await targetIs('.task-focus-btn'); await d.click('.tour-target'); }
      else if (t === 'Pick a duration') {
        // The card sits beside the window, never over its controls.
        facts.clearOfWindow = await d.evaluate(() => {
          const a = document.querySelector('.tour-card').getBoundingClientRect();
          const b = document.querySelector('.focus-modal').getBoundingClientRect();
          return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;
        });
        await d.click('.focus-modal .time-ring-chip[title="Add 15m"]');
      }
      else if (t === 'Add it') await d.click('.focus-modal .focus-add-time-btn');
      else if (t === 'Progress') {
        // Hovering the slider used to jitter: the row's 1px hover lift put
        // the pointer on a blocker. Sample what's under a resting pointer.
        const sb = await d.locator('#goals-section .progress-slider').first().boundingBox();
        await d.mouse.move(sb.x + 2, sb.y + sb.height / 2);
        const under = [];
        for (let k = 0; k < 6; k++) {
          await d.waitForTimeout(150);
          under.push(await d.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [sb.x + 2, sb.y + sb.height / 2]));
        }
        facts.steadyHover = under.every((c) => c === under[0]) && !/tour-blocker/.test(under[0]);
        await d.evaluate(() => { const sl = document.querySelector('#goals-section .progress-slider'); sl.value = 100; sl.dispatchEvent(new Event('input', { bubbles: true })); });
      }
      else if (t === 'Done today') await d.click('#done-section .btn-uncomplete');
      else if (t === 'Your life areas') {
        facts.foldedForUser = await d.evaluate(() => !document.querySelector('#main-content.sidebar-open'));
        await d.click('#sidebar-expand-btn');
      }
      else if (t === 'Replay any time') { facts.gear = await targetIs('#settings-btn'); await d.click('.tour-next'); }
      else await d.click('.tour-next');
    }
    check('desktop: no ⋯ steps, desktop steps instead', {
      menu: seen.includes('More options'), floats: facts.floats, row: facts.row, circle: facts.circle,
    }, { menu: false, floats: true, row: true, circle: true });
    check('desktop: reorder is a real drag, with a hint, and the card off the drag path',
      { hint: facts.hint, straightDown: facts.straightDown, dragged: facts.dragged, pathClear: facts.pathClear },
      { hint: 'block', straightDown: true, dragged: true, pathClear: true });
    check('desktop: the card stays clear of the time-chip window', facts.clearOfWindow, true);
    check('desktop: hovering the slider is steady (no jitter)', facts.steadyHover, true);
    check('desktop: the sidebar is folded so the user opens it', facts.foldedForUser, true);
    check('desktop: ends on Replay any time, at the rail gear', [seen[seen.length - 1], facts.gear], ['Replay any time', true]);
    check('desktop: the finish card mentions Settings', await d.evaluate(() =>
      /Settings/.test(document.querySelector('.tour-welcome-text')?.textContent || '')), true);
    check('desktop: "tap" reads "click"', facts.click, 'Click + to add one of your own.');
    await d.click('.tour-welcome .tour-btn-primary');
    await d.waitForLoadState('networkidle');
    await d.waitForTimeout(700);
    check('desktop: finishing lands in an empty app', await d.evaluate(() => window.DayByDayApp.getGoals().length), 0);
    check('desktop: no page errors', derr, []);
    await dctx.close();
  }

  console.log('  — an existing user');
  const ctx2 = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  const q = await ctx2.newPage();
  await q.goto(url, { waitUntil: 'networkidle' });
  const today = await q.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await q.evaluate((t) => {
    localStorage.setItem('daybyday_data', JSON.stringify({ date: t, goals: [{ name: 'Mine', hours: 0, progress: 0, category: 'career' }],
      distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [] }));
  }, today);
  await q.reload({ waitUntil: 'networkidle' });
  await q.waitForTimeout(500);
  check('someone with data never gets the tour', {
    modal: !!(await q.$('.day-modal')),
    goals: await q.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name)),
  }, { modal: false, goals: ['Mine'] });
  check('their data is saved for real', (await appKeys(q)).includes('daybyday_store'), true);

  console.log('  — replaying the tour (Settings)');
  const realBefore = await q.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await q.click('#settings-btn');
  await q.waitForTimeout(300);
  await q.click('.settings-replay-tour');
  await q.waitForLoadState('networkidle');
  await q.waitForTimeout(700);
  check('Replay reloads into the welcome', await q.evaluate(() =>
    document.querySelector('.tour-welcome-title')?.textContent), 'Welcome to Day by Day');
  check('…on the example data, not theirs', await q.evaluate(() =>
    window.DayByDayApp.getGoals().some((g) => g.name === 'Mine')), false);
  // Do real things inside the replay: start the day, add a task.
  for (let k = 0; k < 3; k++) await q.click('.tour-welcome .tour-btn-primary');
  await q.click('.tour-next');
  await q.click('.tour-next');
  await q.click('.day-modal-actions .btn-primary');
  await q.waitForTimeout(400);
  await q.evaluate(() => { const i = document.querySelector('#goal-input'); i.value = 'Replay task'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
  await q.waitForTimeout(300);
  check('…where their real storage is untouched, even mid-tour', await q.evaluate(() =>
    JSON.stringify(Object.entries(localStorage).sort())), realBefore);
  await q.click('.tour-skip');
  await q.waitForLoadState('networkidle');
  await q.waitForTimeout(700);
  check('leaving the replay returns to the plain address and their own day', {
    search: await q.evaluate(() => location.search),
    tour: !!(await q.$('.tour-welcome, .tour-layer')),
    goals: await q.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name)),
  }, { search: '', tour: false, goals: ['Mine'] });
  const realAfter = await q.evaluate(() => JSON.parse(localStorage.getItem('daybyday_store')));
  const before = JSON.parse(Object.fromEntries(JSON.parse(realBefore)).daybyday_store);
  check('…with their store exactly as before', JSON.stringify(realAfter.entities), JSON.stringify(before.entities));
  await ctx2.close();
});
