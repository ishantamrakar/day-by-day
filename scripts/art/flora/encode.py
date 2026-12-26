"""PNG layers from bake.mjs -> trimmed WebP + manifest.json. Needs Pillow and numpy."""
import json, sys, os, glob
import numpy as np
from PIL import Image
tmp, flora = sys.argv[1:3]
cfg = json.load(open(os.path.join(tmp, 'jobs.json'))); out = os.path.join(flora, 'sprites'); mpath = os.path.join(flora, 'manifest.json')
os.makedirs(out, exist_ok=True)
# frames.json pins the crop, base and perches of plants already in use, so restyling the glass never moves anything in the
# app. Shape changed on purpose? Delete its key there and the frame is measured afresh.
pins = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frames.json'))) if cfg['pin'] else {}
sprites = json.load(open(mpath))['sprites'] if cfg['merge'] and os.path.exists(mpath) else {}
if not cfg['merge']:
    for f in glob.glob(os.path.join(out, '*.webp')): os.remove(f)

def bleed(a, n=10):
    """Carry edge colour out under the transparent pixels, or lossy WebP and scaling pull in a dark fringe."""
    rgb = a[..., :3].astype(np.float32); m = (a[..., 3] > 8).astype(np.float32); rgb *= m[..., None]
    for _ in range(n):
        s = np.zeros_like(rgb); w = np.zeros_like(m)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): s += np.roll(rgb, (dy, dx), (0, 1)); w += np.roll(m, (dy, dx), (0, 1))
        new = (m == 0) & (w > 0); rgb[new] = s[new] / w[new][:, None]; m[new] = 1
    fill = rgb[m > 0].mean(0) if m.any() else 128
    rgb[m == 0] = fill; r = a.copy(); r[..., :3] = np.clip(rgb + .5, 0, 255); return r

total = {}
for j in cfg['jobs']:
    L = {k: np.array(Image.open(j[k]).convert('RGBA')) for k in ('src', 'solid', 'mask', 'glow') if k in j}
    al = np.max([L[k][..., 3] for k in L if k != 'mask'], 0); ys, xs = np.where(al > 3)
    x0, x1, y0, y1 = max(0, xs.min() - 1), min(j['w'], xs.max() + 2), max(0, ys.min() - 1), min(j['h'], max(ys.max() + 2, j['baseY'] + 1))
    pin = pins.get(j['key'])
    if pin:
        x0, y0 = int(j['baseX']) - pin['baseX'], int(j['baseY']) - pin['baseY']; x1, y1 = x0 + pin['w'], y0 + pin['h']
        m = 40; L = {k: np.pad(a, ((m, m), (m, m), (0, 0))) for k, a in L.items()}; big = np.pad(al, m); cut = big.astype(int).copy(); x0 += m; x1 += m; y0 += m; y1 += m; cut[y0:y1, x0:x1] = 0
        j['baseX'] += m; j['baseY'] += m
        if (cut > 40).sum() > 3: print('  cropped by its pinned frame:', j['key'], int((cut > 40).sum()), 'px, rows', np.where((cut > 40).any(1))[0][[0, -1]] - y0, 'cols', np.where((cut > 40).any(0))[0][[0, -1]] - x0, 'of', pin['w'], pin['h'])
    e = {}
    for k, a in L.items():
        a = a[y0:y1, x0:x1]; name = f"{j['key']}{'' if k == 'src' else '-' + k}.webp"; f = os.path.join(out, name)
        if k == 'mask':  # opaque, soft-edged; small: colour identity only
            Image.fromarray(bleed(a)[..., :3]).save(f, 'WEBP', quality=60, method=6)
        else:
            Image.fromarray(bleed(a)).save(f, 'WEBP', quality=cfg['q'] if k != 'glow' else 60, alpha_quality=80 if k != 'glow' else 100, method=6, exact=True)
        e[k] = 'sprites/' + name; total[k] = total.get(k, 0) + os.path.getsize(f)
    # perches: in frame, on something solid enough to hold a bird, not on top of each other
    a = L['src'][y0:y1, x0:x1, 3]; ps = []
    for x, y in j['perches']:
        x, y = x - x0, y - y0; xi = int(np.clip(x, 0, a.shape[1] - 1)); lo, hi = max(0, int(y) - 14), min(a.shape[0], int(y) + 15)
        col = a[lo:hi, max(0, xi - 1):xi + 2].max(1) if hi > lo else np.zeros(0); hit = np.where(col > 150)[0]
        if len(hit): y = lo + hit[np.argmin(np.abs(hit + lo - y))]; # settle on the glass
        else: continue
        while y > 0 and y > lo - 6 and a[int(y) - 1, xi] > 150 and (y - lo) < 60 and lo - y < 6: y -= 1  # up to its upper edge
        if y > a.shape[0] * .9 or any(abs(x - q[0]) + abs(y - q[1]) < 18 for q in ps): continue
        ps.append([round(float(x), 1), round(float(y), 1)])
    ps.sort(key=lambda p: p[1]); bx, by = int(j['baseX'] - x0), int(j['baseY'] - y0)
    if pin: ps = pin['perches']
    if '@' in j['key']: # a denser copy perches exactly where the plain one does
        o = sprites[j['key'].split('@')[0]]; r = o['scale'] / j['scale']; ps = [[round((p[0] - o['baseX']) * r + bx, 1), round((p[1] - o['baseY']) * r + by, 1)] for p in o['perches']]
    sprites[j['key']] = {'src': e['src'], 'w': int(x1 - x0), 'h': int(y1 - y0), 'baseX': bx, 'baseY': by, 'scale': j['scale'], 'perches': ps[:6], **{k: e[k] for k in ('glow', 'solid', 'mask') if k in e}}
# "lost" is drawn at runtime from the healthy bake: an entry, but no file
for k in [k for k in sprites if len(k.split('-')) == 2 and '@' not in k and 'src' in sprites[k]]:
    h = sprites[k]; sprites[k + '-lost'] = {**{q: h[q] for q in ('src', 'w', 'h', 'baseX', 'baseY', 'scale')}, 'perches': []}
json.dump({'sprites': sprites}, open(mpath, 'w'), indent=0, separators=(',', ':'))
files = glob.glob(os.path.join(out, '*.webp')); print({k: f'{v/1024:.0f} KB' for k, v in total.items()}, f'| all {len(files)} files {sum(map(os.path.getsize, files))/1024:.0f} KB, manifest {os.path.getsize(mpath)/1024:.0f} KB')
