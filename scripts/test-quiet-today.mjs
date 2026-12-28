// The quieter Today (maintainer, 2026-12-16), computer and phone.
//
// Why this exists: Today lost its extra words (the quote banner, the
// tagline, every card's subtitle, the green encouragement card, the per-task
// "Progress" word), and 5 to Avoid, Journal, Backlog and This week fold to
// one slim row while empty (js/ui/card-fold.js). Guards that:
// - a fresh day shows Top 5, Done today and Progress as cards and the other
//   four as slim rows, each a named button; none of the removed words is back;
// - tapping a slim row opens the card and puts the cursor in its add row on
//   a computer, and opens the + sheet's choice on a phone (no add rows there);
// - adding an item turns that row into a card, wherever it came from;
// - a folded card still drags to a new place (docs/drag-drop.md);
// - Top 5 rows on a computer are one line: name, hours, slider and %, with
//   the hover buttons taking no room;
// - an empty Lessons block is a quiet "+ Lesson";
// - every card folds by hand, Top 5 too (maintainer, 2026-12-28: once opened,
//   nothing could be folded), says what's inside, and stays folded through a
//   reload and through adding; the keyboard never loses its place.
import { runSuite, markOnboarded, newContext, booted, reloadedBy, confirmTaskWindow, addGoal } from './harness.mjs';
import { devices } from 'playwright';

const FOLDING = ['distractions', 'journal', 'backlog', 'week'];

// Every card, in a fixed order: folded or not, and its slim row's name.
const cards = (p) => p.evaluate(() => Object.fromEntries(
  [...document.querySelectorAll('.draggable-card')].map((c) => {
    const slim = c.querySelector('.card-slim-btn');
    return [c.dataset.cardId, c.classList.contains('card-folded')
      ? { slim: slim.textContent.trim(), shown: !!slim.getClientRects().length, expanded: slim.getAttribute('aria-expanded') }
      : 'card'];
  }).sort(([a], [b]) => (a < b ? -1 : 1))));
const folded = (p, id) => p.evaluate((cid) =>
  document.querySelector(`[data-card-id="${cid}"]`).classList.contains('card-folded'), id);
const focused = (p) => p.evaluate(() => document.activeElement.id || document.activeElement.className);

await runSuite('Quiet Today', 8347, async ({ page, check }) => {
  const slim = (name) => ({ slim: name, shown: true, expanded: 'false' });
  const fresh = {
    backlog: slim('Backlog'), distractions: slim('5 to Avoid'), done: 'card', goals: 'card',
    journal: slim('Journal'), summary: 'card', week: slim('This week'),
  };
  check('a fresh day: Top 5, Done today and Progress are cards; the rest slim rows, named buttons', await cards(page), fresh);

  check('fewer words: no banner, tagline, subtitles or encouragement; short titles', await page.evaluate(() => ({
    gone: ['#nudge-banner', '.tagline', '.card-subtitle', '.card-encouragement', '#summary-breakdown', '.done-group-header',
      '.backlog-hidden-note', '.sidebar-section-divider-text', '.sidebar-focus-none', '.sidebar-cat-task-count']
      .filter((sel) => document.querySelector(sel)),
    titles: [...document.querySelectorAll('.draggable-card .card-header h2')].map((h) => h.textContent).sort(),
  })), { gone: [], titles: ['5 to Avoid', 'Backlog', 'Done today', 'Journal', 'Progress', 'This week', 'Top 5'] });

  // ── Tapping a slim row opens its card at the add row ──
  const opens = { distractions: 'distraction-input', journal: 'success-input', backlog: 'backlog-input', week: 'btn btn-ghost week-card-open' };
  for (const id of FOLDING) {
    await page.click(`[data-card-id="${id}"] .card-slim-btn`);
    check(`clicking ${id}'s row opens the card and focuses ${opens[id]}`, [await folded(page, id), await focused(page)], [false, opens[id]]);
  }
  check('the open Journal shows Wins and a quiet "+ Lesson" in place of an empty Lessons block', await page.evaluate(() => ({
    lessons: document.getElementById('lessons-block').hidden,
    plus: !!document.getElementById('open-lessons-btn').getClientRects().length,
  })), { lessons: true, plus: true });
  await page.click('#open-lessons-btn');
  check('"+ Lesson" opens the Lessons block at its field', [await page.evaluate(() =>
    document.getElementById('lessons-block').hidden), await focused(page)], [false, 'failure-input']);

  // ── Adding turns a row into a card, through the dock's + too ──
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  check('after a reload the empty cards are folded again', (await cards(page)).journal, slim('Journal'));
  const viaSheet = async (choice) => {
    await page.click('.sidebar-rail [data-add-sheet]');
    await page.click(`.add-sheet-item--${choice}`);
  };
  await viaSheet('distraction');
  await page.fill('.quick-add-input', 'Scrolling news');
  await confirmTaskWindow(page);
  check('adding a distraction turns 5 to Avoid into a card', await folded(page, 'distractions'), false);
  await viaSheet('win');
  await page.fill('.journal-entry-modal .quick-add-input', 'Started early');
  await page.press('.journal-entry-modal .quick-add-input', 'Enter');
  check('adding a win turns Journal into a card', await folded(page, 'journal'), false);
  await viaSheet('backlog');
  await page.fill('.quick-add-input', 'Plan the trip');
  await confirmTaskWindow(page);
  check('adding a backlog task turns Backlog into a card', await folded(page, 'backlog'), false);
  check('…This week stays a slim row: no hours yet', await folded(page, 'week'), true);
  await page.evaluate(() => document.querySelector('#distractions-list .task-delete').click());
  check('deleting the last distraction folds 5 to Avoid again', await folded(page, 'distractions'), true);

  // ── A folded card still drags (docs/drag-drop.md) ──
  const handle = page.locator('#distractions-section .card-drag-handle');
  await page.hover('#distractions-section');
  const hb = await handle.boundingBox();
  const done = await page.locator('#done-section').boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(hb.x + (done.x + 40 - hb.x) * i / 10, hb.y + (done.y + 10 - hb.y) * i / 10);
  }
  await page.mouse.up();
  check('a slim row drags into the other column like any card, and stays folded', await page.evaluate(() => ({
    left: [...document.querySelectorAll('#col-left > .draggable-card')].map((c) => c.dataset.cardId),
    saved: JSON.parse(localStorage.getItem('daybyday_layout'))['col-left'],
    folded: document.getElementById('distractions-section').classList.contains('card-folded'),
  })), {
    left: ['goals', 'distractions', 'done', 'summary', 'week'],
    saved: ['goals', 'distractions', 'done', 'summary', 'week'],
    folded: true,
  });

  // ── Folding by hand ──
  const row = (p, id) => p.evaluate((cid) => {
    const c = document.querySelector(`[data-card-id="${cid}"]`), b = c.querySelector('.card-slim-btn');
    return c.classList.contains('card-folded') ? [b.getAttribute('aria-label') || b.textContent.trim(), b.querySelector('.card-slim-action use').getAttribute('href').split('#')[1]] : 'card';
  }, id);
  const active = (p) => p.evaluate(() => [document.activeElement.closest('.draggable-card')?.dataset.cardId, document.activeElement.className, document.activeElement.getAttribute('aria-expanded')]);
  const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('daybyday_folded_cards') || '[]').sort());
  // offsetWidth: the card just dropped is still growing back to its size.
  check('every card has a caret to fold it, 44px to tap', await page.evaluate(() => [...document.querySelectorAll('.draggable-card')].map((c) => {
    const b = c.querySelector('.card-fold-btn'), was = c.classList.contains('card-folded');
    c.classList.remove('card-folded');
    const big = b.offsetWidth >= 44 && b.offsetHeight >= 44, inside = b.getBoundingClientRect().right <= c.getBoundingClientRect().right;
    if (was) c.classList.add('card-folded');
    return big && inside && b.getAttribute('aria-label') === `Fold ${c.querySelector('.card-header h2').textContent}` && b.getAttribute('aria-expanded') === 'true';
  })), Array(7).fill(true));
  await page.click('#week-section .card-slim-btn');
  await page.click('#week-section .card-fold-btn');
  check('an empty card opened by hand can be folded again; that isn\'t remembered', [await row(page, 'week'), await stored(page)], [['This week', 'caret-down'], []]);
  await page.locator('#goals-section .card-fold-btn').focus();
  await page.keyboard.press('Enter');
  check('Top 5 folds, from the keyboard, and the focus is on its row', [await row(page, 'goals'), await active(page)], [['Top 5, nothing yet', 'caret-down'], ['goals', 'card-slim-btn', 'false']]);
  await page.keyboard.press('Enter');
  check('…and opens the same way, focus on its caret', [await row(page, 'goals'), await active(page), await stored(page)], ['card', ['goals', 'card-fold-btn', 'true'], []]);
  for (const id of ['goals', 'done', 'summary', 'journal', 'backlog']) await page.click(`[data-card-id="${id}"] .card-fold-btn`);
  const rows = async (p, ...ids) => { const out = []; for (const id of ids) out.push((await row(p, id))[0]); return out; };
  check('folded rows say what is inside', await rows(page, 'goals', 'done', 'summary', 'journal', 'backlog'), ['Top 5, nothing yet', 'Done today, nothing yet', 'Progress, 0%', 'Journal, 1 entry', 'Backlog, 1 waiting']);
  await viaSheet('task');
  await page.fill('.quick-add-input', 'Call the bank');
  await confirmTaskWindow(page);
  await viaSheet('backlog');
  await page.fill('.quick-add-input', 'Fix the bike');
  await confirmTaskWindow(page);
  check('adding leaves them folded; the count follows', await rows(page, 'goals', 'backlog'), ['Top 5, 1 left', 'Backlog, 2 waiting']);
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  check('a reload keeps them folded', await rows(page, 'goals', 'done', 'summary', 'journal', 'backlog'), ['Top 5, 1 left', 'Done today, nothing yet', 'Progress, 0%', 'Journal, 1 entry', 'Backlog, 2 waiting']);

  // Dragged folded, dropped on folded, and the row isn't pressed by a drag.
  const dragTo = async (from, to) => {
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(from.x + (to.x + 60 - from.x) * i / 10, from.y + (to.y + 6 - from.y) * i / 10);
    await page.mouse.up();
  };
  await page.hover('#done-section');
  await dragTo(await page.locator('#done-section .card-drag-handle').boundingBox(), await page.locator('#goals-section').boundingBox());
  check('a card folded by hand drags, and stays folded', [await page.evaluate(() => JSON.parse(localStorage.getItem('daybyday_layout'))['col-left'].slice(0, 2)), await rows(page, 'done')], [['done', 'goals'], ['Done today, nothing yet']]);
  await page.click('#backlog-section .card-slim-btn');
  check('a card with something in it opens to its caret, not its add row', [await row(page, 'backlog'), await active(page)], ['card', ['backlog', 'card-fold-btn', 'true']]);
  await dragTo(await page.locator('#backlog-list .backlog-drag-handle').first().boundingBox(), await page.locator('#goals-section').boundingBox());
  check('a backlog task dropped on a folded Top 5 lands in it', await rows(page, 'goals'), ['Top 5, 2 left']);
  await page.evaluate(() => document.querySelectorAll('#backlog-list .task-delete').forEach((b) => b.click()));

  // The tour points inside Top 5: it runs with every card whole, and gives the folds back.
  await page.click('#settings-btn');
  await reloadedBy(page, () => page.click('.settings-replay-tour'));
  check('the tour finds Top 5 open', await row(page, 'goals'), 'card');
  await reloadedBy(page, () => page.click('.tour-welcome .tour-btn-quiet'));
  check('…and your own folds are back after it', await rows(page, 'goals', 'done'), ['Top 5, 2 left', 'Done today, nothing yet']);
  for (const id of ['goals', 'done', 'summary', 'journal']) await page.click(`[data-card-id="${id}"] .card-slim-btn`);
  check('opened again, nothing is remembered as folded', await stored(page), []);
  await page.evaluate(() => document.querySelectorAll('#goals-list .task-delete').forEach(() => document.querySelector('#goals-list .task-delete').click()));

  // ── One line per Top 5 task ──
  await addGoal(page, 'Write the first chapter');
  await page.mouse.move(0, 0); // nothing hovered
  check('a Top 5 row is one line: name, hours, slider and % side by side; no "Progress" word', await page.evaluate(() => {
    const row = document.querySelector('#goals-list .task-item');
    const r = (sel) => row.querySelector(sel).getBoundingClientRect();
    const mid = (b) => b.top + b.height / 2;
    const [name, hours, slider, pct] = ['.task-name', '.goal-hours-pill', '.progress-slider', '.progress-value'].map(r);
    return {
      oneLine: [hours, slider, pct].every((b) => Math.abs(mid(b) - mid(name)) < 6),
      inOrder: name.right <= hours.left && hours.right <= slider.left && slider.right <= pct.left,
      label: !!row.querySelector('.log-group label'),
    };
  }), { oneLine: true, inOrder: true, label: false });
  // They covered the slider and life area of a short task, but not a long one's.
  await addGoal(page, 'Draft the whole plan for the thesis committee talk next week, and send it round');
  await addGoal(page, 'Run');
  const covered = [];
  for (let i = 0; i < 3; i++) {
    await page.locator('#goals-list .task-name').nth(i).hover();
    await page.waitForFunction((n) => getComputedStyle(document.querySelectorAll('#goals-list .task-row-tools')[n]).opacity === '1', i);
    covered.push(...await page.evaluate((n) => {
      const pill = document.querySelectorAll('#goals-list .task-row-tools')[n].getBoundingClientRect();
      return [...document.querySelectorAll('#goals-list :is(.task-name, .goal-hours-pill, .log-group, .cat-pill)')].filter((el) => {
        const b = el.getBoundingClientRect();
        return b.left < pill.right && b.right > pill.left && b.top < pill.bottom && b.bottom > pill.top;
      }).map((el) => `${n}: ${el.className}`);
    }, i));
  }
  check('…the hover buttons cover nothing in any row, for short names and long', covered, []);
  await page.locator('#goals-list .btn-demote').nth(2).hover(); // from the row up onto its pill
  check('…and can be reached from their row', await page.evaluate(() =>
    [...document.querySelectorAll('#goals-list .task-item')].map((r) => r.matches(':hover'))), [false, false, true]);
  check('…the hover buttons take no room in it', await page.evaluate(() =>
    getComputedStyle(document.querySelector('#goals-list .task-row-tools')).position), 'absolute');

  // ── Phone ─────────────────────────────────────────────
  console.log('  — phone');
  const context = await newContext(page.context().browser(), { ...devices['iPhone 13'], reducedMotion: 'reduce' });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await markOnboarded(p);
  await p.goto(page.url(), { waitUntil: 'networkidle' });
  await booted(p);

  check('phone, fresh day: the same slim rows', await cards(p), fresh);
  check('…an empty Top 5 says where adding lives', await p.evaluate(() => ({
    hint: document.getElementById('goals-empty-hint').getClientRects().length ? document.getElementById('goals-empty-hint').textContent : null,
  })), { hint: 'Tap + to add what matters today' });

  const title = () => p.evaluate(() => document.querySelector('.quick-add-modal .quick-add-title')?.textContent ?? null);
  await p.tap('#distractions-section .card-slim-btn');
  check('tapping 5 to Avoid\'s row opens the + sheet\'s Distraction window', await title(), 'Add to 5 to Avoid');
  await p.tap('.quick-add-modal .cat-modal-close');
  check('…closing it leaves the row folded', await folded(p, 'distractions'), true);
  await p.tap('#backlog-section .card-slim-btn');
  check('tapping Backlog\'s row opens its window', await title(), 'Add to Backlog');
  await p.tap('.quick-add-modal .cat-modal-close');
  await p.tap('#journal-section .card-slim-btn');
  check('tapping Journal\'s row opens the Win window', await title(), 'A win from today');
  await p.fill('.journal-entry-modal .quick-add-input', 'Went for a walk');
  await p.press('.journal-entry-modal .quick-add-input', 'Enter');
  check('…and the win turns Journal into a card, with no "+ Lesson" on a phone', await p.evaluate(() => ({
    folded: document.getElementById('journal-section').classList.contains('card-folded'),
    plus: !!document.getElementById('open-lessons-btn').getClientRects().length,
  })), { folded: false, plus: false });
  await p.tap('#week-section .card-slim-btn');
  check('tapping This week\'s row expands it', await folded(p, 'week'), false);
  await p.tap('#journal-section .card-fold-btn');
  check('a finger folds a card', await row(p, 'journal'), ['Journal, 1 entry', 'caret-down']);
  await p.tap('#journal-section .card-slim-btn');
  check('…and with something in it, its row opens the card, not the + sheet', [await row(p, 'journal'), await p.locator('.quick-add-modal').count()], ['card', 0]);
  await p.tap('#goals-section .card-fold-btn');
  await p.tap('#dock-bar .dock-bar-add');
  await p.tap('.add-sheet-item--task');
  await p.fill('.quick-add-input', 'Water the plants');
  await confirmTaskWindow(p);
  check('a folded Top 5 fed by the dock\'s + stays folded and counts', await row(p, 'goals'), ['Top 5, 1 left', 'caret-down']);
  check('no page errors on the phone', errors, []);
  await context.close();
});
