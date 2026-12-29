// UI: the garden's creatures, drawn as baked sprites (art/life/).
//
// Who they are and what they do: visitors.js. When they come: schedule.js.
// How one is drawn: actor.js; the ways they take: path.js. This is their
// stage. It has no loop of its own: today-garden.js ticks it with the plants,
// so one switch stops both and a bird rides the very sway of the branch it
// sits on. Nothing here takes a tap.

import { split, between } from './rng.js';
import { createScheduler } from './schedule.js';
import { VISITORS } from './visitors.js';
import { warp } from './clearing.js';
import { groundPath, withTurns } from './path.js';
import { makeActor } from './actor.js';

const ART = new URL('../../../art/life/', import.meta.url);
const TREE_LIKE = 8;      // a perch lower than this (reference px) isn't one
const STEP = .05;         // the longest step, so a slow frame can't fling anybody
const LOW = .4;           // nobody flies in the upper part of a scene, whatever its `top` lets a plant do
const LEAP = 26;          // the widest water anybody jumps (nearest-ground px)
const f2 = n => n.toFixed(2);

// front: the element over the plants' canvas. ground: the y of its nearest
// ground; top: nothing goes above this y.
// land: the ground's depth, as clearing.js gives it: { far, near, over, at(v, x)
//   → { y, k, haze }, crest(x), banks(v) → { left, right } }. Left out, there is
//   one line to walk, at `ground`; without crest or banks, no hill or no water.
// scene() → { stands(), cover(g, r, near), air, painted }: the plants, to walk
//   among (scene.js); left out, everybody is in front of them all.
// perches() → [{ key, plant, v, x, y, h, root, who, flex, sturdy }]; now() →
// { phase, season, date }; wind(x, t, who), nudge(x, t, strength, reach): wind.js;
// dark(); size: 1 = a tree is 110px tall; memory, onMemory: see schedule.js;
// knots(): where the scene's parts are across the stage (clearing.js). All x
// and y in the layers' own px, t in seconds. Everything a creature does is
// measured on what it is given here, so a wider, deeper meadow needs no more.
//
// The page can change width under a visit (the areas panel opens). Nobody is
// sent away for it: a visit counts in the px of the width it began at, and
// `now`/`then` turn its x into the stage's own and back.
export function createLife({
  front, ground, top, land, scene, perches, knots = () => [0, front.clientWidth], now, wind, nudge, dark, size = 1,
  rng = Math.random, memory = {}, onMemory, visitors = VISITORS,
}) {
  const luck = split(rng);
  const who = createScheduler({ visitors, rng: split(rng), memory, onChange: onMemory });
  const visits = [], taken = new Set(), images = new Map(), pictures = new Map();
  let standing = []; // the plants, once a frame
  let W = front.clientWidth, places = knots(), spots = new Map(), night = dark(), t = 0, check = 0, manifest = null, epoch = 0, looks = 0, shade = null;

  const flat = { far: 1, near: 1, at: () => ({ y: ground, k: 1, haze: 0 }) };
  const lay = () => (typeof land === 'function' ? land() : land) || flat;

  const load = url => {
    if (!images.has(url)) {
      const im = new Image();
      im.src = url;
      images.set(url, im.decode().then(() => { pictures.set(url, im); }, e => { images.delete(url); throw e; }));
    }
    return images.get(url);
  };
  const srcOf = name => new URL(manifest[name].src[dark() ? 'dark' : 'light'], ART).href;
  const shadeNow = () => {
    if (shade) return shade;
    shade = document.createElement('canvas');
    shade.width = 96;
    shade.height = 32;
    const g = shade.getContext('2d'), pool = g.createRadialGradient(0, 0, 0, 0, 0, 16);
    pool.addColorStop(0, getComputedStyle(front).getPropertyValue('--garden-shade').trim() || 'transparent');
    pool.addColorStop(1, 'transparent');
    g.setTransform(3, 0, 0, 1, 48, 16);
    g.fillStyle = pool;
    g.fillRect(-16, -16, 32, 32);
    return shade;
  };

  const element = (style, host) => {
    const d = document.createElement('div');
    d.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform,opacity;opacity:0;${style}`;
    host.append(d);
    return d;
  };
  const put = (o, transform, opacity) => {
    if (o.shownTransform !== transform) o.el.style.transform = o.shownTransform = transform;
    const q = opacity < .004 ? '0' : opacity.toFixed(3);
    if (o.shownOpacity !== q) o.el.style.opacity = o.shownOpacity = q;
  };

  // What one visit can see and use: visitors.js calls it `s`.
  function stageFor(visit, entry) {
    const items = new Set(), held = new Set(), host = front;
    const add = o => { items.add(o); return o; };
    const born = places, W0 = W;
    let toNow = x => x, toThen = toNow;
    visit.move = () => { toNow = warp(born, places); toThen = warp(places, born); };
    const seen = p => ({ v: 1, ...p, x: toThen(p.x), root: toThen(p.root) });
    const at = (v, x) => lay().at(v, toNow(x));
    // How much of a creature there would be behind plants, 0..1. A tree hides
    // little at its foot.
    const hiddenAt = (x, v, w, h) => {
      if (!scene) return 0;
      const { y, k } = at(v, x), left = toNow(x) - w * k / 2, wide = w * k, tall = h * k;
      let seenPart = 1;
      for (const p of standing) {
        if (p.v <= v) continue;
        const over = Math.min(left + wide, p.x + p.w / 2) - Math.max(left, p.x - p.w / 2);
        const high = Math.min(y, p.y - p.h * (p.tree ? .4 : 0)) - Math.max(y - tall, p.y - p.h);
        if (over > 0 && high > 0) seenPart *= 1 - .8 * (over / wide) * (high / tall);
      }
      return 1 - seenPart;
    };
    const s = {
      W: W0,
      get H() { return ground; },
      top,
      // The highest anybody flies.
      skyline: Math.max(top, ground * LOW),
      get t() { return t; },
      get phase() { return now().phase; },
      size, leaving: false,
      rand: (a, b) => between(luck, a, b),
      chance: p => luck() < p,
      pick: list => list[Math.floor(luck() * list.length)],
      side: () => (luck() < .5 ? -1 : 1),
      wind: (x, who) => wind(toNow(x), t, who),
      nudge: (x, k, reach = 16) => nudge(toNow(x), t, k, reach * size),
      get others() { return visits.length - 1; },

      get land() { return lay(); },
      at,
      // A depth to be at: anywhere, but more often near you, where it's seen.
      depth(far = .22) {
        const { far: f, near } = lay(), a = Math.max(f, Math.min(near, far));
        return a + (near - a) * luck() ** .75;
      },
      // A height in the air over a place: 0 is as high as anybody goes, 1 the ground.
      air: (u, x, v) => { const y = at(v, x).y; return Math.min(y, s.skyline + (y - s.skyline) * u); },

      // A free perch. high: the upper half; highest: the tallest plant.
      perch({ high, highest, not, around } = {}) {
        let list = [...spots.values()].filter(p => !taken.has(p.key) && p.key !== not
          && p.x > 14 * size && p.x < W - 14 * size && p.h > TREE_LIKE * size && p.y > top + 6 * size);
        if (!list.length) return null;
        // around: a slow flier picks one close by, where there is one.
        const close = around ? list.filter(p => Math.abs(toThen(p.x) - around.x) < 300 * size && Math.abs(p.y - around.at) < 200 * size) : [];
        if (close.length) list = close;
        list.sort((a, b) => b.h - a.h);
        if (highest) list = (list.some(p => p.sturdy) ? list.filter(p => p.sturdy) : list).slice(0, 1);
        else if (high) list = list.slice(0, Math.ceil(list.length / 2));
        const p = seen(s.pick(list));
        taken.add(p.key);
        held.add(p.key);
        return p;
      },
      free(p) { taken.delete(p.key); held.delete(p.key); },
      onPerch(p) {
        if (p.ground) return { x: p.x, y: at(p.v, p.x).y - 2 * size, v: p.v, rot: 0 };
        const spot = spots.get(p.key);
        if (spot) Object.assign(p, seen(spot)); else s.leaving = true; // its plant is gone
        const k = s.wind(p.root, p.who) * p.flex;
        return { x: p.x + k * p.h, y: p.y, v: p.v, rot: Math.atan(k) * .8 };
      },

      // The water at a depth, or null; which side of it a place is on (0 with
      // no water); and the nearest dry x, `room` clear of it (dir: on that side).
      water(v) { const w = lay().banks?.(v); return w ? { left: toThen(w.left), right: toThen(w.right) } : null; },
      bank(x, v) { const w = s.water(v); return w ? (x < (w.left + w.right) / 2 ? -1 : 1) : 0; },
      dry(x, v, room, dir) {
        const w = s.water(v);
        if (!w) return x;
        const clear = room * size * at(v, x).k, l = w.left - clear, r = w.right + clear;
        if (x <= l || x >= r) return x;
        return dir ? (dir > 0 ? r : l) : (x - l < r - x ? l : r);
      },
      // Somewhere to be: dry, on the scene, out in the open rather than behind
      // a plant, and not where somebody else is. bank: only on that side.
      spot(a, { x = a.x, within = W0, room = 20, bank = 0, far } = {}) {
        const edge = Math.min(W0 * .2, 30 * size + a.wide / 2);
        let best = null, least = Infinity;
        for (let i = 0; i < 9; i++) {
          let v = s.depth(far);
          // In a deep meadow, not all the way up or down it at once: that is minutes of walking.
          for (let n = 0; n < 12 && a.v > 0 && Math.abs(at(v, a.x).y - at(a.v, a.x).y) > 90 * size; n++) v = (v + a.v) / 2;
          const lo = Math.max(edge, x - within), hi = Math.min(W0 - edge, x + within);
          let q = { x: s.dry(between(luck, Math.min(lo, hi), hi), v, room, bank), v };
          if (bank && s.bank(q.x, v) !== bank) q = { x: s.dry(s.water(v)[bank < 0 ? 'left' : 'right'], v, room, bank), v };
          let cost = hiddenAt(q.x, v, a.wide, a.tall) + luck() * .35;
          if (q.x < edge || q.x > W0 - edge) cost += 1;
          for (const o of s.near(a)) cost += Math.max(0, 1 - Math.hypot((o.x - q.x) / (a.wide + 20 * size), (o.v - v) * 1.5));
          if (cost < least) { least = cost; best = q; }
        }
        return best;
      },
      near: a => visits.flatMap(v => [...(v.items || [])]).filter(o => o.name && o !== a),
      // A place behind a plant that hides it, or null.
      hide(a, x = null) {
        if (!scene) return null;
        const list = [];
        for (const p of standing) {
          const v = p.v - .04, px = toThen(p.x);
          if (v < lay().far || px < 20 * size || px > W0 - 20 * size || s.dry(px, v, 12) !== px) continue;
          if (x !== null && Math.abs(px - x) > 260 * size) continue;
          if (hiddenAt(px, v, a.wide, a.tall) > .45) list.push({ x: px, v });
        }
        return list.length ? s.pick(list) : null;
      },
      // Over the ground to a place, in as many parts as it takes: around the
      // water's near side, or over it where it is narrow. → [{ to, way, leap }]
      route(a, to, { room = 14, bow = .12 } = {}) {
        const parts = [], { near, far } = lay();
        const leg = (from, goal) => {
          const side = s.bank(from.x, from.v), clear = room * size;
          const edge = x => Math.max(26 * size, Math.min(W0 - 26 * size, x));
          const wide = (x, v) => { const e = edge(x), w = s.water(v); return !w ? e : side < 0 ? Math.min(e, w.left - clear) : Math.max(e, w.right + clear); };
          let was = from;
          for (const q of withTurns(from, goal, at, wide, side || s.side())) {
            const long = Math.min(1, Math.abs(q.x - was.x) / (220 * size));
            const way = groundPath({ from: was, to: q, at, banks: s.water, side, room: clear, near, far, bow: between(luck, -bow, bow) * long });
            parts.push({ to: q, way });
            was = q;
          }
        };
        const here = { x: a.x, v: a.v }, b0 = s.bank(here.x, here.v), b1 = s.bank(to.x, to.v);
        if (b0 === b1) { leg(here, to); return parts; }
        let best = null, least = Infinity;
        for (let i = 0; i < 8; i++) {
          const v = between(luck, far, near), w = s.water(v), gap = (w.right - w.left) / at(v, w.left).k / size;
          const cost = (gap > LEAP ? 9 + gap : gap / 40) + Math.abs(v - here.v) + Math.abs(v - to.v) + luck() * .4;
          if (cost < least) { least = cost; best = { v, w }; }
        }
        const clear = 5 * size * at(best.v, best.w.left).k, side = b => ({ x: b < 0 ? best.w.left - clear : best.w.right + clear, v: best.v });
        leg(here, side(b0));
        parts.push({ to: side(b1), leap: true });
        leg(side(b1), to);
        return parts;
      },

      // A ring spreading on the water, where somebody drinks.
      ripple(x, v) {
        const began = t, { y, k } = at(v, x), w = 16 * size * k;
        const o = {
          el: element(`width:${w}px;height:${w * .34}px;border-radius:50%;border:1px solid var(--garden-ripple);box-sizing:border-box;transform-origin:50% 50%`, host),
          draw() {
            const u = (t - began) / 2.2;
            if (u >= 1) { o.el.remove(); items.delete(o); return; }
            put(o, `translate(${f2(toNow(x) - w / 2)}px,${f2(y + size - w * .17)}px) scale(${(.2 + .8 * u).toFixed(3)})`, Math.min(1, u * 8) * (1 - u));
          },
        };
        o.el.dataset.v = v.toFixed(3);
        return add(o); // no z-index: under whoever is drinking
      },

      actor(name, { size: own = 1 } = {}) {
        const m = manifest[name];
        const a = makeActor({
          name, m, z: m.scale * size * own, size, host, walks: entry.lives === 'ground', stop: () => s.leaving,
          stage: {
            at, toNow: x => toNow(x), width: () => W, top, dpr: Math.min(2, window.devicePixelRatio || 1),
            picture: n => pictures.get(srcOf(n)), shade: shadeNow, look: () => looks,
            covered: (r, o) => !!scene && standing.some(p => inFront(p, o) && p.x + p.w > r.x && p.x - p.w < r.x + r.w && p.y > r.y && p.y - p.h < r.y + r.h),
            cover: (g, r, o) => scene().cover(g, r, p => inFront(p, o)),
            air: () => scene?.().air ?? 'transparent', painted: () => scene().painted,
            // Whoever has gone over the hill is behind it: the y of its crest.
            crest: o => (lay().crest && o.v < lay().over && o.y === null ? lay().crest(toNow(o.x)) : null),
          },
        });
        return add(a);
      },
      // A soft point of light.
      glow(color, d, tight) {
        const w = d * size;
        const o = {
          el: element(`width:${w}px;height:${w}px;border-radius:50%;background:radial-gradient(closest-side,var(--garden-light) 0,${color} ${tight ? 45 : 22}%,color-mix(in srgb,${color} 27%,transparent) ${tight ? 60 : 45}%,transparent)`, host),
          x: -99, y: 0, k: 1, opacity: 0,
          draw() { put(o, `translate(${f2(toNow(o.x) - w / 2)}px,${f2(o.y - w / 2)}px) scale(${o.k.toFixed(3)})`, o.opacity); },
        };
        o.el.style.transformOrigin = '50% 50%';
        o.el.style.zIndex = 9999;
        return add(o);
      },
      line(color, thick) {
        const o = {
          el: element(`width:100px;height:${thick}px;transform-origin:0 50%;background:${color}`, host),
          from: [0, 0], to: [0, 0], opacity: 0,
          draw() {
            const x = toNow(o.from[0]), y = o.from[1], dx = toNow(o.to[0]) - x, dy = o.to[1] - y;
            put(o, `translate(${f2(x)}px,${f2(y)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scaleX(${(Math.hypot(dx, dy) / 100).toFixed(4)})`, o.opacity);
          },
        };
        o.el.style.zIndex = 9998;
        return add(o);
      },
    };
    // The plant it sits on is never in front of it.
    const inFront = (p, a) => p.v > a.v && p.id !== a.on?.plant;

    visit.stage = s;
    visit.items = items;
    visit.move();
    visit.end = () => {
      for (const i of [...items]) i.el.remove();
      for (const k of held) taken.delete(k);
    };
    return s;
  }

  async function bring(entry) {
    const visit = { id: entry.id, entry, born: epoch };
    visits.push(visit);
    try {
      manifest ??= await (await fetch(new URL('creatures.json', ART))).json();
      await Promise.all(entry.art.map(name => load(srcOf(name))));
      if (visit.born !== epoch) return; // cleared while its art loaded
      const run = entry.act(stageFor(visit, entry));
      run.next();
      visit.run = run;
    } catch {
      if (visits.includes(visit)) who.undo(entry);
      drop(visit); // offline before the art was cached: nobody comes, nothing breaks
    }
  }
  const drop = visit => {
    visit.end?.();
    const i = visits.indexOf(visit);
    if (i >= 0) visits.splice(i, 1);
  };

  function step(dt) {
    if (scene) standing = scene().stands();
    spots = new Map(perches().map(p => [p.key, p]));
    if ((check -= dt) <= 0) { // once a second: who should be here?
      check = 1;
      const tall = [...spots.values()].filter(p => p.sturdy).map(p => p.h);
      const here = { ...now(), tallest: Math.max(0, ...tall) / size };
      for (const v of visits) if (v.stage && !v.entry.when.includes(here.phase)) v.stage.leaving = true;
      const next = who.tick(1, here, visits.map(v => v.id));
      if (next) bring(next);
    }
    for (const v of [...visits]) {
      if (!v.run) continue;
      if (v.run.next(dt).done) drop(v);
      else for (const i of v.items) i.pass?.(dt);
    }
  }

  const draw = () => { for (const v of visits) if (v.items) for (const i of v.items) i.draw(); };

  return {
    // at: seconds, on the clock the wind is asked with. Time only passes for
    // the creatures while they're ticked: a pause isn't made up for.
    tick(at) {
      const dt = Math.min(STEP, Math.max(0, at - t));
      t = at;
      step(dt);
      draw();
    },
    draw,
    greet: who.greet,
    // The scene has changed under them: its width, or the theme. They stay.
    move() {
      W = front.clientWidth;
      places = knots();
      if (scene) standing = scene().stands();
      looks++; // painted again, in the new light
      for (const v of visits) if (v.stage) v.move();
      if (night === dark()) return;
      night = dark();
      shade = null;
      const names = new Set(visits.flatMap(v => v.entry.art));
      for (const n of manifest ? names : []) load(srcOf(n)).then(() => { looks++; draw(); }, () => {});
    },
    // Everybody off at once: this stage is being taken down.
    clear() {
      epoch++;
      for (const v of [...visits]) { who.undo(v.entry); drop(v); }
    },
    get here() { return visits.filter(v => v.run).map(v => v.id); },
    // For the tests: every creature on the stage, as it is this moment.
    get cast() { return visits.filter(v => v.run).flatMap(v => [...v.items].filter(i => i.name)); },
  };
}
