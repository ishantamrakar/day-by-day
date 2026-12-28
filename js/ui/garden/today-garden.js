// UI: the garden across the top of Today.
//
// It belongs to the page, not to a card: cards can be dragged anywhere, so a
// garden standing on one would wander with it (maintainer, 2026-12-22). It is
// decoration in the best sense: aria-hidden, no clicks, and it scrolls away
// with the page. What the plants are is computed by garden-data.js; which of
// them show, by showcase.js; where, by clearing.js; scene.js paints; life.js
// brings the creatures.
//
// It must never cost what it doesn't show: the animation stops when the tab
// is hidden, when it's scrolled away, on another page, during a focus session, and
// under "reduce motion" (one still picture).

import { currentGarden } from './garden-data.js';
import { showcase } from './showcase.js';
import { clearing } from './clearing.js';
import { createScene, skyLight } from './scene.js';
import { createWind } from './wind.js';
import { stream as randomStream } from './rng.js';
import { createLife } from './life.js';
import { loadFlora } from './tint.js';
import { season } from '../../core/sky.js';
import { VISITORS_KEY } from '../../core/keys.js';
import { storageGet, storageSet } from '../../platform/storage.js';
import { currentPlace } from '../place.js';
import { isMobileLayout } from '../sidebar.js';

const GUTTER = 40;             // #main-content's left padding: the scene starts at its edge
const CLOCK_ROOM = 222;        // from the scene's left edge to where plants may start
const SIZE = { desktop: { ground: 137, H: 212 }, phone: { ground: 84, H: 118 } };
const FRAME_MS = 32;           // about 30 a second: sway is slow, and this halves the work
const LIGHT_MS = 5 * 60 * 1000; // how often the sun and moon move
const AWAY_MS = 10 * 60 * 1000; // gone this long, you're greeted again
const SETTLE_MS = 150;         // one rebuild for a burst of changes (a drag, a resize)

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;

let ctx = null;
let canvas = null;
let wind = null;
let scene = null;
let life = null;
let front = null;    // the creatures' layer, over the plants
let stage = '';      // what the creatures' stage was built for: another needs a new one
let layout = null;
let stopped = null;  // when the garden last stopped moving
let shown = '';      // what the scene was made from, to skip a rebuild that changes nothing
let size = null;     // the room the scene has now: room(), and n areas
let onScreen = true;
let raf = 0, last = 0, timer = null, building = 0;

// { getFocusIds, getCategoryById }
export function initTodayGarden(c) {
  ctx = c;
  const host = document.createElement('div');
  host.className = 'garden-scene';
  host.setAttribute('aria-hidden', 'true');
  canvas = document.createElement('canvas');
  front = document.createElement('div');
  front.className = 'garden-life';
  host.append(canvas, front);
  document.getElementById('app').prepend(host);
  // Gusts, and still air between them (maintainer, 2026-12-28): the clouds, the
  // stream and the motes keep it from looking frozen.
  wind = createWind({ rng: randomStream(Date.now()), width: () => canvas.clientWidth || 1000, gusts: true });

  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; play(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshGarden(); play(); });
  // The theme, the view and a focus session are all marked on <html>.
  new MutationObserver(() => { refreshGarden(); play(); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-view', 'class'] });
  // The page's own width: a window resize, and the areas panel opening. The
  // garden moves over with it, frame by frame, and is painted anew once it stops.
  new ResizeObserver(() => { follow(); refreshGarden(); }).observe(document.getElementById('today-view'));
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

const visible = () => root.dataset.view === 'today';

// Where the page leaves room for the garden, or null while there is no page.
function room() {
  const phone = isMobileLayout();
  const left = document.getElementById('col-left').getBoundingClientRect();
  const right = document.getElementById('col-right').getBoundingClientRect();
  const x0 = phone ? 0 : Math.round(left.left - GUTTER);
  const W = Math.round(root.clientWidth - x0);
  if (W <= 0 || !left.width) return null;
  const stacked = right.left - left.left < 50;
  return { phone, x0, W, stacked, ...SIZE[phone ? 'phone' : 'desktop'], gapX: stacked ? null : (left.right + right.left) / 2 - x0 };
}
const layOut = ({ W, ground, phone, gapX }, n) => clearing({ W, ground, phone, n, clear: CLOCK_ROOM, gapX });

function follow() {
  if (!scene || !visible()) return;
  const at = room();
  if (!at || (at.W === size.W && at.x0 === size.x0)) return;
  const next = layOut(at, size.n);
  // Another arrangement altogether (a much narrower window): build() does it.
  if (next.kind !== layout.kind) return;
  size = { ...at, n: size.n };
  layout = next;
  canvas.parentElement.style.left = `${at.x0}px`;
  scene.follow(at.W, layout);
  scene.frame(performance.now() / 1000);
  life.move();
  life.draw();
}

async function build() {
  if (!visible()) return; // built when Today is next shown (the data-view observer)
  const at = room();
  if (!at) return;
  const { phone, x0, W, stacked, H, ground } = at;

  const garden = currentGarden();
  const cats = ctx.getFocusIds().map(ctx.getCategoryById).filter(c => c && !c.deleted && !c.archived);
  const next = layOut(at, cats.length);
  const areas = cats.map(c => ({
    color: c.color,
    items: showcase(garden && garden.plots.find(p => p.areaId === c.id), next.perArea),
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
  const still = room();
  if (!still || still.W !== W || still.x0 !== x0) { refreshGarden(); return; } // the page moved meanwhile
  shown = artMissing ? '' : wanted;
  // Only a picture of the same size can melt into this one.
  const was = scene && !reduced.matches && size.W === W && size.H === H ? copyOf(canvas) : null;
  size = { ...at, n: cats.length };
  layout = next;
  canvas.parentElement.style.left = `${x0}px`;
  scene = createScene({
    canvas, was, W, H, phone, dark, areas, layout,
    bg: pageColor(), sky: skyLight(new Date(), place), wind: (x, t, who) => (reduced.matches ? 0 : wind.wind(x, t, who)),
  });
  // The creatures keep clear of the clock: their stage starts beside it.
  const edge = phone ? 0 : CLOCK_ROOM;
  front.style.left = `${edge}px`;
  // Whoever is here stands against the low sun too, like the plants.
  front.style.filter = scene.gold ? `brightness(${1 - .32 * scene.gold}) sepia(${.22 * scene.gold})` : '';
  // A wider page, another theme, a plant that has grown: whoever is here stays
  // (opening the areas panel sent them all away: maintainer, 2026-12-25).
  if (stage === `${phone}`) life.move();
  else {
    stage = `${phone}`;
    if (life) life.clear();
    life = createLife({
      front, wind: (x, t, who) => wind.wind(x + edge, t, who), nudge: (x, ...rest) => wind.nudge(x + edge, ...rest),
      ground, top: layout.top,
      // They walk among the plants, so on the plants' own ground.
      land: () => landFrom(layout, edge),
      scene: () => standsFrom(scene, edge),
      knots: () => {
        // Never two at one place, though the grove may begin right at the edge.
        const [, a, b, end] = layout.knots, inset = (b - a) * .1;
        return [0, a + inset - edge, b - inset - edge, end - edge];
      },
      perches: () => scene.perches().map(p => ({ ...p, x: p.x - edge, root: p.root - edge })),
      now: () => ({ phase: scene.phase, season: season(new Date(), currentPlace().lat), date: new Date() }),
      dark: () => root.dataset.theme === 'dark', size: phone ? .72 : 1,
      memory: readMemory(), onMemory: m => storageSet(VISITORS_KEY, JSON.stringify(m)),
    });
    life.greet();
  }
  scene.frame(performance.now() / 1000);
  canvas.dataset.plants = String(areas.reduce((n, a) => n + a.items.length, 0)); // for the tests: what's drawn
  play();
}

// The layout's ground and the scene's plants, in the creatures' own px. Asked
// many times a frame, so each is made once for each layout and scene.
const memo = make => {
  let was, made;
  return (of, edge) => (of === was ? made : (was = of, made = make(of, edge)));
};
const landFrom = memo(({ land }, edge) => ({
  ...land, at: (v, x) => land.at(v, x + edge), crest: x => land.crest(x + edge),
  banks: v => { const b = land.banks(v); return { left: b.left - edge, right: b.right - edge }; },
}));
const standsFrom = memo((of, edge) => ({
  stands: () => of.stands().map(p => ({ ...p, x: p.x - edge })),
  cover: (g, r, near) => { g.translate(-edge, 0); of.cover(g, { ...r, x: r.x + edge }, near); },
  air: of.air, get painted() { return of.painted; },
}));

function copyOf(from) {
  const c = document.createElement('canvas');
  c.width = from.width;
  c.height = from.height;
  c.getContext('2d').drawImage(from, 0, 0);
  return c;
}

const pageColor = () => getComputedStyle(root).getPropertyValue('--bg-rgb').split(',').map(Number);

function readMemory() {
  try {
    const m = JSON.parse(storageGet(VISITORS_KEY));
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  } catch {
    return {};
  }
}

function play() {
  const was = raf;
  cancelAnimationFrame(raf);
  raf = 0;
  if (scene && onScreen && visible() && !document.hidden && !reduced.matches
    && !root.classList.contains('focus-fullscreen-open')) raf = requestAnimationFrame(loop);
  if (was && !raf) stopped = Date.now();
  if (!was && raf && stopped && Date.now() - stopped > AWAY_MS) life.greet();
  if (reduced.matches && life) life.clear(); // nobody left standing half-way
}

function loop(ms) {
  raf = requestAnimationFrame(loop);
  life.tick(ms / 1000); // every frame: a wingbeat needs them, swaying plants don't
  if (ms - last < FRAME_MS && ms >= last) return;
  last = ms;
  scene.frame(ms / 1000);
}
