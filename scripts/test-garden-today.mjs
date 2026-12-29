// The garden across the top of Today (js/ui/garden/).
//
// Why this exists (2026-12-23): it replaced the app's name in the header, so
// it must cost nothing the page had before. Guarded here: Top 5 starts where
// it always did on a computer, on a phone the garden keeps its own strip
// whatever card comes first, a good spell moves nothing, only today's focus
// areas show, and the animation really stops when nobody can see it (a hidden
// loop costs battery all day). Also which plants a small scene picks: a tree
// must never lose its place to a sprig.
//
// The clock is Playwright's, paused: a frame happens only when the test runs
// the clock, so "moving or not" is exact. The clouds and the light on the
// stream never rest, so one second of frames always changes the picture.
import { runSuite, booted, newContext, noonToday, markOnboarded, settled } from './harness.mjs';
import { showcase, sproutScale } from '../js/ui/garden/showcase.js';
import { clearing } from '../js/ui/garden/clearing.js';

const plant = (species, size, plantedOn, status = 'healthy') => ({ species, size, plantedOn, status });
const grow = (days, hours = days) => ({ days, hours, needDays: 5, needHours: 5 });
const nursery = days => ({ small: grow(days), shrub: grow(days), tree: grow(days) });
const keys = (plot, max) => showcase(plot, max).map(i => i.key);

await runSuite('Garden: Today', 8349, async ({ page, check }) => {
  console.log('  — which plants show');
  const plot = {
    seedlings: [], nursery: nursery(3),
    plants: [plant('evenleaf', 'small', '2027-01-01'), plant('evenleaf', 'tree', '2027-03-01'), plant('evenleaf', 'tree', '2027-05-01'),
      plant('dawnpane', 'tree', '2027-06-01', 'wilting'), plant('prismfern', 'shrub', '2027-02-01')],
  };
  check('biggest first, a new kind before a second of the same, and always what\'s growing', keys(plot, 5),
    ['evenleaf-2', 'dawnpane-2-wilting', 'evenleaf-2', 'prismfern-1', 'seedling']);
  check('one place is all there is: what\'s growing', keys(plot, 1), ['seedling']);
  check('a seed until the first hours reach it', keys({ plants: [], seedlings: [], nursery: nursery(0) }, 5), ['seed']);
  const sprout = (days, hours) => showcase({ plants: [], seedlings: [], nursery: { ...nursery(1), small: grow(days, hours) } }, 1)[0];
  const tall = [sprout(1, .5), sprout(1, 1.5), sprout(2, 2), sprout(4, 5), sprout(4, 9)].map(sproutScale);
  check('every session makes the seedling taller, a second one the same day too', tall.slice(1, 4).every((s, i) => s > tall[i]), true);
  check('…to one and a half times at most: hours past what it needs add nothing', [tall[4] === tall[3], sproutScale(sprout(5, 9))], [true, 1.5]);
  check('no plot, no plants', [keys(undefined, 5), keys(plot, 0)], [[], []]);

  // Open sky at the left, where a good spell's words go (maintainer,
  // 2026-12-23: filling the width was tried and looked worse).
  const leftmost = [1, 2, 3].map(n => {
    const L = clearing({ W: 390, ground: 84, phone: true, n });
    return Math.min(...Array.from({ length: n }, (_, r) => Array.from({ length: Math.min(3, L.perArea) }, (__, i) => L.place(r, i, { z: 1 }).x)).flat()) > 110;
  });
  check('a phone keeps open sky at the left, with one, two or three areas', leftmost, [true, true, true]);

  console.log('  — on the page');
  const browser = page.context().browser(), url = page.url().split('#')[0];
  const open = async (options, focus, extra = {}) => {
    const ctx = await newContext(browser, options), p = await ctx.newPage();
    await markOnboarded(p);
    await p.clock.install({ time: noonToday() });
    await p.addInitScript(([ids, kv]) => {
      if (localStorage.getItem('daybyday_data')) return;
      const n = new Date(), date = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
      localStorage.setItem('daybyday_data', JSON.stringify({ date, goals: [{ name: 'One', hours: 1, progress: 0, category: 'career' }], distractions: [], quickDone: [], focusCategoryIds: ids }));
      Object.entries(kv).forEach(([k, v]) => localStorage.setItem(k, v));
    }, [focus, extra]);
    await p.goto(url);
    await booted(p);
    await drawn(p);
    return p;
  };
  // The scene waits for changes to settle before it draws (SETTLE_MS), then
  // loads its art: run the clock until it says it has drawn, in its final
  // place. The areas panel slides open as the app starts, in real time, and
  // the garden is drawn again where the page ends up; a picture taken before
  // that looked like movement under reduced motion (2026-12-23).
  const drawn = async (p) => {
    for (let i = 0; i < 100; i++) {
      await settled(p);
      await p.clock.runFor(200);
      if (await p.evaluate(() => {
        const c = document.querySelector('.garden-scene canvas[data-plants]');
        if (!c) return false;
        const r = c.getBoundingClientRect(), page = document.documentElement.clientWidth;
        const left = page <= 800 ? 0 : document.getElementById('col-left').getBoundingClientRect().left - 40;
        return Math.abs(r.left - left) <= 1 && Math.abs(r.right - page) <= 1;
      })) return;
    }
    throw new Error('the garden never drew in its place');
  };
  const plants = p => p.evaluate(() => document.querySelector('.garden-scene canvas').dataset.plants);
  const picture = p => p.evaluate(() => document.querySelector('.garden-scene canvas').toDataURL());
  // Going again after a rest takes the page a few real moments (what it draws
  // is loaded and laid out), however far the fake clock is wound on meanwhile.
  const moves = async p => { for (let i = 0; i < 40; i++) if (await moving(p)) return true; return false; };
  const moving = async p => { const a = await picture(p); await p.clock.runFor(1000); return (await picture(p)) !== a; };
  const top5 = p => p.evaluate(() => Math.round(document.getElementById('goals-section').getBoundingClientRect().top + window.scrollY));

  const p = await open({ viewport: { width: 1400, height: 900 } }, ['career', 'fitness']);
  await p.clock.pauseAt(await p.evaluate(() => Date.now()) + 1000);
  check('a computer: Top 5 starts where it always did', await top5(p), 160);
  check('one growing plant for each focus area', await plants(p), '2');
  check('the art the scene needs, not the whole set', await p.evaluate(() =>
    performance.getEntriesByType('resource').filter(r => r.name.includes('/art/flora/sprites/')).length < 8), true);
  check('it takes no clicks and says nothing to a screen reader', await p.evaluate(() => {
    const s = document.querySelector('.garden-scene');
    return [getComputedStyle(s).pointerEvents, s.getAttribute('aria-hidden')];
  }), ['none', 'true']);
  check('the page still has its heading, unseen', await p.evaluate(() => {
    const h = document.querySelector('h1.app-title'), r = h.getBoundingClientRect();
    return [h.textContent, r.width <= 1 && r.height <= 1];
  }), ['Day by Day', true]);
  check('the day the garden began is saved once, today', await p.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('daybyday_garden'));
    return [g.startedOn === JSON.parse(localStorage.getItem('daybyday_data')).date, g.actions];
  }), [true, []]);

  check('it moves', await moves(p), true);
  await p.evaluate(() => { location.hash = '#history'; });
  await p.waitForFunction(() => document.documentElement.dataset.view === 'history');
  check('History shows neither the garden nor the clock', await p.evaluate(() =>
    ['.garden-scene', '#header'].map(s => document.querySelector(s).getClientRects().length)), [0, 0]);
  check('…and it stands still there', await moving(p), false);
  await p.evaluate(() => { location.hash = ''; });
  await p.waitForFunction(() => document.documentElement.dataset.view === 'today');
  check('…and moves again on Today', await moves(p), true);
  await p.evaluate(() => document.documentElement.classList.add('focus-fullscreen-open'));
  await p.waitForFunction(() => document.documentElement.classList.contains('focus-fullscreen-open'));
  check('it stands still behind a focus session', await moving(p), false);
  await p.context().close();

  const still = await open({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' }, ['career']);
  check('reduce motion: drawn, and still', [await plants(still), await moving(still)], ['1', false]);
  await still.context().close();

  // Long-time user: hours from before the garden give an Heirloom plant.
  const cats = JSON.stringify([{ id: 'career', name: 'Career', icon: 'briefcase', color: '#2D6A4F', totalHours: 150 }]);
  const phone = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, ['career'], { daybyday_categories: cats });
  check('hours from before the garden show at once, beside what\'s growing', await plants(phone), '2');
  check('a phone: the garden has its own 80px, then Top 5', await top5(phone), 116);
  const spell = await phone.evaluate(() => {
    const s = document.querySelector('.spell-status'), before = document.getElementById('goals-section').getBoundingClientRect().top;
    s.textContent = 'Good spell since 11:20 AM';
    s.classList.add('active');
    const card = document.getElementById('goals-section').getBoundingClientRect(), r = s.getBoundingClientRect();
    const chip = document.querySelector('#goals-section .card-chip').getBoundingClientRect();
    return { moved: card.top !== before, onScreen: r.top >= 0, clearOfIcon: r.bottom <= chip.top, inOpenSky: r.right <= 110 && r.bottom <= 50 };
  });
  check('…a good spell moves nothing and covers nothing', spell, { moved: false, onScreen: true, clearOfIcon: true, inOpenSky: true });
  check('…whichever card comes first', await phone.evaluate(() => {
    const col = document.getElementById('col-left'), goals = document.getElementById('goals-section');
    col.append(goals);
    return Math.round(col.firstElementChild.getBoundingClientRect().top);
  }), 116);
  await phone.context().close();

  const none = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, []);
  check('no focus areas: the empty meadow keeps its place, so cards never jump', [await plants(none), await top5(none)], ['0', 116]);
  await none.context().close();
}, { moving: 'garden' });
