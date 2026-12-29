// UI: the Garden page (#garden; see js/ui/views.js): every life area's plot,
// one plot opened large (#garden/<area id>) with what is growing in it and each
// plant's story, and the Collection (#garden-collection): every kind found.
//
// DOM. Not portable. For looking at, not a to-do list: nothing here asks for
// anything (maintainer, 2026-12-25). What grew is garden-data.js; the words,
// plot-words.js; the painting, plot.js.
//
// The words are real text and buttons; the pictures are aria-hidden. Like
// Today's garden it costs nothing unseen: only plots on screen are drawn, and
// nothing moves in a hidden tab, in a focus session or under "reduce motion".

import { currentGarden, gardenStartedOn, openDay, choose } from './garden-data.js';
import { createPlot, plotWidth, headroom, artKeys } from './plot.js';
import { plotLine, plotItems, growingRows, growingKind, plantStory, collectionCards, tradeWords, clearWords, bringBackWords, dayWords, count } from './plot-words.js';
import { storyCard, openStorySheet, closeStorySheet } from './plant-story.js';
import { createLife } from './life.js';
import { PLOT_VISITORS } from './visitors.js';
import { skyLight } from './scene.js';
import { createWind } from './wind.js';
import { stream as randomStream } from './rng.js';
import { loadFlora, sprite, tinted, glow } from './tint.js';
import { hex } from './color.js';
import { season } from '../../core/sky.js';
import { canReplant, nearestPlace, placeOk, replantCost, speciesInfo, GRID } from '../../core/garden.js';
import { currentPlace } from '../place.js';
import { icon } from '../icons.js';

const FRAME_MS = 32;            // as Today's garden: sway is slow
const LIGHT_MS = 5 * 60 * 1000; // how often the light moves
const SETTLE_MS = 150;          // one redraw for a burst of changes
const MOST_R = { many: 176, one: 340 };
const HASH = '#garden', COLLECTION = '#garden-collection';
const BUTTERFLY_R = 230; // the base's half-width at which a butterfly is as large as on Today
const CLEAR = '*';          // picked: not a plant but "Clear this plot"
const DRAG_PX = 5;          // further than this and a press is a drag
// The furthest back a plant of each size can stand. An open plot keeps room for
// it there, so moving a plant never makes the page jump.
const BACK = ['small', 'shrub', 'tree'].map(size => GRID.footprint[size] - 1);
const Z = { small: 0, shrub: 1, tree: 2 };

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const stacked = window.matchMedia('(max-width: 1100px)'); // as style.css .garden-open: nothing fits beside the plot
const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
};
// Until it's drawn a canvas is 300px wide, which pushed a phone's page sideways.
const smallCanvas = () => Object.assign(el('canvas'), { width: 1, height: 1 });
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
let sky = null;
let pictures = [];   // [{ canvas, plot, offset, seen }]
let flyer = null;    // the plot the butterflies are at: { key, R, front, life, picture }
let picked = null;   // the id of the plant whose story (or trade) is open, or CLEAR
let editing = false; // the open plot is being arranged
let dragging = false;
let said = '';       // what the last change in Edit did
let shown = '';      // what the page was made from, to skip a rebuild that changes nothing
let openId = null;   // the area whose plot is open
let collecting = false; // the Collection is open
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
  new MutationObserver(() => { if (!visible()) leaveEdit(); refreshGardenPage(); play(); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-view', 'class'] });
  new ResizeObserver(refreshGardenPage).observe(host);
  reduced.addEventListener('change', play);
  host.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || (!picked && !editing)) return;
    e.stopPropagation();
    if (picked) pick(null); else setEditing(false);
  });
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
  const was = openId, id = areaFromHash(), wasCollecting = collecting;
  if (was === null && id !== null) listScroll = window.scrollY;
  openId = id;
  collecting = location.hash === COLLECTION;
  if (was !== openId || wasCollecting !== collecting) leaveEdit();
  build();
  if (was === openId || !host.firstChild) return;
  // Moving between the list and a plot is a page turn: the reader's place and
  // the keyboard's go with it.
  window.scrollTo(0, openId === null ? listScroll : 0);
  const next = openId === null ? host.querySelector(`[data-area="${CSS.escape(was)}"]`) : host.querySelector('.garden-title');
  if (next) next.focus({ preventScroll: true });
}

// Nothing half-done is left open for the next visit.
function leaveEdit() {
  closeStorySheet();
  if (!editing && !picked) return;
  editing = dragging = false;
  picked = null;
  said = '';
  shown = '';
}

function setEditing(on) {
  leaveEdit();
  editing = on;
  build();
}

// A choice made in Edit: saved, then drawn from what was saved. words: said to
// the reader once it's done.
async function change(action, words = '') {
  closeStorySheet();
  picked = null;
  said = choose(action) ? words : 'That couldn\'t be saved.';
  shown = '';
  await build();
  if (document.activeElement === document.body) host.querySelector('[data-keep="edit"], .garden-title')?.focus({ preventScroll: true });
}

function areaFromHash() {
  if (!location.hash.startsWith(`${HASH}/`)) return null;
  try { return decodeURIComponent(location.hash.slice(HASH.length + 1)); } catch { return null; }
}

function openPlot(id) {
  history.pushState({ fromGarden: true }, '', `${HASH}/${encodeURIComponent(id)}`);
  showGardenPage();
}

// The two tabs are one place: Back leaves the Garden, not the tab.
function openTab(collection) {
  history.replaceState(history.state, '', collection ? COLLECTION : HASH);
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
  if (!visible() || dragging) return; // a drop builds it
  garden = currentGarden();
  if (!garden) return;
  const all = plots(), open = openId !== null && all.find(p => p.area.id === openId);
  const W = host.clientWidth, dark = root.dataset.theme === 'dark', place = currentPlace();
  if (!W) return;
  const today = openDay();
  const slot = Math.floor(Date.now() / LIGHT_MS);
  const wanted = JSON.stringify([W, dark, slot, today, place.lat, place.lon, collecting, collecting && garden.collection, garden.points, editing, open ? openId : null, all.map(({ plot, area }) => [plot, area.name, area.color])]);
  if (wanted === shown) return;
  shown = wanted;

  const mine = ++building;
  const page = collecting ? collectionPage(today) : open ? plotPage(open) : listPage(all);
  // A rebuild in place (the light moved, an hour was logged) keeps the
  // keyboard where it was.
  const held = host.contains(document.activeElement) ? document.activeElement.dataset.keep : null;
  host.replaceChildren(...page.nodes);
  const hold = () => { if (held) host.querySelector(`[data-keep="${CSS.escape(held)}"]`)?.focus({ preventScroll: true }); };
  hold();
  stopWatching();

  const items = page.beds.flatMap(b => b.items);
  try {
    await loadFlora([...artKeys(items), ...page.icons.map(i => i.key)]);
  } catch {
    shown = ''; // offline before the art was cached: bare bases now, plants at the next change
  }
  if (mine !== building) return; // a newer build overtook this one while the art loaded
  sky = skyLight(new Date(), place);
  const left = host.getBoundingClientRect().left;
  page.sizes();
  // Side by side, every base in the list stands at one height.
  const tallest = page.level && Math.max(...page.beds.map(b => headroom(b.items, b.R)));
  pictures = page.beds.map(({ canvas, items: on, color, R }) => {
    const offset = canvas.parentElement.getBoundingClientRect().left - left;
    const plot = createPlot({
      canvas, R, head: tallest || headroom(page.roomy ? on.map(i => ({ ...i, y: BACK[i.z] })) : on, R), grid: editing, color, items: on, dark, sky,
      wind: (x, t) => (reduced.matches ? 0 : wind.wind(x, t)),
      offset,
    });
    plot.frame(performance.now() / 1000);
    canvas.dataset.plants = String(on.length); // for the tests: what's drawn
    eye.observe(canvas);
    return { canvas, plot, offset, R, seen: false };
  });
  page.icons.forEach(i => drawIcon(i, dark));
  page.ready?.();
  hold(); // the plants' buttons are only there now
  bringLife(page.beds.filter(b => b.items.some(i => !i.sprout)).map(b => pictures.find(p => p.canvas === b.canvas)), openId === null ? 'list' : openId);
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
  canvas.setAttribute('aria-hidden', 'true');
  wrap.append(canvas);
  return { wrap, canvas };
};

// The page's top: its name, a line, and the two tabs, as on History.
function pageTop(sub) {
  const top = el('div', 'history-top'), tabs = el('div', 'history-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Garden');
  const both = [['Garden', false], ['Collection', true]].map(([label, collection]) => {
    const b = button('history-tab', () => openTab(collection)), on = collecting === collection;
    b.id = `garden-tab-${label.toLowerCase()}`;
    b.dataset.keep = b.id;
    b.textContent = label;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(on));
    b.setAttribute('aria-controls', 'garden-panel');
    b.tabIndex = on ? 0 : -1;
    b.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      openTab(!collecting);
      host.querySelector('[role="tab"][aria-selected="true"]').focus();
    });
    return b;
  });
  tabs.append(...both);
  top.append(heading('Garden', sub), tabs);
  return top;
}
const asPanel = node => {
  node.id = 'garden-panel';
  node.setAttribute('role', 'tabpanel');
  node.setAttribute('aria-labelledby', `garden-tab-${collecting ? 'collection' : 'garden'}`);
  return node;
};

function listPage(all) {
  const total = all.reduce((n, { plot }) => n + plot.plants.length, 0);
  const head = pageTop(total
    ? `${count(total, 'plant')}, growing since ${dayWords(gardenStartedOn(), openDay())}`
    : 'Plants grow here from the time you give your focus areas.');
  const list = asPanel(el('div', 'garden-plots'));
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

function collectionPage(today) {
  const cats = ctx.getCategories(), areaOf = id => cats.find(c => c.id === id);
  const { found, total, cards } = collectionCards(garden.collection, id => areaOf(id)?.name, today);
  const grey = hex(getComputedStyle(root).getPropertyValue('--grey-rgb').split(',').map(Number));
  const list = asPanel(el('ul', 'garden-cards'));
  const icons = cards.map(c => {
    const card = el('li', `garden-card garden-card--${c.state}`), pic = el('span', 'garden-card-pic'), canvas = smallCanvas();
    const color = areaOf(c.areaId)?.color || grey, bare = c.state !== 'found';
    card.dataset.species = c.species;
    card.style.setProperty('--area-color', color);
    pic.setAttribute('aria-hidden', 'true');
    pic.append(canvas);
    card.append(pic, el('strong', '', c.name), el('span', 'garden-card-line', c.line));
    if (c.note) card.append(el('span', 'garden-card-note', c.note));
    if (c.state === 'lost') card.append(wayBack(c.species, areaOf));
    list.append(card);
    return { canvas, key: specimenKey(c.species, c.size, bare ? '-lost' : ''), color, tall: 112, wide: 140 };
  });
  return {
    nodes: [pageTop(found ? `${found} of ${total} kinds found` : 'Every kind you grow is kept here.'), list],
    beds: [], icons, level: false, sizes() {},
  };
}

// Under a lost kind: how it comes back. Points show only here and in Edit
// (maintainer, 2026-12-25).
function wayBack(species, areaOf) {
  const growing = garden.plots.find(p => p.seedlings.some(s => s.species === species));
  if (growing) return el('span', 'garden-card-note', `Growing back in ${areaOf(growing.areaId)?.name}`);
  const { balance } = garden.points, cost = replantCost(species);
  if (balance < cost) return el('span', 'garden-card-note', `${cost} points bring it back. You have ${balance}`);
  const b = button('garden-quiet', () => {
    const open = garden.plots.filter(p => canReplant(garden, { areaId: p.areaId, species }).ok);
    const close = () => { closeStorySheet(); host.querySelector(`[data-keep="${CSS.escape(b.dataset.keep)}"]`)?.focus({ preventScroll: true }); };
    openStorySheet(storyCard(bringBackWords(species, balance, open.length), {
      onClose: close,
      choices: open.map(({ areaId }) => ({
        label: areaOf(areaId).name,
        run() {
          closeStorySheet();
          if (choose({ type: 'replant', areaId, species })) openPlot(areaId); else close();
        },
      })),
    }), close);
  });
  b.dataset.keep = `back-${species}`;
  b.textContent = `Bring back for ${cost} points`;
  b.setAttribute('aria-label', `Bring back ${speciesInfo(species).name} for ${cost} points`);
  return b;
}

// Small ones have a finer bake for being drawn large.
const specimenKey = (species, size, state = '') => `${species}-${Z[size]}${state || (size === 'small' ? '@focus' : '')}`;

function plotPage({ plot, area }) {
  const back = button('garden-back', closePlot);
  back.innerHTML = icon('caret-left', 14);
  back.append('Garden');
  back.dataset.keep = 'back';

  const waiting = plot.plants.filter(p => !p.pos).length;
  const stage = el('div', 'garden-stage'), { wrap, canvas } = bedCanvas();
  stage.append(heading(area.name, plotLine(plot) + (waiting ? `, ${waiting} waiting for room` : '')), wrap);

  const side = el('section', 'garden-side'), rows = growingRows(plot), lead = growingKind(plot);
  side.setAttribute('aria-labelledby', 'garden-growing');
  const title = el('h3', 'garden-side-title', rows.length ? 'Growing now' : 'Nothing growing yet');
  title.id = 'garden-growing';
  side.append(title);
  const icons = rows.map(r => {
    // Above the area's own three, after any kind brought back.
    if (lead && r.size === 'small' && !r.back) {
      const p = el('p', 'garden-side-lead', lead.why);
      if (lead.kind) p.prepend(el('strong', '', lead.kind), ' ');
      side.append(p);
    }
    const row = el('div', 'garden-grow'), pic = el('span', 'garden-grow-pic'), body = el('div'), c = smallCanvas();
    const top = el('p', 'garden-grow-top'), bar = el('span', 'garden-grow-bar'), fill = el('span');
    pic.setAttribute('aria-hidden', 'true');
    pic.append(c);
    top.append(el('strong', '', r.label), el('span', '', r.amount));
    fill.style.width = `${Math.round(r.done * 100)}%`;
    bar.setAttribute('aria-hidden', 'true'); // the numbers beside it say it
    bar.append(fill);
    body.append(top, bar);
    if (r.note) body.append(el('p', 'garden-grow-note', r.note));
    row.append(pic, body);
    side.append(row);
    return { canvas: c, key: r.species ? `${r.species}-${{ small: 0, shrub: 1, tree: 2 }[r.size]}` : r.fed ? 'seedling' : 'seed', color: area.color };
  });
  if (!plot.inFocus && (!rows.length || rows.some(r => !r.back))) {
    side.append(el('p', 'garden-side-note', rows.length
      ? `${rows.some(r => r.back) ? 'The others' : 'These'} wait while ${area.name} is out of today's focus.`
      : `A seed starts here when ${area.name} is in today's focus.`));
  } else if (lead) side.append(el('p', 'garden-side-note', 'Every hour here grows all three.'));

  if (plot.plants.some(p => p.pos)) side.append(el('p', 'garden-side-note', 'Tap a plant for its story.'));
  const usual = editing ? editPanel(plot) : [...side.childNodes];
  side.replaceChildren(...usual);

  // A button over each plant, for the keyboard and a screen reader; a tap goes
  // to the plant whose glass is under it, whichever button that landed on.
  const drag = editing && dragPlants(wrap, canvas, plot);
  wrap.addEventListener('click', e => {
    if (drag && drag.justDropped()) return;
    const own = e.target.closest('.garden-plant'), box = canvas.getBoundingClientRect();
    const hit = e.detail > 0 && pictures[0]?.plot.at(e.clientX - box.left, e.clientY - box.top);
    const id = hit || (own && own.dataset.keep) || null;
    pick(id === picked ? null : id);
  });
  const show = () => {
    const plant = plot.plants.find(p => p.id === picked), picture = pictures[0];
    if (!plant && picked !== CLEAR) picked = null;
    picture?.plot.choose(picked);
    picture?.plot.frame(performance.now() / 1000);
    wrap.querySelectorAll('.garden-plant').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.keep === picked)));
    if (!picked) { closeStorySheet(); side.replaceChildren(...usual); side.setAttribute('aria-labelledby', 'garden-growing'); return; }
    const key = plant && specimenKey(plant.species, plant.size, plant.status === 'healthy' ? '' : `-${plant.status}`);
    const paint = c => drawIcon({ canvas: c, key, color: area.color, tall: 130, wide: 200 }, root.dataset.theme === 'dark');
    const close = () => pick(null);
    const ask = (words, draw, no, yes, action) => storyCard(words, { draw, onClose: close, actions: [{ label: no, run: close }, { label: yes, main: true, run: action }] });
    const worth = plot.plants.reduce((n, p) => n + p.points, 0);
    const card = !plant
      ? ask(clearWords(plot.plants), null, 'Keep them', 'Trade them', () => change({ type: 'clear', areaId: plot.areaId, plants: plot.plants.map(p => p.id) }, `Traded for ${count(worth, 'point')}.`))
      : editing
        ? ask(tradeWords(plant), paint, 'Keep it', 'Trade it', () => change({ type: 'convert', plantId: plant.id }, `Traded for ${count(plant.points, 'point')}.`))
        : storyCard(plantStory(plant, area.name, { today: openDay(), tendedOn: plot.lastTendedDay }), { draw: paint, onClose: close });
    if (stacked.matches) { side.replaceChildren(...usual); openStorySheet(card, () => pick(null)); return; }
    closeStorySheet();
    side.setAttribute('aria-labelledby', 'garden-story-title');
    side.replaceChildren(card);
  };
  const addButtons = () => pictures[0].plot.spots.forEach(s => {
    const plant = plot.plants.find(p => p.id === s.id), seedling = !plant && plot.seedlings.find(p => p.id === s.id);
    if (seedling && !editing) return; // its story is its row in "Growing now"
    const b = el('button', 'garden-plant');
    b.type = 'button';
    b.dataset.keep = s.id;
    b.setAttribute('aria-label', plant ? plantStory(plant, area.name, {}).title : `${speciesInfo(seedling.species).name} seedling`);
    b.style.cssText = `left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px`;
    wrap.append(b);
  });

  const bar = el('div', 'garden-bar');
  bar.append(back);
  if (editing || [...plot.plants, ...plot.seedlings].some(p => p.pos)) {
    const edit = button('garden-edit', () => setEditing(!editing));
    edit.textContent = editing ? 'Done' : 'Edit';
    edit.dataset.keep = 'edit';
    bar.append(edit);
  }
  const view = el('div', `garden-open${editing ? ' garden-open--editing' : ''}`);
  view.style.setProperty('--area-color', area.color);
  view.append(stage, side);
  const beds = [{ canvas, items: plotItems(plot), color: area.color }];
  showStory = show;
  return {
    nodes: [bar, view], beds, icons, level: false, roomy: true,
    ready() { addButtons(); if (picked) show(); },
    sizes() { beds[0].R = Math.min(MOST_R.one, Math.floor((stage.clientWidth - plotWidth(0)) / 2)); },
  };
}

// Edit's side: what can be done, the points, and clearing it all.
function editPanel(plot) {
  const title = el('h3', 'garden-side-title', 'Editing'), points = el('p', 'garden-points');
  title.id = 'garden-growing';
  points.innerHTML = icon('leaf', 18);
  points.append(el('strong', '', String(garden.points.balance)), garden.points.balance === 1 ? 'point' : 'points');
  const now = el('p', 'garden-side-note garden-said', said);
  now.setAttribute('role', 'status');
  const nodes = [title, el('p', 'garden-edit-lead', 'Drag a plant to move it. Tap one to trade it for points.'), points,
    el('p', 'garden-side-note', 'Points bring back a kind you\'ve lost, from the Collection.'), now];
  if (plot.plants.length) {
    const clear = button('garden-quiet', () => pick(CLEAR));
    clear.dataset.keep = CLEAR;
    clear.textContent = 'Clear this plot';
    nodes.push(clear);
  }
  return nodes;
}

// Moving plants: by hand, or with the arrow keys on a focused one.
function dragPlants(wrap, canvas, plot) {
  let held = null, dropped = false;
  const picture = () => pictures[0].plot, still = () => picture().frame(performance.now() / 1000);
  const point = e => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const place = (plantId, to) => change({ type: 'place', plantId, x: to.x, y: to.y });
  const end = () => {
    const was = held;
    held = null;
    if (!was || !was.moved) return null;
    dragging = false;
    dropped = true;
    return was;
  };

  wrap.addEventListener('pointerdown', e => {
    dropped = false;
    if (e.button || !e.isPrimary || !pictures[0]) return;
    const at = point(e), id = picture().at(at.x, at.y) || e.target.closest('.garden-plant')?.dataset.keep;
    const foot = id && picture().foot(id);
    if (foot) held = { id, dx: at.x - foot.x, dy: at.y - foot.y, from: at, moved: false, to: null };
  });
  wrap.addEventListener('pointermove', e => {
    if (!held) return;
    const at = point(e);
    if (!held.moved) {
      if (Math.hypot(at.x - held.from.x, at.y - held.from.y) < DRAG_PX) return;
      held.moved = dragging = true;
      wrap.setPointerCapture(e.pointerId);
      if (picked) pick(null);
    }
    const x = at.x - held.dx, y = at.y - held.dy;
    held.to = nearestPlace(garden, { plantId: held.id, ...picture().unit(x, y) });
    picture().lift(held.id, x, y, held.to);
    still();
  });
  wrap.addEventListener('pointerup', () => {
    const was = end();
    if (!was) return;
    const home = [...plot.plants, ...plot.seedlings].find(p => p.id === was.id)?.pos;
    if (was.to && (!home || home.x !== was.to.x || home.y !== was.to.y)) place(was.id, was.to);
    else { picture().lift(null); still(); refreshGardenPage(); }
  });
  wrap.addEventListener('pointercancel', () => { if (end()) { picture().lift(null); still(); refreshGardenPage(); } });
  wrap.addEventListener('keydown', e => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const id = e.target.closest('.garden-plant')?.dataset.keep, p = [...plot.plants, ...plot.seedlings].find(q => q.id === id);
    if (!step || !p) return;
    e.preventDefault();
    // Over whoever is in the way, to the next free place that way.
    for (let k = 1; k * GRID.step < 2; k++) {
      const to = placeOk(garden, { plantId: id, x: p.pos.x + step[0] * k * GRID.step, y: p.pos.y + step[1] * k * GRID.step });
      if (to.ok) { place(id, to.pos); return; }
    }
  });
  return { justDropped: () => { const was = dropped; dropped = false; return was; } };
}

// Opens a plant's story, or closes it (null).
let showStory = () => {};
function pick(id) {
  const was = picked;
  picked = id;
  showStory();
  // The keyboard goes back to the plant it came from.
  if (was && !picked) host.querySelector(`[data-keep="${CSS.escape(was)}"]`)?.focus({ preventScroll: true });
}

// A butterfly or two, at one plot: the open one, or in the list one of those on
// screen. The light moving, an hour logged or a new width keeps whoever is
// there: their stage goes over to the new picture, stretched to it.
function bringLife(at, page) {
  if (flyer && flyer.page === page) flyer.picture = at.find(p => areaOfBed(p) === flyer.area);
  if (flyer && (flyer.page !== page || !flyer.picture)) { flyer.life.clear(); flyer = null; }
  if (!at.length) return;
  if (!flyer) {
    const on = at.filter(p => { const b = p.canvas.getBoundingClientRect(); return b.top >= 0 && b.bottom <= window.innerHeight; });
    const from = on.length ? on : at, picture = from[Math.floor(Math.random() * from.length)];
    const front = el('span', 'garden-flyers'), f = { page, area: areaOfBed(picture), picture, R: picture.R, front };
    front.setAttribute('aria-hidden', 'true');
    front.style.cssText = `width:${picture.canvas.clientWidth}px;height:${picture.canvas.clientHeight}px`;
    picture.canvas.after(front);
    const zoom = () => f.picture.R / f.R, along = x => f.picture.offset + x * zoom();
    f.life = createLife({
      front, visitors: PLOT_VISITORS, ground: picture.plot.ground, top: 0, size: Math.min(1.25, Math.max(.72, picture.R / BUTTERFLY_R)),
      stream: () => ({ left: -1e4, right: -1e4 }), // no water here
      perches: () => f.picture.plot.perches().map(p => ({ ...p, x: p.x / zoom(), y: p.y / zoom(), h: p.h / zoom(), root: p.root / zoom() })),
      wind: (x, t) => wind.wind(along(x), t), nudge: (x, t, k, reach) => wind.nudge(along(x), t, k, reach * zoom()),
      now: () => ({ phase: sky.phase, season: season(new Date(), currentPlace().lat), date: new Date() }),
      dark: () => root.dataset.theme === 'dark',
    });
    flyer = f;
    f.life.greet();
  }
  flyer.picture.canvas.after(flyer.front);
  flyer.front.style.transform = `scale(${flyer.picture.R / flyer.R})`;
  flyer.life.move(); // a new theme repaints them
}
const areaOfBed = p => p.canvas.closest('[data-area]')?.dataset.area ?? openId;

// A plant on its own, at most tall × wide px, standing on the row's line.
function drawIcon({ canvas, key, color, tall = 44, wide = 48 }, dark) {
  const art = sprite(key);
  if (!art) return;
  const k = Math.min(tall / art.h, wide / art.w, art.scale * (tall > 44 ? 1.5 : 1)), dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.ceil(art.w * k * dpr);
  canvas.height = Math.ceil(art.h * k * dpr);
  canvas.style.width = `${art.w * k}px`;
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(tinted(key, color, dark ? 'dark' : 'light'), 0, 0, canvas.width, canvas.height);
  const light = !key.endsWith('-lost') && glow(key);
  if (!light) return;
  g.globalAlpha = sky.dusk * (dark ? .92 : .75);
  g.drawImage(light, 0, 0, canvas.width, canvas.height);
}

function play() {
  cancelAnimationFrame(raf);
  raf = pictures.some(p => p.seen) && visible() && !document.hidden && !reduced.matches
    && !root.classList.contains('focus-fullscreen-open') ? requestAnimationFrame(loop) : 0;
  if (reduced.matches && flyer) flyer.life.clear(); // nobody left standing half-way
}

function loop(ms) {
  raf = requestAnimationFrame(loop);
  if (flyer && flyer.picture.seen) flyer.life.tick(ms / 1000); // every frame: a wingbeat needs them
  if (ms - last < FRAME_MS && ms >= last) return;
  last = ms;
  pictures.forEach(p => { if (p.seen) p.plot.frame(ms / 1000); });
}
