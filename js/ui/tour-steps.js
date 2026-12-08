// UI: the first-run tour's content — what each step points at and says.
//
// The engine (js/ui/tour.js) is generic; this file is Day by Day's tour. The
// example data it runs on is js/core/onboarding.js. Phone first (2026-12):
// where phone and desktop differ, a step's target is a function that picks
// the element for the current layout.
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

function steps(ctx) {
  let goalsBefore = 0;
  return [
    {
      title: 'Once a day',
      target: '.day-modal-focus-section',
      text: 'Each morning starts here. Pick up to 3 life areas to focus on today; the rest can rest. Tap to change them.',
      next: 'Next',
    },
    {
      title: 'A rough intention',
      target: () => $('.day-modal .intention-fields:not(.hidden)'),
      text: 'How much time would you like to give each? Tap + or −. It\'s optional, and nothing nags you if you fall short.',
      // Done as soon as any area has hours; or move on without.
      advance: () => [...document.querySelectorAll('.day-modal .intention-input')].some(i => i.value),
      next: 'Next',
    },
    {
      title: 'Start the day',
      target: () => $('.day-modal-actions .btn-primary'),
      text: 'Unfinished tasks from yesterday come along if they\'re in today\'s areas; the rest wait in your backlog. Ready?',
      advance: () => !$('.day-modal'),
    },
    {
      title: 'Your Top 5',
      // The + until the task window opens, then the window itself.
      target: () => $('.quick-add-modal') || $('#add-goal-btn'),
      text: () => ($('.quick-add-modal')
        // Two lines at most: the window is tall, and a longer card would
        // cover its name field on a phone.
        ? 'Pick a life area; your hours add up there. "Repeatable" brings a habit back daily.'
        : 'Five things at most, the ones that matter today. Tap + to add one of your own.'),
      onEnter: () => { goalsBefore = ctx.getGoals().length; },
      advance: () => ctx.getGoals().length > goalsBefore,
      onExit: () => ctx.addExampleGoals(),
    },
  ];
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
    text: 'Everything you just saw was an example. Your real day starts empty, and more tips will appear as you go.',
    label: 'Start my first real day',
  });
  ctx.finish();
}
