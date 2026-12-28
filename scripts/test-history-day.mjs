// History → Day: any recorded day, read back.
//
// Why this exists: until 2026-12-10 the app kept past days but no screen
// showed them, so a day's hours could vanish from view (the midnight session
// of 2026-12-09). The Day view is where a past day is seen again, and it must
// show it faithfully: sessions where they happened, guesses marked as
// guesses, hours by area that add up, nothing invented.
//
// The rules are checked directly (js/core/history.js), then the page: a day
// with timed sessions, one crossing midnight, one from before start times
// were kept (approximate), one closed automatically, a quiet day, today live,
// and moving between days with the arrows and the date field.
import { runSuite, booted, addGoal } from './harness.mjs';
import { sessionSpan, dayRecord, recordedDays, earliestDay, stepDay, timelineStretches, withOpened, weekRecord } from '../js/core/history.js';

const MIN = 60 * 1000;

await runSuite('History day: the rules', 8328, async ({ check }) => {
  const t = new Date('2026-03-04T10:00:00').getTime();
  check('a session with a start: placed exactly', sessionSpan({ startedAt: t, timestamp: t + 90 * MIN, totalMins: 80 }),
    { start: t, end: t + 90 * MIN, approximate: false });
  check('a session from before start times were kept: from its end and length, marked approximate',
    sessionSpan({ timestamp: t, totalMins: 45 }), { start: t - 45 * MIN, end: t, approximate: true });
  check('one closed automatically: its timestamp is its start', sessionSpan({ unattended: true, timestamp: t, totalMins: 120 }),
    { start: t, end: t + 120 * MIN, approximate: false });
  check('nothing to place: null', sessionSpan({ totalMins: 30 }), null);

  const late = new Date('2026-03-04T23:10:00').getTime();
  const rec = dayRecord('2026-03-04', { history: [{
    date: '2026-03-04',
    goals: [{ name: 'Essay', category: 'career', hours: 1.5, progress: 100 }, { name: 'Run', category: 'fitness', hours: 0.25, progress: 40 }],
    quickDone: [{ name: 'Dishes', category: 'chores', hours: 0.33 }],
    distractions: [{ name: 'Scrolling', category: 'career', hours: 0.5 }],
    successes: ['Kept going'], failures: [],
    focusSessions: [{ startedAt: late, timestamp: late + 90 * MIN, totalMins: 90 }, { startedAt: t, timestamp: t + 30 * MIN, totalMins: 30 }],
  }] });
  check('sessions in time order', rec.sessions.map((s) => s.startMin), [600, 1390]);
  check('a session past midnight ends past 24:00 and says so', [rec.sessions[1].endMin, rec.sessions[1].crossesMidnight], [1480, true]);
  check('hours by area, distraction time included, largest first', rec.areas,
    [{ category: 'career', hours: 2 }, { category: 'chores', hours: 0.33 }, { category: 'fitness', hours: 0.25 }]);
  check('the day\'s total and its drifted part', [rec.totalHours, rec.driftedHours], [2.58, 0.5]);
  check('done and not done', rec.tasks.map((x) => x.done), [true, false]);
  check('a day not recorded: null', dayRecord('2026-03-05', { history: [] }), null);
  check('the open day is read live from today\'s state', dayRecord('2026-03-05', { today: { date: '2026-03-05', goals: [{ name: 'A', hours: 1 }] } }).isToday, true);

  const days = recordedDays([{ date: '2026-03-01' }, { date: '2026-03-04' }], '2026-03-10');
  check('recorded days, oldest first, the open day included', days, ['2026-03-01', '2026-03-04', '2026-03-10']);
  check('the arrows step over days with nothing recorded', [stepDay(days, '2026-03-10', -1), stepDay(days, '2026-03-04', 1), stepDay(days, '2026-03-01', -1)],
    ['2026-03-04', '2026-03-10', null]);
  // Added afterwards: a day of its own in the hours record, never in the archive.
  const past = (id, date, extra = {}) => ({ id, day: date, kind: 'quick', entity: `x${id}`, name: `Thing ${id}`, category: 'chores', delta100: 150, source: 'past', ...extra });
  const nine = new Date('2026-03-05T09:00:00').getTime();
  const ledger = [past('a', '2026-03-05', { startedAt: nine, endedAt: nine + 90 * MIN }), past('b', '2026-03-04')];
  const fifth = dayRecord('2026-03-05', { history: [], ledger });
  check('added to a day the app was never opened: that day has it, as something done, with its hours and its block',
    [fifth.empty, fifth.quick.map((q) => [q.name, q.hours, q.added]), fifth.areas, fifth.placed.map((p) => [p.startMin, p.minutes])],
    [false, [['Thing a', 1.5, 'a']], [{ category: 'chores', hours: 1.5 }], [[540, 90]]]);
  const archived = [{ date: '2026-03-04', quickDone: [{ name: 'Dishes', category: 'chores', hours: 0.5 }] }];
  const asStored = JSON.stringify(archived);
  const fourth = dayRecord('2026-03-04', { history: archived, ledger });
  check('added to an archived day: beside what it had, and the archive is untouched',
    [fourth.quick.map((q) => q.name), fourth.totalHours, fourth.logs.length, JSON.stringify(archived) === asStored], [['Dishes', 'Thing b'], 2, 0, true]);
  const off = { id: 'c', day: '2026-03-05', kind: 'quick', entity: 'xa', delta100: -150, source: 'delete', of: 'a' };
  const back = { ...off, id: 'd', delta100: 150, source: 'undo' };
  check('taken away again: the day holds nothing, and isn\'t a recorded day; undone: both', [
    dayRecord('2026-03-05', { history: [], ledger: [...ledger, off] }), recordedDays([], '2026-03-10', [...ledger, off]),
    dayRecord('2026-03-05', { history: [], ledger: [...ledger, off, back] }).totalHours, recordedDays([], '2026-03-10', [...ledger, off, back]),
  ], [null, ['2026-03-04', '2026-03-10'], 1.5, ['2026-03-04', '2026-03-05', '2026-03-10']]);
  const fix = { id: 'e', day: '2026-03-05', kind: 'quick', entity: 'xa', name: 'Thing a', category: 'chores', delta100: -50, source: 'correction', noItem: true };
  check('corrected like anything else on a past day', dayRecord('2026-03-05', { history: [], ledger: [...ledger, fix] }).quick[0].hours, 1);
  const wk = weekRecord('2026-03-02', { history: archived, ledger });
  check('the week has them', [wk.totalHours, wk.tasksDone, wk.daysWithHours], [3.5, 3, 2]);
  check('a day can be opened a year back, or to the first recorded day', [earliestDay(['2026-03-01'], '2026-03-10'), earliestDay(['2024-01-01'], '2026-03-10')], ['2025-03-10', '2024-01-01']);

  const stretch = (list) => timelineStretches(list).map((r) => [r.fromHour, r.toHour, r.sessions.length]);
  check('sessions far apart: two stretches, the empty hours between them folded', stretch(rec.sessions), [[10, 12, 1], [23, 25, 1]]);
  check('sessions under 3 hours apart share one stretch', stretch([{ startMin: 600, endMin: 660 }, { startMin: 780, endMin: 840 }]), [[10, 14, 2]]);
  const open = (...ranges) => withOpened(timelineStretches(rec.sessions), ranges.map(([fromHour, toHour]) => ({ fromHour, toHour }))).map((r) => [r.fromHour, r.toHour, r.sessions.length]);
  check('hours opened join what they touch: the gap between makes one stretch, earlier hours lengthen the first', [open([12, 23]), open([6, 10])], [[[10, 25, 2]], [[6, 12, 1], [23, 25, 1]]]);
  check('a short session still gets a 2-hour stretch', stretch([{ startMin: 600, endMin: 630 }]), [[10, 12, 1]]);
});

await runSuite('History day: the page', 8329, async ({ page, check }) => {
  // A fixed afternoon, so "yesterday" and the session times never straddle a
  // real midnight while the suite runs.
  const now = await page.evaluate(() => { const d = new Date(); d.setHours(15, 0, 0, 0); return d.getTime(); });
  await page.clock.install({ time: now });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);

  const dates = await page.evaluate(() => {
    const f = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    return { today: f(0), y1: f(1), y2: f(2), y5: f(5) };
  });
  await page.evaluate(({ y1, y2, y5 }) => {
    const at = (date, hh, mm) => new Date(`${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`).getTime();
    const M = 60000;
    localStorage.setItem('daybyday_history', JSON.stringify([
      { date: y5, goals: [], quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [] },
      {
        date: y2,
        goals: [{ name: 'Tax forms', category: 'chores', hours: 3.5, progress: 60 }],
        quickDone: [], distractions: [], successes: [], failures: ['Started too late'],
        focusSessions: [
          // Before start times were kept: only its end (11:30) and length.
          { id: 'old', timestamp: at(y2, 11, 30), goalName: 'Tax forms', category: 'chores', totalMins: 90, focusPct: 75 },
          // Closed automatically: its timestamp is its start.
          { id: 'auto', timestamp: at(y2, 20, 0), startedAt: at(y2, 20, 0), goalName: 'Tax forms', category: 'chores', totalMins: 120, focusPct: 100, unattended: true },
        ],
      },
      {
        date: y1,
        goals: [
          { name: 'Write chapter', category: 'career', hours: 1.5, progress: 100 },
          { name: 'Evening run', category: 'fitness', hours: 0.75, progress: 100 },
        ],
        quickDone: [{ name: 'Called Mum', category: 'relationships', hours: 0.5 }],
        distractions: [{ name: 'News', category: 'career', hours: 0.25 }],
        successes: ['Finished the outline'], failures: [],
        focusSessions: [
          { id: 'a', startedAt: at(y1, 9, 0), timestamp: at(y1, 10, 30), goalName: 'Write chapter', category: 'career', totalMins: 90, focusPct: 85 },
          // Past midnight: counts on the day it began.
          { id: 'b', startedAt: at(y1, 23, 30), timestamp: at(y1, 23, 30) + 45 * M, goalName: 'Evening run', category: 'fitness', totalMins: 45, focusPct: 100 },
        ],
      },
    ]));
  }, dates);
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  await addGoal(page, 'Today\'s task');

  await page.click('.dock-rail [data-view-link="history"]');
  await page.waitForSelector('.history-day');
  const title = () => page.evaluate(() => document.querySelector('.history-day-title')?.textContent);
  const longDate = (d) => page.evaluate((x) => new Date(`${x}T12:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), d);

  check('History opens on today', [await title(), await page.isVisible('.history-day-today')], [await longDate(dates.today), true]);
  check('…read live: today\'s task is listed', await page.evaluate(() =>
    [...document.querySelectorAll('[data-list="Top 5"] .history-day-item-name')].map((e) => e.textContent.trim())), ['Today\'s task']);
  check('…with no sessions yet', await page.evaluate(() => document.querySelector('.history-day-none')?.textContent), 'Nothing with a time on it this day.');
  check('the later-day arrow is off on the newest day', await page.isDisabled('[data-step="next"]'), true);

  // ‹ to yesterday.
  await page.click('[data-step="prev"]');
  check('‹ goes to yesterday', await title(), await longDate(dates.y1));
  const blocks = () => page.evaluate(() => [...document.querySelectorAll('.history-session')].map((b) => ({
    top: parseFloat(b.style.top), height: parseFloat(b.style.height),
    approx: b.classList.contains('approximate'), auto: b.classList.contains('auto-closed'),
    meta: b.querySelector('.history-session-meta').textContent, note: b.querySelector('.history-session-note')?.textContent || '',
  })));
  const y1Blocks = await blocks();
  check('two sessions, placed by their times within their stretch (one hour = 56px)', y1Blocks.map((b) => [b.top, b.height]), [[0, 84], [28, 42]]);
  check('the 12 empty hours between them are folded into one line', await page.evaluate(() =>
    [...document.querySelectorAll('.history-timeline-fold')].map((f) => f.textContent)), ['12 hours between']);
  check('the session past midnight says it ends the next day', y1Blocks[1].meta.includes('+1'), true);
  check('neither is marked approximate', y1Blocks.map((b) => b.approx), [false, false]);
  check('the timeline runs past midnight, the turn of the day marked', await page.evaluate(() =>
    [...document.querySelectorAll('.history-timeline-hour-label')].map((l) => l.textContent).slice(-2)), ['Midnight', '1 AM']);
  // The lines inside a block shrink to fit it, so it's each line that clips.
  check('every session block shows its lines in full height (no clipped text)', await page.evaluate(() =>
    [...document.querySelectorAll('.history-session > span')].every((l) => l.scrollHeight <= l.clientHeight + 1)), true);
  check('hours by area: distraction time counts, largest first', await page.evaluate(() =>
    [...document.querySelectorAll('.history-day-area')].map((a) => [a.dataset.category, a.querySelector('.history-day-area-hours').textContent])),
  [['career', '1h 45m'], ['fitness', '45m'], ['relationships', '30m']]);
  check('…and the total says so', await page.evaluate(() => document.querySelector('.history-day-total').textContent), '3h across 3 life areas');
  check('the lists: tasks done, Done Today, 5 to Avoid, Wins', await page.evaluate(() =>
    [...document.querySelectorAll('[data-list]')].map((s) => s.dataset.list)), ['Top 5', 'Done Today', '5 to Avoid', 'Wins']);

  // ‹ again: two days ago, the guessed and the automatic session.
  await page.click('[data-step="prev"]');
  check('‹ again: two days ago', await title(), await longDate(dates.y2));
  const y2Blocks = await blocks();
  check('a session from before start times were kept: placed from its end, marked approximate',
    [y2Blocks[0].approx, y2Blocks[0].note, y2Blocks[0].meta.startsWith('10:00')], [true, 'approx.', true]);
  check('a session closed automatically says so, and isn\'t a guess (until reviewed, it asks for a look: test-history-review)', [y2Blocks[1].auto, y2Blocks[1].approx, y2Blocks[1].note], [true, false, 'closed automatically · needs a look']);

  // ‹ skips the days with nothing to the quiet one.
  await page.click('[data-step="prev"]');
  check('‹ steps over days with no record, to the quiet day', await title(), await longDate(dates.y5));
  check('a day with nothing in it is a quiet day, said kindly', await page.evaluate(() => document.querySelector('.history-day-quiet-title')?.textContent), 'A quiet day');
  check('the earlier-day arrow is off on the oldest day', await page.isDisabled('[data-step="prev"]'), true);

  // The date field jumps straight to a day.
  await page.fill('.history-day-pick', dates.y1);
  await page.dispatchEvent('.history-day-pick', 'change');
  check('the date field jumps to a day', await title(), await longDate(dates.y1));

  // Read-only: looking around changed nothing.
  const before = await page.evaluate(() => localStorage.getItem('daybyday_history'));
  await page.click('[data-step="next"]');
  await page.click('[data-step="prev"]');
  check('looking back changes nothing stored', await page.evaluate(() => localStorage.getItem('daybyday_history')), before);

  // Back on Today and back again: History remembers the day, and redraws.
  await page.click('.dock-rail [data-view-link="today"]');
  await page.click('.dock-rail [data-view-link="history"]');
  check('coming back to History shows the day you were on', await title(), await longDate(dates.y1));

  // What changed on Today while you were away shows when you come back.
  await page.fill('.history-day-pick', dates.today);
  await page.dispatchEvent('.history-day-pick', 'change');
  await page.click('.dock-rail [data-view-link="today"]');
  await addGoal(page, 'Added later');
  await page.click('.dock-rail [data-view-link="history"]');
  check('History redraws on return: a task added meanwhile is listed', await page.evaluate(() =>
    [...document.querySelectorAll('[data-list="Top 5"] .history-day-item-name')].map((e) => e.textContent.trim())), ['Today\'s task', 'Added later']);
});
