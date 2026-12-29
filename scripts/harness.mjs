// Shared harness for the regression tests.
//
// Each test file gets a booted app in a headless browser with a clean
// localStorage, plus assertion helpers. The tests guard *data integrity*
// invariants — the ones where a regression silently loses or corrupts a
// user's logged work. UI-level behaviour is deliberately not covered here:
// those breaks are visible and recoverable, and flaky UI tests get ignored.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { APP_VERSION, LAST_SEEN_KEY } from '../js/core/releases.js';
import { HINTS_SEEN_KEY, HINT_IDS } from '../js/core/onboarding.js';

// The regression suites test an EXISTING user. A browser with no Day by Day
// data now gets the first-run tour, running on a sandbox (js/core/onboarding.js),
// and every suite starts from a cleared localStorage. So each page is marked
// onboarded before any of its scripts run, on every navigation, including
// after a suite's own localStorage.clear(). Only test-first-run.mjs skips this.
// It also records the current release notes as seen: the "What's new" card
// (js/ui/whats-new.js) would otherwise shift the page under every suite's
// taps. Only test-whats-new.mjs covers the card.
export async function markOnboarded(pageOrContext) {
  // The one-off tips too (js/ui/hints.js): seen, so none pops up over a
  // test's focus session. Only if absent: test-hints.mjs sets it to [].
  await pageOrContext.addInitScript(({ key, version, hintsKey, hints }) => {
    try {
      if (!localStorage.getItem('daybyday_onboarded')) localStorage.setItem('daybyday_onboarded', '1');
      if (!localStorage.getItem(key)) localStorage.setItem(key, version);
      if (!localStorage.getItem(hintsKey)) localStorage.setItem(hintsKey, JSON.stringify(hints));
    } catch (e) { /* storage unavailable: nothing to mark */ }
  }, { key: LAST_SEEN_KEY, version: APP_VERSION, hintsKey: HINTS_SEEN_KEY, hints: HINT_IDS });
}

// Randomness is pinned in every test page: the app picks a random focus
// quote and background-shape layout, and a test whose outcome depends
// on which one it got is a test that fails one run in five and never locally
// (2026-12: one of the seven quotes overflowed the focus tools). Math.random
// becomes a seeded generator (mulberry32), restarted on every navigation, so
// the same test always sees the same "random" choices. A suite that wants a
// particular choice can reseed: window.__seedRandom(n).
export async function pinRandom(pageOrContext, seed = 1) {
  await pageOrContext.addInitScript((initial) => {
    let a = initial >>> 0;
    const next = () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    Math.random = next;
    window.__seedRandom = (n) => { a = n >>> 0; };
  }, seed);
}

// Today's garden and the drifting background shapes hold still in every suite
// that isn't about them. CI's machines have no graphics chip: both together
// cost a whole core for a page doing nothing (104% against 2%, 2026-12-29), in
// each of the four suites running at once. Runs went from 4 minutes to 7, and
// suites that had nothing to do with either failed for want of time. The garden
// is still laid out and painted once; it's told it is off the screen, which is
// how the app itself rests it. The shapes are off, as in Settings.
// A suite about them says so: runSuite(…, { moving: true }), or 'garden' for
// the garden without the shapes.
let moving = false;
async function restDecoration(context) {
  if (!moving) await context.addInitScript(() => {
    const Real = window.IntersectionObserver;
    window.IntersectionObserver = class extends Real {
      constructor(callback, init) {
        super((entries, self) => callback(entries.map((e) => (e.target.closest('.garden-scene') ? { target: e.target, isIntersecting: false } : e)), self), init);
      }
    };
  });
  await context.addInitScript(() => {
    // Answered, not stored: a single stored key makes a new user look like an
    // existing one, and the tour never comes.
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function getItem(key) {
      return read.call(this, key) ?? (key === 'daybyday_background' ? 'plain' : null);
    };
  });
}

// SLOW_PAGES=1: pictures and unhurried work take a third of a second, as on a
// busy CI machine. Finds a test, or a page, that only works when nothing has
// to be waited for: on a Mac those pass every time (2026-12-29: a plant moved
// on the Garden page, then tapped before the page had redrawn).
async function slowDown(context) {
  await context.addInitScript(() => {
    const later = window.setTimeout, decode = HTMLImageElement.prototype.decode, settle = Promise.allSettled.bind(Promise);
    const wait = (ms) => new Promise((done) => later(done, ms));
    window.setTimeout = (fn, ms, ...rest) => later(fn, ms === undefined ? 350 : ms, ...rest);
    HTMLImageElement.prototype.decode = function slowDecode() { return wait(120).then(() => decode.call(this)); };
    Promise.allSettled = (all) => settle(all).then((r) => wait(300).then(() => r));
  });
}

// Every browser context a suite opens goes through here, so none can forget
// the pinned randomness. Options are Playwright's newContext options.
export async function newContext(browser, options = {}) {
  const context = await browser.newContext(options);
  await pinRandom(context);
  if (moving !== true) await restDecoration(context);
  if (process.env.SLOW_PAGES) await slowDown(context);
  return context;
}

// Noon today, for a fake clock's start: `clock.install()` with no time starts
// at the real now, and a suite that then skips minutes ahead crosses midnight
// when CI happens to run just before it. The app starts a new day, its
// day-start window covers the page and the next tap times out (test-touch on
// CI at 23:55 UTC, 2026-12-10). Noon leaves half a day either way. Node and
// the browser share the machine's time zone, so "today" is the same in both.
export function noonToday() {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d.getTime();
}

// On a Mac the pages are drawn by its graphics chip. Headless Chromium draws on
// the processor otherwise, and Today's garden and soft background then cost a
// whole core for a page doing nothing (105% against 22%, measured 2026-12-28):
// four suites at once had the maintainer's fans at full speed. CI's machines
// have no graphics chip, so they draw as before.
const GPU = process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : [];

// Picks a life area in the "something you did" window: its list opens from a
// pill (js/ui/modals.js openLogDoneModal).
export async function pickArea(page, id) {
  await page.click('.quick-add-area-btn');
  await page.click(`.quick-add-dest-chip[data-cat="${id}"]`);
}

// Each test file uses its own port so they can run concurrently later.
export async function withApp(port, fn) {
  // Parallel worktrees run the suites at once: each sets its own offset (2026-12-10).
  port += Number(process.env.TEST_PORT_OFFSET || 0);
  const url = `http://localhost:${port}/index.html`;
  // A server left over from a killed run would answer for ours, from another
  // folder's code (2026-12-29: a branch "failed" on the next branch's page).
  if (await fetch(url).then(() => true, () => false)) throw new Error(`port ${port} is taken: stop what is on it (lsof -i :${port})`);
  const server = spawn('python3', ['-m', 'http.server', String(port)], {
    cwd: process.cwd(),
    stdio: 'ignore',
  });

  let browser;
  const failures = [];
  try {
    await waitForServer(url);
    browser = await chromium.launch({ args: GPU });
    const context = await newContext(browser, { viewport: { width: 1400, height: 1000 } });
    const page = await context.newPage();
    await markOnboarded(page);

    // A page error during a data test invalidates whatever it claims to prove.
    // Said where it happens: it used to fail a suite with every check ticked
    // and no word of why (CI, 2026-12-29).
    const wentWrong = (what) => { console.log(`  ✗ ${what}`); failures.push(what); };
    page.on('pageerror', (e) => wentWrong(`pageerror: ${e.stack || e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') wentWrong(`console.error: ${m.text()} (${m.location().url})`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await booted(page);

    await fn({ page, check: makeCheck(failures) });
    await hoursAddUp(page, failures);
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  return failures;
}

// After every suite: the hours record still adds up (js/core/ledger.js
// reconcile: area totals and every live item's hours equal the sum of their
// entries). Whatever a suite did to the hours, through any path, an hours
// change that skipped the door (app.js logHours) shows up here as a failure
// of that suite (maintainer's rule, 2026-12-10: no tracked time is lost or
// changed without a record). A page that is closed, or where the app didn't
// boot (another tab holds the lock), has nothing to check.
async function hoursAddUp(page, failures) {
  if (page.isClosed()) return;
  let mismatches;
  try {
    mismatches = await page.evaluate(() => (window.DayByDayApp && window.DayByDayApp.reconcileHours
      ? window.DayByDayApp.reconcileHours() : null));
  } catch (e) { return; } // mid-navigation at the end of a suite: no page to ask
  if (!mismatches) return;
  if (mismatches.length === 0) {
    console.log('  ✓ the hours record adds up');
    return;
  }
  console.log(`  ✗ the hours record does not add up:\n      ${mismatches.map((m) => JSON.stringify(m)).join('\n      ')}`);
  failures.push(`hours record: ${mismatches.length} mismatch(es) — ${JSON.stringify(mismatches)}`);
}

async function waitForServer(url, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error('Static server did not start in time');
}

function makeCheck(failures) {
  return function check(label, actual, expected) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a === e) {
      console.log(`  ✓ ${label}`);
    } else {
      console.log(`  ✗ ${label}\n      expected: ${e}\n      actual:   ${a}`);
      failures.push(`${label} — expected ${e}, got ${a}`);
    }
  };
}

// Standard entry point: run a named suite and exit non-zero on any failure.
export async function runSuite(name, port, fn, options = {}) {
  moving = options.moving || false;
  console.log(`\n${name}`);
  let failures;
  try {
    failures = await withApp(port, fn);
  } catch (err) {
    console.error(`  ✗ suite errored: ${err.message}`);
    process.exitCode = 1;
    return;
  }
  if (failures.length) {
    console.error(`\n❌ ${name}: ${failures.length} failure(s)`);
    process.exitCode = 1;
  } else {
    console.log(`✅ ${name}`);
  }
}

// ── App-specific helpers ──────────────────────────────────────────────
// Driving the app through its own UI (rather than writing localStorage
// directly) is what makes these tests meaningful: they exercise the same
// code paths a user does.

// Enter in a card's add row opens the task window, pre-filled with the
// name (2026-12-10: it used to file the task under General without asking).
// The window opens inside the keydown handler and Add saves and renders
// inside the click handler (js/ui/tasks.js, js/ui/backlog.js), so each step
// is done when its call returns: nothing to wait for. The area stays
// General, the window's default.
export async function addGoal(page, name) {
  await page.fill('#goal-input', name);
  await page.press('#goal-input', 'Enter');
  await confirmTaskWindow(page);
}

export async function addBacklogItem(page, name) {
  await openCard(page, 'backlog');
  await page.fill('#backlog-input', name);
  await page.press('#backlog-input', 'Enter');
  await confirmTaskWindow(page);
}

// An empty 5 to Avoid, Journal, Backlog or This week is folded to its slim
// row (js/ui/card-fold.js), with no add row to type in: a click on the row
// opens it (on a computer). Nothing to do if the card is already open. The
// fold is drawn by the same render that drew the card, so visibility now is
// the answer, not a race.
export async function openCard(page, id) {
  const slim = page.locator(`[data-card-id="${id}"] .card-slim-btn`);
  if (await slim.isVisible()) await slim.click();
}

// Presses the open task window's Add (or Log completed task's "Mark as done").
export async function confirmTaskWindow(page) {
  await page.click('.quick-add-modal .cat-modal-actions .btn-primary, .quick-add-modal .quick-add-actions .btn-primary');
}

export const getGoals = (page) =>
  page.evaluate(() => window.DayByDayApp.getGoals().map((g) => ({
    name: g.name, hours: g.hours || 0, progress: g.progress || 0,
  })));

export const getBacklog = (page) =>
  page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('daybyday_store') || '{}');
    return (s.backlogIds || []).map((id) => s.entities[id]).filter(Boolean).map((e) => ({
      name: e.name, hours: e.hours || 0, progress: e.progress || 0,
    }));
  });

export const getCategoryHours = (page, id) =>
  page.evaluate((cid) => {
    const s = JSON.parse(localStorage.getItem('daybyday_store') || '{}');
    const c = (s.categories || []).find((x) => x.id === cid);
    return c ? c.totalHours || 0 : null;
  }, id);

// A real finger drag. Playwright's touchscreen only taps, so the touch
// sequence goes through CDP: touchStart, `steps` touchMoves `stepMs` apart,
// a still `holdMs`, then touchEnd. `during` runs before
// the finger lifts. Each event carries its own timestamp, so the swipe's
// speed (a flick vs a slow drag) is what we say, not what CDP's round trips
// make it on a loaded machine; nothing here waits in real time.
// It holds still before lifting unless told not to: a flick leaves Chromium
// gliding on, and on Linux the next tap only stops the glide, with no click.
// Left to each call to remember, one was missed and failed CI now and then
// (2026-12-29). Only a check about the flick itself passes `holdMs: 0`.
export async function swipe(cdp, p, [x0, y0], [x1, y1], { steps = 8, stepMs = 16, holdMs = 150, during } = {}) {
  const at = (x, y) => [{ x: Math.round(x), y: Math.round(y) }];
  let t = Date.now() / 1000;
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: t });
  await send('touchStart', at(x0, y0));
  for (let k = 1; k <= steps; k++) {
    t += stepMs / 1000;
    await send('touchMove', at(x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps));
  }
  t += (holdMs || 16) / 1000;
  const seen = during ? await during() : undefined;
  await send('touchEnd', []);
  await settled(p); // the drawer's slide, if motion is on
  return seen;
}

// The app has booted: window.DayByDayApp is set by the boot, which runs to
// the end in one go once the tab lock is claimed (app.js), so from any later
// task its existence means the first render, day modal and tour are up.
export async function booted(p) {
  await p.waitForFunction(() => !!window.DayByDayApp);
}

// Picks `mins` in an open Add time or finished-task window (js/ui/time-picker.js):
// a chip when there is one, else − and + from the nearest.
export async function pickTime(page, mins) {
  await page.evaluate((want) => {
    const chips = [...document.querySelectorAll('.time-picker .time-chip')], of = (c) => (c.textContent.endsWith('h') ? 60 : 1) * parseInt(c.textContent, 10);
    const near = chips.reduce((a, b) => (Math.abs(of(b) - want) < Math.abs(of(a) - want) ? b : a));
    if (near.getAttribute('aria-pressed') !== 'true') near.click();
    const [less, more] = document.querySelectorAll('.time-picker-step');
    for (let at = of(near); at !== want; at += at < want ? 5 : -5) (at < want ? more : less).click();
  }, mins);
}

// From a task's play button (already clicked) into a
// running session, skipping the intention and the check-in. Each screen
// stays clickable while the next one builds (transition() in
// js/ui/focus-mode.js), and both have a .focus-skip-btn, so each is clicked by its
// own text: Playwright waits for that screen's button and for it to be still.
export async function startFocusSession(page) {
  // Each screen slides in: clicked on the way, a press and its release can land
  // either side of the button's edge, and nothing happens (seen once in a full
  // run, 2026-12-26). So wait for it to be there and at rest.
  for (const button of ['.focus-skip-btn:text-is("Skip intention")', '.focus-skip-btn:text-is("Skip")']) {
    await page.waitForSelector(button);
    await settled(page);
    await page.click(button);
  }
  await page.waitForSelector('.focus-ambient-screen .focus-col-right');
}

// Clicks one of a Top 5 row's hover buttons the way a person does: onto the
// row first. Until then the buttons are hidden and let the pointer through to
// the row above (style.css § One line per Top 5 task), so a bare click times out.
export async function clickRowTool(page, tool, row = '#goals-list .task-item') {
  await page.hover(`${row} .task-name`);
  await page.click(`${row} ${tool}`);
}

// Runs `action`, which makes the page reload or navigate (the tour's finish
// and skip, Settings → Replay), and waits for the new page to boot.
export async function reloadedBy(p, action) {
  await Promise.all([p.waitForEvent('load'), action()]);
  await booted(p);
}

// Waits until nothing on the page is moving: no CSS transition or finite
// animation still running (infinite ones, like a looping hint, never end and
// don't count), and the page not scrolling (a touch swipe flings it on with
// momentum after the finger lifts), for three frames running. A state to wait
// for instead of a guessed duration.
//
// The test must be a plain value, never a promise: waitForFunction takes the
// promise itself for "true", so an earlier version (until 2026-12-24) waited
// two frames whatever was moving. It also works while a test's clock is
// paused, because Playwright polls on the browser's own frames.
let settling = 0;
export async function settled(p) {
  await p.waitForFunction((id) => {
    const was = window.__settling?.id === id ? window.__settling : { id, y: null, still: 0 };
    const y = window.scrollY;
    const quiet = was.y === y
      && document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity);
    window.__settling = { id, y, still: quiet ? was.still + 1 : 0 };
    return window.__settling.still >= 3;
  }, ++settling);
}
