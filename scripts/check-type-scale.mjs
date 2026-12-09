// Guards the type scale (docs/design-system.md § Type scale).
//
// Text sizes come from four variables: --fs-label (12px), --fs-small (14px),
// --fs-body (15px), --fs-title (18px). Bigger display text (the app title,
// the focus timer, emoji icons) is set where it's used, at 1.3rem and up.
// Before 2026-12-08 the stylesheet had 43 different sizes, down to 9px.
// This fails on any raw font-size below 1.3rem, so a new one can't sneak in.
import { readFileSync } from 'node:fs';

// Inputs are forced to 16px on touch screens: under 16px, iOS zooms in
// on focus. That's a platform rule, not a text style.
const ALLOWED = new Set(['16px !important']);

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8').split('\n');
const bad = [];
css.forEach((line, i) => {
  const m = line.match(/font-size:\s*([^;]+);/);
  if (!m) return;
  const v = m[1].trim();
  if (v.startsWith('var(--fs-') || ALLOWED.has(v) || v === 'inherit') return;
  const rem = v.match(/^([0-9.]+)rem/);
  if (rem && parseFloat(rem[1]) >= 1.3) return;
  bad.push(`style.css:${i + 1}  font-size: ${v}`);
});

if (bad.length) {
  console.error('❌ Text sizes off the type scale. Use var(--fs-label|small|body|title):');
  bad.forEach((b) => console.error('  ' + b));
  process.exit(1);
}
console.log('✅ Type scale: every text size uses the scale.');
