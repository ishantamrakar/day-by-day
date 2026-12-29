// Checks commit subjects on a branch against the commit convention
// (docs/dev-workflow.md § Commit messages).
//
// Why this exists (2026-12): the history already read this way by habit; the
// check keeps it that way, so `git log --oneline` stays a readable changelog
// and a release can be drafted from it (npm run release:draft).
//
// Usage: node scripts/check-commits.mjs [base]   (default base: origin/develop)
// Checks every commit in base..HEAD that is newer than CONVENTION_START. CI passes the PR's base branch. Not part
// of `npm run check`: deploy.yml runs that on a shallow clone without a base.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const TYPES = ['feat', 'fix', 'refactor', 'style', 'chore', 'docs', 'test', 'perf', 'revert', 'ci', 'build'];
export const SCOPES = ['tour', 'phone', 'sidebar', 'focus', 'garden', 'history', 'hours', 'ui', 'data'];
export const MAX_SUBJECT = 72;

// The commit that brought in this check (#42, 2026-12). Commits older than it
// were written before the convention and are already on develop, so they can't
// be reworded without rewriting shared history: they're skipped. Without this
// the first develop → main after #42 (0.10.0, 2026-12-10) failed on two of
// them, and CI skipped the tests behind it.
export const CONVENTION_START = '35dba7461d80cf111348dc7cb4bb2196ee4a282d';

// Why a subject breaks the convention, or null if it's fine.
export function subjectProblem(subject) {
  // GitHub's merge commits ("Merge pull request #41 from …") and the merge
  // commit a PR run checks out are written by git, not by us.
  if (/^Merge /.test(subject)) return null;
  const m = subject.match(/^([a-z]+)(?:\(([a-z-]+)\))?(!)?: (.+)$/);
  if (!m) return 'not "type: summary" or "type(scope): summary"';
  const [, type, scope, , summary] = m;
  if (!TYPES.includes(type)) return `unknown type "${type}" (one of: ${TYPES.join(', ')})`;
  if (scope && !SCOPES.includes(scope)) return `unknown scope "${scope}" (one of: ${SCOPES.join(', ')}, or none)`;
  if (subject.length > MAX_SUBJECT) return `${subject.length} characters (at most ${MAX_SUBJECT}); the detail goes in the body`;
  if (/\.$/.test(summary)) return 'ends with a period';
  if (/^[A-Z]/.test(summary) && !/^([A-Z]{2}|Top 5)/.test(summary)) return 'summary starts with a capital (lowercase, unless an acronym)';
  return null;
}

// Run directly (not imported): pathToFileURL, since a plain `file://` + path
// never matches a path with spaces ("Day by Day") and the check silently did nothing.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2] || 'origin/develop';
  let subjects;
  try {
    subjects = execFileSync('git', ['log', '--format=%s', `${base}..HEAD`, `^${CONVENTION_START}`], { encoding: 'utf8' })
      .split('\n').filter(Boolean);
  } catch (e) {
    console.error(`❌ Couldn't list commits since ${base}. Is it fetched? (${e.message.split('\n')[0]})`);
    process.exit(1);
  }
  const bad = subjects.map((s) => [s, subjectProblem(s)]).filter(([, p]) => p);
  if (bad.length) {
    console.error('❌ Commit subjects off the convention (docs/dev-workflow.md § Commit messages):');
    bad.forEach(([s, p]) => console.error(`  "${s}"\n    → ${p}`));
    console.error('  Fix with `git commit --amend` (last commit) or `git rebase -i` (older ones).');
    process.exit(1);
  }
  console.log(`✅ Commit subjects: ${subjects.length} commit(s) since ${base} follow the convention (older ones predate it).`);
}
