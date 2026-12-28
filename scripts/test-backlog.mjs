// Backlog data integrity.
//
// Guards two regressions that actually shipped:
//   1. Newly typed entries vanished from the card the instant they were added
//      (no category -> defaulted to General -> hidden by the focus filter).
//   2. Demote/promote dropped hours and progress, silently resetting a
//      part-done task that was shelved for later.
import { runSuite, addGoal, addBacklogItem, openCard, confirmTaskWindow, getGoals, getBacklog, booted, settled, startFocusSession, noonToday, clickRowTool } from './harness.mjs';
import { describeBackup } from '../js/core/backup.js';

await runSuite('Backlog integrity', 8301, async ({ page, check }) => {
  // ── 1. A newly added entry stays visible, even under a focus filter ──
  await addBacklogItem(page, 'Buy running shoes');
  check('new entry is visible on the card', await visibleRows(page), ['Buy running shoes']);

  // Set a focus that does NOT include General. The entry must survive:
  // General is the backlog's inbox and is never filtered away.
  await page.evaluate(() => { window.DayByDayApp.getState().focusCategoryIds = ['fitness']; });
  await addBacklogItem(page, 'Typed under a focus');
  check('entry added under a non-General focus stays visible',
    await visibleRows(page), ['Buy running shoes', 'Typed under a focus']);

  await page.evaluate(() => { window.DayByDayApp.getState().focusCategoryIds = []; });

  // ── 2. Hours and progress survive Top 5 -> backlog -> Top 5 ──
  await addGoal(page, 'Write the report');
  await page.evaluate(() => {
    const g = window.DayByDayApp.getGoals().find((x) => x.name === 'Write the report');
    g.hours = 2.5; g.progress = 60;
  });
  // Force the save+render path the app itself uses.
  await addBacklogItem(page, '__tmp__');
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#backlog-list .backlog-item')];
    const tmp = rows.find((r) => r.textContent.includes('__tmp__'));
    if (tmp) tmp.querySelector('.task-delete').click();
  });

  // Demote via the real button.
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('#goals-list .task-item')]
      .find((r) => r.textContent.includes('Write the report'));
    row.querySelector('.btn-demote').click();
  });

  const shelved = (await getBacklog(page)).find((b) => b.name === 'Write the report');
  check('demote preserves hours + progress', shelved && { h: shelved.hours, p: shelved.progress },
    { h: 2.5, p: 60 });

  // Reload — proves it persisted through the store, not just in memory.
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  const afterReload = (await getBacklog(page)).find((b) => b.name === 'Write the report');
  check('shelved values survive a reload', afterReload && { h: afterReload.hours, p: afterReload.progress },
    { h: 2.5, p: 60 });

  // Promote back.
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('#backlog-list .backlog-item')]
      .find((r) => r.textContent.includes('Write the report'));
    row.querySelector('.btn-promote').click();
  });
  const restored = (await getGoals(page)).find((g) => g.name === 'Write the report');
  check('promote restores hours + progress', restored && { h: restored.hours, p: restored.progress },
    { h: 2.5, p: 60 });

  // ── 3. Every add path files a new goal under General ──
  // Enter used to save category: null while the + button saved 'general'.
  // Reads treat null as General, but the stored data should be one shape.
  await page.fill('#goal-input', 'Book the dentist');
  await page.press('#goal-input', 'Enter');
  await confirmTaskWindow(page); // Enter opens the task window; its area starts at General
  check('a goal added with Enter is stored under General', await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('daybyday_store') || '{}');
    const e = Object.values(s.entities || {}).find((x) => x.name === 'Book the dentist');
    return e ? e.category : 'missing';
  }), 'general');

  // ── 4. Demoting a goal can be undone, by button or by drag ──
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await booted(page);
  for (const n of ['Alpha', 'Bravo', 'Charlie']) await addGoal(page, n);
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('#goals-list .task-item')].find((r) => r.textContent.includes('Bravo'));
    const sl = row.querySelector('.progress-slider');
    sl.value = '40';
    sl.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const goalNames = async () => (await getGoals(page)).map((g) => g.name);
  const backlogNames = async () => (await getBacklog(page)).map((b) => b.name);
  // Every action here (demote, undo, delete, promote) saves and renders inside
  // its own click or key handler (app.js, js/ui/*.js): done when it returns.
  const undo = () => page.keyboard.press('Control+z');

  await page.evaluate(() => {
    const row = [...document.querySelectorAll('#goals-list .task-item')].find((r) => r.textContent.includes('Bravo'));
    row.querySelector('.btn-demote').click();
  });
  check('demote button moves the goal to the backlog', [await goalNames(), await backlogNames()],
    [['Alpha', 'Charlie'], ['Bravo']]);
  await undo();
  check('undo puts it back in its old place', [await goalNames(), await backlogNames()],
    [['Alpha', 'Bravo', 'Charlie'], []]);
  check('…with its progress', (await getGoals(page)).find((g) => g.name === 'Bravo').progress, 40);

  // Drag Charlie out of Top 5 onto the backlog card. The handle only shows
  // on hover, and hovering a row lifts it and reveals its controls, so the
  // layout changes under the pointer: hover the handle first (Playwright
  // waits until it's stable and hittable), let the page settle, THEN measure
  // where to press. Measuring first pressed the hours pill instead.
  const handle = page.locator('#goals-list .task-item', { hasText: 'Charlie' }).locator('.task-drag-handle');
  await handle.hover();
  await settled(page);
  const hb = await handle.boundingBox();
  const from = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 };
  // The backlog is empty, so its card is folded to its slim row
  // (js/ui/card-fold.js): the drop lands on the row, and must still demote.
  check('the empty backlog is a slim row to drop on', await page.evaluate(() =>
    document.getElementById('backlog-section').classList.contains('card-folded')), true);
  const to = await page.evaluate(() => {
    const r = document.getElementById('backlog-section').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / 20, from.y + ((to.y - from.y) * i) / 20);
  }
  await page.mouse.up();
  check('dragging a goal onto the backlog demotes it', [await goalNames(), await backlogNames()],
    [['Alpha', 'Bravo'], ['Charlie']]);
  await undo();
  check('undo reverses the drag too', [await goalNames(), await backlogNames()],
    [['Alpha', 'Bravo', 'Charlie'], []]);

  // ── 5. If Top 5 is full by the time the add-goal modal is confirmed, the
  // task goes to the backlog (quick-add's rule) instead of vanishing. A user
  // can't fill Top 5 while the modal is open, so the test does it directly.
  await page.fill('#goal-input', 'Renew passport');
  await page.click('#add-goal-btn');
  await page.waitForSelector('.quick-add-input');
  await page.evaluate(() => {
    const goals = window.DayByDayApp.getGoals();
    goals.push({ name: 'Filler 1', hours: 0, progress: 0 }, { name: 'Filler 2', hours: 0, progress: 0 });
  });
  // On the field itself: the modal focuses it on a short timer
  // (js/ui/modals.js), so a bare keyboard Enter could land elsewhere.
  await page.press('.quick-add-input', 'Enter'); // confirms the modal
  check('nothing beyond five goals in Top 5', (await getGoals(page)).filter((g) => g.progress < 100).length, 5);
  check('the task went to the backlog instead', (await backlogNames()).includes('Renew passport'), true);
  check('the add input is cleared', await page.inputValue('#goal-input'), '');
});

function visibleRows(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('#backlog-list .backlog-item .backlog-name')].map((e) => e.textContent));
}

// Finishing a goal (slider to 100) keeps its row on screen for a short
// completion animation before Top 5 re-renders. During that window the row is
// done but still drawn, so anything that maps screen rows to goals must skip
// it, and the delayed re-render must not tear down a drag or an edit.
//
// The window is an app timer (the completion delay in js/ui/tasks.js), so it
// runs on Playwright's fake clock, paused: it stays open until the test moves
// the clock on, and a press is inside it every time. Don't race it in real
// time: on a slow CI runner the press missed it.
await runSuite('Top 5: the moment a goal completes', 8309, async ({ page, check }) => {
  await page.clock.install({ time: noonToday() });
  const reset = async () => {
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await booted(page);
    // Hovering a row moves things (a transition). The fake clock also stops
    // animation frames, so nothing here can wait for one to end: transitions
    // go, and a hover's layout is final at once. The completion animation is
    // a class on the row, still checked below.
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
    for (const n of ['A', 'B', 'C', 'D']) await addGoal(page, `Goal ${n}`);
    // install() alone lets time flow on its own; paused, it moves only when
    // the test says (runFor). Pausing jumps 2s ahead first, so anything the
    // adds started (the background swirl) is over.
    await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 2000);
  };
  const rowSel = (n) => `[...document.querySelectorAll('#goals-list .task-item')].find((r) => r.querySelector('.task-name').textContent === 'Goal ${n}')`;
  const slide = (n, v) => page.evaluate(({ sel, val }) => {
    const s = eval(sel).querySelector('.progress-slider');
    s.value = String(val);
    s.dispatchEvent(new Event('input', { bubbles: true }));
  }, { sel: rowSel(n), val: v });
  const activeOrder = async () =>
    (await getGoals(page)).filter((g) => g.progress < 100).map((g) => g.name.slice(-1)).join('');
  // Returns whether the press landed while a completing row was still drawn.
  // Once the press starts a drag the re-render waits for it, so if a
  // completing row is there right after mouse.down, the press was inside
  // the window.
  const dragDown = async (n, rows) => {
    // Hover the row first, then measure its handle: hovering reveals the
    // row's controls, and a handle measured before that is pressed where the
    // hours pill now sits.
    const row = await page.evaluate((sel) => {
      const r = eval(sel).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, rowSel(n));
    await page.mouse.move(row.x, row.y);
    const b = await page.evaluate((sel) => {
      const row = eval(sel);
      const r = row.querySelector('.task-drag-handle').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: row.getBoundingClientRect().height };
    }, rowSel(n));
    await page.mouse.move(b.x, b.y);
    await page.mouse.down();
    const inWindow = await page.evaluate(() => !!document.querySelector('#goals-list .task-completing'));
    for (let i = 1; i <= 10; i++) await page.mouse.move(b.x, b.y + ((b.h + 10) * rows * i) / 10);
    await page.mouse.up();
    await page.clock.runFor(1000); // well past the window: the delayed re-render
    return inWindow;
  };

  // ── 1. A drag right after a completion moves the row you grabbed ──
  await reset();
  await dragDown('B', 1);
  check('control: B dragged down one slot', await activeOrder(), 'ACBD');
  await reset();
  await slide('A', 100);
  const animated = await page.evaluate((sel) => eval(sel).classList.contains('task-completing'), rowSel('A'));
  const pressedInWindow = await dragDown('B', 1);
  check('completion animation still plays', animated, true);
  check('the drag started inside the completion window', pressedInWindow, true);
  check('inside the window: B (not C) moves down one slot', await activeOrder(), 'CBD');

  // ── 2. A rename started in the window isn't thrown away ──
  await reset();
  await slide('A', 100);
  await page.evaluate((sel) => eval(sel).querySelector('.task-name').click(), rowSel('B'));
  await page.clock.runFor(600); // well past the completion delay
  check('the editor is still open after the delay', await page.evaluate(() =>
    !!document.querySelector('#goals-list .inline-edit-input')), true);
  await page.evaluate(() => { // caret to the end (End doesn't do this on macOS)
    const i = document.querySelector('#goals-list .inline-edit-input');
    i.setSelectionRange(i.value.length, i.value.length);
  });
  await page.keyboard.type(' renamed');
  await page.keyboard.press('Enter');
  await page.clock.runFor(600);
  check('the rename is saved', (await getGoals(page)).map((g) => g.name).includes('Goal B renamed'), true);
  check('the completed goal still leaves Top 5 afterwards', await page.evaluate(() =>
    [...document.querySelectorAll('#goals-list .task-name')].map((e) => e.textContent).includes('Goal A')), false);
});

// Why this exists: every row was taken to be as tall as the one you hold, so a
// three-line task ran out of list before it reached the top (2026-12-28).
await runSuite('Dragging tasks of different heights', 8396, async ({ page, check }) => {
  const long = 'Write the whole second chapter of the long report, then read it through once more';
  for (const n of ['One', 'Two', long, 'Four']) await addGoal(page, n);
  await settled(page);
  const order = async () => (await getGoals(page)).map((g) => (long.startsWith(g.name) ? 'LONG' : g.name)).join(' ');
  const row = (name) => page.locator('#goals-list .task-item', { hasText: name.slice(0, 30) });
  const tall = (await row(long).boundingBox()).height / (await row('One').boundingBox()).height;
  check('the long task is much taller than the others', tall > 1.6, true);
  // Held at the handle, until it lies against that end of the list.
  const dragTo = async (name, end) => {
    await row(name).locator('.task-drag-handle').hover();
    await settled(page);
    const h = await row(name).locator('.task-drag-handle').boundingBox(), r = await row(name).boundingBox(), list = await page.locator('#goals-list').boundingBox();
    const x = h.x + h.width / 2, y = h.y + h.height / 2, to = y + (end === 'top' ? list.y - r.y : list.y + list.height - r.y - r.height);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, to, { steps: 12 });
    await page.mouse.up();
    await settled(page);
  };
  await dragTo(long, 'top');
  check('it goes to the top', await order(), 'LONG One Two Four');
  await dragTo(long, 'bottom');
  check('…and to the bottom', await order(), 'One Two Four LONG');
  await dragTo('Four', 'bottom');
  check('a short one goes below it', await order(), 'One Two LONG Four');
  await dragTo('Four', 'top');
  check('…and above everything', await order(), 'Four One Two LONG');
});

await runSuite('Small UI rules', 8310, async ({ page, check }) => {
  // ── Counts read right ──
  check('the backup summary says "1 task", not "1 tasks"', describeBackup({ keys: {
    daybyday_store: JSON.stringify({ entities: { a: {} }, sessions: [{}], categories: [{}] }),
  } }), '1 task · 1 focus session · 1 life area');

  // ── An edit that changes nothing writes nothing ──
  await addGoal(page, 'Keep this name');
  const writesDuring = async (fn) => {
    await page.evaluate(() => {
      window.__writes = 0;
      if (!window.__origSetItem) {
        window.__origSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) { window.__writes++; return window.__origSetItem.call(this, k, v); };
      }
    });
    await fn(); // saves happen inside the key handlers: nothing pending after
    return page.evaluate(() => window.__writes);
  };
  const openEditor = () => page.evaluate(() => {
    [...document.querySelectorAll('#goals-list .task-name')].find((e) => e.textContent === 'Keep this name').click();
  });
  check('Escape after typing saves nothing', await writesDuring(async () => {
    await openEditor();
    await page.keyboard.type('Something else');
    await page.keyboard.press('Escape');
  }), 0);
  check('Enter with the name unchanged saves nothing', await writesDuring(async () => {
    await openEditor();
    await page.keyboard.press('Enter');
  }), 0);
  check('the name is unchanged', (await getGoals(page)).some((g) => g.name === 'Keep this name'), true);
  check('a real rename still saves', await writesDuring(async () => {
    await openEditor();
    await page.keyboard.type('New name');
    await page.keyboard.press('Enter');
  }) > 0, true);
  check('…and sticks', (await getGoals(page)).some((g) => g.name === 'New name'), true);
});

// Adding to the backlog through the task modal: from the backlog card's +,
// and from focus mode, so a task remembered mid-session can be parked
// without leaving the session.
await runSuite('Adding to the backlog', 8311, async ({ page, check }) => {
  const modalTitle = () => page.evaluate(() => {
    const t = document.querySelector('.quick-add-modal-overlay .quick-add-title');
    return t ? t.textContent : null;
  });
  const stored = (name) => page.evaluate((n) => {
    const s = JSON.parse(localStorage.getItem('daybyday_store') || '{}');
    const e = (s.backlogIds || []).map((id) => s.entities[id]).find((x) => x && x.name === n);
    return e ? { category: e.category, repeatable: !!e.repeatable } : null;
  }, name);
  const pickSecondArea = () => page.evaluate(() => {
    const chips = [...document.querySelectorAll('.task-modal-cat-chip:not(.task-modal-cat-new)')];
    const chip = chips.find((c) => !c.classList.contains('selected'));
    chip.click();
    return chips.indexOf(chip);
  });
  const areaIds = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('daybyday_store') || '{}').categories.filter((c) => !c.archived && !c.deleted).map((c) => c.id));

  const modalOpen = () => page.waitForSelector('.quick-add-modal-overlay .quick-add-title');

  // ── 1. The backlog card's + opens the modal ──
  await openCard(page, 'backlog');
  await page.click('#add-backlog-btn');
  await modalOpen();
  check('+ with nothing typed opens the modal, titled for the backlog', await modalTitle(), 'Add to Backlog');
  await page.fill('.quick-add-input', 'Fix the bike light');
  const chipIndex = await pickSecondArea();
  await page.press('.quick-add-input', 'Enter');
  check('the task lands in the backlog with the chosen area',
    (await stored('Fix the bike light')).category, (await areaIds())[chipIndex]);
  check('nothing was added to Top 5', (await getGoals(page)).length, 0);

  // ── 2. Typed text carries into the modal ──
  await page.fill('#backlog-input', 'Call the plumber');
  await page.click('#add-backlog-btn');
  await modalOpen();
  check('typed text is pre-filled', await page.inputValue('.quick-add-input'), 'Call the plumber');
  await page.press('.quick-add-input', 'Enter');
  check('…saved to the backlog', (await stored('Call the plumber')) !== null, true);
  check('…and the backlog input is cleared', await page.inputValue('#backlog-input'), '');

  // ── 3. Enter in the backlog input asks for the life area too ──
  // Why (2026-12-10): Enter used to file the task under General without
  // asking, and the time logged on it went to the wrong area.
  await page.fill('#backlog-input', 'Water the plants');
  await page.press('#backlog-input', 'Enter');
  check('Enter opens the backlog window, pre-filled, nothing saved yet',
    [await modalTitle(), await page.inputValue('.quick-add-input'), await stored('Water the plants')],
    ['Add to Backlog', 'Water the plants', null]);
  const enterChip = await pickSecondArea();
  await confirmTaskWindow(page);
  check('…and saves it with the area chosen there',
    (await stored('Water the plants')).category, (await areaIds())[enterChip]);
  check('…clearing the card\'s input', await page.inputValue('#backlog-input'), '');

  // ── 4. From focus mode, without leaving the session ──
  await addGoal(page, 'Deep work');
  await clickRowTool(page, '.task-focus-btn');
  await startFocusSession(page);
  check('a backlog card sits under Focus tools',
    await page.evaluate(() => !!document.querySelector('.focus-col-right .focus-park-card')), true);
  // The cards animate in: wait until they have settled side by side (a
  // state, not a duration), then measure. The quote is random in the app, so
  // the fit is checked with each of the seven in turn, not whichever one this
  // run happened to draw (quotes that wrap to three lines once overflowed).
  await page.waitForFunction(() => {
    const [a, b] = [...document.querySelectorAll('.focus-tool-pair .focus-tool-card')].map((e) => e.getBoundingClientRect());
    return !!a && !!b && Math.abs(a.top - b.top) < 1 && b.left > a.right
      && document.getAnimations().every((an) => an.playState !== 'running' || an.effect?.getTiming().iterations === Infinity);
  });
  check('breathing and grounding sit side by side, and the tools fit without scrolling, whatever the quote',
    await page.evaluate(async () => {
      const { FOCUS_WISDOM } = await import('/js/ui/focus-mode.js');
      const text = document.querySelector('.focus-wisdom-card .focus-tool-text');
      const col = document.querySelector('.focus-col-right');
      const shown = text.textContent;
      const overflowing = FOCUS_WISDOM.filter((q) => {
        text.textContent = q;
        return col.scrollHeight > col.clientHeight + 1;
      });
      text.textContent = shown;
      return { quotes: FOCUS_WISDOM.length, overflowing };
    }), { quotes: 7, overflowing: [] });
  await page.click('.focus-park-card .focus-tool-btn');
  await modalOpen();
  check('it opens the same modal, titled for the backlog', await modalTitle(), 'Add to Backlog');
  check('…dressed for focus mode: dark, in the session colour', await page.evaluate(() => {
    const m = document.querySelector('.quick-add-modal');
    const overlay = document.querySelector('body > .focus-fullscreen-overlay');
    const session = getComputedStyle(overlay).getPropertyValue('--focus-cat-color-rgb').replace(/\s/g, '');
    const accent = m.style.getPropertyValue('--modal-accent').replace(/\s/g, '');
    const [r, g, b] = getComputedStyle(m).backgroundColor.match(/[\d.]+/g).map(Number);
    return { dark: m.classList.contains('task-modal--dark') && (r + g + b) / 3 < 90, accent: accent === `rgb(${session})` };
  }), { dark: true, accent: true });
  await page.fill('.quick-add-input', 'Email Sam about the trip');
  await page.press('.quick-add-input', 'Enter');
  check('the task is in the backlog', (await stored('Email Sam about the trip')) !== null, true);
  check('the session is still running',
    await page.evaluate(() => !!document.querySelector('body > .focus-fullscreen-overlay .focus-col-right')), true);
  check('the card confirms it quietly', await page.evaluate(() =>
    document.querySelector('.focus-park-card').textContent.includes('Email Sam about the trip')), true);

  // ── 5. Session notes: write as much as you like ──
  const longNote = 'A thought that keeps unfolding as I write it down. '.repeat(40);
  await page.fill('.focus-notes-input', longNote); // grows on its input event
  check('the note box has no length limit', await page.evaluate(() =>
    document.querySelector('.focus-notes-input').maxLength), -1);
  check('the note box grows with the text instead of hiding it', await page.evaluate(() => {
    const t = document.querySelector('.focus-notes-input');
    return t.clientHeight > 150;
  }), true);
  await page.press('.focus-notes-input', 'Enter');
  for (let i = 1; i <= 25; i++) {
    await page.fill('.focus-notes-input', `Note ${i}`);
    await page.press('.focus-notes-input', 'Enter');
  }
  check('the box shrinks back once the note is saved', await page.evaluate(() =>
    document.querySelector('.focus-notes-input').clientHeight < 150), true);
  check('every note is kept, the long one in full', await page.evaluate((n) => {
    const items = [...document.querySelectorAll('.focus-note-item')];
    return items.length === 26 && items[0].textContent.includes(n.trim());
  }, longNote), true);
  check('with many notes, the first ones can still be scrolled to', await page.evaluate(() => {
    const col = document.querySelector('.focus-col-left');
    col.scrollTop = 0;
    const title = col.querySelector('.focus-col-title');
    return title.getBoundingClientRect().top >= col.getBoundingClientRect().top - 1;
  }), true);

  // ── 6. Outside focus mode the modal keeps its usual light look ──
  await page.click('.focus-ambient-close');
  await page.click('.focus-quiet-btn:text-is("Discard this session")');
  await page.click('.focus-quiet-btn:text-is("Discard")');
  await page.click('#add-backlog-btn'); // waits until nothing covers it
  await modalOpen();
  check('the backlog + modal is the plain light one', await page.evaluate(() =>
    document.querySelector('.quick-add-modal').classList.contains('task-modal--dark')), false);
  await page.keyboard.press('Escape');
});
