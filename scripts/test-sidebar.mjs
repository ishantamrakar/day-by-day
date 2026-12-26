// The life-areas cards, and the toast when a day's intentions are met.
//
// Why this exists: logging hours renders the sidebar more than once in a
// tick, so a toast marked seen in the pass that builds it vanished before it
// ever painted; and one met while the panel is shut must wait to be seen, not
// be used up behind it (js/ui/sidebar.js). The cards themselves: no plant and
// no "24h to seedling" there since the garden grows them (2026-12-26).
import { runSuite, booted } from './harness.mjs';

await runSuite('Sidebar', 8304, async ({ page, check }) => {
  // One focus area with an hour meant for it, and its time already given.
  const day = async ({ given, sidebar }) => {
    await page.evaluate(([h, open]) => {
      const { date } = JSON.parse(localStorage.getItem('daybyday_data'));
      localStorage.clear();
      localStorage.setItem('daybyday_onboarded', '1');
      localStorage.setItem('daybyday_categories', JSON.stringify([{ id: 'fitness', totalHours: 50 }, { id: 'career', totalHours: 30 + h }]));
      localStorage.setItem('daybyday_sidebar', open);
      localStorage.setItem('daybyday_data', JSON.stringify({ date, distractions: [], quickDone: [], focusCategoryIds: ['career'], focusIntentions: { career: 1 },
        goals: [{ name: 'Write', category: 'career', hours: h, progress: 40 }] }));
    }, [given, sidebar]);
    await page.reload();
    await booted(page);
  };
  const toast = () => page.evaluate(() => document.querySelector('.sidebar-toast')?.textContent ?? null);
  const seen = () => page.evaluate(() => !!JSON.parse(localStorage.getItem('daybyday_data'))._intentionsMetSeen);
  const MET = "✓You gave today's life area the time you meant to.";

  await day({ given: 0.5, sidebar: 'open' });
  const card = (name) => page.evaluate((n) => {
    const c = [...document.querySelectorAll('.sidebar-cat-card')].find((x) => x.querySelector('.sidebar-cat-name').textContent === n);
    return [...c.children].map((x) => x.className === 'sidebar-cat-top' ? x.querySelector('.sidebar-cat-hours').textContent : x.textContent);
  }, name);
  check('a focus card: its total, today toward what was meant, and nothing else', await card('Career'), ['30.5h', '', '30m of 1h today']);
  check('…the bar is as full as the day', await page.evaluate(() => document.querySelector('.sidebar-intention-fill').style.width), '50%');
  check('another area: one line', await card('Fitness'), ['50.0h']);
  check('short of what was meant: nothing said', await toast(), null);

  await day({ given: 1, sidebar: 'collapsed' });
  check('met with the panel shut: it waits, not used up', [await toast(), await seen()], [null, false]);
  await page.click('#sidebar-expand-btn'); // renders inside the click
  check('…and is there when the panel opens', [await toast(), await seen()], [MET, true]);
  await page.locator('.sidebar-cat-card', { hasText: 'Fitness' }).click(); // renders again
  check('…through the next render', await toast(), MET);
  await page.click('#sidebar-expand-btn');
  await page.click('#sidebar-expand-btn');
  check('…and once shut, it\'s been said', await toast(), null);
});
