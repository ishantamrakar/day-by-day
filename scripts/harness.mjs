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

// The regression suites test an EXISTING user. A browser with no Day by Day
// data now gets the first-run tour, running on a sandbox (js/core/onboarding.js),
// and every suite starts from a cleared localStorage. So each page is marked
// onboarded before any of its scripts run, on every navigation, including
// after a suite's own localStorage.clear(). Only test-first-run.mjs skips this.
// It also records the current release notes as seen: the "What's new" card
// (js/ui/whats-new.js) would otherwise shift the page under every suite's
// taps. Only test-whats-new.mjs covers the card.
export async function markOnboarded(pageOrContext) {
  await pageOrContext.addInitScript(({ key, version }) => {
    try {
      if (!localStorage.getItem('daybyday_onboarded')) localStorage.setItem('daybyday_onboarded', '1');
      if (!localStorage.getItem(key)) localStorage.setItem(key, version);
    } catch (e) { /* storage unavailable: nothing to mark */ }
  }, { key: LAST_SEEN_KEY, version: APP_VERSION });
}

// Each test file uses its own port so they can run concurrently later.
export async function withApp(port, fn) {
  const url = `http://localhost:${port}/index.html`;
  const server = spawn('python3', ['-m', 'http.server', String(port)], {
    cwd: process.cwd(),
    stdio: 'ignore',
  });

  let browser;
  const failures = [];
  try {
    await waitForServer(url);
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    await markOnboarded(page);

    // A page error during a data test invalidates whatever it claims to prove.
    page.on('pageerror', (e) => failures.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') failures.push(`console.error: ${m.text()}`);
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    await fn({ page, check: makeCheck(failures) });
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  return failures;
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
export async function runSuite(name, port, fn) {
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

export async function addGoal(page, name) {
  await page.fill('#goal-input', name);
  await page.press('#goal-input', 'Enter');
  await page.waitForTimeout(300);
  // A category picker may open on add — confirm it.
  const confirm = await page.$('.modal button.btn-primary');
  if (confirm) {
    await confirm.click();
    await page.waitForTimeout(250);
  }
}

export async function addBacklogItem(page, name) {
  await page.fill('#backlog-input', name);
  await page.press('#backlog-input', 'Enter');
  await page.waitForTimeout(250);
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
// an optional still `holdMs` (no flick), then touchEnd. `during` runs before
// the finger lifts. Each event carries its own timestamp, so the swipe's
// speed (a flick vs a slow drag) is what we say, not what CDP's round trips
// make it on a loaded machine.
export async function swipe(cdp, p, [x0, y0], [x1, y1], { steps = 8, stepMs = 16, holdMs = 0, during } = {}) {
  const at = (x, y) => [{ x: Math.round(x), y: Math.round(y) }];
  let t = Date.now() / 1000;
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: t });
  await send('touchStart', at(x0, y0));
  for (let k = 1; k <= steps; k++) {
    t += stepMs / 1000;
    await send('touchMove', at(x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps));
    await p.waitForTimeout(stepMs);
  }
  t += (holdMs || 16) / 1000;
  if (holdMs) await p.waitForTimeout(holdMs);
  const seen = during ? await during() : undefined;
  await send('touchEnd', []);
  await p.waitForTimeout(450); // the drawer's 0.3s slide
  return seen;
}
