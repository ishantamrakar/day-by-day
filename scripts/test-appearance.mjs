// Settings → Appearance: the background shapes can be turned off, and the
// theme is System / Light / Dark.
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
import { runSuite, addGoal, booted, noonToday, newContext, markOnboarded } from './harness.mjs';
import { themeChoice, resolveTheme } from '../js/core/theme.js';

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
  // Settings has pages (2026-12-15): these switches are on Appearance.
  await p.click('.settings-nav-btn[data-page="appearance"]');
  await p.waitForSelector('label[for="settings-shapes-toggle"]'); // the input itself is visually hidden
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
}, { moving: true });

// ── Theme (2026-12-12) ───────────────────────────────────────────────────
// Why this exists: dark mode must follow the device by default (and as it
// switches, without a reload), a choice must stick, the page must never flash
// light on a dark device (the theme is set by index.html's head script before
// the app's own code runs), and choosing a theme must never touch data.
await runSuite('Appearance: theme, the rule', 8338, async ({ check }) => {
  check('stored value → choice: anything but light or dark follows the device',
    [themeChoice('light'), themeChoice('dark'), themeChoice(null), themeChoice('blue')], ['light', 'dark', 'system', 'system']);
  check('choice + device → theme', [resolveTheme('system', true), resolveTheme('system', false), resolveTheme('light', true), resolveTheme('dark', false)],
    ['dark', 'light', 'light', 'dark']);
});

await runSuite('Appearance: theme', 8339, async ({ page, check }) => {
  const url = page.url().split('#')[0];
  const theme = (p) => p.evaluate(() => ({
    attr: document.documentElement.getAttribute('data-theme'),
    bg: getComputedStyle(document.body).backgroundColor,
  }));
  const DARK = { attr: 'dark', bg: 'rgb(17, 21, 19)' };
  const LIGHT = { attr: null, bg: 'rgb(238, 242, 238)' };
  const ctx = await newContext(page.context().browser(), { viewport: { width: 1400, height: 1000 }, colorScheme: 'dark' });
  const p = await ctx.newPage();
  await markOnboarded(p);
  await p.goto(url);
  await booted(p);
  check('a dark device: dark by default', await theme(p), DARK);
  // The device's change event arrives a moment later: wait for its effect
  // (bounded by the default timeout), then check.
  await p.emulateMedia({ colorScheme: 'light' });
  await p.waitForFunction(() => !document.documentElement.hasAttribute('data-theme'));
  check('…and follows the device as it switches, no reload', await theme(p), LIGHT);
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark');

  await openSettings(p);
  const pressed = () => p.evaluate(() => [...document.querySelectorAll('.settings-segment-btn')]
    .filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.dataset.theme));
  check('Settings shows System chosen', await pressed(), ['system']);
  const storeBefore = await p.evaluate(() => localStorage.getItem('daybyday_store'));
  await p.click('.settings-segment-btn[data-theme="light"]');
  check('Light on a dark device: light at once, behind Settings, and remembered', {
    ...(await theme(p)), key: await p.evaluate(() => localStorage.getItem('daybyday_theme')), pressed: await pressed(),
  }, { ...LIGHT, key: 'light', pressed: ['light'] });
  check('…data byte-for-byte as it was', await p.evaluate(() => localStorage.getItem('daybyday_store')), storeBefore);
  await p.emulateMedia({ colorScheme: 'light' });
  await p.waitForFunction(() => matchMedia('(prefers-color-scheme: light)').matches);
  await p.click('.settings-segment-btn[data-theme="dark"]');
  check('Dark on a light device: dark, remembered', {
    ...(await theme(p)), key: await p.evaluate(() => localStorage.getItem('daybyday_theme')),
  }, { ...DARK, key: 'dark' });
  await closeSettings(p);

  // Before first paint: with the app's own code blocked, only the head
  // script can have set it. Without it a dark choice flashed light first.
  await p.route('**/app.js', (r) => r.abort());
  await p.reload();
  await p.waitForLoadState('domcontentloaded');
  check('set before the app runs (no light flash on load)', await theme(p), DARK);
  await p.unroute('**/app.js');
  await p.reload();
  await booted(p);

  await openSettings(p);
  await p.click('.settings-segment-btn[data-theme="system"]');
  check('System again: follows the device (light now), the key gone', {
    ...(await theme(p)), key: await p.evaluate(() => localStorage.getItem('daybyday_theme')),
  }, { ...LIGHT, key: null });
  await closeSettings(p);
  await ctx.close();
});

// ── Good-spell glow (2026-12-15) ─────────────────────────────────────────
// Why this exists: the glow must breathe (glow in, fade out), not stay lit,
// and Settings → Appearance must turn it off for good, leaving the words.
await runSuite('Appearance: good-spell glow', 8342, async ({ page, check }) => {
  const glow = () => page.evaluate(() => {
    const g = document.querySelector('.spell-glow');
    return {
      shown: !!g && getComputedStyle(g).display !== 'none',
      line: g ? getComputedStyle(g, '::after').animationName : '',
      light: g ? getComputedStyle(g, '::before').animationName : '',
      key: localStorage.getItem('daybyday_spell_glow'),
    };
  });
  check('on by default; the line and its light both breathe', await glow(),
    { shown: true, line: 'spell-pulse', light: 'spell-breathe', key: null });

  await openSettings(page);
  check('Settings → Appearance shows the switch, on', await page.isChecked('#settings-spell-glow-toggle'), true);
  const storeBefore = await page.evaluate(() => localStorage.getItem('daybyday_store'));
  await page.click('label[for="settings-spell-glow-toggle"]');
  check('off: gone at once, remembered, data untouched', { ...(await glow()), data: await page.evaluate(() => localStorage.getItem('daybyday_store')) === storeBefore },
    { shown: false, line: 'spell-pulse', light: 'spell-breathe', key: 'off', data: true });
  await closeSettings(page);
  await page.reload();
  await booted(page);
  check('still off after a reload', (await glow()).shown, false);
  await openSettings(page);
  check('the switch shows it off', await page.isChecked('#settings-spell-glow-toggle'), false);
  await page.click('label[for="settings-spell-glow-toggle"]');
  await closeSettings(page);
  check('back on: shown, the key gone', await glow(), { shown: true, line: 'spell-pulse', light: 'spell-breathe', key: null });
});

// ── Settings: a window with pages (2026-12-15) ───────────────────────────
// Why this exists: Settings became a window of pages (a left panel on a
// computer; a list that opens each page on a phone). Guards: one page at a
// time, the panel marks it, reopening returns to it, Escape closes only the
// top window, and on a phone the list comes first, back returns to it, and
// no page runs off the side of the screen.
await runSuite('Settings: pages', 8343, async ({ page, check }) => {
  const state = () => page.evaluate(() => {
    const m = document.querySelector('.settings-modal');
    if (!m) return { open: false };
    const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const shown = [...m.querySelectorAll('.settings-page')].filter(vis).map((p) => p.dataset.page);
    const current = m.querySelector('.settings-nav-btn[aria-current="page"]');
    const wide = [...m.querySelectorAll('.settings-page, .settings-card')].filter(vis)
      .some((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1);
    return { open: true, list: vis(m.querySelector('.settings-nav-list')), shown, current: current ? current.dataset.page : null, overflow: wide };
  });

  await page.click('#settings-btn');
  check('a computer: opens on General, the panel beside it', await state(),
    { open: true, list: true, shown: ['general'], current: 'general', overflow: false });
  await page.click('.settings-nav-btn[data-page="data"]');
  check('a page from the panel: only it shows, and the panel marks it', await state(),
    { open: true, list: true, shown: ['data'], current: 'data', overflow: false });
  await page.keyboard.press('Escape');
  check('Escape closes it', (await state()).open, false);
  await page.click('#settings-btn');
  check('reopens on the page last looked at', (await state()).shown, ['data']);

  await page.click('.settings-nav-btn[data-page="general"]');
  await page.click('.settings-whats-new');
  await page.waitForSelector('.whats-new-modal');
  await page.keyboard.press('Escape');
  check('Escape over What\'s new closes only What\'s new', {
    notes: await page.evaluate(() => !!document.querySelector('.whats-new-modal')), settings: (await state()).open,
  }, { notes: false, settings: true });
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => [...document.querySelectorAll('#settings-btn, #sidebar-settings-btn')].find((b) => b.offsetParent).click());
  await page.waitForSelector('.settings-modal');
  check('a phone: opens on the list of pages', { ...(await state()), current: null },
    { open: true, list: true, shown: [], current: null, overflow: false });
  for (const pg of ['general', 'appearance', 'data', 'about']) {
    await page.click(`.settings-nav-btn[data-page="${pg}"]`);
    check(`a phone: ${pg} fills the screen, nothing off the side`, await state(),
      { open: true, list: false, shown: [pg], current: pg, overflow: false });
    await page.click(`.settings-page[data-page="${pg}"] .settings-back`);
    check(`a phone: back from ${pg} returns to the list`, (await state()).list, true);
  }
});

// ── Settings → General → Your city (2026-12-16) ──────────────────────────
// Why this exists: the Garden's sun and moon are drawn for this city, so the
// picker must find a city, save it in daybyday_place and keep it across a
// reload; a city in another time zone than the device's must be named as
// set aside (the sky follows the device then: resolvePlace,
// js/core/places.js); Escape in the search must clear the search, not close
// Settings; and none of it may touch the user's data.
await runSuite('Settings: your city', 8345, async ({ page, check }) => {
  const url = page.url().split('#')[0];
  // The device is in Nepal: its zone is what a saved city is checked against.
  const ctx = await newContext(page.context().browser(), { viewport: { width: 1400, height: 1000 }, timezoneId: 'Asia/Kathmandu' });
  const p = await ctx.newPage();
  await markOnboarded(p);
  await p.goto(url);
  await booted(p);
  const open = async () => {
    await p.click('#settings-btn');
    await p.click('.settings-nav-btn[data-page="general"]');
    await p.waitForSelector('#settings-place-input');
  };
  const view = () => p.evaluate(() => {
    const note = document.querySelector('.settings-place-note');
    return {
      current: document.querySelector('.settings-place-current').textContent,
      // What's drawn, not the hidden attribute: .btn's display once beat it.
      clear: getComputedStyle(document.querySelector('.settings-place-clear')).display !== 'none',
      note: note.hidden ? '' : note.textContent,
      key: localStorage.getItem('daybyday_place'),
    };
  });
  const options = () => p.$$eval('.settings-place-option', (els) => els.map((e) => e.dataset.city));

  await open();
  check('no city yet: the device\'s zone, no clear button, no note', await view(),
    { current: 'From your time zone (Kathmandu)', clear: false, note: '', key: null });
  const storeBefore = await p.evaluate(() => localStorage.getItem('daybyday_store'));

  await p.fill('#settings-place-input', 'pokh');
  check('typing lists matching cities', await options(), ['pokhara']);
  await p.keyboard.press('Enter');
  check('Enter picks it: saved, shown, the search cleared, no note (same zone)', {
    ...(await view()), input: await p.inputValue('#settings-place-input'), list: (await options()).length,
  }, { current: 'Pokhara, Nepal', clear: true, note: '', key: 'pokhara', input: '', list: 0 });

  // Arrows move through the results; Enter takes the one marked.
  await p.fill('#settings-place-input', 'san');
  await p.keyboard.press('ArrowDown');
  const second = (await options())[1];
  await p.keyboard.press('Enter');
  check('ArrowDown then Enter picks the second result', (await view()).key, second);

  await p.fill('#settings-place-input', 'chicago');
  await p.dispatchEvent('.settings-place-option[data-city="chicago"]', 'pointerdown');
  check('a city in another zone: saved, with the quiet note that the device\'s zone is used', await view(), {
    current: 'Chicago, United States', clear: true,
    note: 'This device is set to another time zone, so the garden follows it (Kathmandu) for now.', key: 'chicago',
  });

  await p.fill('#settings-place-input', 'zur');
  await p.keyboard.press('Escape');
  check('Escape in the search clears it and leaves Settings open', {
    // Read without waiting: if Escape closed Settings, there's no input to wait for.
    open: !!(await p.$('.settings-modal')), input: await p.evaluate(() => document.querySelector('#settings-place-input')?.value ?? null), list: (await options()).length,
  }, { open: true, input: '', list: 0 });
  await p.keyboard.press('Escape');
  check('…the next Escape closes Settings', !!(await p.$('.settings-modal')), false);

  await p.reload();
  await booted(p);
  await open();
  check('kept across a reload', (await view()).current, 'Chicago, United States');
  await p.click('.settings-place-clear');
  check('Use my time zone: the key gone, the zone shown again', await view(),
    { current: 'From your time zone (Kathmandu)', clear: false, note: '', key: null });
  check('…and the data byte-for-byte as it was', await p.evaluate(() => localStorage.getItem('daybyday_store')), storeBefore);
  await ctx.close();
});
