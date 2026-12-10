// One-off tips (js/ui/hints.js).
//
// Why this exists (2026-12-10): the tour ends promising "more tips will appear
// as you go". Each tip covers a screen the tour can't open (a running focus
// session, its wrap-up), must show exactly once, and must look like a tip, not
// a second tour (no "Skip tour", no progress bar). Every other suite marks the
// tips seen (harness.mjs markOnboarded); this one starts with none seen.
import { runSuite, addGoal, booted, settled, startFocusSession } from './harness.mjs';
import { HINTS_SEEN_KEY } from '../js/core/onboarding.js';

const seen = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), HINTS_SEEN_KEY);
const cardTitle = (p) => p.evaluate(() => document.querySelector('.tour-card-title')?.textContent || null);
const looksLikeATip = (p) => p.evaluate(() => {
  const shown = (sel) => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && !e.hidden; };
  return { skip: shown('.tour-skip'), progress: shown('.tour-card-count'), button: document.querySelector('.tour-next')?.textContent };
});
const gotIt = async (p) => {
  await p.click('.tour-next');
  await p.waitForSelector('.tour-layer', { state: 'detached' });
};
// The tip is asked for once the screen is on the page, a frame or two later:
// settled() waits out those frames, so "no tip" is a real answer.
const noTip = async (p) => { await settled(p); return !(await p.$('.tour-layer')); };

await runSuite('Tips: once each, the first time', 8322, async ({ page, check }) => {
  await page.evaluate((k) => localStorage.setItem(k, '[]'), HINTS_SEEN_KEY);
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  check('nothing on an ordinary page', await noTip(page), true);

  await addGoal(page, 'Write the essay');
  await page.click('#goals-list .task-focus-btn');
  await startFocusSession(page);
  await page.waitForSelector('.tour-card-title:text-is("Your focus session")');
  check('first session: a tip about the session', await cardTitle(page), 'Your focus session');
  check('…that looks like a tip, not a tour', await looksLikeATip(page), { skip: false, progress: false, button: 'Got it' });
  check('…recorded as seen once shown (a reload won\'t repeat it)', await seen(page), ['focus-session']);
  await gotIt(page);

  await page.click('.focus-done-btn');
  await page.waitForSelector('.tour-card-title:text-is("How focused were you?")');
  check('first wrap-up: a tip on the focus slider', await page.evaluate(() =>
    !!document.querySelector('.tour-target')?.matches('.focus-pct-section')), true);
  await gotIt(page);
  check('both recorded', await seen(page), ['focus-session', 'focus-wrapup']);

  await page.click('.focus-exit-actions .focus-entry-start');
  await page.waitForSelector('body > .focus-fullscreen-overlay', { state: 'detached' });
  await page.click('#goals-list .task-focus-btn');
  await startFocusSession(page);
  check('second session: no tip', await noTip(page), true);
  await page.click('.focus-done-btn');
  await page.waitForSelector('.focus-pct-section');
  check('second wrap-up: no tip', await noTip(page), true);
});
