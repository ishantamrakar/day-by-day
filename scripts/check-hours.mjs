// Guards the hours door (docs/data-model.md § Hours record).
//
// Why this exists: the maintainer's rule (2026-12-10) is that no tracked time
// is ever lost or changed without a record. Every change to an item's
// `hours` or an area's `totalHours` goes through app.js logHours, which
// writes the hours record (js/core/ledger.js) in the same call. Before it,
// ~19 code paths wrote `x.hours += …` directly; one more such line would
// change hours with no record, and only a test that happened to touch that
// path would notice (the harness reconciles after every suite). This fails
// the build on the line itself.
//
// Fails on an assignment to `.hours` / `.totalHours` (=, +=, -=, ++, --) in
// app.js or js/, outside js/core/ledger.js (the one place that applies an
// entry). A line that must assign anyway says why, on the line:
//   x.hours = 0; // check-hours: allow — <the reason>
// Object literals ({ hours: 0 }) and reads are fine: they create or look, they
// don't change what an item already holds.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DOOR = 'js/core/ledger.js';
const ALLOW = /\/\/\s*check-hours:\s*allow\s*[—-]\s*\S/;
// `.hours` or `.totalHours` (also `['hours']`), then an assignment or ++/--.
const WRITE = /(?:\.(?:total)?[hH]ours|\[\s*['"](?:hours|totalHours)['"]\s*\])\s*(?:[+-]?=(?!=)|\+\+|--)|(?:\+\+|--)\s*[\w$.]*\.(?:total)?[hH]ours\b/;
// A bare `totalHours +=` (a local that shadows nothing today, but cheap to catch).
const BARE = /(?<![\w$.])totalHours\s*(?:[+-]=|\+\+|--)/;

const files = ['app.js'];
const walk = (dir) => readdirSync(join(ROOT, dir)).forEach((f) => {
  const p = join(dir, f);
  if (statSync(join(ROOT, p)).isDirectory()) walk(p);
  else if (p.endsWith('.js')) files.push(p);
});
walk('js');

// Comments can't change hours: blank them, keeping line numbers. Strings are
// left alone (a `//` inside one is rare in this code and only hides text after it).
const stripComments = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

const bad = [];
let allowed = 0;
for (const f of files) {
  const rel = relative(ROOT, join(ROOT, f));
  if (rel === DOOR) continue;
  const raw = readFileSync(join(ROOT, f), 'utf8').split('\n');
  const code = stripComments(raw.join('\n')).split('\n');
  code.forEach((line, i) => {
    if (!WRITE.test(line) && !BARE.test(line)) return;
    if (ALLOW.test(raw[i])) { allowed++; return; }
    bad.push(`${rel}:${i + 1}  ${raw[i].trim()}`);
  });
}

if (bad.length) {
  console.error('Hours check FAILED: hours changed outside the hours door:\n');
  bad.forEach((b) => console.error('  ' + b));
  console.error('\nChange hours through app.js logHours / addHours / removeTime / moveHours, so the');
  console.error('change is recorded (js/core/ledger.js). If a line truly must assign, say why on it:');
  console.error('  // check-hours: allow — <reason>');
  process.exit(1);
}
console.log(`✅ Hours: every change goes through the door (${allowed} allowed assignment(s), each with its reason).`);
