// Guards the colour tokens (docs/design-system.md § Colour tokens).
//
// Why this exists: themes (dark mode, a user's own palette) work by
// re-pointing the variables in style.css :root. A raw colour anywhere else
// silently ignores the theme: one white panel in an otherwise dark app.
// Before 2026-12-10 the stylesheet had about 690 raw colours. This fails on:
//   1. a colour literal in style.css outside a :root rule (a theme block like
//      :root[data-theme="dark"] counts as :root);
//   2. a colour literal in a JS string, outside the files that hold
//      life-area colours, which are data (js/core/palette.js says why);
//   3. a colour literal in index.html;
//   4. var(--x) in style.css with no fallback, where --x is defined nowhere
//      (a typo would make the colour silently vanish).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// area-icons.js: each picker icon's suggested area colour (2026-12-15).
const JS_DATA_FILES = new Set(['js/core/palette.js', 'js/core/state.js', 'js/core/blob-colors.js', 'js/core/area-icons.js']);
// A colour literal: hex or a numeric rgb()/hsl(); in CSS also a common named colour.
const FUNCS = /#[0-9a-fA-F]{3,8}(?![-\w])|\b(?:rgba?|hsla?)\(\s*[\d.]/g;
const LITERAL = /#[0-9a-fA-F]{3,8}(?![-\w])|\b(?:rgba?|hsla?)\(\s*[\d.]|(?<![-\w#.])(?:white|black|red|green|blue|gr[ae]y|orange|yellow|purple|pink)(?![-\w])/g;
const bad = [];
const lineOf = (text, i) => text.slice(0, i).split('\n').length;
// Keep offsets: blank out a match instead of deleting it.
const blank = (s) => s.replace(/[^\n]/g, ' ');

// ── style.css ──
const cssRaw = readFileSync(join(ROOT, 'style.css'), 'utf8');
const css = cssRaw.replace(/\/\*[\s\S]*?\*\//g, blank);
// Walk the braces: each literal's innermost rule, and whether a :root rule
// encloses it. At-rule conditions (@supports not (… white)) aren't rules.
const stack = [];
const allowedSpans = [];
for (let i = 0, start = 0; i < css.length; i++) {
  const c = css[i];
  if (c === '{') {
    stack.push({ open: i, prelude: css.slice(start, i).trim() });
    start = i + 1;
  } else if (c === '}') {
    const b = stack.pop();
    if (b.prelude.startsWith(':root')) allowedSpans.push([b.open, i]);
    start = i + 1;
  } else if (c === ';') {
    start = i + 1;
  }
}
const inRoot = (i) => allowedSpans.some(([a, b]) => a < i && i < b);
const inAtCondition = (i) => {
  const lineStart = css.lastIndexOf('\n', i) + 1;
  return /^\s*@/.test(css.slice(lineStart, i)) && !css.slice(lineStart, i).includes('{');
};
for (const m of css.matchAll(LITERAL)) {
  if (inRoot(m.index) || inAtCondition(m.index)) continue;
  bad.push(`style.css:${lineOf(css, m.index)}  ${cssRaw.split('\n')[lineOf(css, m.index) - 1].trim()}`);
}

// ── JS: literals inside string literals only (selectors like '#add-goal-btn' aren't colours) ──
const jsFiles = ['app.js'];
const walk = (dir) => readdirSync(join(ROOT, dir)).forEach((f) => {
  const p = join(dir, f);
  if (statSync(join(ROOT, p)).isDirectory()) walk(p);
  else if (p.endsWith('.js')) jsFiles.push(p);
});
walk('js');
// Every custom property JS sets: defined at runtime, so not a typo.
const runtimeVars = new Set();
for (const f of jsFiles) {
  const src = readFileSync(join(ROOT, f), 'utf8');
  for (const m of src.matchAll(/setProperty\(\s*['`](--[\w-]+)/g)) runtimeVars.add(m[1]);
  if (JS_DATA_FILES.has(relative(ROOT, join(ROOT, f)))) continue;
  const code = src.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:\\])\/\/.*$/gm, (s, p) => p + blank(s.slice(p.length)));
  for (const s of code.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g)) {
    for (const m of s[0].matchAll(FUNCS)) { // named colours in JS are class names and prose
      const at = s.index + m.index;
      bad.push(`${f}:${lineOf(code, at)}  ${src.split('\n')[lineOf(code, at) - 1].trim()}`);
    }
  }
}

// ── index.html ──
const html = readFileSync(join(ROOT, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, blank);
for (const m of html.matchAll(FUNCS)) {
  bad.push(`index.html:${lineOf(html, m.index)}  ${html.split('\n')[lineOf(html, m.index) - 1].trim()}`);
}

// ── undefined variables ──
const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
for (const m of css.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)) {
  if (!defined.has(m[1]) && !runtimeVars.has(m[1])) bad.push(`style.css:${lineOf(css, m.index)}  ${m[0]} is defined nowhere`);
}

if (bad.length) {
  console.error('❌ Raw colours outside the tokens. Use a variable from style.css :root (docs/design-system.md § Colour tokens):');
  bad.forEach((b) => console.error('  ' + b));
  process.exit(1);
}
console.log('✅ Colours: every colour comes from a token.');
