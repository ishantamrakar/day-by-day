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
//   lives     ground (has a shadow on the grass) | air | perch
//   perchHeight  needs a plant this tall (reference px, a tree = 110)
//
// Three rules from the maintainer (2026-12-23, -25). They live here, they don't
// pass through: minutes, mostly at rest, and unhurried when they move. The top of the scene stays empty:
// nobody flies or sits above s.top, so everyone comes and goes low, at the
// sides, and there are no passing flocks (clouds.js keeps to the same line). And nothing is a routine:
// what a creature does, where, how long and in what order is drawn each time.

const TAU = Math.PI * 2,
  { PI, sin, cos, abs, min, max, hypot, atan2 } = Math;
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
function* flutter(s, a, target, { speed = 25, near = 3 } = {}) {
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
    if (d < near * s.size || t > 90) break;
    const close = clamp(d / (55 * s.size), 0.16, 1),
      v = speed * s.size * close;
    const wob = close * 1.05,
      h = atan2(dy, dx) + wob * (sin(t * 1.3 + w1) * 0.8 + sin(t * 2.5 + w2) * 0.6);
    if (glide > 0) glide -= dt;
    else if (s.chance(dt * 0.45 * close)) glide = s.rand(0.2, 0.45);
    ph += dt * TAU * (glide > 0 ? 0 : 4.4 - close);
    if (glide > 0) ph += (TAU * Math.round(ph / TAU) + 0.5 - ph) * min(1, dt * 9);
    const k = min(1, dt * 3.4);
    vx += (cos(h) * v - vx) * k;
    vy += (sin(h) * v - vy) * k;
    // the wind carries something this light
    a.x += (vx + s.wind(a.x) * 26 * s.size * close) * dt;
    a.y += (vy - sin(ph) * 24 * s.size * (glide > 0 ? 0.2 : 1) * max(0.35, close)) * dt;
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
const away = (s, face, up) => ({ x: face > 0 ? s.W + 34 * s.size : -34 * s.size, y: s.H * up });
const landing = u => 1 - (1 - u) ** 1.55; // arrive fast, touch down slow; steeper than this and they hang in the air

// ── the visits ──────────────────────────────────────────────────────────

function* butterfly(s, art) {
  const a = s.actor(art),
    dir = s.side();
  a.x = dir > 0 ? -12 : s.W + 12;
  a.y = s.H * s.rand(0.45, 0.75);
  a.face = dir;
  const stops = s.pick([3, 4, 5, 6]);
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
    for (let t = s.rand(16, 55); t > 0 && !s.leaving;) {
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
    a.vy = -32 * s.size;
    a.vx = a.face * 14 * s.size;
    a.ph = 0;
    s.free(p);
  }
  const out = away(s, s.chance(0.7) ? a.face : -a.face, s.rand(0.45, 0.75));
  yield* flutter(s, a, () => out, { speed: 30, near: 14 });
}

/* Several creatures in one visit, each living its own life. */
function* together(lives) {
  const on = lives.filter(l => !l.next().done);
  while (on.length) {
    const dt = yield;
    for (const l of [...on]) if (l.next(dt).done) on.splice(on.indexOf(l), 1);
  }
}

/* Time spent in the garden: about `secs` of it, on things drawn one at a time and never
   the same twice running, so no two visits are alike, with a rest between them. todo: { name: [weight, what] }; `what` is a
   generator function. */
function* potter(s, a, secs, todo) {
  let last = '';
  for (const end = s.t + secs; s.t < end && !s.leaving;) {
    const able = Object.entries(todo).filter(([name]) => name !== last);
    let left = s.rand(
      0,
      able.reduce((sum, [, [w]]) => sum + w, 0),
    );
    const [name, [, what]] = able.find(([, [w]]) => (left -= w) < 0) || able[0];
    last = name;
    yield* what();
    yield* a.hold(s.rand(1, 7)); // also after something that couldn't be done, or it would try for ever
  }
}

/* To the water's edge on whichever side it is already, facing the stream. reach: how far
   in front of its middle its mouth comes down. */
function* toWater(s, a, reach, go) {
  const w = s.water(a),
    left = a.x < (w.left + w.right) / 2,
    to = left ? w.left - (reach - 4) * s.size : w.right + (reach - 4) * s.size;
  if (to < 24 * s.size || to > s.W - 24 * s.size) return false;
  yield* go(to);
  a.face = left ? 1 : -1;
  return true;
}

/* Head down, lap for a while, look up now and then. */
function* lapUp(s, a, reach) {
  yield* a.play('dip');
  for (let i = s.pick([1, 2, 2, 3]); i > 0 && !s.leaving; i--) {
    for (let k = Math.round(s.rand(3, 8)); k > 0; k--) {
      s.ripple(a.x + a.face * reach * s.size, a);
      yield* a.play('lap');
    }
    if (i > 1) {
      yield* a.play('dip', { back: true });
      yield* a.hold(s.rand(0.4, 1.5));
      yield* a.play('dip');
    }
  }
  yield* a.play('dip', { back: true });
}

// ── birds ───────────────────────────────────────────────────────────────

/* Flight, from where it is to `to` (a point, or a function giving one that moves). It
   beats in bursts and shuts its wings between them, sinking a little each time, as small
   birds do. land: come in from below the speed, flare, and touch down. */
function* flyTo(s, a, to, { land } = {}) {
  const from = { x: a.x, y: a.floor() - a.lift },
    goal = typeof to === 'function' ? to : () => to,
    end = goal(),
    dist = hypot(end.x - from.x, end.y - from.y),
    dir = end.x > from.x ? 1 : -1,
    secs = clamp(dist / (s.rand(46, 64) * s.size), 0.8, 18);
  // which way the path bows: up off the ground, a shallow swoop on the way in
  // (never under the ground: a bird that did was cut off behind the cards)
  const room = max(0, a.floor() - max(from.y, end.y)) * 0.5 + max(0, end.y - from.y) / PI,
    bow = land ? min(room, s.rand(-0.02, 0.1) * dist) : s.rand(-0.1, 0.02) * dist,
    waves = Math.max(1, Math.round(dist / (s.rand(70, 120) * s.size)));
  let ph = s.rand(0, 1),
    beats = s.rand(3, 6),
    glide = 0,
    wasY = from.y;
  if (abs(end.x - from.x) > 3) a.face = dir;
  const sides = from.x < 0 || from.x > s.W || end.x < 0 || end.x > s.W;
  for (let t = 0; t < secs;) {
    const dt = yield;
    t += dt;
    const k = min(1, t / secs),
      u = land ? landing(k) : k ** 1.35,
      q = goal(),
      dip = sin(PI * u);
    a.x = from.x + (q.x - from.x) * u;
    const y = clamp(from.y + (q.y - from.y) * u + bow * dip + sin(u * waves * TAU) * 3 * s.size * dip, s.top, a.floor());
    a.lift = a.floor() - y;
    if (sides) a.fade = 28 + 62 * (land ? 1 - k : k); // in the air it comes out of the haze, not round a corner
    const flare = land && k > 0.84;
    if (glide > 0 && !flare) {
      glide -= dt;
      a.show('glide', 0);
      if (glide <= 0) beats = s.rand(2, 6);
    } else {
      const rate = flare || t < 0.3 ? 6.5 : 4.6;
      ph += dt * rate;
      a.show(flare ? 'flare' : 'fly', ph % 1);
      if ((beats -= dt * rate) <= 0 && k > 0.15 && k < 0.75) glide = s.rand(0.2, 0.6);
    }
    const slope = clamp((y - wasY) / max(0.001, dt) / (150 * s.size), -0.35, 0.35);
    a.rot += ((flare ? 0 : slope * a.face) - a.rot) * min(1, dt * 8);
    wasY = y;
  }
  a.rot = 0;
  if (land) {
    const q = goal();
    a.x = q.x;
    a.lift = a.floor() - q.y;
  }
}

/* One bird's visit: down out of the side of the scene, about its business, and away. */
function* birdLife(s, name, late = 0) {
  const z = s.rand(1.12, 1.35), // big enough that a walk and a sip can be made out
    a = s.actor(name, { size: z });
  for (let t = 0; t < late;) t += yield;
  const comes = s.side(),
    pace = s.rand(0.85, 1.25);
  a.x = comes > 0 ? -30 * s.size : s.W + 30 * s.size;
  a.face = comes;
  a.lift = a.floor() - s.H * s.rand(0.46, 0.7);
  let perch = null;
  const ground = x => ({ x, y: a.floor() }),
    dry = x => s.dry(clamp(x, 26 * s.size, s.W - 26 * s.size), a, 7);

  const land = function* (x) {
    yield* flyTo(s, a, ground(dry(x)), { land: true });
    a.lift = 0;
    yield* a.play('hop'); // the last little skip that takes off the speed
  };
  const jump = function* () {
    // crouch, then go
    a.show(perch ? 'bob' : 'hop', perch ? 0.5 : 0);
    yield* a.hold(s.rand(0.08, 0.16));
    if (perch) {
      a.stick = null;
      s.nudge(perch.x, -0.3 * a.face, 20);
      s.free(perch);
      perch = null;
    }
  };
  const sitDown = function* () {
    const p = s.perch();
    if (!p) return false;
    if (a.lift < 2) yield* jump();
    yield* flyTo(s, a, () => s.onPerch(p), { land: true });
    perch = p;
    s.nudge(p.x, 0.34 * a.face, 20);
    a.stick = () => {
      const q = s.onPerch(p);
      a.x = q.x;
      a.lift = a.floor() - q.y;
      a.rot = q.rot;
    };
    yield* a.play('bob');
    yield* potter(s, a, s.rand(15, 60), {
      left: [3, () => lookRound('sit')],
      right: [3, () => lookRound('turn')],
      bob: [2, () => a.play('bob', { times: s.pick([1, 1, 2]) })],
      turn: [
        2,
        function* () {
          a.show('bob', 0.5);
          yield* a.hold(0.09);
          a.face = -a.face;
          yield* a.hop(3.2 * s.size, 0.2);
          s.nudge(p.x, 0.08);
        },
      ],
      wipe: [1, () => a.play('peck', { times: s.pick([1, 2, 3]) })], // wipes its bill on the branch
    });
    yield* jump();
    return true;
  };
  const lookRound = function* (clip) {
    yield* a.play(clip);
    yield* a.hold(s.rand(0.3, 1.7));
    yield* a.play(clip, { back: true });
  };
  // On foot it stays on its own bank; to cross the water it flies.
  const walk = function* (to) {
    const w = s.water(a),
      left = a.x < (w.left + w.right) / 2,
      x = left ? min(to, w.left - 6 * s.size) : max(to, w.right + 6 * s.size);
    yield* a.travel('walk', clamp(x, 24 * s.size, s.W - 24 * s.size), s.rand(9, 15) * pace, { snap: 90, land: 0 });
  };
  const hops = function* () {
    if (s.chance(0.4)) a.face = -a.face;
    for (let i = s.pick([1, 2, 3, 5]); i > 0; i--) {
      const x0 = a.x,
        x1 = s.dry(clamp(a.x + a.face * s.rand(6, 11) * s.size, 24 * s.size, s.W - 24 * s.size), a, 6),
        secs = s.rand(0.22, 0.3);
      if (abs(x1 - x0) < 2 || (x1 - x0) * a.face < 0) return;
      for (let t = 0; t < secs;) {
        t += yield;
        const u = min(1, t / secs);
        a.x = x0 + (x1 - x0) * ease(u);
        a.lift = sin(PI * u) * 4 * s.size;
        a.show('hop', u);
      }
      a.lift = 0;
      yield* a.hold(s.rand(0.05, 0.45));
    }
  };
  const drink = function* () {
    if ((yield* toWater(s, a, 9 * z, walk)) === false) return false;
    yield* a.hold(s.rand(0.2, 0.7));
    for (let i = s.pick([2, 3, 3, 4, 5]); i > 0 && !s.leaving; i--) {
      yield* a.play('dip');
      s.ripple(a.x + a.face * 9 * z * s.size, a);
      yield* a.hold(s.rand(0.12, 0.35));
      yield* a.play('dip', { back: true });
      yield* a.play('swallow');
      yield* a.hold(s.rand(0.25, 0.7));
      yield* a.play('swallow', { back: true });
      yield* a.hold(s.rand(0.1, 0.9));
    }
    return true;
  };

  const thirsty = s.chance(0.75),
    w = s.water(a);
  if (s.chance(0.2) && (yield* sitDown())) yield* land(a.x + s.side() * s.rand(20, 90) * s.size);
  // thirsty ones come down near the water, on either bank
  else
    yield* land(
      thirsty
        ? s.chance(0.5)
          ? w.left - s.rand(12, 70) * s.size
          : w.right + s.rand(12, 70) * s.size
        : s.W * s.rand(0.08, 0.92),
    );
  yield* a.hold(s.rand(0.3, 1.2));
  if (thirsty && s.chance(0.5)) yield* drink();
  yield* potter(s, a, s.rand(100, 240), {
    walk: [5, () => walk(a.x + s.side() * s.rand(14, 80) * s.size)],
    hops: [3, hops],
    peck: [
      4,
      function* () {
        for (let i = s.pick([1, 2, 2, 4]); i > 0; i--) {
          yield* a.play('dip');
          yield* a.play('dip', { back: true });
          if (s.chance(0.3)) yield* a.hold(s.rand(0.1, 0.5));
        }
      },
    ],
    left: [2, () => lookRound('glance')],
    right: [2, () => lookRound('peer')],
    drink: [thirsty ? 4 : 1, drink],
    branch: [
      1.2,
      function* () {
        if ((yield* sitDown()) === false) return false;
        if (!s.leaving) yield* land(a.x + s.side() * s.rand(20, 120) * s.size);
        return true;
      },
    ],
    cross: [
      0.8,
      function* () {
        const w2 = s.water(a),
          left = a.x < (w2.left + w2.right) / 2;
        yield* jump();
        yield* land(left ? w2.right + s.rand(10, 80) * s.size : w2.left - s.rand(10, 80) * s.size);
      },
    ],
  });
  if (a.lift < 2) yield* jump();
  const goes = (a.x > s.W / 2 ? 1 : -1) * (s.chance(0.8) ? 1 : -1); // out by the nearer side, as a rule
  yield* flyTo(s, a, { x: goes > 0 ? s.W + 34 * s.size : -34 * s.size, y: s.H * s.rand(0.42, 0.62) });
}
// Sometimes it brings a friend, who does as it likes.
const birds = name => s =>
  together(s.chance(0.3) ? [birdLife(s, name), birdLife(s, name, s.rand(0.4, 6))] : [birdLife(s, name)]);

// ── on four legs ────────────────────────────────────────────────────────

function* squirrel(s) {
  const a = s.actor('squirrel', { size: s.rand(0.9, 1.08) });
  a.enter(s.side());
  // never in one go: dash, freeze, dash
  const dash = function* (to) {
    while (abs(to - a.x) > 3 && !a.gone) {
      const dir = to > a.x ? 1 : -1,
        // it stops anywhere but in the water, and never past where it's going
        stop = s.dry(a.x + dir * s.rand(40, 140) * s.size, a, 14, dir);
      yield* a.travel('run', dir > 0 ? min(to, stop) : max(to, stop), s.rand(44, 66), { snap: 170, leap: 11 });
      if (a.gone) return;
      a.show('rise', 0);
      yield* a.hold(s.rand(0.4, 2.4));
    }
  };
  // some things it does sitting up, with its tail behind it
  const sitting = what =>
    function* () {
      yield* a.play('rise');
      yield* a.hold(s.rand(0.2, 0.8));
      yield* what();
      yield* a.play('rise', { back: true });
    };
  const nibble = function* () {
    yield* a.play('nibble', { times: Math.round(s.rand(10, 34)) });
    if (s.chance(0.4)) yield* a.play('flick');
  };
  const look = function* () {
    if (s.chance(0.4)) yield* a.play('flick');
    yield* a.play('look');
    yield* a.hold(s.rand(0.5, 2.4));
    yield* a.play('look', { back: true });
  };
  yield* dash(s.dry(s.W * s.rand(0.12, 0.88), a, 14));
  yield* potter(s, a, s.rand(100, 220), {
    nibble: [5, sitting(nibble)],
    look: [3, sitting(look)],
    flick: [2, sitting(() => a.play('flick', { times: s.pick([1, 2, 3]) }))],
    dash: [2.5, () => dash(s.dry(clamp(a.x + s.side() * s.rand(30, 170) * s.size, 30, s.W - 30), a, 14))],
    drink: [
      2.5,
      function* () {
        if ((yield* toWater(s, a, 10, dash)) === false) return false;
        yield* lapUp(s, a, 10);
        return true;
      },
    ],
  });
  a.face = s.side();
  yield* a.hold(s.rand(0.1, 0.35));
  while (!a.gone) {
    yield* a.travel('run', s.dry(a.exitX(s.rand(80, 240)), a, 14, a.face), s.rand(54, 72), { snap: 190, leap: 11 });
    if (!a.gone && s.chance(0.6)) {
      a.show('rise', 0);
      yield* a.hold(s.rand(0.4, 1.4));
    }
  }
}

function* fox(s) {
  const a = s.actor('fox', { size: s.rand(0.94, 1.06) }),
    pace = s.rand(23, 32);
  a.enter(s.side());
  const trot = function* (to) {
    yield* a.travel('trot', to, pace, { snap: 60, land: 0, leap: 12 });
    if (!a.gone) yield* a.play('halt');
  };
  const from = what =>
    function* () {
      // the walk starts out of the standing pose, whatever it was doing
      yield* a.play('halt', { back: true });
      return yield* what();
    };
  const spot = () => s.dry(s.W * s.rand(0.14, 0.86), a, 26);
  yield* trot(spot());
  yield* a.hold(s.rand(0.3, 0.9));
  yield* potter(s, a, s.rand(80, 170), {
    look: [
      3,
      function* () {
        yield* a.play('look');
        yield* a.hold(s.rand(2, 7));
        yield* a.play('look', { back: true });
      },
    ],
    sniff: [
      3,
      function* () {
        yield* a.play('sniff');
        for (let i = s.pick([2, 3, 5]); i > 0; i--) {
          yield* a.hold(s.rand(0.15, 0.4));
          a.show('sniff', 0.8);
          yield* a.hold(0.12);
          a.show('sniff', 1);
        }
        yield* a.play('sniff', { back: true });
      },
    ],
    trot: [3, from(() => trot(spot()))],
    drink: [
      3,
      from(function* () {
        if ((yield* toWater(s, a, 21, trot)) === false) return false;
        yield* lapUp(s, a, 21);
        return true;
      }),
    ],
  });
  yield* a.play('halt', { back: true });
  a.face = s.side();
  yield* a.travel('trot', a.exitX(), pace * 1.1, { snap: 50, leap: 12 });
}

function* reindeer(s) {
  const a = s.actor('reindeer', { size: s.rand(0.94, 1.06) }),
    pace = s.rand(13, 19);
  a.enter(s.side());
  const walk = function* (to) {
    yield* a.travel('walk', to, pace, { snap: 22, land: 0 }); // it wades; a stream is nothing to it
    if (!a.gone) yield* a.play('halt');
  };
  const down = function* (sip) {
    yield* a.play('lower');
    for (let i = Math.round(s.rand(5, 16)); i > 0 && !s.leaving; i--) {
      if (sip) s.ripple(a.x + a.face * 23 * s.size, a);
      yield* a.play('graze');
    }
    yield* a.play('lower', { back: true });
  };
  yield* walk(s.dry(s.W * s.rand(0.15, 0.85), a, 26));
  yield* a.hold(s.rand(0.6, 1.8));
  yield* potter(s, a, s.rand(110, 240), {
    graze: [4, () => down(false)],
    look: [
      3,
      function* () {
        yield* a.play('look');
        yield* a.hold(s.rand(2, 8));
        yield* a.play('look', { back: true });
      },
    ],
    walk: [
      3,
      function* () {
        yield* a.play('halt', { back: true });
        yield* walk(s.dry(clamp(a.x + s.side() * s.rand(20, 130) * s.size, 40, s.W - 40), a, 26));
      },
    ],
    drink: [
      3,
      function* () {
        yield* a.play('halt', { back: true });
        if ((yield* toWater(s, a, 23, walk)) === false) return false;
        yield* down(true);
        return true;
      },
    ],
  });
  yield* a.play('halt', { back: true });
  a.face = s.side();
  yield* a.travel('walk', a.exitX(), pace * 1.05, { snap: 18 });
}

function* owl(s) {
  const p = s.perch({ highest: true });
  if (!p) return;
  const a = s.actor('owl'),
    dir = p.x > s.W / 2 ? 1 : -1;
  a.face = dir;
  const from = away(s, -dir, s.rand(0.45, 0.65));
  let ph = 0;
  yield* glideAlong(
    s,
    a,
    [from, { x: p.x - dir * 50 * s.size, y: p.y + 26 * s.size }, () => s.onPerch(p)],
    clamp(abs(p.x - from.x) / (54 * s.size), 2.4, 15),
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
  for (let t = s.rand(120, 240); t > 0 && !s.leaving;) {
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
    to = away(s, a.face, s.rand(0.45, 0.65));
  ph = 0;
  // drops off the branch first, as heavy birds do, then rows away
  yield* glideAlong(
    s,
    a,
    [q, { x: q.x + a.face * 40 * s.size, y: q.y + 24 * s.size }, to],
    clamp(abs(to.x - q.x) / (52 * s.size), 2.4, 15),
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
  let c = away(s, -dir, s.rand(0.45, 0.7)),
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
  for (let i = s.pick([8, 10, 12]); i > 0 && !s.leaving; i--) {
    const p = s.perch();
    if (!p) break;
    const side = p.x > a.x ? 1 : -1;
    a.face = side;
    const sip = b => () => {
      const q = s.onPerch(p);
      return { x: q.x - side * (11 + b) * s.size, y: q.y + (3.5 - b * 0.25) * s.size };
    };
    yield* dart(sip(7), clamp(abs(p.x - a.x) / (120 * s.size), 0.5, 5));
    yield* hover(sip(7), s.rand(0.8, 2.4));
    for (let k = s.pick([1, 2, 2]); k > 0; k--) {
      yield* dart(sip(0), 0.4);
      yield* hover(sip(0), s.rand(1.2, 3.2));
      yield* dart(sip(6), 0.35);
      yield* hover(sip(6), s.rand(0.5, 1.6));
    }
    s.free(p);
  }
  yield* dart(() => ({ x: a.x - a.face * 5, y: a.y - 4 }), 0.3);
  const to = away(s, a.face, s.rand(0.45, 0.7));
  yield* dart(() => to, clamp(abs(to.x - a.x) / (130 * s.size), 0.8, 5));
}

function* fireflies(s) {
  const N = s.pick([4, 5, 6]),
    fl = Array.from({ length: N }, () => ({
      d: s.glow('var(--garden-firefly)', 17),
      x: s.W * s.rand(0.08, 0.92),
      y: s.H * s.rand(0.5, 0.88),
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
      f.y = clamp(f.y + (sin(f.a * 0.7) * 4 - lit * 7) * s.size * dt, s.H * 0.45, s.H * 0.92); // rises as it glows: the J that real ones draw
      if (f.t > f.len) {
        f.len = s.rand(1.2, 2.1);
        f.t = -s.rand(1.2, 4.5);
        f.y += 5 * s.size;
      }
      Object.assign(f.d, { x: f.x, y: f.y, opacity: ease(lit) * 0.95 * max(0, 1 - end / 2.5) });
    }
  }
}

/* Low over the grass, never across the sky: nothing moves in the top of the scene. */
function* sleigh(s) {
  const dir = s.side(),
    lead = Array.from({ length: 3 }, () => s.actor('reindeer', { size: 0.52 })),
    sl = s.actor('sleigh', { size: 0.8 }),
    reins = lead.map(() => s.line('var(--garden-rein)', 1)),
    dust = Array.from({ length: 9 }, () => ({ d: s.glow('var(--garden-gold)', 5, true), t: 9 })),
    v = s.rand(26, 34) * s.size,
    gap = 22 * s.size,
    long = gap * 3 + 30 * s.size,
    height = s.rand(3, 9),
    wave = s.rand(0.008, 0.016);
  for (const a of [...lead, sl]) a.lane = 0;
  let next = 0;
  for (let d = 0; d < s.W + long + 60;) {
    const dt = yield;
    d += v * dt;
    const put = (a, back, amp, ph) => {
      const x = d - 20 - back;
      a.x = dir > 0 ? x : s.W - x;
      a.lift = (height + sin(x * wave) * 3 + sin(s.t * 3 - ph) * amp) * s.size;
      a.face = dir;
    };
    lead.forEach((a, i) => {
      put(a, i * gap, 1.3, i * 0.9);
      a.show('fly', (s.t * 1.45 + 1 - i * 0.17) % 1);
    });
    put(sl, 3 * gap + 6 * s.size, 0.8, 3.1);
    sl.show('ride', 0);
    reins.forEach((r, i) => {
      const f = lead[i],
        b = i < 2 ? lead[i + 1] : sl,
        h = 8.5 * s.size;
      r.from = [b.x + dir * (i < 2 ? 3 : 11) * s.size, b.floor() - b.lift - h];
      r.to = [f.x - dir * s.size, f.floor() - f.lift - h];
      r.opacity = 0.7 * min(f.shown ?? 1, b.shown ?? 1);
    });
    if ((next -= dt) < 0) {
      next = 0.16;
      const g = dust.find(q => q.t > 1.6);
      if (g) {
        g.t = 0;
        g.x = sl.x - dir * 14 * s.size;
        g.y = sl.floor() - sl.lift + s.rand(-4, 0);
      }
    }
    for (const g of dust) {
      g.t += dt;
      Object.assign(g.d, { x: g.x ?? -99, y: (g.y ?? 0) + g.t * g.t * 3, opacity: g.t < 1.6 ? (1 - g.t / 1.6) * 0.8 : 0 });
    }
  }
}

// ── on a plot of the Garden page: a butterfly or two (maintainer, 2026-12-25),
// a moth after dark. Two entries, so both butterflies can be there at once.
export const PLOT_VISITORS = [
  ...['amber', 'violet'].map(tint => ({
    id: `butterfly-${tint}`, name: 'Butterfly', lives: 'perch', when: ['day'], seasons: WARM, perHour: 30,
    art: [`butterfly-${tint}`], act: s => butterfly(s, `butterfly-${tint}`),
  })),
  { id: 'moth', name: 'Moth', lives: 'perch', when: ['dusk', 'night'], perHour: 20, art: ['moth'], act: s => butterfly(s, 'moth') },
];

// ── the register ────────────────────────────────────────────────────────
export const VISITORS = [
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
    id: 'robin',
    name: 'Robin',
    lives: 'ground',
    when: ['dawn', 'day', 'dusk'],
    perHour: 9,
    art: ['robin'],
    act: birds('robin'),
  },
  {
    id: 'bluebird',
    name: 'Bluebird',
    lives: 'ground',
    when: ['dawn', 'day', 'dusk'],
    perHour: 7,
    art: ['bluebird'],
    act: birds('bluebird'),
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
    perchHeight: 40,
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
    lives: 'ground',
    rare: true,
    when: ['night'],
    dates: { from: '12-24', to: '12-25' },
    perHour: 1.2,
    perDay: 1,
    art: ['reindeer', 'sleigh'],
    act: sleigh,
  },
];
