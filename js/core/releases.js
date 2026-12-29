// Core: release notes, the app's version, and who sees which notes.
//
// PORTABLE — no DOM, no browser APIs.
//
// RELEASES is the single source of the app's version: APP_VERSION is its
// first entry. package.json's "version" must match (npm run
// check:releases).
//
// EVERY change a user can notice adds its line here, in the same change
// (rule in CLAUDE.md): to the newest entry while it's unreleased, else to a
// new entry with the next version. Written for USERS, in plain words, never
// a commit message; at most 6 lines per release. At release time the date
// is set and `npm run release:draft` double-checks nothing was missed.
// See docs/dev-workflow.md § Releasing.
//
// An existing user sees a "What's new" card once per release
// (js/ui/whats-new.js); Settings → What's new lists them all.

// The newest version this browser has shown notes for. A new, independent
// key (2026-12); nothing existing changes shape.
export const LAST_SEEN_KEY = 'daybyday_last_seen_version';

// Kinds, in display order. Labels are what the user reads.
export const KINDS = { new: 'New', better: 'Better', fixed: 'Fixed' };

// Newest first. `date` is the day it reached main (set at release time;
// until then, the day the entry was started).
export const RELEASES = [
  {
    version: '0.15.0',
    date: '2026-12-23',
    items: [
      { kind: 'new', text: 'A garden across the top of Today, grown from the time you give, under the real sun and moon (set your city in Settings), with visitors, some rare.' },
      { kind: 'new', text: 'A Garden page: all your life areas in one meadow to wander. How you work decides what grows. Tap a plant for its story, move it, and collect every kind.' },
      { kind: 'better', text: 'Add time one way: tap the hours, then move the time bar or pull its ends. In History, add forgotten work to any past day, and tap it to change or delete it.' },
      { kind: 'better', text: 'Focus on anything: play on any Top 5 task, or + then Start focus for any life area. Your plants grow along the bottom, and the ending shows what grew.' },
      { kind: 'better', text: 'A tidier Today: fold any card, Top 5 too, with its small arrow. Life areas lose their old 24-hour plants. Phones: Garden is in the bottom bar.' },
      { kind: 'fixed', text: 'Long tasks can be dragged to the top of Top 5 again. The good-spell glow and the morning summary now show each life area as its own.' },
    ],
  },
  {
    version: '0.14.0',
    date: '2026-12-16',
    items: [
      { kind: 'better', text: 'A much shorter welcome: one card and four quick steps, a sentence each, instead of a long tour.' },
      { kind: 'better', text: 'A quieter Today: empty cards fold to a slim row until you need them, and the extra helper text is gone.' },
      { kind: 'better', text: 'On a computer, tasks are more compact: hours and progress sit beside the name, and buttons appear when you point at it.' },
    ],
  },
  {
    version: '0.13.0',
    date: '2026-12-15',
    items: [
      { kind: 'better', text: 'The good-spell glow breathes in and out instead of staying lit, and its words sit centred at the top. Turn the glow off in Settings → Appearance.' },
      { kind: 'better', text: 'Phones: the bar leaves room for the swipe-up bar at the bottom, and the + is bigger and softer.' },
      { kind: 'better', text: 'Settings is a window with pages: General, Appearance, Data & backup and About. On a phone, pick a page from the list.' },
      { kind: 'better', text: 'Clean icons replace every emoji: each life area wears one in its own colour (pick from 48), and its plant grows from a seed to an evergreen.' },
      { kind: 'fixed', text: 'A task added with Top 5 full shows it goes to the backlog. Phones: the page holds still behind the open areas; a swipe on the bottom bar no longer opens them.' },
    ],
  },
  {
    version: '0.12.1',
    date: '2026-12-15',
    items: [
      { kind: 'fixed', text: 'Phones: focus mode\'s close button stays put in the corner while its screens change.' },
    ],
  },
  {
    version: '0.12.0',
    date: '2026-12-15',
    items: [
      { kind: 'new', text: 'Dark mode: Settings → Appearance → Theme. System follows your phone or computer, even as it switches at night.' },
      { kind: 'new', text: 'Good spells: two hours or more of steady focus, breaks included. A neon glow across the top in your life area\'s colour while you\'re in one.' },
      { kind: 'new', text: 'Today\'s rhythm in Life Areas, journal entries on History\'s timeline, and your best hours of the day in History → Week and Month.' },
      { kind: 'new', text: 'Days you did what you set out to (two-thirds of your intentions) get a quiet dot in the week and month. Rest days don\'t count against you.' },
      { kind: 'better', text: 'History: uses a computer\'s width, shows short sessions\' whole names, and lets you set a past task\'s progress (done leaves the backlog).' },
      { kind: 'better', text: 'Phones: a taller bar like your other apps, + in the middle, no drawer flash on reload. Computers: Today\'s two columns stay equal.' },
    ],
  },
  {
    version: '0.11.0',
    date: '2026-12-11',
    items: [
      { kind: 'new', text: 'History → Day: look back at any day. Your focus sessions on a timeline, what got done, and the hours each life area got.' },
      { kind: 'new', text: 'Fix a past day\'s hours: sessions closed automatically ask for a look, and "Correct hours" shows what changes and keeps your reason.' },
      { kind: 'new', text: 'History → Week, and a This Week card on Today: each day\'s hours by life area, what got done, and how it compares with last week.' },
      { kind: 'new', text: 'History → Month: the month as a calendar, each day shaded by its hours. Tap a day to open it.' },
      { kind: 'fixed', text: 'Logging, deleting or undoing a Done Today item now updates Today\'s Progress straight away.' },
    ],
  },
  {
    version: '0.10.0',
    date: '2026-12-10',
    items: [
      { kind: 'new', text: 'A guided tour of the app, from your first task to bringing one up from the backlog, and tips the first time you focus. Replay it any time from Settings.' },
      { kind: 'new', text: 'Update notes like these, also in Settings → What\'s new. Phones: swipe right or left to open and close your life areas.' },
      { kind: 'new', text: 'A dock to get around: Today, History (coming soon) and one + to add anything. Pressing Enter in a card now asks which life area it belongs to.' },
      { kind: 'better', text: 'Easier to read: consistent text sizes, larger sidebar labels. Phones: tasks take half the space. Prefer a plain background? Settings → Appearance.' },
      { kind: 'fixed', text: 'Phones: the sidebar stays open as you scroll, no accidental zoom, typing never jumps fields. Escape closes the time window; Reduce Motion stops sliding.' },
      { kind: 'fixed', text: 'Every hour is kept on record, for good. A focus session past midnight counts on the day it began; a task moved to another life area takes its hours.' },
    ],
  },
];

export const APP_VERSION = RELEASES[0].version;

// Compares "major.minor.patch" versions: negative if a < b, 0 if equal,
// positive if a > b. Numeric per part, so 0.10.0 > 0.9.0.
export function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

// The releases to show someone whose last-seen version is `lastSeen`
// (newest first). No record yet means an existing user from before notes
// existed: show only the latest release, not the whole history. New
// visitors never get here: the tour records the current version as seen.
export function unseenReleases(lastSeen, releases = RELEASES) {
  if (!lastSeen) return releases.slice(0, 1);
  return releases.filter(r => compareVersions(r.version, lastSeen) > 0);
}
