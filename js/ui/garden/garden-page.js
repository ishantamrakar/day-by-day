// UI: the Garden page (#garden; see js/ui/views.js): every life area in one
// meadow, one of them come close to (#garden/<area id>) with what is growing in
// it and each plant's story, and the Collection (#garden-collection): every
// kind found.
//
// DOM. Not portable. For looking at, not a to-do list: nothing here asks for
// anything (maintainer, 2026-12-25). What grew is garden-data.js; the words,
// plot-words.js; the meadow and moving about in it, meadow/stage.js.
//
// The words are real text and buttons; the pictures are aria-hidden.

import { currentGarden, gardenStartedOn, openDay, choose, visitorMemory } from './garden-data.js';
import { plotLine, plotItems, growingRows, growingKind, plantStory, collectionCards, tradeWords, clearWords, bringBackWords, dayWords, count } from './plot-words.js';
import { storyCard, openStorySheet, closeStorySheet } from './plant-story.js';
import { createStage } from './meadow/stage.js';
import { skyLight } from './scene.js';
import { createWind } from './wind.js';
import { stream as randomStream } from './rng.js';
import { loadFlora, sprite, tinted, glow } from './tint.js';
import { hex } from './color.js';
import { canReplant, nearestPlace, placeOk, replantCost, speciesInfo, GRID } from '../../core/garden.js';
import { currentPlace } from '../place.js';
import { icon } from '../icons.js';
import { areaIcon } from '../area-icon.js';

const LIGHT_MS = 5 * 60 * 1000; // how often the light moves
const SETTLE_MS = 150;          // one redraw for a burst of changes
const PANEL_PX = 412;           // a computer's panel and its margins: the area stands clear of it
const HASH = '#garden', COLLECTION = '#garden-collection';
const CLEAR = '*';          // picked: not a plant but "Clear this plot"
const DRAG_PX = 5;          // further than this and a press is a drag
const Z = { small: 0, shrub: 1, tree: 2 };

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const phone = window.matchMedia('(max-width: 800px)'); // as style.css: the panel is at the foot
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
let stage = null;    // the meadow; it outlives the page's rebuilds
let cameFrom = null; // the area just left, for the keyboard
let picked = null;   // the id of the plant whose story (or trade) is open, or CLEAR
let editing = false; // the open plot is being arranged
let dragging = false;
let said = '';       // what the last change in Edit did
let shown = '';      // what the page was made from, to skip a rebuild that changes nothing
let openId = null;   // the area whose plot is open
let collecting = false; // the Collection is open
let timer = null, building = 0;

// { getCategories, getFocusIds }
export function initGardenPage(c) {
  ctx = c;
  host = document.getElementById('garden-view');
  wind = createWind({ rng: randomStream(Date.now()), width: () => stage?.el.clientWidth || 1000, gusts: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshGardenPage(); stage.play(); });
  // The theme, the view and a focus session are all marked on <html>.
  new MutationObserver(() => { if (!visible()) leaveEdit(); refreshGardenPage(); stage.play(); })
    .observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-view', 'class'] });
  stage = createStage({ wind, onOpen: openPlot, memory: visitorMemory });
  new ResizeObserver(refreshGardenPage).observe(stage.el);
  // The arrows and + − move about the meadow, unless something else wants them.
  document.addEventListener('keydown', e => {
    if (!visible() || collecting || e.defaultPrevented || root.classList.contains('modal-open')) return;
    if (document.activeElement !== document.body && !host.contains(document.activeElement)) return;
    if (stage.key(e)) e.preventDefault();
  });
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
  openId = id;
  collecting = location.hash === COLLECTION;
  if (was !== openId || wasCollecting !== collecting) leaveEdit();
  build();
  if (was === openId || !host.firstChild) return;
  // Going into an area and back is a page turn: the keyboard goes with it.
  host.querySelector('.garden-title')?.focus({ preventScroll: true });
  if (openId === null) cameFrom = was;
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

// The areas to show, in their own order, so each keeps its place in the meadow.
// An archived one stays only while something still grows in it.
function plots() {
  const cats = ctx.getCategories(), rank = id => cats.findIndex(c => c.id === id);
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
  const dark = root.dataset.theme === 'dark', place = currentPlace();
  host.classList.toggle('garden-view--meadow', !collecting);
  if (!collecting && stage.el.parentNode !== host) host.replaceChildren(stage.el); // in the page, or it has no size
  const sized = collecting ? '' : `${stage.el.clientWidth}x${stage.el.clientHeight}`;
  const today = openDay();
  const slot = Math.floor(Date.now() / LIGHT_MS);
  const wanted = JSON.stringify([sized, reduced.matches, dark, slot, today, place.lat, place.lon, collecting, collecting && garden.collection, garden.points, editing, open ? openId : null, all.map(({ plot, area }) => [plot, area.name, area.color])]);
  if (wanted === shown) return;
  shown = wanted;
  stage.soon();

  const mine = ++building;
  const page = collecting ? collectionPage(today) : open ? plotPage(open) : listPage(all);
  // The keyboard stays where it was, once that is there again.
  let held = null;
  const hold = () => { if (held) host.querySelector(`[data-keep="${CSS.escape(held)}"]`)?.focus({ preventScroll: true }); };
  const put = () => {
    held = host.contains(document.activeElement) ? document.activeElement.dataset.keep : null;
    if (page.over) {
      if (open) for (const a of ['role', 'aria-labelledby']) stage.el.removeAttribute(a); else asPanel(stage.el);
      over.replaceChildren(...page.over);
      if (over.parentNode !== stage.el) stage.el.append(over);
    } else host.replaceChildren(...page.nodes);
    showStory = page.show || (() => {});
    hold();
  };
  // Another place: its words at once, and the meadow glides there under them.
  // The same place again (the light moved, an hour was logged): only with its
  // new picture, or an open story would blink out while that is painted.
  const here = JSON.stringify([collecting, open ? openId : null, editing]), again = page.over && here === placed;
  if (!again) { placed = here; put(); }

  sky = skyLight(new Date(), place);
  try {
    await loadFlora([...page.icons.map(i => i.key), ...(page.stories || [])]);
  } catch {
    shown = ''; // offline before the art was cached: plants at the next change
  }
  if (mine !== building) return; // a newer build overtook this one while the art loaded
  page.icons.forEach(i => drawIcon(i, dark));
  if (!page.over) return;
  stage.setPhase(sky.phase);
  const cats = ctx.getCategories(), whole = await stage.show({
    areas: all.map(({ plot, area }) => ({
      id: area.id, name: area.name, line: plotLine(plot), color: area.color, icon: areaIcon(cats.find(c => c.id === area.id), 14),
      items: plotItems(plot), empty: !plot.plants.length, poorly: plot.plants.some(p => p.status !== 'healthy'),
    })),
    openId: open ? openId : null, focusIds: ctx.getFocusIds(), dark, sky, editing,
    phone: phone.matches, dock: phone.matches ? document.getElementById('dock-bar').offsetHeight : 0, side: phone.matches ? 0 : PANEL_PX,
  });
  if (mine !== building) return;
  if (!whole) shown = '';
  if (again) put();
  page.ready?.();
  hold(); // the plants' buttons are only there now
  // …and so are the names, to go back to the area's own.
  if (cameFrom && !open && document.activeElement?.classList.contains('garden-title')) host.querySelector(`.garden-plot[data-area="${CSS.escape(cameFrom)}"]`)?.focus({ preventScroll: true });
  cameFrom = null;
}

const over = el('div', 'garden-over'); // the words, on top of the meadow
let placed = ''; // which place they are of

const heading = (title, sub) => {
  const head = el('div', 'history-head'), h = el('h2', 'history-title garden-title', title), p = el('p', 'history-subtitle', sub);
  h.id = 'garden-title';
  h.tabIndex = -1;
  h.dataset.keep = 'title';
  head.append(h, p);
  return head;
};
// The page's top: its name, a line, and the two tabs, as on History.
function pageTop(sub) {
  const top = el('div', collecting ? 'history-top' : 'history-top garden-top'), tabs = el('div', 'history-tabs');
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
    : 'Plants grow here from the time you give your life areas.');
  return { over: [head], icons: [] };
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
    icons,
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

const storyKey = p => specimenKey(p.species, p.size, p.status === 'healthy' ? '' : `-${p.status}`);

function plotPage({ plot, area }) {
  const back = button('garden-back', closePlot);
  back.innerHTML = icon('caret-left', 14);
  back.append('Garden');
  back.dataset.keep = 'back';

  const waiting = plot.plants.filter(p => !p.pos).length;
  const wrap = el('div', 'garden-bed'), picture = stage.picture;
  const head = heading(area.name, plotLine(plot) + (waiting ? `, ${waiting} waiting for room` : ''));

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
  if (lead) side.append(el('p', 'garden-side-note', 'Every hour here grows all three.'));

  if (plot.plants.some(p => p.pos)) side.append(el('p', 'garden-side-note', 'Tap a plant for its story.'));
  const usual = editing ? editPanel(plot) : [...side.childNodes];
  side.replaceChildren(...usual);

  // A button over each plant, for the keyboard and a screen reader; a tap goes
  // to the plant whose glass is under it, whichever button that landed on.
  const drag = editing && dragPlants(wrap, plot);
  wrap.addEventListener('click', e => {
    if (drag && drag.justDropped()) return;
    const own = e.target.closest('.garden-plant'), box = wrap.getBoundingClientRect();
    const hit = e.detail > 0 && picture.at(e.clientX - box.left, e.clientY - box.top);
    const id = hit || (own && own.dataset.keep) || null;
    pick(id === picked ? null : id);
  });
  const show = () => {
    const plant = plot.plants.find(p => p.id === picked);
    if (!plant && picked !== CLEAR) picked = null;
    picture.choose(picked);
    wrap.querySelectorAll('.garden-plant').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.keep === picked)));
    if (!picked) { closeStorySheet(); side.replaceChildren(...usual); side.setAttribute('aria-labelledby', 'garden-growing'); return; }
    const key = plant && storyKey(plant);
    const paint = c => drawIcon({ canvas: c, key, color: area.color, tall: 130, wide: 200 }, root.dataset.theme === 'dark');
    const close = () => pick(null);
    const ask = (words, draw, no, yes, action) => storyCard(words, { draw, onClose: close, actions: [{ label: no, run: close }, { label: yes, main: true, run: action }] });
    const worth = plot.plants.reduce((n, p) => n + p.points, 0);
    const card = !plant
      ? ask(clearWords(plot.plants), null, 'Keep them', 'Trade them', () => change({ type: 'clear', areaId: plot.areaId, plants: plot.plants.map(p => p.id) }, `Traded for ${count(worth, 'point')}.`))
      : editing
        ? ask(tradeWords(plant), paint, 'Keep it', 'Trade it', () => change({ type: 'convert', plantId: plant.id }, `Traded for ${count(plant.points, 'point')}.`))
        : storyCard(plantStory(plant, area.name, { today: openDay(), tendedOn: plot.lastTendedDay }), { draw: paint, onClose: close });
    if (phone.matches) { side.replaceChildren(...usual); openStorySheet(card, () => pick(null)); return; }
    closeStorySheet();
    side.setAttribute('aria-labelledby', 'garden-story-title');
    side.replaceChildren(card);
  };
  const addButtons = () => wrap.replaceChildren(...picture.boxes().flatMap(s => {
    const plant = plot.plants.find(p => p.id === s.id), seedling = !plant && plot.seedlings.find(p => p.id === s.id);
    if (seedling && !editing) return []; // its story is its row in "Growing now"
    const b = el('button', 'garden-plant');
    b.type = 'button';
    b.dataset.keep = s.id;
    b.setAttribute('aria-label', plant ? plantStory(plant, area.name, {}).title : `${speciesInfo(seedling.species).name} seedling`);
    b.style.cssText = `left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.h}px`;
    return [b];
  }));

  const bar = el('div', 'garden-bar history-tabs');
  bar.append(back);
  if (editing || [...plot.plants, ...plot.seedlings].some(p => p.pos)) {
    const edit = button('garden-edit', () => setEditing(!editing));
    edit.textContent = editing ? 'Done' : 'Edit';
    edit.dataset.keep = 'edit';
    bar.append(edit);
  }
  const view = el('div', `garden-open${editing ? ' garden-open--editing' : ''}`);
  view.style.setProperty('--area-color', area.color);
  const top = el('div', 'garden-top');
  top.append(head, bar);
  view.append(wrap, side);
  return { over: [view, top], show, icons, stories: plot.plants.map(storyKey), ready() { addButtons(); if (picked) show(); } };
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
function dragPlants(wrap, plot) {
  let held = null, dropped = false;
  const { picture } = stage;
  const point = e => { const b = wrap.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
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
    if (e.button || !e.isPrimary ) return;
    const at = point(e), id = picture.at(at.x, at.y) || e.target.closest('.garden-plant')?.dataset.keep;
    const foot = id && picture.foot(id);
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
    held.to = nearestPlace(garden, { plantId: held.id, ...picture.unit(x, y) });
    picture.lift(held.id, x, y, held.to);
  });
  wrap.addEventListener('pointerup', () => {
    const was = end();
    if (!was) return;
    const home = [...plot.plants, ...plot.seedlings].find(p => p.id === was.id)?.pos;
    if (was.to && (!home || home.x !== was.to.x || home.y !== was.to.y)) place(was.id, was.to);
    else { picture.lift(null); refreshGardenPage(); }
  });
  wrap.addEventListener('pointercancel', () => { if (end()) { picture.lift(null); refreshGardenPage(); } });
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

// Opens a plant's story, or closes it (null), on the page that's in sight: one
// still being painted takes over with its own.
let showStory = () => {};
function pick(id) {
  const was = picked;
  picked = id;
  showStory();
  // The keyboard goes back to the plant it came from.
  if (was && !picked) host.querySelector(`[data-keep="${CSS.escape(was)}"]`)?.focus({ preventScroll: true });
}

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
