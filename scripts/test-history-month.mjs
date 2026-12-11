// History → Month (H6).
//
// Why this exists: the month adds up the most days of any view, so it must
// add up exactly what the Day view shows (corrections included), count the
// current month only to today, lay the calendar out on the right weekdays
// across month lengths and leap years, and shade days so a short day still
// shows but a month of short days isn't painted dark. A day must open in the
// Day tab, and the arrows stop at the first recorded month and this one.
//
// The rules are checked directly (js/core/history.js), then the page on a
// fixed date: Thursday 10 December 2026 (1 December is a Tuesday).
import { runSuite, booted } from './harness.mjs';
import { monthStart, addMonths, monthDates, monthRecord, shadeLevel } from '../js/core/history.js';

await runSuite('History month: the rules', 8334, async ({ check }) => {
  check('a month is named by its first day', [monthStart('2026-12-10'), monthStart('2026-12-01')], ['2026-12-01', '2026-12-01']);
  check('months step across the year, and from the 31st without skipping one',
    [addMonths('2026-12-10', 1), addMonths('2027-01-31', 1), addMonths('2026-01-15', -1)], ['2027-01-01', '2027-02-01', '2025-12-01']);
  check('month lengths, leap years included', ['2026-12-05', '2027-02-05', '2028-02-05', '2026-04-05'].map((d) => monthDates(d).length), [31, 28, 29, 30]);

  const history = [
    { date: '2026-11-30', goals: [{ name: 'Old', category: 'career', hours: 5, progress: 100 }] },
    { date: '2026-12-01', goals: [{ name: 'Report', category: 'career', hours: 2, progress: 100 }], distractions: [{ name: 'News', category: 'general', hours: 0.5 }] },
    { date: '2026-12-04', quickDone: [{ name: 'Gym', category: 'fitness', hours: 1 }] },
  ];
  const today = { date: '2026-12-10', goals: [{ name: 'Essay', category: 'career', hours: 1.5, progress: 40 }] };
  const ledger = [{ day: '2026-12-04', source: 'correction', kind: 'quick', entity: null, name: 'Gym', delta100: 50 }];
  const mo = monthRecord('2026-12-10', { history, today, ledger, upTo: '2026-12-10' });
  check('the month adds up its own days only, corrections and today included', [mo.start, mo.end, mo.totalHours, mo.driftedHours, mo.tasksDone],
    ['2026-12-01', '2026-12-31', 5.5, 0.5, 2]);
  check('…the days you showed up for', mo.daysWithHours, 3);
  check('…days after today listed, not counted', [mo.days.length, mo.days.filter((d) => d.counted).length], [31, 10]);
  check('a month with nothing in it is empty', monthRecord('2026-10-01', { history }).empty, true);

  check('shades: nothing is unshaded, any hours at least the lightest', [shadeLevel(0, 8), shadeLevel(0.1, 8)], [0, 1]);
  check('…against the busiest day', [shadeLevel(8, 8), shadeLevel(4, 8), shadeLevel(6.5, 8)], [4, 2, 4]);
  check('…but never against less than 4h, so a light month stays light', [shadeLevel(1, 1), shadeLevel(2, 2)], [1, 2]);
});

await runSuite('History month: the page', 8335, async ({ page, check }) => {
  await page.clock.install({ time: new Date('2026-12-10T15:00:00').getTime() });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('daybyday_sidebar', 'collapsed');
    const day = (date, x) => ({ date, goals: [], quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [], ...x });
    localStorage.setItem('daybyday_history', JSON.stringify([
      day('2026-11-20', { quickDone: [{ name: 'Clear the garage', category: 'chores', hours: 2 }] }),
      day('2026-12-01', { goals: [{ name: 'Report', category: 'career', hours: 8, progress: 100 }], distractions: [{ name: 'News', category: 'general', hours: 0.5 }] }),
      day('2026-12-04', { quickDone: [{ name: 'Gym', category: 'fitness', hours: 1 }] }),
    ]));
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: '2026-12-10', goals: [{ name: 'Essay', category: 'career', hours: 1.5, progress: 40 }],
      distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);

  await page.click('.dock-rail [data-view-link="history"]');
  await page.click('#history-tab-month');
  await page.waitForSelector('.history-month');
  const title = () => page.evaluate(() => document.querySelector('#history-month-title').textContent);
  const summary = () => page.evaluate(() => [...document.querySelectorAll('.history-month .history-day-summary p')].map((p) => p.textContent));
  check('Month opens on this month', [await title(), await page.isVisible('.history-month .history-day-today')], ['December 2026', true]);
  check('the month so far, and the days you showed up for', await summary(), [
    '11h across 3 life areas so far', 'You showed up on 3 days · 2 things done · 30m drifted',
  ]);

  const cells = () => page.evaluate(() => ({
    weekdays: [...document.querySelectorAll('.history-month-weekday')].map((w) => w.textContent),
    blanks: document.querySelectorAll('.history-month-blank').length,
    days: document.querySelectorAll('.history-month-day').length,
    levels: Object.fromEntries([...document.querySelectorAll('.history-month-day')].filter((d) => d.dataset.level !== '0').map((d) => [d.dataset.date, d.dataset.level])),
    today: document.querySelector('.history-month-day.today')?.dataset.date,
    closed: document.querySelectorAll('.history-month-day:disabled').length,
  }));
  check('a Monday-first calendar, the 1st on its Tuesday; shaded by hours; today marked; the days ahead closed', await cells(), {
    weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], blanks: 1, days: 31,
    levels: { '2026-12-01': '4', '2026-12-04': '1', '2026-12-10': '1' }, today: '2026-12-10', closed: 21,
  });
  check('where the month went, largest first', await page.evaluate(() =>
    [...document.querySelectorAll('.history-month .history-week-area')].map((a) => [a.dataset.category, a.querySelector('.history-week-area-hours').textContent])),
  [['career', '9h 30m'], ['fitness', '1h'], ['general', '30m']]);

  await page.click('.history-month-day[data-date="2026-12-04"]');
  check('a day opens it in the Day tab', await page.evaluate(() => [
    document.querySelector('.history-tab[aria-selected="true"]').dataset.tab, document.querySelector('.history-day-title').textContent,
  ]), ['day', 'Friday, December 4']);

  await page.click('#history-tab-month');
  await page.click('.history-month [data-step="prev"]');
  check('‹ goes to November, all of it', [await title(), await summary(), await page.evaluate(() => document.querySelectorAll('.history-month-blank').length)],
    ['November 2026', ['2h across 1 life area', 'You showed up on 1 day · 1 thing done'], 6]);
  check('…the first month with a record: ‹ stops', await page.isDisabled('.history-month [data-step="prev"]'), true);
  await page.click('.history-month [data-step="next"]');
  check('› back to this month, and › stops there', [await title(), await page.isDisabled('.history-month [data-step="next"]')], ['December 2026', true]);
});
