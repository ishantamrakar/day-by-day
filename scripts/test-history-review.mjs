// History: reviewing and correcting a past day's hours (H4b).
//
// Why this exists: the maintainer's rule (2026-12-10) is that no tracked time
// is lost or changed without a record, and that a finished day can be
// corrected but never casually. So: a past day is never edited; a correction
// is an entry in the hours record with a reason, shown before it's saved;
// History and the life area's total then show the corrected time; and a
// session the app closed by itself asks for a look until it gets one.
//
// The rules are checked directly (js/core/history.js), then the page.
import { runSuite, booted, getCategoryHours } from './harness.mjs';
import { dayAdjustments, dayRecord, correctionPlan } from '../js/core/history.js';

await runSuite('History review: the rules', 8330, async ({ check }) => {
  const day = {
    date: '2026-03-04',
    goals: [{ name: 'Essay', category: 'career', hours: 2, progress: 50 }, { name: 'Run', category: 'fitness', hours: 1, progress: 100, ledgerId: 'L1' }],
    quickDone: [], distractions: [], successes: [], failures: [],
    focusSessions: [
      { id: 's1', unattended: true, timestamp: new Date('2026-03-04T20:00:00').getTime(), totalMins: 120, goalName: 'Essay', category: 'career' },
      { id: 's2', unattended: true, timestamp: new Date('2026-03-04T08:00:00').getTime(), totalMins: 60, goalName: 'Run', category: 'fitness' },
    ],
  };
  const ledger = [
    { day: '2026-03-04', source: 'correction', kind: 'task', entity: null, name: 'Essay', delta100: -50, sessionId: 's1' },
    { day: '2026-03-04', source: 'correction', kind: 'task', entity: 'L1', name: 'Run', delta100: 25 },
    { day: '2026-03-04', source: 'review', kind: 'task', name: 'Run', delta100: 0, sessionId: 's2' },
    { day: '2026-03-05', source: 'correction', kind: 'task', entity: null, name: 'Essay', delta100: -100 }, // another day
    { day: '2026-03-04', source: 'timer', kind: 'task', entity: 'L1', name: 'Run', delta100: 100 }, // already in the archive
  ];
  const adj = dayAdjustments(ledger, '2026-03-04');
  check('a day\'s corrections, by item (name for an item without an id) and by session', [adj.byItem, adj.bySession],
    [{ 'task|Essay': -50, L1: 25 }, { s1: -50 }]);
  check('reviewed: the session kept and the session corrected', [...adj.reviewed].sort(), ['s1', 's2']);
  const rec = dayRecord('2026-03-04', { history: [day], ledger });
  check('the day shows the corrected hours, and only those', rec.tasks.map((t) => t.hours), [1.5, 1.25]);
  check('…and its areas add them up', rec.areas, [{ category: 'career', hours: 1.5 }, { category: 'fitness', hours: 1.25 }]);
  check('a corrected session is as long as its corrected time', rec.sessions.map((s) => [s.key, s.minutes, s.endMin - s.startMin]), [['s2', 60, 60], ['s1', 90, 90]]);
  check('nothing left to review', rec.sessions.map((s) => s.needsReview), [false, false]);
  check('without the record, both sessions ask for a look', dayRecord('2026-03-04', { history: [day] }).sessions.map((s) => s.needsReview), [true, true]);
  check('the open day never asks (it\'s edited directly)', dayRecord('2026-03-04', { today: day }).sessions.map((s) => s.needsReview), [false, false]);

  check('a correction worked out before saving', correctionPlan({ current: 2, target: 1.25, areaTotal: 10 }),
    { ok: true, delta100: -75, before: 2, after: 1.25, areaBefore: 10, areaAfter: 9.25 });
  check('raising is allowed (time never logged)', correctionPlan({ current: 0, target: 1, areaTotal: 0 }).delta100, 100);
  check('no more than 24 hours', correctionPlan({ current: 1, target: 24.5, areaTotal: 10 }).ok, false);
  check('no change, nothing to save', correctionPlan({ current: 1, target: 1, areaTotal: 10 }).ok, false);
  check('never below zero for the life area', correctionPlan({ current: 3, target: 0, areaTotal: 2 }).ok, false);
});

await runSuite('History review: the page', 8331, async ({ page, check }) => {
  const now = await page.evaluate(() => { const d = new Date(); d.setHours(15, 0, 0, 0); return d.getTime(); });
  await page.clock.install({ time: now });
  const [y1, today] = await page.evaluate(() => [1, 0].map((n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }));
  await page.evaluate(({ date, today }) => {
    const at = (hh) => new Date(`${date}T${String(hh).padStart(2, '0')}:00:00`).getTime();
    localStorage.clear();
    localStorage.setItem('daybyday_categories', JSON.stringify([
      { id: 'chores', name: 'Chores', emoji: '🧹', color: '#f4a261', totalHours: 10 },
      { id: 'general', name: 'General', emoji: '⚡', color: '#8d99ae', totalHours: 0 },
    ]));
    localStorage.setItem('daybyday_history', JSON.stringify([{
      date,
      // The same task, live today under the same ledgerId (a task shelved to
      // the backlog and brought back keeps it, js/core/backlog.js): a
      // correction to yesterday must not move today's copy.
      goals: [{ name: 'Tax forms', category: 'chores', hours: 3.5, progress: 60, ledgerId: 'LT' }],
      quickDone: [{ name: 'Dishes', category: 'chores', hours: 0.5 }],
      distractions: [], successes: [], failures: [],
      focusSessions: [
        { id: 'auto1', unattended: true, timestamp: at(8), startedAt: at(8), totalMins: 120, goalName: 'Tax forms', category: 'chores', focusPct: 100 },
        { id: 'auto2', unattended: true, timestamp: at(20), startedAt: at(20), totalMins: 90, goalName: 'Tax forms', category: 'chores', focusPct: 100 },
      ],
    }]));
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: today, goals: [{ name: 'Tax forms', category: 'chores', hours: 0, progress: 60, ledgerId: 'LT' }],
      distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }));
  }, { date: y1, today });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  const archived = await page.evaluate(() => localStorage.getItem('daybyday_history'));
  const ledger = () => page.evaluate(() => window.DayByDayApp.getLedger());
  const fresh = async (n) => (await ledger()).slice(n);

  await page.click('.dock-rail [data-view-link="history"]');
  await page.waitForSelector('.history-day');
  check('today: no "Correct hours" (today is edited on the Today page)', await page.isVisible('.history-day-correct-btn'), false);
  await page.click('[data-step="prev"]');

  check('two sessions closed automatically, each asking for a look', await page.evaluate(() =>
    [...document.querySelectorAll('.history-review-item')].map((c) => c.dataset.session)), ['auto1', 'auto2']);
  check('…said kindly', await page.evaluate(() => document.querySelector('.history-review-text').textContent),
    'Tax forms was left running and closed automatically, with 2h counted. Does that look right?');
  check('…led by its area\'s icon (an old emoji area: Chores\' broom)', await page.evaluate(() =>
    document.querySelector('.history-review-text .area-icon use').getAttribute('href')), 'icons.svg#broom-duotone');
  check('…and marked on the timeline', await page.evaluate(() => document.querySelectorAll('.history-session.needs-review').length), 2);

  // "Looks right": kept, recorded, no hours change.
  let seen = (await ledger()).length;
  await page.click('.history-review-item[data-session="auto1"] .history-review-keep');
  const review = await fresh(seen);
  seen += review.length;
  check('"Looks right" records a review, 0h, on that day', review.map((e) => [e.source, e.delta100, e.day, e.sessionId]), [['review', 0, y1, 'auto1']]);
  check('…and that session no longer asks', await page.evaluate(() =>
    [...document.querySelectorAll('.history-review-item')].map((c) => c.dataset.session)), ['auto2']);
  check('…no hours changed', await getCategoryHours(page, 'chores'), 10);

  // "Correct it": the window, prefilled with the session.
  await page.click('.history-review-item[data-session="auto2"] .history-review-fix');
  await page.waitForSelector('.history-correct-overlay');
  const form = () => page.evaluate(() => ({
    what: document.querySelector('.history-correct-what').value,
    h: document.querySelector('.history-correct-hours').value,
    m: document.querySelector('.history-correct-mins').value,
    effect: [...document.querySelectorAll('.history-correct-effect p')].map((p) => p.textContent),
    save: !document.querySelector('.history-correct-save').disabled,
  }));
  check('"Correct it" opens the window on that session, at its time', await form(),
    { what: 'session:auto2', h: '1', m: '30', effect: ['That is what it already says.'], save: false });
  await page.fill('.history-correct-hours', '0');
  await page.fill('.history-correct-mins', '45');
  check('before saving, it says exactly what changes', (await form()).effect, [
    'The session for Tax forms, on this day: 1h 30m → 45m.',
    'Tax forms, on this day: 3h 30m → 2h 45m.',
    'Chores, all time: 10h → 9h 15m.',
  ]);
  check('…and can\'t be saved without a reason', (await form()).save, false);
  await page.fill('.history-correct-hours', '25');
  check('more than 24 hours isn\'t allowed', [(await form()).effect, (await form()).save], [['Between 0 and 24 hours.'], false]);
  await page.fill('.history-correct-hours', '0');
  await page.fill('.history-correct-reason', 'Left it running while I made dinner.');
  check('with a reason, it can be saved', (await form()).save, true);
  await page.click('.history-correct-save');
  await page.waitForSelector('.history-correct-overlay', { state: 'detached' });

  const corr = await fresh(seen);
  seen += corr.length;
  check('saved as one "correction" entry: that day, that session, the reason kept', corr.map((e) => [e.source, e.kind, e.day, e.delta100, e.sessionId, e.note, e.noItem]),
    [['correction', 'task', y1, -75, 'auto2', 'Left it running while I made dinner.', true]]);
  check('the life area\'s total follows', await getCategoryHours(page, 'chores'), 9.25);
  check('…today\'s copy of the task is untouched, and it all reconciles', [await page.evaluate(() =>
    window.DayByDayApp.getGoals().find((g) => g.name === 'Tax forms').hours), await page.evaluate(() => window.DayByDayApp.reconcileHours())], [0, []]);
  check('the day shows the corrected time, and only that', await page.evaluate(() => ({
    session: document.querySelector('.history-session[data-session="auto2"] .history-session-meta').textContent,
    task: document.querySelector('[data-list="Top 5"] .history-day-item-hours').textContent,
  })), { session: '8:00 PM–8:45 PM · 45m', task: '2h 45m' });
  check('…and the session no longer asks', await page.isVisible('.history-review'), false);

  // The tucked-away link: raise a Done Today item (time never logged).
  await page.click('.history-day-correct-btn');
  await page.waitForSelector('.history-correct-overlay');
  await page.selectOption('.history-correct-what', 'item:quick|Dishes');
  check('choosing an item shows its time', [(await form()).h, (await form()).m], ['0', '30']);
  await page.fill('.history-correct-hours', '1');
  await page.fill('.history-correct-mins', '0');
  await page.fill('.history-correct-reason', 'Forgot to log the rest.');
  await page.click('.history-correct-save');
  await page.waitForSelector('.history-correct-overlay', { state: 'detached' });
  seen += (await fresh(seen)).length;
  check('raised: Dishes shows 1h, and the area total follows', [await page.evaluate(() =>
    document.querySelector('[data-list="Done Today"] .history-day-item-hours').textContent), await getCategoryHours(page, 'chores')], ['1h', 9.75]);

  // Escape closes without saving anything.
  await page.click('.history-day-correct-btn');
  await page.waitForSelector('.history-correct-overlay');
  await page.fill('.history-correct-hours', '2');
  await page.keyboard.press('Escape');
  check('Escape closes the window', await page.isVisible('.history-correct-overlay'), false);
  check('…and nothing was written', (await fresh(seen)).length, 0);

  check('the archived day itself was never edited', await page.evaluate(() => localStorage.getItem('daybyday_history')), archived);

  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  await page.click('.dock-rail [data-view-link="history"]');
  await page.waitForSelector('.history-day');
  await page.click('[data-step="prev"]');
  check('after a reload: still corrected, nothing to review', await page.evaluate(() => ({
    dishes: document.querySelector('[data-list="Done Today"] .history-day-item-hours').textContent,
    review: document.querySelectorAll('.history-review-item').length,
  })), { dishes: '1h', review: 0 });
});
