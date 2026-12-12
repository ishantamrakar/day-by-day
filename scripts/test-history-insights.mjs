// Day insights (H7): strong stretches of focus, and days that did what they
// set out to.
//
// Why this exists: both are encouragement, so both must be earned and never
// turn into a score. A strong stretch must need a real hour of focus (not a
// long half-focused session, not two tabs counting one minute twice, not a
// guessed or auto-closed session). A day counts at two-thirds of its
// intentions; a day with none is neutral; a day that didn't count gets no
// mark at all. The archive must keep each day's intentions (until 2026-12-11
// they were dropped at midnight, so no past day could count).
//
// The rules are checked directly, then the page on Thursday 10 December 2026.
import { runSuite, booted, addGoal, startFocusSession } from './harness.mjs';
import { strongStretches } from '../js/core/insights.js';
import { dayIntentionsOutcome } from '../js/core/intentions.js';
import { dayRecord, weekRecord } from '../js/core/history.js';

const at = (hm) => new Date(`2026-12-10T${hm}:00`).getTime();
const ses = (hm, mins, focusPct, extra = {}) => ({
  start: at(hm), end: at(hm) + mins * 60000, approximate: false,
  session: { focusPct, totalMins: mins, ...extra },
});
const span = (st) => st.map((x) => [new Date(x.start).toTimeString().slice(0, 5), new Date(x.end).toTimeString().slice(0, 5), x.focusedMins]);

await runSuite('Day insights: the rules', 8336, async ({ check }) => {
  check('an hour and ten minutes at 90%: one strong stretch, the session\'s own times', span(strongStretches([ses('09:00', 70, 90)])), [['09:00', '10:10', 63]]);
  check('55 minutes fully focused counts: the hour holding it has 55 focused', span(strongStretches([ses('09:00', 55, 100)])), [['09:00', '09:55', 55]]);
  check('a stretch starts and ends in focus, not in the idle minutes its hour reaches into',
    span(strongStretches([ses('08:40', 15, 0), ses('09:00', 55, 100)])), [['09:00', '09:55', 55]]);
  check('a long session at 80% never reaches 50 in any hour', strongStretches([ses('09:00', 150, 80)]), []);
  check('two sessions close together make one stretch across the break',
    span(strongStretches([ses('09:00', 30, 100), ses('09:35', 30, 100)])), [['09:00', '10:05', 60]]);
  check('…but not with hours between them', strongStretches([ses('09:00', 30, 100), ses('12:00', 30, 100)]), []);
  check('two sessions at once (two tabs) can\'t count a minute twice', strongStretches([ses('09:00', 40, 100), ses('09:00', 40, 100)]), []);
  check('left out: approximate, closed automatically, no focus % given', [
    strongStretches([{ ...ses('09:00', 70, 100), approximate: true }]),
    strongStretches([ses('09:00', 70, 100, { unattended: true })]),
    strongStretches([ses('09:00', 70, undefined)]),
  ], [[], [], []]);

  check('no intentions: neutral, neither counted nor missed', [dayIntentionsOutcome({}, { a: 5 }), dayIntentionsOutcome(undefined, {})], [null, null]);
  check('one or two set: all of them', [
    dayIntentionsOutcome({ a: 1 }, { a: 1 }).counted, dayIntentionsOutcome({ a: 1, b: 1 }, { a: 1 }).counted, dayIntentionsOutcome({ a: 1, b: 1 }, { a: 2, b: 1 }).counted,
  ], [true, false, true]);
  check('three set: two of them is enough, one isn\'t', [
    dayIntentionsOutcome({ a: 1, b: 1, c: 1 }, { a: 1, b: 1 }), dayIntentionsOutcome({ a: 1, b: 1, c: 1 }, { a: 1 }).counted,
  ], [{ set: 3, met: 2, counted: true }, false]);
  check('hours add as hundredths: 0.1 + 0.2 meets 0.3', dayIntentionsOutcome({ a: 0.3 }, { a: 0.1 + 0.2 }).counted, true);

  // A day record reads the intentions and measures them against its
  // corrected task and quick-win hours, not its distractions.
  const history = [
    { date: '2026-12-08', focusIntentions: { career: 2 }, goals: [{ name: 'Essay', category: 'career', hours: 1.5 }], distractions: [{ name: 'News', category: 'career', hours: 1 }] },
    { date: '2026-12-09', focusIntentions: { career: 2 }, goals: [{ name: 'Essay', category: 'career', hours: 1.5 }] },
  ];
  const ledger = [{ day: '2026-12-09', source: 'correction', kind: 'task', entity: null, name: 'Essay', delta100: 50 }];
  check('distraction time doesn\'t meet an intention; a correction can', [
    dayRecord('2026-12-08', { history, ledger }).intentions.counted, dayRecord('2026-12-09', { history, ledger }).intentions.counted,
  ], [false, true]);
  check('a week counts only the days that did', weekRecord('2026-12-07', { history, ledger }).countedDays, 1);
});

await runSuite('Day insights: the page', 8337, async ({ page, check }) => {
  await page.clock.install({ time: new Date('2026-12-10T08:00:00').getTime() });
  await page.evaluate(({ strongStart }) => {
    localStorage.clear();
    localStorage.setItem('daybyday_sidebar', 'collapsed');
    const day = (date, x) => ({ date, goals: [], quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [], ...x });
    localStorage.setItem('daybyday_history', JSON.stringify([
      day('2026-12-07', { goals: [{ name: 'Report', category: 'career', hours: 1, progress: 100 }] }), // no intentions: neutral
      day('2026-12-08', {
        focusIntentions: { career: 1, fitness: 1 },
        goals: [{ name: 'Report', category: 'career', hours: 1.25, progress: 100 }],
        quickDone: [{ name: 'Run', category: 'fitness', hours: 1 }],
        focusSessions: [{ id: 's1', goalName: 'Report', category: 'career', startedAt: strongStart, timestamp: strongStart + 70 * 60000, totalMins: 70, focusPct: 90 }],
      }),
    ]));
    // Yesterday's day, still open: booting today archives it.
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: '2026-12-09', focusIntentions: { career: 2 }, goals: [], distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }));
  }, { strongStart: new Date('2026-12-08T09:00:00').getTime() });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  check('midnight archives the day with its intentions (dropped until 2026-12-11)', await page.evaluate(() =>
    JSON.parse(localStorage.getItem('daybyday_history')).find((d) => d.date === '2026-12-09')?.focusIntentions), { career: 2 });
  // Give that Wednesday 1h of its 2h intention (set, not met), and start today clean.
  await page.evaluate(() => {
    const h = JSON.parse(localStorage.getItem('daybyday_history')).filter((d) => d.date !== '2026-12-09');
    h.push({ date: '2026-12-09', focusIntentions: { career: 2 }, goals: [{ name: 'Report', category: 'career', hours: 1 }], quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [] });
    localStorage.setItem('daybyday_history', JSON.stringify(h));
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: '2026-12-10', goals: [], distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);

  check('This Week: a dot only under the day that did what it set out to', await page.evaluate(() =>
    [...document.querySelectorAll('.week-card-day.met')].map((d) => d.dataset.date)), ['2026-12-08']);

  // History → Day, Tuesday.
  await page.click('.dock-rail [data-view-link="history"]');
  await page.waitForSelector('.history-day');
  const insights = () => page.evaluate(() => [...document.querySelectorAll('.history-day-insight')].map((p) => p.textContent));
  await page.fill('.history-day-pick', '2026-12-08');
  await page.dispatchEvent('.history-day-pick', 'change');
  await page.waitForFunction(() => document.querySelector('.history-day-title')?.textContent.includes('December 8'));
  check('Day: the strong stretch and the day that counted, said plainly', await insights(), [
    'A strong stretch: 9:00 AM–10:10 AM, 1h 3m of it focused.', 'You did what you set out to: 2 of 2 intentions met.',
  ]);
  check('…and the stretch shown on the timeline', await page.locator('.history-strong-band').count(), 1);
  await page.click('.history-day [data-step="next"]');
  await page.waitForFunction(() => document.querySelector('.history-day-title')?.textContent.includes('December 9'));
  check('a day that fell short of its intentions gets no line at all', await insights(), []);

  await page.click('#history-tab-week');
  check('Week: how many days did, never "of how many"', await page.evaluate(() =>
    document.querySelector('.history-week .history-day-counted')?.textContent), 'You did what you set out to on 1 day.');
  await page.click('#history-tab-month');
  check('Month: the same dot, and the count', await page.evaluate(() => [
    [...document.querySelectorAll('.history-month-day.met')].map((d) => d.dataset.date), document.querySelector('.history-month .history-day-counted')?.textContent,
  ]), [['2026-12-08'], 'You did what you set out to on 1 day.']);

  // A focus session today: a short one says nothing, a strong one says so once.
  await page.click('.dock-rail [data-view-link="today"]');
  await addGoal(page, 'Write the essay');
  const focusFor = async (mins, pct) => {
    await page.click('#goals-list .task-focus-btn');
    await startFocusSession(page);
    await page.clock.fastForward(mins * 60000);
    await page.click('.focus-done-btn');
    await page.waitForSelector('.focus-pct-slider');
    await page.evaluate((v) => {
      const s = document.querySelector('.focus-pct-slider');
      s.value = String(v);
      s.dispatchEvent(new Event('input', { bubbles: true }));
    }, pct);
    await page.click('.focus-exit-actions .focus-entry-start');
    await page.waitForSelector('.focus-modal-overlay', { state: 'detached' });
  };
  await focusFor(20, 100);
  check('a short session: no note', await page.locator('.note-toast').count(), 0);
  await page.clock.fastForward(3 * 3600e3);
  await focusFor(55, 100);
  check('55 minutes fully focused: a quiet note naming the stretch', await page.evaluate(() =>
    /^✦ A strong stretch of focus: \d{1,2}:\d{2} [AP]M–\d{1,2}:\d{2} [AP]M$/.test(document.querySelector('.note-toast')?.textContent || '')), true);
});
