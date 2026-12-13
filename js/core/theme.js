// Core: which theme to show (Settings → Appearance, 2026-12-12).
//
// PORTABLE — no DOM, no browser APIs. The choice is 'system', 'light' or
// 'dark'; 'system' follows the device. index.html's head script repeats this
// one rule before first paint (so a dark device never flashes white): keep
// the two in step.

export const THEME_CHOICES = ['system', 'light', 'dark'];

// What's stored: anything but 'light' or 'dark' means "follow the device".
export function themeChoice(stored) {
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

export function resolveTheme(choice, deviceDark) {
  if (choice === 'light' || choice === 'dark') return choice;
  return deviceDark ? 'dark' : 'light';
}
