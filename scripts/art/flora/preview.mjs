// One plant, large, to a picture. See preview.html for what the query takes.
//   node scripts/art/flora/preview.mjs "sp=dawnpane&z=2&px=6&col=fb5607" out.png
import { open } from '../lib.mjs';

const [query = '', out = 'plant.png'] = process.argv.slice(2), s = await open();
try {
  await s.page.goto(`${s.base}/flora/preview.html?${query}`);
  await s.page.waitForFunction(() => window.ready === true);
  await s.page.screenshot({ path: out, fullPage: true });
} finally { await s.close(); }
