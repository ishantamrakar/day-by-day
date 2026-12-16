// UI: a life area's icon, drawn in the area's colour (maintainer,
// 2026-12-15; emoji before). Which icon: js/core/area-icons.js. Looks:
// docs/design-system.md § Icons.

import { icon } from './icons.js';
import { areaIconName, AREA_ICON_WEIGHT } from '../core/area-icons.js';

// Area colours are user data, set into a style attribute: only a hex colour
// gets through.
const HEX = /^#[0-9a-fA-F]{3,8}$/;

// The sprite id for an area icon's name (every area icon is one weight).
export const areaSprite = (name) => `${name}-${AREA_ICON_WEIGHT}`;

// An area's icon as markup: a span in the area's colour around the icon.
export function areaIcon(cat, size = 16) {
  return tinted(cat, areaIconName(cat), size);
}

// An area's growth plant (js/core/growth.js GROWTH_STAGES), drawn like its
// icon: the same weight, in the area's colour.
export function plantIcon(cat, stage, size = 20) {
  return tinted(cat, stage.icon, size);
}

function tinted(cat, name, size) {
  const color = cat && HEX.test(cat.color || '') ? cat.color : '';
  const style = color ? ` style="--area-color:${color}"` : '';
  return `<span class="area-icon"${style}>${icon(areaSprite(name), size)}</span>`;
}

// The icon followed by text, as an element. The text goes in as a text
// node, never as markup: names are typed by the user.
export function areaLabel(cat, text, size = 14, className = '') {
  const span = document.createElement('span');
  span.className = 'area-label' + (className ? ' ' + className : '');
  span.innerHTML = areaIcon(cat, size);
  span.appendChild(document.createTextNode(text));
  return span;
}
