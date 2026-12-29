// The garden's plants → art/flora/ (sprites/ and manifest.json). See ../README.md.
//   node scripts/art/flora/bake.mjs [--only=dawnpane,seed] [--out=folder] [--density=2] [--samples=384] [--q=82]
// Renders in Chromium on the GPU, encodes WebP with Pillow (encode.py).
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process'; import { ART, HERE, open, option as arg } from '../lib.mjs';
const FOCUS = 2.5; // times the normal density
const only = arg('only', '').split(',').filter(Boolean), px = +arg('density', 2), samples = +arg('samples', 384), q = arg('q', '82'), out = path.resolve(arg('out', path.join(ART, 'flora')));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flora-')), t0 = Date.now(), jobs = [];
const s = await open();
try {
  await s.page.goto(`${s.base}/flora/bake.html`); await s.page.waitForFunction(() => window.ready); const SPECIES = await s.page.evaluate(() => window.SPECIES);
  const list = []; for (const sp of SPECIES) for (const z of [0, 1, 2]) for (const st of ['healthy', 'wilting', 'withered']) list.push([sp, z, st, `${sp}-${z}${st === 'healthy' ? '' : '-' + st}`]);
  list.push(['seed', 0, 'healthy', 'seed'], ['seedling', 0, 'healthy', 'seedling']);
  // the same young plants again, dense enough for focus mode, which shows them about 2.5 times larger
  for (const sp of [...SPECIES, 'seed', 'seedling']) list.push([sp, 0, 'healthy', (sp.startsWith('seed') ? sp : sp + '-0') + '@focus', FOCUS]);
  for (const [sp, z, st, key, dense = 1] of list) {
    if (only.length && !only.includes(sp)) continue;
    const r = await s.page.evaluate(a => window.bakeOne(...a), [sp, z, st, { px: px * dense, samples }]);
    const j = { key, scale: 1 / (px * dense), w: r.w, h: r.h, baseX: r.baseX, baseY: r.baseY, perches: r.perches };
    for (const k of ['src', 'solid', 'mask', 'glow']) if (r[k]) { j[k] = path.join(tmp, `${key}.${k}.png`); fs.writeFileSync(j[k], Buffer.from(r[k].split(',')[1], 'base64')); }
    jobs.push(j);
  }
} finally { await s.close(); }
fs.writeFileSync(path.join(tmp, 'jobs.json'), JSON.stringify({ jobs, pin: px === 2, merge: only.length > 0, q: +q }));
process.stdout.write(execFileSync('python3', [path.join(HERE, 'flora/encode.py'), tmp, out])); fs.rmSync(tmp, { recursive: true });
console.log(`${jobs.length} plants in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
