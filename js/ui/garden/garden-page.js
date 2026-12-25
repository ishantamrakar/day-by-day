// UI: the Garden page (#garden; see js/ui/views.js): every life area's plot,
// and one plot opened large (#garden/<area id>) with what is growing in it.
//
// DOM. Not portable. For looking at, not a to-do list: nothing here asks for
// anything (maintainer, 2026-12-25). What grew is garden-data.js; the words,
// plot-words.js; the painting, plot.js.
//
// The words are real text and buttons; the pictures are aria-hidden. Like
// Today's garden it costs nothing unseen: only plots on screen are drawn, and
// nothing moves in a hidden tab, in a focus session or under "reduce motion".

import { currentGarden, gardenStartedOn } from './garden-data.js';
import { createPlot, plotWidth, headroom, artKeys } from './plot.js';
import { plotLine, plotItems, growingRows, count } from './plot-words.js';
import { skyLight } from './scene.js';
import { createWind } from './wind.js';
import { stream as randomStream } from './rng.js';
import { loadFlora, sprite, tinted } from './tint.js';
import { currentPlace } from '../place.js';
import { icon } from '../icons.js';

const FRAME_MS = 32;            // as Today's garden: sway is slow
const LIGHT_MS = 5 * 60 * 1000; // how often the light moves
const SETTLE_MS = 150;          // one redraw for a burst of changes
const MOST_R = { many: 176, one: 340 };
const HASH = '#garden';

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
};
const button = (className, onClick) => {
  const b = el('button', className);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};

let ctx = null;
let host = null;
let garden = null;
let wind = null;
let pictures = [];   // [{ canvas, frame, seen }]
let shown = '';      // what the page was made from, to skip a rebuild that changes nothing
let openId = null;   // the area whose plot is open
let listScroll = 0;  // where the list was, for coming back to it
let raf = 0, last = 0, timer = null, building = 0;

const eye = new IntersectionObserver(entries => {
  entries.forEach(e => { const p = pictures.find(x => x.canvas === e.target); if (p) p.seen = e.isIntersecting; });
  play();
});

// { getCategories, getFocusIds }
export function initGardenPage(c) {
  ctx = c;
  host = document.getElementById('garden-view');
  wind = createWind({ rng: randomStream(Date.now()), width: () => host.clientWidth || 1000 });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshGardenPage(); play(); });
  // The theme, the view and a focus session are all marked on <html>.
  new MutationObserver(() => { refreshGardenPage(); play(); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-view', 'class'] });
  new ResizeObserver(refreshGardenPage).observe(host);
  reduced.addEventListener('change', play);
  setInterval(() => { if (!document.hidden) refreshGardenPage(); }, LIGHT_MS);
}

const visible = () => root.dataset.view === 'garden';

// Something the page shows may have changed: hours, areas, the day, the light.
export function refreshGardenPage() {
  if (!ctx || !visible()) return;
  clearTimeout(timer);
  timer = setTimeout(build, SETTLE_MS);
}

// The view was opened, or its hash changed (views.js calls it for both).
export function showGardenPage() {
  if (!ctx) return;
  const was = openId, id = areaFromHash();
  if (was === null && id !== null) listScroll = window.scrollY;
  openId = id;
  build();
  if (was === openId || !host.firstChild) return;
  // Moving between the list and a plot is a page turn: the reader's place and
  // the keyboard's go with it.
  window.scrollTo(0, openId === null ? listScroll : 0);
  const next = openId === null ? host.querySelector(`[data-area="${CSS.escape(was)}"]`) : host.querySelector('.garden-title');
  if (next) next.focus({ preventScroll: true });
}

function areaFromHash() {
  if (!location.hash.startsWith(`${HASH}/`)) return null;
  try { return decodeURIComponent(location.hash.slice(HASH.length + 1)); } catch { return null; }
}

function openPlot(id) {
  history.pushState({ fromGarden: true }, '', `${HASH}/${encodeURIComponent(id)}`);
  showGardenPage();
}

function closePlot() {
  // Back, when that is where this came from, so Back doesn't reopen the plot.
  if (history.state && history.state.fromGarden) { history.back(); return; }
  history.pushState(null, '', HASH);
  showGardenPage();
}

// The plots to show: today's focus first, then the areas in their own order.
// An archived area stays only while something still grows in it.
function plots() {
  const focus = ctx.getFocusIds(), cats = ctx.getCategories();
  const rank = id => { const at = focus.indexOf(id); return at < 0 ? focus.length : at; };
  return garden.plots
    .map(plot => ({ plot, area: cats.find(c => c.id === plot.areaId) }))
    .filter(({ plot, area }) => area && (!area.archived || plot.plants.length))
    .sort((a, b) => rank(a.area.id) - rank(b.area.id));
}

async function build() {
  if (!visible()) return;
  garden = currentGarden();
  if (!garden) return;
  const all = plots(), open = openId !== null && all.find(p => p.area.id === openId);
  const W = host.clientWidth, dark = root.dataset.theme === 'dark', place = currentPlace();
  if (!W) return;
  const slot = Math.floor(Date.now() / LIGHT_MS);
  const wanted = JSON.stringify([W, dark, slot, place.lat, place.lon, open ? openId : null, all.map(({ plot, area }) => [plot, area.name, area.color])]);
  if (wanted === shown) return;
  shown = wanted;

  const mine = ++building;
  const page = open ? plotPage(open) : listPage(all);
  // A rebuild in place (the light moved, an hour was logged) keeps the
  // keyboard where it was.
  const held = host.contains(document.activeElement) ? document.activeElement.dataset.keep : null;
  host.replaceChildren(...page.nodes);
  if (held) host.querySelector(`[data-keep="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
  stopWatching();

  const items = page.beds.flatMap(b => b.items);
  try {
    await loadFlora([...artKeys(items), ...page.icons.map(i => i.key)]);
  } catch {
    shown = ''; // offline before the art was cached: bare bases now, plants at the next change
  }
  if (mine !== building) return; // a newer build overtook this one while the art loaded
  const sky = skyLight(new Date(), place);
  const left = host.getBoundingClientRect().left;
  page.sizes();
  // Side by side, every base in the list stands at one height.
  const tallest = page.level && Math.max(...page.beds.map(b => headroom(b.items, b.R)));
  pictures = page.beds.map(({ canvas, items: on, color, R }) => {
    const p = createPlot({
      canvas, R, head: tallest || headroom(on, R), color, items: on, dark, sky,
      wind: (x, t) => (reduced.matches ? 0 : wind.wind(x, t)),
      offset: canvas.parentElement.getBoundingClientRect().left - left,
    });
    p.frame(performance.now() / 1000);
    canvas.dataset.plants = String(on.length); // for the tests: what's drawn
    eye.observe(canvas);
    return { canvas, frame: p.frame, seen: false };
  });
  page.icons.forEach(i => drawIcon(i, dark));
  play();
}

function stopWatching() {
  eye.disconnect();
  pictures = [];
}

const heading = (title, sub) => {
  const head = el('div', 'history-head'), h = el('h2', 'history-title garden-title', title), p = el('p', 'history-subtitle', sub);
  h.id = 'garden-title';
  h.tabIndex = -1;
  h.dataset.keep = 'title';
  head.append(h, p);
  return head;
};
const bedCanvas = () => {
  const wrap = el('span', 'garden-bed'), canvas = el('canvas');
  wrap.setAttribute('aria-hidden', 'true');
  wrap.append(canvas);
  return { wrap, canvas };
};
const longDate = date => new Date(`${date}T12:00:00`).toLocaleDateString([], { day: 'numeric', month: 'long' });

function listPage(all) {
  const total = all.reduce((n, { plot }) => n + plot.plants.length, 0);
  const head = heading('Garden', total
    ? `${count(total, 'plant')}, growing since ${longDate(gardenStartedOn())}`
    : 'Plants grow here from the time you give your focus areas.');
  const list = el('div', 'garden-plots');
  const beds = all.map(({ plot, area }) => {
    const b = button('garden-plot', () => openPlot(area.id)), { wrap, canvas } = bedCanvas();
    b.dataset.area = area.id;
    b.dataset.keep = area.id;
    b.append(wrap, el('span', 'garden-plot-name', area.name), el('span', 'garden-plot-line', plotLine(plot)));
    list.append(b);
    return { canvas, items: plotItems(plot), color: area.color };
  });
  const cols = () => getComputedStyle(list).gridTemplateColumns.split(' ');
  return {
    nodes: [head, list], beds, icons: [],
    get level() { return cols().length > 1; },
    sizes() {
      const R = Math.min(MOST_R.many, Math.floor((parseFloat(cols()[0]) - plotWidth(0)) / 2));
      beds.forEach(b => { b.R = R; });
    },
  };
}

function plotPage({ plot, area }) {
  const back = button('garden-back', closePlot);
  back.innerHTML = icon('caret-left', 14);
  back.append('Garden');
  back.dataset.keep = 'back';

  const waiting = plot.plants.filter(p => !p.pos).length;
  const stage = el('div', 'garden-stage'), { wrap, canvas } = bedCanvas();
  stage.append(heading(area.name, plotLine(plot) + (waiting ? `, ${waiting} waiting for room` : '')), wrap);

  const side = el('section', 'garden-side'), rows = growingRows(plot);
  side.setAttribute('aria-labelledby', 'garden-growing');
  const title = el('h3', 'garden-side-title', rows.length ? 'Growing now' : 'Nothing growing yet');
  title.id = 'garden-growing';
  side.append(title);
  const icons = rows.map(r => {
    const row = el('div', 'garden-grow'), pic = el('span', 'garden-grow-pic'), body = el('div'), c = el('canvas');
    const top = el('p', 'garden-grow-top'), bar = el('span', 'garden-grow-bar'), fill = el('span');
    pic.setAttribute('aria-hidden', 'true');
    pic.append(c);
    top.append(el('strong', '', r.label), el('span', '', r.amount));
    fill.style.width = `${Math.round(r.done * 100)}%`;
    bar.setAttribute('aria-hidden', 'true'); // the numbers beside it say it
    bar.append(fill);
    body.append(top, bar, el('p', 'garden-grow-note', r.note));
    row.append(pic, body);
    side.append(row);
    return { canvas: c, key: r.species ? `${r.species}-${{ small: 0, shrub: 1, tree: 2 }[r.size]}` : 'seed', color: area.color };
  });
  if (!plot.inFocus) {
    side.append(el('p', 'garden-side-note', rows.length
      ? `These wait while ${area.name} is out of today's focus.`
      : `A seed starts here when ${area.name} is in today's focus.`));
  }

  const view = el('div', 'garden-open');
  view.style.setProperty('--area-color', area.color);
  view.append(stage, side);
  const beds = [{ canvas, items: plotItems(plot), color: area.color }];
  return {
    nodes: [back, view], beds, icons, level: false,
    sizes() { beds[0].R = Math.min(MOST_R.one, Math.floor((stage.clientWidth - plotWidth(0)) / 2)); },
  };
}

// A plant on its own, small, standing on the row's line.
function drawIcon({ canvas, key, color }, dark) {
  const art = sprite(key);
  if (!art) return;
  const k = Math.min(44 / art.h, 48 / art.w, art.scale), dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.ceil(art.w * k * dpr);
  canvas.height = Math.ceil(art.h * k * dpr);
  canvas.style.width = `${art.w * k}px`;
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(tinted(key, color, dark ? 'dark' : 'light'), 0, 0, canvas.width, canvas.height);
}

function play() {
  cancelAnimationFrame(raf);
  raf = pictures.some(p => p.seen) && visible() && !document.hidden && !reduced.matches
    && !root.classList.contains('focus-fullscreen-open') ? requestAnimationFrame(loop) : 0;
}

function loop(ms) {
  raf = requestAnimationFrame(loop);
  if (ms - last < FRAME_MS && ms >= last) return;
  last = ms;
  pictures.forEach(p => { if (p.seen) p.frame(ms / 1000); });
}
