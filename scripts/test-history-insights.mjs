// Day insights (H7): good spells of focus (in History and live, as a glow at
// the top of the app), today's rhythm, your best hours, and days that did
// what they set out to.
//
// Why this exists: all of it is encouragement, so it must be earned and
// never turn into a score. A good spell needs a real run of work (two hours,
// short breaks, mostly focused: maintainer, 2026-12-11, after an hour was
// judged too short), not one half-focused session, not two tabs counting a
// minute twice, not guessed, auto-closed or hand-typed time. Journal entries
// are evidence too: one written in a break splits it. Its note after a
// session comes once, from the session that made it; the glow stays through
// short breaks and fades when the break runs out. A day counts at
// two-thirds of its intentions; a day with none is neutral; a day that didn't
// count gets no mark at all. The archive must keep each day's intentions
// (until 2026-12-11 they were dropped at midnight).
//
// The rules are checked directly, then the page on Thursday 10 December 2026.
import { runSuite, booted, addGoal, startFocusSession, clickRowTool } from './harness.mjs';
import { goodSpells, dayRhythm, bestHours, activeSpell, spellArea } from '../js/core/insights.js';
import { dayIntentionsOutcome } from '../js/core/intentions.js';
import { dayRecord, weekRecord, dayStartMs } from '../js/core/history.js';

const at = (hm, date = '2026-12-10') => new Date(`${date}T${hm}:00`).getTime();
const ses = (hm, mins, focusPct, extra = {}) => ({
  start: at(hm), end: at(hm) + mins * 60000, approximate: false,
  session: { focusPct, totalMins: mins, ...extra },
});
const hhmm = (ms) => new Date(ms).toTimeString().slice(0, 5);
const span = (list) => list.map((x) => [hhmm(x.start), hhmm(x.end), x.focusedMins]);

await runSuite('Day insights: the rules', 8336, async ({ check }) => {
  check('sessions with short breaks make one good spell, breaks included',
    span(goodSpells([ses('09:00', 50, 100), ses('09:55', 50, 100), ses('10:55', 30, 100)])), [['09:00', '11:25', 130]]);
  check('one long session at 80% is one too (2½ hours, 80% focused)', span(goodSpells([ses('09:00', 150, 80)])), [['09:00', '11:30', 120]]);
  check('not under two hours, however focused', goodSpells([ses('09:00', 55, 100), ses('10:00', 45, 100)]), []);
  check('not under three-quarters focused', goodSpells([ses('09:00', 130, 70)]), []);
  check('a break longer than 20 minutes ends it', goodSpells([ses('09:00', 60, 100), ses('10:25', 60, 100)]), []);
  check('a scattered start doesn\'t spoil the rest: the part that qualifies is the spell',
    span(goodSpells([ses('08:00', 60, 20), ses('09:05', 60, 100), ses('10:10', 60, 100)])), [['09:05', '11:10', 120]]);
  check('a scattered tail doesn\'t spoil the morning: the part that qualifies is the spell',
    span(goodSpells([ses('09:00', 60, 100), ses('10:05', 60, 100), ses('11:10', 60, 20)])), [['09:00', '11:05', 120]]);
  check('two sessions at once (two tabs) can\'t count a minute twice',
    goodSpells([ses('09:00', 60, 100), ses('09:00', 60, 100), ses('10:15', 45, 20)]), []);
  check('a journal entry in a 30-minute break shows you were still at it: the break is two of 15',
    [goodSpells([ses('09:00', 60, 100), ses('10:30', 60, 100)]).length, span(goodSpells([ses('09:00', 60, 100), ses('10:30', 60, 100)], [at('10:15')]))],
    [0, [['09:00', '11:30', 120]]]);
  check('left out: approximate, closed automatically, no focus % given', [
    goodSpells([{ ...ses('09:00', 130, 100), approximate: true }]),
    goodSpells([ses('09:00', 130, 100, { unattended: true })]),
    goodSpells([ses('09:00', 130, undefined)]),
  ], [[], [], []]);

  const rhythm = dayRhythm([ses('09:00', 30, 100), ses('09:30', 15, 40)], dayStartMs('2026-12-10'));
  check('the rhythm: focused minutes per quarter hour', [rhythm.length, rhythm[35], rhythm[36], rhythm[37], rhythm[38], rhythm[39]], [96, 0, 15, 15, 6, 0]);

  const spellDay = (date) => ({ dayStart: dayStartMs(date), spells: [{ start: at('09:00', date), end: at('11:10', date) }] });
  check('best hours: the two-hour window your spells fall in most', bestHours([spellDay('2026-12-07'), spellDay('2026-12-08')]).peak, { from: 9, to: 11 });
  check('…said only once spells happened on two days', bestHours([spellDay('2026-12-07'), { dayStart: 0, spells: [] }]).peak, null);

  const morning = [ses('09:00', 60, 100), ses('10:10', 60, 100)]; // a spell, 9:00–11:10
  check('still in the spell during a short break; out once the break runs past 20 minutes', [
    hhmm(activeSpell(morning, [], at('11:25')).spell.start), hhmm(activeSpell(morning, [], at('11:25')).until), activeSpell(morning, [], at('11:31')),
  ], ['09:00', '11:30', null]);
  check('…a journal entry in the break keeps it going', hhmm(activeSpell(morning, [at('11:25')], at('11:40')).until), '11:45');
  check('…and no spell, no glow', activeSpell([ses('09:00', 60, 100)], [], at('10:05')), null);
  // The glow takes the colour of the area you're in now (maintainer, 2026-12-15).
  const switched = [ses('08:00', 30, 100, { category: 'chores' }), ses('09:00', 60, 100, { category: 'career' }), ses('10:10', 60, 100, { category: 'fitness' })];
  const sp = goodSpells(switched)[0];
  check('the spell\'s area is its latest session\'s, not one before the spell; none means General', [
    spellArea(switched, sp), spellArea(switched.slice(0, 2), goodSpells([...switched.slice(1, 2), ses('10:10', 60, 100)])[0]),
    spellArea([ses('09:00', 60, 100), ses('10:10', 60, 100)], goodSpells([ses('09:00', 60, 100), ses('10:10', 60, 100)])[0]), spellArea(switched, null),
  ], ['fitness', 'career', 'general', null]);

  const ticks = dayRecord('2026-12-10', {
    history: [{ date: '2026-12-10', goals: [{ name: 'Essay', category: 'career', hours: 1 }], journalAt: [at('11:00')] }],
    ledger: [
      { day: '2026-12-10', at: at('14:00'), source: 'hand', kind: 'task', name: 'Essay', category: 'career', delta100: 50 },
      { day: '2026-12-10', at: at('15:00'), source: 'hand', kind: 'distraction', name: 'News', category: 'career', delta100: 50 },
      { day: '2026-12-10', at: at('16:00'), source: 'timer', kind: 'task', name: 'Essay', category: 'career', delta100: 50 },
    ],
  }).logs;
  check('ticks: journal entries, and hours logged by hand for tasks, at their moment (not drift, not timed)',
    ticks.map((l) => [l.atMin, l.kind, l.hours ?? null]), [[660, 'journal', null], [840, 'task', 0.5]]);

  check('no intentions: neutral, neither counted nor missed', [dayIntentionsOutcome({}, { a: 5 }), dayIntentionsOutcome(undefined, {})], [null, null]);
  check('one or two set: all of them', [
    dayIntentionsOutcome({ a: 1 }, { a: 1 }).counted, dayIntentionsOutcome({ a: 1, b: 1 }, { a: 1 }).counted, dayIntentionsOutcome({ a: 1, b: 1 }, { a: 2, b: 1 }).counted,
  ], [true, false, true]);
  check('three set: two of them is enough, one isn\'t', [
    dayIntentionsOutcome({ a: 1, b: 1, c: 1 }, { a: 1, b: 1 }), dayIntentionsOutcome({ a: 1, b: 1, c: 1 }, { a: 1 }).counted,
  ], [{ set: 3, met: 2, counted: true }, false]);
  check('hours add as hundredths: 0.1 + 0.2 meets 0.3', dayIntentionsOutcome({ a: 0.3 }, { a: 0.1 + 0.2 }).counted, true);

  // A day record reads the intentions and measures them against its
  // corrected task and quick-win hours, not its distractions.
  const history = [
    { date: '2026-12-08', focusIntentions: { career: 2 }, goals: [{ name: 'Essay', category: 'career', hours: 1.5 }], distractions: [{ name: 'News', category: 'career', hours: 1 }] },
    { date: '2026-12-09', focusIntentions: { career: 2 }, goals: [{ name: 'Essay', category: 'career', hours: 1.5 }] },
  ];
  const ledger = [{ day: '2026-12-09', source: 'correction', kind: 'task', entity: null, name: 'Essay', delta100: 50 }];
  check('distraction time doesn\'t meet an intention; a correction can', [
    dayRecord('2026-12-08', { history, ledger }).intentions.counted, dayRecord('2026-12-09', { history, ledger }).intentions.counted,
  ], [false, true]);
  check('a week counts only the days that did', weekRecord('2026-12-07', { history, ledger }).countedDays, 1);
});

await runSuite('Day insights: the page', 8337, async ({ page, check }) => {
  await page.clock.install({ time: new Date('2026-12-10T09:00:00').getTime() });
  // Two mornings with a good spell, 9:00–11:10 (two hours at 90%, a 10-minute break).
  const spell = (date) => {
    const s = new Date(`${date}T09:00:00`).getTime();
    return [
      { id: `${date}a`, goalName: 'Report', category: 'career', startedAt: s, timestamp: s + 60 * 60000, totalMins: 60, focusPct: 90 },
      { id: `${date}b`, goalName: 'Report', category: 'career', startedAt: s + 70 * 60000, timestamp: s + 130 * 60000, totalMins: 60, focusPct: 90 },
    ];
  };
  await page.evaluate(({ s7, s8 }) => {
    localStorage.clear();
    localStorage.setItem('daybyday_sidebar', 'collapsed');
    const day = (date, x) => ({ date, goals: [], quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [], ...x });
    localStorage.setItem('daybyday_history', JSON.stringify([
      day('2026-12-07', { goals: [{ name: 'Report', category: 'career', hours: 1.8, progress: 100 }], focusSessions: s7 }), // no intentions: neutral
      day('2026-12-08', {
        focusIntentions: { career: 1, fitness: 1 },
        goals: [{ name: 'Report', category: 'career', hours: 1.8, progress: 100 }],
        quickDone: [{ name: 'Run', category: 'fitness', hours: 1 }],
        focusSessions: s8,
      }),
    ]));
    // Yesterday's day, still open: booting today archives it.
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: '2026-12-09', focusIntentions: { career: 2 }, journalAt: [1765300000000], goals: [], distractions: [], successes: ['A win'], failures: [], quickDone: [], focusSessions: [],
    }));
  }, { s7: spell('2026-12-07'), s8: spell('2026-12-08') });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  check('midnight archives the day with its intentions and journal times (both dropped until 2026-12-11)', await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('daybyday_history')).find((x) => x.date === '2026-12-09');
    return [d?.focusIntentions, d?.journalAt];
  }), [{ career: 2 }, [1765300000000]]);
  // Give that Wednesday 1h of its 2h intention (set, not met), and start today clean.
  await page.evaluate(() => {
    const h = JSON.parse(localStorage.getItem('daybyday_history')).filter((d) => d.date !== '2026-12-09');
    h.push({ date: '2026-12-09', focusIntentions: { career: 2 }, goals: [{ name: 'Report', category: 'career', hours: 1 }], quickDone: [], distractions: [], successes: [], failures: [], focusSessions: [] });
    localStorage.setItem('daybyday_history', JSON.stringify(h));
    localStorage.setItem('daybyday_data', JSON.stringify({
      date: '2026-12-10', goals: [], distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);

  check('This Week: a dot only under the day that did what it set out to', await page.evaluate(() =>
    [...document.querySelectorAll('.week-card-day.met')].map((d) => d.dataset.date)), ['2026-12-08']);

  // History → Day, Tuesday.
  await page.click('.dock-rail [data-view-link="history"]');
  await page.waitForSelector('.history-day');
  const insights = () => page.evaluate(() => [...document.querySelectorAll('.history-day .history-day-insight')].map((p) => p.textContent));
  await page.fill('.history-day-pick', '2026-12-08');
  await page.dispatchEvent('.history-day-pick', 'change');
  await page.waitForFunction(() => document.querySelector('.history-day-title')?.textContent.includes('December 8'));
  check('Day: the good spell and the day that counted, said plainly', await insights(), [
    'A good spell: 9:00 AM–11:10 AM, 1h 48m focused.', 'You did what you set out to: 2 of 2 intentions met.',
  ]);
  check('…one band over the whole spell, break included', await page.locator('.history-spell-band').count(), 1);
  await page.click('.history-day [data-step="next"]');
  await page.waitForFunction(() => document.querySelector('.history-day-title')?.textContent.includes('December 9'));
  check('a day that fell short of its intentions gets no line at all', await insights(), []);

  await page.click('#history-tab-week');
  check('Week: how many days did (never "of how many"), and your best hours', await page.evaluate(() => [
    document.querySelector('.history-week .history-day-counted')?.textContent,
    document.querySelector('.history-week .history-best-hours .history-day-insight')?.textContent,
    [...document.querySelectorAll('.history-week .history-best-hour.peak')].map((h) => h.dataset.hour),
  ]), ['You did what you set out to on 1 day.', 'Your good spells tend to fall between 9 AM and 11 AM.', ['9', '10']]);
  await page.click('#history-tab-month');
  check('Month: the same dot, the count, the best hours', await page.evaluate(() => [
    [...document.querySelectorAll('.history-month-day.met')].map((d) => d.dataset.date), document.querySelector('.history-month .history-day-counted')?.textContent,
    !!document.querySelector('.history-month .history-best-hours'),
  ]), [['2026-12-08'], 'You did what you set out to on 1 day.', true]);

  // Today, live: a 55-minute session, a 10-minute break, then a second one.
  // Finishing it makes a good spell: a note names it once, the glow breathes
  // at the top of the app, today's rhythm warms. It stays through a short
  // break (longer with a journal entry) and fades when the break runs out.
  await page.click('.dock-rail [data-view-link="today"]');
  await addGoal(page, 'Write the essay');
  const glow = () => page.evaluate(() => [
    !!document.querySelector('.spell-glow.active'), document.querySelector('.spell-status')?.textContent || '',
  ]);
  const begin = async () => { await clickRowTool(page, '.task-focus-btn'); await startFocusSession(page); };
  const finish = async (pct) => {
    await page.click('.focus-done-btn');
    await page.waitForSelector('.focus-pct-slider');
    await page.evaluate((v) => {
      const s = document.querySelector('.focus-pct-slider');
      s.value = String(v);
      s.dispatchEvent(new Event('input', { bubbles: true }));
    }, pct);
    await page.click('.focus-exit-actions .focus-entry-start');
    await page.waitForSelector('.focus-modal-overlay', { state: 'detached' });
  };
  await begin();
  await page.clock.fastForward(55 * 60000);
  await finish(100);
  check('under two hours: no note, no glow', [await page.locator('.note-toast').count(), (await glow())[0]], [0, false]);
  await page.clock.fastForward(10 * 60000);
  await begin();
  await page.clock.fastForward(57 * 60000);
  await finish(90);
  check('two hours in: a quiet note naming the spell', await page.evaluate(() =>
    /^✦ A good spell of focus: \d{1,2}:\d{2} AM–\d{1,2}:\d{2} (AM|PM)$/.test(document.querySelector('.note-toast')?.textContent || '')), true);
  const [on, pill] = await glow();
  check('…the glow at the top of the app, saying since when', [on, /^Good spell since \d{1,2}:\d{2} AM$/.test(pill)], [true, true]);
  const areaColor = (id) => page.evaluate((cid) => JSON.parse(localStorage.getItem('daybyday_categories')).find((c) => c.id === cid).color, id);
  const glowColor = () => page.evaluate(() => [document.querySelector('.spell-glow').style.getPropertyValue('--spell-color'),
    document.querySelector('.spell-status').style.getPropertyValue('--spell-color')]);
  // It takes the date's line under the clock, so nothing moves when it starts
  // (maintainer, 2026-12-22).
  check('…its words in the date\'s place, under the clock', await page.evaluate(() => {
    const time = document.getElementById('time').getBoundingClientRect();
    const spell = document.querySelector('.spell-status').getBoundingClientRect();
    return { date: document.getElementById('date').getClientRects().length, under: spell.top >= time.bottom && spell.top - time.bottom < 12, left: Math.abs(spell.left - time.left) <= 2 };
  }), { date: 0, under: true, left: true });
  const general = await areaColor('general');
  check('…in the colour of the spell\'s life area', await glowColor(), [general, general]);
  check('…and today\'s rhythm in the sidebar, the spell warm', await page.evaluate(() => [
    !document.getElementById('sidebar-rhythm').hidden, document.querySelectorAll('#sidebar-rhythm .rhythm-slot.in-spell').length > 0,
    document.querySelector('.sidebar-rhythm-now')?.textContent,
  ]), [true, true, '✦ good spell']);
  await page.clock.fastForward(10 * 60000); // the note fades; the glow stays through the break
  check('the note fades; the glow stays through a short break', [await page.locator('.note-toast').count(), (await glow())[0]], [0, true]);
  // The spell carries on in another area: the glow follows it.
  await page.fill('#goal-input', 'Plan the week');
  await page.press('#goal-input', 'Enter');
  await page.click('.quick-add-modal .task-modal-cat-chip:has-text("Career")');
  await page.click('.quick-add-modal .cat-modal-actions .btn-primary');
  await clickRowTool(page, '.task-focus-btn', '#goals-list .task-item:has-text("Plan the week")');
  await startFocusSession(page);
  await page.clock.fastForward(20 * 60000);
  await finish(100);
  check('a session that extends the same spell doesn\'t say it again', await page.locator('.note-toast').count(), 0);
  const career = await areaColor('career');
  // As painted, not as asked for: with one neon strength for every area, grey
  // glowed blue, and the property above was right all along.
  const painted = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), line = document.querySelector('.spell-glow');
    const rgb = (c) => { g.fillStyle = c; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const kept = line.style.getPropertyValue('--spell-color');
    const hue = ([r, g2, b]) => (Math.atan2(Math.sqrt(3) * (g2 - b), 2 * r - g2 - b) * 180 / Math.PI + 360) % 360;
    const spread = (v) => Math.max(...v) - Math.min(...v);
    const off = ['#2D6A4F', '#3a86ff', '#ff6b9d', '#8d99ae'].map((c) => {
      line.style.setProperty('--spell-color', c);
      const shown = rgb(getComputedStyle(line, '::after').backgroundColor), own = rgb(c), turn = Math.abs(hue(shown) - hue(own));
      return { c, turned: Math.min(turn, 360 - turn) > 20, stronger: spread(shown) / spread(own) };
    });
    line.style.setProperty('--spell-color', kept);
    return off;
  });
  check('…a neon version of it: the same hue for every area', painted.filter((d) => d.turned), []);
  check('…a deep green made vivid, and a grey still a grey', [painted[0].stronger > 1.5, painted[3].stronger < 2.5], [true, true]);
  check('…and continued in another area, the glow takes that area\'s colour', [await glowColor(), career !== general], [[career, career], true]);
  await page.clock.fastForward(15 * 60000);
  await page.fill('#success-input', 'Finished the outline');
  await page.click('#add-success-btn');
  await page.clock.fastForward(15 * 60000);
  check('a journal entry in the break keeps it going (30 minutes since the session)', (await glow())[0], true);
  await page.clock.fastForward(6 * 60000);
  check('…and once the break runs out, the glow fades by itself', await glow(), [false, '']);

  // Hours logged by hand today: a tick on today's timeline.
  await page.fill('#quick-input', 'Tidied the desk');
  await page.press('#quick-input', 'Enter');
  await page.waitForSelector('.quick-add-hours-input');
  await page.fill('.quick-add-hours-input', '1');
  await page.click('.quick-add-modal .btn-primary');
  await page.click('.dock-rail [data-view-link="history"]');
  await page.click('#history-tab-day');
  await page.fill('.history-day-pick', '2026-12-10');
  await page.dispatchEvent('.history-day-pick', 'change');
  await page.waitForFunction(() => document.querySelector('.history-day-title')?.textContent.includes('December 10'));
  check('an hour logged by hand and the journal entry: ticks on the timeline, not blocks', await page.evaluate(() => [
    document.querySelectorAll('.history-log-tick:not(.journal)').length, document.querySelectorAll('.history-log-tick.journal').length,
    document.querySelectorAll('.history-session').length,
  ]), [1, 1, 3]);
});
