// Life areas wear Phosphor icons, not emoji (maintainer, 2026-12-15).
//
// Why this exists: areas saved before 2026-12-15 have only an `emoji`.
// Each must come up with the icon that emoji maps to (js/core/area-icons.js)
// — including a default area whose emoji the user changed, which must NOT
// take the default's icon — and keep its emoji in the data, so an older
// app version still reads it. An unknown emoji gets the fallback circle.
// No emoji may show anywhere on the page. The pickers (new area, inline
// edit) store an `icon`, and every area icon must actually draw.
import { runSuite, booted, addGoal } from './harness.mjs';

const OLD = [
  { id: 'fitness', name: 'Fitness', emoji: '🏃', color: '#43aa8b', totalHours: 3 },
  { id: 'career', name: 'Career', emoji: '💼', color: '#2D6A4F', totalHours: 5 },
  { id: 'relationships', name: 'Relationships', emoji: '❤', color: '#ff6b9d', totalHours: 2 },
  { id: 'chores', name: 'Chores', emoji: '🧹', color: '#f4a261', totalHours: 1 },
  { id: 'general', name: 'General', emoji: '⚡', color: '#8d99ae', totalHours: 1 },
  { id: 'custom_1', name: 'Reading', emoji: '📚', color: '#3a86ff', totalHours: 4 },
  { id: 'custom_2', name: 'Side project', emoji: '🦄', color: '#9b5de5', totalHours: 2 },
];

await runSuite('Life areas: icons, not emoji', 8346, async ({ page, check }) => {
  await page.evaluate((cats) => {
    localStorage.setItem('daybyday_categories', JSON.stringify(cats));
    localStorage.removeItem('daybyday_store'); // rebuilt from the legacy keys
    localStorage.removeItem('daybyday_ledger'); // re-opened from these totals, so the hours add up
  }, OLD);
  await page.reload();
  await booted(page);
  await addGoal(page, 'Write the report'); // a save, and a task row with its area pill

  // The rail's buttons, in the areas' order: which icon each draws.
  const railIcons = () => page.evaluate(() => [...document.querySelectorAll('#sidebar-cat-dots .sidebar-emoji-btn use')]
    .map((u) => u.getAttribute('href').replace('icons.svg#', '')));
  check('old areas: each shows the icon its emoji maps to (a changed default keeps the user\'s; unknown → circle)', await railIcons(), [
    'person-simple-run-duotone', 'briefcase-duotone', 'heart-duotone', 'broom-duotone', 'lightning-duotone', 'books-duotone', 'circle-duotone',
  ]);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('daybyday_categories')).map((c) => [c.id, c.icon, c.emoji || null]));
  check('…saved with the icon, the old emoji kept for older versions', await saved(), [
    ['fitness', 'person-simple-run', '🏃'], ['career', 'briefcase', '💼'], ['relationships', 'heart', '❤'], ['chores', 'broom', '🧹'],
    ['general', 'lightning', '⚡'], ['custom_1', 'books', '📚'], ['custom_2', 'circle', '🦄'],
  ]);

  // No emoji anywhere on the page (text marks like ✓ ✦ × aren't emoji).
  const emojiOnPage = () => page.evaluate(() => {
    const re = /(?![©™®])\p{Extended_Pictographic}/u;
    return [...document.body.innerText].filter((ch) => re.test(ch)).join('');
  });
  check('no emoji on the page', await emojiOnPage(), '');

  // Every area icon draws: a missing sprite symbol measures 0×0.
  const blank = () => page.evaluate(() => [...document.querySelectorAll('.area-icon use')]
    .filter((u) => u.closest('svg').getClientRects().length && !(u.getBBox().width > 0))
    .map((u) => u.getAttribute('href')));
  await page.waitForFunction(() => { const u = document.querySelector('.area-icon use'); return u && u.getBBox().width > 0; });
  check('every area icon on screen draws', await blank(), []);

  // A new area: the picker offers every icon, the star first chosen.
  await page.click('#add-category-btn');
  await page.waitForSelector('.cat-modal .area-icon-grid');
  check('new area: the icon picker, the star chosen to start', await page.evaluate(() => ({
    icons: document.querySelectorAll('.cat-modal .area-icon-pick').length,
    chosen: document.querySelector('.cat-modal .area-icon-pick[aria-checked="true"]').dataset.icon,
  })), { icons: 48, chosen: 'star' });
  check('…every icon in the picker draws', await blank(), []);
  await page.click('.cat-modal .area-icon-pick[data-icon="guitar"]');
  await page.fill('.cat-modal-input', 'Music');
  await page.click('.cat-modal button:text-is("Create Life Area")');
  await page.waitForSelector('.cat-modal', { state: 'detached' });
  check('…saved with its icon and the icon\'s colour, no emoji', await page.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('daybyday_categories')).find((x) => x.name === 'Music');
    return { icon: c.icon, color: c.color, emoji: c.emoji || null };
  }), { icon: 'guitar', color: '#7b2d8b', emoji: null });
  check('…and the rail shows it', (await railIcons()).includes('guitar-duotone'), true);

  // The inline editor: a new icon for Fitness.
  const fitness = page.locator('.sidebar-cat-card', { hasText: 'Fitness' });
  await fitness.hover();
  await fitness.locator('.sidebar-cat-edit-btn').click();
  await page.click('.sidebar-cat-edit-emoji');
  await page.click('.sidebar-emoji-picker-pop .area-icon-pick[data-icon="bicycle"]');
  await page.click('.sidebar-cat-edit-save');
  check('inline edit: the new icon is saved, the old emoji left alone', (await saved())[0], ['fitness', 'bicycle', '🏃']);
  check('…and drawn on the rail', (await railIcons())[0], 'bicycle-duotone');
  check('still no emoji on the page', await emojiOnPage(), '');
});
