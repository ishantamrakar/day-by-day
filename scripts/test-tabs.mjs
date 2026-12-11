// One active tab.
//
// Why this exists (2026-12): every tab kept its own copy of the day in memory
// and saved the whole store, so with two tabs open the last save silently
// erased the other tab's changes (and at midnight both showed the day modal).
// Decision: one active tab. The newest tab takes over; older tabs stop
// writing and show an overlay; "Use here" reloads and takes back over. A new
// tab doesn't take over while a focus session runs elsewhere unless asked.
//
// Tabs here are real pages in one browser context, so they share
// localStorage and Web Locks exactly as browser tabs do.
import { runSuite, addGoal, markOnboarded, newContext, noonToday } from './harness.mjs';

const overlay = (p) => p.evaluate(() => {
  const el = document.querySelector('.tab-elsewhere-overlay .tab-elsewhere-title');
  return el ? el.textContent : null;
});
const goalNames = (p) => p.evaluate(() => window.DayByDayApp.getGoals().map((g) => g.name));

async function openTab(context, url, errors) {
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
  await p.goto(url, { waitUntil: 'networkidle' });
  await ready(p);
  return p;
}

// A tab is settled once it has booted, or once it has shown the overlay
// instead of booting (a session runs elsewhere).
const ready = (p) => p.waitForFunction(() =>
  !!window.DayByDayApp || !!document.querySelector('.tab-elsewhere-overlay'));

async function useHere(p) {
  await Promise.all([
    p.waitForEvent('load'),
    p.click('.tab-elsewhere-overlay button'),
  ]);
  await ready(p);
}

const ELSEWHERE = 'Day by Day is open in another tab';
const BUSY = 'A focus session is running in another tab';

await runSuite('One active tab', 8317, async ({ page, check }) => {
  // The harness page sits in a one-page context, which can't open more tabs;
  // these tabs get a fresh context of their own (so start with clean storage).
  const url = page.url();
  const context = await newContext(page.context().browser(), { viewport: { width: 1400, height: 1000 } });
  await markOnboarded(context);
  // A fake clock, flowing as normal, so the inactive tab's timers can be run
  // ahead below. One clock for the whole context: every tab shares it.
  await context.clock.install({ time: noonToday() });
  const errors = [];
  const a = await openTab(context, url, errors);
  await a.evaluate(() => localStorage.setItem('daybyday_sidebar', 'collapsed'));

  check('a lone tab is active', await overlay(a), null);
  await addGoal(a, 'From tab A');

  console.log('  — open a second tab');
  const b = await openTab(context, url, errors);
  check('the new tab is active', await overlay(b), null);
  check('it sees the first tab\'s work', await goalNames(b), ['From tab A']);
  check('the first tab shows the overlay', await overlay(a), ELSEWHERE);

  await a.evaluate(() => window.DayByDayApp.storageSet('daybyday_probe', 'stale'));
  check('the first tab can no longer write',
    await b.evaluate(() => localStorage.getItem('daybyday_probe')), null);

  await addGoal(b, 'From tab B');
  const storedAfterB = await b.evaluate(() => localStorage.getItem('daybyday_store'));
  // The inactive tab's timers keep running; none of them may save. Jumping two
  // minutes fires every timer due by then, the once-a-minute new-day check
  // included. fastForward, not runFor: runFor plays every animation frame of
  // those two minutes in every tab, and took the suite from 17s to over a minute.
  await context.clock.fastForward(2 * 60 * 1000);
  check('the inactive tab never overwrites the store',
    await b.evaluate(() => localStorage.getItem('daybyday_store')) === storedAfterB, true);

  console.log('  — "Use here" in the first tab');
  await useHere(a);
  check('it is active again', await overlay(a), null);
  check('and reloaded with both tabs\' work', await goalNames(a), ['From tab A', 'From tab B']);
  check('the second tab now shows the overlay', await overlay(b), ELSEWHERE);

  console.log('  — a focus session is running in the active tab');
  await a.evaluate(() => {
    const s = window.DayByDayApp.getState();
    localStorage.setItem('daybyday_focus_session', JSON.stringify({
      date: s.date, goalName: 'From tab A', category: null,
      sessionStartTime: Date.now() - 20 * 60 * 1000, savedAt: Date.now(), sessionNotes: [],
    }));
  });
  const c = await openTab(context, url, errors);
  check('a new tab does not take over mid-session', await overlay(c), BUSY);
  check('and does not boot', await c.evaluate(() => typeof window.DayByDayApp), 'undefined');
  check('the session\'s tab stays active', await overlay(a), null);

  console.log('  — reloading the active tab mid-session (crash recovery)');
  await a.reload({ waitUntil: 'networkidle' });
  await ready(a);
  check('a reload of the active tab keeps it active', await overlay(a), null);
  check('and offers to pick the session up',
    await a.evaluate(() => !!document.querySelector('.focus-restore-overlay')), true);

  console.log('  — "Use here" anyway in the new tab');
  await useHere(c);
  check('the new tab takes over', await overlay(c), null);
  check('and offers to pick the session up there',
    await c.evaluate(() => !!document.querySelector('.focus-restore-overlay')), true);
  check('the session\'s old tab shows the overlay', await overlay(a), ELSEWHERE);

  check('no errors in any tab', errors, []);
  await context.close();
});
