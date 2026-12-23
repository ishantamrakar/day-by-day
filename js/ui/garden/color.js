// UI: colour maths for the garden's painter.
//
// OKLCH, so area colours can be tuned by lightness and strength as the eye
// sees them without their hue drifting. Pure arithmetic, no DOM.

// OKLCH helpers, so area colours can be tuned by eye-true lightness and chroma.
const lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const gam = v => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
export const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function toLch(h) {
  const [r, g, b] = (Array.isArray(h) ? h : hexRgb(h)).map(v => lin(v / 255));
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}
export function fromLch([L, C, H]) {
  const A = C * Math.cos(H), B = C * Math.sin(H);
  const l = (L + .3963377774 * A + .2158037573 * B) ** 3, m = (L - .1055613458 * A - .0638541728 * B) ** 3, s = (L - .0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => Math.round(255 * Math.min(1, Math.max(0, gam(Math.max(0, v))))));
}
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const css = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
export const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
