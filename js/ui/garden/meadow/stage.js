// UI: the Garden page's meadow as something you move about in: the painter
// (meadow.js) and your hands (hands.js), with the areas' names, the zoom
// buttons and the animals on it. What is said about an area is garden-page.js.
//
// DOM. Not portable. It outlives the page's rebuilds, so a logged hour or a
// moved plant never takes you away from where you were looking.
//
// Light on a battery (maintainer, 2026-12-28): nothing runs in a hidden tab, on
// another page or behind a focus session; at rest only what sways or glints is
// drawn, half as often once nothing has blown or been touched for a while; and
// under "reduce motion" it only draws when you move it.

import { createMeadow } from './meadow.js';
import { createHands } from './hands.js';
import { createLife } from '../life.js';
import { largeFlora as art } from '../tint.js';
import { season } from '../../../core/sky.js';
import { currentPlace } from '../../place.js';
import { icon } from '../../icons.js';

const FRAME_MS = 32, IDLE_MS = 66; // sway is slow
const IDLE_AFTER = 20000;
const GLIDE_MS = 750;
const SETTLE_AFTER = 140;  // ms without moving, before the still picture is made
const DOUBLE_MS = 320;     // a finger's tap waits this long: it may be a double tap, to zoom
const ALL_UP_TO = 5;       // areas: with more, it opens on today's focus instead
const OPEN_AT = .5;        // …this far in
const STEP = .25;          // a press of + or −
const KEY_PX = 90;
const NAME_ROOM = 88;      // px between areas, under which a name is only its icon
const BIGGEST = 2;         // animals: against a tree 110px tall

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, className) => { const n = document.createElement(tag); n.className = className; return n; };
const ease = t => (t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

// wind: wind.js createWind(). onOpen(areaId): an area was tapped.
// memory: { read, write }: which rare animals have come (life.js).
export function createStage({ wind, onOpen, memory }) {
  const box = el('div', 'garden-meadow'), back = el('canvas', ''), front = el('canvas', 'garden-meadow-front'), life = el('div', 'garden-life');
  const names = el('div', 'garden-names'), zoom = el('div', 'garden-zoom');
  for (const n of [back, front, life]) n.setAttribute('aria-hidden', 'true');
  names.setAttribute('role', 'group');
  names.setAttribute('aria-label', 'Life areas');
  box.append(back, front, life, names, zoom);
  const zoomButton = (label, name, by) => {
    const b = el('button', 'garden-zoom-btn');
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.dataset.keep = `zoom-${name}`;
    b.innerHTML = name === 'in' ? icon('plus-bold', 16) : icon('minus-bold', 16);
    b.addEventListener('click', () => { touched(); hands?.nearer(by); wake(); });
    zoom.append(b);
    return b;
  };
  const closer = zoomButton('Zoom in', 'in', STEP), further = zoomButton('Zoom out', 'out', -STEP);

  let M = null, hands = null, size = '', areas = [], open = null, room = 0, foot = 0;
  let cam = null, glide = null, movedAt = -1e9, resting = false, calmed = false, last = 0, before = 0, raf = 0, building = 0, usedAt = 0;
  let animals = null, pills = [], tapTimer = null, W = 0, H = 0;

  // areas: [{ id, name, icon, line, color, items, empty, poorly }]; openId: the
  // area to be inside of, or null; side: px at the right taken by its panel.
  // → false when a newer call overtook this one.
  async function show({ areas: list, openId, focusIds, dark, sky, side = 0, editing = false, phone, dock }) {
    const mine = ++building;
    W = box.clientWidth;
    H = box.clientHeight;
    if (!W || !H) return false;
    let missing = false;
    try {
      await art.loadFlora(list.flatMap(a => a.items.map(i => i.key)));
    } catch { missing = true; } // offline before the art was cached: those plants are left out
    if (mine !== building) return false;
    const next = await createMeadow({
      back, front, W, H, phone, dark, sky, art,
      areas: list.map(a => ({ color: a.color, empty: a.empty, poorly: a.poorly, plants: a.items })),
      wind: (x, t, who) => wind.wind(x, t, who), stop: () => mine !== building,
    });
    if (!next || mine !== building) return false;
    coming = false;
    delete front.dataset.settled;
    const first = !M, was = open;
    M = next;
    M.arrange(editing && openId !== null ? list.findIndex(a => a.id === openId) : null);
    foot = dock;
    room = side;
    const now = `${W}x${H} ${list.map(a => a.id)}`;
    if (now !== size) {
      size = now;
      hands = createHands({ view: M.view, far: M.fit(), near: M.around(0), still: reduced.matches });
      if (list.length > ALL_UP_TO) {
        const on = list.map((a, i) => i).filter(i => focusIds.includes(list[i].id)), at = (on.length ? on : [0]).map(i => M.spots[i]);
        hands.look({ x: at.reduce((n, s) => n + s.x, 0) / at.length, z: Math.min(...at.map(s => s.z)) - 1.2, u: OPEN_AT }, false);
      }
      cam = null;
    }
    areas = list;
    open = openId;
    box.classList.toggle('garden-meadow--night', sky.night);
    box.classList.toggle('garden-meadow--open', open !== null);
    drawNames();
    const to = target();
    if (cam && was !== open && !reduced.matches && !first) {
      glide = { from: cam, to, only: to.only ?? cam.only, began: 0 };
      sendAway();
    } else {
      if (!cam || changed(cam, to)) sendAway();
      glide = null;
      cam = to;
      M.move(cam); // over the old picture, so nothing blinks
      placeNames();
      M.rest(cam);
      resting = true;
      calmed = false;
      animals?.move(); // a new theme repaints them
    }
    front.dataset.plants = String(list.reduce((n, a) => n + a.items.length, 0)); // for the tests: what's drawn
    touched();
    wake();
    return !missing;
  }
  const target = () => (open === null ? hands.camera() : M.inside(areas.findIndex(a => a.id === open), room));
  const changed = (a, b) => ['x', 'cz', 'frontZ', 'foot'].some(k => Math.abs(a[k] - b[k]) > 1e-4);

  // From one view to another: near and far evenly, not px by px.
  function glideTo(ms) {
    const { from, to, only } = glide;
    glide.began ||= ms;
    const t = Math.min(1, (ms - glide.began) / GLIDE_MS), k = ease(t), mix = (a, b) => a + (b - a) * k;
    if (t >= 1) { glide = null; return to; }
    const c = M.view.camera(mix(from.x, to.x), Math.exp(mix(Math.log(from.dist), Math.log(to.dist))), mix(from.frontZ, to.frontZ), mix(from.foot, to.foot));
    return Object.assign(c, { only, gone: to.only != null ? k : 1 - k });
  }

  // ── the names ──
  function drawNames() {
    const same = pills.length === areas.length && pills.every((p, i) => p.dataset.area === areas[i].id);
    if (!same) {
      pills = areas.map(a => {
        const b = el('button', 'garden-plot');
        b.type = 'button';
        b.dataset.area = b.dataset.keep = a.id;
        b.append(el('span', 'garden-plot-dot'), el('span', 'garden-plot-name'), el('span', 'garden-plot-line'));
        b.addEventListener('click', () => { if (!dragged) onOpen(a.id); });
        // By the keyboard it may be out of sight.
        b.addEventListener('focus', () => {
          const i = areas.findIndex(q => q.id === a.id), s = M?.spots[i], r = b.getBoundingClientRect();
          if (!s || !b.matches(':focus-visible') || (r.left > 60 && r.right < W - 60 && r.top > 0 && r.bottom < H - foot)) return;
          hands.look({ x: s.x, z: s.z - 1.2 });
          wake();
        });
        return b;
      });
      names.replaceChildren(...pills);
    }
    areas.forEach((a, i) => {
      const [dot, name, line] = pills[i].children;
      pills[i].style.setProperty('--area-color', a.color);
      pills[i].style.setProperty('--nth', i);
      dot.innerHTML = a.icon || '';
      name.textContent = a.name;
      line.textContent = a.line;
    });
  }
  function placeNames() {
    if (open !== null || !M) return;
    M.names(cam).forEach(({ i, x, y, s, on }) => {
      const p = pills[i], seen = on && y < H - foot + 20;
      p.classList.toggle('garden-plot--icon', s * 1.95 < NAME_ROOM);
      p.style.transform = `translate(${x.toFixed(1)}px, ${Math.min(y, H - foot - 18).toFixed(1)}px) translate(-50%, -50%) scale(${Math.min(1, Math.max(.8, s / 150)).toFixed(3)})`;
      p.style.opacity = seen ? '' : '0';
    });
    closer.disabled = hands.zoomed() >= .999;
    further.disabled = hands.zoomed() <= .001;
  }

  // ── your hands ──
  let dragged = false, onName = false;
  const at = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const mine = e => open === null && hands && !e.target.closest('.garden-zoom, .garden-top');
  box.addEventListener('pointerdown', e => {
    if (!mine(e) || e.button) return;
    const [x, y] = at(e);
    clearTimeout(tapTimer);
    if (!hands.held()) dragged = false;
    onName = !!e.target.closest('.garden-plot');
    hands.down(e.pointerId, x, y, e.timeStamp);
    touched();
    wake();
  });
  box.addEventListener('pointermove', e => {
    if (open !== null || !hands?.held()) return;
    const [x, y] = at(e);
    hands.move(e.pointerId, x, y);
    // Only once it moves: a captured press would never click the name under it.
    if (!dragged && hands.moved()) { dragged = true; try { box.setPointerCapture(e.pointerId); } catch { /* already let go */ } }
  });
  const up = cancelled => e => {
    if (!hands?.held()) return;
    const tap = hands.up(e.pointerId, e.timeStamp, cancelled);
    touched();
    wake();
    if (!tap || onName || open !== null || cancelled) return;
    const go = () => { const i = M.areaAt(hands.camera(), tap.x, tap.y); if (i !== null && open === null && areas[i]) onOpen(areas[i].id); };
    if (e.pointerType === 'touch') tapTimer = setTimeout(go, DOUBLE_MS); else go();
  };
  box.addEventListener('pointerup', up(false));
  box.addEventListener('pointercancel', up(true));
  box.addEventListener('wheel', e => {
    if (e.target.closest('.garden-side')) return; // it scrolls
    e.preventDefault();
    if (!mine(e)) return;
    const [x, y] = at(e), k = e.deltaMode ? 16 : 1;
    hands.wheel(e.deltaX * k, e.deltaY * k, x, y, e.ctrlKey || e.metaKey);
    touched();
    wake();
  }, { passive: false });
  // Safari zooms the page itself, on a pinch and a double tap, unless told not to.
  for (const k of ['gesturestart', 'touchmove']) box.addEventListener(k, e => { if (!e.target.closest('.garden-side')) e.preventDefault(); }, { passive: false });
  function key(e) {
    if (open !== null || !hands) return false;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], in_ = { '+': STEP, '=': STEP, '-': -STEP }[e.key];
    if (e.ctrlKey || e.metaKey || e.altKey || (!by && !in_)) return false;
    if (by) hands.slideBy(by[0] * KEY_PX, by[1] * KEY_PX); else hands.nearer(in_);
    touched();
    wake();
    return true;
  }

  // ── the animals ──
  // They live in the px of the view at rest, so they leave when you move on.
  function sendAway() {
    if (animals) animals.clear();
    animals = null;
    life.replaceChildren();
  }
  function bringLife() {
    if (animals || reduced.matches || !M.settled) return;
    const land = M.land(foot + (M.cam.foot > 200 ? M.cam.foot - foot : 0)), scene = M.scene(land);
    let picture = M, on = { land, scene };
    const now = () => { if (picture !== M && M.settled) { picture = M; const l = M.land(foot + (M.cam.foot > 200 ? M.cam.foot - foot : 0)); on = { land: l, scene: M.scene(l) }; } return on; };
    animals = createLife({
      front: life, ground: land.y1, top: M.view.horizon * .8, size: Math.min(BIGGEST, Math.max(.6, land.scale * 1.05 / 110)),
      land: () => now().land, scene: () => now().scene, perches: () => now().scene.perches,
      wind: (x, t, who) => wind.wind(x, t, who), nudge: (...a) => wind.nudge(...a),
      now: () => ({ phase: skyPhase, season: season(new Date(), currentPlace().lat), date: new Date() }),
      dark: () => root.dataset.theme === 'dark', memory: memory.read(), onMemory: memory.write,
    });
    animals.greet();
  }
  let skyPhase = 'day';

  // ── when to draw ──
  const touched = () => { usedAt = performance.now(); };
  const watched = () => M && box.isConnected && root.dataset.view === 'garden' && !document.hidden && !root.classList.contains('focus-fullscreen-open');
  const wake = () => { if (!raf && watched()) { before = performance.now(); raf = requestAnimationFrame(loop); } };
  function loop(ms) {
    raf = 0;
    if (!watched()) return;
    const dt = ms - before;
    before = ms;
    const next = glide ? glideTo(ms) : open === null ? hands.step(dt) : null;
    if (next) {
      if (resting) { resting = false; life.classList.add('garden-life--away'); }
      cam = next;
      M.move(cam);
      if (ms - movedAt < 100) M.pace(dt);
      movedAt = ms;
      placeNames();
    } else if (!resting) {
      if (!hands.held() && ms - movedAt > SETTLE_AFTER) { sendAway(); M.rest(cam); resting = true; calmed = false; }
    } else {
      const still = reduced.matches, every = M.blowing || ms - usedAt < IDLE_AFTER ? FRAME_MS : IDLE_MS;
      if (!M.settled || (still ? !calmed : ms - last >= every)) {
        last = ms;
        if (!M.frame(ms / 1000, still)) calmed = true;
      }
      if (M.settled) {
        if (!coming) front.dataset.settled = 'true';
        if (!animals) { life.classList.remove('garden-life--away'); bringLife(); }
        animals?.tick(ms / 1000); // every frame: a wingbeat needs them
      }
      if (still && calmed && !hands.held()) return; // nothing more until it's touched
    }
    if (!resting) delete front.dataset.settled;
    raf = requestAnimationFrame(loop);
  }
  function play() {
    if (watched()) { calmed = false; wake(); return; }
    cancelAnimationFrame(raf);
    raf = 0;
  }
  reduced.addEventListener('change', () => { size = ''; if (reduced.matches) sendAway(); play(); });

  // For the tests: `settled` says it's at rest, painted, and nothing newer is coming.
  let coming = false;
  const soon = () => { coming = true; delete front.dataset.settled; };

  const index = () => areas.findIndex(a => a.id === open);
  return {
    el: box, front, show, soon, play, key,
    setPhase(p) { skyPhase = p; },
    // The open area's plants, in px of the stage; for its stories and Edit.
    picture: {
      at: (x, y) => M.plantAt(target(), x, y, index()),
      boxes: () => M.boxes(target(), index()),
      foot: id => M.foot(target(), id),
      unit: (x, y) => M.unit(target(), index(), x, y),
      choose(id) { M.choose(id); calmed = false; wake(); },
      lift(...a) { M.lift(...a); calmed = false; wake(); },
    },
  };
}
