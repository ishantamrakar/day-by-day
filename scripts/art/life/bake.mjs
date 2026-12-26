// The garden's creatures → art/life/ (WebP atlases, light and dark, and
// creatures.json). See ../README.md.
//   node scripts/art/life/bake.mjs [name…] [--out=folder]
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ART, open, option } from '../lib.mjs';

const out = path.resolve(option('out', path.join(ART, 'life'))), list = path.join(out, 'creatures.json');
mkdirSync(out, { recursive: true });
const s = await open();
try {
  await s.page.goto(`${s.base}/life/bake.html`);
  await s.page.waitForFunction(() => window.ready);
  const named = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const names = named.length ? named : await s.page.evaluate(async () => Object.keys((await import('./creatures3d.js')).CREATURES));
  const all = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')) : {};
  for (const name of names) {
    const r = await s.page.evaluate((n) => window.bake(n), name), src = {};
    for (const theme of ['light', 'dark']) {
      src[theme] = `${name}-${theme}.webp`;
      writeFileSync(path.join(out, src[theme]), Buffer.from(r.src[theme].split(',')[1], 'base64'));
    }
    all[name] = { src, ...r.meta };
    const kb = Object.values(src).map((f) => (statSync(path.join(out, f)).size / 1024).toFixed(0)).join('/');
    console.log(`${name}: ${r.meta.frames} frames, ${kb} KB${r.clipped ? '  CUT OFF by its frame' : ''}`);
  }
  writeFileSync(list, JSON.stringify(all, null, 1));
} finally { await s.close(); }
