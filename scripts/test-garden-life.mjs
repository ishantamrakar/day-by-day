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

  // A gust passes some plants by, so whoever sits on one asks for that plant's
  // own wind, or a still branch has a swaying bird on it (2026-12-28).
  const air = await page.evaluate(async () => {
    const { createScene } = await import('/js/ui/garden/scene.js');
    const { clearing } = await import('/js/ui/garden/clearing.js');
    const { loadFlora } = await import('/js/ui/garden/tint.js');
    await loadFlora(['evenleaf-2']);
    const W = 1100, tree = { key: 'evenleaf-2', species: 'evenleaf', z: 2, sprout: false }, asked = new Map();
    const scene = createScene({
      canvas: document.createElement('canvas'), W, H: 212, phone: false, dark: false, bg: [240, 243, 238],
      layout: clearing({ W, ground: 137, phone: false, n: 2, clear: 222 }), wind: (x, t, who) => { asked.set(x, who); return 0; },
      areas: ['#2D6A4F', '#7A4FB0'].map(color => ({ color, items: [tree] })),
      sky: { phase: 'day', night: false, low: .5, dusk: 0, light: [255, 230, 190], side: 0, body: { altitude: 40 }, moon: { illumination: 1, litRight: true } },
    });
    scene.frame(0);
    const sits = scene.perches();
    return { trees: new Set(sits.map(p => p.who)).size, own: sits.length > 0 && sits.every(p => p.who === asked.get(p.root)) };
  });
  check('every plant has a wind of its own, and whoever sits there shares it', air, { trees: 2, own: true });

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

  console.log('  — somebody is nearly always here, and never a crowd');
  // With visits of five to ten minutes the old rates kept two here for good;
  // lower ones left one animal with the garden to itself for all of its stay.
  const crowd = ['day', 'dusk'].map(phase => {
    const count = [0, 0, 0], kinds = new Set();
    let longestAlone = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const r = stream(seed + 500), who = createScheduler({ visitors: VISITORS, rng: stream(seed) });
      let here = [], alone = 0;
      for (let s = 0; s < 7200; s++) {
        here = here.filter(v => v.until > s);
        const next = who.tick(1, { ...day, phase }, here.map(v => v.id));
        if (next) { here.push({ id: next.id, until: s + 300 + 280 * r() }); kinds.add(next.id); }
        if (s < 600) continue;
        count[here.length]++;
        alone = here.length === 1 ? alone + 1 : 0;
        longestAlone = Math.max(longestAlone, alone);
      }
    }
    const all = count[0] + count[1] + count[2], share = count.map(n => n / all);
    return [share[0] < .15 || share, share[1] > .3 || share, share[2] < .65 || share, longestAlone < 400 || longestAlone, kinds.size >= 3];
  });
  check('empty seldom, one most often or two, and one alone gets company', crowd, [[true, true, true, true, true], [true, true, true, true, true]]);

  console.log('  — whole visits, every creature: computer, phone, and a wide deep meadow');
  // Stepped by hand on a stage of its own, among plants. A squirrel once dashed
  // to and fro over the stream for ever, and nothing else would have shown it.
  // Then they were found abrupt, always crossing from side to side, and soon
  // gone (maintainer, 2026-12-28): so how they move is measured too, from one
  // 25th of a second to the next, all through every visit. The meadow is there
  // because nothing they do may count on Today's narrow strip.
  // Every creature on every stage each time, but on a pull request only some of
  // the lucks: all of them took over two minutes there (maintainer, 2026-12-29).
  const few = !!process.env.FEW_VISITS;
  const visits = await page.evaluate(async (few) => {
    const [{ createLife }, { VISITORS: all }, { stream: luck }, { clearing }] = await Promise.all(
      ['life', 'visitors', 'rng', 'clearing'].map(f => import(`/js/ui/garden/${f}.js`)));
    const DT = .04, SEEDS = few ? [1, 2] : [1, 2, 3, 4, 5, 6];
    const stream = v => 1100 + 260 * Math.sin(v * 4), wide = v => 4 + 34 * v * v;
    const meadow = { far: .05, near: 1.1, over: -.2, crest: () => 296,
      at: v => ({ y: v >= 0 ? 300 + 320 * v : v > -.2 ? 300 + 20 * v : 296 + 70 * (-.2 - v), k: Math.max(.1, .3 + .7 * v), haze: Math.max(0, .5 * (1 - v)) }),
      banks: v => ({ left: stream(v) - wide(v), right: stream(v) + wide(v) }) };
    const wrong = { endless: [], alike: [], tooHigh: [], broken: [], drySips: [], underground: [], short: [], fast: [], jerk: [], face: [], pose: [], sliding: [], offGround: [], restless: [], oneWay: [], flat: [] };
    const drank = new Set(), ways = {};
    for (const kind of ['', 'phone', 'meadow']) for (const v of all) {
      const phone = kind === 'phone', big = kind === 'meadow';
      const W = big ? 2400 : phone ? 390 : 880, ground = big ? 620 : phone ? 84 : 137, top = ground * .4, size = big ? 1.5 : phone ? .72 : 1;
      const { land } = big ? { land: meadow } : clearing({ W, ground, phone, n: 3, clear: phone ? 0 : 100, gapX: phone ? null : 420 });
      const plants = [[.3, 60, .5], [.5, 45, .35], [.7, 90, .8], [.8, 30, .6], [.2, 50, .9]].map(([x, h, d], id) => (
        { id, v: d, x: x * W, y: land.at(d, x * W).y, w: h * .7 * size, h: h * size, tree: h > 70 }));
      const seen = new Set(), name = `${v.id}${kind && ` (${kind})`}`, bad = (k, what = '') => wrong[k].push(`${name} ${what}`.trim());
      let turns = 0, roamed = 0, moving = 0, still = 0;
      const seeds = big ? SEEDS.slice(0, few ? 1 : 3) : SEEDS;
      for (const seed of seeds) {
        const front = document.createElement('div');
        front.style.cssText = `position:absolute;top:0;left:0;height:700px;width:${W}px`;
        document.body.append(front);
        const life = createLife({
          front, ground, top, land, size, rng: luck(seed), dark: () => false, wind: () => .1, nudge() {},
          scene: () => ({ stands: () => plants, cover() {}, air: '#fff', painted: 0 }),
          perches: () => plants.map(p => ({ key: p.id, plant: p.id, v: p.v, x: p.x, y: p.y - p.h, h: p.h, root: p.x, flex: .1, sturdy: true })),
          now: () => ({ phase: v.when[0], season: 'summer', date: new Date(2026, 11, 24, 12) }),
          visitors: [{ ...v, perHour: 1e7, perDay: 1 }],
        });
        let t = 0, story = '', depths = [9, -9];
        const was = new Map();
        life.tick(t += DT); // it is sent for…
        while (!life.here.length) await new Promise(ok => { setTimeout(ok, 1); }); // …and its art loads
        while (life.here.length && t < 900) {
          life.tick(t += DT);
          for (const a of life.cast) {
            const x = a.x, y = a.at, floor = a.floor(), onFoot = a.y === null, voice = a.voices.at(-1), o = was.get(a);
            const n = { x, y, face: a.face, onFoot, on: !!a.on, clip: voice?.clip, f: voice ? voice.i + voice.mix : 0 };
            was.set(a, n);
            if (!Number.isFinite(x + y + a.k)) { bad('broken'); continue; }
            if (!(a.shown > .02)) continue;
            if (!o) continue;
            if (y < top - 1) bad('tooHigh');
            if (y > (big ? 655 : ground + 1)) bad('underground');
            // On its feet it is on the ground it has walked to: no nearer than the
            // stage goes, and beyond the meadow only on its way over the hill.
            if (onFoot && (a.v > land.near + 1e-6 || a.v < land.over - .4 || (a.lift < .01 && Math.abs(y - floor) > .01))) bad('offGround', a.v.toFixed(2));
            n.vx = (x - o.x) / DT;
            n.vy = (y - o.y) / DT;
            const speed = Math.hypot(n.vx, n.vy);
            if (speed < 1.5 || a.on) still++; else moving++;
            if (speed > 75 * size) bad('fast', Math.round(speed));
            // A wingbeat throws a butterfly up and down, and a branch in the wind
            // whoever sits on it: those aren't changes of its own speed.
            if (o.vx !== undefined && !a.on && !o.on) {
              const change = Math.hypot(n.vx - o.vx, v.lives === 'perch' && v.id !== 'owl' ? 0 : n.vy - o.vy);
              if (change > 19 * size) bad('jerk', `${n.clip} ${Math.round(change)}`);
            }
            if (!voice) continue;
            const [first, count] = a.clip(voice.clip);
            if (a.face !== o.face) {
              turns++;
              // Only while it looks straight at us, or is at its thinnest, banking.
              if (!(['round', 'about'].includes(voice.clip) && o.f > first + count - 3.2) && a.thin > .5) bad('face', o.clip);
            }
            if (o.clip === n.clip) {
              let gap = Math.abs(n.f - o.f);
              if (['run', 'trot', 'walk', 'nibble', 'lap', 'graze'].includes(n.clip)) gap = Math.min(gap, count - gap);
              if (['bob', 'peck', 'flick', 'blink'].includes(n.clip)) gap = Math.min(gap, Math.abs(count - 1 - gap)); // these end as they begin
              if (gap > 1.6 && !['fly', 'hover', 'land'].includes(n.clip)) bad('pose', `${n.clip} ${gap.toFixed(1)}`);
              // Feet stay planted: as far through the stride as it has walked.
              if (['run', 'trot', 'walk'].includes(n.clip) && onFoot && a.lift < .01 && a.lift === 0 && speed > 3) {
                const steps = Math.hypot(x - o.x, y - o.y) / (a.stride * a.k) * count;
                if (Math.abs(steps - gap) > .15 + steps * .25) bad('sliding', `${steps.toFixed(2)} ${gap.toFixed(2)}`);
              }
            } else if (a.voices.length < 2 && o.clip) bad('pose', `${o.clip} > ${n.clip} at once`);
            if (onFoot && speed < 1.5 && a.v > 0) depths = [Math.min(depths[0], a.v), Math.max(depths[1], a.v)];
            if (!o.met) {
              const at = a.v < .05 ? 'hill' : x < 30 || x > W - 30 ? 'side' : 'plant';
              (ways[['robin', 'bluebird'].includes(v.id) ? 'bird' : v.lives] ??= new Set()).add(at);
            }
            n.met = true;
          }
          for (const d of front.children) if (d.style.border) { // a ripple: only on the water
            drank.add(v.id);
            const m = d.style.transform.match(/translate\(([^,]+)px/), b = land.banks(+d.dataset.v), mid = +m[1] + d.offsetWidth / 2;
            if (mid < b.left - 4 || mid > b.right + 4) bad('drySips');
          }
          if (Math.round(t / DT) % 50 === 0) story += front.firstElementChild?.style.transform;
        }
        if (t >= 900) bad('endless');
        else if (t < 270 || t > (big ? 760 : 690)) bad('short', `${Math.round(t)}s`);
        seen.add(story);
        roamed += Math.max(0, depths[1] - depths[0]) / seeds.length; // in one visit, from resting place to resting place
        life.clear();
        front.remove();
      }
      if (seen.size < seeds.length) bad('alike');
      if (few || v.id === 'fireflies' || v.id === 'sleigh') continue; // averages: of a few visits they say nothing
      if (still / (still + moving) < .6) bad('restless', (still / (still + moving)).toFixed(2));
      if (v.id !== 'owl' && turns < seeds.length) bad('oneWay', turns);
      if (v.lives === 'ground' && roamed < .3) bad('flat', roamed.toFixed(2));
    }
    return { ...Object.fromEntries(Object.entries(wrong).map(([k, l]) => [k, [...new Set(l)].slice(0, 6)])), drank: [...drank].sort(), ways: ['ground', 'bird', 'perch', 'air'].map(k => [...ways[k]].sort().join(' ')) };
  }, few);
  check('every visit ends by itself', visits.endless, []);
  check('…after about five to ten minutes', visits.short, []);
  check('no two visits are alike', visits.alike, []);
  if (!few) check('they are mostly at rest', visits.restless, []);
  check('nobody goes into the empty top of the scene', visits.tooHigh, []);
  check('nobody flies below the ground, where the cards would cut it off', visits.underground, []);
  check('on foot they are on the ground, as near as it goes and no nearer', visits.offGround, []);
  check('nobody goes faster than you can comfortably follow', visits.fast, []);
  check('nobody starts, stops or swerves with a jerk', visits.jerk, []);
  check('nobody is flipped from one way to the other: they turn', visits.face, []);
  check('no pose snaps into another', visits.pose, []);
  check('feet stay planted', visits.sliding, []);
  if (!few) check('they change direction', visits.oneWay, []);
  if (!few) check('…and go nearer and further off', visits.flat, []);
  check('they come by the sides, over the hill and out from behind plants', visits.ways, ['hill plant side', 'hill plant side', 'hill plant side', 'hill side']);
  check('nobody is ever drawn nowhere', visits.broken, []);
  check('birds, squirrels, foxes and reindeer drink, and only from the stream', [visits.drank, visits.drySips], [['bluebird', 'fox', 'reindeer', 'robin', 'squirrel'], []]);

  // The numbers above can be right and the picture still snap. So the picture
  // itself, 25 times a second: how much of it changes at once. And how it sits
  // in the scene: smaller further off, behind what stands nearer.
  const picture = await page.evaluate(async () => {
    const [{ createLife }, { VISITORS: all }, { stream: luck }, { clearing }] = await Promise.all(
      ['life', 'visitors', 'rng', 'clearing'].map(f => import(`/js/ui/garden/${f}.js`)));
    const W = 880, ground = 137, { land } = clearing({ W, ground, phone: false, n: 3, clear: 100, gapX: 420 });
    const plant = { id: 'p', v: .7, x: 300, y: land.at(.7, 300).y, w: 60, h: 60, tree: false };
    const stageOf = (act, extra = {}) => {
      const front = document.createElement('div');
      front.style.cssText = `position:absolute;top:0;left:0;height:200px;width:${W}px`;
      document.body.append(front);
      const life = createLife({
        front, ground, top: ground * .4, land, rng: luck(5), dark: () => false, wind: () => 0, nudge() {}, perches: () => [],
        now: () => ({ phase: 'day', season: 'winter', date: new Date(2026, 11, 24, 12) }),
        visitors: [{ id: 'x', lives: 'ground', when: ['day'], ...act, perHour: 1e7 }], ...extra,
      });
      return { life, front };
    };
    const come = async ({ life }) => { life.tick(.04); while (!life.here.length) await new Promise(ok => { setTimeout(ok, 1); }); };
    // Kept in memory: every one of thousands of pictures is read back.
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind) { return context.call(this, kind, { willReadFrequently: true }); };
    const pixels = a => a.el.getContext('2d').getImageData(0, 0, a.el.width, a.el.height).data;
    const jumps = {};
    for (const id of ['squirrel', 'fox', 'reindeer', 'robin']) {
      const s = stageOf({ ...all.find(v => v.id === id), when: ['day'], dates: undefined, seasons: undefined, id });
      await come(s);
      let was = null, on = null, worst = 0;
      for (let t = .08; t < 200 && s.life.here.length; t += .04) {
        s.life.tick(t);
        const a = s.life.cast[0];
        if (!a || a.y !== null || a.lift || a.v < 0 || a.shown < .9) { was = null; continue; }
        const now = pixels(a);
        if (was && on === a) {
          let diff = 0, solid = 0;
          for (let i = 3; i < now.length; i += 4) { diff += Math.abs(now[i] - was[i]); solid += now[i]; }
          worst = Math.max(worst, diff / solid);
        }
        was = now;
        on = a;
      }
      jumps[id] = +worst.toFixed(2);
      s.life.clear();
      s.front.remove();
    }
    // One robin, stood where it is put.
    const put = {};
    const one = stageOf({ art: ['robin'], * act(q) { const a = q.actor('robin'); a.show('glance', 0); for (;;) { Object.assign(a, put); yield; } } }, {
      scene: () => ({ stands: () => [plant], air: 'rgb(200,200,200)', painted: 0, cover(g, r, near) { if (near(plant)) { g.fillStyle = 'rgb(0,0,255)'; g.fillRect(270, 0, 60, 200); } } }),
    });
    Object.assign(put, { x: 300, v: 1 });
    await come(one);
    let t = 1;
    const look = where => {
      Object.assign(put, where);
      one.life.tick(t += .04);
      one.life.tick(t += .04);
      const d = pixels(one.life.cast[0]);
      let solid = 0, blue = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { solid++; if (d[i + 2] > 240 && d[i] < 15) blue++; }
      return { solid, blue: blue / solid, z: +one.life.cast[0].el.style.zIndex };
    };
    const near = look({ x: 300, v: 1 }), behind = look({ x: 300, v: .5 }), aside = look({ x: 500, v: .3 }), far = look({ x: 500, v: .1 });
    one.life.clear();
    one.front.remove();
    HTMLCanvasElement.prototype.getContext = context;
    return { jumps, inFront: near.blue, behind: behind.blue > .95 || behind.blue, smaller: near.solid > 2 * far.solid && aside.solid > far.solid, order: near.z > behind.z && behind.z > aside.z };
  });
  check('the picture never changes at one stroke', Object.entries(picture.jumps).filter(([, most]) => most > .45), []);
  check('in front of a plant it covers it, further off the plant covers it', [picture.inFront, picture.behind], [0, true]);
  check('further off it is smaller, and behind whoever is nearer', [picture.smaller, picture.order], [true, true]);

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
  const here = (p, name) => p.evaluate(n => [...document.querySelectorAll(`.garden-life [data-creature="${n}"]`)].filter(c => +c.style.opacity > .5).length, name);
  // Runs the clock until a creature is there; its art loads in real time.
  const until = async (p, name) => {
    for (let i = 0; i < 150; i++) {
      await p.clock.runFor(200);
      await settled(p);
      if (await here(p, name)) return true;
    }
    return false;
  };
  const pose = p => p.evaluate(() => [...document.querySelectorAll('.garden-life > *')].map(d => d.style.transform).join());

  const p = await open('2026-12-23T12:00:00-05:00', 'squirrel');
  check('a squirrel comes by day', await until(p, 'squirrel'), true);
  check('…on the grass, between the hill and the cards, and its stage clear of the clock and date', await p.evaluate(() => {
    const r = document.querySelector('.garden-life [data-creature="squirrel"]'), feet = r.getBoundingClientRect().top + parseFloat(r.style.transformOrigin.split(' ')[1]), words = document.createRange();
    words.selectNodeContents(document.getElementById('date')); // the words, not their box: that's as wide as the header
    const date = words.getBoundingClientRect(), stage = document.querySelector('.garden-life:last-child').getBoundingClientRect();
    return [(feet > 72 && feet < 146) || feet, stage.left >= date.right || `${stage.left} < ${date.right}`];
  }), [true, true]);
  check('a click goes through the creatures to the page', await p.evaluate(() => {
    const r = document.querySelector('.garden-life [data-creature="squirrel"]').getBoundingClientRect();
    return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.garden-scene');
  }), false);
  // Opening the areas panel makes the page narrower. It used to send every
  // creature away and lay the grass anew.
  const whole = () => p.evaluate(() => { const c = document.querySelector('.garden-scene canvas'); return [c.clientWidth, c.width / c.clientWidth]; });
  const [wide] = await whole();
  await p.evaluate(() => { document.querySelector('.garden-life [data-creature]').dataset.same = 'yes'; });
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
  let moved = false; // within 8 seconds; it may be resting
  for (let i = 0; i < 40 && !moved; i++) { await p.clock.runFor(200); moved = await pose(p) !== before; }
  check('it moves', moved, true);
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
  check('reduce motion: no creatures', await still.evaluate(() => [document.querySelectorAll('.garden-life [data-creature]').length, !!document.querySelector('canvas[data-plants]')]), [0, true]);
  await still.context().close();
}, { moving: 'garden' });
