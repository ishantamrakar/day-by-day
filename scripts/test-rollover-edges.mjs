// Day rollover edge cases: the clock going backwards, and waking from sleep.
//
// Why this exists (2026-12): rollover fired whenever the stored date differed
// from today, including when today was EARLIER, after flying west or a manual
// clock change. The app then started a fresh "earlier" day, and saving it
// deleted that date's stored tasks; returning to the later date did the same
// to the tasks stored there. Also, after a laptop slept across midnight, the
// once-a-minute check left up to a minute in which work landed on yesterday.
//
// Both paths are driven: a reload (loadState at boot) and the tab staying open
// (checkForNewDay), using Playwright's fake clock.
import { runSuite, addGoal, booted } from './harness.mjs';

const HOUR = 3600 * 1000;

// Local YYYY-MM-DD for `offset` days from the page's own "now".
const pageDate = (page, offset = 0) => page.evaluate((o) => {
  const d = new Date();
  d.setDate(d.getDate() + o);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, offset);

// A timestamp `offset` days from the page's current (fake) date, at hh:mm local time.
const at = (page, offset, hh, mm = 0) => page.evaluate(({ o, h, m }) => {
  const d = new Date();
  d.setDate(d.getDate() + o);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}, { o: offset, h: hh, m: mm });

// Write a stored day through the legacy keys and reload, as if the app had
// last been closed on `day.date`. The store is rebuilt from them at boot.
async function seed(page, day) {
  await page.evaluate((d) => {
    localStorage.clear();
    localStorage.setItem('daybyday_data', JSON.stringify(Object.assign({
      goals: [], distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }, d)));
    localStorage.setItem('daybyday_sidebar', 'collapsed');
  }, day);
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
}

const reload = async (page) => {
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
};

const stateDate = (page) => page.evaluate(() => window.DayByDayApp.getState().date);
const goalNames = (page) => page.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name));
const modalOpen = (page) => page.evaluate(() => !!document.querySelector('.day-modal'));

// Names of the tasks the persisted store holds for `date`.
const storedDay = (page, date) => page.evaluate((d) => {
  const s = JSON.parse(localStorage.getItem('daybyday_store') || '{}');
  return ((s.days || {})[d] || []).map((id) => s.entities[id]).filter(Boolean).map((e) => e.name);
}, date);

const archivedDates = (page) => page.evaluate(() =>
  JSON.parse(localStorage.getItem('daybyday_history') || '[]').map((d) => d.date));

async function clickModalButton(page, label) {
  await page.evaluate((l) => {
    const b = [...document.querySelectorAll('.day-modal button')].find((x) => x.textContent.includes(l));
    if (b) b.click();
  }, label);
}

// ════ 1. Clock goes backwards, app reloaded ════
await runSuite('Rollover: the clock goes backwards (reload)', 8314, async ({ page, check }) => {
  await page.clock.install({ time: await at(page, -1, 10) });
  await reload(page);
  const dayBefore = await pageDate(page, 0);
  await seed(page, { date: dayBefore, goals: [{ name: 'Yesterday work', hours: 1, progress: 100, category: 'career' }] });

  console.log('  — next morning: an ordinary rollover');
  await page.clock.setSystemTime(await at(page, 1, 10));
  await reload(page);
  const day = await pageDate(page, 0);
  check('rolled forward to the new day', await stateDate(page), day);
  await clickModalButton(page, 'Start fresh');
  await addGoal(page, 'Today work');
  check('today has its goal', await goalNames(page), ['Today work']);

  console.log('  — clock set back a day (flew west), reload');
  await page.clock.setSystemTime(await at(page, -1, 12));
  await reload(page);
  check('stays on the later day', await stateDate(page), day);
  check('today\'s goal is still there', await goalNames(page), ['Today work']);
  check('no day-transition modal', await modalOpen(page), false);
  check('the later day is not archived early', (await archivedDates(page)).includes(day), false);
  check('the earlier day\'s stored tasks are untouched', await storedDay(page, dayBefore), ['Yesterday work']);
  check('the later day\'s stored tasks are untouched', await storedDay(page, day), ['Today work']);

  console.log('  — clock catches up again');
  await page.clock.setSystemTime(await at(page, 1, 13));
  await reload(page);
  check('still the same day', await stateDate(page), day);
  check('goal survived the round trip', await goalNames(page), ['Today work']);

  console.log('  — the next real midnight still rolls over');
  await page.clock.setSystemTime(await at(page, 1, 9));
  await reload(page);
  check('rolled to the day after', await stateDate(page), await pageDate(page, 0));
  check('modal offers the day that ended', await modalOpen(page), true);
  check('that day is archived once', (await archivedDates(page)).filter((d) => d === day).length, 1);
});

// ════ 2. Clock goes backwards with the tab open ════
await runSuite('Rollover: the clock goes backwards (tab open)', 8315, async ({ page, check }) => {
  await page.clock.install({ time: await at(page, 0, 10) });
  await reload(page);
  const day = await pageDate(page, 0);
  await seed(page, { date: day, goals: [{ name: 'Today work', hours: 0.5, progress: 40, category: 'career' }] });

  await page.clock.setSystemTime(await at(page, -1, 10));
  // Jump two minutes, firing the once-a-minute check. fastForward, not runFor:
  // runFor plays every animation frame of the two minutes (40s of this suite).
  await page.clock.fastForward(2 * 60 * 1000);
  check('stays on the later day', await stateDate(page), day);
  check('goal is still there', await goalNames(page), ['Today work']);
  check('no day-transition modal', await modalOpen(page), false);
  check('stored tasks untouched', await storedDay(page, day), ['Today work']);
});

// ════ 3. Laptop asleep across midnight ════
// setSystemTime moves the clock without firing timers: exactly what a sleeping
// laptop looks like to the page. Waking must roll over at once, not up to a
// minute later.
await runSuite('Rollover: waking from sleep across midnight', 8316, async ({ page, check }) => {
  const wakeOn = async (label, fire) => {
    await page.clock.setSystemTime(await at(page, 0, 23, 50));
    await reload(page);
    const day = await pageDate(page, 0);
    await seed(page, { date: day, goals: [{ name: 'Unfinished', hours: 1, progress: 30, category: 'career' }] });
    await page.clock.setSystemTime((await at(page, 0, 23, 50)) + 8 * HOUR);
    await page.evaluate(fire);
    check(`${label}: rolled over at once`, await stateDate(page), await pageDate(page, 0));
    check(`${label}: modal shows the night before`, await modalOpen(page), true);
    await clickModalButton(page, 'Start fresh');
    await page.clock.setSystemTime(await at(page, -1, 23, 50)); // back to "today" for the next case
  };

  await page.clock.install({ time: await at(page, 0, 23, 50) });
  await reload(page);
  await wakeOn('tab becomes visible', () => document.dispatchEvent(new Event('visibilitychange')));
  await wakeOn('window regains focus', () => window.dispatchEvent(new Event('focus')));
  await wakeOn('page restored from cache', () => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
});
