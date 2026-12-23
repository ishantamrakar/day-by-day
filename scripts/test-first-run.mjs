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
//
// No fixed waits (2026-12: a tap lost on CI, three runs in a row, never
// locally). The tour publishes where it is on <html> (js/ui/tour.js:
// data-tour-seq, data-tour-ready) and every step is reached by waiting for
// that state. Pages run with reduced motion, which the tour and the drawer
// honour, so nothing is mid-scroll or mid-slide when a test taps.
import { runSuite, swipe, newContext, booted, reloadedBy, settled } from './harness.mjs';
import { APP_VERSION } from '../js/core/releases.js';
import { devices } from 'playwright';

const appKeys = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('daybyday_')).sort());
const STILL = { reducedMotion: 'reduce' };

// Waiting on the tour's own state.
function tourOn(p) {
  const title = () => p.evaluate(() => document.querySelector('.tour-card-title')?.textContent);
  const text = () => p.evaluate(() => document.querySelector('.tour-card-text')?.textContent);
  return {
    title,
    // The step titled `t`, judged by a tick, its target still. Gives back the
    // title on screen: if `t` never comes, the check shows what came instead.
    async reach(t) {
      await p.waitForFunction((want) => document.documentElement.dataset.tourReady === '1'
        && document.querySelector('.tour-card-title')?.textContent === want, t, { timeout: 10000 }).catch(() => {});
      return title();
    },
    text,
    // The card saying `t`, judged, its target still: the parts of a
    // several-tap step (the + then the task window) share one title.
    async say(t) {
      await p.waitForFunction((want) => document.documentElement.dataset.tourReady === '1'
        && document.querySelector('.tour-card-text')?.textContent === want, t, { timeout: 10000 }).catch(() => {});
      return text();
    },
    // A full tick has judged the step since now: how a check knows a tap did
    // NOT move the tour on (rather than not yet).
    async judged() {
      await p.evaluate(() => { delete document.documentElement.dataset.tourReady; });
      await p.waitForFunction(() => document.documentElement.dataset.tourReady === '1' || !document.querySelector('.tour-layer'));
    },
  };
}

await runSuite('First run: the tour sandbox', 8319, async ({ page, check }) => {
  const url = page.url();
  const browser = page.context().browser();

  console.log('  — a brand-new visitor (phone)');
  const context = await newContext(browser, { ...devices['iPhone 13'], ...STILL });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url);
  await booted(p);
  check('the day modal opens, on the example yesterday', await p.evaluate(() =>
    !!document.querySelector('.day-modal') && document.body.textContent.includes('Draft the project proposal')), true);
  check('nothing is written to real storage', await appKeys(p), []);
  check('no "What\'s new" card on the tour\'s example data', !!(await p.$('#whats-new-card')), false);

  check('the welcome comes first', await p.evaluate(() => document.querySelector('.tour-welcome-title')?.textContent), 'Welcome to Day by Day');

  // One welcome card, then the guided steps.
  // Taps go through locator.tap(), which waits until the element is the one
  // a finger there would hit: never a tap on something still covered.
  const tap = (sel) => p.locator(sel).first().tap();
  check('…one card, so no dots', !!(await p.$('.tour-welcome .tour-dots')), false);
  await tap('.tour-welcome .tour-btn-primary');
  const tour = tourOn(p);
  const stepTitle = tour.title;
  const cardText = tour.text;
  // TOUR_SHOTS=1 saves a phone screenshot of every step (test-results/tour/).
  let shotN = 0;
  const shot = async () => {
    if (!process.env.TOUR_SHOTS) return;
    await settled(p);
    await p.screenshot({ path: `test-results/tour/${String(++shotN).padStart(2, '0')}.png` });
  };
  const at = async (label, title) => { check(label, await tour.reach(title), title); await shot(); };
  // A step that takes several taps keeps its title; its text follows the screen.
  const says = async (label, text) => { check(label, await tour.say(text), text); await shot(); };
  const targetIs = (sel) => p.evaluate((q) => !!document.querySelector('.tour-target')?.matches(q), sel);
  await at('step: start the day', 'Start the day');
  await tap('.day-modal-actions .btn-primary');
  await at('starting the day moves on by itself, to Top 5', 'Your Top 5');
  // A phone adds through the dock's + and its sheet (no add row on the card,
  // 2026-12-12).
  check('…pointing at the dock\'s +, the card has no add row', await p.evaluate(() => [
    document.querySelector('.tour-ring').getBoundingClientRect().top > document.querySelector('#dock-bar').getBoundingClientRect().top - 40,
    !!document.querySelector('#add-goal-btn').getClientRects().length,
  ]), [true, false]);
  // Swipes (js/ui/swipe.js) go through the tour's blockers: the listener is
  // on the document, so only the step that asks for the sidebar may use one.
  const cdp = await context.newCDPSession(p);
  const drawerOpen = () => p.evaluate(() => !!document.querySelector('#main-content.sidebar-open'));
  await swipe(cdp, p, [30, 300], [220, 305]);
  await tour.judged();
  check('a swipe on another step doesn\'t open the sidebar', { open: await drawerOpen(), step: await stepTitle() },
    { open: false, step: 'Your Top 5' });
  await tap('#dock-bar .dock-bar-add');
  await says('the sheet opens: the same step points at Task', 'Tap Task.');
  await tap('.add-sheet-item--task');
  await says('then the task window, at its name field', 'Name one thing that matters today.');
  check('…highlighted alone', await targetIs('.quick-add-input'), true);
  const nameIt = async () => {
    await tap('.quick-add-input');
    await p.keyboard.type('Typed in the tour');
    // The keyboard is up, so the blockers stand aside: a chip takes the tap
    // (and puts the keyboard away).
    await p.locator('.task-modal-cat-chip').nth(1).tap();
  };
  await nameIt();
  await says('once named, the life areas down to Add', 'Pick its life area, then add it.');
  check('…outlined as one area, Add inside it', await p.evaluate(() => {
    const ring = document.querySelector('.tour-ring');
    const r = ring.getBoundingClientRect();
    const add = document.querySelector('.quick-add-modal .cat-modal-actions .btn-primary').getBoundingClientRect();
    const areas = document.querySelector('.quick-add-modal .task-modal-cat-section').getBoundingClientRect();
    return ring.classList.contains('tour-ring-outlined') && r.top <= areas.top && r.bottom >= add.bottom;
  }), true);
  await tap('.quick-add-modal .cat-modal-actions .btn:not(.btn-primary)');
  await says('cancelling halfway goes back to the +', 'Five things at most: what matters today. Tap + to add one.');
  check('…still the same step', await stepTitle(), 'Your Top 5');
  await tap('#dock-bar .dock-bar-add');
  await tap('.add-sheet-item--task');
  await tour.say('Name one thing that matters today.');
  await nameIt();
  await tour.say('Pick its life area, then add it.');
  await tap('.quick-add-modal .cat-modal-actions .btn-primary');
  await at('adding it moves on, to logging time', 'Log your time');
  const goals = await p.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name));
  check('Top 5 gets examples, the user\'s own first, up to full', [goals[0], goals.length], ['Typed in the tour', 5]);
  check('…pointing at a task\'s ⋯', await targetIs('#goals-section .row-menu-btn'), true);
  check('the highlight is rigid: scrolling moves it with its target, in the same frame', await p.evaluate(() => {
    const gap = () => {
      const t = document.querySelector('.tour-target').getBoundingClientRect();
      const r = document.querySelector('.tour-ring').getBoundingClientRect();
      return Math.round(t.top - r.top);
    };
    const before = gap();
    const y = window.scrollY;
    window.scrollBy(0, 120); // no await: nothing in the tour can run in between
    return [before, gap(), window.scrollY !== y];
  }), [6, 6, true]);
  const action = (label) => `.row-menu-sheet .row-menu-action:text-is("${label}")`;
  await tap('#goals-section .row-menu-btn');
  await says('opening ⋯ points at Focus / Add time', 'Tap Focus / Add time.');
  // A raw finger at the centre of Move down, which the tour covers: what's
  // under test is that the tap lands on a blocker and does nothing
  // (locator.tap() would wait for Move down to be hittable).
  const order = () => p.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name).join());
  const orderBefore = await order();
  const downBox = await p.locator(action('Move down')).boundingBox();
  await p.touchscreen.tap(downBox.x + downBox.width / 2, downBox.y + downBox.height / 2);
  await tour.judged();
  check('only the highlighted action takes a tap (Move down does nothing)', {
    moved: (await order()) !== orderBefore, menuOpen: !!(await p.$('.row-menu-sheet')), text: await cardText(),
  }, { moved: false, menuOpen: true, text: 'Tap Focus / Add time.' });
  await tap(action('Focus / Add time'));
  await says('the time window opens: pick some time', 'Tap 15m, or turn the ring, for time you\'ve spent.');
  // The window slides in: measure once it has, and the tour has caught up
  // (measured too early on a busy machine, this failed now and then).
  await settled(p);
  await tour.judged();
  check('…the ring and every chip highlighted, Focus Mode outside it', await p.evaluate(() => {
    const r = document.querySelector('.tour-ring').getBoundingClientRect();
    const chips = document.querySelector('.focus-modal .time-ring-chips').getBoundingClientRect();
    const ring = document.querySelector('.focus-modal .time-ring').getBoundingClientRect();
    const focusMode = document.querySelector('.focus-modal .focus-enter-btn').getBoundingClientRect();
    return [r.left <= chips.left && r.right >= chips.right && r.top <= ring.top && r.bottom >= chips.bottom,
      r.bottom <= focusMode.top];
  }), [true, true]);
  await tap('.focus-modal .time-ring-chip[title="Add 15m"]');
  await says('a chip moves the highlight to Add', 'Now add it to the task.');
  check('…on the Add button', await targetIs('.focus-add-time-btn'), true);
  await tap('.focus-modal .focus-add-time-btn');
  await at('adding the time moves on', 'Your life areas');
  check('…and logged 15 minutes', await p.evaluate(() => window.DayByDayApp.getGoals().reduce((t, g) => t + (g.hours || 0), 0)), 0.25 + 0.75);
  check('…which mentions the swipe on a phone, with no Next yet', {
    swipe: (await cardText()).includes('swipe right'),
    next: await p.evaluate(() => !document.querySelector('.tour-next').hidden),
  }, { swipe: true, next: false });
  check('…at the dock\'s Areas', await targetIs('#dock-areas-btn'), true);
  await swipe(cdp, p, [30, 300], [220, 305]); // over the blockers
  await says('swiping the sidebar open moves the highlight to a focus area', 'Each plant grows a stage for every 24 hours you invest in its area.');
  check('…its whole card, with Next', {
    card: await targetIs('#life-sidebar .sidebar-cat-focused'),
    next: await p.evaluate(() => !document.querySelector('.tour-next').hidden),
  }, { card: true, next: true });
  await p.touchscreen.tap(380, 400); // the dimmed page to the right of the drawer
  await tour.judged();
  check('…and a tap beside the sidebar doesn\'t close it', await drawerOpen(), true);
  // The finger holds still before it lifts. A quick flick leaves Chromium
  // with a fling running (here on the drawer, whatever scrolls), and on
  // Linux the next tap only stops that fling: no click. That swallowed the
  // Next tap below on every CI run (2026-12, #33/#34), never on a Mac. What's
  // under test is that the tour refuses the swipe, not the flick.
  await swipe(cdp, p, [250, 400], [30, 405], { holdMs: 150 });
  await tour.judged();
  check('…nor a swipe left: the tour stays on the step', { open: await drawerOpen(), step: await stepTitle() },
    { open: true, step: 'Your life areas' });
  await cdp.detach();
  check('the plant step shows a real plant (a seedling, not the seed)', await p.evaluate(() =>
    document.querySelector('#life-sidebar .sidebar-cat-focused .sidebar-cat-chamber .area-icon use')?.getAttribute('href')), 'icons.svg#plant-duotone');
  check('…and still nothing reaches real storage', await appKeys(p), []);
  await tap('.tour-next');
  await p.waitForSelector('.tour-welcome-title');
  check('the finish card', await p.evaluate(() => document.querySelector('.tour-welcome-title')?.textContent), 'That\'s the day');
  await reloadedBy(p, () => tap('.tour-welcome .tour-btn-primary'));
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
  await p.reload();
  await booted(p);
  await tap('.tour-welcome .tour-btn-primary');
  await tap('.day-modal-actions .btn-primary');
  await tour.reach('Your Top 5');
  await tap('#dock-bar .dock-bar-add');
  await tap('.add-sheet-item--task');
  await tour.say('Name one thing that matters today.');
  await p.fill('.quick-add-modal .quick-add-input', 'Typed in the tour');
  // Add is pressed in the page, because the tour's blockers take every tap
  // outside the step's target.
  await p.evaluate(() => document.querySelector('.quick-add-modal .cat-modal-actions .btn-primary').click());
  await p.waitForFunction(() => window.DayByDayApp.getGoals().some((g) => g.name === 'Typed in the tour'));

  await p.reload();
  await booted(p);
  check('a reload mid-tour starts the tour again, from the welcome', await p.evaluate(() =>
    !!document.querySelector('.tour-welcome') && !window.DayByDayApp.getGoals().some((g) => g.name === 'Typed in the tour')), true);

  console.log('  — skipping');
  await reloadedBy(p, () => tap('.tour-welcome .tour-btn-quiet'));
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
  await p.reload();
  await booted(p);
  check('…and the tour never comes back', !!(await p.$('.tour-welcome, .tour-layer')), false);
  check('a skipped tour also marks the notes seen', {
    seen: await p.evaluate(() => localStorage.getItem('daybyday_last_seen_version')),
    card: !!(await p.$('#whats-new-card')),
  }, { seen: APP_VERSION, card: false });
  check('no page errors', errors, []);
  await context.close();

  console.log('  — a brand-new visitor (desktop)');
  {
    const dctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, ...STILL });
    const d = await dctx.newPage();
    const derr = [];
    d.on('pageerror', (e) => derr.push(e.message));
    await d.goto(url);
    await booted(d);
    await d.click('.tour-welcome .tour-btn-primary');
    const dtour = tourOn(d);
    const targetIs = (q) => d.evaluate((x) => !!document.querySelector('.tour-target')?.matches(x), q);
    check('desktop: start the day', await dtour.reach('Start the day'), 'Start the day');
    await d.click('.day-modal-actions .btn-primary');
    check('desktop: then Top 5, at the card\'s own +', [await dtour.reach('Your Top 5'), await targetIs('#add-goal-btn')], ['Your Top 5', true]);
    check('desktop: the card floats beside the highlight', await d.evaluate(() => {
      const c = document.querySelector('.tour-card');
      const r = document.querySelector('.tour-ring').getBoundingClientRect();
      const cr = c.getBoundingClientRect();
      // Gap between the card and the highlight, on whichever side it sits.
      const gapX = Math.max(0, cr.left - r.right, r.left - cr.right);
      const gapY = Math.max(0, cr.top - r.bottom, r.top - cr.bottom);
      return c.classList.contains('tour-card-float') && Math.max(gapX, gapY) <= 30;
    }), true);
    check('desktop: "tap" reads "click"', await dtour.text(), 'Five things at most: what matters today. Click + to add one.');
    await d.click('#add-goal-btn');
    await dtour.say('Name one thing that matters today.');
    await d.fill('.quick-add-input', 'Desk task');
    await d.click('.task-modal-cat-chip >> nth=1');
    await d.click('.quick-add-modal .cat-modal-actions .btn-primary');
    check('desktop: then Log your time, at the row\'s round button',
      [await dtour.reach('Log your time'), await targetIs('.task-focus-btn')], ['Log your time', true]);
    // Hovering a highlighted row button used to jitter: the row's 1px hover
    // lift put the pointer on a blocker. Sample what's under a resting
    // pointer, over six engine ticks (the jitter was a loop, tick by tick).
    const fb = await d.locator('#goals-section .task-focus-btn').first().boundingBox();
    // At its very edge, where a hole without the highlight's margin ended.
    const px = [fb.x + 1, fb.y + fb.height / 2];
    await d.mouse.move(...px);
    const under = [];
    for (let k = 0; k < 6; k++) {
      await dtour.judged();
      under.push(await d.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button, .tour-blocker')?.className, px));
    }
    check('desktop: hovering the highlighted button is steady (no jitter)',
      under.every((c) => c === under[0]) && !/tour-blocker/.test(under[0]), true);
    await d.click('#goals-section .task-focus-btn');
    await dtour.say('Click 15m, or turn the ring, for time you\'ve spent.');
    check('desktop: the card stays clear of the time window', await d.evaluate(() => {
      const a = document.querySelector('.tour-card').getBoundingClientRect();
      const b = document.querySelector('.focus-modal').getBoundingClientRect();
      return a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom;
    }), true);
    await d.click('.focus-modal .time-ring-chip[title="Add 15m"]');
    await dtour.say('Now add it to the task.');
    await d.click('.focus-modal .focus-add-time-btn');
    check('desktop: then the life areas, the sidebar already open at a focus area', [
      await dtour.reach('Your life areas'), await targetIs('#life-sidebar .sidebar-cat-focused'),
      await d.evaluate(() => !document.querySelector('.tour-next').hidden),
    ], ['Your life areas', true, true]);
    await d.click('.tour-next');
    await d.waitForSelector('.tour-welcome-title');
    check('desktop: the finish card mentions Settings', await d.evaluate(() =>
      /Settings/.test(document.querySelector('.tour-welcome-text')?.textContent || '')), true);
    await reloadedBy(d, () => d.click('.tour-welcome .tour-btn-primary'));
    check('desktop: finishing lands in an empty app', await d.evaluate(() => window.DayByDayApp.getGoals().length), 0);
    check('desktop: no page errors', derr, []);
    await dctx.close();
  }

  console.log('  — an existing user');
  const ctx2 = await newContext(browser, { viewport: { width: 1400, height: 1000 }, ...STILL });
  const q = await ctx2.newPage();
  await q.goto(url);
  await booted(q);
  const today = await q.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await q.evaluate((t) => {
    localStorage.setItem('daybyday_data', JSON.stringify({ date: t, goals: [{ name: 'Mine', hours: 0, progress: 0, category: 'career' }],
      distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [] }));
  }, today);
  await q.reload();
  await booted(q);
  check('someone with data never gets the tour', {
    modal: !!(await q.$('.day-modal')),
    goals: await q.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name)),
  }, { modal: false, goals: ['Mine'] });
  check('their data is saved for real', (await appKeys(q)).includes('daybyday_store'), true);

  console.log('  — replaying the tour (Settings)');
  const realBefore = await q.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await q.click('#settings-btn');
  await reloadedBy(q, () => q.click('.settings-replay-tour'));
  check('Replay reloads into the welcome', await q.evaluate(() =>
    document.querySelector('.tour-welcome-title')?.textContent), 'Welcome to Day by Day');
  check('…on the example data, not theirs', await q.evaluate(() =>
    window.DayByDayApp.getGoals().some((g) => g.name === 'Mine')), false);
  // Do real things inside the replay: start the day, add a task.
  await q.click('.tour-welcome .tour-btn-primary');
  await q.click('.day-modal-actions .btn-primary');
  await tourOn(q).reach('Your Top 5');
  await q.evaluate(() => { const i = document.querySelector('#goal-input'); i.value = 'Replay task'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); document.querySelector('.quick-add-modal .cat-modal-actions .btn-primary').click(); });
  await q.waitForFunction(() => window.DayByDayApp.getGoals().some((g) => g.name === 'Replay task'));
  check('…where their real storage is untouched, even mid-tour', await q.evaluate(() =>
    JSON.stringify(Object.entries(localStorage).sort())), realBefore);
  await reloadedBy(q, () => q.click('.tour-skip'));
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
