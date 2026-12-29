// UI: one creature on its stage (life.js): a canvas its own size, moved about.
//
// Pictures come from its sprite sheet, and one never just replaces another:
// frames next to each other are mixed, and a change of pose melts over
// (`voices`), because a snap from one to the next is what made them move
// abruptly (maintainer, 2026-12-28). It is painted again only when what it
// shows has changed; at rest nothing is painted at all.
//
// Smaller and hazier further off, and the plants in front of it are painted
// over it (scene.js cover), so it passes behind them.

import { coast, ease, timing } from './path.js';

const LOOPS = new Set(['nibble', 'lap', 'graze', 'run', 'trot', 'walk', 'hover']); // the last frame leads to the first
const BLEND = .24;       // seconds a change of pose takes
const FLIP = .42;        // seconds in which something in the air banks round
const NARROW = .3;       // how thin it gets on the way
const SHADOW_REACH = 34; // px off the ground at which its shadow is gone
const SWAY = 15;         // times a second it is painted again, only because the plants in front of it sway
const f2 = n => n.toFixed(2);

// m: its entry in creatures.json. z: px per px of the sheet at the nearest
// ground. stage: see life.js `actor`.
export function makeActor({ name, m, z, size, host, stage, walks, stop }) {
  const half = Math.max(m.baseX, m.fw - m.baseX) * z + 2, up = m.baseY * z + 2;
  const stride = (m.stride || 14) * size * (z / (m.scale * size)), reach = SHADOW_REACH * size;
  const below = Math.max((m.fh - m.baseY) * z, walks ? reach + 4 * size : 0) + 2, dpr = stage.dpr;
  const el = document.createElement('canvas'), g = el.getContext('2d');
  el.width = Math.ceil(half * 2 * dpr);
  el.height = Math.ceil((up + below) * dpr);
  el.dataset.creature = name;
  el.style.cssText = `position:absolute;left:0;top:0;width:${el.width / dpr}px;height:${el.height / dpr}px;transform-origin:${f2(half)}px ${f2(up)}px;will-change:transform,opacity;opacity:0`;
  host.append(el);

  // What it shows: [{ clip, i, j, mix, face, w }], the newest last. Their
  // weights always add up to one.
  let voices = [], blend = 0, blendFor = BLEND, flip = null, squash = 1, painted = '', transform = '', shown = '', zed = '', age = 0;

  const a = {
    el, name, x: -999, v: 1, y: null, face: 1, rot: 0, opacity: 1, lift: 0, stick: null, on: null,
    fade: 28,     // px over which it fades at the sides, so it never pops at a cut
    pace: 1,      // how fast its clips play
    breath: walks ? .012 : 0,
    wide: m.fw * z, tall: m.baseY * z, stride,
    // y: null while it stands on the ground (lift: off it, in a hop).
    get ground() { return stage.at(a.v, a.x); },
    floor: () => a.ground.y,
    get k() { return a.ground.k; },
    get at() { return a.y ?? a.floor() - a.lift; },
    clip: c => m.clips[c],
    // For the tests: what it shows, and how thin it is as it banks.
    get voices() { return voices; },
    get thin() { return squash; },

    // `u` of the way through a clip: 0..1, or round and round for a loop.
    show(clip, u, { loop = LOOPS.has(clip), over = BLEND } = {}) {
      const [first, n] = m.clips[clip], f = loop ? ((u % 1) + 1) % 1 * n : Math.max(0, Math.min(1, u)) * (n - 1);
      const i = Math.min(n - 1, Math.floor(f)), j = loop ? (i + 1) % n : Math.min(n - 1, i + 1);
      let now = voices[voices.length - 1];
      if (!now || now.clip !== clip || now.face !== a.face) {
        // Whatever it was showing stays as it was, and fades.
        const share = ease(blend);
        voices.forEach((q, at) => { q.w *= at === voices.length - 1 ? share : 1 - share; });
        voices = voices.filter(q => q.w > .02);
        const sum = voices.reduce((t, q) => t + q.w, 0);
        voices.forEach(q => { q.w /= sum; });
        blend = voices.length ? 0 : 1;
        blendFor = over;
        voices.push(now = { clip, w: 1 });
      }
      Object.assign(now, { face: a.face, i: first + i, j: first + j, mix: f - i });
    },

    * hold(secs) {
      for (let u = 0; u < secs && !(stop() && u > .4);) { u += yield; a.stick?.(); }
    },
    * play(clip, { times = 1, back = false, rate = 1 } = {}) {
      const [, n, fps] = m.clips[clip], secs = n / (fps * a.pace * rate);
      for (let k = 0; k < times && !(stop() && k); k++) {
        for (let u = 0; u < secs;) {
          const q = Math.min(1, u / secs);
          a.show(clip, back ? 1 - q : q);
          u += yield;
          a.stick?.();
        }
      }
      a.show(clip, back ? 0 : 1);
    },
    // Round to face the other way: it turns through facing you, on the spot.
    * turn(dir, secs) {
      if (a.face === dir) return;
      const clip = a.on ? 'about' : 'round';
      if (!m.clips[clip]) { a.bank(dir); yield* a.hold(FLIP); return; }
      for (let t = 0; t < secs;) {
        t += yield;
        const u = ease(Math.min(1, t / secs));
        if (u >= .5) a.face = dir; // straight on, both ways look the same
        a.show(clip, 1 - Math.abs(2 * u - 1), { over: a.face === dir ? .16 : BLEND });
        a.stick?.();
      }
    },
    // The same in the air, while it flies on: it thins as it banks.
    bank(dir) { if (!flip && a.face !== dir) flip = { t: 0, dir }; },

    // Along a way over the ground (path.js), from d0 to d1 of it. The frame
    // comes from the distance walked, so feet stay planted; it ends on the
    // stride's first frame (or `foot`), to go into a pose.
    * travel(clip, way, { speed, ramp = 1, foot = 0, d0 = 0, d1 = way.length, each }) {
      const length = d1 - d0;
      if (length < .5) return;
      const s = stride / size, { secs, up: u0, down } = timing(length / size, speed, ramp, ramp);
      for (let t = 0; t < secs;) {
        t += yield;
        const d = length * coast(Math.min(1, t / secs), u0, down), p = way.at(d0 + d);
        a.x = p.x;
        a.v = p.v;
        a.show(clip, foot + (d - length) / size / s, { loop: true, over: .34 });
        each?.(d0 + d);
      }
    },
    * fadeTo(to, secs) {
      const from = a.opacity;
      for (let t = 0; t < secs;) { t += yield; a.opacity = from + (to - from) * ease(Math.min(1, t / secs)); a.stick?.(); }
    },

    pass(dt) {
      age += dt;
      blend = Math.min(1, blend + dt / blendFor);
      if (blend === 1 && voices.length > 1) voices = voices.slice(-1);
      if (voices.length === 1) voices[0].w = 1;
      if (!flip) return;
      flip.t += dt / FLIP;
      squash = Math.max(NARROW, Math.abs(Math.cos(Math.PI * Math.min(1, flip.t))));
      if (flip.t >= .5 && a.face !== flip.dir) {
        a.face = flip.dir;
        const q = voices[voices.length - 1];
        if (q) { // the same moment of the wingbeat, the other way round
          voices.push({ ...q, face: a.face });
          blend = 0;
          blendFor = .1;
        }
      }
      if (flip.t >= 1) { flip = null; squash = 1; }
    },

    draw() {
      const x = stage.toNow(a.x), { y: floor, k, haze } = a.ground;
      const y = Math.max(stage.top, a.at), W = stage.width(), side = Math.min(x, W - x) + a.wide * .5; // from its leading edge
      a.shown = a.opacity * Math.max(0, Math.min(1, side / (a.fade + a.wide * .5)));
      const lung = a.breath && !a.y ? 1 + a.breath * (.5 + .5 * Math.sin(age * 1.7)) : 1;
      const t = `translate(${f2(x - half)}px,${f2(y - up)}px) rotate(${a.rot.toFixed(3)}rad) scaleY(${lung.toFixed(3)})`;
      if (t !== transform) el.style.transform = transform = t;
      const o = a.shown < .004 ? '0' : a.shown.toFixed(3);
      if (o !== shown) el.style.opacity = shown = o;
      const deep = String(Math.round(floor * 4));
      if (deep !== zed) el.style.zIndex = zed = deep; // the nearer one in front
      if (a.shown < .004 || !voices.length) return;
      const height = walks ? Math.max(0, floor - y) : 0;
      const r = { x: x - half * k, y: y - up * k, w: half * 2 * k, h: up * k + Math.max((m.fh - m.baseY) * z * k, height + 3 * size) };
      const hidden = stage.covered(r, a), crest = stage.crest(a);
      const share = ease(blend), look = voices.map((q, i) => `${q.i}.${Math.round(q.mix * 24)}.${q.face}.${voices.length === 1 ? 1 : Math.round((i === voices.length - 1 ? share : q.w * (1 - share)) * 24)}`).join();
      const key = `${look}|${k.toFixed(3)}|${squash.toFixed(2)}|${walks ? Math.min(reach, height).toFixed(1) : ''}|${haze.toFixed(2)}|${stage.look()}|${hidden || crest !== null ? `${hidden ? Math.floor(stage.painted() * SWAY) : ''} ${Math.round(x * 3)} ${Math.round(y * 3)} ${a.rot.toFixed(2)}` : ''}`;
      if (key === painted) return;
      painted = key;
      paint(share, k, haze, height, hidden && r, x, y, crest);
    },
    remove() { el.remove(); },
  };

  function paint(share, k, haze, height, hidden, x, y, crest) {
    const im = stage.picture(name);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, el.width, el.height);
    if (!im) return;
    g.imageSmoothingQuality = 'high';
    g.globalCompositeOperation = 'lighter'; // a true mix: what two pictures share stays solid
    voices.forEach((q, at) => {
      const w = voices.length === 1 ? 1 : at === voices.length - 1 ? share : q.w * (1 - share);
      g.setTransform(dpr * k * squash * q.face, 0, 0, dpr * k, half * dpr, up * dpr);
      for (const [i, part] of [[q.i, 1 - q.mix], [q.j, q.mix]]) {
        if (w * part < .01) continue;
        g.globalAlpha = w * part;
        g.drawImage(im, (i % m.cols) * m.fw, Math.floor(i / m.cols) * m.fh, m.fw, m.fh, -m.baseX * z, -m.baseY * z, m.fw * z, m.fh * z);
      }
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (haze > .02) { // the air between, as on the plants
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = haze * .8;
      g.fillStyle = stage.air();
      g.fillRect(0, 0, el.width, el.height);
    }
    const dark = walks ? 1 - height / reach : 0; // its shadow, fainter as it leaves the ground
    if (dark > .02) {
      g.globalCompositeOperation = 'destination-over';
      g.globalAlpha = dark * (1 - haze);
      g.setTransform(dpr, 0, 0, dpr, half * dpr, up * dpr);
      g.rotate(-a.rot);
      g.drawImage(stage.shade(), -stride * .75 * k * squash, height - 2.6 * size * k, stride * 1.5 * k * squash, 5 * size * k);
    }
    if (hidden) {
      g.globalCompositeOperation = 'source-atop'; // exactly what a plant in front of it would give
      g.globalAlpha = 1;
      g.setTransform(dpr, 0, 0, dpr, half * dpr, up * dpr);
      g.rotate(-a.rot);
      g.translate(-x, -y);
      stage.cover(g, hidden, a);
    }
    if (crest !== null) {
      g.setTransform(dpr, 0, 0, dpr, 0, (up + crest - y) * dpr);
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = 1;
      g.fillRect(0, 0, el.width, el.height);
    }
  }
  return a;
}
