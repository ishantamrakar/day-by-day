// Core: a life area's icon (maintainer, 2026-12-15: no emojis; areas wear a
// Phosphor icon in their own colour). docs/data-model.md § Categories.
//
// PORTABLE — no DOM, no browser APIs. Names are sprite ids (icons.svg); a
// native build maps the same names onto its own Phosphor assets.
//
// An area stores `icon` (a name from AREA_ICONS). Areas from before
// 2026-12-15 stored only `emoji`: loadCategories (js/core/state.js) gives
// them the icon their emoji maps to (iconForEmoji), and the next save keeps
// it. The old `emoji` stays in the data, unread, so an older app version
// opening the same data still shows something. Backups and past sessions
// resolve the same way.

// Every area icon is drawn in this weight: an outline over a soft tint of
// the area's colour (picked from a side-by-side of all four weights).
export const AREA_ICON_WEIGHT = 'duotone';

// The picker's icons, in its order, each with the colour a new area gets
// when it's picked (the user can change it).
export const AREA_ICONS = [
  ['barbell', '#3a86ff'], ['briefcase', '#2D6A4F'], ['heart', '#e63946'], ['broom', '#f4a261'],
  ['lightning', '#8d99ae'], ['target', '#e63946'], ['books', '#3a86ff'], ['graduation-cap', '#3a86ff'],
  ['brain', '#9b5de5'], ['lightbulb', '#f9c74f'], ['pen-nib', '#3a86ff'], ['laptop', '#457b9d'],
  ['flask', '#00bbf9'], ['palette', '#f72585'], ['camera', '#6c757d'], ['film-slate', '#e63946'],
  ['music-notes', '#7b2d8b'], ['guitar', '#7b2d8b'], ['piano-keys', '#9b5de5'], ['microphone-stage', '#f72585'],
  ['person-simple-run', '#43aa8b'], ['bicycle', '#43aa8b'], ['mountains', '#f4a261'], ['soccer-ball', '#2D6A4F'],
  ['tennis-ball', '#f9c74f'], ['heartbeat', '#e63946'], ['flower-lotus', '#9b5de5'], ['first-aid-kit', '#e63946'],
  ['bowl-food', '#e63946'], ['coffee', '#f4a261'], ['users-three', '#f72585'], ['hand-heart', '#f72585'],
  ['handshake', '#f4a261'], ['paw-print', '#f4a261'], ['house', '#457b9d'], ['wrench', '#6c757d'],
  ['piggy-bank', '#f4a261'], ['airplane-tilt', '#00bbf9'], ['globe-hemisphere-west', '#40916c'], ['plant', '#40916c'],
  ['leaf', '#40916c'], ['flower', '#f72585'], ['waves', '#00bbf9'], ['fire', '#fb5607'],
  ['star', '#f9c74f'], ['trophy', '#f4a261'], ['sparkle', '#f9c74f'], ['game-controller', '#7b2d8b'],
].map(([name, color]) => ({ name, color }));

// An area whose emoji maps to nothing (one typed from the keyboard) gets
// this until the user picks.
export const FALLBACK_AREA_ICON = 'circle';

// The emoji areas could have before 2026-12-15 (the old picker's, the
// defaults', and the colour table's), each to the icon nearest in meaning.
// Data, read only to convert old areas: the one place emoji may stay.
const EMOJI_TO_ICON = {
  '💪': 'barbell', '💼': 'briefcase', '❤️': 'heart', '🧹': 'broom', '⚡': 'lightning', // emoji-ok: old areas' emoji, read to pick their icon
  '🎯': 'target', '📚': 'books', '🎨': 'palette', '💡': 'lightbulb', '🏃': 'person-simple-run', // emoji-ok: old areas' emoji, read to pick their icon
  '🧘': 'flower-lotus', '💰': 'piggy-bank', '🌱': 'plant', '🔧': 'wrench', '🎵': 'music-notes', // emoji-ok: old areas' emoji, read to pick their icon
  '✈️': 'airplane-tilt', '🍎': 'bowl-food', '🧠': 'brain', '🤝': 'handshake', '🏠': 'house', // emoji-ok: old areas' emoji, read to pick their icon
  '🏋️': 'barbell', '🚴': 'bicycle', '🧗': 'mountains', '⚽': 'soccer-ball', '🎾': 'tennis-ball', // emoji-ok: old areas' emoji, read to pick their icon
  '🎸': 'guitar', '🎹': 'piano-keys', '🎤': 'microphone-stage', '🎬': 'film-slate', '📷': 'camera', // emoji-ok: old areas' emoji, read to pick their icon
  '💻': 'laptop', '📝': 'pen-nib', '🔬': 'flask', '🌍': 'globe-hemisphere-west', '🌊': 'waves', // emoji-ok: old areas' emoji, read to pick their icon
  '🔥': 'fire', '⭐': 'star', '🌟': 'star', '🏆': 'trophy', '🎓': 'graduation-cap', // emoji-ok: old areas' emoji, read to pick their icon
  '👨‍👩‍👧': 'users-three', '👫': 'users-three', '🐾': 'paw-print', '🌺': 'flower', '🍃': 'leaf', // emoji-ok: old areas' emoji, read to pick their icon
};
// The emoji presentation selector (U+FE0F) comes and goes with how an emoji
// was typed: '❤️' and '❤' are the same heart.
const bare = (s) => String(s || '').replace(/\uFE0F/g, '').trim();
const BY_EMOJI = new Map(Object.entries(EMOJI_TO_ICON).map(([e, n]) => [bare(e), n]));
const KNOWN = new Set(AREA_ICONS.map((i) => i.name));

// The icon for an old area's emoji, or null if it has none.
export function iconForEmoji(emoji) {
  return BY_EMOJI.get(bare(emoji)) || null;
}

// The icon an area shows: its own, else its old emoji's, else the fallback.
// A name the picker doesn't offer (a hand-edited backup) also falls back,
// so the sprite is never asked for a symbol it lacks.
export function areaIconName(cat) {
  const own = cat && cat.icon;
  if (own && (KNOWN.has(own) || own === FALLBACK_AREA_ICON)) return own;
  return (cat && iconForEmoji(cat.emoji)) || FALLBACK_AREA_ICON;
}

// The colour a new area gets when its icon is picked.
export function colorForIcon(name, fallback) {
  const hit = AREA_ICONS.find((i) => i.name === name);
  return hit ? hit.color : fallback;
}
