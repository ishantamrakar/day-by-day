// Settings → Appearance: the background shapes can be turned off.
//
// Why this exists (2026-12): the drifting background shapes (js/ui/blobs.js)
// are the app's signature look, but some people want a plain, still page,
// and an animation loop that's hidden but still running costs battery. Off
// must mean off: hidden, no drift loop, no swirls, and remembered. And the
// switch must never touch the user's data.
//
// The drift is a requestAnimationFrame loop and the swirls are timers, so the
// suite runs on Playwright's fake clock, paused: the shapes move only when
// the test runs the clock, and "moving or not" is exact, not a race.
import { runSuite, addGoal, booted, noonToday } from './harness.mjs';

// The shapes, not their layer: the good-spell glow shares the layer and stays
// when the shapes are off (H7b, 2026-12-11).
const layerShown = (p) => p.evaluate(() => [...document.querySelectorAll('#blob-layer .blob-drift')]
  .some((b) => getComputedStyle(b).display !== 'none'));
// A drift wrapper's transform, before and after a second of (fake) time.
const drifting = async (p) => {
  const read = () => p.evaluate(() => document.querySelector('#blob1-drift').style.transform);
  const a = await read();
  await p.clock.runFor(1000);
  return (await read()) !== a;
};
// install() alone lets time flow; paused, it moves only on runFor().
const pause = async (p) => p.clock.pauseAt(await p.evaluate(() => Date.now()) + 1000);
const openSettings = async (p) => {
  await p.click('#settings-btn');
  await p.waitForSelector('#settings-shapes-toggle', { state: 'attached' });
};
const closeSettings = (p) => p.evaluate(() => document.querySelectorAll('.modal-overlay').forEach((o) => o.remove()));

await runSuite('Appearance: background shapes', 8321, async ({ page, check }) => {
  await page.clock.install({ time: noonToday() });
  await page.reload();
  await booted(page);
  await pause(page);
  await addGoal(page, 'My own task');
  // Adding a task plays a swirl, which pauses the drift; run the clock past
  // its end (the durations are in pulseBlobEvent, js/ui/blobs.js).
  await page.clock.runFor(1700);
  check('shapes are on by default, and drifting', { shown: await layerShown(page), moving: await drifting(page) }, { shown: true, moving: true });

  await openSettings(page);
  check('Settings → Appearance shows the switch, on', await page.isChecked('#settings-shapes-toggle'), true);
  const storeBefore = await page.evaluate(() => localStorage.getItem('daybyday_store'));
  await page.click('label[for="settings-shapes-toggle"]');
  check('turning it off hides them at once, behind Settings', await layerShown(page), false);
  check('…remembers it', await page.evaluate(() => localStorage.getItem('daybyday_background')), 'plain');
  check('…and leaves their data byte-for-byte as it was', await page.evaluate(() => localStorage.getItem('daybyday_store')), storeBefore);
  await closeSettings(page);
  check('off means the drift loop stops too (no hidden animation)', await drifting(page), false);

  // Finishing a task plays a swirl on the shapes; off, it mustn't.
  await page.evaluate(() => {
    const s = document.querySelector('#goals-list .progress-slider');
    s.value = '100'; s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // The swirl would start inside the input handler (js/ui/tasks.js).
  check('no swirl when a task is finished', await page.evaluate(() => !!document.querySelector('.blob[data-swirl]')), false);

  await page.reload();
  await booted(page);
  await pause(page);
  check('still off after a reload', { shown: await layerShown(page), moving: await drifting(page) }, { shown: false, moving: false });

  await openSettings(page);
  check('the switch shows it off', await page.isChecked('#settings-shapes-toggle'), false);
  await page.click('label[for="settings-shapes-toggle"]');
  await closeSettings(page);
  check('turning it back on: shown and drifting again, the key gone', {
    shown: await layerShown(page), moving: await drifting(page),
    key: await page.evaluate(() => localStorage.getItem('daybyday_background')),
  }, { shown: true, moving: true, key: null });
});
