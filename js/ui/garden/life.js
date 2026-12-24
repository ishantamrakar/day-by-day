// UI: the garden's creatures, drawn as baked sprites (art/life/).
//
// Who they are and what they do: visitors.js. When they come: schedule.js.
// This is their stage. It has no loop of its own: today-garden.js ticks it
// with the plants, so one switch stops both and a bird rides the very sway of
// the branch it sits on. Nothing here takes a tap, and after a sprite is made
// only transform and opacity are written.

import { split, between } from './rng.js';
import { createScheduler } from './schedule.js';
import { VISITORS } from './visitors.js';

const ART = new URL('../../../art/life/', import.meta.url);
const TREE_LIKE = 8;      // a perch lower than this (reference px) isn't one
const STEP = .05;         // the longest step, so a slow frame can't fling anybody
const f2 = n => n.toFixed(2);

// front: the element over the plants' canvas. ground: the y walkers walk at;
// top: nothing goes above this y; stream(y) → { left, right }, the water's
// banks at that depth; perches() →
// [{ key, x, y, h, root, flex, sturdy }]; now() → { phase, season, date };
// wind(x, t), nudge(x, t, strength, reach): wind.js; dark(); size: 1 = a tree
// is 110px tall; memory, onMemory: see schedule.js. All x and y in the
// layers' own px, t in seconds.
export function createLife({
  front, ground, top, stream, perches, now, wind, nudge, dark, size = 1,
  rng = Math.random, memory = {}, onMemory, visitors = VISITORS,
}) {
  const luck = split(rng);
  const who = createScheduler({ visitors: visitors, rng: split(rng), memory, onChange: onMemory });
  const visits = [], taken = new Set(), images = new Map();
  let W = front.clientWidth, t = 0, check = 0, manifest = null, epoch = 0;

  const load = url => {
    if (!images.has(url)) {
      const im = new Image();
      im.src = url;
      images.set(url, im.decode().catch(e => { images.delete(url); throw e; }));
    }
    return images.get(url);
  };
  const srcOf = name => new URL(manifest[name].src[dark() ? 'dark' : 'light'], ART).href;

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
    const s = {
      get W() { return W; },
      get H() { return ground; },
      top,
      get t() { return t; },
      get phase() { return now().phase; },
      size, leaving: false,
      rand: (a, b) => between(luck, a, b),
      chance: p => luck() < p,
      pick: list => list[Math.floor(luck() * list.length)],
      side: () => (luck() < .5 ? -1 : 1),
      wind: x => wind(x, t),
      nudge: (x, k, reach = 16) => nudge(x, t, k, reach * size),

      // A free perch. high: the upper half; highest: the tallest plant.
      perch({ high, highest } = {}) {
        let list = perches().filter(p => !taken.has(p.key)
          && p.x > 14 * size && p.x < W - 14 * size && p.h > TREE_LIKE * size && p.y > top + 6 * size);
        if (!list.length) return null;
        list.sort((a, b) => b.h - a.h);
        if (highest) list = (list.some(p => p.sturdy) ? list.filter(p => p.sturdy) : list).slice(0, 1);
        else if (high) list = list.slice(0, Math.ceil(list.length / 2));
        const p = s.pick(list);
        taken.add(p.key);
        held.add(p.key);
        return p;
      },
      free(p) { taken.delete(p.key); held.delete(p.key); },
      onPerch(p) {
        const k = wind(p.root, t) * p.flex;
        return { x: p.x + k * p.h, y: p.y, rot: Math.atan(k) * .8 };
      },

      * pause(a, b) { for (let u = s.rand(a, b); u > 0 && !s.leaving;) u -= yield; },
      // The water where this one walks; and the nearest dry place to x, `room`
      // px clear of it (dir: on that side, for somebody going across).
      water: a => stream(a.floor()),
      dry(x, a, room, dir) {
        const w = stream(a.floor()), l = w.left - room * size, r = w.right + room * size;
        if (x <= l || x >= r) return x;
        return dir ? (dir > 0 ? r : l) : (x - l < r - x ? l : r);
      },
      // A ring spreading on the water, where somebody drinks.
      ripple(x, a) {
        const born = t, y = a.floor() + size, w = 16 * size;
        const o = {
          el: element(`width:${w}px;height:${w * .34}px;border-radius:50%;border:1px solid var(--garden-ripple);box-sizing:border-box;transform-origin:50% 50%`, host),
          draw() {
            const u = (t - born) / 1.5;
            if (u >= 1) { o.el.remove(); items.delete(o); return; }
            put(o, `translate(${f2(x - w / 2)}px,${f2(y - w * .17)}px) scale(${(.2 + .8 * u).toFixed(3)})`, 1 - u);
          },
        };
        host.prepend(o.el); // under whoever is drinking
        return add(o);
      },

      actor: (name, o) => add(makeActor(name, o)),
      // A soft point of light.
      glow(color, d, tight) {
        const w = d * size;
        const o = {
          el: element(`width:${w}px;height:${w}px;border-radius:50%;background:radial-gradient(closest-side,var(--garden-light) 0,${color} ${tight ? 45 : 22}%,color-mix(in srgb,${color} 27%,transparent) ${tight ? 60 : 45}%,transparent)`, host),
          x: -99, y: 0, opacity: 0,
          draw() { put(o, `translate(${f2(o.x - w / 2)}px,${f2(o.y - w / 2)}px)`, o.opacity); },
        };
        return add(o);
      },
      line(color, thick) {
        const o = {
          el: element(`width:100px;height:${thick}px;transform-origin:0 50%;background:${color}`, host),
          from: [0, 0], to: [0, 0], opacity: 0,
          draw() {
            const [x, y] = o.from, dx = o.to[0] - x, dy = o.to[1] - y;
            put(o, `translate(${f2(x)}px,${f2(y)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scaleX(${(Math.hypot(dx, dy) / 100).toFixed(4)})`, o.opacity);
          },
        };
        return add(o);
      },
    };

    // A creature: one sprite sheet, moved behind a window one frame in size.
    function makeActor(name, { size: own = 1 } = {}) {
      const m = manifest[name], z = m.scale * size * own, w = m.fw * z, h = m.fh * z;
      const walks = entry.lives === 'ground', stride = (m.stride || 14) * size * own;
      const shadow = walks && { el: element(`width:${f2(stride * 1.5)}px;height:${f2(5 * size)}px;border-radius:50%;background:radial-gradient(closest-side,var(--garden-shade),transparent)`, host) };
      const box = element(`width:${f2(w)}px;height:${f2(h)}px;overflow:hidden;transform-origin:${f2(m.baseX * z)}px ${f2(m.baseY * z)}px`, host);
      const img = document.createElement('img');
      img.alt = '';
      img.src = srcOf(name);
      img.style.cssText = `position:absolute;left:0;top:0;width:${f2(m.cols * w)}px;height:${f2(m.rows * h)}px;max-width:none`;
      box.append(img);
      let frame = -1;
      const a = {
        el: box, x: -999, y: 0, face: 1, rot: 0, opacity: 1, lift: 0, dist: 0, gone: false,
        lane: walks ? luck() * 6 * size : 0, // how near you it walks, so they don't all keep to one line
        floor: () => ground + a.lane,
        fade: 28, // px over which it fades at the sides, so it never pops at a cut
        // The frame `u` (0..1) of the way through a clip.
        show(clip, u) {
          const [at, n] = m.clips[clip], i = at + Math.max(0, Math.min(n - 1, Math.floor(u * n)));
          if (i === frame) return;
          frame = i;
          img.style.transform = `translate(${f2(-(i % m.cols) * w)}px,${f2(-Math.floor(i / m.cols) * h)}px)`;
        },
        * hold(secs) {
          for (let u = 0; u < secs && !(s.leaving && u > .4);) { u += yield; a.stick?.(); }
        },
        * play(clip, { times = 1, back: backwards = false } = {}) {
          const [, n, fps] = m.clips[clip];
          for (let k = 0; k < times && !(s.leaving && k); k++) {
            for (let u = 0; u < n / fps;) {
              const q = Math.min(.999, u * fps / n);
              a.show(clip, backwards ? .999 - q : q);
              u += yield;
              a.stick?.();
            }
          }
        },
        * hop(up, secs) {
          for (let u = 0; u < secs;) {
            u += yield;
            a.stick?.();
            a.lift = (a.stick ? a.lift : 0) + up * Math.sin(Math.PI * Math.min(1, u / secs));
          }
          if (a.stick) a.stick(); else a.lift = 0;
        },
        enter(dir) { a.face = dir; a.x = dir > 0 ? -w * .6 : W + w * .6; },
        exitX(step = 1e6) {
          return a.face > 0 ? Math.min(W + w * .7, a.x + step * size) : Math.max(-w * .7, a.x - step * size);
        },
        // Walk or run to x. The frame comes from the distance covered, so
        // feet stay planted. snap: how sharply it starts and stops (px/s²);
        // land: end on the first frame of the stride, to go into a pose;
        // leap: jump the stream, this high, instead of running through it.
        * travel(clip, to, speed, { snap = 80, land, leap } = {}) {
          const water = leap && stream(a.floor()), from = water && water.left - 9 * size, over = water && water.right + 9 * size;
          const acc = snap * size, top = speed * size;
          let v = 0;
          a.face = to > a.x ? 1 : -1;
          for (;;) {
            const dt = yield, left = Math.abs(to - a.x);
            if (left < .4) break;
            v = Math.min(v + acc * dt, top, Math.sqrt(2 * acc * left) + 2 * size);
            const u = water ? (a.x - from) / (over - from) : -1, inAir = u > 0 && u < 1 && (to - from) * (to - over) > 0;
            if (inAir) v = Math.max(v, 125 * size);
            if (water) a.lift = inAir ? leap * size * Math.sin(Math.PI * u) : 0;
            const d = Math.min(left, v * dt);
            a.x += a.face * d;
            a.dist += d;
            a.show(clip, land === undefined ? (a.dist / stride) % 1 : (1 - ((left - d) / stride) % 1) % 1);
          }
          a.lift = 0;
          a.gone = a.x < -w * .5 || a.x > W + w * .5;
        },
        draw() {
          const y = Math.max(top, (walks ? a.floor() : a.y) - a.lift);
          const side = Math.min(a.x, W - a.x) + w * .5; // measured from its leading edge
          a.shown = a.opacity * Math.max(0, Math.min(1, side / (a.fade + w * .5)));
          put(a, `translate(${f2(a.x - m.baseX * z)}px,${f2(y - m.baseY * z)}px) rotate(${a.rot.toFixed(3)}rad) scaleX(${a.face})`, a.shown);
          if (shadow) put(shadow, `translate(${f2(a.x - stride * .75)}px,${f2(a.floor() - 2.6 * size)}px)`, a.shown * Math.max(0, 1 - a.lift / (34 * size))); // fainter as it leaves the ground
        },
        remove() { box.remove(); if (shadow) shadow.el.remove(); items.delete(a); },
      };
      return a;
    }

    visit.stage = s;
    visit.items = items;
    visit.end = () => {
      for (const i of [...items]) if (i.remove) i.remove(); else i.el.remove();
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
    if ((check -= dt) <= 0) { // once a second: who should be here?
      check = 1;
      const tall = perches().filter(p => p.sturdy).map(p => p.h);
      const here = { ...now(), tallest: Math.max(0, ...tall) / size };
      for (const v of visits) if (v.stage && !v.entry.when.includes(here.phase)) v.stage.leaving = true;
      const next = who.tick(1, here, visits.map(v => v.id));
      if (next) bring(next);
    }
    for (const v of [...visits]) if (v.run && v.run.next(dt).done) drop(v);
  }

  return {
    // at: seconds, on the clock the wind is asked with. Time only passes for
    // the creatures while they're ticked: a pause isn't made up for.
    tick(at) {
      const dt = Math.min(STEP, Math.max(0, at - t));
      t = at;
      step(dt);
      for (const v of visits) if (v.items) for (const i of v.items) i.draw();
    },
    greet: who.greet,
    // Everybody off at once: the plants they sat on have moved.
    clear() {
      epoch++;
      for (const v of [...visits]) { who.undo(v.entry); drop(v); }
      W = front.clientWidth;
    },
    get here() { return visits.filter(v => v.run).map(v => v.id); },
  };
}
