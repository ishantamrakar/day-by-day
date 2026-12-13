// UI: puts the theme on <html data-theme> and keeps it there.
//
// DOM. Not portable. The rule is js/core/theme.js; the colours are style.css
// § Dark theme. index.html's head script sets the first value before paint;
// this takes over at boot: it applies a changed choice at once (Settings),
// and while the choice is 'system' follows the device as it switches (a
// phone going dark at sunset), without a reload.

import { resolveTheme } from '../core/theme.js';

const query = window.matchMedia('(prefers-color-scheme: dark)');
let choice = 'system';

function apply() {
  const theme = resolveTheme(choice, query.matches);
  // Light is the stylesheet's default: no attribute, as before dark mode.
  if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
}

query.addEventListener('change', apply);

export function setThemeChoice(c) {
  choice = c;
  apply();
}

export function getThemeChoice() { return choice; }
