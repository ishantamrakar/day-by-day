// The garden's rules (js/core/garden.js), in node: no browser, no page.
//
// Why this exists: the garden is derived from recorded history every time it
// is drawn, then the user's choices are replayed on top, so a slip in a rule
// silently re-grows (or kills, or re-prices) everyone's garden. The
// maintainer's rules (2026-12-16) are each pinned here: a plant needs hours
// AND days (and span); any logged time feeds the nursery and tends the plot,
// whatever the day's focus was (2026-12-28); a small, a shrub and a tree grow at once from the same hours
// and each restarts when it matures; a plant's species follows from the
// sessions that fed it; neglect wilts, withers, and at "dead" loses every
// plant of that species in the plot together, for good; the open day is never
// a day of loss; heritage plants are sized by the hours before the garden.
// The choices (after G1): points are size × rarity × health; lost plants
// can't be converted; clearing converts every living plant; replanting needs
// a past loss and the points, and its seedling grows from any tending; a bad
// action is skipped, never thrown; plants never overlap and snap to the grid.
// Also: corrections and distractions count as History counts them, archiveDay
// keeps the day's focus areas, the result is deterministic, and two years of
// history with a long choices log stay fast.
import { addDays } from '../js/core/history.js';
import {
  computeGarden, decideSpecies, sayLeaning, heritageSize, plantPoints, replantCost, canConvert, canReplant,
  placeOk, nearestPlace, addChoice, layoutPlot, readChoices, freeSpot, gardenStart, GARDEN_RULES, GRID, SPECIES,
} from '../js/core/garden.js';
import { archiveDay, loadHistory, configureStorage } from '../js/core/state.js';
import { HISTORY_KEY, GARDEN_KEY } from '../js/core/keys.js';

const failures = [];
function check(name, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) console.log(`  ✓ ${name}`);
  else { console.log(`  ✗ ${name}\n      expected ${e}\n      got      ${a}`); failures.push(name); }
}

// --- Fixtures ----------------------------------------------------------------
const START = '2027-01-04'; // the garden's first day (a Monday)
const d = i => addDays(START, i);
const at = (i, hm) => new Date(`${d(i)}T${hm}:00`).getTime();
let sid = 0;
// A focus session on day i: start time, minutes, focus %.
const ses = (i, hm, mins, focusPct, category, shares) => ({
  id: `s${++sid}`, startedAt: at(i, hm), timestamp: at(i, hm) + mins * 60000, category, totalMins: mins, focusPct,
  ...(shares ? { shares: shares.map(c => ({ goalName: `${c} work`, category: c, pct: 50, hoursAdded: 0 })) } : {}),
});

// One archived day. hours: { area: h } (one task per area). focus: area ids.
// sessions: [ses(...)]. distract: { area: h }.
function day(i, { hours = {}, focus = [], sessions = [], distract = {} } = {}) {
  return {
    date: d(i),
    goals: Object.entries(hours).map(([category, h]) => ({ name: `${category} work`, category, hours: h, progress: 0 })),
    quickDone: [],
    distractions: Object.entries(distract).map(([category, h]) => ({ name: 'Drift', category, hours: h })),
    successes: [], failures: [],
    focusSessions: sessions,
    ...(focus.length ? { focusCategoryIds: focus } : {}),
  };
}
// Days i..i+n-1, each built by fn(i).
const run = (from, n, fn) => Array.from({ length: n }, (_, k) => fn(from + k));

const CATS = [{ id: 'career', name: 'Career' }, { id: 'fitness', name: 'Fitness' }];
// The garden as of day `asOf` (its open day, nothing logged yet), with the
// choices log `actions` replayed on top.
function garden(history, asOf, { categories = CATS, ledger = [], today = null, actions = null } = {}) {
  const open = today || { date: d(asOf), goals: [], quickDone: [], distractions: [], focusSessions: [] };
  return computeGarden({
    history, today: open, ledger, categories, startDate: START,
  }, actions ? { v: 1, actions } : null);
}
// One choice, made on day i.
const act = (i, type, fields = {}) => ({ type, on: d(i), at: `${d(i)}T12:00:00.000Z`, ...fields });
const plot = (g, id = 'career') => g.plots.find(p => p.areaId === id);
const brief = p => p.plants.map(x => [x.species, x.size, x.status]);

// Five days of one way of working, as a plant's evidence.
const focusDays = (from, n, sessionsOf) => run(from, n, i => {
  const s = sessionsOf(i);
  return day(i, { hours: { career: s.reduce((a, x) => a + x.totalMins, 0) / 60 }, focus: ['career'], sessions: s });
});

// --- Maturing needs hours AND days -------------------------------------------
console.log('\nGarden: a plant needs hours and days');
{
  const twoDays = [day(0, { hours: { career: 2.5 }, focus: ['career'] }), day(1, { hours: { career: 2.5 }, focus: ['career'] })];
  const g = garden(twoDays, 2);
  check('5h in 2 days: nothing matures, the small nursery plant holds 5h over 2 days',
    [plot(g).plants.length, plot(g).nursery?.small.hours, plot(g).nursery?.small.days], [0, 5, 2]);

  const fiveDays = run(0, 5, i => day(i, { hours: { career: 1 }, focus: ['career'] }));
  const g5 = garden(fiveDays, 5);
  check('5h over 5 days: a small plant joins the plot on the fifth day',
    plot(g5).plants.map(p => [p.size, p.plantedOn, p.grownFrom, p.hours, p.days]), [['small', d(4), d(0), 5, 5]]);
  check('…the next small needs 10h over 8 days: only the first is quick',
    [plot(g5).nursery.small.needHours, plot(g5).nursery.small.needDays], [10, 8]);
  check('…a new small starts, empty, while the shrub and tree keep their 5h',
    [plot(g5).nursery.small.hours, plot(g5).nursery.small.days, plot(g5).nursery.shrub.hours, plot(g5).nursery.shrub.needHours, plot(g5).nursery.tree.hours], [0, 0, 5, 20, 5]);
  check('an area never fed has a nursery waiting for its first hour; an archived one has none',
    [plot(g5, 'fitness').nursery.small.days, plot(garden(fiveDays, 5, { categories: [{ id: 'career', name: 'Career' }, { id: 'fitness', name: 'Fitness', archived: true }] }), 'fitness').nursery], [0, null]);
  const fourHours = run(0, 8, i => day(i, { hours: { career: 0.5 }, focus: ['career'] }));
  check('8 days but 4h: nothing matures', plot(garden(fourHours, 8)).plants.length, 0);

  // A correction on a past day (History → Day) counts as History counts it.
  const corrected = [{ day: d(4), kind: 'task', name: 'career work', category: 'career', delta100: -50, source: 'correction', noItem: true }];
  check('a correction taking a day from 1h to 0.5h holds it back (4.5h)', plot(garden(fiveDays, 5, { ledger: corrected })).plants.length, 0);

  const withDrift = run(0, 5, i => day(i, { hours: { career: 0.8 }, distract: { career: 0.2 }, focus: ['career'] }));
  check('distraction time counts toward its area, as everywhere else', plot(garden(withDrift, 5)).plants.length, 1);
}

// --- Any hours feed, whatever the focus ----------------------------------------
console.log('\nGarden: any logged time feeds and tends, whatever the day\'s focus');
{
  const mixed = [
    ...run(0, 4, i => day(i, { hours: { career: 1 }, focus: ['career'] })),
    ...run(4, 3, i => day(i, { hours: { career: 2 }, focus: ['fitness'] })),
  ];
  const g = garden(mixed, 7);
  check('hours on days the area wasn\'t in focus grow it like any others: the small on the fifth day, 10h in the shrub',
    [plot(g).plants.map(p => [p.size, p.plantedOn, p.hours]), plot(g).nursery.shrub.hours, plot(g).nursery.shrub.days], [[['small', d(4), 6]], 10, 7]);
  check('…and tend the plot', plot(g).lastTendedDay, d(6));
  check('a day with nothing logged grows nothing, focus or not', plot(garden(run(0, 9, i => day(i, { focus: ['career'] })), 9)).nursery.small.days, 0);

  // A heritage plant (hardy: wilts at 14 days) shows the tending.
  const cats = [{ id: 'career', name: 'Career', totalHours: 10 }];
  const idle = garden([], 15, { categories: cats });
  const tended = garden([day(10, { hours: { career: 1 } })], 15, { categories: [{ ...cats[0], totalHours: 11 }] });
  check('15 days untended: the heritage plant wilts; a non-focus log on day 10 keeps it healthy',
    [brief(plot(idle)), brief(plot(tended))], [[['heirloom', 'small', 'wilting']], [['heirloom', 'small', 'healthy']]]);
}

// --- Sizes grow in parallel -------------------------------------------------
console.log('\nGarden: a small, a shrub and a tree grow at once');
{
  const daily = run(0, 60, i => day(i, { hours: { career: 1 }, focus: ['career'] }));
  const at15 = garden(daily, 15);
  const nur = g => ['small', 'shrub', 'tree'].map(z => [plot(g).nursery[z].hours, plot(g).nursery[z].days, plot(g).nursery[z].startedOn]);
  check('15 days of 1h: the first small on day 5, the second ten days later',
    plot(at15).plants.map(p => [p.id, p.size, p.plantedOn]), [['career#small1', 'small', d(4)], ['career#small2', 'small', d(14)]]);
  check('…from the same hours, the shrub and the tree hold all 15',
    nur(at15), [[0, 0, null], [15, 15, d(0)], [15, 15, d(0)]]);
  const at21 = garden(daily, 21);
  check('the first shrub: 20h over 12 days spanning 21, so on the 21st day, beside the smalls',
    plot(at21).plants.map(p => [p.size, p.plantedOn, p.hours, p.spanDays]).filter(p => p[0] === 'shrub'), [['shrub', d(20), 21, 21]]);
  const at23 = garden(daily, 23);
  check('each restarts after maturing, on its own: small from day 16, shrub from day 22, tree still from day 1',
    nur(at23), [[8, 8, d(15)], [2, 2, d(21)], [23, 23, d(0)]]);
  check('…the small that matured on day 15 took the day\'s hours with it: no carry-over',
    [plot(garden(daily, 15)).plants.at(-1).plantedOn, plot(garden(daily, 15)).nursery.small.hours], [d(14), 0]);
  const at59 = garden(daily, 59), at60 = garden(daily, 60);
  check('the first tree needs only 60h over 2 months: not on day 59',
    plot(at59).plants.filter(p => p.size === 'tree').length, 0);
  check('…on day 60, as career#tree1',
    plot(at60).plants.filter(p => p.size === 'tree').map(p => [p.id, p.plantedOn, p.hours, p.days, p.spanDays]), [['career#tree1', d(59), 60, 60, 60]]);
  check('…by then 6 smalls and 2 shrubs have grown beside it',
    ['small', 'shrub'].map(z => plot(at60).plants.filter(p => p.size === z).length), [6, 2]);
  const binge = [...run(0, 3, i => day(i, { hours: { career: 1 }, focus: ['career'] })), ...run(3, 12, i => day(i, { hours: { career: 6 }, focus: ['career'] }))];
  check('a binge (75h over 15 days) grows smalls but can\'t make a shrub or tree before their span',
    [...new Set(plot(garden(binge, 15)).plants.map(p => p.size))], ['small']);
  const away = [...run(0, 3, i => day(i, { hours: { career: 2 }, focus: ['career'] }))];
  check('unfed nursery plants don\'t wilt: 100 days later all three still hold their 6h',
    ['small', 'shrub', 'tree'].map(z => plot(garden(away, 103)).nursery[z].hours), [6, 6, 6]);
}

// --- Species follow the sessions --------------------------------------------
console.log('\nGarden: a plant\'s species comes from how you worked');
{
  const grown = hist => plot(garden(hist, 20)).plants.map(p => p.species);
  check('mornings → Dawnpane', grown(focusDays(0, 5, i => [ses(i, '09:00', 60, 70, 'career')])), ['dawnpane']);
  check('evenings → Lanternbell', grown(focusDays(0, 5, i => [ses(i, '20:00', 60, 70, 'career')])), ['lanternbell']);
  check('long deep sessions → Spirereed', grown(focusDays(0, 5, i => [ses(i, '14:00', 120, 70, 'career')])), ['spirereed']);
  check('many short sessions → Prismfern',
    grown(focusDays(0, 5, i => [ses(i, '13:00', 20, 70, 'career'), ses(i, '14:00', 20, 70, 'career'), ses(i, '15:00', 20, 70, 'career')])), ['prismfern']);
  // 2027-01-04 is a Monday: days 5, 6, 12, 13, 19 are Saturdays and Sundays.
  check('mostly weekends → Hearthorb (typed-in hours count)',
    grown([5, 6, 12, 13, 19].map(i => day(i, { hours: { career: 1 }, focus: ['career'] }))), ['hearthorb']);
  check('…a weekday or two among them is still mostly weekends; Monday to Friday isn\'t',
    [grown([5, 6, 7, 12, 13, 19].map(i => day(i, { hours: { career: 1 }, focus: ['career'] }))), grown(run(0, 5, i => day(i, { hours: { career: 1 }, focus: ['career'] })))],
    [['hearthorb'], ['evenleaf']]);
  check('time shared with another area → Braidstem, before the mornings',
    grown(focusDays(0, 5, i => [ses(i, '09:00', 60, 70, 'career', ['career', 'fitness'])])), ['braidstem']);
  check('…shared among tasks of the same area isn\'t',
    grown(focusDays(0, 5, i => [ses(i, '09:00', 60, 70, 'career', ['career', 'career'])])), ['dawnpane']);
  check('…and the shared session is how you worked in the other area too',
    plot(garden(run(0, 5, i => day(i, { hours: { career: 1, fitness: 1 }, focus: ['fitness'], sessions: [ses(i, '09:00', 60, 70, 'career', ['career', 'fitness'])] })), 20), 'fitness').plants.map(p => p.species),
    ['braidstem']);
  check('high focus → Clearbloom', grown(focusDays(0, 5, i => [ses(i, '14:00', 60, 95, 'career')])), ['clearbloom']);
  check('every day, hours typed in → Evenleaf', grown(run(0, 5, i => day(i, { hours: { career: 1 }, focus: ['career'] }))), ['evenleaf']);
  check('every other day, afternoons at 70% → Meadowglass',
    grown(focusDays(0, 9, i => (i % 2 ? [] : [ses(i, '14:00', 60, 70, 'career')])).filter(x => x.goals[0].hours > 0)), ['meadowglass']);
  const comeback = [day(0, { hours: { career: 1 } }), ...focusDays(10, 5, i => [ses(i, '09:00', 60, 70, 'career')])];
  check('a comeback after 10 days away → Mendvine, before the mornings', grown(comeback), ['mendvine']);
  const shortGap = [day(0, { hours: { career: 1 } }), ...focusDays(6, 5, i => [ses(i, '09:00', 60, 70, 'career')])];
  check('…6 days away isn\'t a comeback', grown(shortGap), ['dawnpane']);
  check('two sessions aren\'t enough to say: steady days decide (Evenleaf)',
    decideSpecies({ sessions: [{ startHour: 9, minutes: 150, focusPct: 100 }, { startHour: 9, minutes: 150, focusPct: 100 }], feedDays: [1, 2, 3, 4, 5] }).species, 'evenleaf');
  check('auto-closed sessions say nothing about how you worked',
    grown(focusDays(0, 5, i => [{ ...ses(i, '14:00', 120, 70, 'career'), unattended: true, timestamp: at(i, '14:00') }])), ['evenleaf']);
  check('every grown species is in the catalogue, with a hardiness',
    SPECIES.every(s => GARDEN_RULES.hardiness[s.hardiness]), true);
}

// --- Neglect -----------------------------------------------------------------
// Two days out of two is "nearly every day": everyone's first days read as Evenleaf.
{
  const early = (days, n) => sayLeaning({ sessions: Array.from({ length: n }, () => ({ startHour: 9, minutes: 60 })), feedDays: Array.from({ length: days }, (_, i) => i + 1), hours100: 100, weekend100: 0 });
  check('a kind is named after 3 days and 3 sessions, or 5 days of hand-added time; before that, none',
    [early(0, 0), early(2, 4), early(3, 2), early(3, 3), early(4, 0), early(5, 0)], [null, null, null, 'dawnpane', null, 'evenleaf']);
}

console.log('\nGarden: wilting, withering, reviving, and loss');
{
  // A Prismfern (fragile: wilt 5, wither 14, dead 30) planted on day 4.
  const fern = focusDays(0, 5, i => [ses(i, '13:00', 20, 70, 'career'), ses(i, '14:00', 20, 70, 'career'), ses(i, '15:00', 20, 70, 'career')]);
  const status = (hist, asOf) => brief(plot(garden(hist, asOf)));
  check('healthy, then wilting at 5 days, withered at 14',
    [status(fern, 8), status(fern, 9), status(fern, 18)],
    [[['prismfern', 'small', 'healthy']], [['prismfern', 'small', 'wilting']], [['prismfern', 'small', 'withered']]]);
  check('logging before "dead" revives it', status([...fern, day(30, { hours: { career: 0.25 } })], 31), [['prismfern', 'small', 'healthy']]);
  check('on the 30th day it is still there: the open day isn\'t over', status(fern, 34), [['prismfern', 'small', 'withered']]);
  const g = garden(fern, 35);
  check('the day after, it is lost, on the 30th day', [plot(g).plants.length, g.collection.map(c => [c.species, c.alive, c.lost, c.lostOn])],
    [0, [['prismfern', 0, 1, d(34)]]]);

  // Two Prismferns and an Evenleaf (hardy) in one plot.
  const shortS = i => [ses(i, '13:00', 20, 70, 'career'), ses(i, '14:00', 20, 70, 'career'), ses(i, '15:00', 20, 70, 'career')];
  const mixedPlot = [
    ...focusDays(0, 5, shortS),
    ...run(5, 10, i => day(i, { hours: { career: 1 }, focus: ['career'] })),
    ...focusDays(15, 10, shortS),
  ];
  check('the plot: Prismfern, Evenleaf (and its shrub), Prismfern', plot(garden(mixedPlot, 25)).plants.map(p => [p.species, p.size]),
    [['prismfern', 'small'], ['evenleaf', 'small'], ['evenleaf', 'shrub'], ['prismfern', 'small']]);
  const after = garden(mixedPlot, 60);
  check('30 days untended: both Prismferns are lost together; the Evenleaves only wilt',
    [brief(plot(after)), after.collection.filter(c => c.species === 'prismfern').map(c => [c.count, c.lost, c.plants.map(p => p.lostOn)])],
    [[['evenleaf', 'small', 'wilting'], ['evenleaf', 'shrub', 'wilting']], [[2, 2, [d(54), d(54)]]]]);
  const retended = garden([...mixedPlot, day(60, { hours: { career: 1 } })], 61);
  check('a later tend revives the Evenleaves and doesn\'t bring the Prismferns back',
    [brief(plot(retended)), retended.collection.map(c => [c.species, c.alive, c.lost])],
    [[['evenleaf', 'small', 'healthy'], ['evenleaf', 'shrub', 'healthy']], [['prismfern', 0, 2], ['evenleaf', 1, 0], ['evenleaf', 1, 0]]]);
  const replant = garden([...mixedPlot, ...run(70, 21, i => day(i, { hours: { career: 1 }, focus: ['career'] }))], 91);
  check('focusing on the area again grows the plot on (ids count on past the lost ones); the plants fed across the return are comebacks, the later ones aren\'t',
    plot(replant).plants.map(p => [p.species, p.size, p.id]),
    [['evenleaf', 'small', 'career#small2'], ['evenleaf', 'shrub', 'career#shrub1'], ['mendvine', 'small', 'career#small4'],
      ['mendvine', 'shrub', 'career#shrub2'], ['evenleaf', 'small', 'career#small5']]);
  check('…the shrub nursery plant held its 4h through the 45 days away (unfed plants don\'t wilt)',
    plot(garden(mixedPlot, 69)).nursery.shrub.hours, 4);
  const breakOf10 = [...run(0, 10, i => day(i, { hours: { career: 1 }, focus: ['career'] })), ...run(20, 21, i => day(i, { hours: { career: 1 }, focus: ['career'] }))];
  check('a comeback gap is per size: after 10 days away the small fed across it is a Mendvine, the shrub (needs 14) isn\'t',
    plot(garden(breakOf10, 41)).plants.filter(p => p.grownFrom <= d(20) && p.grownTo >= d(20)).map(p => [p.species, p.size]),
    [['mendvine', 'small'], ['meadowglass', 'shrub']]);
}

// --- Heritage ----------------------------------------------------------------
console.log('\nGarden: heritage plants');
{
  check('sized by the hours before the garden: none, <24h small, <100h shrub, else tree',
    [0, 10, 23.99, 24, 99.99, 100, 2000].map(heritageSize), [null, 'small', 'small', 'shrub', 'shrub', 'tree', 'tree']);
  const cats = [
    { id: 'career', name: 'Career', totalHours: 150 },
    { id: 'fitness', name: 'Fitness', totalHours: 30 },
    { id: 'chores', name: 'Chores', totalHours: 0 },
    { id: 'old', name: 'Old', totalHours: 500, deleted: true },
  ];
  // 60h of fitness since the garden began: 30 of its 90 came before.
  const since = run(0, 3, i => day(i, { hours: { career: 20, fitness: 20 } }));
  const g = garden(since, 3, { categories: cats.map(c => c.id === 'fitness' ? { ...c, totalHours: 90 } : c.id === 'career' ? { ...c, totalHours: 210 } : c) });
  check('one each, planted on the day the garden began, Heirloom; none for an area with no hours or a deleted one',
    g.plots.map(p => [p.areaId, p.plants.map(x => [x.species, x.size, x.plantedOn, x.hours, x.heritage])]),
    [['career', [['heirloom', 'tree', START, 150, true]]], ['fitness', [['heirloom', 'shrub', START, 30, true]]], ['chores', []]]);
  const archived = [{ ...day(-3, { hours: { career: 6 } }) }];
  check('the archive before the garden counts when the area\'s total is missing',
    brief(plot(garden(archived, 0, { categories: [{ id: 'career' }] }))), [['heirloom', 'small', 'healthy']]);
  const idle = garden([], 91, { categories: [{ id: 'career', totalHours: 5 }] });
  check('subject to neglect from the day it\'s planted (hardy: lost on day 90)',
    [plot(idle).plants.length, idle.collection[0].lostOn], [0, d(90)]);
}

// --- Points -----------------------------------------------------------------
console.log('\nGarden: points are size × rarity × health');
{
  check('size: small 5, shrub 20, tree 60 (a common, healthy plant)',
    ['small', 'shrub', 'tree'].map(z => plantPoints('meadowglass', z)), [5, 20, 60]);
  check('rarity: common ×1, uncommon ×1.5, rare ×2.5 (a healthy tree); heirloom counts as uncommon',
    ['evenleaf', 'spirereed', 'mendvine', 'heirloom'].map(sp => plantPoints(sp, 'tree')), [60, 90, 150, 90]);
  check('health: healthy ×1, wilting ×0.75, withered ×0.5 (a rare shrub), rounded',
    ['healthy', 'wilting', 'withered'].map(h => plantPoints('braidstem', 'shrub', h)), [50, 38, 25]);
  check('a lost plant is worth nothing', plantPoints('mendvine', 'tree', 'lost'), 0);
  check('replanting costs twice the species\' small value: common 10, uncommon 15, rare 25',
    ['dawnpane', 'prismfern', 'mendvine'].map(replantCost), [10, 15, 25]);
}

// --- Converting --------------------------------------------------------------
console.log('\nGarden: converting plants');
{
  // A Prismfern small (fragile, uncommon) planted on day 4.
  const shortS = i => [ses(i, '13:00', 20, 70, 'career'), ses(i, '14:00', 20, 70, 'career'), ses(i, '15:00', 20, 70, 'career')];
  const fern = focusDays(0, 5, shortS);
  const id = 'career#small1';
  const healthy = garden(fern, 7, { actions: [act(6, 'convert', { plantId: id })] });
  check('converting a healthy Prismfern small gives 8 points (5 × 1.5) and takes it out of the plot',
    [healthy.points, plot(healthy).plants.length], [{ earned: 8, spent: 0, balance: 8 }, 0]);
  check('…it stays in the collection, marked converted, with the day',
    healthy.collection.map(c => [c.species, c.alive, c.converted, c.plants.map(p => [p.converted, p.convertedOn, p.points])]),
    [['prismfern', 0, 1, [[true, d(6), 8]]]]);
  const wilting = garden(fern, 11, { actions: [act(10, 'convert', { plantId: id })] });
  check('converted while wilting (6 days untended) it gives 6 (7.5 × 0.75, rounded)', wilting.points.earned, 6);
  check('before converting, canConvert says yes', canConvert(garden(fern, 7), id), { ok: true, reason: null });

  const lost = garden(fern, 36, { actions: [act(35, 'convert', { plantId: id })] });
  check('a lost plant can\'t be converted: the action is skipped, no points',
    [lost.points.earned, lost.skipped], [0, [{ index: 0, type: 'convert', reason: 'lost' }]]);
  check('…and canConvert says why', canConvert(garden(fern, 36), id), { ok: false, reason: 'lost' });
  check('converting twice: the second is skipped',
    garden(fern, 8, { actions: [act(6, 'convert', { plantId: id }), act(7, 'convert', { plantId: id })] }).skipped.map(x => x.reason), ['converted']);
  check('a converted plant is never lost later', garden(fern, 60, { actions: [act(6, 'convert', { plantId: id })] }).collection[0].lost, 0);

  const mixedPlot = [...focusDays(0, 5, shortS), ...run(5, 8, i => day(i, { hours: { career: 1.25 }, focus: ['career'] })), ...focusDays(13, 10, i => shortS(i))];
  const cleared = garden(mixedPlot, 24, { actions: [act(23, 'clear', { areaId: 'career' })] });
  check('clearing a plot converts every living plant in it: two Prismferns (8 each), an Evenleaf (5) and its shrub (20)',
    [plot(cleared).plants.length, cleared.points.earned, cleared.collection.reduce((a, c) => a + c.converted, 0)], [0, 41, 4]);
  check('…clearing an empty plot is skipped',
    garden(mixedPlot, 25, { actions: [act(23, 'clear', { areaId: 'career' }), act(24, 'clear', { areaId: 'career' })] }).skipped.map(x => x.reason), ['empty']);
  const partLost = [...focusDays(0, 5, shortS), ...run(5, 8, i => day(i, { hours: { career: 1.25 }, focus: ['career'] }))];
  const afterLoss = garden(partLost, 44, { actions: [act(43, 'clear', { areaId: 'career' })] });
  check('…after the Prismfern was lost, clearing converts only the living Evenleaf (wilting: 5 × 0.75 → 4)',
    [afterLoss.points.earned, afterLoss.collection.map(c => [c.species, c.lost, c.converted])], [4, [['prismfern', 1, 0], ['evenleaf', 0, 1]]]);
}

// --- Replanting --------------------------------------------------------------
console.log('\nGarden: replanting a lost species');
{
  const shortS = i => [ses(i, '13:00', 20, 70, 'career'), ses(i, '14:00', 20, 70, 'career'), ses(i, '15:00', 20, 70, 'career')];
  const fern = focusDays(0, 5, shortS); // a Prismfern, lost on day 34
  const cats = [{ id: 'career', name: 'Career' }, { id: 'fitness', name: 'Fitness', totalHours: 150 }];
  const earn = act(1, 'convert', { plantId: 'fitness#heritage' }); // an Heirloom tree: 90 points
  const replant = i => act(i, 'replant', { areaId: 'career', species: 'prismfern' });
  const tend = (from, n) => run(from, n, i => day(i, { hours: { career: 1 } })); // no focus

  check('not before the species was ever lost',
    garden(fern, 21, { categories: cats, actions: [earn, replant(20)] }).skipped.map(x => x.reason), ['never-lost']);
  check('not without the points (15 for a Prismfern)',
    garden(fern, 41, { categories: cats, actions: [replant(40)] }).skipped.map(x => x.reason), ['points']);
  const g = garden(fern, 41, { categories: cats, actions: [earn, replant(40)] });
  check('with a past loss and the points: it costs 15 and plants a seedling with a stable id',
    [g.points, g.skipped, plot(g).seedlings.map(s => [s.id, s.species, s.plantedOn, s.hours, s.needHours])],
    [{ earned: 90, spent: 15, balance: 75 }, [], [['career#replant1', 'prismfern', d(40), 0, 5]]]);
  check('…canReplant agrees with the replay: yes with points, "never-lost" for a species never lost, "points" without',
    [canReplant(garden(fern, 41, { categories: cats, actions: [earn] }), { areaId: 'career', species: 'prismfern' }),
      canReplant(garden(fern, 41, { categories: cats, actions: [earn] }), { areaId: 'career', species: 'dawnpane' }).reason,
      canReplant(garden(fern, 41, { categories: cats }), { areaId: 'career', species: 'prismfern' }).reason],
    [{ ok: true, reason: null, cost: 15 }, 'never-lost', 'points']);
  check('…a seedling can\'t be converted yet', canConvert(g, 'career#replant1'), { ok: false, reason: 'seedling' });

  const grow = [...fern, ...tend(41, 5)];
  const mid = garden(grow, 44, { categories: cats, actions: [earn, replant(40)] });
  check('the seedling grows from any tending: 3h over 3 days on day 44, and the nursery from the same hours',
    [plot(mid).seedlings.map(s => [s.hours, s.days]), plot(mid).nursery.small.hours], [[[3, 3]], 3]);
  const done = garden(grow, 46, { categories: cats, actions: [earn, replant(40)] });
  check('…on the small tier (5h over 5 days) it becomes a normal Prismfern small, same id and spot',
    [plot(done).seedlings.length, plot(done).plants.map(p => [p.id, p.species, p.size, p.replanted, p.plantedOn, p.grownFrom, p.status]),
      plot(done).plants[0].pos],
    [0, [['career#replant1', 'prismfern', 'small', true, d(45), d(40), 'healthy']], plot(mid).seedlings[0].pos]);
  check('…it joins the collection then, and can be converted',
    [done.collection.find(c => c.species === 'prismfern' && c.size === 'small').count, canConvert(done, 'career#replant1').ok], [2, true]);
  const today = { date: d(40), goals: [{ name: 'career work', category: 'career', hours: 1, progress: 0 }], quickDone: [], distractions: [], focusSessions: [] };
  check('the hours logged on the day it is planted count toward it',
    plot(garden(fern, 40, { categories: cats, today, actions: [earn, replant(40)] })).seedlings[0].hours, 1);
}

// --- Invalid choices ---------------------------------------------------------
console.log('\nGarden: a bad choice is skipped, never thrown');
{
  const five = run(0, 5, i => day(i, { hours: { career: 1 }, focus: ['career'] }));
  const actions = [
    act(5, 'convert', { plantId: 'career#small99' }),
    act(5, 'bogus'),
    null,
    { type: 'place', plantId: 'career#small1', x: 0, y: 0, on: 'yesterday' },
    act(5, 'replant', { areaId: 'nowhere', species: 'prismfern' }),
    act(5, 'replant', { areaId: 'career', species: 'nonesuch' }),
    act(5, 'place', { plantId: 'career#small1', x: 'left', y: 0 }),
    act(5, 'clear', { areaId: 'fitness' }),
    act(6, 'convert', { plantId: 'career#small1' }),
  ];
  let g = null, threw = null;
  try { g = garden(five, 7, { actions }); } catch (e) { threw = e.message; }
  check('nothing throws', threw, null);
  check('each is skipped with its reason, in log order; the good one still applies',
    [g && g.skipped.map(x => [x.index, x.reason]), g && g.points.earned],
    [[[0, 'gone'], [1, 'invalid'], [2, 'invalid'], [3, 'invalid'], [4, 'no-plot'], [5, 'unknown-species'], [6, 'invalid'], [7, 'empty']], 5]);
  check('a log from a newer version isn\'t applied: every action is skipped as "version"',
    computeGarden({ history: five, today: { date: d(7), goals: [] }, categories: CATS, startDate: START },
      { v: 2, actions: [act(6, 'convert', { plantId: 'career#small1' })] }).skipped, [{ index: 0, type: 'convert', reason: 'version' }]);
  check('readChoices: garbage, missing or unparseable reads as an empty log',
    [readChoices('not json'), readChoices(null), readChoices({ v: 1 })].map(x => x.actions.length), [0, 0, 0]);
  const waits = garden(five, 7, { actions: [act(9, 'convert', { plantId: 'career#small1' })] });
  check('an action after the as-of day waits: not applied, not skipped', [waits.points.earned, waits.skipped], [0, []]);
  check('an action dated before the one ahead of it in the log keeps its place in the order',
    garden(five, 9, { actions: [act(7, 'convert', { plantId: 'career#small1' }), act(4, 'convert', { plantId: 'career#small1' })] }).skipped.map(x => x.reason), ['converted']);
  check('(the log lives under its own key)', GARDEN_KEY, 'daybyday_garden');
}

// --- Layout ------------------------------------------------------------------
console.log('\nGarden: plants have a place in the round plot');
{
  const overlapFree = plants => plants.every((a, i) => plants.every((b, k) => k <= i
    || Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y) >= GRID.footprint[a.size] + GRID.footprint[b.size] - 1e-9));
  const insideAll = plants => plants.every(p => Math.hypot(p.pos.x, p.pos.y) + GRID.footprint[p.size] <= 1 + 1e-9);
  const cats = [{ id: 'career', totalHours: 300 }];
  const daily = run(0, 90, i => day(i, { hours: { career: 1 }, focus: ['career'] }));
  const g = garden(daily, 90, { categories: cats });
  const placed = plot(g).plants;
  check('a heritage tree, 9 smalls, 4 shrubs, a tree: every one has a spot',
    [['small', 'shrub', 'tree'].map(z => placed.filter(p => p.size === z).length), placed.every(p => p.pos)], [[9, 4, 2], true]);
  // Where a plant comes up is luck (maintainer, 2026-12-28); it stays there.
  const spots = Array.from({ length: 200 }, (_, i) => freeSpot('small', [], `career#small${i}`));
  check('new plants come up all over the plot, not in a row or a ring', [new Set(spots.map(p => `${p.x},${p.y}`)).size > 100,
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([x, y]) => spots.filter(p => p.x * x > 0 && p.y * y > 0).length > 25)], [true, true]);
  check('…each in its own spot every time, whatever comes or goes elsewhere', spots.slice(0, 40).every((p, i) => {
    const far = [{ id: 'x', size: 'small', pos: { x: p.x > 0 ? p.x - .5 : p.x + .5, y: p.y } }], again = freeSpot('small', far, `career#small${i}`);
    return again.x === p.x && again.y === p.y;
  }), true);
  const half = plot(garden(daily.slice(0, 40), 40, { categories: cats })), sprout = freeSpot('small', [...half.plants, ...half.seedlings], half.nursery.small.id);
  check('…and the next one grows up where its seedling was seen', placed.find(p => p.id === half.nursery.small.id).pos, sprout);
  check('default layout: no two footprints overlap, all inside the disc', [overlapFree(placed), insideAll(placed)], [true, true]);
  check('layoutPlot gives back to front (y ascending), for a front view',
    layoutPlot(plot(g)).every((p, i, l) => i === 0 || l[i - 1].pos.y <= p.pos.y), true);

  const small = placed.find(p => p.size === 'small');
  const free = freeSpot('small', placed, 'somewhere'), near = { x: free.x - .03, y: free.y + .03 };
  check('a drop snaps to the grid', placeOk(g, { plantId: small.id, ...near }), { ok: true, reason: null, pos: free });
  const moved = garden(daily, 90, { categories: cats, actions: [act(89, 'place', { plantId: small.id, ...near })] });
  check('…and the place action moves it there', plot(moved).plants.find(p => p.id === small.id).pos, free);
  check('dropping onto another plant is refused (overlap)', placeOk(g, { plantId: small.id, x: placed[0].pos.x, y: placed[0].pos.y }).reason, 'overlap');
  const tree = placed.find(p => p.size === 'tree' && !p.heritage);
  check('dropping past the rim is refused (outside); a tree needs more room from it than a small',
    [placeOk(g, { plantId: small.id, x: 0.97, y: 0 }).reason, placeOk(g, { plantId: small.id, x: 0, y: -0.9 }).ok,
      placeOk(g, { plantId: tree.id, x: 0, y: -0.9 }).reason],
    ['outside', true, 'outside']);
  const clash = garden(daily, 90, { categories: cats, actions: [act(89, 'place', { plantId: small.id, ...placed[0].pos })] });
  check('…in the replay, an overlapping place is skipped and the plant stays put',
    [clash.skipped.map(x => x.reason), plot(clash).plants.find(p => p.id === small.id).pos], [['overlap'], small.pos]);
  const later = garden(daily, 90, { categories: cats, actions: [act(1, 'place', { plantId: 'career#heritage', x: 0, y: -0.5 })] });
  check('a moved plant keeps its spot; new plants fill in around it, still without overlap',
    [plot(later).plants[0].pos, overlapFree(plot(later).plants), plot(later).plants.every(p => p.pos)], [{ x: 0, y: -0.5 }, true, true]);
}

// --- A plant that finishes after a choice made the same day -----------------------
// Growth is replayed before choices, so without care the evening's new plant
// took the place chosen in the morning, or was traded unseen (2026-12-26).
console.log('\nGarden: a plant that finishes later the same day gives way');
{
  // Career's first small is there on day 4; its next one is planted on day 14.
  const daily = run(0, 15, i => day(i, { hours: { career: 1 }, focus: ['career'] }));
  const morning = garden(daily.slice(0, 14), 14);
  const fresh = plot(garden(daily, 15)).plants.find(p => p.plantedOn === d(14));
  check('(a second small is planted on day 14, in a free spot)', [plot(morning).plants.length, !!fresh], [1, true]);
  const first = plot(morning).plants[0].id;
  const move = act(14, 'place', { plantId: first, ...fresh.pos });
  check('(in the morning that spot is free to move to)', placeOk(morning, { plantId: first, ...fresh.pos }).ok, true);
  const after = garden(daily, 15, { actions: [move] }), at = id => plot(after).plants.find(p => p.id === id).pos;
  check('a move made that morning holds; the new plant stands elsewhere',
    [after.skipped, at(first), !!at(fresh.id) && Math.hypot(at(fresh.id).x - at(first).x, at(fresh.id).y - at(first).y) >= 0.2 - 1e-9], [[], fresh.pos, true]);
  const cleared = garden(daily, 15, { actions: [act(14, 'clear', { areaId: 'career', plants: [first] })] });
  check('a plot cleared that morning trades what stood there, not the new one', [plot(cleared).plants.map(p => p.id), cleared.points.earned], [[fresh.id], 5]);
}

console.log('\nGarden: moving and saving a choice');
{
  const g = garden(run(0, 60, i => day(i, { hours: { career: 1 }, focus: ['career'] })), 60);
  const [a, b] = plot(g).plants;
  const near = nearestPlace(g, { plantId: a.id, ...b.pos });
  check('dropped on another plant, it takes the nearest free cell', [near && placeOk(g, { plantId: a.id, ...near }).ok, near && Math.hypot(near.x - b.pos.x, near.y - b.pos.y) < 0.4], [true, true]);
  check('on its own cell it stays; far outside the plot there is none',
    [nearestPlace(g, { plantId: a.id, ...a.pos }), nearestPlace(g, { plantId: a.id, x: 2, y: 0 }), nearestPlace(g, { plantId: 'gone', x: 0, y: 0 })], [a.pos, null, null]);
  const log = { v: 1, startedOn: d(0), actions: [act(1, 'x')], later: 'kept' };
  check('a choice is added at the end, and the rest is kept', JSON.parse(addChoice(JSON.stringify(log), act(2, 'y'))), { ...log, actions: [...log.actions, act(2, 'y')] });
  check('…never over a log that can\'t be read or is newer', ['{oops', '{"v":1}', '{"v":2,"actions":[]}'].map(x => addChoice(x, act(1, 'y'))), [null, null, null]);
}

// --- The day the garden began ---------------------------------------------------
// Every plant is grown from this date, so writing it twice would re-grow (and
// so lose) a garden, and overwriting a log we can't read would lose choices.
console.log('\nGarden: the day it began');
{
  const first = gardenStart(null, d(0));
  check('nothing saved: it begins today, and that is saved with an empty log',
    [first.startedOn, JSON.parse(first.save)], [d(0), { v: 1, startedOn: d(0), actions: [] }]);
  check('…and later days never move it', gardenStart(first.save, d(50)), { startedOn: d(0), save: null });
  const acts = [act(1, 'convert', { plantId: 'x' })];
  check('choices with no date: the date is added and the choices kept',
    JSON.parse(gardenStart(JSON.stringify({ v: 1, actions: acts }), d(2)).save), { v: 1, actions: acts, startedOn: d(2) });
  check('an unreadable log, one of another shape, or a newer version is never overwritten',
    ['{oops', '{"v":1}', 'null', '{"v":2,"actions":[]}'].map(x => gardenStart(x, d(0)).save), [null, null, null, null]);
}

// --- Archiving or deleting an area later ----------------------------------------
// The replay runs over the areas as they are now, so an area archived or
// deleted since must not undo what was done in it (found in review, 2026-12-22:
// deleting an area took its points back, archiving one undid its replants).
console.log('\nGarden: archiving or deleting an area keeps what was earned');
{
  const cats = flag => [{ id: 'career', name: 'Career', totalHours: 500 }, { id: 'fitness', name: 'Fitness', totalHours: 5, ...flag }];
  const earn = act(1, 'convert', { plantId: 'fitness#heritage' });
  const before = garden([], 2, { categories: cats({}), actions: [earn] });
  const deleted = garden([], 2, { categories: cats({ deleted: true, archived: true }), actions: [earn] });
  check('a deleted area keeps the points earned from it, and has no plot',
    [before.points.balance > 0, deleted.points, deleted.plots.map(p => p.areaId), deleted.skipped], [true, before.points, ['career'], []]);
  check('…and the converted plant stays in the collection',
    deleted.collection.map(c => [c.species, c.size, c.converted]), before.collection.map(c => [c.species, c.size, c.converted]));
  check('a deleted area\'s heritage plant nobody converted is never shown, nor counted as lost',
    garden([], 120, { categories: [{ id: 'old', totalHours: 500, deleted: true }] }).collection, []);
  // Career's heirloom tree pays; fitness loses its heirloom on day 90; a new
  // one is replanted there; fitness is archived afterwards.
  const pay = act(1, 'convert', { plantId: 'career#heritage' });
  const again = act(91, 'replant', { areaId: 'fitness', species: 'heirloom' });
  const kept = garden([], 92, { categories: cats({ archived: true }), actions: [pay, again] });
  check('archiving an area keeps the seedling replanted in it, and its cost',
    [kept.skipped, plot(kept, 'fitness').seedlings.length, kept.points.spent], [[], 1, replantCost('heirloom')]);
  check('…but nothing new can be replanted there',
    canReplant(kept, { areaId: 'fitness', species: 'heirloom' }).reason, 'archived');
}

// --- Focus areas are archived ------------------------------------------------
console.log('\nGarden: the archive keeps each day\'s focus areas');
{
  const mem = new Map();
  configureStorage({ get: k => (mem.has(k) ? mem.get(k) : null), set: (k, v) => mem.set(k, v) });
  archiveDay({ date: '2027-01-01', goals: [], focusCategoryIds: ['career', 'fitness'] });
  archiveDay({ date: '2027-01-02', goals: [], focusCategoryIds: [] });
  archiveDay({ date: '2027-01-03', goals: [] });
  const h = loadHistory();
  check('archiveDay keeps focusCategoryIds, only when set', h.map(x => x.focusCategoryIds), [['career', 'fitness'], undefined, undefined]);
  check('(history lives under its key)', mem.has(HISTORY_KEY), true);
}

// --- Time added by hand --------------------------------------------------------
// Exact times say how you work; the app's own guess ("about") must not, or a
// whole day logged at 9pm makes an evening plant (maintainer, 2026-12-28).
console.log('\nGarden: time added by hand');
{
  const hand = (i, hm, extra = {}) => ({ id: `h${i}`, day: d(i), kind: 'task', entity: `t${i}`, name: 'career work', category: 'career', delta100: 100, source: 'hand', startedAt: at(i, hm), endedAt: at(i, hm) + 3600e3, ...extra });
  const worked = run(0, 5, i => day(i, { hours: { career: 1 }, focus: ['career'] }));
  const kind = ledger => plot(garden(worked, 5, { ledger })).plants[0].species;
  check('exact mornings → Dawnpane; "about" ones, or no times at all, don\'t',
    [kind(run(0, 5, i => hand(i, '09:00'))), kind(run(0, 5, i => hand(i, '09:00', { about: true }))), kind([])], ['dawnpane', 'evenleaf', 'evenleaf']);
  check('…and one said afterwards when it was counts from there',
    kind(run(0, 5, i => [hand(i, '09:00', { about: true }), { ...hand(i, '20:00'), id: `p${i}`, delta100: 0, source: 'placed', of: `h${i}`, noArea: true }]).flat()), 'lanternbell');
  const facts = plot(garden(worked, 5, { ledger: run(0, 5, i => hand(i, '09:00')) })).plants[0].facts;
  check('…with no focus % made up for it', [facts.sessions, facts.focusPct], [5, null]);

  const openDay = { date: d(4), goals: [{ name: 'career work', category: 'career', hours: 1 }], quickDone: [], distractions: [], focusSessions: [], focusCategoryIds: ['career'] };
  const today = garden(worked.slice(0, 4), 4, { today: openDay, ledger: run(0, 5, i => hand(i, '09:00')) });
  check('today\'s count too', plot(today).plants.map(p => [p.species, p.facts.sessions]), [['dawnpane', 5]]);

  const added = { ...hand(6, '09:00'), kind: 'quick', source: 'past' };
  check('a day that is only in the hours record counts', [plot(garden(worked, 7)).lastTendedDay, plot(garden(worked, 7, { ledger: [added] })).lastTendedDay], [d(4), d(6)]);
}

// --- Deterministic and fast --------------------------------------------------
console.log('\nGarden: deterministic and fast');
{
  // Two years, eight areas, three sessions a day, time by hand, a correction every
  // ten days; a7 and a8 are left alone after the first year, so their plants are
  // lost and can be replanted. Pinned randomness (an LCG), so every run builds the same history.
  let seed = 42;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const areas = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'];
  const cats = areas.map(id => ({ id, name: id, totalHours: Math.floor(rand() * 200) }));
  const history = [], ledger = [];
  for (let i = 0; i < 730; i++) {
    if (rand() < 0.15) continue; // days off
    const active = i < 365 ? areas : areas.slice(0, 6);
    const focus = active.filter(() => rand() < 0.35).slice(0, 3);
    const sessions = [], hours = {};
    for (let k = 0; k < 3; k++) {
      const a = active[Math.floor(rand() * active.length)];
      const mins = 15 + Math.floor(rand() * 120);
      const hh = String(6 + Math.floor(rand() * 16)).padStart(2, '0');
      sessions.push(ses(i, `${hh}:00`, mins, 40 + Math.floor(rand() * 61), a));
      hours[a] = (hours[a] || 0) + Math.round(mins / 6) / 10;
    }
    history.push(day(i, { hours, focus, sessions }));
    if (i % 10 === 0) ledger.push({ day: d(i), kind: 'task', name: `${Object.keys(hours)[0]} work`, category: Object.keys(hours)[0], delta100: 10, source: 'correction', noItem: true });
    // Time added by hand most days, and something forgotten now and then.
    ledger.push({ id: `h${i}`, day: d(i), kind: 'task', entity: `t${i}`, name: 'By hand', category: active[i % active.length], delta100: 50, source: 'hand', startedAt: at(i, '08:00'), endedAt: at(i, '08:30') });
    if (i % 7 === 0) ledger.push({ id: `p${i}`, day: d(i), kind: 'quick', entity: `q${i}`, name: 'Forgotten', category: active[0], delta100: 50, source: 'past' });
  }
  const input = JSON.stringify({ history, ledger, cats });
  const a = garden(history, 730, { categories: cats, ledger });
  const b = garden(history, 730, { categories: cats, ledger });
  check('same input, same garden', JSON.stringify(a) === JSON.stringify(b), true);
  check('the input is left untouched', JSON.stringify({ history, ledger, cats }) === input, true);
  check('two years grow a real garden (sanity)', a.collection.length > 3 && a.plots.some(p => p.plants.length > 3), true);
  const times = [];
  for (let k = 0; k < 5; k++) {
    const t0 = process.hrtime.bigint();
    garden(history, 730, { categories: cats, ledger });
    times.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  const best = Math.min(...times);
  // The aim is under 20ms. The bound only catches a slip into quadratic work
  // (that took seconds): how fast CI's shared machine is that day isn't ours to
  // fail on (35ms one day, 109ms the next, same code; 2026-12-29).
  check(`two years × eight areas in ${best.toFixed(1)}ms (best of 5, bound 1s)`, best < 1000, true);

  // A long choices log over the same two years: every plant moved once on
  // the day it's planted, about a third converted within three weeks, a
  // replant of a lost species and a cleared plot now and then. In time order,
  // as a real log is.
  const plantsEver = a.collection.flatMap(c => c.plants);
  const actions = [];
  plantsEver.forEach(p => {
    const i = Math.round((Date.parse(p.plantedOn) - Date.parse(START)) / 864e5);
    actions.push(act(i, 'place', { plantId: p.id, x: rand() * 2 - 1, y: rand() * 2 - 1 }));
    if (rand() < 0.35) actions.push(act(Math.min(729, i + Math.floor(rand() * 21)), 'convert', { plantId: p.id }));
  });
  const lostSpecies = a.collection.filter(c => c.lost > 0).map(c => c.species);
  const byPlanting = [...plantsEver].sort((x, y) => (x.plantedOn < y.plantedOn ? -1 : x.plantedOn > y.plantedOn ? 1 : 0));
  for (let i = 0, seen = 0; i < 730; i++) {
    // Two moves a day among the 15 newest plants (gone ones are skipped),
    // and a replant a week, in the second year, of a species lost by the end.
    while (seen < byPlanting.length && byPlanting[seen].plantedOn <= d(i)) seen++;
    for (let k = 0; k < 2 && seen; k++) {
      const p = byPlanting[seen - 1 - Math.floor(rand() * Math.min(15, seen))];
      actions.push(act(i, 'place', { plantId: p.id, x: rand() * 2 - 1, y: rand() * 2 - 1 }));
    }
    if (i % 7 || i < 365) continue;
    actions.push(act(i, 'replant', { areaId: areas[Math.floor(rand() * 6)], species: lostSpecies[Math.floor(rand() * lostSpecies.length)] }));
    if (i % 91 === 0) actions.push(act(i, 'clear', { areaId: areas[Math.floor(rand() * areas.length)] }));
  }
  actions.sort((x, y) => (x.on < y.on ? -1 : x.on > y.on ? 1 : 0));
  const logInput = JSON.stringify(actions);
  const c1 = garden(history, 730, { categories: cats, ledger, actions });
  const c2 = garden(history, 730, { categories: cats, ledger, actions });
  check(`same input and choices (${actions.length} actions), same garden`, JSON.stringify(c1) === JSON.stringify(c2), true);
  check('the choices log is left untouched', JSON.stringify(actions) === logInput, true);
  check('the log really applies (sanity): points earned and spent, seedlings planted, at least 400 actions applied',
    c1.points.earned > 0 && c1.points.spent > 0 && c1.plots.some(p => p.seedlings.length || p.plants.some(x => x.replanted))
      && actions.length - c1.skipped.length >= 400, true);
  const overlapFree = plants => plants.every((p, i) => plants.every((q, k) => k <= i || !p.pos || !q.pos
    || Math.hypot(p.pos.x - q.pos.x, p.pos.y - q.pos.y) >= GRID.footprint[p.size] + GRID.footprint[q.pos ? q.size : 'small'] - 1e-9));
  check('after all of it, no plot has two plants overlapping',
    c1.plots.every(p => overlapFree([...p.plants, ...p.seedlings])), true);
  const withLog = [];
  for (let k = 0; k < 5; k++) {
    const t0 = process.hrtime.bigint();
    garden(history, 730, { categories: cats, ledger, actions });
    withLog.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }
  const bestLog = Math.min(...withLog);
  check(`…with the choices log in ${bestLog.toFixed(1)}ms (best of 5, same bound)`, bestLog < 1000, true);
}

if (failures.length) {
  console.error(`\n❌ Garden core: ${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\n✅ Garden core');
