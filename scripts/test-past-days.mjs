// History → Day: adding what was forgotten, on past days and today.
//
// Why this exists: forget the app for a day and that day couldn't be opened,
// let alone filled in (maintainer, 2026-12-28). What's added must be real hours
// (the area's total, the week, a backup) without ever touching the archive or
// inventing one, must go again without a trace in the totals, and the app's own
// guess of when must stay "about" until the user says. Dragging must never move
// anything exact, nor get in the way of scrolling on a phone.
import { runSuite, booted, newContext, markOnboarded, settled, pickTime, pickArea, addGoal, getGoals, getCategoryHours } from './harness.mjs';

await runSuite('Adding to past days', 8367, async ({ page, check }) => {
  const dates = await page.evaluate(() => {
    const f = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    return { today: f(0), y1: f(1), y3: f(3), y9: f(9), old: f(400) };
  });
  // At 3pm. Three days ago has a session 9 to 10:30, and one task; the days
  // since were never opened.
  const setUp = async (p) => {
    await p.clock.setFixedTime(new Date(new Date().setHours(15, 0, 0, 0)));
    await p.evaluate(({ y3 }) => {
      const at = (h, m = 0) => new Date(`${y3}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
      localStorage.setItem('daybyday_history', JSON.stringify([{
        date: y3, goals: [{ name: 'Write chapter', category: 'career', hours: 1.5, progress: 40 }], quickDone: [], distractions: [], successes: [], failures: [],
        focusSessions: [{ id: 'a', startedAt: at(9), timestamp: at(10, 30), goalName: 'Write chapter', category: 'career', totalMins: 90, focusPct: 85 }],
      }]));
    }, dates);
    await p.reload();
    await booted(p);
  };
  await setUp(page);
  await addGoal(page, 'Plan the week');

  const archive = () => page.evaluate(() => localStorage.getItem('daybyday_history'));
  const words = (l) => l.map((x) => x.replace(/\s/g, ' ').trim());
  const texts = async (sel, p = page) => words(await p.locator(sel).allTextContents());
  const title = () => page.evaluate(() => document.querySelector('.history-day-title').textContent);
  const longDate = (d) => page.evaluate((x) => new Date(`${x}T12:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), d);
  const goTo = async (d, p = page) => { await p.fill('.history-day-pick', d); await p.dispatchEvent('.history-day-pick', 'change'); };
  const last = (n = 1) => page.evaluate((k) => window.DayByDayApp.getLedger().slice(-k).map((x) => {
    const c = (t) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
    return [x.day, x.source, x.delta100, x.startedAt ? `${c(x.startedAt)}-${c(x.endedAt)}` : null, !!x.about];
  }), n);
  // An hour on the timeline, in page pixels, scrolled into view.
  const spot = async (h, p = page) => {
    const find = (scroll) => p.evaluate(({ hour, scroll: s }) => {
      const t = [...document.querySelectorAll('.history-timeline')].find((x) => hour >= Number(x.dataset.from) && hour <= Number(x.dataset.from) + x.offsetHeight / 56);
      const y = () => t.getBoundingClientRect().top + (hour - Number(t.dataset.from)) * 56;
      if (s) window.scrollBy(0, y() - innerHeight / 2);
      const r = t.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: y() };
    }, { hour: h, scroll });
    await find(true);
    // The card lifts 2px under the mouse, over a moment: measured during that,
    // the press lands on the next 5 minutes.
    if (p === page) { const at = await find(false); await p.mouse.move(at.x, at.y); }
    await settled(p);
    return find(false);
  };
  const drag = async (from, to) => {
    const a = await spot(from);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x, a.y + (to - from) * 56, { steps: 6 });
    await page.mouse.up();
  };
  const strip = () => page.evaluate(() => document.querySelector('.day-strip-words').textContent.replace(/\s/g, ' '));
  const noWindow = async () => (await page.locator('.quick-add-modal').count()) === 0;

  // ── A day the app was never opened ──
  await page.click('.dock-rail [data-view-link="history"]');
  await page.click('[data-step="prev"]');
  check('‹ from today is always yesterday, recorded or not', await title(), await longDate(dates.y1));
  check('it says so kindly, and offers adding', [await texts('.history-day-quiet-title'), await page.isVisible('.history-day-quiet .history-add-btn'), await page.locator('.history-timeline').count()], [['A quiet day'], true, 1]);
  await goTo(dates.y9);
  check('the date field reaches a day before anything was recorded', await title(), await longDate(dates.y9));
  await goTo(dates.old);
  check('…but not one out of its range: it stays, and the field says where', [await title(), await page.inputValue('.history-day-pick')], [await longDate(dates.y9), dates.y9]);
  await page.locator('.history-day-pick').focus();
  await page.keyboard.press('ArrowUp');
  check('a date being typed waits: the field isn\'t taken away in the middle', [await title(), await page.evaluate(() => document.activeElement.className)], [await longDate(dates.y9), 'history-day-pick']);
  await goTo(dates.y1);

  const stored = await archive();
  const total = await getCategoryHours(page, 'fitness');
  await page.click('.history-add-btn');
  check('no reason is asked, and no Add without a time', [await page.locator('.quick-add-modal textarea').count(), await page.isDisabled('.quick-add-actions .btn-primary')], [0, true]);
  await page.fill('.quick-add-input', 'Long walk');
  await pickArea(page, 'fitness');
  await pickTime(page, 60);
  check('the guess is mid-morning, not midnight, and nothing says "just now"', [await strip(), await texts('.day-strip-btn'), (await texts('.day-strip-hours span'))[0]], ['About 10:00 AM – 11:00 AM', ['That\'s right'], '12 AM']);
  await page.click('.quick-add-actions .btn-primary');
  check('it is on that day, as a guess', await last(), [[dates.y1, 'past', 100, '10:00-11:00', true]]);
  check('…listed as done, on the timeline, and in the day\'s hours', [await texts('[data-list="Done Today"] .history-day-item-name'), await texts('.history-session .history-session-meta'), await texts('.history-day-total')],
    [['Long walk'], ['About 10:00 AM–11:00 AM · 1h'], ['1h across 1 life area']]);
  check('…the area\'s all-time total has it, and no archive was touched or made up', [await getCategoryHours(page, 'fitness') - total, await archive() === stored], [1, true]);

  // ── Drawing on the timeline ──
  await page.click('.history-timeline-more:not(.earlier)');
  await drag(12.02, 13.5);
  check('a drag across empty hours opens the window with exactly that', [await strip(), await texts('.time-picker-amount'), await texts('.day-strip-btn')], ['12:00 PM – 1:30 PM', ['1h 30m'], ['Not sure when']]);
  await page.fill('.quick-add-input', 'Cooked');
  await page.keyboard.press('Enter');
  check('…and it saves as said', await last(), [[dates.y1, 'past', 150, '12:00-13:30', false]]);
  await drag(11.5, 13);
  check('it stops at what\'s beside it', await strip(), '11:30 AM – 12:00 PM');
  await page.keyboard.press('Escape');
  check('Escape closes the window', await noWindow(), true);
  let before = await page.evaluate(() => window.DayByDayApp.getLedger().length);
  await drag(12.5, 15);
  check('an exact block can\'t be dragged, nor drawn over', [await noWindow(), await page.evaluate(() => window.DayByDayApp.getLedger().length) - before], [true, 0]);
  const a = await spot(11.2);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x, a.y + 30, { steps: 4 });
  check('a block shows while drawing', await page.locator('.history-draft').count(), 1);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  check('…and Escape lets go of it', [await page.locator('.history-draft').count(), await noWindow()], [0, true]);

  // ── An "about" block, to when it was ──
  await page.click('.history-timeline-more.earlier');
  check('earlier hours open', await page.evaluate(() => document.querySelector('.history-timeline').dataset.from), '6');
  await drag(10.5, 7.5);
  check('dragged: exact, the same length, its amount untouched', [await last(), await texts('.history-session:not(.about) .history-session-meta')],
    [[[dates.y1, 'placed', 0, '7:00-8:00', false]], ['7:00 AM–8:00 AM · 1h', '12:00 PM–1:30 PM · 1h 30m']]);
  check('…and the hours are what they were', [await texts('.history-day-total'), await getCategoryHours(page, 'fitness') - total], [['2h 30m across 2 life areas'], 1]);
  await page.click('.undo-toast-btn');
  check('undone, it is the guess again', await texts('.history-session.about .history-session-meta'), ['About 10:00 AM–11:00 AM · 1h']);

  // ── Changing what was added (maintainer, 2026-12-28) ──
  const sum = async () => (await getCategoryHours(page, 'fitness')) - total;
  const field = () => page.inputValue('.quick-add-input');
  const save = () => page.click('.quick-add-actions .btn-primary');
  const clean = () => page.evaluate(() => window.DayByDayApp.reconcileHours());
  const lines = () => page.evaluate(() => window.DayByDayApp.getLedger().length);
  before = await lines();
  await page.click('.history-session:has-text("Long walk")');
  check('a tap opens it filled in, still a guess', [await field(), await texts('.time-picker-amount'), await strip(), await texts('.quick-add-area-btn')], ['Long walk', ['1h'], 'About 10:00 AM – 11:00 AM', ['Fitness']]);
  await save();
  check('saved untouched, nothing is written', [await lines() - before, await noWindow()], [0, true]);
  await page.click('.history-session:has-text("Long walk")');
  await pickTime(page, 30);
  check('a shorter guess stays where it was', await strip(), 'About 10:00 AM – 10:30 AM');
  await page.fill('.quick-add-input', 'Short walk');
  await pickArea(page, 'career');
  await save();
  check('name, area and length all change', [await texts('.history-session .history-session-name'), (await texts('.history-session .history-session-meta'))[0], await sum(), await texts('.history-day-total'), await clean()],
    [['Short walk', 'Cooked'], 'About 10:00 AM–10:30 AM · 30m', 0, ['2h across 2 life areas'], []]);
  await page.click('.undo-toast-btn');
  check('one undo puts all of it back', [await texts('.history-session .history-session-meta'), await sum(), await clean()], [['About 10:00 AM–11:00 AM · 1h', '12:00 PM–1:30 PM · 1h 30m'], 1, []]);
  await drag(10.5, 9.5);
  check('a drag isn\'t a tap', [await noWindow(), (await texts('.history-session .history-session-meta'))[0]], [true, '9:00 AM–10:00 AM · 1h']);
  await page.click('.undo-toast-btn');
  await page.focus('.history-session:has-text("Cooked")');
  await page.keyboard.press('Enter');
  check('from the keyboard too, and its own place is free to it', [await field(), await strip()], ['Cooked', '12:00 PM – 1:30 PM']);
  await page.click('.quick-add-delete');
  check('Delete takes it off the day', [await texts('.history-session .history-session-name'), await texts('.history-day-total'), await clean()], [['Long walk'], ['1h across 1 life area'], []]);
  await page.click('.undo-toast-btn');
  await page.click('.history-day-item-edit >> nth=0');
  check('the list has a way in too', await field(), 'Long walk');
  await page.keyboard.press('Escape');

  // ── The week, a backup, and taking it away ──
  await page.click('#history-tab-week');
  await page.click('.history-week-day.today');
  await goTo(dates.y1);
  await page.click('[data-step="next"]');
  await page.click('[data-step="prev"]');
  await page.click('[data-step="prev"]');
  check('‹ › stop at the day now, and go on to the recorded one', await title(), await longDate(dates.y3));
  await goTo(dates.y1);
  await page.reload();
  await booted(page);
  await goTo(dates.y1);
  check('after a reload it is all there', await texts('[data-list="Done Today"] .history-day-item'), ['Long walk1h', 'Cooked1h 30m']);

  // Corrected, then removed: the correction must not stay behind in the total.
  await page.click('.history-day-correct-btn');
  await page.fill('.history-correct-hours', '3');
  await page.fill('.history-correct-reason', 'It was longer');
  await page.click('.history-correct-save');
  check('it can be corrected like the rest', [(await texts('[data-list="Done Today"] .history-day-item-hours'))[0], await getCategoryHours(page, 'fitness') - total], ['3h', 3]);
  await page.click('.history-day-item-remove >> nth=0');
  check('removed: gone from the day, and all of it from the area', [await texts('[data-list="Done Today"] .history-day-item-name'), await getCategoryHours(page, 'fitness') - total], [['Cooked'], 0]);
  await page.click('.undo-toast-btn');
  check('…and undo brings it back as it was, on its own day', [(await texts('[data-list="Done Today"] .history-day-item'))[0], await getCategoryHours(page, 'fitness') - total, (await last())[0][0]], ['Long walk3h', 3, dates.y1]);
  await page.click('.history-day-item-remove >> nth=0');
  await page.click('.history-day-item-remove >> nth=0');
  check('with everything taken away it\'s a quiet day again', await texts('.history-day-quiet-title'), ['A quiet day']);
  await page.keyboard.press('ControlOrMeta+z');
  check('Cmd+Z too', await texts('[data-list="Done Today"] .history-day-item-name'), ['Cooked']);

  // ── A recorded day ──
  await goTo(dates.y3);
  await page.click('.history-add-btn');
  await page.fill('.quick-add-input', 'Tidied');
  await pickTime(page, 30);
  check('on a day with something in it, the guess follows the last thing', await strip(), 'About 10:30 AM – 11:00 AM');
  await page.click('.quick-add-actions .btn-primary');
  check('added beside what the archive has, which stays as it was', [await texts('.history-day-total'), await archive() === stored], [['2h across 2 life areas'], true]);
  check('only what was added can be removed', [await page.locator('.history-day-item').count(), await page.locator('.history-day-item-remove').count()], [2, 1]);

  // ── Today ──
  await goTo(dates.today);
  before = await page.evaluate(() => window.DayByDayApp.getLedger().length);
  await drag(14, 15.9);
  check('today: up to now, not into the future', await strip(), '2:00 PM – 3:00 PM');
  check('the areas and tasks wait behind a pill each', [await page.locator('.quick-add-dest-row:visible').count(), await texts('.quick-add-pill')], [0, ['General', 'A Top 5 task']]);
  await page.click('.quick-add-area-btn');
  await page.click('.quick-add-task-btn');
  check('…one list open at a time', [await page.isVisible('.quick-add-task-row'), await page.locator('.quick-add-dest-row:visible').count()], [true, 1]);
  await page.click('.quick-add-task-row .quick-add-dest-chip:has-text("Plan the week")');
  check('one of today\'s tasks can take the time: its name is held', [await page.inputValue('.quick-add-input'), await page.isDisabled('.quick-add-input')], ['Plan the week', true]);
  await page.click('.quick-add-actions .btn-primary');
  check('…and gets it, with no new row', [await getGoals(page), await last(), await page.evaluate(() => window.DayByDayApp.getState().quickDone.length)],
    [[{ name: 'Plan the week', hours: 1, progress: 0 }], [[dates.today, 'hand', 100, '14:00-15:00', false]], 0]);
  await drag(12, 13);
  await page.fill('.quick-add-input', 'Lunch run');
  await page.click('.quick-add-actions .btn-primary');
  check('something new is an ordinary Done today item', [await page.evaluate(() => window.DayByDayApp.getState().quickDone.map((q) => [q.name, q.hours])), await last(), await texts('.history-session .history-session-name')],
    [[['Lunch run', 1]], [[dates.today, 'hand', 100, '12:00-13:00', false]], ['Lunch run', 'Plan the week']]);

  // Changed and deleted there too: a Done today item whole, a task only its time.
  const quick = () => page.evaluate(() => window.DayByDayApp.getState().quickDone.map((q) => [q.name, q.hours, q.category]));
  await page.click('.history-session:has-text("Lunch run")');
  await page.fill('.quick-add-input', 'Lunch swim');
  await pickArea(page, 'fitness');
  await pickTime(page, 45);
  await save();
  check('today: the item itself changes', [await quick(), await texts('.history-session .history-session-meta'), await clean()], [[['Lunch swim', 0.75, 'fitness']], ['12:00 PM–12:45 PM · 45m', '2:00 PM–3:00 PM · 1h'], []]);
  await page.click('.undo-toast-btn');
  check('…and undoes', [await quick(), await clean()], [[['Lunch run', 1, null]], []]);
  await page.click('.history-session:has-text("Lunch run")');
  await page.click('.quick-add-delete');
  check('deleted: the item goes with its only time', [await quick(), await texts('.history-session .history-session-name'), await clean()], [[], ['Plan the week'], []]);
  await page.click('.undo-toast-btn');
  check('…and comes back', [await quick(), (await texts('.history-session .history-session-meta'))[0], await clean()], [[['Lunch run', 1, null]], '12:00 PM–1:00 PM · 1h', []]);
  await page.click('.history-session:has-text("Plan the week")');
  check('a task\'s name is held, and only its time can go', [await page.isDisabled('.quick-add-input'), await texts('.quick-add-delete')], [true, ['Delete this time']]);
  await page.click('.quick-add-delete');
  check('the task stays, without it', [await getGoals(page), await clean()], [[{ name: 'Plan the week', hours: 0, progress: 0 }], []]);
  await page.click('.undo-toast-btn');
  check('…and gets it back', [await getGoals(page), await clean()], [[{ name: 'Plan the week', hours: 1, progress: 0 }], []]);

  // ── A day that was open then: archived, so a correction ──
  await page.evaluate(({ y3 }) => {
    const h = JSON.parse(localStorage.getItem('daybyday_history')), day = h.find((d) => d.date === y3);
    day.quickDone.push({ name: 'Bike', category: 'fitness', hours: 1, ledgerId: 'bike' });
    localStorage.setItem('daybyday_history', JSON.stringify(h));
    const at = (n) => new Date(`${y3}T${n}:00:00`).getTime(), l = JSON.parse(localStorage.getItem('daybyday_ledger'));
    l.push({ id: 'bike-1', at: at(17), day: y3, kind: 'quick', entity: 'bike', name: 'Bike', category: 'fitness', delta100: 100, source: 'hand', noArea: true, startedAt: at(16), endedAt: at(17) });
    localStorage.setItem('daybyday_ledger', JSON.stringify(l));
  }, dates);
  await page.reload();
  await booted(page);
  await goTo(dates.y3);
  await page.click('.history-session:has-text("Bike")');
  check('it opens Correct hours, at that item', [await noWindow() ? 'none' : (await texts('.quick-add-title'))[0], await page.evaluate(() => { const s = document.querySelector('.history-correct select'); return s && s.selectedOptions[0].textContent; })], ['Correct hours', 'Bike (Done Today)']);
  await page.keyboard.press('Escape');

  // ── A phone: a finger scrolls, unless it holds ──
  const ctx = await newContext(page.context().browser(), { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await markOnboarded(p);
  await p.goto(page.url().split('#')[0]);
  await booted(p);
  await setUp(p);
  await p.evaluate(() => { window.location.hash = '#history'; });
  await p.waitForSelector('.history-day');
  await p.click('[data-step="prev"]');
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  let s = await spot(12, p);
  let y0 = await p.evaluate(() => window.scrollY);
  // Sent in one go: waiting for each to come back let a slow machine rest the
  // finger long enough to count as holding (CI, 2026-12-29).
  await Promise.all([touch('touchStart', s.x, s.y), ...[1, 2, 3, 4, 5, 6].map((i) => touch('touchMove', s.x, s.y - i * 20)), touch('touchEnd')]);
  await settled(p);
  check('a swipe over the timeline scrolls the page and draws nothing', [await p.evaluate(() => window.scrollY) > y0, await p.locator('.history-draft, .quick-add-modal').count()], [true, 0]);
  s = await spot(12, p);
  s.x = 100; // where a sideways swipe would open the areas drawer
  y0 = await p.evaluate(() => window.scrollY);
  await touch('touchStart', s.x, s.y);
  await p.waitForSelector('.history-draft');
  check('held: a half-hour block shows under the finger', await texts('.history-draft', p), ['12:00 PM–12:30 PM · 30m']);
  for (let i = 1; i <= 6; i += 1) await touch('touchMove', s.x + i * 15, s.y + i * 14);
  check('…and follows it, while the page and the areas drawer stay still', [await texts('.history-draft', p), await p.evaluate(() => window.scrollY) === y0, await p.locator('.sidebar-swiping').count()], [['12:00 PM–1:30 PM · 1h 30m'], true, 0]);
  await touch('touchEnd');
  await p.waitForSelector('.quick-add-modal');
  await settled(p);
  check('let go, the window has it, and fits the screen', await p.evaluate(() => { const r = document.querySelector('.quick-add-modal').getBoundingClientRect(); return [document.querySelector('.day-strip-words').textContent.replace(/\s/g, ' '), r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth]; }), ['12:00 PM – 1:30 PM', true]);
  await ctx.close();
});
