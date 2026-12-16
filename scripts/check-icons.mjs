// Guards the icon sprite (docs/design-system.md § Icons).
//
// Why this exists: until 2026-12-15 about 60 icons were pasted inline, one
// copy per use across 16 files, and the dock's were hand-drawn rather than
// Phosphor. Now every icon is a <symbol> in icons.svg. This fails on:
//   1. an inline icon: a <path in index.html, app.js or js/, or an <svg
//      that isn't the sprite's (class="icon"), a progress ring, or the
//      favicon's data URL; in JS, <svg markup outside js/ui/icons.js
//      (the time ring builds its circles with createElementNS: fine);
//   2. an icon name used that the sprite lacks: icon('name') (also names
//      picked inside the call, icon(win ? 'a' : 'b', 14)), an
//      `icon: 'name'` field, or icons.svg#name in index.html;
//   3. a symbol nothing uses, or a duplicate id, or one not on Phosphor's
//      256 grid;
//   4. an emoji in index.html, app.js or js/ (maintainer, 2026-12-15: no
//      emojis anywhere; an icon instead). Comments are exempt, and so is a
//      line marked `emoji-ok: <reason>`: the old-emoji map in
//      js/core/area-icons.js (it reads areas saved before 2026-12-15).
//      Plain text marks
//      (✓ ✦ × →) aren't emoji.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const bad = [];
const lineOf = (text, i) => text.slice(0, i).split('\n').length;

const sprite = readFileSync(join(ROOT, 'icons.svg'), 'utf8');
const symbols = new Map();
for (const m of sprite.matchAll(/<symbol id="([^"]+)"([^>]*)>/g)) {
  if (symbols.has(m[1])) bad.push(`icons.svg:${lineOf(sprite, m.index)}  duplicate symbol id "${m[1]}"`);
  if (!/viewBox="0 0 256 256"/.test(m[2])) bad.push(`icons.svg:${lineOf(sprite, m.index)}  "${m[1]}" isn't on the 256 grid (viewBox="0 0 256 256")`);
  symbols.set(m[1], 0);
}
const use = (name, where) => {
  if (!symbols.has(name)) bad.push(`${where}  no icon "${name}" in icons.svg`);
  else symbols.set(name, symbols.get(name) + 1);
};

const files = ['index.html', 'app.js'];
const walk = (dir) => readdirSync(dir).forEach((f) => {
  const p = join(dir, f);
  if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(relative(ROOT, p));
});
walk(join(ROOT, 'js'));

for (const file of files) {
  const text = readFileSync(join(ROOT, file), 'utf8');
  for (const m of text.matchAll(/<path\b/g)) bad.push(`${file}:${lineOf(text, m.index)}  inline icon drawing: add it to icons.svg and use icon()`);
  if (file === 'index.html') {
    for (const m of text.matchAll(/<svg\b([^>]*)>/g)) {
      const favicon = text.slice(Math.max(0, m.index - 30), m.index).includes('data:image/svg+xml,');
      if (!favicon && !/class="(icon|progress-ring)\b/.test(m[1])) bad.push(`index.html:${lineOf(text, m.index)}  <svg> that isn't a sprite icon (class="icon")`);
    }
    for (const m of text.matchAll(/icons\.svg#([\w-]+)/g)) use(m[1], `index.html:${lineOf(text, m.index)}`);
  } else {
    if (file !== 'js/ui/icons.js') {
      for (const m of text.matchAll(/<svg\b/g)) bad.push(`${file}:${lineOf(text, m.index)}  inline <svg>: use icon() from js/ui/icons.js`);
    }
    // icon('x', 14), and names picked in the call: icon(win ? 'trophy' : 'book-open', 14).
    for (const m of text.matchAll(/\b(?:icon|iconMarkup)\(([^()]*?),\s*\d+/g)) {
      for (const q of m[1].matchAll(/'([\w-]+)'/g)) use(q[1], `${file}:${lineOf(text, m.index)}`);
    }
    // `icon: 'name'` fields name sprite icons, except in js/core, where they
    // name area icons (checked against AREA_ICONS below).
    if (!file.startsWith('js/core/')) {
      for (const m of text.matchAll(/\bicon:\s*'([\w-]+)'/g)) use(m[1], `${file}:${lineOf(text, m.index)}`);
    }
  }
}
// An emoji: Unicode's pictographic set, less the text marks © ™ ®.
const EMOJI = /(?![©™®])\p{Extended_Pictographic}/u;
for (const file of files) {
  readFileSync(join(ROOT, file), 'utf8').split('\n').forEach((line, i) => {
    if (/emoji-ok:/.test(line)) return;
    // Drop comments: a // line or a trailing // (not inside a URL), an HTML <!-- --> on one line.
    const code = line.replace(/^\s*(\/\/|\*|\/\*).*$/, '').replace(/\s\/\/\s.*$/, '').replace(/<!--.*?-->/g, '');
    const m = code.match(EMOJI);
    if (m) bad.push(`${file}:${i + 1}  emoji "${m[0]}": use a Phosphor icon (icon() / icons.svg)`);
  });
}
// Area icons are named in js/core/area-icons.js and drawn by name at run
// time (js/ui/area-icon.js): each, in AREA_ICON_WEIGHT, must be in the
// sprite, and counts as used.
const areaSrc = readFileSync(join(ROOT, 'js/core/area-icons.js'), 'utf8');
const weight = (areaSrc.match(/AREA_ICON_WEIGHT = '([\w-]+)'/) || [])[1];
const areaNames = [...areaSrc.matchAll(/\['([\w-]+)', '#[0-9a-fA-F]+'\]/g)].map((m) => m[1]);
const fallback = (areaSrc.match(/FALLBACK_AREA_ICON = '([\w-]+)'/) || [])[1];
if (!weight || !areaNames.length || !fallback) bad.push('js/core/area-icons.js  couldn\'t read AREA_ICONS, AREA_ICON_WEIGHT or FALLBACK_AREA_ICON');
for (const n of [...areaNames, fallback]) use(`${n}-${weight}`, 'js/core/area-icons.js (an area icon)');
// The growth stages' plants (js/core/growth.js) are drawn the same way.
const growthSrc = readFileSync(join(ROOT, 'js/core/growth.js'), 'utf8');
const plants = [...growthSrc.matchAll(/\bicon:\s*'([\w-]+)'/g)].map((m) => m[1]);
if (!plants.length) bad.push('js/core/growth.js  couldn\'t read the GROWTH_STAGES icons');
for (const n of plants) use(`${n}-${weight}`, 'js/core/growth.js (a growth stage)');
// The default areas' icons must be ones the picker offers.
const stateSrc = readFileSync(join(ROOT, 'js/core/state.js'), 'utf8');
for (const m of stateSrc.matchAll(/\bicon:\s*'([\w-]+)'/g)) {
  if (!areaNames.includes(m[1])) bad.push(`js/core/state.js:${lineOf(stateSrc, m.index)}  "${m[1]}" isn't in AREA_ICONS (js/core/area-icons.js)`);
}
for (const [name, n] of symbols) if (!n) bad.push(`icons.svg  "${name}" is never used: remove it`);

if (bad.length) {
  console.error(`❌ Icons: ${bad.length} problem(s). Every icon comes from icons.svg (docs/design-system.md § Icons):`);
  bad.forEach((b) => console.error('  ' + b));
  process.exit(1);
}
console.log(`✅ Icons: ${symbols.size} in the sprite, all used; no inline icons.`);
