// When hand-added time happened (js/core/hand-times.js, js/ui/day-strip.js).
//
// Why this exists: the app places added time "just now" by itself, and that
// guess must be saved as "about", never as what the user said, or someone who
// logs a whole day at 9pm becomes an evening worker. And times must never
// overlap, nor change how much was added.
import { runSuite, booted, getGoals, newContext, markOnboarded, settled, pickTime } from './harness.mjs';
import { MIN, latestSpan, nearestSpan, stepSpan, stretchSpan, dragSpan, usualStart, handSpans, itemTimes } from '../js/core/hand-times.js';
import { dayRecord, sideBySide } from '../js/core/history.js';

const at = (h, m = 0) => (h * 60 + m) * MIN;
const span = (a, b) => ({ start: a, end: b });
const show = (s) => s && [s.start / MIN, s.end / MIN].map((m) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`).join('-');

await runSuite('When hand-added time happened', 8352, async ({ page, check }) => {
  // ── The rules ──
  const day = { from: 0, to: at(12), busy: [span(at(9), at(10)), span(at(11), at(11, 45))] };
  check('it goes to the latest room: now, or before what is there', [show(latestSpan(day, 15)), show(latestSpan(day, 30)), show(latestSpan(day, 90))], ['11:45-12:00', '10:30-11:00', '7:30-9:00']);
  check('no room that long: nowhere', [latestSpan(day, 600), latestSpan(day, 0), nearestSpan(day, 600, 0)], [null, null, null]);
  check('dropped on something, it takes the nearest room', [show(nearestSpan(day, 30, at(9, 10))), show(nearestSpan(day, 30, at(9, 50))), show(nearestSpan(day, 30, at(11, 50)))], ['8:30-9:00', '10:00-10:30', '10:30-11:00']);
  check('a step goes over what is in the way, and stops at either end of the day', [
    show(stepSpan(day, span(at(10), at(10, 30)), -1)), show(stepSpan(day, span(at(8, 30), at(9)), 1)), show(stepSpan(day, span(at(8), at(8, 30)), 1)),
    show(stepSpan(day, span(0, at(1)), -1)), show(stepSpan(day, span(at(11, 45), at(12)), 1)),
  ], ['8:30-9:00', '10:00-10:30', '8:05-8:35', '0:00-1:00', '11:45-12:00']);
  check('an edge stops at what is beside it, at 5 minutes, and at the longest allowed', [
    show(stretchSpan(day, span(at(10, 15), at(10, 30)), 'start', at(8), 720)), show(stretchSpan(day, span(at(10, 15), at(10, 30)), 'end', at(12), 720)),
    show(stretchSpan(day, span(at(10), at(10, 30)), 'end', at(9), 720)), show(stretchSpan(day, span(at(7), at(8)), 'start', 0, 120)),
  ], ['10:00-10:30', '10:15-11:00', '10:00-10:05', '6:00-8:00']);

  let n = 0;
  const e = (delta100, source, extra = {}) => ({ id: `e${n += 1}`, day: 'd', kind: 'task', entity: 'x', name: 'X', category: 'career', delta100, source, ...extra });
  const placed = (d, a, b, extra) => e(d, 'hand', { startedAt: a, endedAt: b, ...extra });
  const blocks = (...entries) => handSpans(entries, 'd').map(show);
  const nine = placed(100, at(9), at(10)), two = placed(100, at(14), at(15), { about: true });
  check('the record says what the day\'s times are; one with no time isn\'t among them', [blocks(nine, two, e(50, 'hand')), handSpans([nine, two], 'd').map((b) => b.about)], [['9:00-10:00', '14:00-15:00'], [false, true]]);
  check('hours taken down come off the newest first', [blocks(nine, two, e(-50, 'edit')), blocks(nine, two, e(-150, 'edit'))], [['9:00-10:00', '14:00-14:30'], ['9:00-9:30']]);
  check('deleted, they go; undone, they are back', [blocks(nine, two, e(-200, 'delete')), blocks(nine, two, e(-200, 'delete'), e(200, 'undo'))], [[], ['9:00-10:00', '14:00-15:00']]);
  check('a focus session deleted takes its own time, not theirs', blocks(e(50, 'timer', { sessionId: 's' }), nine, e(-50, 'delete', { sessionId: 's' })), ['9:00-10:00']);
  check('filed under another area, they go along', handSpans([nine, e(-100, 'move', { noItem: true }), e(100, 'move', { noItem: true, category: 'fitness' })], 'd').map((b) => [show(b), b.category]), [['9:00-10:00', 'fitness']]);

  check('one entry taken back: that one goes, not the newest; undone, it returns', [
    blocks(nine, two, e(-100, 'delete', { of: nine.id })), blocks(nine, two, e(-100, 'delete', { of: nine.id }), e(100, 'undo', { of: nine.id })),
  ], [['14:00-15:00'], ['9:00-10:00', '14:00-15:00']]);
  // An "about" one said afterwards when it was (dragged on History's timeline).
  const said3 = (of, a, extra = {}) => e(0, 'placed', { of: of.id, startedAt: a, endedAt: a + 60 * MIN, noArea: true, ...extra });
  const placedAt = (...entries) => handSpans(entries, 'd').map((b) => [show(b), b.about]);
  const moved = said3(two, at(16));
  check('placed: there from then on, exact; the last word holds, and a word taken back is "about" again', [
    placedAt(two, moved), placedAt(two, moved, said3(two, at(8))), placedAt(two, moved, said3(two, at(14), { about: true })),
  ], [[['16:00-17:00', false]], [['8:00-9:00', false]], [['14:00-15:00', true]]]);
  check('…taken away it goes, undone it is back where it was said to be, and it shortens like any other', [
    placedAt(two, moved, e(-100, 'delete', { of: two.id })), placedAt(two, moved, e(-100, 'delete', { of: two.id }), e(100, 'undo', { of: two.id })),
    placedAt(two, moved, e(-50, 'edit')),
  ], [[], [['16:00-17:00', false]], [['16:00-16:30', false]]]);
  check('…and its amount is what it was', itemTimes([two, moved], 'x').map((t) => [t.hours100, show(t), t.about]), [[100, '16:00-17:00', false]]);

  check('a drag: on the 5 minutes, either way, stopping at what is beside it, nowhere on what is taken', [
    show(dragSpan(day, at(10, 2), at(10, 33))), show(dragSpan(day, at(10, 30), at(10, 10))), show(dragSpan(day, at(8), at(9, 40))), dragSpan(day, at(9, 30), at(11)),
  ], ['10:00-10:35', '10:10-10:30', '8:00-9:00', null]);
  const usual = (...busy) => { const m = usualStart({ from: 0, busy }) / MIN; return `${Math.floor(m / 60)}:${m % 60}`; };
  check('a past day\'s guess: after its last thing, else mid-morning; never late at night', [
    usual(), usual(span(at(9), at(14, 15)), span(at(7), at(8))), usual(span(at(21), at(23))),
  ], ['10:0', '14:15', '10:0']);

  const sum = (...l) => itemTimes(l, 'x').reduce((t, x) => t + x.hours100, 0);
  check('an item\'s times add up to its hours, whatever happened to them', [
    sum(nine, two), sum(nine, two, e(-150, 'edit')), sum(nine, two, e(-100, 'delete', { of: two.id }), e(-30, 'edit')),
    sum(nine, e(-40, 'correction', { noItem: true })), sum(nine, e(-100, 'delete', { of: nine.id }), two, e(-100, 'delete'), e(100, 'undo')),
  ], [200, 50, 70, 100, 100]);

  // ── On History's timeline ──
  const past = { date: '2026-12-10', goals: [{ name: 'X', category: 'career', hours: 2.5 }] }, noon = new Date('2026-12-10T12:00:00').getTime();
  const on = (extra) => e(100, 'hand', { day: past.date, at: noon + at(5), ...extra });
  const rec = (...l) => dayRecord(past.date, { history: [past], ledger: l });
  const said = on({ startedAt: noon, endedAt: noon + at(1) }), silent = on({});
  const both = rec(said, silent);
  check('a past day: time that says when is a block there and no dot; time that doesn\'t keeps its dot', [
    both.placed.map((x) => [x.startMin, x.endMin, x.minutes, x.about]), both.logs.map((l) => l.atMin), both.sessions.length,
  ], [[[720, 780, 60, false]], [1020], 0]);
  check('…taken back, it leaves neither', [rec(said, on({ delta100: -100, source: 'delete', of: said.id }))].map((r) => [r.placed.length, r.logs.length]), [[0, 0]]);
  const lanes = (...l) => { const m = sideBySide(l.map(([startMin, endMin]) => ({ startMin, endMin })), 24); return [...m.values()].map((x) => `${x.lane + 1}/${x.lanes}`); };
  check('short blocks close together stand side by side; the rest have the whole width', [
    lanes([0, 10], [10, 20], [24, 60], [60, 120]), lanes([0, 5], [5, 10], [10, 15]), lanes([0, 60], [60, 90]),
  ], [['1/2', '2/2', '1/2', '1/1'], ['1/3', '2/3', '3/3'], ['1/1', '1/1']]);

  // ── In the app, at 3pm, with a session from 1 to 2 ──
  const setUp = async (p) => {
    await p.clock.setFixedTime(new Date(new Date().setHours(15, 0, 0, 0))); // held: "now" is in every check
    await p.reload();
    await booted(p);
    await p.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('daybyday_data')), h = (x) => new Date(new Date().setHours(x, 0, 0, 0)).getTime();
      d.goals = [{ name: 'Write the report', category: 'career', hours: 0, progress: 20 }];
      d.focusSessions = [{ id: 's1', goalName: 'Call', category: 'fitness', startedAt: h(13), timestamp: h(14), totalMins: 60, focusPct: 80 }];
      localStorage.removeItem('daybyday_store');
      localStorage.setItem('daybyday_data', JSON.stringify(d));
    });
    await p.reload();
    await booted(p);
  };
  // Open means at rest: the window grows as it opens, and a spot on the strip
  // measured during that is somewhere else a moment later.
  const open = async (p) => {
    await p.evaluate(() => document.querySelector('#goals-list .goal-hours-pill').click());
    await settled(p);
  };
  const words = (p) => p.evaluate(() => document.querySelector('.day-strip-words').textContent.replace(/\s/g, ' '));
  const amount = (p) => p.evaluate(() => document.querySelector('.time-picker-amount').textContent);
  const last = (p) => p.evaluate(() => { const x = JSON.parse(localStorage.getItem('daybyday_ledger')).at(-1), c = (t) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; }; return [x.source, x.delta100, x.startedAt ? `${c(x.startedAt)}-${c(x.endedAt)}` : null, !!x.about]; });
  // A time on the strip, in page pixels.
  const spot = (p, h) => p.evaluate((hour) => {
    const t = document.querySelector('.day-strip-track').getBoundingClientRect(), b = document.querySelector('.day-strip-busy').getBoundingClientRect();
    return { x: b.left + (hour - 13) * b.width, y: t.top + t.height / 2 }; // the session is 1 to 2
  }, h);

  await setUp(page);
  await open(page);
  const strip = () => page.locator('.day-strip').isVisible(), focus = () => page.locator('.add-time-focus').isVisible();
  const top = () => page.evaluate(() => document.querySelector('.focus-modal').getBoundingClientRect().top);
  const before = [await strip(), await focus(), await top()];
  await pickTime(page, 30);
  check('one question at a time: Start focus, then the strip once there is time, and nothing moves', [before, [await strip(), await focus(), await top()]], [[false, true, before[2]], [true, false, before[2]]]);
  check('30m: "about", ending now', await words(page), 'About 2:30 PM – 3:00 PM');
  await pickTime(page, 120);
  check('longer than the room since the session: before it', await words(page), 'About 11:00 AM – 1:00 PM');
  await page.click('.focus-modal-close');
  await open(page);
  await pickTime(page, 30);
  await page.click('.focus-add-time-btn');
  check('left alone, it saves as "about"', await last(page), ['hand', 50, '14:30-15:00', true]);

  await open(page);
  await pickTime(page, 30);
  check('the next goes before it: they never overlap', [await words(page), await page.locator('.day-strip-busy').count()], ['About 2:00 PM – 2:30 PM', 2]);
  const from = await spot(page, 14.25), to = await spot(page, 10.25);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  check('dragged to 10: exact', await words(page), '10:00 AM – 10:30 AM');
  const edge = await spot(page, 10.5);
  await page.mouse.move(edge.x + 16, edge.y); // beside the end: a short block's edges reach out
  await page.mouse.down();
  await page.mouse.move((await spot(page, 11.5)).x + 16, edge.y, { steps: 6 });
  await page.mouse.up();
  check('its edge changes how long, and the amount follows', [await words(page), await amount(page)], ['10:00 AM – 11:30 AM', '1h 30m']);
  // Why: until 2026-12-28 nothing showed that the ends could be pulled, and on
  // a short block there was hardly an end to find.
  const grips = (p) => p.evaluate(() => {
    const [a, m, b] = ['.day-strip-grip', '.day-strip-block', '.day-strip-grip--end'].map((s) => document.querySelector(s)), r = [a, b].map((x) => x.getBoundingClientRect());
    const y = r[0].top + r[0].height / 2, mid = (m.getBoundingClientRect().left + m.getBoundingClientRect().right) / 2, on = (x) => document.elementFromPoint(x, y);
    return { y, mid, start: r[0].right - 7, end: r[1].left + 7,
      reach: r.every((x) => x.width >= 40 && x.height >= 40), own: [on(r[0].left + 1) === a, on(r[0].right - 1) === a, on(mid - 12) === m, on(mid + 12) === m, on(r[1].left + 1) === b, on(r[1].right - 1) === b],
      cursors: [a, m, b].map((x) => getComputedStyle(x).cursor) };
  });
  const usable = { reach: true, own: [true, true, true, true, true, true], cursors: ['ew-resize', 'grab', 'ew-resize'] };
  const how = ({ reach, own, cursors }) => ({ reach, own, cursors });
  const pullTo = async (x, hour) => {
    const { y } = await grips(page), shift = (await spot(page, hour)).x - (await spot(page, 0)).x;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + shift, y, { steps: 6 });
  };
  check('a grip at each end, 40px to take hold of, the middle its own', how(await grips(page)), usable);
  await pullTo((await grips(page)).start, -1);
  check('the left grip pulls the start earlier; while it does, the times are above it', [await words(page), await amount(page), await page.evaluate(() => { const t = document.querySelector('.day-strip-times'); return [t.getClientRects().length, t.textContent.replace(/\s/g, ' ')]; })], ['9:00 AM – 11:30 AM', '2h 30m', [1, '9:00 AM – 11:30 AM']]);
  await page.mouse.up();
  check('…and gone when it is let go', await page.locator('.day-strip-times').isVisible(), false);
  await page.locator('.day-strip-grip').first().focus();
  await page.keyboard.press('ArrowRight');
  await page.locator('.day-strip-grip--end').focus();
  await page.keyboard.press('ArrowRight');
  check('each grip is a slider of its own, and keeps the focus', [await words(page), await page.evaluate(() => [document.activeElement.getAttribute('aria-label'), document.activeElement.getAttribute('aria-valuetext').replace(/\s/g, ' ')])], ['9:05 AM – 11:35 AM', ['End', '11:35 AM, 2h 30m long']]);
  await page.locator('.day-strip-grip--end').press('ArrowLeft');
  await pullTo((await grips(page)).start, 11 / 12);
  await page.mouse.up();
  check('pulled in, it gets shorter', await words(page), '10:00 AM – 11:30 AM');
  await page.click('.time-chip:text-is("2h")');
  check('a chip sets the length, from where it starts', [await words(page), await amount(page)], ['10:00 AM – 12:00 PM', '2h']);
  await page.locator('.day-strip-block').focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  check('the keyboard does both too', [await words(page), await amount(page)], ['9:55 AM – 11:50 AM', '1h 55m']);
  await page.click('.focus-add-time-btn');
  check('…and it saves as said, with exactly the amount shown', await last(page), ['hand', 192, '9:55-11:50', false]);

  // Ending now, at 3:07: nothing to the right to pull into.
  await page.clock.setFixedTime(new Date(new Date().setHours(15, 7, 0, 0)));
  await open(page);
  await pickTime(page, 5);
  check('5 minutes ending now: both grips and the middle can still be taken', [await words(page), how(await grips(page))], ['About 3:02 PM – 3:07 PM', usable]);
  await page.click('.focus-modal-close');
  await page.clock.setFixedTime(new Date(new Date().setHours(17, 7, 0, 0)));
  await open(page);
  await pickTime(page, 60);
  await pullTo((await grips(page)).end, 1);
  check('it can\'t go past now', await words(page), '4:07 PM – 5:07 PM');
  await page.mouse.move((await grips(page)).end - 200, (await grips(page)).y);
  check('…and its right grip shortens it, to 5 minutes at least', [await words(page), await amount(page)], ['4:07 PM – 4:12 PM', '5m']);
  await page.mouse.up();
  await page.click('.time-chip:text-is("1h")');
  await pullTo((await grips(page)).start, -0.52);
  await page.mouse.up();
  check('the length goes in 5s, whatever the minute', (parseInt((await amount(page)).split(' ')[1], 10) || 0) % 5, 0);
  await page.click('.focus-modal-close');
  await page.clock.setFixedTime(new Date(new Date().setHours(15, 0, 0, 0)));

  await open(page);
  await pickTime(page, 15);
  await page.click('.day-strip-btn');
  check('"That\'s right" makes it exact, "Not sure when" takes that back', [await words(page), (await page.click('.day-strip-btn'), await words(page))], ['2:15 PM – 2:30 PM', 'About 2:15 PM – 2:30 PM']);
  await page.click('.focus-modal-close');

  // ── The same window from anywhere, and taking time back ──
  await page.click('#goals-list .goal-hours-pill');
  check('the hours on a row open the same window', await page.locator('.focus-modal .time-picker').isVisible(), true);
  await page.click('.add-time-link');
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.add-time-list li')].map((l) => [...l.querySelectorAll('span')].map((x) => x.textContent.replace(/\s/g, ' ')).join(', ')));
  check('Change lists what it was given', await rows(), ['9:55 AM – 11:50 AM, 1h 55m', 'About 2:30 PM – 3:00 PM, 30m']);
  const hours = () => getGoals(page).then((g) => g[0].hours);
  await page.click('.add-time-list li:has-text("About") .add-time-remove');
  check('one is removed, and says so', [await hours(), (await rows())[1]], [1.92, 'Removed, 30m']);
  await page.click('.add-time-list .add-time-link');
  check('…undone in place', [await hours(), (await rows())[1], await last(page)], [2.42, 'About 2:30 PM – 3:00 PM, 30m', ['undo', 50, null, false]]);
  await page.click('.time-picker-step >> nth=1');
  check('+ is 5 minutes, and never past the day\'s 24 hours', [await amount(page), await page.locator('.time-picker-step').nth(0).isEnabled()], ['5m', true]);
  await page.click('.focus-modal-close');

  // A finished task.
  await page.click('#add-quick-btn');
  await page.fill('.quick-add-input', 'Tidied up');
  await page.click('.quick-add-actions .btn-primary');
  check('a finished task needs no time', await page.evaluate(() => window.DayByDayApp.getState().quickDone.map((q) => q.hours)), [0]);
  await page.click('#add-quick-btn');
  await page.fill('.quick-add-input', 'Watered the plants');
  await pickTime(page, 15);
  check('…and with some, has the same strip', await words(page), 'About 2:15 PM – 2:30 PM');
  await page.locator('.day-strip-block').focus();
  await page.keyboard.press('Shift+ArrowLeft');
  check('…whose length is the amount', [await amount(page), await words(page)], ['10m', '2:15 PM – 2:25 PM']);
  await page.click('.quick-add-actions .btn-primary');
  check('…and saves with it', await last(page), ['hand', 17, '14:15-14:25', false]);
  await page.reload();
  await booted(page);
  await open(page);
  check('a reload keeps the hours, and the strip shows every time placed', [await hours(), (await pickTime(page, 10), await page.locator('.day-strip-busy').count())], [2.42, 4]);
  await page.click('.focus-modal-close');

  // The same times on History → Day, beside the session.
  await page.click('.dock-rail [data-view-link="history"]');
  await page.click('#history-tab-day');
  const drawn = await page.evaluate(() => [...document.querySelectorAll('.history-session')].map((b) => {
    const r = b.getBoundingClientRect(), t = b.closest('.history-timeline').getBoundingClientRect();
    return { name: b.querySelector('.history-session-name').textContent.trim(), meta: b.querySelector('.history-session-meta').textContent.replace(/\s/g, ' '), hand: b.classList.contains('by-hand'), about: b.classList.contains('about'), top: r.top - t.top, h: r.height, box: [r.left, r.top, r.right, r.bottom] };
  }));
  check('History draws each one where it happened, "About" only on the guess', drawn.map((b) => [b.name, b.meta, b.hand, b.about]), [
    ['Write the report', '9:55 AM–11:50 AM · 1h 55m', true, false], ['Call', '1:00 PM–2:00 PM · 1h · 80% focused', false, false],
    ['Watered the plants', '2:15 PM–2:25 PM · 10m', true, false], ['Write the report', 'About 2:30 PM–3:00 PM · 30m', true, true],
  ]);
  // Against the session's own scale: one hour long, from 1 PM.
  const px = drawn[1].h;
  check('…at the right height on the hour scale, as long as it took', [drawn[0].top - drawn[1].top, drawn[0].h].map((x) => Math.round((x / px) * 60)), [-185, 115]);
  check('…none over another, and no dots', [drawn.some((a, i) => drawn.some((b, j) => j > i && a.box[0] < b.box[2] - 0.5 && b.box[0] < a.box[2] - 0.5 && a.box[1] < b.box[3] - 0.5 && b.box[1] < a.box[3] - 0.5)), await page.locator('.history-log-tick').count()], [false, 0]);
  await page.click('.dock-rail [data-view-link="today"]');

  // Two ways into a session: the row's play button, and this window's Start focus.
  const asks = () => page.locator('.focus-skip-btn:text-is("Skip intention")').waitFor().then(() => page.locator('.focus-modal').count());
  await page.click('#goals-list .task-focus-btn');
  check('play goes straight to the session\'s first question, no window between', await asks(), 0);
  await page.click('.focus-fullscreen-close');
  await page.waitForSelector('.focus-fullscreen-overlay', { state: 'detached' });
  await open(page);
  await page.click('.add-time-focus');
  check('Start focus in the window does too, and the window is gone', await asks(), 0);
  await page.click('.focus-fullscreen-close');
  await page.waitForSelector('.focus-fullscreen-overlay', { state: 'detached' });

  // The day turned over behind an open window: nothing lands on yesterday's task.
  await open(page);
  await pickTime(page, 30);
  const size = await page.evaluate(() => window.DayByDayApp.getLedger().length);
  await page.evaluate(() => { const s = window.DayByDayApp.getState(); s.goals.splice(0, 1); });
  await page.click('.focus-add-time-btn');
  check('the task is gone: the window closes and adds nothing', [await page.locator('.focus-modal').count(), await page.evaluate(() => window.DayByDayApp.getLedger().length) - size], [0, 0]);

  // ── A phone ──
  const ctx = await newContext(page.context().browser(), { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await markOnboarded(p);
  await p.goto(page.url());
  await booted(p);
  await setUp(p);
  await open(p);
  await pickTime(p, 30);
  const cdp = await ctx.newCDPSession(p), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const a = await spot(p, 14.75), b = await spot(p, 11.25);
  await finger('touchStart', a.x, a.y);
  for (let i = 1; i <= 8; i += 1) await finger('touchMove', a.x + ((b.x - a.x) * i) / 8, a.y);
  await finger('touchEnd');
  check('a finger moves it', await words(p), '11:00 AM – 11:30 AM');
  const c = await spot(p, 9.25);
  await p.touchscreen.tap(c.x, c.y);
  check('a tap elsewhere on the strip puts it there', await words(p), '9:00 AM – 9:30 AM');
  await pickTime(p, 10);
  check('10 minutes on a phone: both grips and the middle can be taken', how(await grips(p)), usable);
  const g = await grips(p), hourPx = (await spot(p, 14)).x - (await spot(p, 13)).x;
  await finger('touchStart', g.start - 20, g.y);
  for (let i = 1; i <= 8; i += 1) await finger('touchMove', g.start - 20 - (hourPx * i) / 8, g.y);
  await finger('touchEnd');
  check('…and a finger beside the left one makes it longer, not moves it', [await words(p), await amount(p)], ['8:00 AM – 9:10 AM', '1h 10m']);
  check('the window fits the screen', await p.evaluate(() => { const r = document.querySelector('.focus-modal').getBoundingClientRect(); return [r.left >= 0 && r.right <= innerWidth, document.documentElement.scrollWidth <= innerWidth, r.top >= 0 && r.bottom <= innerHeight]; }), [true, true, true]);
  await ctx.close();
});
