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
import { runSuite } from './harness.mjs';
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

  check('the welcome comes first', await p.evaluate(() => document.querySelector('.tour-welcome-title')?.textContent), 'Welcome to Day by Day');

  // Through the welcome (3 cards) into the guided steps.
  for (let k = 0; k < 3; k++) await p.tap('.tour-welcome .tour-btn-primary');
  const stepTitle = () => p.evaluate(() => document.querySelector('.tour-card-title')?.textContent);
  check('step 1 points at the focus areas', await stepTitle(), 'Once a day');
  await p.tap('.tour-next');
  check('step 2: the hour steppers', await stepTitle(), 'A rough intention');
  await p.tap('.day-modal .intention-step >> nth=1'); // a + : advances by itself
  await p.waitForTimeout(400);
  check('…a tap on + moves on by itself', await stepTitle(), 'Start the day');
  await p.tap('.day-modal-actions .btn-primary');
  await p.waitForTimeout(400);
  check('…and so does starting the day', await stepTitle(), 'Your Top 5');
  await p.tap('#add-goal-btn');
  await p.fill('.quick-add-modal input[type=text]', 'Typed in the tour');
  await p.press('.quick-add-modal input[type=text]', 'Enter');
  await p.waitForTimeout(500);
  const goals = await p.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name));
  check('adding a task fills Top 5 with examples, the user\'s own first', [goals[0], goals.length], ['Typed in the tour', 5]);
  check('…and still nothing reaches real storage', await appKeys(p), []);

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
  check('no page errors', errors, []);
  await context.close();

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
  await ctx2.close();
});
