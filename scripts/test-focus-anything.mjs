// A focus session on something that isn't in the Top 5 (maintainer,
// 2026-12-28): a life area, a name if you like, and Start.
//
// Why this exists: every part of a session assumed a Top 5 task and found it by
// name. For a session that has none, that loses the hours (nothing to credit),
// or credits a task that happens to share the name: on save, after a crash, on
// a delete and on its undo. Its hours belong to an entry in Done today, through
// the hours door like any others.
import { runSuite, booted, startFocusSession, newContext, markOnboarded, settled } from './harness.mjs';
import { sessionReturns } from '../js/core/journal.js';
import { doneEntryFor } from '../js/core/done-today.js';
import { retireSessionIntoDay, retireStaleFocusSession, configureStorage } from '../js/core/sessions.js';

const MIN = 60 * 1000;
const CATEGORIES = [
  { id: 'fitness', name: 'Fitness', icon: 'barbell', color: '#3a86ff', totalHours: 0 },
  { id: 'career', name: 'Career', icon: 'briefcase', color: '#2D6A4F', totalHours: 5 },
  { id: 'chores', name: 'Chores', icon: 'broom', color: '#f4a261', totalHours: 0 },
  { id: 'old', name: 'Old hobby', icon: 'star', color: '#7b2d8b', totalHours: 0, archived: true },
];

await runSuite('Focus on anything', 8363, async ({ page, check }) => {
  // ── The rules ──
  const list = [{ name: 'Reading', category: null, hours: 0 }];
  check('the same name and area is one entry; another area is its own', [
    doneEntryFor(list, ' reading', 'general') === list[0], doneEntryFor(list, 'Reading', 'career') === list[1], list.length,
  ], [true, true, 2]);
  const goals = [{ name: 'Reading', hours: 2 }, { name: 'Email', hours: 1 }];
  check('deleting one never takes hours from the task with its name', [
    sessionReturns({ quick: true, doneId: 'q', goalName: 'Reading', goalIndex: -1, goalHoursAdded: 0.5 }, goals, [{ name: 'Renamed', ledgerId: 'q', hours: 0.75 }]),
    sessionReturns({ quick: true, doneId: 'q', goalName: 'Reading', goalIndex: -1, goalHoursAdded: 0.5 }, goals, []),
  ], [[{ goalIndex: -1, doneIndex: 0, hours: 0.5 }], [{ goalIndex: -1, doneIndex: -1, hours: 0 }]]);
  // Closed by itself on its own day: both ways that happens.
  const began = new Date('2026-03-04T20:00:00').getTime();
  const snap = { date: '2026-03-04', quick: true, goalName: 'Reading', category: 'career', sessionStartTime: began, lastCheckpoint: began + 45 * MIN };
  const credit = (item, h) => { item.hours += h; item.ledgerId = item.ledgerId || 'new'; return h; };
  const dayOf = () => ({ date: '2026-03-04', goals: [{ name: 'Reading', category: 'career', hours: 0 }] });
  const seen = d => [d.goals[0].hours, d.quickDone.map(q => [q.name, q.category, q.hours]), d.focusSessions.map(s => [s.quick, s.doneId, s.focusMins])];
  const closed = [[0, [['Reading', 'career', 0.75]], [[true, 'new', 45]]]];
  const live = dayOf();
  retireSessionIntoDay(live, snap, { credit }, began + 5 * 60 * MIN);
  const saved = {};
  configureStorage({ get: () => null, set: (k, v) => { saved[k] = JSON.parse(v); }, remove: () => {} });
  retireStaleFocusSession(snap, { loadHistory: () => [dayOf()], credit }, began + 3 * 24 * 60 * MIN);
  check('one closed by itself keeps its hours, in Done today', [seen(live), seen(saved.daybyday_history[0])], [closed[0], closed[0]]);

  // ── The page ──
  const ten = await page.evaluate(() => { const d = new Date(); d.setHours(10, 0, 0, 0); return d.getTime(); });
  await page.clock.install({ time: ten });
  const seed = async (p, { tasks = [], extra = {} } = {}) => {
    await p.evaluate(({ tasks, extra, categories }) => {
      const d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      localStorage.clear();
      localStorage.setItem('daybyday_sidebar', 'collapsed');
      const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      put('daybyday_categories', categories);
      put('daybyday_data', { date, goals: tasks, distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [], focusCategoryIds: ['career'] });
      Object.entries(extra).forEach(([k, v]) => put(k, v));
    }, { tasks, extra, categories: CATEGORIES });
    await p.reload({ waitUntil: 'networkidle' });
    await booted(p);
  };
  const task = (name, category = 'career') => ({ name, hours: 0, progress: 0, category });
  const openStart = async () => {
    await page.click('[data-add-sheet]:visible');
    await page.click('.add-sheet-item[data-add="focus"]');
  };
  const pickAndStart = async (area, name) => {
    await page.click(`.focus-anything [data-cat-id="${area}"]`);
    if (name) await page.fill('.focus-anything input', name);
    await page.click('.focus-anything-start');
    await startFocusSession(page);
  };
  const wrapUp = async (mins, pct = 100) => {
    // An hour with no activity asks "Still working on this?": a click halfway.
    await page.clock.fastForward((mins / 2) * MIN);
    await page.click('.focus-ambient-name');
    await page.clock.fastForward((mins / 2) * MIN);
    await page.click('.focus-done-btn');
    await page.waitForSelector('.focus-exit-screen .focus-pct-slider');
    await page.evaluate((v) => {
      const s = document.querySelector('.focus-pct-slider');
      s.value = v;
      s.dispatchEvent(new Event('input', { bubbles: true }));
    }, pct);
  };
  const gone = () => page.waitForSelector('body > .focus-fullscreen-overlay', { state: 'detached' });
  const save = async () => { await page.click('.focus-exit-actions .focus-entry-start'); await gone(); };
  // Everything a session can touch, from what's saved, and whether it adds up.
  const kept = () => page.evaluate(() => {
    const a = window.DayByDayApp, d = JSON.parse(localStorage.getItem('daybyday_data'));
    const areas = JSON.parse(localStorage.getItem('daybyday_categories'));
    return {
      done: d.quickDone.map((q) => [q.name, q.category, q.hours]),
      tasks: d.goals.map((g) => [g.name, g.hours]),
      areas: Object.fromEntries(areas.filter((c) => ['fitness', 'career', 'chores'].includes(c.id)).map((c) => [c.id, c.totalHours])),
      sessions: d.focusSessions.length,
      drift: d.distractions.map((x) => x.hours),
      wrong: a.reconcileHours().length,
    };
  });
  const nothing = { done: [], tasks: [], areas: { fitness: 0, career: 5, chores: 0 }, sessions: 0, drift: [], wrong: 0 };

  console.log('  — with an empty Top 5');
  await seed(page);
  await openStart();
  check('Start focus goes straight to the areas: today\'s focus first, none picked, no archived one', await page.evaluate(() => ({
    areas: [...document.querySelectorAll('.focus-anything [data-cat-id]')].map((c) => c.dataset.catId),
    picked: document.querySelectorAll('.focus-anything .selected').length,
    canStart: !document.querySelector('.focus-anything-start').disabled,
    typing: document.activeElement.tagName === 'INPUT',
  })), { areas: ['career', 'fitness', 'relationships', 'chores', 'general'], picked: 0, canStart: false, typing: false });
  await page.keyboard.press('Escape');
  check('Escape closes it', await page.locator('.focus-anything').count(), 0);
  await openStart();
  await page.click('.focus-anything [data-cat-id="fitness"]');
  await page.click('.focus-anything-start');
  await page.waitForSelector('.focus-intention-screen');
  check('it opens at the session\'s first question, named after the area', await page.textContent('.focus-entry-task'), 'Fitness');
  await startFocusSession(page);
  check('the garden at its foot is there for it', await page.locator('.garden-focus').count(), 1);
  await wrapUp(60, 75);
  await save();
  check('saved: a Done today entry with its focused hours, nothing in the Top 5, the rest drifted', await kept(),
    { ...nothing, done: [['Fitness', 'fitness', 0.75]], areas: { fitness: 0.75, career: 5, chores: 0 }, sessions: 1, drift: [0.25] });
  check('…recorded as a focus session\'s time', await page.evaluate(() => {
    const s = window.DayByDayApp.getState().focusSessions[0];
    return window.DayByDayApp.getLedger().filter((e) => e.kind === 'quick').map((e) => [e.source, e.sessionId === s.id, e.delta100]);
  }), [['timer', true, 75]]);
  check('…and shown on Today', [await page.textContent('#done-list .done-item-name'), await page.locator('.focus-session-entry').count()], ['Fitness', 1]);

  console.log('  — the same thing again, then discard');
  await openStart();
  await pickAndStart('fitness');
  await wrapUp(30);
  await save();
  const twice = { ...nothing, done: [['Fitness', 'fitness', 1.25]], areas: { fitness: 1.25, career: 5, chores: 0 }, sessions: 2, drift: [0.25] };
  check('a second session adds to the same entry', await kept(), twice);
  await openStart();
  await pickAndStart('chores', 'Shed');
  await wrapUp(30);
  await page.click('.focus-quiet-btn:text-is("Discard this session")');
  await page.click('.focus-discard-yes');
  await gone();
  check('discarded: nothing anywhere', [await kept(), await page.evaluate(() => localStorage.getItem('daybyday_focus_session'))], [twice, null]);
  await openStart();
  await pickAndStart('chores', 'Shed');
  await wrapUp(30, 0);
  await save();
  check('no focused time: the session is kept, but nothing counts as done',
    await kept().then((k) => [k.done.length, k.sessions, k.drift]), [1, 3, [0.75]]);

  console.log('  — delete and undo');
  await seed(page);
  for (const pct of [50, 100]) { // the first one drifts too
    await openStart();
    await pickAndStart('fitness', 'Swim');
    await wrapUp(60, pct);
    await save();
  }
  await openStart();
  await pickAndStart('career', 'Reading');
  await wrapUp(60, 50);
  await save();
  const all = { ...nothing, done: [['Swim', 'fitness', 1.5], ['Reading', 'career', 0.5]], areas: { fitness: 1.5, career: 5.5, chores: 0 }, sessions: 3, drift: [1] };
  check('three sessions, two entries', await kept(), all);
  // Newest first: Reading, then Swim twice. Deletes and undo finish in their handlers.
  const del = (n) => page.evaluate((i) => document.querySelectorAll('.focus-session-entry .task-delete')[i].click(), n);
  const undo = () => page.keyboard.press('Control+z');
  await del(1);
  check('deleting one of two takes its own hours out of the entry', (await kept()).done, [['Swim', 'fitness', 0.5], ['Reading', 'career', 0.5]]);
  await undo();
  check('…and undo puts them back', await kept(), all);
  await del(2); await undo(); await del(2);
  check('deleted, undone and deleted again takes its drift once', (await kept()).drift, [0.5]);
  await del(1);
  check('deleting the last one takes the entry too', await kept(),
    { ...nothing, done: [['Reading', 'career', 0.5]], areas: { fitness: 0, career: 5.5, chores: 0 }, sessions: 1, drift: [0.5] });
  await undo(); await undo();
  check('…and undo brings it back in its place', await kept(), all);
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  await del(1); await del(1);
  check('the same after a reload', (await kept()).done, [['Reading', 'career', 0.5]]);
  // One the user logged themselves stays, time or not.
  await page.evaluate(() => window.DayByDayApp.getState().quickDone.push({ name: 'Bins', category: 'chores', hours: 0 }));
  await openStart();
  await pickAndStart('chores', 'Bins');
  await wrapUp(30);
  await save();
  await del(0);
  check('an entry you logged yourself stays when its session goes', (await kept()).done, [['Reading', 'career', 0.5], ['Bins', 'chores', 0]]);

  console.log('  — a Top 5 task with the same name, and shared time');
  await seed(page, { tasks: [task('Reading'), task('Email', 'chores')] });
  await openStart();
  check('with tasks it asks: each one, then something else', await page.locator('.row-menu-action').allTextContents(), ['Reading', 'Email', 'Something else…']);
  // A phone's bottom sheet on a computer looked out of place (maintainer, 2026-12-28).
  await settled(page);
  const box = (p) => p.evaluate(() => { const r = document.querySelector('.row-menu-sheet').getBoundingClientRect(), b = [...document.querySelectorAll('[data-add-sheet]')].find((x) => x.offsetParent || x.getClientRects().length).getBoundingClientRect(); return { beside: r.left > b.right && r.left - b.right < 40 && Math.abs(r.top - b.top) < 60, bottom: Math.round(innerHeight - r.bottom) }; });
  const at = await box(page);
  check('…in a panel beside the +, not at the foot of the screen', [at.beside, at.bottom > 100, await page.isVisible('.row-menu-cancel'), await page.isVisible('.row-menu-x')], [true, true, false, true]);
  await page.click('.row-menu-action:text-is("Something else…")');
  await pickAndStart('career', 'Reading');
  // Mid-session, the tab dies.
  await page.clock.fastForward(40 * MIN);
  await page.click('.focus-ambient-name'); // a checkpoint
  await page.clock.fastForward(15 * 1000); // and its save
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  await page.click('.focus-restore-overlay .focus-idle-btn--primary');
  await page.waitForSelector('.focus-ambient-screen .focus-col-right');
  await page.click('.focus-share-card .focus-tool-btn');
  check('back in it, both tasks can share its time, the one with its name too',
    await page.locator('.focus-share-card .focus-entry-tag').allTextContents(), ['Reading', 'Email']);
  await page.click('.focus-share-card .focus-entry-tag:has-text("Email")');
  await wrapUp(20);
  // Waits for the line itself: it's written on the next frame.
  await page.waitForFunction(() => document.querySelector('.focus-growth-line').textContent);
  check('the wrap-up says what it grew, in its own area', await page.textContent('.focus-growth-line'), 'Your seed is a seedling now.');
  await save();
  const [q, s] = await page.evaluate(() => { const d = window.DayByDayApp.getState(); return [d.quickDone[0], d.focusSessions[0]]; });
  check('shared evenly: half to Done today, half to Email, none to the task with its name',
    [await kept(), q.hours, s.shares.map((x) => [x.goalName, x.category, x.hoursAdded])],
    [{ ...nothing, done: [['Reading', 'career', 0.5]], tasks: [['Reading', 0], ['Email', 0.5]], areas: { fitness: 0, career: 5.5, chores: 0.5 }, sessions: 1 },
      0.5, [['Reading', 'career', 0.5], ['Email', 'chores', 0.5]]]);
  const shared = await kept();
  await del(0);
  check('deleting it hands both shares back', await kept(), { ...nothing, tasks: [['Reading', 0], ['Email', 0]] });
  await undo();
  check('…and undo restores both', await kept(), shared);
  await page.click('#goals-list .task-focus-btn');
  check('the row\'s own play button still starts at once', await page.textContent('.focus-entry-task'), 'Reading');
  await page.click('.focus-fullscreen-close');

  console.log('  — left overnight');
  const past = await page.evaluate(() => {
    const at = (n, h) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d; };
    const date = (n) => { const d = at(n, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    return { d1: date(1), at1: at(1, 20).getTime(), d2: date(2), at2: at(2, 20).getTime() };
  });
  const night = (date, at) => ({ date, quick: true, goalName: 'Reading', category: 'career', sessionStartTime: at, lastCheckpoint: at + 60 * MIN, savedAt: at + 60 * MIN, sessionNotes: [] });
  const blank = { distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [] };
  const archived = (date) => page.evaluate((d) => {
    const day = JSON.parse(localStorage.getItem('daybyday_history')).find((x) => x.date === d);
    return { tasks: day.goals.map((g) => g.hours), done: day.quickDone.map((x) => [x.name, x.category, x.hours]), sessions: day.focusSessions.length };
  }, date);
  await seed(page, { extra: {
    daybyday_data: { ...blank, date: past.d1, goals: [task('Reading')], focusCategoryIds: ['career'] },
    daybyday_focus_session: night(past.d1, past.at1),
  } });
  check('last night\'s is still open the next morning', await page.textContent('.focus-restore-overlay .focus-idle-title'), 'Your session from last night is still open');
  await page.click('.focus-restore-overlay .focus-idle-btn:has-text("Wrap it up")');
  await page.waitForSelector('.focus-exit-screen .focus-pct-slider');
  await page.evaluate(() => { const r = document.querySelector('.focus-pct-slider'); r.value = 100; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await save();
  await page.waitForSelector('.day-modal');
  const filed = { tasks: [0], done: [['Reading', 'career', 1]], sessions: 1 };
  check('…and counts on the day it began, in that day\'s Done today', [await archived(past.d1), (await kept()).wrong, (await kept()).areas.career], [filed, 0, 6]);

  // Older than the open day: closed by itself, then looked at in History.
  await seed(page, { extra: {
    daybyday_history: [{ ...blank, date: past.d2, goals: [task('Reading')] }],
    daybyday_focus_session: night(past.d2, past.at2),
  } });
  check('a stale one is filed on its own day', [await archived(past.d2), (await kept()).areas.career, await page.locator('.focus-restore-overlay').count()], [filed, 6, 0]);
  await page.evaluate(() => { location.hash = '#history'; });
  await page.waitForSelector('#history-panel .history-day-nav');
  await page.click('.history-day-step[data-step="prev"]'); // yesterday, always, though it's empty
  await page.click('.history-day-step[data-step="prev"]');
  check('History shows it: on the timeline and in Done Today', await page.evaluate(() => [
    document.querySelector('.history-session .history-session-name').textContent,
    document.querySelector('[data-list="Done Today"] .history-day-item').textContent,
  ]), ['Reading', 'Reading1h']);
  await page.click('.history-review-fix');
  await page.fill('.history-correct-hours', '0');
  await page.fill('.history-correct-mins', '30');
  await page.fill('.history-correct-reason', 'Dinner');
  await page.click('.history-correct-save');
  check('correcting it corrects that entry, not the task with its name', await page.evaluate(() => [
    document.querySelector('[data-list="Done Today"] .history-day-item-hours').textContent,
    document.querySelector('[data-list="Top 5"] .history-day-item-hours').textContent,
  ]), ['30m', '']);

  console.log('  — phone');
  const context = await newContext(page.context().browser(), { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await context.newPage();
  await markOnboarded(p);
  await p.goto(page.url(), { waitUntil: 'networkidle' });
  await seed(p, { tasks: [task('Email', 'chores')] });
  await p.tap('#dock-bar .dock-bar-add');
  await p.tap('.add-sheet-item[data-add="focus"]');
  await settled(p);
  check('…at the foot of a phone, in reach', [(await box(p)).bottom, await p.isVisible('.row-menu-cancel'), await p.isVisible('.row-menu-x')], [0, true, false]);
  await p.tap('.row-menu-action:text-is("Something else…")');
  await p.waitForSelector('.focus-anything');
  await settled(p);
  check('the keyboard stays down, and it all fits', await p.evaluate(() => {
    const r = document.querySelector('.focus-anything').getBoundingClientRect();
    return [document.activeElement.tagName, !!document.querySelector('.keyboard-stand-in'), r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
      [...document.querySelectorAll('.focus-anything [data-cat-id]')].every((c) => c.getBoundingClientRect().height >= 44)];
  }), ['BUTTON', false, true, true]);
  await p.tap('.focus-anything [data-cat-id="career"]');
  check('two taps are enough: picking an area leaves the keyboard down too', await p.evaluate(() => document.activeElement.tagName), 'BUTTON');
  await p.tap('.focus-anything-start');
  await p.waitForSelector('.focus-intention-screen');
  check('…and the session begins', await p.textContent('.focus-entry-task'), 'Career');
  await context.close();
});
