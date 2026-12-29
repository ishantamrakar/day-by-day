/* Measures the two curves in js/ui/garden/tint.js:  node scripts/art/flora/fit.mjs
   Renders five plants in neutral glass and in eight real colours, then
   fit.py regresses one against the other. Run it if the renderer's glass or
   light changes, and copy the printed A (DEPTH) and B (SHADE) into tint.js. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { HERE, open } from '../lib.mjs';
const O = fs.mkdtempSync(path.join(os.tmpdir(), 'florafit-')), s = await open(), put = (n, r) => fs.writeFileSync(`${O}/fit-${n}.png`, Buffer.from(r.src.split(',')[1], 'base64'));
try {
  await s.page.goto(s.base + '/flora/bake.html'); await s.page.waitForFunction(() => window.ready);
  for (const [sp, z] of [['dawnpane', 2], ['heirloom', 2], ['evenleaf', 1], ['hearthorb', 2], ['spirereed', 2]]) {
    put(sp + '-n', await s.page.evaluate(a => window.bakeOne(...a), [sp, z, 'healthy', {}]));
    for (const c of ['3a86ff', '9b5de5', 'fb5607', 'f9c74f', '40916c', '1d3a8f', 'f72585', 'ffe08a']) put(`${sp}-${c}`, await s.page.evaluate(a => window.bakeDirect(...a), [sp, z, '#' + c, {}]));
  }
} finally { await s.close(); }
process.stdout.write(execFileSync('python3', [path.join(HERE, 'flora/fit.py'), O + '/'])); fs.rmSync(O, { recursive: true });
