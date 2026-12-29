// UI: the baked glass plants (art/flora/) and their colours.
//
//   await loadFlora(['dawnpane-2', 'seedling']);
//   ctx.drawImage(tinted('dawnpane-2', '#9b5de5', 'dark'), x, y, w * scale, h * scale);
//
// How the colour works. The bake is one neutral grey glass. Glass absorbs by
// Beer-Lambert: light through depth d keeps colour^d of each channel. So a
// grey level says how deep the glass is there, and ramp() below turns that
// into the area's colour at the same depth. White stays white for every
// colour, because its depth is 0; thick glass, rims and stems come out deeper
// and richer. It is a 256-entry table per colour: a plant is one pass over
// its pixels, once, and then cached.
//
// The curves and looks below were measured against the bake (2026-12-22), not
// chosen by eye: changing one changes every plant in every colour.

const ART = new URL('../../../art/', import.meta.url);
const FLOOR = .02;                   // no channel absorbs everything: pure primaries would go flat
const luts = new Map();



const rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
const lin = v => Math.pow(v, 2.2), enc = v => Math.pow(v, 1 / 2.2), mix = (a, b, t) => a + (b - a) * t;
const luma = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/* Braidstem's second vine, when the caller has no second area: the colour
   leaned toward amber, or toward blue if it is already warm. */
export function companion(hex) {
  const c = rgb(hex), warm = c[0] > c[2] && c[1] > .35, to = warm ? [.23, .60, .95] : [1, .62, .11];
  return '#' + c.map((v, i) => Math.round(mix(v, to[i], .72) * 255).toString(16).padStart(2, '0')).join('');
}

/* 256 greys -> rgb. In coloured glass a grey level g comes out, per channel c,
   very nearly as  exp(SHADE(g)) * c ^ DEPTH(g).  DEPTH is how much of g is
   glass (colour), SHADE how much is plain shadow. Both curves are measured, not
   guessed: scripts/art/flora/fit.mjs renders plants in eight real colours and regresses
   them against the neutral bake. Knots every 16 greys, 48..240. */
const DEPTH = [.60, .62, .63, .66, .64, .59, .56, .53, .49, .47, .42, .36, .23];
const SHADE = [-2.65, -2.16, -1.71, -1.28, -.99, -.78, -.61, -.45, -.31, -.18, -.08, 0, .04];
const knot = (K, i) => { const x = Math.max(0, Math.min(12, (i - 48) / 16)), k = Math.min(11, Math.floor(x)); return mix(K[k], K[k + 1], x - k); };

export function ramp(hex, theme = 'light', state = '') {
  const key = hex + theme + state; if (luts.has(key)) return luts.get(key);
  const L = LOOKS[theme] || LOOKS.light, S = STATES[state] || STATES[''];
  let c = rgb(hex); const g0 = luma(c); c = c.map(v => mix(v, g0, S.grey)); c = c.map((v, i) => mix(v, S.to[i], S.toward));
  const t = c.map(v => Math.min(.955, Math.max(FLOOR, lin(v)))), Y = luma(t);
  // pale colours need more depth to hold their edge on a pale page; dark ones less, or they close up
  const pale = Math.max(0, Math.min(1, (Y - .35) / .35)), murk = Math.max(0, Math.min(1, (.10 - Y) / .08));
  // yellow shaded with grey turns olive; real amber glass only gets deeper, so warm pale colours take less shadow
  const amber = Math.max(0, Math.min(1, (Math.min(t[0], t[1] * 1.6) - t[2]) * 1.5)), shadeK = L.shade * (1 - (L.amber ?? .38) * amber);
  const rich = L.rich * (1 + L.pale * pale - L.murk * murk), out = new Uint8ClampedArray(768);
  for (let i = 0; i < 256; i++) {
    const fade = i < L.white ? 1 : (255 - i) / (255 - L.white); // glints run out to pure white
    const deep = knot(DEPTH, i) * rich * fade, sh = Math.exp((knot(SHADE, i) + (i < 48 ? (i - 48) * .05 : 0)) * shadeK * fade);
    for (let j = 0; j < 3; j++) out[i * 3 + j] = 255 * Math.min(1, enc(Math.pow(t[j], deep) * sh) * L.gain + (1 - L.gain) * Math.pow(i / 255, 6));
  }
  luts.set(key, out); return out;
}
/* One bake serves both themes; one ramp does not. On a dark page the measured
   curves leave trunks and shaded glass too close to the page, and the lit
   side glares: dark opens the shadows and takes a little off the top. `alpha`
   (<1) thickens thin glass and `clear` deepens its colour. Both are small on
   purpose: over black, clear glass goes grey without them and turns into solid
   ruby with much more (it did at alpha .62, clear .50). */
export const LOOKS = {
  measured: { rich: 1, pale: 0, murk: 0, shade: 1, amber: 0, gain: 1, white: 240, alpha: 1, clear: 0 },   // the direct bake, for sheet-tint
  light: { rich: 1.42, pale: .55, murk: .15, shade: .84, gain: 1, white: 234, alpha: 1, clear: .15 },
  dark: { rich: 1.35, pale: .15, murk: .50, shade: .66, gain: .96, white: 234, alpha: .68, clear: .24 },
};
/* wilting and withered have their own drooping bakes; this is only their colour */
export const STATES = {
  '': { grey: 0, to: [0, 0, 0], toward: 0 },
  wilting: { grey: .34, to: [.62, .56, .40], toward: .16 },
  withered: { grey: .82, to: [.66, .69, .66], toward: .50 },
};

/* A lost plant is an empty outline of itself: the healthy bake with its body
   taken out, keeping rims, veins and stems. Collection only. */
function ghost(im, A, theme) {
  const { width: w, height: h, data: d } = im, a = new Uint8Array(w * h), g = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { a[i] = d[i * 4 + 3]; g[i] = d[i * 4 + 1]; }
  const dark = theme === 'dark', col = [0, 1, 2].map(j => mix(A[(dark ? 185 : 120) * 3 + j], dark ? 215 : 110, .35));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y ? i - w : i, b = y < h - 1 ? i + w : i;
    const ea = Math.hypot(a[l] - a[r], a[u] - a[b]) / 255, eg = Math.hypot(g[l] - g[r], g[u] - g[b]) / 255 * (a[i] / 255);
    const v = Math.min(1, ea * .62 + Math.max(0, eg - .10) * .95) * .72 + .08 * a[i] / 255;
    for (let j = 0; j < 3; j++) d[i * 4 + j] = col[j]; d[i * 4 + 3] = v * 255;
  }
}

// One set of bakes: its pictures, and what's been coloured from them.
function makeFlora(folder) {
  const dir = new URL(`${folder}/`, ART), images = new Map(), cache = new Map();
  let man = null;

  // Loads what these plants need and nothing else: the whole set is over a
  // megabyte and a scene shows a dozen. Safe to call again; a key the art
  // doesn't have is ignored (sprite() then gives undefined).
  async function loadFlora(keys) {
    if (!man) man = (await (await fetch(new URL('manifest.json', dir))).json()).sprites;
    const files = new Set();
    for (const key of keys) {
      const s = man[key];
      if (!s) continue;
      for (const f of [s.src, s.glow, s.solid, s.mask]) if (f && !images.has(f)) files.add(f);
    }
    const get = async f => {
      const im = new Image();
      im.src = new URL(f, dir).href;
      await im.decode();
      images.set(f, im);
    };
    // Twice, as one hiccup in the network is common. It rejects if any is still
    // missing, but only once the rest are in.
    const lost = (await Promise.allSettled([...files].map(f => get(f).catch(() => get(f))))).find(r => r.reason);
    if (lost) throw lost.reason;
  }
  // Only once its pictures are here: drawing one that hadn't come threw, and the
  // whole Garden page stopped half drawn (2026-12-29).
  const sprite = key => {
    const s = man ? man[key] : undefined;
    return s && [s.src, s.glow, s.solid, s.mask].every(f => !f || images.has(f)) ? s : undefined;
  };

  /* key: "<species>-<size>[-<state>]". areaColor: "#rrggbb", or
     ["#rrggbb", "#rrggbb"] for a Braidstem shared by two areas. Cached. */
  function tinted(key, areaColor, theme = 'light') {
    const [c1, c2] = Array.isArray(areaColor) ? areaColor : [areaColor, null];
    const id = `${key}|${c1}|${c2 || ''}|${theme}`; if (cache.has(id)) return cache.get(id);
    const s = sprite(key); if (!s) throw new Error('flora: no sprite ' + key);
    const state = key.split('-')[2] || '', c = canvas(s.w, s.h), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(images.get(s.src), 0, 0);
    const im = x.getImageData(0, 0, s.w, s.h), d = im.data;
    if (state === 'lost') ghost(im, ramp(c1, theme), theme);
    else {
      const A = ramp(c1, theme, state); let M = null, B = null;
      if (s.mask) { const m = canvas(s.w, s.h).getContext('2d', { willReadFrequently: true }); m.drawImage(images.get(s.mask), 0, 0); M = m.getImageData(0, 0, s.w, s.h).data; B = ramp(c2 || companion(c1), theme, state); }
      const { alpha: pw, clear } = LOOKS[theme] || LOOKS.light, O = new Uint8ClampedArray(256).map((_, i) => 255 * Math.pow(i / 255, pw));
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3]; if (!a) continue; d[i + 3] = O[a];
        const g = Math.max(0, Math.round(d[i + 1] - Math.max(0, 205 - a) * clear)) * 3; // nearly clear glass keeps some colour, or it greys the page behind it
        if (M) { const m = M[i + 1] / 255; for (let j = 0; j < 3; j++) d[i + j] = A[g + j] + (B[g + j] - A[g + j]) * m; }
        else { d[i] = A[g]; d[i + 1] = A[g + 1]; d[i + 2] = A[g + 2]; }
      }
    }
    x.putImageData(im, 0, 0);
    if (s.solid && state !== 'lost') { if (state === 'withered') x.globalAlpha = .55; x.drawImage(images.get(s.solid), 0, 0); x.globalAlpha = 1; }
    cache.set(id, c); return c;
  }

  /* The untinted light of a lantern (or a seed): an image the same size as the
     plant. Draw it over the plant, plainly (source-over), at an opacity that
     rises at dusk. Not additive: warm light added to blue glass goes white.
     null for plants that do not glow. */
  const glow = key => { const s = sprite(key); return s && s.glow ? images.get(s.glow) : null; };

  return { loadFlora, sprite, tinted, glow };
}

export const { loadFlora, sprite, tinted, glow } = makeFlora('flora');
// The same plants baked larger, for the Garden page, where a near tree is about
// 300px. Several times the bytes: nothing else may load them.
export const largeFlora = makeFlora('flora-large');
