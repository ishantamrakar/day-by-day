// =========================================================
// ICONS — every icon comes from one sprite, icons.svg (maintainer,
// 2026-12-15): Phosphor symbols named after their Phosphor file
// (`sun-bold`, `x`). Before, ~60 icons were pasted inline per use and the
// dock's were hand-drawn. npm run check:icons fails on an inline icon and
// on a name the sprite lacks. docs/design-system.md § Icons.
// =========================================================

// Relative, so the app works from any folder (GitHub Pages serves it under
// the repo's path).
export const ICON_SPRITE = 'icons.svg';

// An icon as markup, for innerHTML and template strings. It takes the
// text colour (fill: currentColor) and is hidden from screen readers: the
// button around it carries the name (aria-label or its text). `extra` is
// raw attributes, e.g. a style.
export function icon(name, size = 16, extra = '') {
  return `<svg class="icon" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"${extra ? ' ' + extra : ''}><use href="${ICON_SPRITE}#${name}"/></svg>`;
}
