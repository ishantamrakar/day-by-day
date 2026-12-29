// The hours record (js/core/ledger.js): every change to tracked hours is
// recorded, and the record adds up.
//
// Why this exists: the maintainer's rule (2026-12-10), no tracked time is
// ever lost or changed without a record. Before the record, ~19 code paths
// changed hours with a bare `+=` and a separate area update that clamped at
// zero: nothing said when or why, a focus session's distraction time skipped
// its life area while typed distraction time didn't, and deleting a
// distraction left its hours in the area. This checks that each family of
// ways hours change writes the right entry (source, kind, day, amount) and
// that the totals reconcile after each. The harness also reconciles after
// every suite (scripts/harness.mjs), which catches a path this file misses.
//
// Clicks, key presses and Undo here change hours inside their handlers, so
// each is done when the call returns; nothing waits for them.
import { runSuite, booted, pickTime } from './harness.mjs';
import {
  toHundredths, cappedGain100, makeEntry, applyEntry, sumByCategory, sumByEntity, sumByDay,
  openingEntries, reconcile,
} from '../js/core/ledger.js';

const round = (n) => Math.round(n * 100) / 100;

// ── The rules, checked directly ──────────────────────────────────────
await runSuite('Hours record: the rules', 8324, async ({ check }) => {
  check('hundredths: whole numbers, no float drift', [toHundredths(0.1 + 0.2), toHundredths(1.25), toHundredths(null)], [30, 125, 0]);
  check('the 24h cap: the gain stops at 24', [cappedGain100(23.5, 1), cappedGain100(24, 1), cappedGain100(2, 1.25)], [50, 0, 125]);

  let threw = false;
  try { makeEntry({ day: '2026-12-10', kind: 'task', delta100: 1, source: 'oops' }); } catch (e) { threw = true; }
  check('an unknown source is refused, not written', threw, true);
  threw = false;
  try { makeEntry({ day: '2026-12-10', kind: 'task', delta100: 0.5, source: 'hand' }); } catch (e) { threw = true; }
  check('a fractional hundredth is refused', threw, true);

  const item = { name: 'Essay', hours: 1.1 };
  const cat = { id: 'career', totalHours: 10 };
  applyEntry(makeEntry({ day: 'd1', kind: 'task', entity: 'L1', delta100: 20, source: 'hand', category: 'career' }), { item, category: cat });
  check('an entry moves the item and its area by the same amount', [item.hours, cat.totalHours], [1.3, 10.2]);
  applyEntry(makeEntry({ day: 'd1', kind: 'task', entity: 'L1', delta100: -30, source: 'move', category: 'career', noItem: true }), { item, category: cat });
  check('noItem: the area only', [item.hours, cat.totalHours], [1.3, 9.9]);

  const entries = [
    makeEntry({ day: 'd1', kind: 'area', delta100: 1000, source: 'opening', category: 'career', noItem: true }),
    makeEntry({ day: 'd1', kind: 'task', entity: 'L1', delta100: 100, source: 'opening', category: 'career', noArea: true }),
    makeEntry({ day: 'd1', kind: 'task', entity: 'L1', delta100: 50, source: 'hand', category: 'career' }),
    makeEntry({ day: 'd2', kind: 'distraction', entity: 'L2', delta100: 25, source: 'timer', category: 'general' }),
  ];
  check('sums by area skip item-only entries', sumByCategory(entries), { career: 1050, general: 25 });
  check('sums by item skip area-only entries', sumByEntity(entries), { L1: 150, L2: 25 });
  check('sums by day leave the opening balance out', sumByDay(entries), { d1: 50, d2: 25 });

  const cats = [{ id: 'career', totalHours: 10.5 }, { id: 'general', totalHours: 0.25 }];
  const items = [
    { item: { name: 'Essay', hours: 1.5, ledgerId: 'L1' }, kind: 'task' },
    { item: { name: 'Phone', hours: 0.25, ledgerId: 'L2' }, kind: 'distraction' },
    { item: { name: 'Empty', hours: 0 }, kind: 'task' },
  ];
  check('it adds up: no mismatches', reconcile(entries, { categories: cats, items }), []);
  check('an area off by a hundredth is caught', reconcile(entries, { categories: [{ id: 'career', totalHours: 10.51 }, cats[1]], items })
    .map((m) => m.what), ['area']);
  check('an item changed without a record is caught', reconcile(entries, { categories: cats, items: [{ item: { name: 'Essay', hours: 2, ledgerId: 'L1' }, kind: 'task' }] })
    .map((m) => m.what), ['item']);
  check('hours on an item with no record at all are caught', reconcile(entries, { categories: cats, items: [{ item: { name: 'New', hours: 1 }, kind: 'quick' }] })
    .map((m) => m.what), ['untracked item']);
  check('two live items sharing one record are caught', reconcile(entries, { categories: cats, items: [items[0], items[0]] })
    .map((m) => m.what), ['duplicate item']);
  // The clamp at zero is gone (2026-12-10): a total below zero is shown, not hidden.
  check('a negative area total is caught even when the record agrees', reconcile([
    makeEntry({ day: 'd1', kind: 'task', entity: 'L9', delta100: -100, source: 'delete', category: 'fitness', noItem: true }),
  ], { categories: [{ id: 'fitness', totalHours: -1 }], items: [] }).map((m) => m.what), ['negative area']);

  const opening = openingEntries({
    categories: [{ id: 'career', name: 'Career', totalHours: 12 }, { id: 'general', totalHours: 0 }],
    items: [{ item: { name: 'Essay', hours: 2, category: 'career' }, kind: 'task' }, { item: { name: 'Zero', hours: 0 }, kind: 'task' }],
    day: 'd1',
  });
  check('the opening balance: one entry per area with hours, one per item with hours',
    opening.map((e) => [e.kind, e.category, e.delta100, !!e.noArea, !!e.noItem]),
    [['area', 'career', 1200, false, true], ['task', 'career', 200, true, false]]);
});

// ── Every way hours change, through the real UI ──────────────────────
await runSuite('Hours record: every way hours change', 8325, async ({ page, check }) => {
  const today = await page.evaluate(() => window.DayByDayApp.getState().date);
  // Pre-ledger data: no daybyday_ledger key. The boot writes the opening balance.
  await page.evaluate((d) => {
    localStorage.clear();
    localStorage.setItem('daybyday_sidebar', 'collapsed');
    localStorage.setItem('daybyday_categories', JSON.stringify([
      { id: 'career', name: 'Career', emoji: '💼', color: '#2D6A4F', totalHours: 10 },
      { id: 'fitness', name: 'Fitness', emoji: '💪', color: '#3a86ff', totalHours: 0 },
      { id: 'general', name: 'General', emoji: '⚡', color: '#8d99ae', totalHours: 0.5 },
    ]));
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: d, successes: [], failures: [], quickDone: [], focusSessions: [],
      goals: [{ name: 'Write chapter', hours: 1, progress: 20, category: 'career' }],
      distractions: [{ name: 'Phone', hours: 0.5, category: 'general' }],
    }));
    localStorage.setItem('daybyday_backlog', JSON.stringify([{ name: 'Shelved', hours: 0.75, category: 'career' }]));
  }, today);
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);

  const ledger = () => page.evaluate(() => window.DayByDayApp.getLedger());
  const reconciled = () => page.evaluate(() => window.DayByDayApp.reconcileHours());
  const area = (id) => page.evaluate((cid) => window.DayByDayApp.getStore().categories.find((c) => c.id === cid).totalHours, id);
  const brief = (e) => ({ source: e.source, kind: e.kind, day: e.day, delta100: e.delta100, category: e.category,
    ...(e.noArea ? { noArea: true } : {}), ...(e.noItem ? { noItem: true } : {}) });
  let seen = 0;
  // The entries written since the last call.
  const fresh = async () => { const l = await ledger(); const out = l.slice(seen); seen = l.length; return out.map(brief); };
  const undo = () => page.keyboard.press('Control+z');
  const rowOf = (list, name) => `${list} :is(.task-item, .done-item, .backlog-item):has-text("${name}")`;
  // A script click: the row's buttons can be hover-only (in-row-menu).
  const clickIn = (sel, inner) => page.locator(`${sel} ${inner}`).first().evaluate((el) => el.click());
  // Through the Add time window, from the hours on the item's row.
  const addTime = async (pill, mins) => {
    await page.locator(pill).evaluate((b) => b.click());
    await pickTime(page, mins);
    await page.click('.focus-add-time-btn');
  };
  // Takes back its newest added time (or, last: its oldest).
  const removeTime = async (pill, last) => {
    await page.locator(pill).evaluate((b) => b.click());
    await page.click('.add-time-link:text-is("Change")');
    await page.locator('.add-time-remove')[last ? 'last' : 'first']().click();
    await page.click('.focus-modal-close');
  };
  const pickArea = async (rowSel, name) => {
    await clickIn(rowSel, '.cat-pill');
    await page.click(`.cat-picker-option:has-text("${name}")`);
    await page.click('.cat-picker-done-btn');
  };

  // ── 1. Opening balance from pre-ledger data ──
  check('opening balance: each area and each item with hours, once', (await fresh()).map((e) => [e.source, e.kind, e.category, e.delta100, !!e.noArea]), [
    ['opening', 'area', 'career', 1000, false],
    ['opening', 'area', 'general', 50, false],
    ['opening', 'task', 'career', 100, true],
    ['opening', 'distraction', 'general', 50, true],
    ['opening', 'task', 'career', 75, true],
  ]);
  check('…and it reconciles', await reconciled(), []);

  // ── 2. By hand: the Add time window ──
  const chapter = rowOf('#goals-list', 'Write chapter');
  await addTime(`${chapter} .goal-hours-pill`, 60);
  check('Add time: one "hand" entry on today, for the task\'s area', await fresh(),
    [{ source: 'hand', kind: 'task', day: today, delta100: 100, category: 'career' }]);
  check('…the area took it', await area('career'), 11);

  // ── 3. Added time taken back ──
  const added = (await ledger()).at(-1).id;
  await removeTime(`${chapter} .goal-hours-pill`);
  check('taken back: a "delete" for exactly that entry', [await fresh(), (await ledger()).at(-1).of === added],
    [[{ source: 'delete', kind: 'task', day: today, delta100: -100, category: 'career' }], true]);
  await undo();
  check('undo puts it back, on the task and the area', [(await fresh()).map((e) => [e.source, e.delta100]), await area('career')], [[['undo', 100]], 11]);
  await removeTime(`${chapter} .goal-hours-pill`);
  await removeTime(`${chapter} .goal-hours-pill`, true); // what it had before the record began
  await addTime(`${chapter} .goal-hours-pill`, 30);
  check('…and added again, right', (await fresh()).map((e) => [e.source, e.delta100]), [['delete', -100], ['delete', -100], ['hand', 50]]);

  // ── 4. A task filed under another area takes its hours along ──
  await pickArea(chapter, 'Fitness');
  check('change of area: out of the old, into the new, the task unchanged', await fresh(), [
    { source: 'move', kind: 'task', day: today, delta100: -50, category: 'career', noItem: true },
    { source: 'move', kind: 'task', day: today, delta100: 50, category: 'fitness', noItem: true },
  ]);
  check('…the totals moved', [await area('career'), await area('fitness')], [9, 0.5]);

  // ── 5. Distractions count toward their area, consistently ──
  const phone = rowOf('#distractions-list', 'Phone');
  await addTime(`${phone} .goal-hours-pill`, 30);
  check('time on a distraction: a "hand" entry, counted in the area', await fresh(),
    [{ source: 'hand', kind: 'distraction', day: today, delta100: 50, category: 'general' }]);
  check('…general holds them', await area('general'), 1);
  await clickIn(phone, '.task-delete');
  check('deleting a distraction takes its hours out of the area (it used to leave them)', await fresh(),
    [{ source: 'delete', kind: 'distraction', day: today, delta100: -100, category: 'general' }]);
  check('…general is back to its opening', await area('general'), 0);
  await undo();
  check('undo puts exactly that back', await fresh(),
    [{ source: 'undo', kind: 'distraction', day: today, delta100: 100, category: 'general' }]);
  check('…on the distraction and the area', [await page.evaluate(() => window.DayByDayApp.getDistractions()[0].hours), await area('general')], [1, 1]);

  // ── 6. Quick wins: logged with hours, edited, moved, deleted, undone ──
  await page.click('#add-quick-btn');
  await page.fill('.quick-add-input', 'Fixed the sink');
  await pickTime(page, 120);
  await page.click('.quick-add-actions .btn-primary');
  check('a quick win logged with hours: one "hand" entry (not a second area update)', await fresh(),
    [{ source: 'hand', kind: 'quick', day: today, delta100: 200, category: 'general' }]);
  const sink = rowOf('#done-list', 'Fixed the sink');
  await removeTime(`${sink} .done-hours-badge`);
  await addTime(`${sink} .done-hours-badge`, 90);
  check('its time taken back and added again', (await fresh()).map((e) => [e.source, e.kind, e.delta100, e.category]),
    [['delete', 'quick', -200, 'general'], ['hand', 'quick', 150, 'general']]);
  await pickArea(sink, 'Fitness');
  check('moved to another area: a pair of "move" entries', (await fresh()).map((e) => [e.source, e.category, e.delta100]),
    [['move', 'general', -150], ['move', 'fitness', 150]]);
  await clickIn(sink, '.task-delete');
  check('deleted: its hours leave its current area', await fresh(),
    [{ source: 'delete', kind: 'quick', day: today, delta100: -150, category: 'fitness' }]);
  await undo();
  check('undo: back again', (await fresh()).map((e) => [e.source, e.delta100]), [['undo', 150]]);

  // ── 7. A task deleted and undone ──
  await clickIn(chapter, '.task-delete');
  check('deleting a task: a "delete" entry for today\'s hours', (await fresh()).map((e) => [e.source, e.category, e.delta100]),
    [['delete', 'fitness', -50]]);
  await undo();
  check('undo restores them', (await fresh()).map((e) => [e.source, e.delta100]), [['undo', 50]]);
  check('…on the task', await page.evaluate(() => window.DayByDayApp.getGoals().find((g) => g.name === 'Write chapter').hours), 0.5);

  // ── 8. To the backlog and back: hours travel, nothing is written ──
  await clickIn(chapter, '.btn-demote');
  check('shelving a task writes nothing (its hours just move with it)', await fresh(), []);
  check('…and still reconciles', await reconciled(), []);
  await clickIn(rowOf('#backlog-list', 'Shelved'), '.btn-promote');
  check('bringing one up writes nothing either', await fresh(), []);
  check('…and still reconciles', await reconciled(), []);
  await clickIn(rowOf('#backlog-list', 'Write chapter'), '.btn-promote');

  // ── 9. A focus session's wrap-up, its distraction share, its delete ──
  const now = await page.evaluate(() => Date.now());
  await page.evaluate(({ d, t }) => localStorage.setItem('daybyday_focus_session', JSON.stringify({
    date: d, goalName: 'Write chapter', category: 'fitness', sessionStartTime: t - 2 * 3600e3,
    lastCheckpoint: t - 3600e3, savedAt: t - 3600e3, sessionNotes: [],
  })), { d: today, t: now });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  await page.click('.focus-restore-overlay .focus-idle-btn:has-text("Wrap it up")');
  await page.waitForSelector('.focus-pct-slider');
  await page.evaluate(() => {
    const s = document.querySelector('.focus-pct-slider');
    s.value = '50';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const generalBefore = await area('general');
  await page.click('.focus-exit-actions .focus-entry-start');
  await page.waitForSelector('body > .focus-fullscreen-overlay', { state: 'detached' });
  const sessionId = await page.evaluate(() => window.DayByDayApp.getState().focusSessions.at(-1).id);
  const wrap = (await ledger()).slice(seen);
  seen += wrap.length;
  check('wrap-up: "timer" entries for the focused and the distracted half, tied to the session', wrap.map((e) => [e.source, e.kind, e.delta100, e.sessionId === sessionId]),
    [['timer', 'task', 50, true], ['timer', 'distraction', 50, true]]);
  check('…the distracted half counts toward the distraction\'s area (it used to skip it)', round(await area('general') - generalBefore), 0.5);
  await page.evaluate(() => document.querySelector('.focus-session-entry .task-delete').click());
  const del = (await ledger()).slice(seen);
  seen += del.length;
  // Both halves come back off: until 2026-12-10 the distracted half stayed
  // counted after its session was deleted.
  check('deleting the session takes its time back off the task and the distraction, recorded against it',
    del.map((e) => [e.source, e.kind, e.delta100, e.sessionId === sessionId]),
    [['delete', 'task', -50, true], ['delete', 'distraction', -50, true]]);
  check('…and off the distraction\'s area', round(await area('general') - generalBefore), 0);
  await undo();
  check('undo gives both back', (await fresh()).map((e) => [e.source, e.kind, e.delta100]),
    [['undo', 'task', 50], ['undo', 'distraction', 50]]);

  // ── 10. All of it, after a reload ──
  const count = (await ledger()).length;
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  check('the record is saved: same entries after a reload, no new opening balance', (await ledger()).length, count);
  check('…and it all reconciles', await reconciled(), []);
});

// ── A session retired onto its own (archived) day ────────────────────
// A snapshot older than the open day is filed on the day it began
// (js/core/sessions.js retireStaleFocusSession). The record must say that
// day, not today, or a day's hours could never be checked against it.
await runSuite('Hours record: a retired session keeps its own day', 8326, async ({ page, check }) => {
  const dates = await page.evaluate(() => {
    const f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = new Date(); const y = new Date(); y.setDate(y.getDate() - 1);
    return { today: f(t), yesterday: f(y) };
  });
  const y = (hh, mm) => new Date(`${dates.yesterday}T${hh}:${mm}:00`).getTime();
  await page.evaluate(({ d, snap }) => {
    localStorage.clear();
    localStorage.setItem('daybyday_sidebar', 'collapsed');
    localStorage.setItem('daybyday_categories', JSON.stringify([
      { id: 'career', name: 'Career', emoji: '💼', color: '#2D6A4F', totalHours: 10 },
      { id: 'general', name: 'General', emoji: '⚡', color: '#8d99ae', totalHours: 0 },
    ]));
    localStorage.setItem('daybyday_history', JSON.stringify([{
      date: d.yesterday, goals: [{ name: 'Night essay', hours: 0, progress: 20, category: 'career' }],
      quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [],
    }]));
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: d.today, goals: [], distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }));
    localStorage.setItem('daybyday_focus_session', JSON.stringify(snap));
  }, { d: dates, snap: { date: dates.yesterday, goalName: 'Night essay', category: 'career',
    sessionStartTime: y('20', '00'), lastCheckpoint: y('22', '30'), savedAt: y('22', '30'), sessionNotes: [] } });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);

  const entries = await page.evaluate(() => window.DayByDayApp.getLedger().filter((e) => e.source !== 'opening'));
  const archived = await page.evaluate((d) => JSON.parse(localStorage.getItem('daybyday_history')).find((x) => x.date === d), dates.yesterday);
  check('one "auto-closed" entry, filed on the day the session began', entries.map((e) => [e.source, e.kind, e.day, e.category, e.delta100]),
    [['auto-closed', 'task', dates.yesterday, 'career', 250]]);
  check('…tied to the session record on that day', entries[0].sessionId, archived.focusSessions[0].id);
  check('…and to that day\'s task', [entries[0].entity === archived.goals[0].ledgerId, archived.goals[0].hours], [true, 2.5]);
  check('the area took it', await page.evaluate(() => window.DayByDayApp.getStore().categories.find((c) => c.id === 'career').totalHours), 12.5);
  check('it reconciles', await page.evaluate(() => window.DayByDayApp.reconcileHours()), []);
});
