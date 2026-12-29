// The Garden page: every area's plot, and one plot opened.
//
// Why this exists (2026-12-25): the page is drawn on canvases, so a broken one
// looks like an empty card and no other test would notice. Guards that:
// - every area has a plot, in words as well as in the picture, today's focus
//   first, and a neglected one is told how it comes back;
// - #garden and #garden/<area> are real places: Back, a link and the dock work;
// - it draws again when the day's hours change, and rests when unseen;
// - a tap finds the plant whose glass is under it, though their boxes overlap,
//   and the story says only what the record can (2026-12-26);
// - the Collection tells found, lost and not found yet apart;
// - a butterfly comes, and stays when the page is redrawn;
// - on a phone, the dock's five fit and Settings can still be reached.
import { SPECIES } from '../js/core/garden.js';
import { runSuite, booted, newContext, markOnboarded } from './harness.mjs';
import { plotLine, plotItems, growingRows, growingKind, plantStory, collectionCards } from '../js/ui/garden/plot-words.js';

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
  // The kind said once: three rows each naming Evenleaf read as three facts.
  const lean = (s, b, t) => plot([], { nursery: { small: grow(1, 1, 1, s), shrub: grow(1, 1, 1, b), tree: grow(1, 1, 1, t) } });
  const says = (p) => [growingKind(p).kind, ...growingRows(p).map((r) => r.note)];
  check('the kind is said once, and on a row only where it differs or can\'t be told yet', [
    says(lean('dawnpane', 'dawnpane', 'dawnpane')), says(lean(null, 'dawnpane', 'spirereed')), says(lean('dawnpane', 'dawnpane', 'spirereed')), says(lean(null, null, null)),
  ], [['Looks like Dawnpane.', '', '', ''], ['Looks like Spirereed.', 'Too early to tell what kind', 'This one looks like Dawnpane', ''],
    ['Looks like Dawnpane.', '', '', 'This one looks like Spirereed'], ['', '', '', '']]);
  const next = lean('dawnpane', 'dawnpane', 'dawnpane');
  next.nursery.small = grow(0, 0, 0, null);
  check('…one not begun yet waits for its first hour', growingRows(next)[0].note, 'Starts with the next hour');
  check('…too early for all: it says so', [growingKind(lean(null, null, null)).why, growingKind(plot([], { nursery: none })).why, growingKind(plot([]))],
    ['Too early to tell what kind. How you work will decide.', 'They start with the first hour. How you work decides the kind.', null]);
  const drawn = plotItems(plot([plant('a', 'withered', 0), { ...plant('b', 'healthy', 0), pos: null }], { nursery: none }));
  check('drawn: the plants with a place, as they fare, and one seed', drawn.map((i) => i.key).sort(), ['evenleaf-0-withered', 'seed']);

  // ── A plant's story ──
  const facts = { focusPct: 94 }, story = (extra, tendedOn = '2026-12-26') => plantStory({ species: 'spirereed', size: 'tree', status: 'healthy', grownFrom: '2026-10-03', grownTo: '2026-12-09', hours: 64.2, days: 41, facts, ...extra }, 'Reading', { today: '2026-12-26', tendedOn });
  const said = story({});
  check('a story: when, how much, and what about the work made it this kind', [said.title, /64 hours in Reading over 41 days/.test(said.lines[0]), said.lines[1], said.lines[2]],
    ['Spirereed tree', true, 'Most of that was in long sessions of an hour and a half or more. That\'s what makes a Spirereed.', 'Tended today.']);
  check('…for a small one, one from before the garden, one brought back', [
    story({ species: 'evenleaf', size: 'small' }).title, / an Evenleaf\.$/.test(story({ species: 'evenleaf' }).lines[1]),
    /before the garden began/.test(story({ heritage: true, species: 'heirloom', facts: null, days: null }).lines[0]), /^Brought back/.test(story({ replanted: true, facts: null }).lines[0]),
  ], ['Small Evenleaf', true, true, true]);
  check('…a neglected one says how it comes back, never how long it was left', [story({ status: 'wilting' }, '2026-12-01').lines.at(-1), story({}, '2026-12-24').lines.at(-1)],
    ['Thirsty. Any time in Reading brings it back.', 'Doing well.']);
  check('…last year\'s dates say their year', [/2025/.test(story({ grownFrom: '2025-12-20', grownTo: '2026-01-20' }).lines[0]), /2026/.test(said.lines[0])], [true, false]);
  check('every kind has its reason', SPECIES.filter((s) => s.id !== 'heirloom').map((s) => story({ species: s.id }).lines.length), Array(10).fill(3));

  // ── The Collection ──
  const entry = (species, size, ...plants) => ({ species, size, plants: plants.map((p) => ({ areaId: 'a', plantedOn: '2026-10-01', lostOn: null, converted: false, ...p })) });
  const cards = (list) => collectionCards(list, () => 'Reading', '2026-12-26');
  const some = cards([entry('dawnpane', 'small', {}, {}), entry('dawnpane', 'tree', { lostOn: '2026-11-01' }), entry('mendvine', 'shrub', { lostOn: '2026-12-02' }), entry('spirereed', 'tree', { converted: true })]);
  check('the Collection: found first, then lost, then not found yet; an Heirloom only if there is one',
    [some.found, some.total, cards([entry('heirloom', 'tree', {})]).total, some.cards.slice(0, 4).map((c) => [c.species, c.state, c.size])],
    [3, 10, 11, [['spirereed', 'found', 'tree'], ['dawnpane', 'found', 'small'], ['mendvine', 'lost', 'shrub'], ['braidstem', 'unknown', 'tree']]]);
  check('…a kind not found yet keeps its name and says how it grows', [some.cards[3].name, some.cards[3].line, some.cards[1].note, some.cards[2].note], ['Not found yet', 'Tasks shared with another area', '3 grown', 'Rare, 1 grown']);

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
    ['A seed, waiting for its first hour', true, 'Thirsty. Any time brings it back', 'A seed, waiting for its first hour']);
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
  // Plants move by whole pixels, so in light air nothing may change for half a
  // second or more (one watch in eight): moving gets 300 frames to show itself.
  const moves = (frames = 30) => page.evaluate(async (most) => {
    // The page may still redraw itself into a new canvas; the old one never
    // changes again, so a swap starts the watch over.
    let c = null, first = '';
    for (let i = 0; i < most; i++) {
      const now = document.querySelector('.garden-bed canvas');
      if (now !== c || !now.dataset.plants) { c = now; first = c.toDataURL(); i = 0; } else if (c.toDataURL() !== first) return true;
      await new Promise((r) => requestAnimationFrame(r));
    }
    return false;
  }, frames);
  check('its plants sway', await moves(300), true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  // It draws once more as it comes to rest, so: still from some moment on. One
  // that goes on swaying never gets there.
  let still = false;
  for (let i = 0; i < 10 && !still; i++) still = !(await moves());
  check('…and stand still under "reduce motion"', still, true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // Every plant: a tap where only its own glass is opens its own story, and the
  // boxes over it belong to others as often as not.
  const wrongOnes = await page.evaluate(async () => {
    const buttons = [...document.querySelectorAll('.garden-plant')], canvas = document.querySelector('.garden-bed canvas'), box = canvas.getBoundingClientRect(), wrong = [];
    for (const b of buttons) {
      const r = b.getBoundingClientRect(), x = r.left + r.width / 2;
      let own = false;
      for (let y = r.top + 2; y < r.bottom && !own; y += 3) {
        const top = document.elementFromPoint(x, y);
        if (!top || !box.width) continue;
        top.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: x, clientY: y }));
        own = document.querySelector('.garden-plant[aria-expanded="true"]') === b;
        document.querySelector('.garden-story-close')?.click();
      }
      if (!own) wrong.push(b.getAttribute('aria-label'));
    }
    return { plants: buttons.length > 3, wrong };
  });
  check('a tap finds each plant by its glass', wrongOnes, { plants: true, wrong: [] });
  // Two trees, one before the other: inside both boxes, each is found where it shows.
  check('…even inside another\'s box', await page.evaluate(async () => {
    const [{ createPlot }, { loadFlora }] = await Promise.all([import('/js/ui/garden/plot.js'), import('/js/ui/garden/tint.js')]);
    await loadFlora(['evenleaf-2', 'dawnpane-2']);
    const item = (id, species, x, y) => ({ id, key: `${species}-2`, species, x, y, z: 2, sprout: false });
    const plot = createPlot({ canvas: document.createElement('canvas'), R: 300, head: 200, color: '#2D6A4F', dark: false, wind: () => 0,
      items: [item('back', 'evenleaf', 0, -.1), item('front', 'dawnpane', .12, .2)], sky: { body: { altitude: 30 }, side: 0, light: [255, 244, 214], dusk: 0 } });
    const [a, b] = plot.spots, seen = new Set();
    for (let x = Math.max(a.x, b.x); x < Math.min(a.x + a.w, b.x + b.w); x += 4) for (let y = Math.max(a.y, b.y); y < Math.min(a.y + a.h, b.y + b.h); y += 4) seen.add(plot.at(x, y));
    return [seen.has('back'), seen.has('front'), plot.at(5, 5)];
  }), [true, true, null]);
  await page.locator('.garden-plant').first().focus();
  await page.keyboard.press('Enter');
  const shownStory = await page.evaluate(() => [document.querySelector('.garden-side .garden-story-title').textContent, document.activeElement.getAttribute('aria-label')]);
  check('from the keyboard: the story stands beside the plot, in place of what is growing', [shownStory[0] === shownStory[1], await page.locator('.garden-grow').count()], [true, 0]);
  await page.keyboard.press('Escape');
  check('…and Escape closes it, back on its plant', await page.evaluate(() => [document.querySelectorAll('.garden-story').length, document.querySelectorAll('.garden-grow').length, document.activeElement.className]), [0, 3, 'garden-plant']);

  await page.click('.garden-back');
  await at(page, '#garden', 'Garden');
  check('"Garden" goes back to them all, on the plot it came from', await page.evaluate(() => document.activeElement.dataset.area), 'career');
  await page.goBack();
  await page.waitForFunction(() => document.documentElement.dataset.view === 'today');
  check('…and Back is Today, not the plot again', await page.evaluate(() => location.hash), '');

  await page.click('.dock-rail [data-view-link="garden"]');
  await at(page, '#garden', 'Garden');
  await page.click('#garden-tab-collection');
  await page.waitForFunction(() => { const c = [...document.querySelectorAll('.garden-card canvas')]; return c.length && c.every((x) => x.style.width); });
  const kinds = await page.evaluate(() => {
    const ink = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 20; return n > 200; };
    const all = [...document.querySelectorAll('.garden-card')];
    return [location.hash, all.length >= 10, all.every((c) => ink(c.querySelector('canvas'))), all.filter((c) => c.classList.contains('garden-card--found')).length > 0, new RegExp(`of ${all.length} kinds found`).test(document.querySelector('.history-subtitle').textContent), document.activeElement.id];
  });
  check('the Collection: every kind has its picture, found or not, and a count', kinds, ['#garden-collection', true, true, true, true, 'garden-tab-collection']);
  await page.reload();
  await booted(page);
  check('…a reload stays on it', await page.waitForSelector('.garden-card').then(() => true), true);
  await page.focus('#garden-tab-collection');
  await page.keyboard.press('ArrowLeft');
  await at(page, '#garden', 'Garden');
  await page.goBack();
  await page.waitForFunction(() => document.documentElement.dataset.view === 'today');
  check('…and Back leaves the Garden, not the tab', await page.evaluate(() => location.hash), '');

  await page.goto(`${page.url().split('#')[0]}#garden/fitness`);
  await page.reload();
  await booted(page);
  await at(page, '#garden/fitness', 'Fitness');
  check('a link opens a plot; out of today\'s focus, it grows like any other', await page.evaluate(() => document.querySelector('.garden-side-note').textContent),
    'Every hour here grows all three.');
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

  console.log('  — editing');
  await page.evaluate(() => { location.hash = '#garden/career'; });
  await at(page, '#garden/career', 'Career');
  await page.waitForSelector('.garden-plant');
  await page.click('.garden-edit');
  await page.waitForSelector('.garden-open--editing .garden-plant');
  const log = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('daybyday_garden')).actions);
  const saved = async (p, n) => { await p.waitForFunction((k) => JSON.parse(localStorage.getItem('daybyday_garden')).actions.length === k, n); return (await log(p)).at(-1); };
  const drawnAgain = (p) => p.waitForFunction(() => document.querySelector('.garden-bed canvas').dataset.plants);
  // A plant's foot, on the page, and a place it can be taken hold of.
  const grip = (p, i) => p.evaluate((n) => { const b = document.querySelectorAll('.garden-plant')[n], r = b.getBoundingClientRect(); return { id: b.dataset.keep, x: r.left + r.width / 2, y: r.bottom - 4 }; }, i);
  check('Edit says what can be done, and shows the points', await page.evaluate(() => [document.querySelector('.garden-side-title').textContent, document.querySelector('.garden-points').textContent, document.querySelector('.garden-edit').textContent, document.querySelectorAll('.garden-grow').length]),
    ['Editing', '0points', 'Done', 0]);
  const one = await grip(page, 0), box = await page.locator('.garden-bed canvas').boundingBox();
  await page.mouse.move(one.x, one.y);
  await page.mouse.down();
  await page.mouse.move(one.x + 20, one.y, { steps: 3 });
  await page.mouse.move(box.x + box.width * .3, box.y + box.height * .62, { steps: 5 });
  await page.mouse.up();
  const put = await saved(page, 1);
  await drawnAgain(page);
  const now = await page.evaluate((id) => { const r = document.querySelector(`.garden-plant[data-keep="${CSS.escape(id)}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 4 }; }, put.plantId);
  check('a plant is dragged to a new place, and stays there', [put.type, Math.abs(now.x - (box.x + box.width * .3)) < box.width * .12, Math.abs(now.x - one.x) + Math.abs(now.y - one.y) > 30], ['place', true, true]);
  check('…without its trade being asked for', await page.locator('.garden-story').count(), 0);
  const two = await grip(page, 1);
  await page.mouse.move(two.x, two.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .5, box.y - 200, { steps: 6 });
  await page.mouse.up();
  check('let go of far outside, it goes back', [(await log(page)).length, await page.evaluate(() => document.querySelectorAll('.garden-open--editing').length)], [1, 1]);
  await page.locator('.garden-plant').first().focus();
  const focused = await page.evaluate(() => document.activeElement.dataset.keep);
  await page.keyboard.press('ArrowLeft');
  const stepped = await saved(page, 2);
  await page.waitForFunction((id) => document.activeElement.dataset.keep === id, focused);
  check('the arrow keys move one too, and keep hold of it', [stepped.type, stepped.plantId === focused], ['place', true]);

  await page.keyboard.press('Enter');
  check('a tap asks before trading, and says what for', await page.evaluate(() => [/^Trade it for \d+ points\?$/.test(document.querySelector('.garden-story p').textContent), [...document.querySelectorAll('.garden-story button')].map((b) => b.textContent)]), [true, ['Keep it', 'Trade it']]);
  await page.click('.garden-story-actions .btn-ghost');
  check('…"Keep it" keeps it', [(await log(page)).length, await page.locator('.garden-story').count()], [2, 0]);
  const before = await page.locator('.garden-plant').count();
  await page.keyboard.press('Enter');
  await page.click('.garden-story-actions .btn-primary');
  const sold = await saved(page, 3);
  await drawnAgain(page);
  await page.waitForFunction((n) => document.querySelectorAll('.garden-plant').length === n, before - 1);
  check('…"Trade it" takes it off the plot, for points', [sold.type, sold.plantId === focused, await page.evaluate(() => [parseInt(document.querySelector('.garden-points').textContent, 10) > 0, /^Traded for \d+ points\.$/.test(document.querySelector('.garden-said').textContent)])], ['convert', true, [true, true]]);
  await page.reload();
  await booted(page);
  await page.waitForSelector('.garden-plant');
  check('a reload: the choices hold, and nothing is being edited', [await page.locator('.garden-plant').count(), await page.locator('.garden-open--editing').count()], [before - 1, 0]);
  await page.click('.garden-edit');
  await page.waitForSelector('.garden-open--editing .garden-plant');
  await page.click('.garden-side > .garden-quiet');
  const asked = await page.evaluate(() => document.querySelector('.garden-story').textContent);
  await page.click('.garden-story-actions .btn-primary');
  const wiped = await saved(page, 4);
  await page.waitForFunction(() => document.querySelectorAll('.garden-plant').length === 0);
  check('"Clear this plot" asks, then trades what stands there', [/^Clear this plotTrade all \d+ plants for \d+ points\?/.test(asked), wiped.type, wiped.plants.length === before - 1], [true, 'clear', true]);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.garden-open--editing') && document.querySelectorAll('.garden-grow').length === 3);
  check('Escape is Done', true, true);

  console.log('  — a lost kind, brought back');
  const other = await newContext(page.context().browser(), { viewport: { width: 1400, height: 900 } });
  const q = await other.newPage();
  await markOnboarded(q);
  await q.goto(page.url().split('#')[0]);
  await booted(q);
  await q.evaluate(() => {
    const day = JSON.parse(localStorage.getItem('daybyday_data')).date;
    const back = (n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    // Mornings in Chores, long ago: Dawnpanes, lost since. Then steady Career.
    const history = Array.from({ length: 100 }, (_, k) => {
      const date = back(100 - k), c = k < 20 ? 'chores' : 'career', start = new Date(`${date}T08:00:00`).getTime();
      return { date, focusCategoryIds: [c], goals: [{ name: c, category: c, hours: 1, progress: 40 }], quickDone: [], distractions: [], successes: [], failures: [],
        focusSessions: c === 'chores' ? [{ id: `s${k}`, startedAt: start, timestamp: start + 36e5, category: c, totalMins: 60, focusPct: 80 }] : [] };
    });
    localStorage.clear();
    Object.entries({ daybyday_history: history, daybyday_garden: { v: 1, startedOn: back(101), actions: [] },
      daybyday_data: { date: day, goals: [], distractions: [], quickDone: [], focusCategoryIds: ['career'] } }).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
  });
  await q.goto(`${page.url().split('#')[0]}#garden-collection`);
  await q.reload();
  await booted(q);
  const lostCard = '.garden-card--lost[data-species="dawnpane"]';
  await q.waitForSelector(lostCard);
  check('without the points, a lost kind says what it takes', await q.evaluate((s) => [document.querySelector(s).lastChild.textContent, document.querySelectorAll('.garden-card button').length], lostCard), ['10 points bring it back. You have 0', 0]);
  await q.evaluate(() => { location.hash = '#garden/career'; });
  await q.waitForSelector('.garden-plant');
  await q.click('.garden-edit');
  await q.waitForSelector('.garden-open--editing .garden-plant');
  await q.locator('.garden-plant[aria-label*="tree"], .garden-plant[aria-label*="shrub"]').first().focus();
  await q.keyboard.press('Enter');
  await q.click('.garden-story-actions .btn-primary');
  await saved(q, 1);
  await q.evaluate(() => { location.hash = '#garden-collection'; });
  await q.click(`${lostCard} .garden-quiet`);
  const choices = await q.evaluate(() => [...document.querySelectorAll('.garden-story-choices button')].map((b) => b.textContent));
  await q.click('.garden-story-choices button:has-text("Fitness")');
  await q.waitForFunction(() => location.hash === '#garden/fitness' && document.querySelector('.garden-grow'));
  const again = (await log(q)).at(-1);
  check('with them: choose an area with room, and it starts there', [choices.includes('Fitness') && choices.includes('Career'), again.type, again.species, again.areaId, await q.evaluate(() => [document.querySelector('.garden-grow strong').textContent, document.querySelector('.garden-stage .history-subtitle').textContent, document.querySelectorAll('.garden-story-overlay').length])],
    [true, 'replant', 'dawnpane', 'fitness', ['Dawnpane', 'A seedling, growing', 0]]);
  await q.evaluate(() => { location.hash = '#garden-collection'; });
  await q.waitForSelector(lostCard);
  check('…and its card says where it is growing', await q.evaluate((s) => document.querySelector(s).lastChild.textContent, lostCard), 'Growing back in Fitness');
  await other.close();

  console.log('  — a butterfly');
  // Midsummer noon where the browser says it is; the clock is ours, so nobody
  // waits. Which plot, and where it lands, is luck.
  const south = await newContext(page.context().browser(), { viewport: { width: 1400, height: 900 }, timezoneId: 'Australia/Sydney' });
  const b = await south.newPage();
  await markOnboarded(b);
  await b.clock.install({ time: new Date('2026-12-26T01:00:00Z') });
  await b.goto(page.url().split('#')[0]);
  const wake = async (what) => { for (let i = 0; i < 40; i++) { if (await b.evaluate(what)) return true; await b.clock.runFor(500); } return false; };
  await wake(() => !!window.DayByDayApp);
  await seed(b);
  await b.evaluate(() => { location.hash = '#garden/career'; });
  await b.reload();
  check('on a summer day one comes to the open plot', await wake(() => [...document.querySelectorAll('.garden-flyers img')].some((i) => i.src.includes('butterfly') && +i.parentElement.style.opacity > .5)), true);
  await b.evaluate(() => { window.__flyer = document.querySelector('.garden-flyers img'); window.__bed = document.querySelector('.garden-bed canvas'); document.documentElement.dataset.theme = 'dark'; });
  await wake(() => window.__bed !== document.querySelector('.garden-bed canvas') && !!document.querySelector('.garden-bed canvas').dataset.plants);
  check('…and stays when the page is drawn again', await b.evaluate(() => window.__bed !== document.querySelector('.garden-bed canvas') && window.__flyer.isConnected), true);
  await b.evaluate(() => { location.hash = '#garden'; });
  await wake(() => document.querySelectorAll('.garden-plot').length === 5);
  check('…but not on to another page', await b.evaluate(() => window.__flyer.isConnected), false);
  await south.close();

  console.log('  — a picture that won\'t load');
  const poor = await newContext(page.context().browser(), { viewport: { width: 1400, height: 900 } });
  const c = await poor.newPage(), broke = [];
  c.on('pageerror', (e) => broke.push(e.message));
  await markOnboarded(c);
  await c.goto(page.url().split('#')[0]);
  await booted(c);
  await seed(c);
  await c.route(/\/art\/flora(-large)?\/.*seed[^/]*\.webp/, (r) => r.abort());
  await c.evaluate(() => { location.hash = '#garden/career'; });
  await c.reload();
  await booted(c);
  await c.waitForSelector('.garden-plant');
  check('the rest are drawn without it, and nothing breaks', [await c.locator('.garden-plant').count() > 3, broke], [true, []]);
  await poor.close();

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
  await p.tap('.garden-plot[data-area="career"]');
  await p.waitForSelector('.garden-plant');
  const spot = await p.evaluate(() => { const c = document.querySelector('.garden-plant'); c.scrollIntoView({ block: 'center' }); return c.dataset.keep; });
  await p.locator(`.garden-plant[data-keep="${spot}"]`).focus();
  await p.keyboard.press('Enter');
  await p.waitForSelector('.garden-story-sheet');
  check('a story comes up from the bottom, over a page that holds still', await p.evaluate(() => {
    const r = document.querySelector('.garden-story-sheet').getBoundingClientRect(), x = document.querySelector('.garden-story-close').getBoundingClientRect();
    return [Math.round(r.bottom) >= innerHeight - 1 || 'rising', x.width >= 36 && x.height >= 36, document.documentElement.classList.contains('modal-open'), document.querySelectorAll('.garden-grow').length];
  }), [true, true, true, 3]);
  await p.touchscreen.tap(195, 60);
  await p.waitForFunction(() => !document.querySelector('.garden-story-overlay') && !document.documentElement.classList.contains('modal-open'));
  check('…and a tap outside puts it away', await p.evaluate(() => document.querySelectorAll('.garden-plant[aria-expanded="true"]').length), 0);
  await p.tap('.garden-edit');
  await p.waitForSelector('.garden-open--editing .garden-plant');
  await p.evaluate(() => window.scrollTo(0, 0));
  const hand = await grip(p, 0), cdp = await ctx.newCDPSession(p);
  const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await finger('touchStart', hand.x, hand.y);
  for (let i = 1; i <= 8; i++) await finger('touchMove', hand.x - 7 * i, hand.y - 6 * i);
  await finger('touchEnd');
  const slid = await saved(p, 1);
  check('a finger moves a plant, not the page, and opens no drawer', [slid.type, await p.evaluate(() => [scrollY, document.querySelector('#life-sidebar').getBoundingClientRect().right > 60])], ['place', [0, false]]);
  await p.goBack();
  await p.waitForFunction(() => location.hash === '#garden');
  await p.tap('#garden-tab-collection');
  await p.waitForSelector('.garden-card');
  check('the Collection: two a row, nothing wider than the screen', await p.evaluate(() => [
    new Set([...document.querySelectorAll('.garden-card')].map((c) => Math.round(c.getBoundingClientRect().left))).size, document.documentElement.scrollWidth <= innerWidth,
  ]), [2, true]);

  await p.tap('#dock-areas-btn');
  await p.waitForFunction(() => { const r = document.querySelector('#sidebar-settings-btn').getBoundingClientRect(); return r.width && r.left >= 0 && r.right <= innerWidth; });
  await p.tap('#sidebar-settings-btn');
  check('Settings opens from the top of Areas', await p.waitForSelector('.settings-modal').then(() => true), true);
  await ctx.close();
}, { moving: true });
