// Guards the test suites against fixed waits (docs/dev-workflow.md
// § Writing a deterministic test).
//
// Why this exists (2026-12): `waitForTimeout(n)` guesses how long the app
// needs. Too short on a busy CI machine and a test fails for nothing; long
// enough and every run pays for it. Five PRs (#35–#40) replaced ~130 of them
// with waits on a state, and found tests that had been passing without
// testing anything. This keeps new ones out.
//
// Also flagged: `clock.runFor()` over 10s. It plays every timer and animation
// frame of that stretch, which cost two suites 40–50s each; `fastForward`
// jumps and fires each due timer once.
//
// A genuine exception is allowed with a `fixed wait:` comment giving the
// reason, on the same line or the line above.
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('./', import.meta.url);
const files = readdirSync(dir).filter((f) => /^(test-.*|harness)\.mjs$/.test(f));
const RUN_FOR_MAX_MS = 10 * 1000;

// runFor's argument as milliseconds, when it's plain arithmetic (2 * 60 * 1000).
const ms = (expr) => (/^[\d\s*+]+$/.test(expr) ? Function(`return (${expr})`)() : null);

const bad = [];
for (const f of files) {
  const lines = readFileSync(new URL(f, dir), 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (line.trim().startsWith('//')) return;
    const excused = /fixed wait:/.test(line) || /fixed wait:/.test(lines[i - 1] || '');
    if (excused) return;
    if (/\bwaitForTimeout\(/.test(line)) bad.push(`scripts/${f}:${i + 1}  waitForTimeout: wait for a state instead`);
    const r = line.match(/\bclock\.runFor\(([^)]*)\)/);
    if (r && ms(r[1]) > RUN_FOR_MAX_MS) bad.push(`scripts/${f}:${i + 1}  runFor(${r[1]}): use clock.fastForward`);
  });
}

if (bad.length) {
  console.error('❌ Fixed waits in the tests. Wait for a state (booted, settled, waitForSelector…),');
  console.error('   or add a "fixed wait: <reason>" comment if time passing is the point:');
  bad.forEach((b) => console.error('  ' + b));
  process.exit(1);
}
console.log(`✅ Test waits: no fixed waits in ${files.length} test files.`);
