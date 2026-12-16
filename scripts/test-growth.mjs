// Growth-stage baselining.
//
// Every 24h invested advances a category's plant one stage, and crossing a
// stage shows a toast. Pre-existing hours must NOT fire that toast: without
// baselining, shipping the feature would greet a long-time user with a burst
// of milestones they didn't just earn.
//
// This also guards a boot-order dependency that is easy to break by moving a
// single line: baselineGrowthStages() must run AFTER store.categories is
// wired, or it baselines against stale totals.
// Collapsing and opening the sidebar re-render it inside the click handler
// (setSidebarOpen), toast included: no waits after the clicks.
import { runSuite, booted } from './harness.mjs';

const seenStage = (page, id) =>
  page.evaluate((cid) => {
    const c = JSON.parse(localStorage.getItem('daybyday_categories') || '[]').find((x) => x.id === cid);
    return c ? (c.seenStage ?? null) : null;
  }, id);

const setHours = async (page, id, hours) => {
  await page.evaluate(([cid, h]) => {
    const c = JSON.parse(localStorage.getItem('daybyday_categories') || '[]');
    c.find((x) => x.id === cid).totalHours = h;
    localStorage.setItem('daybyday_categories', JSON.stringify(c));
    // Hours written straight into storage have no record: like data from
    // before the hours record, they get an opening balance at the next boot
    // (js/core/ledger.js). Otherwise the harness's after-suite check would
    // rightly call them unrecorded.
    localStorage.removeItem('daybyday_ledger');
  }, [id, hours]);
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
};

const toast = (page) =>
  page.evaluate(() => {
    const t = document.querySelector('.sidebar-growth-toast');
    return t ? t.textContent.trim() : null;
  });

const isOpen = (page) =>
  page.evaluate(() => !document.getElementById('life-sidebar').classList.contains('collapsed'));

await runSuite('Growth stage baselining', 8304, async ({ page, check }) => {
  check('sidebar starts open at desktop width', await isOpen(page), true);

  // 50h of existing Fitness work — 2 full days already invested.
  await setHours(page, 'fitness', 50);
  check('pre-existing hours are baselined, not celebrated', await toast(page), null);
  check('seenStage matches the plant it already stands at', await seenStage(page, 'fitness'), 2);

  // Collapse, grow past another stage, reopen: the milestone waited.
  await page.click('#sidebar-expand-btn');
  check('sidebar collapsed', await isOpen(page), false);

  await setHours(page, 'fitness', 74); // 3 full days
  check('no toast while the sidebar is collapsed', await toast(page), null);
  check('milestone is NOT consumed while unseen', await seenStage(page, 'fitness'), 2);

  await page.click('#sidebar-expand-btn');
  const shown = await toast(page);
  check('toast appears on reopen', typeof shown === 'string' && shown.includes('Fitness'), true);
  // The plants are Phosphor icons in the area's colour (2026-12-15, emoji
  // before): day 3 is the budding tulip, on the toast and on the card.
  check('…with the stage\'s plant, in the area\'s colour', await page.evaluate(() => {
    const a = document.querySelector('.sidebar-growth-toast .area-icon');
    const fitness = JSON.parse(localStorage.getItem('daybyday_categories')).find((c) => c.id === 'fitness');
    return a && [a.querySelector('use').getAttribute('href'), a.style.getPropertyValue('--area-color') === fitness.color];
  }), ['icons.svg#flower-tulip-duotone', true]);
  check('milestone acknowledged once shown', await seenStage(page, 'fitness'), 3);

  // And it does not repeat.
  await page.click('#sidebar-expand-btn');
  await page.click('#sidebar-expand-btn');
  check('toast does not repeat once seen', await toast(page), null);
});
