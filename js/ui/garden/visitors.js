// UI: who visits the garden, and what each does there. One entry per visitor
// at the end of the file; to add one, add an entry and its art (art/life/).
//
// `act` is a generator: every `yield` is one frame and hands back dt in
// seconds, so a visit reads as a little script. `s` is its stage (life.js).
//
//   when      sky phases: dawn day dusk night
//   seasons   local seasons, right in both hemispheres; left out = all year
//   dates     { from: 'MM-DD', to: 'MM-DD' }, both included, may cross new year
//   perHour   how often, per hour of garden actually on screen
//   perDay    most visits in one day (a day runs 5am to 5am)
//   restDays  whole days it stays away after a visit
//   rare      waits for a free place instead of being dropped; its limits are saved
//   lives     ground | air | perch | sky (sky draws behind the plants)
//   perchHeight  needs a plant this tall (reference px, a tree = 110)
//   ambient   always there in its hours; not counted among the visitors

const TAU = Math.PI * 2,
  { sin, cos, abs, min, max, hypot, atan2 } = Math;
const ease = t => t * t * (3 - 2 * t),
  clamp = (v, a, b) => min(b, max(a, v));
const WARM = ['spring', 'summer', 'autumn'];

// ── shared pieces of behaviour ──────────────────────────────────────────

/* Sit on a perch: go where the plant goes, lean as it leans. */
const sitOn = (s, a, p, dy = 0) => {
  const q = s.onPerch(p);
  a.x = q.x;
  a.y = q.y + dy;
  a.rot = q.rot;
  return q;
};

/* Butterfly flight. Steering, not a path: it wants to go somewhere, but its heading
   wanders, and every wingbeat throws it up a little. */
function* flutter(s, a, target, { speed = 38, near = 3 } = {}) {
  let vx = a.vx || 0,
    vy = a.vy || 0,
    ph = a.ph || 0,
    w1 = s.rand(0, 9),
    w2 = s.rand(0, 9),
    t = 0,
    glide = 0;
  for (;;) {
    const dt = yield;
    t += dt;
    const g = target(),
      dx = g.x - a.x,
      dy = g.y - a.y,
      d = hypot(dx, dy);
    if (d < near * s.size || t > 40) break;
    const close = clamp(d / (55 * s.size), 0.16, 1),
      v = speed * s.size * close;
    const wob = close * 1.05,
      h = atan2(dy, dx) + wob * (sin(t * 1.9 + w1) * 0.8 + sin(t * 3.7 + w2) * 0.6);
    if (glide > 0) glide -= dt;
    else if (s.chance(dt * 0.45 * close)) glide = s.rand(0.2, 0.45);
    ph += dt * TAU * (glide > 0 ? 0 : 5.2 - close);
    if (glide > 0) ph += (TAU * Math.round(ph / TAU) + 0.5 - ph) * min(1, dt * 9);
    const k = min(1, dt * 3.4);
    vx += (cos(h) * v - vx) * k;
    vy += (sin(h) * v - vy) * k;
    // the wind carries something this light
    a.x += (vx + s.wind(a.x) * 26 * s.size * close) * dt;
    a.y += (vy - sin(ph) * 30 * s.size * (glide > 0 ? 0.2 : 1) * max(0.35, close)) * dt;
    a.show('fly', 0.5 + 0.5 * cos(ph));
    if (abs(vx) > 3 && (vx > 0 ? 1 : -1) !== a.face && s.chance(dt * 7)) a.face = -a.face;
    a.rot = clamp(vy / (90 * s.size), -0.3, 0.3) * a.face;
  }
  Object.assign(a, { vx, vy, ph });
}

/* Along a curve, eased at the ends, holding `each(u, dt)` for the wings. */
function* glideAlong(s, a, [p0, p1, p2], secs, each, curve = ease) {
  for (let t = 0; t < secs;) {
    const dt = yield;
    t += dt;
    const u = curve(min(1, t / secs)),
      v = 1 - u,
      q = typeof p2 === 'function' ? p2() : p2;
    a.x = v * v * p0.x + 2 * v * u * p1.x + u * u * q.x;
    a.y = v * v * p0.y + 2 * v * u * p1.y + u * u * q.y;
    each?.(min(1, t / secs), dt);
  }
}
const away = (s, face, up = 0.1) => ({ x: face > 0 ? s.W + 34 * s.size : -34 * s.size, y: s.H * up });
const landing = u => 1 - (1 - u) ** 1.55; // arrive fast, touch down slow; steeper than this and they hang in the air

// ── the visits ──────────────────────────────────────────────────────────

function* butterfly(s, art) {
  const a = s.actor(art),
    dir = s.side();
  a.x = dir > 0 ? -12 : s.W + 12;
  a.y = s.H * s.rand(0.15, 0.5);
  a.face = dir;
  const stops = s.pick([1, 1, 2, 3]);
  for (let i = 0; i < stops && !s.leaving; i++) {
    const p = s.perch();
    if (!p) break;
    yield* flutter(s, a, () => {
      const q = s.onPerch(p);
      return { x: q.x, y: q.y - 1.5 * s.size };
    });
    // touch down: wings go up and shut as it folds onto the flower
    const from = { x: a.x, y: a.y, r: a.rot };
    for (let t = 0; t < 0.28;) {
      t += yield;
      const u = ease(min(1, t / 0.28)),
        q = s.onPerch(p);
      a.x = from.x + (q.x - from.x) * u;
      a.y = from.y + (q.y - from.y) * u;
      a.rot = from.r + (q.rot - from.r) * u;
      a.show(u < 0.5 ? 'fly' : 'rest', u < 0.5 ? 0.6 + u * 0.8 : 0.55 + u * 0.45);
    }
    s.nudge(p.x, 0.1);
    // resting: long slow open-and-shut, long pauses shut, clamped when it blows
    let open = 1,
      want = 1,
      wait = s.rand(0.6, 1.6),
      slow = 1.6;
    for (let t = s.rand(9, 28); t > 0 && !s.leaving;) {
      const dt = yield;
      t -= dt;
      const w = abs(s.wind(p.x));
      if (w > 0.85 && s.chance(dt * 0.5)) break; // a proper gust can lift it off
      if ((wait -= dt) < 0) {
        const shut = want > 0.5;
        want = shut ? s.rand(0, 0.3) : 1;
        slow = shut ? s.rand(1.3, 2.4) : s.rand(2.2, 3.4);
        wait = shut ? s.rand(0.7, 2) : s.rand(0.9, 4.5);
      }
      open += ((w > 0.4 ? 1 : want) - open) * min(1, dt * (w > 0.4 ? 9 : slow));
      a.show('rest', open);
      sitOn(s, a, p);
    }
    s.nudge(p.x, -0.08);
    a.vy = -46 * s.size;
    a.vx = a.face * 14 * s.size;
    a.ph = 0;
    s.free(p);
  }
  const out = away(s, s.chance(0.7) ? a.face : -a.face, s.rand(0.02, 0.4));
  yield* flutter(s, a, () => out, { speed: 46, near: 14 });
}

function* birdsCross(s) {
  const dir = s.side(),
    n = s.pick([1, 1, 2, 2, 3]),
    z = s.rand(0.55, 0.85),
    v = s.rand(62, 84),
    y0 = s.H * s.rand(0.1, 0.32);
  const flock = Array.from({ length: n }, (_, i) => ({
    a: s.actor('bluebird', { size: z * s.rand(0.92, 1.06) }),
    lag: i * s.rand(20, 30) + 14,
    off: (i % 2 ? 1 : -1) * i * s.rand(5, 8),
    y: 0,
    vy: 0,
    ph: s.rand(0, 6),
    beats: s.rand(1, 4),
    glide: 0,
    done: false,
  }));
  for (let x = 0; flock.some(b => !b.done);) {
    const dt = yield;
    x += v * s.size * dt;
    for (const b of flock) {
      // small birds bound: a burst of beats climbs, then wings shut and they sink
      if (b.glide > 0) {
        b.glide -= dt;
        b.vy += 34 * dt;
        b.a.show('glide', 0);
        if (b.glide <= 0) b.beats = 2 + Math.round(s.rand(0, 3));
      } else {
        b.ph += dt * 5.4;
        b.vy += (-13 - b.vy) * dt * 3;
        b.a.show('fly', b.ph % 1);
        if ((b.beats -= dt * 5.4) <= 0 && b.ph % 1 < 0.15) b.glide = s.rand(0.25, 0.7);
      }
      if (b.y > 7) b.vy -= 40 * dt;
      b.y = clamp(b.y + b.vy * dt, -14, 14);
      const px = x - b.lag * s.size;
      b.a.face = dir;
      b.a.x = dir > 0 ? px : s.W - px;
      b.a.y = y0 + (b.off + b.y) * s.size + sin(px * 0.006) * 5;
      b.a.rot = clamp(b.vy * 0.012, -0.22, 0.22) * dir;
      b.done = px > s.W + 26 * s.size;
    }
  }
}

function* robin(s) {
  const p = s.perch({ high: true });
  if (!p) return;
  const a = s.actor('robin'),
    dir = p.x > s.W * 0.5 ? (s.chance(0.7) ? 1 : -1) : s.chance(0.7) ? -1 : 1;
  a.face = dir;
  const from = away(s, -dir, s.rand(0.02, 0.3));
  let ph = 0;
  const secs = clamp(abs(p.x - from.x) / (105 * s.size), 1.1, 5);
  // comes in below the perch and swings up to it, so the climb takes off the speed
  yield* glideAlong(
    s,
    a,
    [from, { x: p.x - dir * 34 * s.size, y: p.y + 20 * s.size }, () => s.onPerch(p)],
    secs,
    (u, dt) => {
      ph += dt * (u > 0.8 ? 7 : 5);
      a.show(u > 0.8 ? 'flare' : u > 0.3 && u < 0.52 ? 'glide' : 'fly', ph % 1);
      a.rot = u > 0.8 ? 0 : 0.08 * dir;
    },
    landing,
  );
  s.nudge(p.x, 0.34 * dir, 20);
  a.stick = () => sitOn(s, a, p, 0.5);
  yield* a.play('bob');
  for (let t = s.rand(14, 38); t > 0 && !s.leaving;) {
    const t0 = s.t,
      k = s.rand(0, 1);
    if (k < 0.3) {
      yield* a.play('sit');
      yield* a.hold(s.rand(0.5, 2));
      yield* a.play('sit', { back: true });
    } else if (k < 0.52) {
      yield* a.play('turn');
      yield* a.hold(s.rand(0.4, 1.5));
      yield* a.play('turn', { back: true });
    } else if (k < 0.68) {
      yield* a.play('bob');
      if (s.chance(0.5)) yield* a.play('bob');
    } else if (k < 0.8) {
      yield* a.play('peck');
      yield* a.play('peck');
    } else {
      a.show('bob', 0.5);
      yield* a.hold(0.09);
      a.face = -a.face;
      yield* a.hop(3.2 * s.size, 0.2);
      s.nudge(p.x, 0.08);
    } // turns round with a hop
    yield* a.hold(s.rand(0.5, 3.2));
    t -= s.t - t0;
  }
  yield* a.play('bob');
  a.show('bob', 0.5);
  yield* a.hold(0.12);
  a.stick = null; // crouch, then go
  s.nudge(p.x, -0.3 * a.face, 20);
  s.free(p);
  const at = { x: a.x, y: a.y },
    to = away(s, a.face, 0.02);
  ph = 0;
  yield* glideAlong(
    s,
    a,
    [at, { x: at.x + a.face * 26 * s.size, y: at.y - 14 * s.size }, to],
    clamp(abs(to.x - at.x) / (110 * s.size), 0.9, 5),
    (u, dt) => {
      ph += dt * (u < 0.25 ? 8 : 5.5);
      a.show('fly', ph % 1);
      a.rot = -0.16 * a.face * (1 - u);
    },
    u => u ** 1.45,
  );
}

function* squirrel(s) {
  const a = s.actor('squirrel'),
    dir = s.side();
  a.enter(dir);
  const spot = dir > 0 ? s.W * s.rand(0.2, 0.62) : s.W * s.rand(0.38, 0.8);
  while ((spot - a.x) * dir > 2) {
    // never in one go: dash, freeze, dash
    yield* a.travel('run', a.x + dir * min(abs(spot - a.x), s.rand(48, 130) * s.size), s.rand(88, 118), { snap: 300 });
    a.show('rise', 0);
    yield* a.hold(s.rand(0.18, 0.95));
  }
  yield* a.play('rise');
  yield* a.hold(s.rand(0.3, 0.8));
  for (let i = s.pick([3, 4, 5, 6]); i > 0 && !s.leaving; i--) {
    const k = s.rand(0, 1);
    if (k < 0.55) {
      yield* a.play('nibble', { times: Math.round(s.rand(5, 13)) });
      yield* a.hold(s.rand(0.4, 1.4));
    }
    if (k > 0.4 && k < 0.8) {
      yield* a.play('flick');
      if (s.chance(0.4)) yield* a.play('flick');
      yield* a.hold(s.rand(0.3, 1.1));
    }
    if (k >= 0.72) {
      yield* a.play('look');
      yield* a.hold(s.rand(0.7, 2.2));
      yield* a.play('look', { back: true });
    }
  }
  yield* a.play('flick');
  yield* a.play('rise', { back: true });
  if (s.chance(0.35)) {
    yield* a.hold(0.12);
    a.face = -a.face;
  }
  yield* a.hold(s.rand(0.1, 0.35));
  while (!a.gone) {
    yield* a.travel('run', a.exitX(s.rand(90, 220)), s.rand(105, 130), { snap: 340 });
    if (!a.gone) {
      a.show('rise', 0);
      yield* a.hold(s.rand(0.15, 0.5));
    }
  }
}

function* fox(s) {
  const a = s.actor('fox'),
    dir = s.side();
  a.enter(dir);
  yield* a.travel('trot', s.W * (dir > 0 ? s.rand(0.3, 0.6) : s.rand(0.4, 0.7)), 44, { snap: 60, land: 0 });
  yield* a.play('halt');
  yield* a.hold(s.rand(0.3, 0.8));
  if (s.chance(0.6)) {
    yield* a.play('look');
    yield* a.hold(s.rand(1.6, 3.4));
    yield* a.play('look', { back: true });
  }
  if (s.chance(0.7)) {
    yield* a.play('sniff');
    for (let i = 0; i < 3; i++) {
      yield* a.hold(s.rand(0.15, 0.4));
      a.show('sniff', 0.8);
      yield* a.hold(0.12);
      a.show('sniff', 1);
    }
    yield* a.play('sniff', { back: true });
    yield* a.hold(0.4);
  }
  yield* a.play('halt', { back: true });
  yield* a.travel('trot', a.exitX(), 48, { snap: 50 });
}

function* reindeer(s) {
  const a = s.actor('reindeer'),
    dir = s.side();
  a.enter(dir);
  yield* a.travel('walk', s.W * (dir > 0 ? s.rand(0.18, 0.5) : s.rand(0.5, 0.82)), 17, { snap: 22, land: 0 });
  yield* a.play('halt');
  yield* a.hold(s.rand(0.8, 1.8));
  for (let i = s.pick([2, 3]); i > 0 && !s.leaving; i--) {
    yield* a.play('lower');
    yield* a.play('graze', { times: Math.round(s.rand(8, 18)) });
    yield* a.play('lower', { back: true });
    yield* a.hold(s.rand(0.5, 1.2));
    if (s.chance(0.7)) {
      yield* a.play('look');
      yield* a.hold(s.rand(1.6, 4));
      yield* a.play('look', { back: true });
    }
    if (i > 1) {
      yield* a.play('halt', { back: true });
      yield* a.travel('walk', a.x + a.face * s.rand(16, 40) * s.size, 14, { snap: 20, land: 0 });
      yield* a.play('halt');
      yield* a.hold(s.rand(0.4, 1));
    }
  }
  yield* a.play('halt', { back: true });
  yield* a.travel('walk', a.exitX(), 18, { snap: 18 });
}

function* owl(s) {
  const p = s.perch({ highest: true });
  if (!p) return;
  const a = s.actor('owl'),
    dir = p.x > s.W / 2 ? 1 : -1;
  a.face = dir;
  const from = away(s, -dir, 0.02);
  let ph = 0;
  yield* glideAlong(
    s,
    a,
    [from, { x: p.x - dir * 50 * s.size, y: p.y + 26 * s.size }, () => s.onPerch(p)],
    clamp(abs(p.x - from.x) / (88 * s.size), 1.8, 6.5),
    (u, dt) => {
      if (u > 0.84) return a.show('land', (u - 0.84) / 0.16);
      const flap = u < 0.3 || u > 0.66;
      if (flap) ph += dt * 2.6;
      a.show(flap ? 'fly' : 'glide', ph % 1);
    },
    landing,
  );
  s.nudge(p.x, 0.4 * dir, 26);
  a.stick = () => sitOn(s, a, p, 1);
  yield* a.play('settle');
  let at = 5;
  const look = function* (to) {
    const n = abs(to - at),
      f = at;
    for (let t = 0, S = 0.28 + n * 0.1; t < S;) {
      t += yield;
      a.show('turn', (f + (to - f) * ease(min(1, t / S))) / 10);
      a.stick();
    }
    at = to;
  };
  a.show('turn', 0.5);
  for (let t = s.rand(50, 110); t > 0 && !s.leaving;) {
    // mostly it just sits; that is the gift
    const t0 = s.t;
    yield* a.hold(s.rand(1.5, 6));
    if (s.chance(0.5)) {
      if (at !== 5) yield* look(5);
      yield* a.play('blink');
      if (s.chance(0.3)) {
        yield* a.hold(0.18);
        yield* a.play('blink');
      }
      a.show('turn', 0.5);
    } else yield* look(s.pick([0, 2, 5, 8, 10].filter(v => v !== at)));
    t -= s.t - t0;
  }
  if (at !== 5) yield* look(5);
  yield* a.play('settle');
  yield* a.hold(0.3);
  a.stick = null;
  s.nudge(p.x, -0.35 * dir, 26);
  s.free(p);
  const q = { x: a.x, y: a.y },
    to = away(s, a.face, 0.03);
  ph = 0;
  // drops off the branch first, as heavy birds do, then rows away
  yield* glideAlong(
    s,
    a,
    [q, { x: q.x + a.face * 40 * s.size, y: q.y + 24 * s.size }, to],
    clamp(abs(to.x - q.x) / (80 * s.size), 1.8, 7),
    (u, dt) => {
      ph += dt * 2.4;
      a.show(u > 0.5 && u < 0.72 ? 'glide' : 'fly', ph % 1);
      a.rot = 0;
    },
    u => u ** 1.35,
  );
}

function* hummingbird(s) {
  const a = s.actor('hummingbird'),
    dir = s.side();
  a.face = dir;
  let c = away(s, -dir, s.rand(0.1, 0.4)),
    beat = 0,
    t = 0;
  const hover = function* (at, secs) {
    for (let u = 0; u < secs;) {
      const dt = yield;
      u += dt;
      t += dt;
      beat += dt * 7;
      const q = at();
      a.show('hover', beat % 1);
      a.x = q.x + sin(t * 3.1) * 0.8 * s.size;
      a.y = q.y + sin(t * 4.3) * 1.1 * s.size;
    }
  };
  const dart = function* (at, secs) {
    const f = { x: a.x, y: a.y };
    for (let u = 0; u < secs;) {
      const dt = yield;
      u += dt;
      beat += dt * 8;
      const e = 1 - (1 - min(1, u / secs)) ** 3,
        q = at();
      a.show('hover', beat % 1);
      a.x = f.x + (q.x - f.x) * e;
      a.y = f.y + (q.y - f.y) * e - sin(PIe(u / secs)) * 5 * s.size;
      a.rot = 0.22 * a.face * sin(PIe(u / secs));
    }
    a.rot = 0;
  };
  const PIe = u => Math.PI * min(1, u);
  Object.assign(a, c);
  for (let i = s.pick([3, 4, 5]); i > 0 && !s.leaving; i--) {
    const p = s.perch();
    if (!p) break;
    const side = p.x > a.x ? 1 : -1;
    a.face = side;
    const sip = b => () => {
      const q = s.onPerch(p);
      return { x: q.x - side * (11 + b) * s.size, y: q.y + (3.5 - b * 0.25) * s.size };
    };
    yield* dart(sip(7), clamp(abs(p.x - a.x) / (260 * s.size), 0.35, 1.3));
    yield* hover(sip(7), s.rand(0.35, 0.8));
    for (let k = s.pick([1, 2, 2]); k > 0; k--) {
      yield* dart(sip(0), 0.22);
      yield* hover(sip(0), s.rand(0.6, 1.5));
      yield* dart(sip(6), 0.2);
      yield* hover(sip(6), s.rand(0.2, 0.7));
    }
    s.free(p);
  }
  yield* dart(() => ({ x: a.x - a.face * 5, y: a.y - 4 }), 0.18);
  const to = away(s, a.face, 0.05);
  yield* dart(() => to, clamp(abs(to.x - a.x) / (330 * s.size), 0.5, 1.6));
}

function* fireflies(s) {
  const N = s.pick([4, 5, 6]),
    fl = Array.from({ length: N }, () => ({
      d: s.glow('var(--garden-firefly)', 17),
      x: s.W * s.rand(0.08, 0.92),
      y: s.H * s.rand(0.4, 0.85),
      a: s.rand(0, 9),
      t: s.rand(-6, 0),
      len: 1,
    }));
  for (let t = s.rand(70, 150), end = 0; end < 3;) {
    const dt = yield;
    t -= dt;
    if (t < 0 || s.leaving) end += dt;
    for (const f of fl) {
      f.a += dt * s.rand(-1.6, 1.6);
      f.t += dt;
      const lit = f.t > 0 ? clamp(min(f.t / 0.25, (f.len - f.t) / 0.7), 0, 1) : 0;
      f.x = clamp(f.x + (cos(f.a) * 7 + s.wind(f.x) * 14) * s.size * dt, 8, s.W - 8);
      f.y = clamp(f.y + (sin(f.a * 0.7) * 4 - lit * 7) * s.size * dt, s.H * 0.3, s.H * 0.92); // rises as it glows: the J that real ones draw
      if (f.t > f.len) {
        f.len = s.rand(1.2, 2.1);
        f.t = -s.rand(1.2, 4.5);
        f.y += 5 * s.size;
      }
      Object.assign(f.d, { x: f.x, y: f.y, opacity: ease(lit) * 0.95 * max(0, 1 - end / 2.5) });
    }
  }
}

function* shootingStar(s) {
  const dir = s.side(),
    k = s.streak(clamp(s.W * 0.12, 40, 110) * s.size),
    ang = s.rand(0.22, 0.42),
    x0 = s.W * (dir > 0 ? s.rand(0.08, 0.5) : s.rand(0.5, 0.92)),
    y0 = s.H * s.rand(0.02, 0.14),
    L = clamp(s.W * 0.22, 90, 260),
    S = s.rand(0.7, 1);
  for (let t = 0; t < S + 0.3;) {
    t += yield;
    const u = min(1, t / S),
      e = 1 - (1 - u) ** 1.7;
    k.x = x0 + dir * cos(ang) * L * e;
    k.y = y0 + sin(ang) * L * e;
    k.face = dir;
    k.rot = ang * dir;
    k.stretch = clamp(u * 3, 0.05, 1) * (1 - 0.5 * u);
    k.opacity = clamp(min(t / 0.12, (S + 0.3 - t) / 0.5), 0, 1) * 0.9;
  }
}

function* sleigh(s) {
  const dir = s.side(),
    lead = Array.from({ length: 3 }, () => s.actor('reindeer', { size: 0.44 })),
    sl = s.actor('sleigh', { size: 0.72 });
  const reins = lead.map(() => s.line('var(--garden-rein)', 1)),
    dust = Array.from({ length: 9 }, () => ({ d: s.glow('var(--garden-gold)', 5, true), t: 9 })),
    v = 40 * s.size;
  const Y = x => s.H * (0.4 - 0.24 * sin(Math.PI * clamp(x / s.W, -0.1, 1.1))) + sin(x * 0.012) * 3 * s.size; // up from the horizon, over, and down
  const gap = 19 * s.size,
    long = gap * 3 + 26 * s.size;
  let next = 0;
  for (let d = 0; d < s.W + long + 60;) {
    const dt = yield;
    d += v * dt;
    const put = (a, back, amp, ph, lift = 0) => {
      const x = d - 20 - back;
      a.x = dir > 0 ? x : s.W - x;
      a.y = Y(x) + sin(s.t * 3 - ph) * amp * s.size - lift;
      a.rot = atan2(Y(x + 3) - Y(x - 3), 6) * dir;
      a.face = dir;
      return x;
    };
    lead.forEach((a, i) => {
      put(a, i * gap, 1.3, i * 0.9);
      a.show('fly', (s.t * 1.45 + 1 - i * 0.17) % 1);
    });
    put(sl, 3 * gap + 6 * s.size, 0.8, 3.1, 1 * s.size);
    sl.show('ride', 0);
    reins.forEach((r, i) => {
      const f = lead[i],
        b = i < 2 ? lead[i + 1] : sl,
        h = 7.5 * s.size;
      r.from = [b.x + dir * (i < 2 ? 3 : 10) * s.size, b.y - h];
      r.to = [f.x - dir * 1 * s.size, f.y - h];
      r.opacity = 0.7 * min(f.shown ?? 1, b.shown ?? 1);
    });
    if ((next -= dt) < 0) {
      next = 0.16;
      const g = dust.find(q => q.t > 1.6);
      if (g) {
        g.t = 0;
        g.x = sl.x - dir * 13 * s.size;
        g.y = sl.y + s.rand(-3, 1);
      }
    }
    for (const g of dust) {
      g.t += dt;
      Object.assign(g.d, { x: g.x ?? -99, y: (g.y ?? 0) + g.t * g.t * 4, opacity: g.t < 1.6 ? (1 - g.t / 1.6) * 0.8 : 0 });
    }
  }
}

function* clouds(s) {
  const arts = ['cloud-a', 'cloud-b', 'cloud-c'],
    sky = [];
  const add = x => {
    const a = s.actor(s.pick(arts), { size: s.rand(0.9, 1.6) });
    a.x = x;
    a.y = s.H * s.rand(0.14, 0.34);
    a.face = s.chance(0.5) ? 1 : -1;
    a.fade = 90;
    a.opacity = 0;
    sky.push({ a, v: s.rand(1.6, 3.6), max: s.rand(0.5, 0.75), age: 0 });
  };
  add(s.W * s.rand(0.1, 0.8));
  let next = s.rand(60, 200);
  for (;;) {
    const dt = yield;
    if ((next -= dt) < 0) {
      if (sky.length < 2) add(-60 * s.size);
      next = s.rand(90, 420);
    }
    for (const c of [...sky]) {
      c.age += dt;
      c.a.x += c.v * s.size * dt;
      c.a.opacity = c.max * min(1, c.age / 6) * (s.phase === 'night' ? 0.4 : 1);
      if (c.a.x > s.W + 80 * s.size) {
        c.a.remove();
        sky.splice(sky.indexOf(c), 1);
      }
    }
  }
}

// ── the register ────────────────────────────────────────────────────────
export const VISITORS = [
  {
    id: 'clouds',
    name: 'Clouds',
    lives: 'sky',
    ambient: true,
    when: ['dawn', 'day', 'dusk', 'night'],
    perHour: 0,
    art: ['cloud-a', 'cloud-b', 'cloud-c'],
    act: clouds,
  },

  // everyday
  {
    id: 'butterfly',
    name: 'Butterfly',
    lives: 'perch',
    when: ['day'],
    seasons: WARM,
    perHour: 16,
    art: ['butterfly-amber', 'butterfly-violet'],
    act: s => butterfly(s, s.pick(['butterfly-amber', 'butterfly-violet'])),
  },
  {
    id: 'birds',
    name: 'Birds passing',
    lives: 'sky',
    when: ['dawn', 'day', 'dusk'],
    perHour: 10,
    art: ['bluebird'],
    act: birdsCross,
  },
  {
    id: 'robin',
    name: 'Robin',
    lives: 'perch',
    when: ['dawn', 'day', 'dusk'],
    perHour: 6,
    perchHeight: 24,
    art: ['robin'],
    act: robin,
  },
  {
    id: 'squirrel',
    name: 'Squirrel',
    lives: 'ground',
    when: ['day', 'dusk'],
    perHour: 5,
    perDay: 6,
    art: ['squirrel'],
    act: squirrel,
  },
  {
    id: 'fireflies',
    name: 'Fireflies',
    lives: 'air',
    when: ['night'],
    seasons: ['summer'],
    perHour: 12,
    art: [],
    act: fireflies,
  },
  {
    id: 'moth',
    name: 'Moth',
    lives: 'perch',
    when: ['dusk', 'night'],
    perHour: 8,
    art: ['moth'],
    act: s => butterfly(s, 'moth'),
  }, // winter nights have moths too

  // rare
  {
    id: 'owl',
    name: 'Owl',
    lives: 'perch',
    rare: true,
    when: ['night'],
    perHour: 0.35,
    perDay: 1,
    restDays: 2,
    perchHeight: 60,
    art: ['owl'],
    act: owl,
  },
  {
    id: 'fox',
    name: 'Fox',
    lives: 'ground',
    rare: true,
    when: ['dawn', 'dusk'],
    perHour: 0.6,
    perDay: 1,
    restDays: 3,
    art: ['fox'],
    act: fox,
  },
  {
    id: 'hummingbird',
    name: 'Hummingbird',
    lives: 'air',
    rare: true,
    when: ['day'],
    seasons: ['spring', 'summer'],
    perHour: 0.1,
    perDay: 1,
    restDays: 2,
    art: ['hummingbird'],
    act: hummingbird,
  },
  {
    id: 'shooting-star',
    name: 'Shooting star',
    lives: 'sky',
    rare: true,
    when: ['night'],
    perHour: 0.14,
    perDay: 1,
    restDays: 1,
    art: [],
    act: shootingStar,
  },

  // seasonal
  {
    id: 'reindeer',
    name: 'Reindeer',
    lives: 'ground',
    rare: true,
    when: ['dawn', 'day', 'dusk'],
    dates: { from: '12-01', to: '01-05' },
    perHour: 0.25,
    perDay: 1,
    restDays: 1,
    art: ['reindeer'],
    act: reindeer,
  },
  {
    id: 'sleigh',
    name: 'Sleigh',
    lives: 'sky',
    rare: true,
    when: ['night'],
    dates: { from: '12-24', to: '12-25' },
    perHour: 1.2,
    perDay: 1,
    art: ['reindeer', 'sleigh'],
    act: sleigh,
  },
];
