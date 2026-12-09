// Guards the release notes (js/core/releases.js; docs/dev-workflow.md
// § Releasing). The app's version IS the newest release's version, so:
//   - package.json's version must match it,
//   - versions must be valid and strictly newest-first,
//   - each release needs a real date and 1-6 items of a known kind, with
//     short plain text (notes are for users, not a commit log).
import { readFileSync } from 'node:fs';
import { RELEASES, KINDS, APP_VERSION, compareVersions } from '../js/core/releases.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const problems = [];
if (pkg.version !== APP_VERSION) {
  problems.push(`package.json version ${pkg.version} ≠ newest release ${APP_VERSION} (js/core/releases.js)`);
}
RELEASES.forEach((r, i) => {
  const where = `release ${r.version || `#${i}`}`;
  if (!/^\d+\.\d+\.\d+$/.test(r.version || '')) problems.push(`${where}: version must be major.minor.patch`);
  if (i > 0 && compareVersions(RELEASES[i - 1].version, r.version) <= 0) problems.push(`${where}: not older than the one above it (newest first)`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || '') || isNaN(new Date(r.date))) problems.push(`${where}: date must be YYYY-MM-DD`);
  if (!Array.isArray(r.items) || r.items.length < 1 || r.items.length > 6) problems.push(`${where}: needs 1-6 items`);
  (r.items || []).forEach((it, j) => {
    if (!KINDS[it.kind]) problems.push(`${where} item ${j + 1}: kind must be one of ${Object.keys(KINDS).join(', ')}`);
    if (!it.text || it.text.length > 160) problems.push(`${where} item ${j + 1}: text must be 1-160 characters`);
    if (/^(feat|fix|test|ci|chore|refactor|docs)(\(.*\))?:/.test(it.text || '')) problems.push(`${where} item ${j + 1}: reads like a commit message; write it for users`);
  });
});

if (problems.length) {
  console.error('❌ Release notes:');
  problems.forEach((p) => console.error('  ' + p));
  process.exit(1);
}
console.log(`✅ Release notes: ${RELEASES.length} release(s), app version ${APP_VERSION}.`);
