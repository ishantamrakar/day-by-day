// UI: a plant's picture, bent by the wind the way a stem bends: drawn in thin
// slices, each pushed further than the one below it. x, y, lean in canvas px;
// lean is how far the very top moves. y0, y1: only the slices between these.
export function drawBent(g, img, x, y, lean, y0 = -Infinity, y1 = Infinity) {
  // Upright, as they mostly are between gusts, is one picture, not seventy slices.
  if (Math.abs(lean) < .5) { g.drawImage(img, Math.round(x), Math.round(y)); return; }
  const tall = img.height, step = Math.max(2, Math.round(tall / 70));
  for (let top = 0; top < tall; top += step) {
    if (y + top + step < y0 || y + top > y1) continue;
    const h = Math.min(step, tall - top), dx = lean * (1 - top / tall) ** 1.8;
    g.drawImage(img, 0, top, img.width, h, Math.round(x + dx), Math.round(y) + top, img.width, h);
  }
}
