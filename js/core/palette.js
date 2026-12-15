// Core: the life-area colour palette. (An icon's suggested colour lives with
// the icons, js/core/area-icons.js.)
//
// PORTABLE — no DOM, no browser APIs. A native build reuses the palette
// unchanged; only the picker widget (js/ui/modals.js) is
// rebuilt.

// Life-area colours are DATA, not theme: stored with each area, converted to
// rgb channels (hexToRgb) and painted as the area's tint, so they stay plain
// hex and identical in every theme. They're the only colour literals allowed
// in JS (npm run check:colors); everything else uses the CSS variables in
// style.css :root (docs/design-system.md § Colour tokens).
export const DEFAULT_AREA_COLOR = '#2D6A4F'; // a task with no area
export const NEW_AREA_COLOR = '#40916c';     // the picker's starting colour
export const ULTRA_FOCUS_COLOR = '#D9A441';  // warm gold: ultra focus's tint

export const COLOR_SWATCHES = [
  '#e63946','#f72585','#7b2d8b','#9b5de5','#3a86ff','#00bbf9','#00f5d4',
  '#40916c','#2D6A4F','#43aa8b','#f9c74f','#f4a261','#fb5607','#457b9d','#6c757d',
];

