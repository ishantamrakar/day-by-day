// The bakes' page: this folder served on a free port, and a Chromium on the
// real GPU (WebGL on the software renderer is slow, and draws glass slightly
// differently). close() closes both.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ART = path.resolve(HERE, '../../art');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

// --name=value from the command line.
export const option = (name, or) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : or;
};

export async function open({ width = 1600, height = 1000, dpr = 1 } = {}) {
  const server = http.createServer((req, res) => {
    if (req.url === '/favicon.ico') { res.writeHead(204).end(); return; }
    const f = path.join(HERE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!f.startsWith(HERE + path.sep) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(f).pipe(res);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  // Metal is the Mac's; elsewhere Chromium picks.
  const args = ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])];
  const browser = await chromium.launch({ channel: 'chromium', args });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 1500)); });
  return {
    page,
    base: `http://127.0.0.1:${server.address().port}`,
    close: async () => { await browser.close(); server.closeAllConnections(); server.close(); },
  };
}
