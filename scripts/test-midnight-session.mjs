// A focus session running as midnight passes, with the tab open.
//
// Why this exists: on 2026-12-09 a session ran past midnight and its hours
// vanished from view. The app closed it at midnight without a word, counted
// it only up to 23:59:59 and the last activity, and filed it where no screen
// shows it. The rule since 2026-12-10 (maintainer): a session counts on the
// day it began. That day stays open until the session ends, the wrap-up says
// which day the time goes to, and only then does the new day start.
//
// Also checked here, from the same rollover: an archived day keeps its "Done
// Today" items and nothing is trimmed (until 2026-12-10 only the last 30 days
// were kept, and older days lost their sessions and notes for good).
import { runSuite, addGoal, booted, startFocusSession, getCategoryHours, confirmTaskWindow, clickRowTool } from './harness.mjs';

const MIN = 60 * 1000;

await runSuite('A focus session across midnight', 8323, async ({ page, check }) => {
  const start = await page.evaluate(() => { const d = new Date(); d.setHours(23, 30, 0, 0); return d.getTime(); });
  await page.clock.install({ time: start });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  const openDay = () => page.evaluate(() => window.DayByDayApp.getState().date);
  const day0 = await openDay();

  // 35 days already in history: more than the old 30-day trim kept.
  await page.evaluate(() => {
    // Dates only need to be distinct and earlier than today.
    const old = Array.from({ length: 35 }, (_, i) => ({
      date: `2020-${String(Math.floor(i / 28) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
      goals: [], distractions: [], successes: [], failures: [], focusSessions: [],
    }));
    localStorage.setItem('daybyday_history', JSON.stringify(old));
  });

  await addGoal(page, 'Late essay');
  await page.fill('#quick-input', 'Watered the plants');
  await page.press('#quick-input', 'Enter');
  await confirmTaskWindow(page); // Enter opens Log completed task
  const areaBefore = await getCategoryHours(page, 'general');

  // Into a session at 23:30, the clock paused: minutes pass only when told.
  await clickRowTool(page, '.task-focus-btn');
  await startFocusSession(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000);
  const minutes = (n) => page.clock.fastForward(n * MIN);
  const work = async () => { await page.click('.focus-notes-input'); await page.keyboard.type('x'); };
  await minutes(20); await work();
  await minutes(20); await work(); // past midnight: the minute check has run
  await minutes(15);

  check('past midnight, the session\'s day stays open', await openDay(), day0);
  check('…the session is still on screen, with no day-start modal over it', await page.evaluate(() => [
    !!document.querySelector('body > .focus-fullscreen-overlay'), !!document.querySelector('.day-modal'),
  ]), [true, false]);

  await page.click('.focus-done-btn');
  await page.clock.resume(); // the exit screen comes after a transition
  await page.waitForSelector('.focus-pct-slider');
  const weekday = await page.evaluate((d) => new Date(`${d}T12:00:00`).toLocaleDateString([], { weekday: 'long' }), day0);
  check('the wrap-up says the session counts on the day it began', await page.evaluate(() =>
    document.querySelector('.focus-day-note')?.textContent || ''), `No judgment — just honest. It's past midnight, so this session counts on ${weekday}, the day it began.`);
  await page.evaluate(() => {
    const s = document.querySelector('.focus-pct-slider');
    s.value = '100';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.click('.focus-exit-actions .focus-entry-start');
  await page.waitForSelector('.day-modal');

  check('saved: now the new day starts', (await openDay()) > day0, true);
  const archived = await page.evaluate((d) => {
    const h = JSON.parse(localStorage.getItem('daybyday_history') || '[]');
    const day = h.find((x) => x.date === d);
    const s = day.focusSessions[0];
    return {
      days: h.length,
      goalMins: Math.round(day.goals.find((g) => g.name === 'Late essay').hours * 60),
      sessionMins: s.focusMins,
      startedAt: typeof s.startedAt === 'number' && s.startedAt < new Date(`${d}T23:59:59`).getTime(),
      quickDone: (day.quickDone || []).map((q) => q.name),
    };
  }, day0);
  check('all of it, before and after midnight, goes to the task on its own day (55 min)',
    [archived.goalMins, archived.sessionMins], [55, 55]);
  check('…and the session records when it began', archived.startedAt, true);
  check('…and to the life area', Math.round((await getCategoryHours(page, 'general') - areaBefore) * 60), 55);
  check('the archived day keeps its "Done Today"', archived.quickDone, ['Watered the plants']);
  check('nothing trimmed: 35 old days + this one', archived.days, 36);
});
