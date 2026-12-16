// Prints a draft of the next release notes: the feat/fix commits on develop
// since the last release, grouped. A STARTING POINT only: the notes in
// js/core/releases.js are rewritten by hand for users (docs/dev-workflow.md
// § Releasing). Run: npm run release:draft
//
// "Since the last release" = since the newest v* tag by version, or, before
// the first tag exists, since origin/main. By version, not `git describe` on
// develop: release tags sit on main's merge commits, which develop never
// contains, so describe found an older tag (0.13.0's draft started at
// v0.11.0). `tag..develop` still leaves out everything the tag shipped.
import { execSync } from 'node:child_process';

const sh = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
try { sh('git fetch -q --tags origin'); } catch { console.warn('(could not fetch; using local refs)'); }
const base = sh('git tag --list "v*" --sort=-v:refname').split('\n').filter(Boolean)[0] || 'origin/main';
const head = 'origin/develop';

const subjects = sh(`git log ${base}..${head} --no-merges --format=%s`).split('\n').filter(Boolean);
const groups = { feat: [], fix: [], other: [] };
for (const s of subjects) {
  const m = s.match(/^(feat|fix)(\([^)]*\))?!?:\s*(.*)$/);
  (m ? groups[m[1]] : groups.other).push(m ? `${m[2] ? m[2].slice(1, -1) + ': ' : ''}${m[3]}` : s);
}

console.log(`Commits on ${head} since ${base}: ${subjects.length}\n`);
console.log('New / better (feat):');
groups.feat.forEach((s) => console.log(`  - ${s}`));
console.log('\nFixed (fix):');
groups.fix.forEach((s) => console.log(`  - ${s}`));
console.log(`\nNot for users (tests, CI, docs, refactors): ${groups.other.length} commit(s), left out.`);
console.log('\nNext: rewrite the above as 2-5 plain lines in js/core/releases.js, bump package.json, add a CHANGELOG.md entry.');
