// History → Week, and the This Week card on Today (H5).
//
// Why this exists: the week is where the hours of several days are added up,
// so it must add up exactly what the Day view shows (corrections included),
// count the current week only to today, compare it with last week fairly (to
// the same weekday, not a whole week), and never read as a score. The card on
// Today must follow every change, and a card new since a saved card layout
// must not jump to the top of its column.
//
// The rules are checked directly (js/core/history.js), then the page on a
// fixed date: Thursday 10 December 2026.
import { runSuite, booted } from './harness.mjs';
import { weekStart, addDays, weekRecord, compareWeeks } from '../js/core/history.js';

await runSuite('History week: the rules', 8332, async ({ check }) => {
  check('a week starts on Monday', ['2026-12-07', '2026-12-10', '2026-12-13', '2026-12-14'].map(weekStart),
    ['2026-12-07', '2026-12-07', '2026-12-07', '2026-12-14']);
  check('days add across months, years and the clock change', [addDays('2026-11-30', 6), addDays('2026-12-28', 7), addDays('2026-03-28', 2)],
    ['2026-12-06', '2027-01-04', '2026-03-30']);

  const history = [
    { date: '2026-12-07', goals: [{ name: 'Report', category: 'career', hours: 2, progress: 100 }], distractions: [{ name: 'News', category: 'general', hours: 0.5 }] },
    { date: '2026-12-08', quickDone: [{ name: 'Gym', category: 'fitness', hours: 1 }] },
  ];
  const today = { date: '2026-12-10', goals: [{ name: 'Essay', category: 'career', hours: 1.5, progress: 40 }] };
  const ledger = [{ day: '2026-12-08', source: 'correction', kind: 'quick', entity: null, name: 'Gym', delta100: 50 }];
  const wk = weekRecord('2026-12-07', { history, today, ledger, upTo: '2026-12-10' });
  check('the week adds up its days, corrections and today included', [wk.totalHours, wk.driftedHours, wk.tasksDone], [5.5, 0.5, 2]);
  check('…hours per area, largest first', wk.areas, [{ category: 'career', hours: 3.5 }, { category: 'fitness', hours: 1.5 }, { category: 'general', hours: 0.5 }]);
  check('…each day its own hours; days still ahead not counted', wk.days.map((d) => [d.hours, d.counted]),
    [[2.5, true], [1.5, true], [0, true], [1.5, true], [0, false], [0, false], [0, false]]);
  check('a week with nothing in it is empty', weekRecord('2026-11-23', { history }).empty, true);

  check('no last week: nothing to compare', compareWeeks(5, 0).kind, 'none');
  check('within a tenth (and half an hour): about the same', [compareWeeks(10, 9.5).kind, compareWeeks(2, 1.6).kind], ['same', 'same']);
  check('more and less, by how much', [compareWeeks(9, 7), compareWeeks(5, 7)], [{ kind: 'more', diff: 2 }, { kind: 'less', diff: 2 }]);
});

await runSuite('History week: the page and the card', 8333, async ({ page, check }) => {
  await page.clock.install({ time: new Date('2026-12-10T15:00:00').getTime() });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('daybyday_sidebar', 'collapsed');
    const day = (date, x) => ({ date, goals: [], quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [], ...x });
    localStorage.setItem('daybyday_history', JSON.stringify([
      // Last week: 7h by Thursday, 8h in all.
      day('2026-12-01', { quickDone: [{ name: 'Clear the garage', category: 'chores', hours: 2 }] }),
      day('2026-12-02', { goals: [{ name: 'Pitch deck', category: 'career', hours: 3, progress: 100 }] }),
      day('2026-12-03', { quickDone: [{ name: 'Long run', category: 'fitness', hours: 2 }] }),
      day('2026-12-05', { goals: [{ name: 'Pitch deck', category: 'career', hours: 1, progress: 100 }] }),
      // This week, before today.
      day('2026-12-07', { goals: [{ name: 'Report', category: 'career', hours: 2, progress: 100 }], distractions: [{ name: 'News', category: 'general', hours: 0.5 }] }),
      day('2026-12-08', { quickDone: [{ name: 'Gym', category: 'fitness', hours: 1 }] }),
    ]));
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: '2026-12-10', goals: [{ name: 'Essay', category: 'career', hours: 1.5, progress: 40 }],
      distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }));
    // A card layout saved before This Week existed (Today's Progress moved first).
    localStorage.setItem('daybyday_layout', JSON.stringify({
      'col-left': ['summary', 'goals', 'done'], 'col-right': ['distractions', 'journal', 'backlog'],
    }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);

  check('a card new since the saved layout goes to the end of its column, not the top', await page.evaluate(() =>
    [...document.querySelectorAll('#col-left > .draggable-card')].map((c) => c.dataset.cardId)), ['summary', 'goals', 'done', 'week']);

  const card = () => page.evaluate(() => ({
    folded: document.getElementById('week-section').classList.contains('card-folded'),
    today: [...document.querySelectorAll('.week-card-day')].findIndex((d) => d.classList.contains('today')),
    ahead: document.querySelectorAll('.week-card-day.ahead').length,
    bars: [...document.querySelectorAll('.week-card-bar')].map((b) => Math.round([...b.children].reduce((a, s) => a + parseFloat(s.style.height), 0))),
  }));
  // A week with hours in it is a whole card, not the slim row (js/ui/card-fold.js).
  check('This Week on Today: open, today marked, the days ahead faint, a bar per day', await card(),
    { folded: false, today: 3, ahead: 3, bars: [35, 14, 0, 21, 0, 0, 0] });
  const todayBar = async () => (await card()).bars[3];

  // Logging something today updates the card at once.
  await page.fill('#quick-input', 'Tidied the desk');
  await page.press('#quick-input', 'Enter');
  await page.waitForSelector('.quick-add-hours-input');
  await page.fill('.quick-add-hours-input', '1');
  await page.click('.quick-add-modal .btn-primary');
  check('…and follows every change today', await todayBar(), 35);
  // The same redraw fixed an older bug: logging or deleting a quick win left
  // Today's Progress showing the old Quick Wins hours.
  const quickRing = () => page.evaluate(() => document.getElementById('quick-hours').textContent);
  check('…and so does Today\'s Progress (its Quick Wins ring was left stale until 2026-12-11)', await quickRing(), '1.0h');
  await page.evaluate(() => [...document.querySelectorAll('#done-list .task-delete')]
    .find((b) => b.closest('div').parentElement.textContent.includes('Tidied the desk'))?.click());
  check('deleting it: the card and the ring both go back', [await todayBar(), await quickRing()], [21, '0h']);
  await page.keyboard.press('ControlOrMeta+z');
  check('…and undo brings both back', [await todayBar(), await quickRing()], [35, '1.0h']);

  // Into History → Week.
  await page.click('.week-card-open');
  await page.waitForSelector('.history-week');
  check('"See the week" opens History on the Week tab', await page.evaluate(() => [
    document.documentElement.dataset.view, document.querySelector('.history-tab[aria-selected="true"]').dataset.tab,
    document.querySelector('#history-week-title').textContent, !!document.querySelector('.history-day-today'),
  ]), ['history', 'week', 'December 7 – 13', true]);
  const summary = () => page.evaluate(() => [...document.querySelectorAll('.history-week .history-day-summary p')].map((p) => p.textContent));
  check('the week so far, and last week to the same weekday, kindly', await summary(), [
    '6h across 3 life areas so far',
    '3 things done · 30m drifted',
    '1h less than by this point last week (7h). Lighter weeks count too.',
  ]);
  check('one column per day, stacked by area, largest at the bottom', await page.evaluate(() =>
    [...document.querySelectorAll('.history-week-day')][0].querySelectorAll('.history-week-seg').length), 2);
  check('…the days still ahead can\'t be opened', await page.evaluate(() =>
    [...document.querySelectorAll('.history-week-day')].map((d) => d.disabled)), [false, false, false, false, true, true, true]);
  check('where the week went, largest first', await page.evaluate(() =>
    [...document.querySelectorAll('.history-week-area')].map((a) => [a.dataset.category, a.querySelector('.history-week-area-hours').textContent])),
  [['career', '3h 30m'], ['general', '1h 30m'], ['fitness', '1h']]);

  // A day's column opens that day.
  await page.click('.history-week-day[data-date="2026-12-08"]');
  check('a day\'s column opens it in the Day tab', await page.evaluate(() => [
    document.querySelector('.history-tab[aria-selected="true"]').dataset.tab, document.querySelector('.history-day-title').textContent,
  ]), ['day', 'Tuesday, December 8']);
  await page.click('#history-tab-week');

  // Last week.
  await page.click('.history-week [data-step="prev"]');
  check('‹ goes to last week: all of it, and nothing before it to compare', [
    await page.evaluate(() => document.querySelector('#history-week-title').textContent), await summary(),
  ], ['November 30 – December 6', ['8h across 3 life areas', '4 things done']]);
  check('…the earliest week with a record: ‹ stops', await page.isDisabled('.history-week [data-step="prev"]'), true);
  await page.click('.history-week [data-step="next"]');
  check('› back to this week, and › stops there', [
    await page.evaluate(() => document.querySelector('#history-week-title').textContent), await page.isDisabled('.history-week [data-step="next"]'),
  ], ['December 7 – 13', true]);

  // On a computer History uses the width (maintainer, 2026-12-12: one narrow
  // column left the right side empty and the area bars below the fold); a
  // phone keeps one column. Measured, since it's a layout rule.
  const layout = () => page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    const main = box('.history-week .history-col-main'), side = box('.history-week .history-col-side');
    const title = box('.history-head'), tabs = box('.history-tabs');
    return { sideBy: side.left >= main.right && side.top < main.bottom, titleRow: tabs.top < title.bottom };
  });
  check('wide: where the week went sits beside the chart; title and tabs on one row', await layout(), { sideBy: true, titleRow: true });
  await page.setViewportSize({ width: 390, height: 844 });
  check('phone: one column, title above the tabs', await layout(), { sideBy: false, titleRow: false });
});
