// Runs every regression suite and reports all results.
//
// Chaining with && would stop at the first failure and hide the rest — in CI
// you want the whole picture from one run.
//
// In parallel (2026-12: one after another took ~4 minutes). Safe because
// every suite starts its own server on its own port and its own browser (or,
// like test-garden-core, is plain node over js/core and needs neither), so
// nothing is shared. Each suite's output is held back and printed whole when
// it finishes, so the log stays readable.
//
// How many at once (CI; a Mac takes 2, below): half the cores, at most 4. Each suite is a whole
// Chromium; with one per core (8 on a MacBook) they fought for the CPU, ran
// slower than 4 (90s vs 70s) and pinned the machine at 99%. Override with
// REGRESSION_JOBS=1 (one at a time) up to whatever the machine can take.
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';

// Longest first (CI-image timings, 2026-12-10): with 4 at a time, the run ends when
// the slowest suite does, so the slow ones must not start last. Re-sort when
// a suite's time changes a lot; a new suite goes where its time puts it.
const SUITES = [
  'scripts/test-garden-life.mjs',    // 138s (CI, 2026-12-29; plays out whole visits)
  'scripts/test-first-run.mjs',      // 105s
  'scripts/test-touch.mjs',          //  96s
  'scripts/test-backlog.mjs',        //  43s
  'scripts/test-checkpoints.mjs',    //  23s
  'scripts/test-rollover-edges.mjs', //  20s
  'scripts/test-hours.mjs',          //  19s
  'scripts/test-whats-new.mjs',      //  17s
  'scripts/test-day-logic.mjs',      //  16s
  'scripts/test-hints.mjs',          //  14s
  'scripts/test-midnight-session.mjs', // 10s
  'scripts/test-tabs.mjs',           //  12s
  'scripts/test-appearance.mjs',     //   9s
  'scripts/test-ledger.mjs',         //   9s (local, 2026-12-10)
  'scripts/test-history-day.mjs',    //   8s (local, 2026-12-10)
  'scripts/test-history-progress.mjs', // 6s (local, 2026-12-14)
  'scripts/test-history-review.mjs', //   7s (local, 2026-12-11)
  'scripts/test-history-week.mjs',   //   6s (local, 2026-12-11)
  'scripts/test-history-month.mjs',  //   4s (local, 2026-12-11)
  'scripts/test-history-insights.mjs', // 5s (local, 2026-12-11)
  'scripts/test-dock.mjs',           //   8s (6s on a Mac, 2026-12-10)
  'scripts/test-shared-time.mjs',    //   8s
  'scripts/test-focus-anything.mjs', //   9s (local, 2026-12-28)
  'scripts/test-focus-screen.mjs',   //   8s (local, 2026-12-24)
  'scripts/test-garden-page.mjs',    //   9s (local, 2026-12-25)
  'scripts/test-rollover.mjs',       //   5s
  'scripts/test-hand-times.mjs',     //   5s (local, 2026-12-26)
  'scripts/test-past-days.mjs',      //   6s (local, 2026-12-28)
  'scripts/test-sidebar.mjs',        //   3s (local, 2026-12-26)
  'scripts/test-quiet-today.mjs',    //   9s (local, 2026-12-16)
  'scripts/test-area-icons.mjs',     //   5s (local, 2026-12-15)
  'scripts/test-garden-core.mjs',    //  <1s, node only: no server, no browser (2026-12-16)
  'scripts/test-garden-today.mjs',   //   6s (local, 2026-12-23)
  'scripts/test-sky.mjs',            //  <1s (node only, no browser; 2026-12-16)
  'scripts/test-garden-meadow.mjs',  //  <1s (node only, no browser; 2026-12-28)
];

// Two suites on one port pass alone and kill each other's server when they
// happen to run together (two did, 2026-12-23).
const ports = new Map();
for (const suite of SUITES) {
  for (const [, port] of readFileSync(suite, 'utf8').matchAll(/runSuite\([^\n]*?, (\d{4}),/g)) {
    if (ports.has(port) && ports.get(port) !== suite) {
      console.error(`❌ ${suite} and ${ports.get(port)} both use port ${port}: give one its own.`);
      process.exit(1);
    }
    ports.set(port, suite);
  }
}

// On a Mac, which someone is using meanwhile: two at a time, and as "utility"
// work, which macOS keeps mostly on its efficient cores. Four at full priority
// had the fans at full speed (maintainer, 2026-12-28). Pages are drawn by the
// graphics chip there too (harness.mjs GPU), which saves far more.
const MAC = process.platform === 'darwin';
const JOBS = Math.max(1, Number(process.env.REGRESSION_JOBS) || (MAC ? 2 : Math.min(4, Math.floor(cpus().length / 2))));
const quietly = (cmd, args) => (MAC ? ['taskpolicy', ['-c', 'utility', cmd, ...args]] : [cmd, args]);

function run(suite) {
  return new Promise((resolve) => {
    const started = Date.now();
    let out = '';
    const child = spawn(...quietly(process.execPath, [suite]), { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('close', (code) => {
      const secs = Math.round((Date.now() - started) / 1000);
      took.push([secs, suite]);
      process.stdout.write(out.trimEnd() + `\n   (${suite}, ${secs}s)\n`);
      // On the PR's own page, so nobody has to dig through the log for it.
      if (code !== 0 && process.env.GITHUB_ACTIONS) {
        const what = out.split('\n').filter((l) => l.includes('✗')).map((l) => l.trim()).join('%0A');
        process.stdout.write(`::error title=${suite}::${what || 'failed'}\n`);
      }
      resolve(code);
    });
  });
}

const took = []; // [seconds, suite]
const started = Date.now();
const failed = [];
// SHARD=2/3: the second of three machines' share (ci.yml). Dealt out from the
// longest down, turning round at each end, so each gets about as much to do.
const [shard, shards] = (process.env.SHARD || '1/1').split('/').map(Number);
if (!(shard >= 1 && shard <= shards)) {
  console.error(`❌ SHARD=${process.env.SHARD}: expected something like 2/3.`);
  process.exit(1);
}
const mine = SUITES.filter((_, i) => {
  const at = i % shards;
  return (Math.floor(i / shards) % 2 ? shards - 1 - at : at) === shard - 1;
});
const queue = [...mine];
await Promise.all(Array.from({ length: JOBS }, async () => {
  while (queue.length) {
    const suite = queue.shift();
    if (await run(suite) !== 0) failed.push(suite);
  }
}));

console.log('\n' + '─'.repeat(52));
console.log(`${mine.length} suites${shards > 1 ? ` (share ${shard} of ${shards})` : ''}, ${JOBS} at a time, ${Math.round((Date.now() - started) / 1000)}s`);
console.log(`Slowest: ${took.sort((a, b) => b[0] - a[0]).slice(0, 6).map(([s, name]) => `${name.slice('scripts/test-'.length, -'.mjs'.length)} ${s}s`).join(', ')}`);
if (failed.length) {
  console.error(`❌ ${failed.length}/${mine.length} suite(s) failed:`);
  failed.forEach((f) => console.error(`   ${f}`));
  process.exit(1);
}
console.log(`✅ All ${mine.length} regression suites passed.`);
