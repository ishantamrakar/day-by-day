// The running focus session and its wrap-up, on a computer (phones: test-touch).
//
// Why this exists: until 2026-12-24 the X on both screens and the wrap-up's
// "Skip — just close" threw the whole session away without a word: its time,
// its notes, what had been written. Now only "Discard this session" does, and
// it asks. Also guarded: the garden at the foot of the screen shows only the
// area being worked on, never covers a button, and stops with the session.
import { runSuite, booted } from './harness.mjs';
import { growthLine } from '../js/ui/garden/plot-words.js';

await runSuite('Focus screen: garden and wrap-up', 8350, async ({ page, check }) => {
  const day = await page.evaluate(() => window.DayByDayApp && JSON.parse(localStorage.getItem('daybyday_data')).date);
  // Hours enough for a few plants in two areas, and none in a third.
  const open = async (category, extra = {}) => {
    await page.evaluate(({ day, category, extra }) => {
      const back = (n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      const history = Array.from({ length: 60 }, (_, k) => {
        const date = back(60 - k), at = new Date(`${date}T09:00:00`).getTime(), areas = ['career', 'fitness'];
        return {
          date, focusCategoryIds: areas, quickDone: [], distractions: [], successes: [], failures: [],
          goals: areas.map((c) => ({ name: c, category: c, hours: 1.5, progress: 40 })),
          focusSessions: areas.map((c) => ({ id: c + k, startedAt: at, timestamp: at + 9e5, category: c, totalMins: 90, focusPct: 80 })),
        };
      });
      const now = Date.now();
      localStorage.clear();
      Object.entries({
        daybyday_history: history,
        daybyday_garden: { v: 1, startedOn: back(61), actions: [] },
        daybyday_data: { date: day, goals: [{ name: 'Report', hours: 0, progress: 0, category }, { name: 'Email', hours: 0, progress: 0, category: 'general' }], distractions: [], quickDone: [], focusCategoryIds: ['career', 'fitness', 'relationships'] },
        daybyday_focus_session: { date: day, goalName: 'Report', category, sessionStartTime: now - 30 * 6e4, lastCheckpoint: now, savedAt: now, sessionIntention: 'Draft the intro', sessionNotes: [], sharedWith: [], ...extra },
        daybyday_hints_seen: ['focus-session', 'focus-wrapup'],
      }).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
      localStorage.setItem('daybyday_sidebar', 'collapsed');
    }, { day, category, extra });
    await page.reload();
    await booted(page);
    await page.click('.focus-restore-overlay .focus-idle-btn--primary');
    await page.waitForSelector('.garden-focus canvas[data-plants]', { state: 'attached' });
  };
  const garden = () => page.evaluate(() => {
    const host = document.querySelector('.garden-focus'), r = host.getBoundingClientRect();
    return {
      plants: +host.querySelector('canvas').dataset.plants, words: host.querySelector('p').textContent, hidden: host.hidden,
      atFoot: Math.round(r.bottom) === innerHeight, share: r.height / innerHeight,
    };
  });
  const snapshot = () => page.evaluate(() => JSON.parse(localStorage.getItem('daybyday_focus_session')));
  const running = () => page.waitForFunction(() => document.querySelector('.focus-ambient-screen') && !document.querySelector('.focus-exit-screen'));
  const wrapUp = async (button) => { await page.click(button); await page.waitForSelector('.focus-exit-screen.focus-screen-enter'); };
  const quiet = (text) => page.click(`.focus-quiet-btn:text-is("${text}")`);
  const setPct = (v) => page.evaluate((pct) => {
    const s = document.querySelector('.focus-pct-slider');
    s.value = pct;
    s.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);

  console.log('  — the garden');
  await page.setViewportSize({ width: 1400, height: 900 });
  await open('career');
  const full = await garden();
  check('the area\'s plants stand at the foot, with what\'s growing named',
    [full.plants > 1, full.words, full.atFoot, full.share < .25], [true, 'a seedling', true, true]);
  check('it can\'t be clicked or read aloud', await page.evaluate(() => {
    const h = document.querySelector('.garden-focus');
    return [getComputedStyle(h).pointerEvents, h.getAttribute('aria-hidden')];
  }), ['none', 'true']);
  // The plants reach higher than their ground: measured on the picture.
  const clear = () => page.evaluate(() => {
    const c = document.querySelector('.garden-focus canvas'), box = c.getBoundingClientRect(), k = c.width / box.width;
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let top = c.height;
    for (let i = 3; i < d.length && top === c.height; i += 4) if (d[i] > 60) top = Math.floor(i / 4 / c.width);
    return box.top + top / k >= document.querySelector('.focus-col-center > .focus-done-btn').getBoundingClientRect().bottom;
  });
  check('no plant reaches the done button', await clear(), true);
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.waitForFunction(() => document.querySelector('.garden-focus').offsetHeight < 200);
  check('…nor in a short window', await clear(), true);
  await page.setViewportSize({ width: 1200, height: 520 });
  await page.waitForFunction(() => document.querySelector('.garden-focus').hidden);
  check('no room at all: no garden', (await garden()).hidden, true);
  await page.setViewportSize({ width: 1400, height: 900 });
  await open('relationships');
  check('an area just begun: only what\'s growing, not the other areas\' plants', (await garden()).plants, 1);
  await open('chores');
  const other = await garden();
  check('an area that isn\'t in today\'s focus grows nothing, and says nothing', [other.plants, other.words], [0, '']);

  console.log('  — what a session grew');
  const small = (hours, days, leaning = 'dawnpane') => ({ nursery: { small: { hours, days, leaning } }, plants: [] });
  const has = (...plants) => ({ ...small(1, 1), plants: plants.map(([id, size, status = 'healthy']) => ({ id, size, status, species: 'spirereed' })) });
  check('one line: a finished plant first (the biggest), then plants revived, then the seedling', [
    growthLine(has(['a', 'small']), has(['a', 'small'], ['b', 'small'], ['c', 'tree']), 'Career'),
    growthLine(has(['a', 'small']), has(['a', 'small'], ['b', 'small']), 'Career'),
    growthLine(has(['a', 'small', 'wilting']), has(['a', 'small']), 'Career'),
    growthLine(small(1, 1), small(2, 2), 'Career'),
    growthLine(small(1, 1), small(2, 1), 'Career'),
    growthLine(small(0, 0), small(1, 1), 'Career'),
  ], ['Your Spirereed tree is fully grown.', 'Your small Spirereed is fully grown.', 'Your Career plants are well again.',
    'Your seedling grew. It\'s leaning towards Dawnpane.', 'Your seedling grew.', 'Your seed is a seedling now.']);
  check('nothing grew: nothing said', [growthLine(small(1, 1), small(1, 1), 'x'), growthLine(undefined, undefined, 'x')], ['', '']);
  const line = () => page.evaluate(() => document.querySelector('.focus-growth-line').textContent);
  const lineIs = (re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('.focus-growth-line').textContent), re);
  await open('relationships');
  await wrapUp('.focus-done-btn');
  await lineIs('seedling now');
  check('an area\'s first session: its seed is a seedling', await line(), 'Your seed is a seedling now.');
  check('…only looking at it logs nothing', await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('daybyday_data'));
    return [d.goals[0].hours, (d.focusSessions || []).length];
  }), [0, 0]);
  const saveTop = () => page.evaluate(() => document.querySelector('.focus-exit-actions').offsetTop - document.querySelector('.focus-growth-line').offsetTop);
  const gap = await saveTop();
  await setPct('0');
  await lineIs('^$');
  check('no focused time: nothing said, and its room is kept', await saveTop(), gap);
  await open('chores');
  await wrapUp('.focus-done-btn');
  await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }));
  check('an area that isn\'t in today\'s focus grows nothing', await line(), '');

  console.log('  — the wrap-up');
  await open('career');
  await page.fill('.focus-notes-input', 'Not saved yet');
  await wrapUp('.focus-ambient-close');
  check('the X leads to the wrap-up; nothing is lost, not even a half-written note', (await snapshot()).sessionNotes.map((n) => n.text), ['Not saved yet']);
  check('one way to keep it, one way back, one way to discard it', await page.evaluate(() =>
    [...document.querySelectorAll('.focus-exit-screen > .focus-fullscreen-close, .focus-exit-actions button')].map((b) => b.textContent)),
  ['Save & close', 'Back to the session', 'Discard this session']);

  await setPct('55');
  await page.click('.focus-entry-tag[data-label="Got into flow"]');
  await page.locator('.focus-exit-screen textarea:visible').fill('Quiet room');
  const before = await snapshot();
  await quiet('Back to the session');
  await running();
  check('back to the session: the same one, still running', await page.evaluate(() =>
    [document.querySelector('.focus-ambient-name').textContent, document.querySelector('.focus-note-item span:nth-child(2)').textContent]), ['Report', 'Not saved yet']);
  check('…counted from when it began', (await snapshot()).sessionStartTime, before.sessionStartTime);
  await wrapUp('.focus-done-btn');
  check('the wrap-up is as it was left', await page.evaluate(() => [
    document.querySelector('.focus-pct-value').textContent,
    document.querySelector('.focus-exit-screen .focus-entry-tag.selected').dataset.label,
    [...document.querySelectorAll('.focus-exit-screen textarea')].find((t) => t.offsetParent).value,
  ]), ['55%', 'Got into flow', 'Quiet room']);

  await quiet('Discard this session');
  check('discarding asks first, with "Keep it" ready under Enter', await page.evaluate(() =>
    [document.querySelector('.focus-discard-question').textContent, document.activeElement.textContent]),
  ['Discard it? Its time and notes won\'t be kept.', 'Keep it']);
  check('…and nothing has gone yet', !!(await snapshot()), true);
  await quiet('Keep it');
  await page.click('.focus-exit-actions .focus-enter-btn');
  await page.waitForSelector('.focus-fullscreen-overlay', { state: 'detached' });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('daybyday_data')).focusSessions);
  check('saved, once, with everything', saved.map((s) => [s.totalMins, s.focusPct, s.exitTag, s.exitNote, s.midNotes.length]), [[30, 55, 'Got into flow', 'Quiet room', 1]]);

  await open('career');
  await wrapUp('.focus-done-btn');
  await quiet('Discard this session');
  await quiet('Discard');
  await page.waitForSelector('.focus-fullscreen-overlay', { state: 'detached' });
  check('discarded: no session, no hours, nothing to resume', await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('daybyday_data'));
    return [(d.focusSessions || []).length, d.goals[0].hours, localStorage.getItem('daybyday_focus_session')];
  }), [0, 0, null]);

  // Ultra Focus's gold badge lives on the running screen, which is built anew.
  await open('career', { ultraFocus: true, sessionStartTime: Date.now() - 70 * 6e4 });
  await wrapUp('.focus-done-btn');
  await quiet('Back to the session');
  await running();
  check('an Ultra Focus session is still one after going back', await page.evaluate(() => document.querySelectorAll('.focus-ultra-badge').length), 1);
});
