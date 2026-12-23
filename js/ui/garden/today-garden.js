// UI: the garden across the top of Today.
//
// It belongs to the page, not to a card: cards can be dragged anywhere, so a
// garden standing on one would wander with it (maintainer, 2026-12-22). It is
// decoration in the best sense: aria-hidden, no clicks, and it scrolls away
// with the page. What the plants are is computed by garden-data.js; which of
// them show, by showcase.js; where, by clearing.js; scene.js paints.
//
// It must never cost what it doesn't show: the animation stops when the tab
// is hidden, when it's scrolled away, on History, during a focus session, and
// under "reduce motion" (one still picture).

import { currentGarden } from './garden-data.js';
import { showcase } from './showcase.js';
import { clearing } from './clearing.js';
import { createScene, skyLight } from './scene.js';
import { createWind } from './wind.js';
import { stream as randomStream } from './rng.js';
import { loadFlora } from './tint.js';
import { currentPlace } from '../place.js';
import { isMobileLayout } from '../sidebar.js';

const GUTTER = 40;             // #main-content's left padding: the scene starts at its edge
const CLOCK_ROOM = 222;        // from the scene's left edge to where plants may start
const SIZE = { desktop: { ground: 137, H: 212 }, phone: { ground: 84, H: 118 } };
const FRAME_MS = 32;           // about 30 a second: sway is slow, and this halves the work
const LIGHT_MS = 5 * 60 * 1000; // how often the sun and moon move
const SETTLE_MS = 150;         // one rebuild for a burst of changes (a drag, a resize)

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;

let ctx = null;
let canvas = null;
let wind = null;
let scene = null;
let shown = '';      // what the scene was made from, to skip a rebuild that changes nothing
let onScreen = true;
let raf = 0, last = 0, timer = null, building = 0;

// { getFocusIds, getCategoryById }
export function initTodayGarden(c) {
  ctx = c;
  const host = document.createElement('div');
  host.className = 'garden-scene';
  host.setAttribute('aria-hidden', 'true');
  canvas = document.createElement('canvas');
  host.append(canvas);
  document.getElementById('app').prepend(host);
  wind = createWind({ rng: randomStream(Date.now()), width: () => canvas.clientWidth || 1000 });

  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; play(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshGarden(); play(); });
  // The theme, the view and a focus session are all marked on <html>.
  new MutationObserver(() => { refreshGarden(); play(); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-view', 'class'] });
  // The page's own width: a window resize, and the areas panel opening.
  new ResizeObserver(refreshGarden).observe(document.getElementById('today-view'));
  reduced.addEventListener('change', play);
  setInterval(() => { if (!document.hidden) refreshGarden(); }, LIGHT_MS);
  refreshGarden();
}

// Called whenever something the garden shows may have changed (hours, focus
// areas, the day). Cheap to call: it waits for things to settle, and draws
// again only if the picture would differ.
export function refreshGarden() {
  if (!ctx) return;
  clearTimeout(timer);
  timer = setTimeout(build, SETTLE_MS);
}

const visible = () => root.dataset.view !== 'history';

async function build() {
  if (!visible()) return; // built when Today is next shown (the data-view observer)
  const phone = isMobileLayout();
  const left = document.getElementById('col-left').getBoundingClientRect();
  const right = document.getElementById('col-right').getBoundingClientRect();
  const x0 = phone ? 0 : Math.round(left.left - GUTTER);
  const W = Math.round(root.clientWidth - x0);
  if (W <= 0 || !left.width) return;
  const stacked = right.left - left.left < 50;
  const { ground, H } = SIZE[phone ? 'phone' : 'desktop'];

  const garden = currentGarden();
  const cats = ctx.getFocusIds().map(ctx.getCategoryById).filter(c => c && !c.deleted && !c.archived);
  const layout = clearing({
    W, ground, phone, n: cats.length, clear: CLOCK_ROOM,
    gapX: stacked ? null : (left.right + right.left) / 2 - x0,
  });
  const areas = cats.map(c => ({
    color: c.color,
    items: showcase(garden && garden.plots.find(p => p.areaId === c.id), layout.perArea),
  }));
  const place = currentPlace(), dark = root.dataset.theme === 'dark';
  const slot = Math.floor(Date.now() / LIGHT_MS);
  const wanted = JSON.stringify([W, x0, phone, stacked, dark, slot, place.lat, place.lon, areas]);
  if (wanted === shown) return;

  const mine = ++building;
  let artMissing = false;
  try {
    await loadFlora(areas.flatMap(a => a.items.map(i => i.key)));
  } catch {
    // Offline before the art was cached: the ground and the sky still show
    // (missing plants are left out), and the next change tries again.
    artMissing = true;
  }
  if (mine !== building) return; // a newer build overtook this one while the art loaded
  shown = artMissing ? '' : wanted;
  canvas.parentElement.style.left = `${x0}px`;
  scene = createScene({
    canvas, W, H, phone, dark, areas, layout,
    bg: pageColor(), sky: skyLight(new Date(), place), wind: (x, t) => (reduced.matches ? 0 : wind.wind(x, t)),
  });
  scene.frame(performance.now() / 1000);
  canvas.dataset.plants = String(areas.reduce((n, a) => n + a.items.length, 0)); // for the tests: what's drawn
  play();
}

const pageColor = () => getComputedStyle(root).getPropertyValue('--bg-rgb').split(',').map(Number);

function play() {
  cancelAnimationFrame(raf);
  raf = 0;
  if (scene && onScreen && visible() && !document.hidden && !reduced.matches
    && !root.classList.contains('focus-fullscreen-open')) raf = requestAnimationFrame(loop);
}

function loop(ms) {
  raf = requestAnimationFrame(loop);
  if (ms - last < FRAME_MS && ms >= last) return;
  last = ms;
  scene.frame(ms / 1000);
}
