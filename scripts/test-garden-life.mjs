// The garden's light and life: shadows, and the creatures that visit.
//
// Why this exists (2026-12-23): the garden first shipped to the maintainer
// with its shadows painted upside down, pointing AT the sun, and with no
// creatures at all, and every suite was green. Most of the rules here are
// invisible when they break: a date range that dies at midnight on 31
// December, a rare owl that comes nightly, an animal still running (and
// costing battery) behind History.
//
// Luck is seeded and the clock is Playwright's, paused: a creature comes and
// moves only while the test runs the clock.
import { runSuite, booted, newContext, markOnboarded, settled } from './harness.mjs';
import { canAppear, createScheduler, dayNumber, inDates } from '../js/ui/garden/schedule.js';
import { stream } from '../js/ui/garden/rng.js';
import { VISITORS } from '../js/ui/garden/visitors.js';
import { existsSync, readFileSync } from 'node:fs';

const at = s => new Date(s);
const by = id => VISITORS.find(v => v.id === id);
const art = new URL('../art/life/', import.meta.url);

await runSuite('Garden: light and life', 8348, async ({ page, check }) => {
  console.log('  — who may come');
  const newYear = { from: '12-01', to: '01-05' };
  check('a date range may cross the new year', ['2026-11-30T12:00', '2026-12-31T23:59', '2027-01-01T00:01', '2027-01-05T23:00', '2027-01-06T12:00']
    .map(d => inDates(newYear, at(d))), [false, true, true, true, false]);
  check('a night belongs to the day it began: the sleigh flies on past midnight', ['2026-12-24T02:00', '2026-12-24T21:00', '2026-12-26T02:00', '2026-12-26T21:00']
    .map(d => canAppear(by('sleigh'), { phase: 'night', date: at(d), season: 'winter' })), [false, true, true, false]);
  check('fireflies are for summer nights, and an owl needs a tree', [
    canAppear(by('fireflies'), { phase: 'night', date: at('2026-12-23T22:00'), season: 'winter' }),
    canAppear(by('fireflies'), { phase: 'night', date: at('2026-12-23T22:00'), season: 'summer' }),
    canAppear(by('owl'), { phase: 'night', date: at('2026-12-23T22:00'), season: 'winter', tallest: 40 }),
    canAppear(by('owl'), { phase: 'night', date: at('2026-12-23T22:00'), season: 'winter', tallest: 100 }),
  ], [false, true, false, true]);

  // One hour of nights, the owl as eager as can be; memory goes through JSON,
  // as it does between two page loads.
  let saved = '{}';
  const owls = date => {
    const who = createScheduler({ visitors: [{ ...by('owl'), perHour: 400 }], rng: stream(3), memory: JSON.parse(saved), onChange: m => { saved = JSON.stringify(m); } });
    let n = 0;
    for (let s = 0; s < 3600; s++) if (who.tick(1, { phase: 'night', date: at(date), season: 'winter', tallest: 110 })) n++;
    return n;
  };
  check('a rare one keeps its limits over a reload and past midnight: once, then two nights away',
    ['2026-12-30T22:00', '2026-12-31T01:00', '2026-12-31T22:00', '2027-01-01T22:00', '2027-01-02T22:00'].map(owls), [1, 0, 0, 0, 1]);
  check('days are counted over the new year', dayNumber(at('2027-01-01T12:00')) - dayNumber(at('2026-12-31T12:00')), 1);

  const day = { phase: 'day', date: at('2026-12-23T12:00'), season: 'winter', tallest: 110 };
  const firstCome = seed => {
    const who = createScheduler({ visitors: VISITORS.filter(v => !v.ambient), rng: stream(seed) });
    who.greet();
    for (let s = 1; s < 60; s++) if (who.tick(1, day)) return s;
    return Infinity;
  };
  check('somebody comes within ten seconds of arriving, whatever the luck', Math.max(...Array.from({ length: 200 }, (_, i) => firstCome(i + 1))) <= 10, true);
  const full = createScheduler({ visitors: [{ ...by('shooting-star'), perHour: 1e6 }], rng: stream(1) });
  const night = { phase: 'night', date: at('2026-12-23T22:00'), season: 'winter' };
  check('two at once at most; a rare one waits its turn instead of being lost',
    [Array.from({ length: 60 }, () => full.tick(1, night, ['a', 'b'])).every(v => v === null), full.tick(1, night, ['a'])?.id], [true, 'shooting-star']);
  const sheets = JSON.parse(readFileSync(new URL('creatures.json', art)));
  check('every visitor\'s art is there, light and dark', VISITORS.flatMap(v => v.art)
    .filter(n => !sheets[n] || !['light', 'dark'].every(k => existsSync(new URL(sheets[n].src[k], art)))), []);

  console.log('  — shadows');
  // One tree, painted with the sun low on each side of it, and again with no
  // sun at all; how much darker the ground in front of it is, on each side.
  const shade = await page.evaluate(async () => {
    const { createScene } = await import('/js/ui/garden/scene.js');
    const { clearing } = await import('/js/ui/garden/clearing.js');
    const { loadFlora } = await import('/js/ui/garden/tint.js');
    await loadFlora(['evenleaf-2']);
    const W = 1100, H = 212, layout = clearing({ W, ground: 137, phone: false, n: 1, clear: 222 });
    const item = { key: 'evenleaf-2', species: 'evenleaf', z: 2, sprout: false }, foot = layout.place(0, 0, item);
    const paint = (azimuth, items) => {
      const canvas = document.createElement('canvas');
      createScene({
        canvas, W, H, phone: false, dark: false, bg: [240, 243, 238], layout, wind: () => 0, areas: [{ color: '#2D6A4F', items }],
        sky: { phase: 'day', night: false, low: .5, dusk: 0, light: [255, 230, 190], body: { azimuth, altitude: 12 }, moon: { illumination: 1, waxing: true } },
      }).frame(0);
      const k = canvas.width / W;
      return x => {
        const d = canvas.getContext('2d').getImageData((foot.x + x - 8) * k, (foot.y + 5) * k, 16 * k, 6 * k).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += d[i + 3] ? d[i] + d[i + 1] + d[i + 2] : 765;
        return sum / (d.length / 4);
      };
    };
    // A sprout's place in the light, with nothing standing there, is the ground alone.
    const darker = azimuth => {
      const tree = paint(azimuth, [item]), bare = paint(azimuth, []);
      return [-45, 45].map(x => bare(x) - tree(x));
    };
    return { sunLeft: darker(80), sunRight: darker(280) };
  });
  const [awayR, towardL] = [shade.sunLeft[1], shade.sunLeft[0]], [awayL, towardR] = shade.sunRight;
  check('a shadow falls in front of its plant, on the side away from the sun',
    [awayR > 12, awayR > 4 * Math.abs(towardL), awayL > 12, awayL > 4 * Math.abs(towardR)], [true, true, true, true]);

  console.log('  — on the page');
  const browser = page.context().browser(), url = page.url().split('#')[0];
  const open = async (time, only, options = {}, extra = {}) => {
    const ctx = await newContext(browser, { viewport: { width: 1400, height: 900 }, timezoneId: 'America/New_York', ...options }), p = await ctx.newPage();
    await markOnboarded(p);
    await p.clock.install({ time: at(time) });
    await p.addInitScript(([date, kv]) => {
      let s = 7; // the same luck every run
      Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
      if (localStorage.getItem('daybyday_data')) return;
      localStorage.setItem('daybyday_data', JSON.stringify({ date, goals: [], distractions: [], quickDone: [], focusCategoryIds: ['career'] }));
      localStorage.setItem('daybyday_categories', JSON.stringify([{ id: 'career', name: 'Career', icon: 'briefcase', color: '#2D6A4F', totalHours: 150 }]));
      Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v));
    }, [time.slice(0, 10), extra]);
    await p.goto(url);
    await booted(p);
    // Only this one comes, so what the test sees doesn't hang on the draw.
    await p.evaluate(async id => {
      const { VISITORS: all } = await import('/js/ui/garden/visitors.js');
      for (const v of all) if (!v.ambient && v.id !== id) v.when = [];
      all.find(v => v.id === id).perHour *= 1000;
    }, only);
    return p;
  };
  const here = (p, name) => p.evaluate(n => [...document.querySelectorAll('.garden-life img')].filter(i => i.src.includes(`/${n}-`) && +i.parentElement.style.opacity > .5).length, name);
  // Runs the clock until a creature is there; its art loads in real time.
  const until = async (p, name) => {
    for (let i = 0; i < 150; i++) {
      await p.clock.runFor(200);
      await settled(p);
      if (await here(p, name)) return true;
    }
    return false;
  };
  const pose = p => p.evaluate(() => [...document.querySelectorAll('.garden-life > div')].map(d => d.style.transform).join());

  const p = await open('2026-12-23T12:00:00-05:00', 'squirrel');
  check('a squirrel comes by day', await until(p, 'squirrel'), true);
  check('…on the grass, below every plant\'s crown, and its stage clear of the clock and date', await p.evaluate(() => {
    const r = document.querySelector('.garden-life img[src*="squirrel"]').parentElement.getBoundingClientRect(), words = document.createRange();
    words.selectNodeContents(document.getElementById('date')); // the words, not their box: that's as wide as the header
    const date = words.getBoundingClientRect(), stage = document.querySelector('.garden-life:last-child').getBoundingClientRect();
    return [r.bottom > 125 && r.bottom < 150, stage.left >= date.right || `${stage.left} < ${date.right}`];
  }), [true, true]);
  check('a click goes through the creatures to the page', await p.evaluate(() => {
    const r = document.querySelector('.garden-life img[src*="squirrel"]').parentElement.getBoundingClientRect();
    return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.garden-scene');
  }), false);
  const before = await pose(p);
  await p.clock.runFor(3000);
  check('it moves', await pose(p) !== before, true);
  await p.evaluate(() => { location.hash = '#history'; });
  await p.waitForFunction(() => document.documentElement.dataset.view === 'history');
  const paused = await pose(p);
  await p.clock.runFor(3000);
  check('…and stands still while History is open', await pose(p), paused);
  await p.context().close();

  const n = await open('2026-12-23T21:30:00-05:00', 'owl');
  check('an owl comes by night, and the visit is remembered', [await until(n, 'owl'), await n.evaluate(() => JSON.parse(localStorage.getItem('daybyday_visitors')).owl.n)], [true, 1]);
  await n.context().close();

  const bad = await open('2026-12-23T12:00:00-05:00', 'robin', {}, { daybyday_visitors: '{oops' });
  check('a damaged memory of visits stops nobody', await until(bad, 'robin'), true);
  await bad.context().close();

  const still = await open('2026-12-23T12:00:00-05:00', 'squirrel', { reducedMotion: 'reduce' });
  await still.waitForSelector('.garden-scene canvas', { state: 'attached' });
  // fixed wait: twice as long as anybody takes to come, on the test's own clock
  await still.clock.runFor(20000);
  await settled(still);
  check('reduce motion: no creatures', await still.evaluate(() => [document.querySelectorAll('.garden-life img').length, !!document.querySelector('canvas[data-plants]')]), [0, true]);
  await still.context().close();
});
