// The Garden page: every area's plot, and one plot opened.
//
// Why this exists (2026-12-25): the page is drawn on canvases, so a broken one
// looks like an empty card and no other test would notice. Guards that:
// - every area has a plot, in words as well as in the picture, today's focus
//   first, and a neglected one is told how it comes back;
// - #garden and #garden/<area> are real places: Back, a link and the dock work;
// - it draws again when the day's hours change, and rests when unseen;
// - on a phone, the dock's five fit and Settings can still be reached.
import { runSuite, booted, newContext, markOnboarded } from './harness.mjs';
import { plotLine, plotItems, growingRows } from '../js/ui/garden/plot-words.js';

await runSuite('Garden page', 8351, async ({ page, check }) => {
  // ── The words, from made-up plots ──
  const plant = (id, status, x) => ({ id, species: 'evenleaf', size: 'small', status, pos: { x, y: 0 } });
  const grow = (hours, days, spanDays, leaning = 'spirereed') => ({ hours, needHours: 20, days, needDays: 12, spanDays, needSpanDays: 21, leaning });
  const nursery = (n) => ({ small: n, shrub: n, tree: n });
  const none = nursery(grow(0, 0, 0, null));
  const plot = (plants, extra = {}) => ({ plants, seedlings: [], nursery: null, ...extra });
  check('one line for a plot: its plants, or how to bring them back, or what is starting', [
    plotLine(plot([plant('a', 'healthy', 0)])), plotLine(plot([plant('a', 'healthy', 0), plant('b', 'wilting', .4)])),
    plotLine(plot([plant('a', 'wilting', 0), plant('b', 'withered', .4)])), plotLine(plot([], { nursery: none })),
    plotLine(plot([], { nursery: nursery(grow(1, 1, 1)) })), plotLine(plot([])),
  ], ['1 plant', 'Thirsty. Any time brings it back', 'Withered. Any time brings it back', 'A seed, waiting for its first hour', 'A seedling, growing', 'Open ground']);
  check('what grows says how far it is, and never past what it needs', [
    growingRows(plot([], { nursery: nursery(grow(26, 9, 15)) }))[0].amount,
    growingRows(plot([], { nursery: nursery(grow(26, 14, 20)) }))[1].amount,
    growingRows(plot([], { nursery: nursery(grow(26, 14, 20)) }))[1].note, growingRows(plot([])).length,
  ], ['20h of 20h, 9 of 12 days', 'Nearly grown', 'It has its hours. It needs 1 more day to settle', 0]);
  const drawn = plotItems(plot([plant('a', 'withered', 0), { ...plant('b', 'healthy', 0), pos: null }], { nursery: none }));
  check('drawn: the plants with a place, as they fare, and one seed', drawn.map((i) => i.key).sort(), ['evenleaf-0-withered', 'seed']);

  // ── The page ──
  const seed = (p) => p.evaluate(() => {
    const day = JSON.parse(localStorage.getItem('daybyday_data')).date;
    const back = (n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const history = Array.from({ length: 40 }, (_, k) => {
      const areas = k < 20 ? ['career', 'fitness'] : ['career'];
      return { date: back(40 - k), focusCategoryIds: areas, goals: areas.map((c) => ({ name: c, category: c, hours: 1, progress: 40 })), quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [] };
    });
    localStorage.clear();
    Object.entries({
      daybyday_history: history, daybyday_garden: { v: 1, startedOn: back(41), actions: [] },
      daybyday_data: { date: day, goals: [{ name: 'Report', hours: 0, progress: 0, category: 'career' }], distractions: [], quickDone: [], focusCategoryIds: ['relationships', 'career'] },
    }).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
    localStorage.setItem('daybyday_sidebar', 'collapsed');
  });
  const drawnAll = (p) => p.waitForFunction(() => { const c = [...document.querySelectorAll('#garden-view .garden-bed canvas')]; return c.length && c.every((x) => x.dataset.plants); });
  const plots = (p) => p.evaluate(() => [...document.querySelectorAll('.garden-plot')].map((b) => [b.querySelector('.garden-plot-name').textContent, b.querySelector('.garden-plot-line').textContent]));
  const title = (p) => p.evaluate(() => document.querySelector('.garden-title')?.textContent);
  const at = (p, hash, name) => p.waitForFunction(([h, n]) => location.hash === h && document.querySelector('.garden-title')?.textContent === n, [hash, name]);

  console.log('  — computer');
  await page.setViewportSize({ width: 1400, height: 900 });
  await seed(page);
  await page.reload();
  await booted(page);
  await page.click('.dock-rail [data-view-link="garden"]');
  await drawnAll(page);
  const list = await plots(page);
  check('every area has a plot, today\'s focus first, in its own order', list.map((x) => x[0]), ['Relationships', 'Career', 'Fitness', 'Chores', 'General']);
  check('…with what it holds', [list[0][1], /^\d+ plants$/.test(list[1][1]), list[2][1], list[4][1]],
    ['A seed, waiting for its first hour', true, 'Thirsty. Any time brings it back', 'Open ground']);
  check('…and Today\'s header and garden are put away', await page.evaluate(() =>
    ['#header', '.garden-scene', '#today-view', '#history-view', '#garden-view'].map((s) => !!document.querySelector(s).getClientRects().length)), [false, false, false, false, true]);
  // Painted, not blank: the middle of each base has colour, and none is cut
  // off by its canvas or by its column.
  const painted = () => page.evaluate(() => [...document.querySelectorAll('.garden-bed canvas')].map((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, a = (x, y) => d[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3];
    let edge = 0;
    for (let y = 0; y < c.height; y++) edge = Math.max(edge, a(0, y), a(c.width - 1, y));
    for (let x = 0; x < c.width; x++) edge = Math.max(edge, a(x, 0));
    const box = c.getBoundingClientRect(), col = c.closest('.garden-plot, .garden-stage').getBoundingClientRect();
    return a(c.width / 2, c.height * .7) > 200 && edge < 12 && box.left >= col.left - 1 && box.right <= col.right + 1;
  }));
  check('every plot is painted, whole, inside its column', await painted(), [true, true, true, true, true]);

  await page.click('.garden-plot[data-area="career"]');
  await at(page, '#garden/career', 'Career');
  await drawnAll(page);
  check('a plot opens large, on what is growing in it', await page.evaluate(() => [
    document.querySelector('.garden-side-title').textContent, [...document.querySelectorAll('.garden-grow strong')].map((s) => s.textContent), document.activeElement.className.includes('garden-title'),
  ]), ['Growing now', ['Small', 'Shrub', 'Tree'], true]);
  check('…painted whole', await painted(), [true]);
  const moves = () => page.evaluate(async () => {
    const c = document.querySelector('.garden-bed canvas'), shot = () => c.toDataURL();
    const first = shot();
    for (let i = 0; i < 30; i++) { await new Promise((r) => requestAnimationFrame(r)); if (shot() !== first) return true; }
    return false;
  });
  check('its plants sway', await moves(), true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  // It draws once more as it comes to rest, so: still from some moment on. One
  // that goes on swaying never gets there.
  let still = false;
  for (let i = 0; i < 10 && !still; i++) still = !(await moves());
  check('…and stand still under "reduce motion"', still, true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await page.click('.garden-back');
  await at(page, '#garden', 'Garden');
  check('"Garden" goes back to them all, on the plot it came from', await page.evaluate(() => document.activeElement.dataset.area), 'career');
  await page.goBack();
  await page.waitForFunction(() => document.documentElement.dataset.view === 'today');
  check('…and Back is Today, not the plot again', await page.evaluate(() => location.hash), '');

  await page.goto(`${page.url().split('#')[0]}#garden/fitness`);
  await page.reload();
  await booted(page);
  await at(page, '#garden/fitness', 'Fitness');
  check('a link opens a plot; out of focus, it says so', await page.evaluate(() => document.querySelector('.garden-side-note').textContent),
    'These wait while Fitness is out of today\'s focus.');
  await page.click('.dock-rail [data-view-link="garden"]');
  await at(page, '#garden', 'Garden');
  check('the dock\'s Garden leaves a plot for them all', (await plots(page)).length, 5);
  await page.evaluate(() => { location.hash = '#garden/gone'; });
  await page.waitForFunction(() => location.hash === '#garden/gone');
  check('a plot that no longer exists shows them all', await title(page), 'Garden');

  // An hour logged elsewhere (another device's backup, a session): the page
  // catches up when you come back to it.
  await page.evaluate(() => { location.hash = '#garden/fitness'; });
  await at(page, '#garden/fitness', 'Fitness');
  await page.evaluate(() => { const g = window.DayByDayApp.getGoals()[0]; g.category = 'fitness'; g.hours = 1; document.dispatchEvent(new Event('visibilitychange')); });
  check('an hour in the area revives it, without a reload', await page.waitForFunction(() => /^\d+ plants$/.test(document.querySelector('.garden-stage .history-subtitle')?.textContent)).then(() => true), true);

  // Put back: the harness checks that every hour is on the record.
  await page.evaluate(() => { window.DayByDayApp.getGoals()[0].hours = 0; });

  console.log('  — phone');
  const ctx = await newContext(page.context().browser(), { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await markOnboarded(p);
  await p.goto(page.url().split('#')[0]);
  await booted(p);
  await seed(p);
  await p.reload();
  await booted(p);
  await p.tap('#dock-bar [data-view-link="garden"]');
  await drawnAll(p);
  check('one plot a row, nothing wider than the screen', await p.evaluate(() => [
    new Set([...document.querySelectorAll('.garden-plot')].map((b) => Math.round(b.getBoundingClientRect().left))).size, document.documentElement.scrollWidth <= innerWidth,
  ]), [1, true]);
  check('the dock: five, + in the middle, Garden marked', await p.evaluate(() => {
    const all = [...document.querySelectorAll('.dock-bar-btn')], add = document.querySelector('.dock-bar-add').getBoundingClientRect();
    return [all.map((b) => b.textContent.trim()), Math.abs(add.left + add.width / 2 - innerWidth / 2) < 2, document.querySelector('.dock-bar-btn[aria-current]').textContent.trim()];
  }), [['Today', 'History', 'Add', 'Garden', 'Areas'], true, 'Garden']);
  await p.tap('#dock-areas-btn');
  await p.waitForFunction(() => { const r = document.querySelector('#sidebar-settings-btn').getBoundingClientRect(); return r.width && r.left >= 0 && r.right <= innerWidth; });
  await p.tap('#sidebar-settings-btn');
  check('Settings opens from the top of Areas', await p.waitForSelector('.settings-modal').then(() => true), true);
  await ctx.close();
});
