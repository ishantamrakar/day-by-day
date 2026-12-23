// UI: the first-run tour's content — what each step points at and says.
//
// The engine (js/ui/tour.js) is generic; this file is Day by Day's tour. The
// example data it runs on is js/core/onboarding.js.
//
// Short on purpose (maintainer, 2026-12-15): one welcome card, four steps,
// one finish card, each a single sentence. It shows the daily loop (start the
// day, add a task, log time, watch an area grow) and leaves the rest to be
// obvious. Don't grow it back into a walkthrough of every feature: a screen
// that needs explaining gets a one-off tip (js/ui/hints.js) instead.
//
// A step that takes several taps (the + then the task window; ⋯ then the
// time window) is still ONE step: its target and text follow what's on
// screen, so the progress bar doesn't count every tap.
//
// Phone and desktop (2026-12): a phone has the ⋯ menu and the dock bar
// along the bottom (its + opens a sheet, its Areas opens the sidebar); a
// desktop has hover buttons on each task (the round one is Focus / Add
// time), the card's own +, and the sidebar open beside the page. Step text
// says "tap" and becomes "click" on a desktop (see `forDevice`).
//
// ctx: {
//   getGoals(),            live Top 5 goals
//   addExampleGoals(),     fills Top 5 with examples (after the user's own)
//   finish(),              marks onboarded in real storage and reloads
// }

import { showWelcome, runSteps, showFinish } from './tour.js';

const $ = sel => document.querySelector(sel);

export const WELCOME = [
  {
    title: 'Welcome to Day by Day',
    text: 'You\'ll never do it all. Choose a few things that matter today, and begin.',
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
// Still naming: the field is empty, or the keyboard is up.
const naming = () => {
  const input = inTaskWindow('.quick-add-input');
  return !!input && (!input.value.trim() || document.activeElement === input);
};
// The life areas, the Repeatable row and the buttons, outlined as one.
const areaToAdd = () => [inTaskWindow('.task-modal-cat-section'), inTaskWindow('.cat-modal-actions')].filter(Boolean);
const sidebarOpen = () => !!$('#main-content.sidebar-open');
// The interaction question, same as the app's CSS: (hover: none) is touch.
const touchUI = () => window.matchMedia('(hover: none)').matches;
const firstVisible = (...sels) => sels.map(s => $(s)).find(e => e && e.getClientRects().length) || null;
// "Tap" on a phone, "Click" with a mouse.
const forDevice = text => () => {
  const t = typeof text === 'function' ? text() : text;
  return touchUI() ? t : t.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click');
};
const sheetAction = label => [...document.querySelectorAll('.row-menu-sheet .row-menu-action')]
  .find(b => b.textContent.trim() === label && !b.disabled) || null;
const timeWindow = () => $('.focus-modal');
const addTimeBtn = () => { const b = $('.focus-modal .focus-add-time-btn'); return b && !b.disabled ? b : null; };

function steps(ctx) {
  let goalsBefore = 0;
  let hoursBefore = 0;
  // Examples arrive with some time logged, so "logged time" means more than
  // there was when the step began.
  const totalHours = () => ctx.getGoals().reduce((t, g) => t + (g.hours || 0), 0);
  const added = () => ctx.getGoals().length > goalsBefore;

  return [
    {
      title: 'Start the day',
      target: () => $('.day-modal-actions .btn-primary'),
      text: 'Each morning starts here, with a few life areas to focus on. Tap Start.',
      advance: () => !$('.day-modal'),
    },
    {
      // The + (desktop: the card's own; phone: the dock's, then Task in its
      // sheet), then the task window. Closing the window halfway puts the
      // highlight back on the +. Enter in the name field adds it too.
      title: 'Your Top 5',
      // In the window: the name field until it's named (and the keyboard put
      // away), then the life areas down to Add as one area. Not the whole
      // window: on a phone it's taller than the room the card leaves, and
      // the card covered Add Task or the close button.
      target: () => {
        if (taskWindow()) return naming() ? inTaskWindow('.quick-add-input') : areaToAdd();
        return $('.add-sheet-item--task') || firstVisible('#add-goal-btn', '#dock-bar .dock-bar-add');
      },
      text: () => {
        if (taskWindow()) return naming() ? 'Name one thing that matters today.' : 'Pick its life area, then add it.';
        if ($('.add-sheet')) return 'Tap Task.';
        return 'Five things at most: what matters today. Tap + to add one.';
      },
      onEnter: () => { goalsBefore = ctx.getGoals().length; },
      advance: added,
      onExit: () => ctx.addExampleGoals(),
    },
    {
      // Phone: ⋯ → Focus / Add time. Desktop: the row's round button. Then,
      // in the window, a chip (or the ring), then Add. The highlight moves to
      // Add only once there's time to add: the chips and Add as one target
      // would put Focus Mode, between them, in the tap hole.
      title: 'Log your time',
      target: () => {
        // The section and its chip row as a group: on a phone the row is
        // wider than the section, and a group's outline is drawn rounded
        // around both (the square section's own outline looked clipped).
        if (timeWindow()) {
          return addTimeBtn() || [$('.focus-modal .focus-modal-chips-section'), $('.focus-modal .time-ring-chips')].filter(Boolean);
        }
        if (touchUI()) return sheetAction('Focus / Add time') || inTop5('.row-menu-btn');
        return inTop5('.task-focus-btn');
      },
      text: () => {
        if (timeWindow()) return addTimeBtn() ? 'Now add it to the task.' : 'Tap 15m, or turn the ring, for time you\'ve spent.';
        if ($('.row-menu-sheet')) return 'Tap Focus / Add time.';
        return touchUI() ? 'Time is what grows your life areas. Tap ⋯ on a task.' : 'Time is what grows your life areas. Click this circle.';
      },
      onEnter: () => { hoursBefore = totalHours(); },
      advance: () => totalHours() > hoursBefore,
    },
    {
      // Phone: Areas on the dock bar (or a swipe right) opens the drawer,
      // then the first focus card. The desktop sidebar is already open. If
      // the drawer closes (a rotation), the highlight goes back to Areas.
      title: 'Your life areas',
      target: () => (sidebarOpen()
        ? $('#life-sidebar .sidebar-cat-focused')
        : firstVisible('#dock-areas-btn', '#sidebar-expand-btn')),
      text: () => (sidebarOpen()
        ? 'Each plant grows a stage for every 24 hours you invest in its area.'
        : 'Tap Areas, or swipe right, to open them.'),
      // No Next until the drawer is open: there'd be nothing to see yet.
      next: () => (sidebarOpen() ? 'Next' : null),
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
    text: 'Your real day starts empty. Replay this tour any time from Settings.',
    label: 'Start my first real day',
  });
  ctx.finish();
}
