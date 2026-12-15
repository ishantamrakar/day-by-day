// History → Day: a past day's task progress, and short sessions on the timeline.
//
// Why this exists (maintainer, 2026-12-14):
// - A task finished on a past day but never marked done there waited in the
//   backlog as a leftover. Setting it done in History must take that leftover
//   out (only it: same name and life area, not another area's task, never
//   today's Top 5), leave the day's hours alone, and be undoable.
// - A 30-minute session's block is too short for its name above its times;
//   the name was cut in half. Short blocks put them on one line.
//
// Run: node scripts/test-history-progress.mjs

import { runSuite, booted, addGoal } from './harness.mjs';
import { finishedLeftoverIndex } from '../js/core/carryover.js';

await runSuite('History progress: the rule', 8340, async ({ check }) => {
  const backlog = [
    { name: 'Tax forms', category: 'career', progress: 0 },
    { name: 'Tax forms', category: 'chores', progress: 100 },
    { name: 'Tax forms', category: 'chores', progress: 60 },
    { name: 'Read', progress: 0 },
  ];
  check('the leftover with its name and area, not a finished one', finishedLeftoverIndex(backlog, 'Tax forms', 'chores'), 2);
  check('no area means General, both ways', finishedLeftoverIndex(backlog, 'Read', 'general'), 3);
  check('nothing to take: -1', [finishedLeftoverIndex(backlog, 'Tax forms', 'fitness'), finishedLeftoverIndex([], 'x', null)], [-1, -1]);
});

await runSuite('History progress: the page', 8341, async ({ page, check }) => {
  const now = await page.evaluate(() => { const d = new Date(); d.setHours(15, 0, 0, 0); return d.getTime(); });
  await page.clock.install({ time: now });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);

  const y1 = await page.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await page.evaluate((date) => {
    const at = (hh, mm) => new Date(`${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`).getTime();
    localStorage.setItem('daybyday_history', JSON.stringify([{
      date,
      goals: [
        { name: 'Tax forms', category: 'chores', hours: 1.5, progress: 60 },
        { name: 'Read', category: 'general', hours: 0, progress: 20 },
      ],
      quickDone: [], distractions: [], successes: [], failures: [],
      focusSessions: [
        { id: 'short', startedAt: at(14, 0), timestamp: at(14, 30), goalName: 'Tax forms paperwork', category: 'chores', totalMins: 30, focusPct: 70 },
        { id: 'long', startedAt: at(9, 0), timestamp: at(10, 0), goalName: 'Tax forms', category: 'chores', totalMins: 60, focusPct: 90 },
      ],
    }]));
    localStorage.setItem('daybyday_backlog', JSON.stringify([
      { name: 'Tax forms', category: 'career', hours: 0, progress: 0 },
      { name: 'Tax forms', category: 'chores', hours: 0, progress: 60 },
      { name: 'Read', category: 'general', hours: 0, progress: 20 },
    ]));
    // Rebuilt from the keys above on the reload (the store wins otherwise).
    localStorage.removeItem('daybyday_store');
  }, y1);
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  // Carried into today by hand: must stay put.
  await addGoal(page, 'Tax forms');

  await page.click('.dock-rail [data-view-link="history"]');
  await page.waitForSelector('.history-day');
  check('today: progress is shown, not editable here', await page.evaluate(() =>
    document.querySelectorAll('[data-list="Top 5"] .history-progress-btn').length), 0);
  await page.click('[data-step="prev"]');
  await page.waitForSelector('.history-progress-btn');

  // The short session.
  const blocks = await page.evaluate(() => [...document.querySelectorAll('.history-session')].map((b) => {
    const box = b.getBoundingClientRect();
    const name = b.querySelector('.history-session-name');
    const r = name.getBoundingClientRect();
    return {
      compact: b.classList.contains('compact'),
      nameInside: r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5,
      nameWhole: name.scrollWidth <= name.clientWidth + 1,
    };
  }));
  check('a 30-minute session is one line, its name whole and inside the block', blocks[1], { compact: true, nameInside: true, nameWhole: true });
  check('an hour-long one keeps two lines', blocks[0].compact, false);

  const archived = () => page.evaluate((d) => JSON.parse(localStorage.getItem('daybyday_history')).find((x) => x.date === d).goals
    .map((g) => [g.name, g.progress, g.hours]), y1);
  const backlog = () => page.evaluate(() => JSON.parse(localStorage.getItem('daybyday_backlog')).map((b) => `${b.name}/${b.category}`));
  const states = () => page.evaluate(() => [...document.querySelectorAll('[data-list="Top 5"] .history-day-item-state')].map((s) => s.textContent));
  const todayGoals = () => page.evaluate(() => JSON.parse(localStorage.getItem('daybyday_data')).goals.map((g) => g.name));
  const ledgerBefore = await page.evaluate(() => localStorage.getItem('daybyday_ledger'));

  check('a past day: each task\'s progress is a button', await states(), ['60%', '20%']);
  await page.click('[data-list="Top 5"] .history-day-item:nth-child(1) .history-progress-btn');
  check('…opening a slider at its progress, and Mark done', await page.evaluate(() => ({
    value: document.querySelector('.history-progress-slider').value,
    done: !!document.querySelector('.history-progress-done'),
  })), { value: '60', done: true });
  await page.click('.history-progress-done');
  check('Mark done: the day keeps it as done, hours as they were', await archived(), [['Tax forms', 100, 1.5], ['Read', 20, 0]]);
  check('…shown done', await states(), ['Done', '20%']);
  check('…its leftover leaves the backlog: only that one (not another area\'s)', await backlog(), ['Tax forms/career', 'Read/general']);
  check('…today\'s Top 5 is left alone', (await todayGoals()).includes('Tax forms'), true);
  check('…no hours recorded or changed', await page.evaluate(() => localStorage.getItem('daybyday_ledger')), ledgerBefore);
  check('…and says so', await page.evaluate(() => document.querySelector('.undo-toast-text')?.textContent), 'Marked done · taken off your backlog');

  await page.keyboard.press('ControlOrMeta+z');
  check('undo: progress back, and the leftover back in its place', { day: await archived(), backlog: await backlog(), shown: await states() },
    { day: [['Tax forms', 60, 1.5], ['Read', 20, 0]], backlog: ['Tax forms/career', 'Tax forms/chores', 'Read/general'], shown: ['60%', '20%'] });

  // The slider: saved when let go. Below 100 the backlog stays as it is.
  await page.click('[data-list="Top 5"] .history-day-item:nth-child(2) .history-progress-btn');
  await page.evaluate(() => {
    const s = document.querySelector('.history-progress-slider');
    s.value = '80';
    s.dispatchEvent(new Event('input', { bubbles: true }));
    s.dispatchEvent(new Event('change', { bubbles: true }));
  });
  check('the slider sets any progress; under 100 the backlog is untouched', { day: await archived(), backlog: await backlog() },
    { day: [['Tax forms', 60, 1.5], ['Read', 80, 0]], backlog: ['Tax forms/career', 'Tax forms/chores', 'Read/general'] });
});
