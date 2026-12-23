// "What's new": after an update, an existing user sees the new release
// notes once, as a card in the page; Settings → What's new lists them all.
//
// Why this exists (2026-12): the notes (js/core/releases.js) are the only
// way someone with the app on their home screen learns what changed. The
// card must show exactly once per release, never to a new visitor (they get
// the tour), never as a second dialog over the morning day modal, and never
// touch the user's data.
//
// These pages are NOT marked onboarded by the harness (markOnboarded would
// record the notes as seen on every load, hiding the card under test), so
// each context sets up its own storage.
import { runSuite, newContext, booted } from './harness.mjs';
import { devices } from 'playwright';
import { RELEASES, APP_VERSION, compareVersions, unseenReleases } from '../js/core/releases.js';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const yesterday = () => {
  const d = new Date(Date.now() - 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// An existing user: onboarded, a day with a task, and (optionally) a
// last-seen version. `date` picks today (no day modal) or yesterday.
async function existingUser(p, { lastSeen = null, date = today() } = {}) {
  await p.evaluate(({ lastSeen, date }) => {
    localStorage.clear();
    localStorage.setItem('daybyday_onboarded', '1');
    if (lastSeen) localStorage.setItem('daybyday_last_seen_version', lastSeen);
    localStorage.setItem('daybyday_data', JSON.stringify({
      date, goals: [{ name: 'My own task', hours: 1, progress: 40, category: 'career' }],
      distractions: [], successes: [], failures: [], quickDone: [], focusSessions: [],
    }));
  }, { lastSeen, date });
  await p.reload({ waitUntil: 'networkidle' });
  await booted(p);
}
const card = (p) => p.$('#whats-new-card');
const lastSeen = (p) => p.evaluate(() => localStorage.getItem('daybyday_last_seen_version'));

await runSuite("What's new: notes after an update", 8320, async ({ page, check }) => {
  console.log('  — the rules (js/core/releases.js)');
  check('versions compare by number, not text (0.10.0 > 0.9.0)', compareVersions('0.10.0', '0.9.0') > 0, true);
  check('equal versions compare equal', compareVersions('1.2.3', '1.2.3'), 0);
  const fake = [{ version: '0.12.0' }, { version: '0.11.0' }, { version: '0.10.0' }];
  check('after a long break: every release since the last one seen', unseenReleases('0.10.0', fake).map((r) => r.version), ['0.12.0', '0.11.0']);
  check('no record yet: only the latest, not the whole history', unseenReleases(null, fake).map((r) => r.version), ['0.12.0']);
  check('up to date: nothing', unseenReleases('0.12.0', fake), []);

  const url = page.url();
  const browser = page.context().browser();
  const ctx = await newContext(browser, { viewport: { width: 1400, height: 1000 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url, { waitUntil: 'networkidle' });

  console.log('  — an existing user after an update');
  await existingUser(p);
  const shown = await p.evaluate(() => {
    const c = document.querySelector('#whats-new-card');
    return c && {
      meta: c.querySelector('.whats-new-meta').textContent,
      items: c.querySelectorAll('.whats-new-list li').length,
      aboveTheDay: c.previousElementSibling?.id === 'header' && !!(c.compareDocumentPosition(document.getElementById('today-view')) & Node.DOCUMENT_POSITION_FOLLOWING),
    };
  });
  check('a user from before notes existed sees the latest notes', shown && {
    version: shown.meta.startsWith(`Version ${APP_VERSION} · `), items: shown.items, aboveTheDay: shown.aboveTheDay,
  }, { version: true, items: RELEASES[0].items.length, aboveTheDay: true });
  const storeBefore = await p.evaluate(() => localStorage.getItem('daybyday_store'));
  check('showing the card writes nothing', await lastSeen(p), null);

  await p.click('#whats-new-card .whats-new-ok');
  check('"Got it" closes it and records this version as seen', { card: !!(await card(p)), seen: await lastSeen(p) }, { card: false, seen: APP_VERSION });
  check('…and leaves their data byte-for-byte as it was', await p.evaluate(() => localStorage.getItem('daybyday_store')), storeBefore);
  await p.reload({ waitUntil: 'networkidle' });
  await booted(p);
  check('it doesn\'t come back on the next visit', !!(await card(p)), false);

  await existingUser(p, { lastSeen: '0.0.1' });
  check('someone on an older version sees it', !!(await card(p)), true);
  await existingUser(p, { lastSeen: APP_VERSION });
  check('someone up to date doesn\'t', !!(await card(p)), false);
  await existingUser(p, { lastSeen: '99.0.0' });
  check('nor does a browser that has seen a newer version', !!(await card(p)), false);

  console.log('  — next to the morning day modal');
  await existingUser(p, { date: yesterday() });
  check('it sits in the page under the day modal, not as a second dialog', await p.evaluate(() => ({
    dayModal: !!document.querySelector('.day-modal'),
    dialogs: document.querySelectorAll('body > .modal-overlay').length,
    card: !!document.querySelector('#main-content #whats-new-card'),
  })), { dayModal: true, dialogs: 1, card: true });

  console.log('  — Settings → What\'s new');
  await existingUser(p, { lastSeen: APP_VERSION });
  await p.click('#settings-btn');
  await p.click('.settings-whats-new');
  check('lists every release, newest first', await p.evaluate(() =>
    [...document.querySelectorAll('.whats-new-modal .whats-new-release .cat-modal-label')].map((l) => l.textContent.split(' · ')[0])),
  RELEASES.map((r) => `Version ${r.version}`));
  await p.keyboard.press('Escape');
  check('Escape closes it, back to Settings', await p.evaluate(() => ({
    notes: !!document.querySelector('.whats-new-modal'), settings: !!document.querySelector('.settings-modal'),
  })), { notes: false, settings: true });
  check('opening the list doesn\'t change what\'s been seen', await lastSeen(p), APP_VERSION);
  check('no page errors', errors, []);
  await ctx.close();

  console.log('  — on a phone');
  const phone = await newContext(browser, { ...devices['iPhone 13'] });
  const q = await phone.newPage();
  await q.goto(url, { waitUntil: 'networkidle' });
  await existingUser(q);
  check('the card fits the screen (nothing runs off the side)', await q.evaluate(() => ({
    card: !!document.querySelector('#whats-new-card'),
    fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  })), { card: true, fits: true });
  await q.tap('#whats-new-card .whats-new-ok');
  check('"Got it" works by touch', { card: !!(await card(q)), seen: await lastSeen(q) }, { card: false, seen: APP_VERSION });
  await phone.close();
});
