// UI: the first-run tour's content — what each step points at and says.
//
// The engine (js/ui/tour.js) is generic; this file is Day by Day's tour. The
// example data it runs on is js/core/onboarding.js.
//
// Phone and desktop (2026-12): where the UI differs, there's one step per
// device, each skipping itself on the other (`touchOnly` / `pointerOnly`).
// A phone has the ⋯ menu and the dock bar along the bottom (its Areas
// opens the sidebar); a desktop has hover buttons on each task (the round
// one is Focus / Add time) and the dock on the left rail, with the sidebar
// toggle under it. Step text says "tap" and becomes "click" on a
// desktop (see `forDevice`).
//
// ctx: {
//   getGoals(),            live Top 5 goals
//   addExampleGoals(),     fills Top 5 with examples (after the user's own)
//   addExampleDistractions(), fills 5 to Avoid with examples
//   closeSidebar(),        folds the sidebar away (desktop sidebar step)
//   finish(),              marks onboarded in real storage and reloads
// }

import { showWelcome, runSteps, showFinish } from './tour.js';
import { GROWTH_STAGES } from '../core/growth.js';

const $ = sel => document.querySelector(sel);
const allOf = sel => [...document.querySelectorAll(sel)];

export const WELCOME = [
  {
    title: 'Welcome to Day by Day',
    text: 'You will never get everything done. Nobody does. That isn\'t a failure; it\'s the deal every finite life comes with.',
  },
  {
    title: 'Choose what matters',
    text: 'So pick a few things that matter today and give them your time. Imperfect progress beats a perfect plan.',
  },
  {
    title: 'One day at a time',
    text: 'Day by Day helps you choose, begin, and let the rest wait. Let\'s walk through a day, with example tasks to play with.',
  },
];

// Small lookups the steps share. Each returns the live element (or null), so
// a step keeps pointing at the right thing as the app re-renders.
const inTop5 = sel => $(`#goals-section ${sel}`);
const taskWindow = () => {
  const m = $('.quick-add-modal');
  // The Top 5 task window, not the other quick-add window it shares a class with.
  return m && m.querySelector('.task-modal-cat-section') ? m : null;
};
const inTaskWindow = sel => { const m = taskWindow(); return m && m.querySelector(sel); };
const sidebarOpen = () => !!$('#main-content.sidebar-open');
// The interaction question, same as the app's CSS: (hover: none) is touch.
const touchUI = () => window.matchMedia('(hover: none)').matches;
const touchOnly = () => !touchUI();     // as a `skip`: pass on desktop
const pointerOnly = () => touchUI();    // as a `skip`: pass on touch
const firstVisible = (...sels) => sels.map(s => $(s)).find(e => e && e.getClientRects().length) || null;
// "Tap" on a phone, "Click" with a mouse.
const forDevice = text => () => {
  const t = typeof text === 'function' ? text() : text;
  return touchUI() ? t : t.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click');
};
// If the phone drawer closes mid-way (a rotation, say), go back to "open it".
// On desktop the sidebar is always open, so this never fires there.
const drawerClosed = { when: () => !sidebarOpen(), to: 'sidebar' };
const focusCard = () => $('#life-sidebar .sidebar-cat-focused');
const inFocusCard = sel => { const c = focusCard(); return c && c.querySelector(sel); };
// A sidebar bar plus the caption line right under it.
const withCaption = bar => (bar ? [bar, bar.nextElementSibling].filter(Boolean) : null);
// The backlog task the tour brings into Top 5. General, so today's focus
// areas never hide it (isBacklogItemVisible); seeded by mockSeed() in
// js/core/onboarding.js. Falls back to the first backlog row.
const PROMOTE_NAME = 'Plan the weekend';
const rowNamed = (rows, nameSel) => allOf(rows).find(r => {
  const n = r.querySelector(nameSel);
  return n && n.textContent.trim() === PROMOTE_NAME;
});
const promoteRow = () => rowNamed('#backlog-list .backlog-item', '.backlog-name') || $('#backlog-list .backlog-item');
const inPromoteRow = sel => { const r = promoteRow(); return r && r.querySelector(sel); };
const sheetAction = label => [...document.querySelectorAll('.row-menu-sheet .row-menu-action')]
  .find(b => b.textContent.trim() === label && !b.disabled) || null;

function steps(ctx) {
  let goalsBefore = 0;
  let areaBefore = null;
  let hoursBefore = 0;
  let firstBefore = null;
  // Examples arrive with some time logged, so "logged time" means more than
  // there was when the step began.
  const totalHours = () => ctx.getGoals().reduce((t, g) => t + (g.hours || 0), 0);
  const added = () => ctx.getGoals().length > goalsBefore;
  // While the task window is up: closing it without adding goes back to the +.
  const backToPlus = { when: () => !taskWindow() && !added(), to: 'plus' };
  const selectedArea = () => {
    const c = inTaskWindow('.task-modal-cat-chip.selected');
    return c ? c.textContent : null;
  };

  return [
    // ── The day modal ────────────────────────────────────
    {
      title: 'Once a day',
      target: '.day-modal-focus-section',
      text: 'Each morning starts here. Pick up to 3 life areas to focus on today; the rest can rest. Tap to change them.',
      next: 'Next',
    },
    {
      title: 'A rough intention',
      target: () => $('.day-modal .intention-fields:not(.hidden)'),
      text: 'Roughly how much time would you like to give each area? Tap + or −. It\'s optional, and nothing nags you if you fall short.',
      next: 'Next',
    },
    {
      title: 'Start the day',
      target: () => $('.day-modal-actions .btn-primary'),
      text: 'Yesterday\'s unfinished tasks come along if they\'re in today\'s areas; the rest wait in your backlog.',
      advance: () => !$('.day-modal'),
    },

    // ── Top 5: the card, then adding a task, field by field ──
    {
      title: 'Your Top 5',
      target: '#goals-section',
      text: 'Five things at most: the ones that matter today. Not everything you could do; what you will actually give time to.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      id: 'plus',
      title: 'Add a task',
      // Desktop: the card's own +. Phone: the dock's + (the card has no add
      // row there), then Task in its sheet, the next step.
      target: () => firstVisible('#add-goal-btn', '#dock-bar .dock-bar-add'),
      text: 'Tap + to add one of your own.',
      onEnter: () => { goalsBefore = ctx.getGoals().length; },
      advance: () => !!taskWindow() || added() || !!$('.add-sheet'),
    },
    {
      title: 'Choose Task',
      target: '.add-sheet-item--task',
      text: 'Tap Task: one thing for today\'s Top 5.',
      // Passed when the card's + opened the task window directly.
      skip: () => !!taskWindow() || added(),
      advance: () => !!taskWindow() || added(),
      back: { when: () => !$('.add-sheet') && !taskWindow() && !added(), to: 'plus' },
    },
    {
      title: 'Name it',
      target: () => inTaskWindow('.quick-add-input'),
      text: 'Tap here and name one thing that matters today.',
      // Moves on once there's a name and the keyboard is put away.
      advance: () => {
        const input = inTaskWindow('.quick-add-input');
        return !!input && !!input.value.trim() && document.activeElement !== input;
      },
      next: 'Next',
      skip: added, back: backToPlus,
    },
    {
      title: 'Its life area',
      target: () => inTaskWindow('.task-modal-cat-section'),
      text: 'Which part of your life is it for? Time you log adds up there.',
      onEnter: () => { areaBefore = selectedArea(); },
      advance: () => selectedArea() !== areaBefore,
      next: 'Next',
      skip: added, back: backToPlus,
    },
    {
      title: 'Repeatable',
      target: () => inTaskWindow('.quick-add-repeat-row'),
      text: 'For daily habits, like a walk or reading: it comes back each day, even once done. Leave it off for one-offs.',
      next: 'Next',
      skip: added, back: backToPlus,
    },
    {
      title: 'Add it',
      target: () => inTaskWindow('.cat-modal-actions .btn-primary'),
      text: 'That\'s it. Add it to today.',
      advance: added,
      back: backToPlus,
      onExit: () => ctx.addExampleGoals(),
    },

    // ── Working the list ─────────────────────────────────
    // Each step asks for exactly one tap; the engine blocks every other one,
    // so nobody wanders into Focus mid-tour by accident.
    {
      title: 'A few examples',
      target: () => inTop5('.task-list') || $('#goals-section'),
      text: 'We added a few examples to play with. Top to bottom is your plan for the day; it can change as the day does.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      id: 'menu',
      title: 'More options',
      target: () => inTop5('.row-menu-btn'),
      text: 'Each task has a ⋯ menu. Tap it.',
      advance: () => !!$('.row-menu-sheet'),
      skip: touchOnly,
    },
    {
      title: 'Plans change',
      target: () => sheetAction('Move down'),
      text: 'From here you can reorder, send a task to the backlog, or delete it (with undo). Try it: tap Move down.',
      advance: () => !$('.row-menu-sheet'),
      skip: touchOnly,
    },
    {
      title: 'Plans change',
      // Desktop: a real drag, from the first row's handle to below the
      // second row. Moves on only once the order has actually changed.
      target: () => inTop5('.task-item .task-drag-handle'),
      motion: () => [inTop5('.task-item .task-drag-handle'), allOf('#goals-section .task-item')[1]],
      motionAxis: 'y', // straight down from the handle, as the drag moves
      // Beside the whole card, not the handle: the rows are the drag path.
      cardBeside: () => $('#goals-section'),
      onEnter: () => { firstBefore = (ctx.getGoals()[0] || {}).name; },
      text: 'So can the order. Press and hold this handle, then drag the task down below the next one.',
      advance: () => (ctx.getGoals()[0] || {}).name !== firstBefore,
      skip: pointerOnly,
    },
    {
      title: 'Quick actions',
      // Desktop: the row's hover buttons (shown while highlighted).
      target: () => inTop5('.task-item'),
      text: 'Hover any task for its quick actions: Backlog sends it to another day, and × deletes it (with undo).',
      tapToContinue: true,
      next: 'Next',
      skip: pointerOnly,
    },

    // Logging time: ⋯ → Focus → a time chip → Add.
    {
      id: 'menu-again',
      title: 'Log your time',
      onEnter: () => { hoursBefore = totalHours(); },
      target: () => inTop5('.row-menu-btn'),
      text: 'Time is what grows your life areas. Open ⋯ again…',
      advance: () => !!$('.row-menu-sheet'),
      skip: touchOnly,
    },
    {
      title: 'Log your time',
      // Desktop: the round button on the row opens the same window.
      onEnter: () => { hoursBefore = totalHours(); },
      target: () => inTop5('.task-focus-btn'),
      text: 'Time is what grows your life areas. Click this circle: Focus / Add time.',
      advance: () => !!$('.focus-modal'),
      skip: pointerOnly,
    },
    {
      title: 'Log your time',
      target: () => sheetAction('Focus / Add time'),
      text: '…and tap Focus / Add time.',
      advance: () => !!$('.focus-modal'),
      back: { when: () => !$('.row-menu-sheet') && !$('.focus-modal'), to: 'menu-again' },
      skip: touchOnly,
    },
    {
      title: 'Pick a duration',
      target: () => $('.focus-modal .time-ring-chip[title="Add 15m"]'),
      text: 'Spent time on it already? Tap 15m. (This is also where a calm, full-screen Focus session starts. Try it later.)',
      advance: () => { const b = $('.focus-modal .focus-add-time-btn'); return !!b && !b.disabled; },
      back: { when: () => !$('.focus-modal'), to: 'menu-again' },
    },
    {
      title: 'Add it',
      target: () => $('.focus-modal .focus-add-time-btn'),
      text: 'And add it to the task.',
      advance: () => totalHours() > hoursBefore,
      back: { when: () => !$('.focus-modal') && totalHours() <= hoursBefore, to: 'menu-again' },
    },
    {
      title: 'Rename',
      target: () => inTop5('.task-name'),
      text: 'Change of plan, or a typo? Tap a task\'s name to edit it.',
      next: 'Next',
    },
    {
      title: 'Progress',
      target: () => inTop5('.progress-slider'),
      text: 'Slide it as you go. Drag one all the way to 100% to finish it.',
      advance: () => ctx.getGoals().some(g => (g.progress || 0) >= 100),
    },
    {
      title: 'Done today',
      target: () => $('#done-section .btn-uncomplete'),
      text: 'Finished tasks land in Done Today, with the time you gave them. Done too soon? The ↻ button reopens it.',
      advance: () => !ctx.getGoals().some(g => (g.progress || 0) >= 100),
    },

    // ── The rest of the page ─────────────────────────────
    {
      title: 'Backlog',
      target: '#backlog-section',
      text: 'Everything that doesn\'t fit today waits here: a running list, not a guilt pile.',
      tapToContinue: true,
      next: 'Next',
    },
    // Bringing one up: the examples left Top 5 one short of full (app.js
    // passes MAX_GOALS - 1 to exampleGoals), so there's room for exactly one.
    {
      id: 'promote',
      title: 'Bring one up',
      onEnter: () => { goalsBefore = ctx.getGoals().length; },
      target: () => inPromoteRow('.row-menu-btn'),
      text: 'Top 5 has a free spot, so let\'s bring one up. Tap ⋯ on this task.',
      advance: () => !!$('.row-menu-sheet') || added(),
      skip: touchOnly,
    },
    {
      title: 'Bring one up',
      target: () => sheetAction('Move to Top 5'),
      text: '…and tap Move to Top 5.',
      advance: added,
      back: { when: () => !$('.row-menu-sheet') && !added(), to: 'promote' },
      skip: touchOnly,
    },
    {
      title: 'Bring one up',
      // Desktop: the row's Promote button, shown while it's highlighted.
      onEnter: () => { goalsBefore = ctx.getGoals().length; },
      target: () => inPromoteRow('.btn-promote'),
      // Beside the whole row, not the button: floated by the button, the card
      // covered the task's name, so you couldn't see what you were promoting.
      cardBeside: promoteRow,
      text: 'Top 5 has a free spot, so let\'s bring one up. Click Promote.',
      advance: added,
      skip: pointerOnly,
    },
    {
      title: 'Full again',
      target: () => rowNamed('#goals-section .task-item', '.task-name') || $('#goals-section'),
      text: 'Top 5 is full again. That\'s the limit, on purpose: to add something, finish one or move one out first.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: '5 to Avoid',
      target: '#distractions-section',
      onEnter: () => ctx.addExampleDistractions(),
      text: 'Name today\'s likely traps, like these. If one gets you, log the time it took. No guilt; it just helps you notice.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: 'Today\'s journal',
      target: '#journal-section',
      text: 'At the end of the day, note a win and a lesson. A line each is plenty, and it\'s entirely optional.',
      tapToContinue: true,
      next: 'Next',
    },

    // ── The dock (2026-12-10) ────────────────────────────
    {
      title: 'Getting around',
      // Phone: the bar along the bottom. Desktop: the top of the left rail.
      target: () => firstVisible('#dock-bar', '#dock-rail-group'),
      text: 'Today is this page. History is where your past days will live. And + adds anything from anywhere: a task, a win, a distraction.',
      tapToContinue: true,
      next: 'Next',
    },

    // ── The sidebar ──────────────────────────────────────
    {
      id: 'sidebar',
      title: 'Your life areas',
      // Phone: Areas on the dock bar. Desktop: the rail's toggle, under the
      // dock; the desktop sidebar starts open, so it's folded away first and
      // the user opens it themselves.
      target: () => firstVisible('#dock-areas-btn', '#sidebar-expand-btn'),
      onEnter: () => { if (!touchUI()) ctx.closeSidebar(); },
      text: () => (touchUI()
        ? 'Your life areas live in the sidebar. Tap Areas, or swipe right, to open it.'
        : 'Your life areas live in the sidebar. Click this button to open it.'),
      advance: sidebarOpen,
    },
    // One focus card, part by part, each with its own Next. Pointing at
    // the parts rather than the whole sidebar also keeps the coach card off
    // them: the sidebar is taller than a phone screen.
    {
      title: 'What\'s a life area?',
      back: drawerClosed,
      target: () => focusCard(),
      text: 'A part of your life you want to give time to: work, health, the people you love. Every task belongs to one, and the hours you log add up there.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: 'Today\'s time',
      back: drawerClosed,
      // The bar and its caption ("30m of 1h today") as one area.
      target: () => withCaption(inFocusCard('.sidebar-intention-container')),
      // No intention set this morning means no bar to show.
      skip: () => !!focusCard() && !inFocusCard('.sidebar-intention-container'),
      text: 'This bar fills toward the time you meant to give this area today, with the hours below it. Fall short and it simply stops where it stops. No red, no guilt.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: 'The long climb',
      back: drawerClosed,
      target: () => withCaption(inFocusCard('.sidebar-cat-bar-container:not(.sidebar-intention-container)')),
      text: 'Every hour you log in this area, on any day, moves this bar. It fills once every 24 hours, and the line below says how far is left.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: 'Watch it grow',
      back: drawerClosed,
      target: () => inFocusCard('.sidebar-cat-chamber'),
      text: `Each time the bar fills, the area's plant grows a stage, from a seed: ${GROWTH_STAGES.slice(1).map(g => g.label.toLowerCase()).join(' → ')}. Slow on purpose, like the things that matter.`,
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: 'Resting today',
      back: drawerClosed,
      target: () => $('#life-sidebar .sidebar-cat-card:not(.sidebar-cat-focused)'),
      text: 'The areas you didn\'t pick today rest here, keeping all their hours. You can choose them any morning.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: 'Change of plans',
      back: drawerClosed,
      target: () => $('#life-sidebar .sidebar-focus-edit-btn'),
      text: 'Day turned out differently? This pencil changes today\'s focus areas, any time.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: 'Make it yours',
      back: drawerClosed,
      target: '#add-category-btn',
      text: 'Add an area for anything you care about: a side project, learning a language, your garden. Over time its hours, and its plant, grow too.',
      tapToContinue: true,
      next: 'Next',
    },
    {
      title: 'Replay any time',
      back: drawerClosed,
      // Phone: the gear in the drawer header. Desktop: the gear on the rail.
      target: () => firstVisible('#sidebar-settings-btn', '#settings-btn'),
      text: 'Want this tour again later? It lives in Settings, under Replay the tour.',
      tapToContinue: true,
      next: 'Next',
    },
  ].map(step => Object.assign(step, { text: forDevice(step.text) }));
}

export async function startFirstRunTour(ctx) {
  const how = await showWelcome(WELCOME, {
    startLabel: 'I\'ll take it one day at a time',
    skipLabel: 'Skip the tour',
  });
  if (how === 'skip') { ctx.finish(); return; }
  const result = await runSteps(steps(ctx));
  if (result === 'skip') { ctx.finish(); return; }
  await showFinish({
    title: 'That\'s the day',
    text: 'Everything you just saw was an example. Your real day starts empty. More tips will appear as you go, and the tour is always in Settings if you want it again.',
    label: 'Start my first real day',
  });
  ctx.finish();
}
