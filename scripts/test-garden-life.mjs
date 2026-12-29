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
import { clearing } from '../js/ui/garden/clearing.js';
import { lightAt, skyLight } from '../js/ui/garden/scene.js';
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
    canAppear(by('owl'), { phase: 'night', date: at('2026-12-23T22:00'), season: 'winter', tallest: 30 }),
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
    const who = createScheduler({ visitors: VISITORS, rng: stream(seed) });
    who.greet();
    for (let s = 1; s < 60; s++) if (who.tick(1, day)) return s;
    return Infinity;
  };
  check('somebody comes within ten seconds of arriving, whatever the luck', Math.max(...Array.from({ length: 200 }, (_, i) => firstCome(i + 1))) <= 10, true);
  const full = createScheduler({ visitors: [{ ...by('fox'), perHour: 1e6 }], rng: stream(1) });
  const dusk = { phase: 'dusk', date: at('2026-12-23T22:00'), season: 'winter' };
  check('two at once at most; a rare one waits its turn instead of being lost',
    [Array.from({ length: 60 }, () => full.tick(1, dusk, ['a', 'b'])).every(v => v === null), full.tick(1, dusk, ['a'])?.id], [true, 'fox']);
  full.undo(by('fox'));
  let again = null;
  for (let s = 0; s < 60 && !again; s++) again = full.tick(1, dusk);
  check('a visit cut short by a resize doesn\'t count: it can still come that day', again?.id, 'fox');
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
        sky: { phase: 'day', night: false, low: .5, dusk: 0, light: [255, 230, 190], side: (azimuth - 180) / 100, body: { altitude: 12 }, moon: { illumination: 1, litRight: true } },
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

  console.log('  — sunrise and sunset');
  const low = await page.evaluate(async () => {
    const { createScene, skyLight } = await import('/js/ui/garden/scene.js');
    const { clearing } = await import('/js/ui/garden/clearing.js');
    const { loadFlora } = await import('/js/ui/garden/tint.js');
    await loadFlora(['evenleaf-2']);
    const at = (time) => skyLight(new Date(time), { lat: 40.7, lon: -74 }).gold;
    const W = 1100, H = 212, ground = 137, layout = clearing({ W, ground, phone: false, n: 1, clear: 222 });
    const item = { key: 'evenleaf-2', species: 'evenleaf', z: 2, sprout: false }, spot = layout.place(0, 0, item);
    const paint = (gold, azimuth, items, altitude = 3) => {
      const canvas = document.createElement('canvas');
      createScene({
        canvas, W, H, phone: false, dark: false, bg: [240, 243, 238], layout, wind: () => 0, areas: [{ color: '#2D6A4F', items }],
        sky: { phase: 'day', night: false, low: 1, dusk: .5, gold, light: [255, 200, 140], side: (azimuth - 180) / 100, body: { altitude }, moon: { illumination: 1, litRight: true } },
      }).frame(0);
      const k = canvas.width / W, g = canvas.getContext('2d');
      return (x0, y0, x1, y1) => {
        const d = g.getImageData(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k).data, sum = [0, 0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 4; j++) sum[j] += d[i + j] * (j < 3 ? d[i + 3] / 255 : 1);
        return sum.map((v) => v / (d.length / 4));
      };
    };
    const crown = [spot.x - 25, spot.y - 70, spot.x + 25, spot.y - 40];
    const [day, dusk] = [0, 1].map((gold) => paint(gold, 280, [item])(...crown));
    const top = paint(1, 180, [])(300, 0, 1000, 4)[3] / 255;
    return {
      when: { noon: at('2026-12-23T17:00:00Z'), sunset: at('2026-12-23T21:30:00Z') > .7, afterSunset: at('2026-12-23T21:50:00Z') > .3, night: at('2026-12-24T03:00:00Z'), sunrise: at('2026-12-23T12:25:00Z') > .7 },
      darker: (day[0] + day[1] + day[2]) - (dusk[0] + dusk[1] + dusk[2]), green: dusk[1] - Math.max(dusk[0], dusk[2]), top,
    };
  });
  check('the golden time comes with the real sunrise and sunset, and goes', low.when, { noon: 0, sunset: true, afterSunset: true, night: 0, sunrise: true });
  check('…plants go dark against the light, but keep their area\'s colour', [low.darker > 15 || low.darker, low.green > 5 || low.green], [true, true]);
  check('…and even then the sky fades out before the top of the page', low.top < .25 || low.top, true);

  console.log('  — the top of the scene stays blank');
  // The sun once climbed to 20px from the top of the window at noon. Painted
  // without plants (only they may stand there), at every height of the light,
  // while the clouds go by: how solid the scene gets above the line, and below.
  const blank = await page.evaluate(async () => {
    const { createScene } = await import('/js/ui/garden/scene.js');
    const { clearing } = await import('/js/ui/garden/clearing.js');
    const { createClouds, drawClouds } = await import('/js/ui/garden/clouds.js');
    const out = { glare: [], top: [], lampSeen: [], cloudsHigh: 0, cloudsSeen: 0, shapes: new Set() };
    for (const phone of [false, true]) {
      const W = phone ? 390 : 1100, H = phone ? 118 : 212, ground = phone ? 84 : 137;
      const layout = clearing({ W, ground, phone, n: 1, clear: phone ? 0 : 222 });
      const c = createClouds({ W, layout, night: false });
      for (let s = 0; s < 120000; s += 60) for (const { shape, y, w, h } of c(s)) {
        out.cloudsSeen++;
        out.shapes.add(`${shape} ${w.toFixed(1)}`);
        if (y < 0 || y + h > ground * .5) out.cloudsHigh++;
      }
      // Clouds may cross the sun's line, so look at the sun when none is near.
      const mid = W * (layout.arc.x0 + (layout.arc.x1 - layout.arc.x0) / 2), reach = phone ? 25 : 40;
      let quiet = 0;
      while (c(quiet).some(({ x, w }) => x < mid + reach && x + w > mid - reach)) quiet += 5;
      const now = Date.now;
      Date.now = () => quiet * 1000;
      for (const night of [false, true]) for (const altitude of [3, 25, 60, 90]) {
        const line = ground * (night ? .24 : .1); // the sun's own line is higher
        const canvas = document.createElement('canvas');
        createScene({
          canvas, W, H, phone, dark: false, bg: [240, 243, 238], layout, wind: () => 0, areas: [],
          sky: { phase: night ? 'night' : 'day', night, low: 0, dusk: 0, light: [255, 230, 190], side: 0, body: { altitude }, moon: { illumination: 1, litRight: true } },
        }).frame(0);
        const k = canvas.width / W, solid = (y0, y1, x0 = mid - reach, x1 = mid + reach) => {
          const d = canvas.getContext('2d').getImageData(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k).data;
          let most = 0;
          for (let i = 3; i < d.length; i += 4) most = Math.max(most, d[i]);
          return most / 255;
        };
        out.glare.push(solid(0, line * .9));
        // Near the horizon it is meant to be half behind the hill.
        if (altitude > 20) out.lampSeen.push(solid(line, layout.arc.hor - 2 - 8 * (phone ? .62 : 1)));
        out.top.push(solid(0, line - 2));
      }
      Date.now = now;
    }
    // They were there for two days and nobody could see them, white on a white
    // page; then they were solid blobs. How much a page changes where they are.
    out.contrast = [false, true].map(dark => {
      const W = 1100, layout = clearing({ W, ground: 137, phone: false, n: 1, clear: 222 }), c = createClouds({ W, layout, night: false });
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = 137;
      const g = canvas.getContext('2d'), page = dark ? 30 : 240;
      let least = 255, solid = 0, fewest = 9;
      for (let s = 0; s < 12000; s += 300) {
        g.fillStyle = `rgb(${page}, ${page}, ${page})`;
        g.fillRect(0, 0, W, 137);
        drawClouds(g, c(s), dark);
        const d = g.getImageData(0, 0, W, 137).data;
        let most = 0;
        for (let i = 0; i < d.length; i += 4) most = Math.max(most, Math.abs(d[i] - page));
        least = Math.min(least, most);
        solid = Math.max(solid, most);
        fewest = Math.min(fewest, c(s).filter(({ x }) => x < W - 40).length);
      }
      return [least > 18 || least, solid < 85 || solid, fewest >= 2 || fewest];
    });
    return { ...out, shapes: out.shapes.size };
  });
  // A half moon, painted: which half is bright. In the south it's the other one.
  const halves = await page.evaluate(async () => {
    const [{ createScene, lightAt: lamp }, { clearing: lay }] = await Promise.all([import('/js/ui/garden/scene.js'), import('/js/ui/garden/clearing.js')]);
    const W = 900, H = 200, layout = lay({ W, ground: 137, phone: false, n: 3, clear: 222 });
    return [true, false].map(litRight => {
      const canvas = document.createElement('canvas');
      const sky = { phase: 'night', night: true, low: 0, dusk: 0, light: [196, 210, 255], side: .2, body: { altitude: 50 }, moon: { illumination: .5, litRight } };
      createScene({ canvas, W, H, phone: false, dark: true, bg: [20, 28, 24], layout, wind: () => 0, areas: [], sky }).frame(0);
      const { x, y, r } = lamp({ layout, W, sky, phone: false }), k = canvas.width / W;
      const lit = dx => { const d = canvas.getContext('2d').getImageData(Math.round((x + dx) * k), Math.round(y * k), 1, 1).data; return (d[0] + d[1] + d[2]) * d[3] / 255; };
      return lit(r / 2) > lit(-r / 2) + 100 ? 'right' : lit(-r / 2) > lit(r / 2) + 100 ? 'left' : 'neither';
    });
  });
  const quarter = lat => skyLight(new Date('2024-04-15T19:13:00Z'), { lat, lon: 0 }).moon.litRight;
  check('a first-quarter moon is bright on the right in the north, on the left in the south', [halves, quarter(51), quarter(-34)], [['right', 'left'], true, false]);

  // At 1pm on a winter day the hill cut the sun in half.
  const hidden = [], late = [], noon = [];
  for (const phone of [false, true]) for (const W of phone ? [360, 430] : [700, 1030, 1350, 1950]) for (const night of [false, true]) {
    const layout = clearing({ W, ground: phone ? 84 : 137, phone, n: 3, clear: phone ? 0 : 222 });
    for (let azimuth = 80; azimuth <= 280; azimuth += 20) for (const altitude of [-3, 0, 8, 15, 25, 48, 90]) {
      const { x, y, r } = lightAt({ layout, W, phone, sky: { night, low: altitude < 15 ? .8 : 0, side: (azimuth - 180) / 100, body: { altitude } } });
      const bottom = layout.layers[0].ground(x) - (y + r);
      if (altitude >= 8 && bottom < 0) hidden.push([W, azimuth, altitude, Math.round(bottom)]);
      if (altitude === 0 && Math.abs(bottom + r) > 1) late.push([W, azimuth]);
      if (altitude < 0 && y - r < layout.layers[0].ground(x)) late.push([W, azimuth, altitude]);
    }
    // Noon at Christmas is only 28 degrees up, and looked like mid-morning.
    const at = (altitude) => lightAt({ layout, W, phone, sky: { night, low: 0, side: 0, body: { altitude } } }).y;
    noon.push((at(8) - at(28)) / (at(8) - at(90)) > .55 && at(50) > at(65));
  }
  check('the sun and moon stand whole above the hill once they\'re up, and set behind it', [hidden, late], [[], []]);
  check('a low winter noon already stands high, and summer still climbs past it', noon.filter((ok) => !ok), []);
  check('no sun or moon above the line, however high they really are', blank.glare.filter(a => a > .6), []);
  check('and above it there is only a glow', blank.top.filter(a => a > .45), []);
  check('and they still show below it', blank.lampSeen.filter(a => a < .9), []);
  check('there are always clouds; they show on a light page and a dark one, and only as haze', blank.contrast, [[true, true, true], [true, true, true]]);
  check('clouds keep to the upper half of the sky, and no two crossings are alike',
    [blank.cloudsHigh, blank.cloudsSeen > 1000, blank.shapes > 100], [0, true, true]);

  console.log('  — whole visits, every creature, computer and phone');
  // Stepped by hand on a stage of its own. A squirrel once dashed to and fro
  // over the stream for ever, and nothing else would have shown it.
  const visits = await page.evaluate(async () => {
    const [{ createLife }, { VISITORS: all }, { stream: luck }, { clearing }] = await Promise.all(
      ['life', 'visitors', 'rng', 'clearing'].map(f => import(`/js/ui/garden/${f}.js`)));
    const wrong = { endless: [], alike: [], tooHigh: [], broken: [], drySips: [], underground: [], short: [], fast: [] }, drank = new Set();
    for (const phone of [false, true]) for (const v of all) {
      const W = phone ? 390 : 880, ground = phone ? 84 : 137, top = ground * .4, size = phone ? .72 : 1;
      const L = clearing({ W, ground, phone, n: 3, clear: phone ? 0 : 100, gapX: phone ? null : 420 });
      const perches = [[.3, 60], [.5, 45], [.7, 90], [.8, 30], [.2, 50]].map(([x, h], key) => (
        { key, x: x * W, y: ground - 5 - h * size, h: h * size, root: x * W, flex: .1, sturdy: true }));
      const seen = new Set(), name = `${v.id}${phone ? ' (phone)' : ''}`;
      for (const seed of [1, 2, 3, 4]) {
        const front = document.createElement('div');
        front.style.cssText = `position:absolute;top:0;left:0;height:200px;width:${W}px`;
        document.body.append(front);
        const life = createLife({
          front, ground, top, stream: L.banks, perches: () => perches, size, rng: luck(seed), dark: () => false, wind: () => .1, nudge() {},
          now: () => ({ phase: v.when[0], season: 'summer', date: new Date(2026, 11, 24, 12) }),
          visitors: [{ ...v, perHour: 1e7, perDay: 1 }],
        });
        let t = 0, came = false, story = '';
        life.tick(t += .04); // it is sent for…
        while (!life.here.length) await new Promise(ok => { setTimeout(ok, 1); }); // …and its art loads
        for (; t < 700 && !(came && !life.here.length); t += .04) {
          life.tick(t);
          came = came || life.here.length > 0;
          for (const d of front.children) {
            const m = d.style.transform.match(/translate\(([^,]+)px, ?([^)]+)px\)/);
            if (!m) { if (d.style.transform) wrong.broken.push(name); continue; }
            const x = +m[1], y = +m[2];
            if (!Number.isFinite(x + y)) wrong.broken.push(name);
            // Its feet, not its picture: a frame has room under them.
            if (d.firstChild && y + +d.style.transformOrigin.split(' ')[1].slice(0, -2) > ground + 7 * size) wrong.underground.push(name);
            if (d.firstChild && !v.rare) {
              if (d.lastX > -500 && Math.abs(x - d.lastX) / .04 > 110 * size) wrong.fast.push(`${name} ${Math.round(Math.abs(x - d.lastX) / .04)}`);
              d.lastX = x;
            }
            if (+d.style.opacity > .02 && y + d.offsetHeight < top - 1) wrong.tooHigh.push(name);
            if (d.style.border) { // a ripple: only on the water
              drank.add(v.id);
              const b = L.banks(ground + 3), mid = x + d.offsetWidth / 2;
              if (mid < b.left - 4 || mid > b.right + 4) wrong.drySips.push(name);
            }
          }
          if (Math.round(t / .04) % 50 === 0) story += front.firstElementChild?.style.transform;
        }
        if (t >= 700) wrong.endless.push(name);
        if (t < 60 && v.id !== 'sleigh') wrong.short.push(`${name} ${Math.round(t)}s`);
        seen.add(story);
        life.clear();
        front.remove();
      }
      if (seen.size < 4) wrong.alike.push(name);
    }
    return { ...Object.fromEntries(Object.entries(wrong).map(([k, l]) => [k, [...new Set(l)]])), drank: [...drank].sort() };
  });
  check('every visit ends by itself', visits.endless, []);
  check('no two visits are alike', visits.alike, []);
  check('nobody goes into the empty top of the scene', visits.tooHigh, []);
  check('nobody flies below the ground, where the cards would cut it off', visits.underground, []);
  check('they stay: a minute at the very least', visits.short, []);
  check('nobody everyday goes faster than you can comfortably follow', visits.fast, []);
  check('nobody is ever drawn nowhere', visits.broken, []);
  check('birds, squirrels, foxes and reindeer drink, and only from the stream', [visits.drank, visits.drySips], [['bluebird', 'fox', 'reindeer', 'robin', 'squirrel'], []]);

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
    // The areas panel slides open in real time and the garden moves over with
    // it: start once it stands where it will stay.
    for (let i = 0; i < 100; i++) {
      await settled(p);
      await p.clock.runFor(200);
      if (await p.evaluate(() => Math.abs(document.querySelector('.garden-scene').getBoundingClientRect().left
        - (document.getElementById('col-left').getBoundingClientRect().left - 40)) <= 1)) break;
    }
    // Only this one comes, so what the test sees doesn't hang on the draw.
    await p.evaluate(async id => {
      const { VISITORS: all } = await import('/js/ui/garden/visitors.js');
      for (const v of all) if (v.id !== id) v.when = [];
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
  // Opening the areas panel makes the page narrower. It used to send every
  // creature away and lay the grass anew.
  const whole = () => p.evaluate(() => { const c = document.querySelector('.garden-scene canvas'); return [c.clientWidth, c.width / c.clientWidth]; });
  const [wide] = await whole();
  await p.evaluate(() => { document.querySelector('.garden-life img').parentElement.dataset.same = 'yes'; });
  const toggle = () => p.evaluate(() => { const shut = document.getElementById('sidebar-expand-btn'); (shut.offsetParent ? shut : document.getElementById('sidebar-close')).click(); });
  await toggle();
  await p.waitForFunction(was => document.querySelector('.garden-scene canvas').clientWidth !== was, wide);
  const resting = () => p.waitForFunction(() => !document.getAnimations().some(a => a.transitionProperty === 'padding-left'));
  await resting();
  await p.clock.runFor(1000);
  await settled(p);
  const inside = () => p.evaluate(() => {
    const el = document.querySelector('.garden-life [data-same]'), r = el && el.getBoundingClientRect(), host = document.querySelector('.garden-scene').getBoundingClientRect();
    return [!!el, !!el && r.right > host.left && r.left < host.right,
      Math.abs(host.left - (document.getElementById('col-left').getBoundingClientRect().left - 40)) <= 1];
  });
  check('opening or closing the areas panel sends nobody away', await inside(), [true, true, true]);
  await toggle();
  await resting();
  await p.clock.runFor(1000);
  await settled(p);
  check('…nor does putting it back', [await inside(), (await whole())[0]], [[true, true, true], wide]);
  const before = await pose(p);
  await p.clock.runFor(8000);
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
}, { moving: true });
