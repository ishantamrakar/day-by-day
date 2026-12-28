// UI: who visits the garden, and what each does there. One entry per visitor
// at the end of the file; to add one, add an entry and its art (art/life/).
//
// `act` is a generator: every `yield` is one frame and hands back dt in
// seconds, so a visit reads as a little script. `s` is its stage (life.js),
// `a` a creature on it (actor.js).
//
//   when      sky phases: dawn day dusk night
//   seasons   local seasons, right in both hemispheres; left out = all year
//   dates     { from: 'MM-DD', to: 'MM-DD' }, both included, may cross new year
//   perHour   how often by chance, per hour of garden actually on screen, and how
//             likely against the others when somebody is due (schedule.js)
//   perDay    most visits in one day (a day runs 5am to 5am)
//   restDays  whole days it stays away after a visit
//   rare      waits for a free place instead of being dropped; its limits are saved
//   lives     ground (has a shadow on the grass) | air | perch
//   perchHeight  needs a plant this tall (reference px, a tree = 110)
//
// Rules from the maintainer (2026-12-23, -25, -28):
// - They live here, they don't pass through: five to ten minutes, mostly at
//   rest, and unhurried when they move. Nothing starts, stops, turns or changes
//   pose with a snap: use a.turn(), a.travel() and flight(), and never set
//   a.face or a.x of somebody who can be seen.
// - They go anywhere, not only across: nearer and further off, round and back,
//   and they come and go by the sides, over the hill or from behind a plant.
// - The top of the scene stays empty: nobody flies or sits above s.top, and
//   there are no passing flocks (clouds.js keeps to the same line).
// - Nothing is a routine: what a creature does, where, how long and in what
//   order is drawn each time.
// Where it can go comes from the stage, never from numbers here: the scene may
// be a strip across Today or a whole meadow.

import { airPath, coast, ease, timing } from './path.js';

const TAU = Math.PI * 2,
  { sin, cos, abs, min, max, hypot, atan2 } = Math;
const clamp = (v, a, b) => min(b, max(a, v));
const WARM = ['spring', 'summer', 'autumn'];
const stay = s => s.rand(285, 490); // seconds between arriving and thinking of leaving
// A rest: mostly near the short end, now and then a long one.
const lull = (s, a, b) => a + (b - a) * s.rand(0, 1) ** 2;

// ── shared pieces of behaviour ──────────────────────────────────────────

/* Several creatures in one visit, each living its own life. */
function* together(lives) {
  const on = lives.filter(l => !l.next().done);
  while (on.length) {
    const dt = yield;
    for (const l of [...on]) if (l.next(dt).done) on.splice(on.indexOf(l), 1);
  }
}

/* Time spent in the garden: about `secs` of it, on things drawn one at a time and never
   the same twice running, so no two visits are alike, with a rest between them (`rest`:
   shortest and longest). todo: { name: [weight, what] }; `what` is a generator function. */
function* potter(s, a, secs, rest, todo) {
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
    yield* a.hold(lull(s, ...rest)); // also after something that couldn't be done, or it would try for ever
  }
}

/* Sit on a perch: go where the plant goes, lean as it leans. */
const sitOn = (s, a, p, dy = 0) => {
  const q = s.onPerch(p);
  a.x = q.x;
  a.y = q.y + dy;
  a.v = q.v;
  a.rot = q.rot;
};

/* ── on foot ──
   gait: { clip, foot, speed, ramp, room, turn, stand, stop, burst, leap }: the clip of its
   stride and the frame it ends on; px/s and the seconds it takes to get there; how clear of
   water it keeps; seconds to turn round; a pose to stand in between, and how it comes to a
   stop; how far it goes at a stretch; how it gets over water. */
function* walk(s, a, to, gait) {
  for (const { to: goal, way, leap } of s.route(a, to, gait)) {
    if (leap) {
      yield* gait.leap(goal);
      yield* gait.stop();
      continue;
    }
    if (way.length < 1.5 * s.size) continue;
    if (way.dir !== a.face) {
      yield* a.turn(way.dir, gait.turn * s.rand(0.85, 1.25));
      yield* a.hold(s.rand(0.1, 0.8));
    }
    for (let d = 0; d < way.length;) {
      let d1 = gait.burst ? d + s.rand(...gait.burst) * s.size : way.length;
      if (way.length - d1 < a.stride * 1.5) d1 = way.length;
      yield* a.travel(gait.clip, way, { d0: d, d1, foot: gait.foot, speed: gait.speed() * gait.pace, ramp: gait.ramp, each: gait.each });
      d = d1;
      yield* gait.stop();
      if (d < way.length) yield* gait.pause();
    }
  }
}

/* Over narrow water in one jump: down, up and over, and down softly. u of its stride. */
function* leapTo(s, a, to, high, clip, foot) {
  const from = a.x,
    dir = to.x > from ? 1 : -1;
  yield* a.turn(dir, 0.9);
  const k = a.k,
    secs = clamp(abs(to.x - from) / k / (24 * s.size), 0.95, 1.3);
  for (let t = 0; t < secs;) {
    t += yield;
    const u = min(1, t / secs);
    a.x = from + (to.x - from) * coast(u, 0.45, 0.45);
    a.lift = high * s.size * k * sin(Math.PI * ease(u)) ** 1.5;
    a.show(clip, foot + ease(u), { loop: true, over: 0.3 });
  }
  a.lift = 0;
}

/* The ways into the scene and out of it, for somebody on foot, and which are to be had: a
   wide scene is seldom crossed to its side. */
function wayOf(s, a, from = null) {
  const off = from === null ? s.W * 0.5 : min(from, s.W - from),
    reach = clamp((350 * s.size) / off, 0.1, 1),
    hide = s.hide(a, from),
    ways = [['side', 2 * reach]];
  if (s.land.crest) ways.push(['hill', 1.1]);
  if (hide) ways.push(['plant', 1.5]);
  let left = s.rand(
    0,
    ways.reduce((sum, [, w]) => sum + w, 0),
  );
  return { kind: ways.find(([, w]) => (left -= w) < 0)?.[0] ?? 'side', hide };
}
function* arrive(s, a, gait) {
  const { kind, hide } = wayOf(s, a);
  if (kind === 'side') {
    a.face = s.side();
    a.v = s.depth();
    a.x = a.face > 0 ? -a.wide * 0.7 : s.W + a.wide * 0.7;
    const far = min(s.W, 1000 * s.size),
      to = s.spot(a, { x: a.x + a.face * 0.3 * far, within: 0.22 * far, bank: s.bank(a.x, a.v), room: gait.room });
    yield* walk(s, a, to, gait);
  } else if (kind === 'hill') {
    // up from behind it, small and pale, and down towards you
    a.face = s.side();
    a.v = s.land.over - 0.25;
    a.x = s.dry(s.W * s.rand(0.15, 0.85), 0, 60);
    a.show(gait.clip, gait.foot, { loop: true });
    const v = s.depth(0.3);
    yield* walk(s, a, { x: s.dry(clamp(a.x + a.face * s.rand(90, 210) * s.size, 40 * s.size, s.W - 40 * s.size), v, gait.room, s.bank(a.x, 0) || undefined), v }, { ...gait, burst: null });
  } else {
    Object.assign(a, hide, { opacity: 0, face: s.side() });
    yield* gait.stop(true);
    yield* a.fadeTo(1, s.rand(2.5, 4));
    yield* a.hold(s.rand(0.5, 3));
    yield* walk(s, a, s.spot(a, { within: 200 * s.size, bank: s.bank(a.x, a.v), room: gait.room }), gait);
  }
}
function* depart(s, a, gait) {
  const { kind, hide } = wayOf(s, a, a.x);
  if (kind === 'side') {
    const right = a.x > s.W / 2 === (s.W > 1000 * s.size || s.chance(0.85)); // by the nearer one, as a rule
    yield* walk(s, a, { x: right ? s.W + a.wide * 0.8 : -a.wide * 0.8, v: s.depth() }, gait);
  } else if (kind === 'hill') {
    const v = s.land.over - 0.35,
      x = clamp(a.x + s.side() * s.rand(60, 160) * s.size, 40 * s.size, s.W - 40 * s.size);
    yield* walk(s, a, { x: s.dry(x, 0, 50, s.bank(a.x, a.v) || undefined), v }, { ...gait, burst: null });
  } else {
    yield* walk(s, a, hide, gait);
    yield* a.fadeTo(0, s.rand(2.5, 4));
  }
}

/* To the water's edge on whichever side it is already, facing the stream. reach: how far
   in front of its middle its mouth comes down. */
function* toWater(s, a, reach, gait) {
  if (!s.water(1)) return false;
  const side = s.bank(a.x, a.v),
    v = clamp(a.v + s.rand(-0.25, 0.25), min(0.5, s.land.near), s.land.near),
    w = s.water(v),
    k = s.at(v, w.left).k,
    x = side < 0 ? w.left - (reach - 4) * s.size * k : w.right + (reach - 4) * s.size * k;
  if (x < 24 * s.size || x > s.W - 24 * s.size || abs(x - a.x) > 500 * s.size) return false; // no water within reach
  yield* walk(s, a, { x, v }, { ...gait, room: min(gait.room, reach - 4) });
  yield* a.turn(side < 0 ? 1 : -1, gait.turn);
  return true;
}
const sip = (s, a, reach) => s.ripple(a.x + a.face * reach * s.size * a.k, a.v);

/* Head down, lap for a while, look up now and then. */
function* lapUp(s, a, reach) {
  yield* a.play('dip');
  for (let i = s.pick([2, 3, 4]); i > 0 && !s.leaving; i--) {
    for (let k = Math.round(s.rand(5, 12)); k > 0; k--) {
      sip(s, a, reach);
      yield* a.play('lap');
    }
    if (i > 1) {
      yield* a.play('dip', { back: true });
      yield* a.hold(s.rand(1.5, 7));
      yield* a.play('dip');
    }
  }
  yield* a.play('dip', { back: true });
}
/* Somewhere else to be, not so far that it walks for minutes: far (px) at most, in a wide meadow. */
const roam = (s, a, far, room) => s.spot(a, { within: s.rand(0.3, 1) * min(s.W * 0.5, far * s.size), room });
/* Into a pose, stay in it, and out again. */
const held = (s, a, clip, secs) =>
  function* () {
    yield* a.play(clip);
    yield* a.hold(lull(s, ...secs));
    yield* a.play(clip, { back: true });
  };

/* ── through the air ──
   To goal() → { x, y, v }, which may move (a branch in the wind). It leaves the way it is
   facing and curls round to where it wants to be, so no two ways are alike and none is a
   straight line; it banks where the curve turns back. from, land: does it start or end at
   rest? each(u, left, dt): its wings, u of the way through, `left` seconds before the end. */
function* flight(s, a, goal, { speed, from = true, land = true, each }) {
  const g = goal(),
    d = hypot(g.x - a.x, g.y - a.at),
    behind = g.x > a.x !== a.face > 0;
  // too near to curl round to, or not in the mood: it turns first
  if (from && behind && (d < 130 * s.size || s.chance(0.5))) {
    if (a.y === null || a.on) yield* a.turn(-a.face, s.rand(0.6, 0.8));
    else a.bank(-a.face);
  }
  const p0 = { x: a.x, y: a.at, v: a.v },
    k = (a.k + s.at(g.v, g.x).k) / 2,
    room = x => clamp(x, min(p0.x, g.x, 12 * s.size), max(p0.x, g.x, s.W - 12 * s.size)),
    high = (y, x, v) => clamp(y, s.skyline, s.at(v, x).y),
    back = s.chance(0.22) ? -1 : 1; // now and then it goes past and comes back to it
  // A few ways it could go: the first with no hairpin in it, or the gentlest.
  let way = null;
  for (let i = 0; i < 9 && !(way && way.bend < 0.03 / (s.size * k)); i++) {
    const c1 = { x: room(p0.x + a.face * (0.18 * d + 26 * s.size * k) * s.rand(0.7, 1.7)) },
      c2 = { x: room(g.x - Math.sign(g.x - p0.x || 1) * (i < 4 ? back : 1) * d * s.rand(0.15, 0.4)) };
    c1.y = high(p0.y - s.rand(0.05, 0.28) * d - (from ? 8 * s.size * k : 0), c1.x, p0.v);
    c2.y = high(g.y - s.rand(-0.04, 0.22) * d - (land ? 6 * s.size * k : 0), c2.x, g.v);
    const w = airPath(p0, c1, c2, goal);
    if (!way || w.bend < way.bend) way = w;
  }
  const pace = min(speed * s.size * k, Math.sqrt((70 * s.size * k) / way.bend)), // round a tight one it goes slower
    { secs, up, down } = timing(way.length, pace, from ? 1 : 0, land ? 1.7 : 0);
  let was = p0;
  a.stick = null;
  a.on = null;
  for (let t = 0; t < secs;) {
    const dt = yield;
    t += dt;
    const u = min(1, t / secs),
      p = way.at(way.length * coast(u, up, down)),
      y = max(p.y, min(s.skyline, p0.y, g.y)),
      vx = (p.x - was.x) / max(0.001, dt),
      vy = (y - was.y) / max(0.001, dt);
    Object.assign(a, { x: p.x, v: overGround(s, p.v, p.x, y), y });
    if (abs(vx) > 3 * s.size && vx > 0 !== a.face > 0) a.bank(vx > 0 ? 1 : -1);
    const want = secs - t < 0.7 && land ? (goal().rot ?? 0) : clamp(vy / (130 * s.size * k), -0.32, 0.32) * a.face;
    a.rot += (want - a.rot) * min(1, dt * 5);
    was = { x: p.x, y };
    each?.(u, secs - t, dt);
  }
}
/* Lower than the ground as far off as that? Then it is nearer. (Held up at the ground
   instead, it skidded along it.) */
function overGround(s, v, x, y) {
  if (y <= s.at(v, x).y + 0.01) return v;
  let near = s.land.near;
  for (let i = 0; i < 12; i++) {
    const mid = (v + near) / 2;
    if (s.at(mid, x).y < y) v = mid;
    else near = mid;
  }
  return near;
}
/* Where somebody in the air comes from and goes to: low at a side, or small over the hill. */
function skyWay(s, a, near = null) {
  const side = near === null ? s.side() : near > s.W / 2 === s.chance(0.75) ? 1 : -1,
    v = s.depth(0.35);
  if (s.land.crest && s.chance(clamp(0.4 * (s.W / (700 * s.size)), 0.4, 0.8))) {
    const x = near === null ? s.W * s.rand(0.12, 0.88) : clamp(near + s.side() * s.rand(60, 260) * s.size, 20 * s.size, s.W - 20 * s.size),
      y = max(s.skyline, s.land.crest(x) - s.rand(4, 14) * s.size);
    return { x, y, v: s.land.over, hill: true };
  }
  const x = side > 0 ? s.W + a.wide * 0.8 : -a.wide * 0.8;
  return { x, y: s.air(s.rand(0.1, 0.55), x, v), v };
}

/* Butterfly flight. Steering, not a path: it wants to go somewhere, but its heading
   wanders, and every wingbeat throws it up a little. */
function* flutter(s, a, target, { speed = 17, near = 3 } = {}) {
  let vx = a.vx || 0,
    vy = a.vy || 0,
    ph = a.ph || 0,
    t = 0,
    glide = 0;
  const w1 = s.rand(0, 9),
    w2 = s.rand(0, 9),
    wander = s.rand(0.7, 1.35),
    v0 = a.v,
    far = hypot(target().x - a.x, target().y - a.y) || 1;
  for (;;) {
    const dt = yield;
    t += dt;
    const g = target(),
      dx = g.x - a.x,
      dy = g.y - a.y,
      d = hypot(dx, dy),
      size = s.size * max(0.7, a.k); // far off it would hardly seem to move
    if (d < near * size) break;
    a.v += (g.v + (v0 - g.v) * min(1, d / far) - a.v) * min(1, dt * 1.5);
    const close = clamp(d / (55 * size), 0.2, 1),
      v = speed * size * close;
    // the longer it takes, the straighter it goes, or a wind could keep it off for ever
    const wob = close * wander * max(0, 1 - t / 70),
      h = atan2(dy, dx) + wob * (sin(t * 0.8 + w1) * 0.9 + sin(t * 1.7 + w2) * 0.6);
    if (glide > 0) glide -= dt;
    else if (s.chance(dt * 0.45 * close)) glide = s.rand(0.3, 0.7);
    ph += dt * TAU * (glide > 0 ? 0 : 3.3 - close * 0.6);
    if (glide > 0) ph += (TAU * Math.round(ph / TAU) + 0.5 - ph) * min(1, dt * 7);
    const k = min(1, dt * 2.2);
    vx += (cos(h) * v - vx) * k;
    vy += (sin(h) * v - vy) * k;
    // the wind carries something this light
    a.x += (vx + s.wind(a.x) * 14 * size * close) * dt;
    a.y = max(s.top, a.y + (vy - sin(ph) * 15 * size * (glide > 0 ? 0.2 : 1) * max(0.35, close)) * dt);
    a.show('fly', 0.5 + 0.5 * cos(ph));
    if (abs(vx) > 4 * size && vx > 0 !== a.face > 0 && s.chance(dt * 4)) a.bank(vx > 0 ? 1 : -1);
    a.rot += (clamp(vy / (70 * size), -0.3, 0.3) * a.face - a.rot) * min(1, dt * 5);
  }
  Object.assign(a, { vx, vy, ph });
}

// ── the visits ──────────────────────────────────────────────────────────

function* butterfly(s, art) {
  const a = s.actor(art, { size: s.rand(0.94, 1.1) });
  let hide = s.chance(0.4) ? s.hide(a) : null;
  a.face = s.side();
  if (hide) Object.assign(a, { x: hide.x, v: hide.v, y: s.at(hide.v, hide.x).y - 6 * s.size, opacity: 0 }); // up out of the grass
  else {
    const from = skyWay(s, a);
    if (from.hill) from.v = s.land.far; // this side of it already: it is too small to be seen coming from further
    Object.assign(a, { ...from, face: from.x > s.W / 2 ? -1 : 1, opacity: from.hill ? 0 : 1 });
  }
  a.show('fly', 1);
  const appear = function* () {
    if (a.opacity < 1) yield* a.fadeTo(1, 2.6);
    for (;;) yield;
  };
  // Where it settles: a flower, or, with none free, the tips of the grass.
  const settle = old => {
    const p = s.perch({ not: old, around: a });
    return p ?? { ...s.spot(a, { within: 160 * s.size }), ground: true };
  };
  const show = appear();
  show.next();
  const seen = function* (what) {
    for (let q = what.next(); !q.done;) {
      const dt = yield;
      show.next(dt);
      q = what.next(dt);
    }
  };
  const end = s.t + stay(s);
  let old = null;
  while (s.t < end && !s.leaving) {
    const p = settle(old);
    old = p.key;
    if (s.chance(0.3)) {
      // round by somewhere else first
      const v = s.depth(0.35),
        x = s.W * s.rand(0.1, 0.9),
        by = { x: clamp(x, a.x - 260 * s.size, a.x + 260 * s.size), v };
      by.y = s.air(s.rand(0.15, 0.75), by.x, v);
      yield* seen(flutter(s, a, () => by, { near: 16 }));
    }
    yield* seen(
      flutter(s, a, () => {
        const q = s.onPerch(p);
        return { x: q.x, y: q.y - 1.5 * s.size * a.k, v: p.v };
      }),
    );
    // touch down: wings go up and shut as it folds onto the flower
    const from = { x: a.x, y: a.y, r: a.rot, v: a.v, ph: a.ph };
    for (let t = 0; t < 0.9;) {
      const dt = yield;
      t += dt;
      show.next(dt);
      const u = ease(min(1, t / 0.9)),
        q = s.onPerch(p);
      a.x = from.x + (q.x - from.x) * u;
      a.y = from.y + (q.y - from.y) * u;
      a.v = from.v + (p.v - from.v) * u;
      a.rot = from.r + (q.rot - from.r) * u;
      if (t < 0.45) a.show('fly', 0.5 + 0.5 * cos(from.ph + (TAU * Math.ceil(from.ph / TAU) - from.ph) * ease(t / 0.45)));
      else a.show('rest', 1, { over: 0.4 });
    }
    a.on = p;
    s.nudge(p.x, 0.1);
    // resting: long slow open-and-shut, long pauses shut, clamped when it blows
    let open = 1,
      want = 1,
      wait = s.rand(1.5, 5),
      slow = 1;
    for (let t = lull(s, 45, 170); t > 0 && !s.leaving;) {
      const dt = yield;
      t -= dt;
      show.next(dt);
      const w = abs(s.wind(p.x, p.who));
      if (w > 0.95 && s.chance(dt * 0.25)) break; // a proper gust can lift it off
      if ((wait -= dt) < 0) {
        const shut = want > 0.5;
        want = shut ? s.rand(0, 0.3) : 1;
        slow = shut ? s.rand(0.7, 1.4) : s.rand(1.1, 1.9);
        wait = shut ? s.rand(1.5, 4.5) : s.rand(2, 14);
      }
      open += ((w > 0.5 ? 1 : want) - open) * min(1, dt * (w > 0.5 ? 2.6 : slow));
      a.show('rest', open);
      sitOn(s, a, p);
    }
    // and up: the wings shut, then the first beat
    for (let t = 0; t < 0.9;) {
      const dt = yield;
      t += dt;
      open += (1 - open) * min(1, dt * 4);
      a.show('rest', open);
      sitOn(s, a, p);
    }
    s.nudge(p.x, -0.08);
    Object.assign(a, { vx: a.face * 4 * s.size, vy: -7 * s.size * a.k, ph: 0, on: null });
    if (p.key) s.free(p);
  }
  hide = s.chance(0.35) ? s.hide(a, a.x) : null;
  const out = hide ? { x: hide.x, v: hide.v, y: s.at(hide.v, hide.x).y - 5 * s.size } : skyWay(s, a, a.x);
  if (out.hill || hide) {
    const go = flutter(s, a, () => out, { near: 8 }),
      far = hypot(out.x - a.x, out.y - a.y);
    for (let q = go.next(); !q.done;) {
      q = go.next(yield);
      a.opacity = min(a.opacity, clamp((hypot(out.x - a.x, out.y - a.y) - 8 * s.size * a.k) / min(far, 45 * s.size), 0, 1));
    }
  } else yield* flutter(s, a, () => out, { speed: 20, near: 14 });
}

// ── birds ───────────────────────────────────────────────────────────────

/* Its wings in flight: it beats in bursts and holds them out between, as small birds do. */
function wings(s, a, land, { rate = 3.7, flare = 0.55 } = {}) {
  let ph = s.rand(0, 1),
    beats = s.rand(4, 8),
    glide = 0;
  return (u, left, dt) => {
    if (land && left < flare) return a.show('flare', (1 - max(0, left) / flare) * 0.99, { over: 0.2 });
    if (glide > 0) {
      glide -= dt;
      a.show('glide', 0, { over: 0.2 });
      if (glide <= 0) beats = s.rand(3, 7);
      return 0;
    }
    ph += dt * rate;
    a.show('fly', ph, { loop: true, over: 0.2 });
    if ((beats -= dt * rate) <= 0 && u > 0.2 && left > 1.6) glide = s.rand(0.35, 1);
    return 0;
  };
}

/* One bird's visit: down out of the haze, about its business, and away. */
function* birdLife(s, name, late = 0) {
  const z = s.rand(1.12, 1.35), // big enough that a walk and a sip can be made out
    a = s.actor(name, { size: z }),
    pace = s.rand(0.8, 1.15);
  a.pace = 0.72;
  a.opacity = 0;
  for (let t = 0; t < late;) t += yield;
  let perch = null;
  const until = s.t + stay(s);
  const gait = {
    clip: 'walk',
    foot: 0,
    speed: () => s.rand(6.5, 9.5),
    pace,
    ramp: 0.7,
    room: 6,
    turn: 0.7,
    stop: function* () {
      a.show('glance', 0); // standing
      yield* a.hold(0.25);
    },
    leap: function* (to) {
      yield* jump();
      yield* touchDown(to);
    },
  };
  const onGround = (x, v) => ({ x, v, y: s.at(v, x).y });
  const fly = (goal, o = {}) => flight(s, a, goal, { speed: s.rand(33, 45), each: wings(s, a, o.land !== false), ...o });
  const lookRound = clip => held(s, a, clip, [0.8, 5]);

  const touchDown = function* (spot, from) {
    yield* fly(() => onGround(spot.x, spot.v), { from });
    Object.assign(a, { y: null, lift: 0, rot: 0 });
    a.show('hop', 1);
    yield* a.hold(0.25);
    a.show('glance', 0);
    yield* a.hold(s.rand(0.3, 1));
  };
  const jump = function* () {
    // crouch, then go
    for (let t = 0; t < 0.35;) {
      t += yield;
      a.show(perch ? 'bob' : 'hop', perch ? 0.5 * ease(min(1, t / 0.35)) : 0);
      a.stick?.();
    }
    if (perch) {
      a.stick = null;
      a.on = null;
      s.nudge(perch.x, -0.25 * a.face, 20);
      s.free(perch);
      perch = null;
    }
  };
  const sitDown = function* (from) {
    const p = s.perch({ not: perch?.key });
    if (!p) return false;
    if (from !== false) yield* jump();
    yield* fly(() => s.onPerch(p), { from });
    perch = p;
    s.nudge(p.x, 0.28 * a.face, 20);
    a.on = p;
    a.stick = () => sitOn(s, a, p);
    a.stick();
    yield* a.play('bob');
    yield* potter(s, a, clamp(until - s.t, 12, s.rand(35, 120)), [3, 16], {
      left: [3, lookRound('sit')],
      right: [3, lookRound('turn')],
      bob: [1.5, () => a.play('bob', { times: s.pick([1, 1, 2]) })],
      about: [
        2,
        function* () {
          yield* a.turn(-a.face, s.rand(0.6, 0.9));
          s.nudge(p.x, 0.06);
        },
      ],
      wipe: [1, () => a.play('peck', { times: s.pick([1, 2, 3]), rate: 0.8 })], // wipes its bill on the branch
    });
    return true;
  };
  // Down off the branch, or on to the next one.
  const leave = function* () {
    if (s.leaving) return;
    if (s.t < until && s.chance(0.3) && (yield* sitDown())) return yield* leave();
    const spot = s.spot(a, { within: 220 * s.size, room: 7 });
    yield* jump();
    yield* touchDown(spot);
  };
  // On foot it stays on its own bank; to cross the water it flies.
  const near = within => s.spot(a, { within, bank: s.bank(a.x, a.v), room: 7 });
  const hops = function* () {
    if (s.chance(0.35)) yield* a.turn(-a.face, 0.7);
    const drift = s.rand(-0.012, 0.012);
    for (let i = s.pick([1, 2, 3, 4, 6]); i > 0 && !s.leaving; i--) {
      const k = a.k,
        x0 = a.x,
        v0 = a.v,
        v1 = clamp(v0 + drift, s.land.far, s.land.near),
        x1 = s.dry(clamp(a.x + a.face * s.rand(5, 9) * s.size * k, 24 * s.size, s.W - 24 * s.size), v1, 6),
        secs = s.rand(0.5, 0.65);
      if (abs(x1 - x0) < 2 * k || (x1 - x0) * a.face < 0) return;
      for (let t = 0; t < secs;) {
        t += yield;
        const u = min(1, t / secs);
        a.x = x0 + (x1 - x0) * ease(u);
        a.v = v0 + (v1 - v0) * ease(u);
        a.lift = sin(Math.PI * ease(u)) * 3.6 * s.size * k;
        a.show('hop', u);
      }
      a.lift = 0;
      a.show('glance', 0);
      yield* a.hold(lull(s, 0.3, 2.5));
    }
  };
  const drink = function* () {
    if ((yield* toWater(s, a, 9 * z, gait)) === false) return;
    yield* a.hold(s.rand(0.6, 2));
    for (let i = s.pick([3, 4, 5, 6]); i > 0 && !s.leaving; i--) {
      yield* a.play('dip');
      sip(s, a, 9 * z);
      yield* a.hold(s.rand(0.3, 0.8));
      yield* a.play('dip', { back: true });
      yield* a.play('swallow');
      yield* a.hold(s.rand(0.6, 1.6));
      yield* a.play('swallow', { back: true });
      yield* a.hold(lull(s, 0.6, 6));
    }
  };

  // It comes: out of the grass behind a plant, or down out of the air, to the
  // ground or straight to a branch; thirsty ones near the water.
  const thirsty = s.chance(0.75),
    hide = s.chance(0.25) ? s.hide(a) : null;
  if (hide) {
    Object.assign(a, { x: hide.x, v: hide.v, face: s.side() });
    a.show('glance', 0);
    yield* a.fadeTo(1, s.rand(2, 3.5));
    yield* a.hold(s.rand(0.5, 4));
    yield* walk(s, a, near(110 * s.size), gait);
  } else {
    const from = skyWay(s, a);
    Object.assign(a, { ...from, face: from.x > s.W / 2 ? -1 : 1, opacity: 1 });
    a.show('fly', 0, { loop: true });
    const come = function* () {
      if (s.chance(0.3) && (yield* sitDown(false))) return yield* leave();
      const v = s.depth(),
        w = thirsty && s.water(v),
        spot = w ? { v, x: s.chance(0.5) ? w.left - s.rand(12, 70) * s.size : w.right + s.rand(12, 70) * s.size } : s.spot(a, { x: s.W * s.rand(0.1, 0.9), within: 0.2 * s.W, room: 7 });
      spot.x = clamp(spot.x, 30 * s.size, s.W - 30 * s.size);
      return yield* touchDown(spot, false);
    };
    if (from.hill) {
      // out of the distance
      a.opacity = 0;
      const run = come();
      let t = 0;
      for (let q = run.next(); !q.done;) {
        const dt = yield;
        t += dt;
        if (t < 2) a.opacity = ease(min(1, t / 1.8));
        q = run.next(dt);
      }
    } else yield* come();
  }
  yield* a.hold(s.rand(1, 5));
  if (thirsty && s.chance(0.5)) yield* drink();
  yield* potter(s, a, until - s.t, [3, 22], {
    walk: [4, () => walk(s, a, near(s.rand(30, 130) * s.size), gait)],
    hops: [2.5, hops],
    peck: [
      3.5,
      function* () {
        for (let i = s.pick([1, 2, 3, 5]); i > 0; i--) {
          yield* a.play('dip', { rate: 1.25 });
          yield* a.play('dip', { back: true });
          yield* a.hold(lull(s, 0.2, 3));
        }
      },
    ],
    left: [2, lookRound('glance')],
    right: [2, lookRound('peer')],
    about: [1.5, () => a.turn(-a.face, s.rand(0.6, 0.95))],
    drink: [thirsty ? 2.5 : 1, drink],
    branch: [
      1.6,
      function* () {
        if (yield* sitDown()) yield* leave();
      },
    ],
    cross: [
      0.9,
      function* () {
        const bank = s.bank(a.x, a.v),
          spot = s.spot(a, { within: 320 * s.size, bank: -bank, room: 9 });
        yield* jump();
        yield* touchDown(spot);
      },
    ],
  });
  // and away: up and off, or in among the plants
  const den = perch || s.chance(0.75) ? null : s.hide(a, a.x);
  if (den && s.bank(den.x, den.v) === s.bank(a.x, a.v)) {
    yield* walk(s, a, den, gait);
    yield* a.fadeTo(0, s.rand(2.5, 4));
    return;
  }
  yield* jump();
  const goes = skyWay(s, a, a.x),
    beat = wings(s, a, false);
  yield* fly(() => goes, {
    land: false,
    each: (u, left, dt) => {
      beat(u, left, dt);
      if (goes.hill) a.opacity = clamp(left / 1.8, 0, 1); // into the distance
    },
  });
}
// Sometimes it brings a friend, who does as it likes; not when somebody else is here already.
const birds = name => s =>
  together(s.others < 1 && s.chance(0.3) ? [birdLife(s, name), birdLife(s, name, s.rand(2, 25))] : [birdLife(s, name)]);

// ── on four legs ────────────────────────────────────────────────────────

function* squirrel(s) {
  const a = s.actor('squirrel', { size: s.rand(0.9, 1.08) });
  a.pace = 0.72;
  const gait = {
    clip: 'run',
    foot: 0.5,
    speed: () => s.rand(24, 34),
    pace: 1,
    ramp: 0.9,
    room: 14,
    turn: 0.75,
    burst: [45, 150], // never in one go: a run, a stop to look, a run
    stop: function* (still) {
      a.show('rise', 0);
      if (!still) yield* a.hold(0.2);
    },
    pause: () => a.hold(lull(s, 0.8, 7)),
    leap: to => leapTo(s, a, to, 9, 'run', 0.5),
  };
  // some things it does sitting up, with its tail behind it
  const sitting = what =>
    function* () {
      yield* a.play('rise');
      yield* a.hold(s.rand(0.6, 3));
      yield* what();
      yield* a.hold(lull(s, 1, 14));
      yield* a.play('rise', { back: true });
    };
  const nibble = function* () {
    for (let i = s.pick([1, 2, 2, 3]); i > 0 && !s.leaving; i--) {
      yield* a.play('nibble', { times: Math.round(s.rand(14, 40)) });
      yield* a.hold(s.rand(0.8, 5));
      if (s.chance(0.3)) yield* a.play('flick');
    }
  };
  yield* arrive(s, a, gait);
  yield* potter(s, a, stay(s), [2, 18], {
    nibble: [5, sitting(nibble)],
    look: [3, sitting(held(s, a, 'look', [2, 14]))],
    flick: [1.5, sitting(() => a.play('flick', { times: s.pick([1, 2, 3]) }))],
    run: [2.5, () => walk(s, a, roam(s, a, 420, 20), gait)],
    about: [1, () => a.turn(-a.face, s.rand(0.65, 0.9))],
    drink: [
      1.8,
      function* () {
        if (yield* toWater(s, a, 10, gait)) yield* lapUp(s, a, 10);
      },
    ],
  });
  yield* depart(s, a, gait);
}

function* fox(s) {
  const a = s.actor('fox', { size: s.rand(0.94, 1.06) });
  a.pace = 0.6;
  const gait = {
    clip: 'trot',
    foot: 0,
    speed: () => s.rand(13, 17),
    pace: s.rand(0.9, 1.1),
    ramp: 1.4,
    room: 16,
    turn: 1.5,
    burst: [130, 420],
    stop: still => (still ? a.show('halt', 1) || [] : a.play('halt')),
    pause: () => a.hold(lull(s, 1, 7)),
    leap: to => leapTo(s, a, to, 9, 'trot', 0),
  };
  yield* arrive(s, a, gait);
  yield* a.hold(s.rand(1, 4));
  yield* potter(s, a, stay(s), [3, 20], {
    look: [2.5, held(s, a, 'look', [3, 16])],
    sit: [
      3.5,
      function* () {
        yield* a.play('sit');
        yield* a.hold(lull(s, 8, 35));
        for (let i = s.pick([0, 1, 1, 2, 3]); i > 0 && !s.leaving; i--) {
          yield* held(s, a, 'gaze', [3, 15])();
          yield* a.hold(lull(s, 5, 25));
        }
        yield* a.play('sit', { back: true });
      },
    ],
    sniff: [
      2.5,
      function* () {
        yield* a.play('sniff');
        for (let i = s.pick([2, 3, 5]); i > 0; i--) {
          yield* a.hold(s.rand(0.5, 2));
          for (let t = 0; t < 0.6;) {
            t += yield;
            a.show('sniff', 1 - 0.16 * sin(Math.PI * min(1, t / 0.6)));
          }
        }
        yield* a.play('sniff', { back: true });
      },
    ],
    trot: [3, () => walk(s, a, roam(s, a, 460, 26), gait)],
    about: [1, () => a.turn(-a.face, s.rand(1.3, 1.9))],
    drink: [
      2,
      function* () {
        if (yield* toWater(s, a, 21, gait)) yield* lapUp(s, a, 21);
      },
    ],
  });
  yield* depart(s, a, gait);
}

function* reindeer(s) {
  const a = s.actor('reindeer', { size: s.rand(0.94, 1.06) });
  a.pace = 0.65;
  let wet = 0;
  const gait = {
    clip: 'walk',
    foot: 0,
    speed: () => s.rand(9, 12.5),
    pace: s.rand(0.9, 1.1),
    ramp: 1.8,
    room: 20,
    turn: 2.2,
    stop: still => (still ? a.show('halt', 1) || [] : a.play('halt')),
    pause: () => a.hold(lull(s, 1, 8)),
    // It wades; a stream is nothing to it.
    leap: function* (to) {
      const x0 = a.x,
        long = abs(to.x - x0) / a.k;
      yield* a.turn(to.x > x0 ? 1 : -1, 2.2);
      yield* a.travel('walk', { length: long, at: d => ({ x: x0 + ((to.x - x0) * d) / long, v: a.v }) }, {
        speed: 9,
        ramp: 1.8,
        each: () => {
          const w = s.water(a.v);
          if (s.t > wet && a.x > w.left && a.x < w.right) {
            wet = s.t + 0.9;
            s.ripple(a.x, a.v);
          }
        },
      });
    },
  };
  const down = function* (drinks) {
    yield* a.play('lower');
    for (let i = Math.round(s.rand(6, 20)); i > 0 && !s.leaving; i--) {
      if (drinks) sip(s, a, 23);
      yield* a.play('graze');
    }
    yield* a.play('lower', { back: true });
  };
  yield* arrive(s, a, gait);
  yield* a.hold(s.rand(1, 5));
  yield* potter(s, a, stay(s), [3, 20], {
    graze: [4, () => down(false)],
    look: [2.5, held(s, a, 'look', [3, 18])],
    lie: [
      1.8,
      function* () {
        yield* a.play('lie');
        yield* a.hold(lull(s, 15, 50));
        for (let i = s.pick([1, 1, 2, 3]); i > 0 && !s.leaving; i--) {
          yield* held(s, a, 'muse', [3, 18])();
          yield* a.hold(lull(s, 8, 35));
        }
        yield* a.play('lie', { back: true });
      },
    ],
    walk: [3, () => walk(s, a, roam(s, a, 340, 26), gait)],
    about: [0.8, () => a.turn(-a.face, s.rand(2, 2.8))],
    drink: [
      2,
      function* () {
        if (yield* toWater(s, a, 23, gait)) yield* down(true);
      },
    ],
  });
  yield* depart(s, a, gait);
}

function* owl(s) {
  let p = s.perch({ highest: true });
  if (!p) return;
  const a = s.actor('owl');
  a.pace = 0.7;
  Object.assign(a, skyWay(s, a));
  a.face = p.x > a.x ? 1 : -1;
  const hill = a.v < 0;
  if (hill) a.opacity = 0;
  const flaps = land => {
    let ph = s.rand(0, 1),
      t = 0;
    const g0 = s.rand(0.25, 0.4),
      g1 = g0 + s.rand(0.2, 0.35);
    return (u, left, dt) => {
      t += dt;
      if (land && left < 0.8) return a.show('land', 1 - max(0, left) / 0.8, { over: 0.3 });
      const glides = u > g0 && u < g1;
      if (!glides) ph += dt * 1.9;
      if (hill && land && t < 3) a.opacity = max(a.opacity, ease(min(1, t / 2.6)));
      return a.show(glides ? 'glide' : 'fly', glides ? 0 : ph, { loop: !glides, over: 0.35 });
    };
  };
  let at = 5;
  const look = function* (to) {
    const f = at;
    for (let t = 0, S = 0.8 + abs(to - at) * 0.22; t < S;) {
      t += yield;
      a.show('turn', (f + (to - f) * ease(min(1, t / S))) / 10);
      a.stick();
    }
    at = to;
  };
  const perched = function* (secs) {
    a.on = p;
    a.stick = () => sitOn(s, a, p, s.size * a.k);
    s.nudge(p.x, 0.3 * a.face, 26);
    yield* a.play('settle');
    a.show('turn', 0.5);
    for (const end = s.t + secs; s.t < end && !s.leaving;) {
      // mostly it just sits; that is the gift
      yield* a.hold(lull(s, 3, 22));
      if (s.chance(0.5)) {
        if (at !== 5) yield* look(5);
        yield* a.play('blink');
        if (s.chance(0.3)) {
          yield* a.hold(0.3);
          yield* a.play('blink');
        }
        a.show('turn', 0.5);
      } else yield* look(s.pick([0, 2, 5, 8, 10].filter(v => v !== at)));
    }
    if (at !== 5) yield* look(5);
    yield* a.play('settle');
    yield* a.hold(0.5);
    s.nudge(p.x, -0.28 * a.face, 26);
    s.free(p);
  };
  const to = () => {
    const q = s.onPerch(p);
    return { ...q, y: q.y + s.size };
  };
  yield* flight(s, a, to, { speed: 40, from: false, each: flaps(true) });
  // Some nights it moves to another tree.
  const all = stay(s),
    first = s.chance(0.5) ? s.rand(0.3, 0.7) * all : all;
  yield* perched(first);
  const next = first < all && !s.leaving && s.perch({ high: true, not: p.key });
  if (next) {
    p = next;
    yield* flight(s, a, to, { speed: 36, each: flaps(true) });
    yield* perched(all - first);
  }
  const out = skyWay(s, a, a.x),
    row = flaps(false);
  yield* flight(s, a, () => out, {
    speed: 40,
    land: false,
    each: (u, left, dt) => {
      row(u, left, dt);
      if (out.hill) a.opacity = clamp(left / 2.2, 0, 1);
    },
  });
}

function* hummingbird(s) {
  const a = s.actor('hummingbird');
  a.pace = 0.8;
  let beat = 0,
    t = 0;
  const buzz = dt => {
    beat += dt * 7;
    a.show('hover', beat);
  };
  Object.assign(a, skyWay(s, a));
  a.face = a.x > s.W / 2 ? -1 : 1;
  const hill = a.v < 0;
  if (hill) a.opacity = 0;
  const dart = (at, o) => flight(s, a, at, { speed: s.rand(34, 48), ...o, each: (u, left, dt) => {
    t += dt;
    if (hill && a.opacity < 1) a.opacity = ease(min(1, t / 1.8));
    buzz(dt);
    o?.each?.(left);
  } });
  // Still in the air before a flower, but never quite: it comes into the sway and out of it again.
  const hover = function* (at, secs) {
    for (let u = 0; u < secs;) {
      const dt = yield;
      u += dt;
      buzz(dt);
      const q = at(),
        k = min(1, u / 0.5, (secs - u) / 0.5) * s.size * a.k;
      a.x = q.x + sin(u * 2.1) * 0.9 * k;
      a.y = q.y + sin(u * 2.9) * 1.2 * k;
      a.rot += (0 - a.rot) * min(1, dt * 5);
    }
  };
  for (const end = s.t + stay(s); s.t < end && !s.leaving;) {
    const p = s.perch();
    if (!p) break;
    if (s.chance(0.4)) {
      // from flower to flower
      const side = s.side(),
        sips = b => () => {
          const q = s.onPerch(p);
          return { x: q.x - side * (11 + b) * s.size * a.k, y: q.y + (3.5 - b * 0.25) * s.size * a.k, v: p.v };
        };
      yield* dart(sips(7));
      if (a.face !== side) a.bank(side);
      yield* hover(sips(7), s.rand(1.5, 4));
      for (let k = s.pick([1, 2, 3]); k > 0; k--) {
        for (const [b, secs] of [[0, s.rand(2, 5)], [6, s.rand(1.5, 4)]]) {
          const from = { x: a.x, y: a.y };
          for (let u = 0; u < 0.8;) {
            const dt = yield;
            u += dt;
            buzz(dt);
            const e = ease(min(1, u / 0.8)),
              q = sips(b)();
            a.x = from.x + (q.x - from.x) * e;
            a.y = from.y + (q.y - from.y) * e;
          }
          yield* hover(sips(b), secs);
        }
      }
    } else {
      // and long sits between
      yield* dart(() => s.onPerch(p));
      a.on = p;
      a.stick = () => sitOn(s, a, p);
      a.show('perch', 0, { over: 0.4 });
      yield* potter(s, a, s.rand(45, 120), [4, 18], {
        look: [3, held(s, a, 'perch', [1, 8])],
        about: [1.5, () => a.turn(-a.face, s.rand(0.5, 0.8))],
      });
    }
    s.free(p);
  }
  const out = skyWay(s, a, a.x);
  yield* dart(() => out, { land: false, each: left => { if (out.hill) a.opacity = clamp(left / 1.6, 0, 1); } });
}

function* fireflies(s) {
  const fl = Array.from({ length: s.pick([4, 5, 6]) }, () => {
    const v = s.depth(0.1),
      x = s.W * s.rand(0.08, 0.92);
    return { d: s.glow('var(--garden-firefly)', 17), v, x, up: s.rand(0.35, 0.85), a: s.rand(0, 9), t: s.rand(-6, 0), len: 1 };
  });
  for (let t = stay(s), end = 0; end < 4;) {
    const dt = yield;
    t -= dt;
    if (t < 0 || s.leaving) end += dt;
    for (const f of fl) {
      const { y, k } = s.at(f.v, f.x);
      f.a += dt * s.rand(-1.6, 1.6);
      f.t += dt;
      const lit = f.t > 0 ? clamp(min(f.t / 0.45, (f.len - f.t) / 0.9), 0, 1) : 0;
      f.x = clamp(f.x + (cos(f.a) * 6 + s.wind(f.x) * 10) * s.size * k * dt, 8, s.W - 8);
      f.v = clamp(f.v + sin(f.a * 0.6) * 0.04 * dt, s.land.far, s.land.near);
      f.up = clamp(f.up + ((sin(f.a * 0.7) * 4 - lit * 7) * s.size * dt) / max(20, y - s.skyline), 0.12, 0.95); // rises as it glows: the J that real ones draw
      if (f.t > f.len) {
        f.len = s.rand(1.6, 2.8);
        f.t = -lull(s, 1.5, 9);
        f.up += 0.05;
      }
      Object.assign(f.d, { x: f.x, y: s.air(f.up, f.x, f.v), k: k, opacity: ease(lit) * 0.95 * max(0, 1 - end / 3.5) });
    }
  }
}

/* Low over the grass, never across the sky: nothing moves in the top of the scene. It
   comes down, stands a while in the meadow, and goes on. */
function* sleigh(s) {
  const dir = s.side(),
    lead = Array.from({ length: 3 }, () => s.actor('reindeer', { size: 0.52 })),
    sl = s.actor('sleigh', { size: 0.8 }),
    reins = lead.map(() => s.line('var(--garden-rein)', 1)),
    dust = Array.from({ length: 9 }, () => ({ d: s.glow('var(--garden-gold)', 5, true), t: 9 })),
    gap = 22 * s.size,
    long = gap * 3 + 30 * s.size,
    height = s.rand(5, 11) * s.size,
    wave = s.rand(0.008, 0.016) / s.size,
    v = s.land.near - s.rand(0, 0.1), // in front of every plant: nobody may miss it
    mid = s.W * s.rand(0.4, 0.62) + long * 0.4, // where its first reindeer comes to stand
    last = s.W + long + 60 * s.size,
    nods = lead.map(() => ({ wait: s.rand(4, 25), run: null }));
  for (const [i, a] of [...lead, sl].entries()) {
    a.v = v + i * 0.0005;
    a.face = dir;
    a.pace = 0.65;
    a.rot = 0;
  }
  let next = 0;
  // d: how far the first one has come; up: how far off the ground, 0..1; go: how fast its legs run, 0..1
  const drive = (d, up, dt, legs) => {
    const place = (a, back, amp, ph) => {
      const x = d - 20 * s.size - back;
      a.x = dir > 0 ? x : s.W - x;
      a.lift = up * (height + sin(x * wave) * 3 * s.size + sin(s.t * 2.2 - ph) * amp * s.size);
    };
    lead.forEach((a, i) => {
      place(a, i * gap, 1.3, i * 0.9);
      if (legs) a.show('fly', legs - i * 0.17, { loop: true, over: 0.5 });
    });
    place(sl, 3 * gap + 6 * s.size, 0.8, 3.1);
    sl.show('ride', 0);
    reins.forEach((r, i) => {
      const f = lead[i],
        b = i < 2 ? lead[i + 1] : sl,
        h = 8.5 * s.size;
      r.from = [b.x + dir * (i < 2 ? 3 : 11) * s.size, b.at - h];
      r.to = [f.x - dir * s.size, f.at - h];
      r.opacity = 0.7 * min(f.shown ?? 1, b.shown ?? 1);
    });
    if ((next -= dt) < 0 && up > 0.05) {
      next = 0.22;
      const g = dust.find(q => q.t > 2.2);
      if (g) {
        g.t = 0;
        g.x = sl.x - dir * 14 * s.size;
        g.y = sl.at + s.rand(-4, 0) * s.size;
      }
    }
    for (const g of dust) {
      g.t += dt;
      Object.assign(g.d, { x: g.x ?? -99, y: (g.y ?? 0) + g.t * g.t * 2, opacity: g.t < 2.2 ? (1 - g.t / 2.2) * 0.8 : 0 });
    }
  };
  let legs = 1;
  const fly = function* (d0, d1, land) {
    const { secs, up, down } = timing(d1 - d0, s.rand(21, 26) * s.size, land ? 0 : 5, land ? 6 : 0);
    let was = 0;
    for (let t = 0; t < secs;) {
      const dt = yield;
      t += dt;
      const k = min(1, t / secs),
        u = coast(k, up, down),
        off = land ? (1 - k) * secs : t; // seconds from the ground
      legs += (min(1.25, (((u - was) * (d1 - d0)) / s.size / 24 / max(0.001, dt)) + 0.15)) * dt;
      was = u;
      drive(d0 + (d1 - d0) * u, ease(clamp((off - 0.8) / 4.5, 0, 1)), dt, legs);
    }
  };
  yield* fly(0, mid, true);
  lead.forEach(a => a.show('halt', 1, { over: 0.7 }));
  for (let t = s.rand(260, 400); t > 0 && !s.leaving;) {
    const dt = yield;
    t -= dt;
    drive(mid, 0, dt);
    // each of them looks about or grazes, in its own time
    lead.forEach((a, i) => {
      const n = nods[i];
      if (n.run) {
        if (n.run.next(dt).done) Object.assign(n, { run: null, wait: lull(s, 5, 40) });
      } else if ((n.wait -= dt) < 0) {
        n.run = held(s, a, s.pick(['look', 'lower']), [2, 14])();
        n.run.next();
      }
    });
  }
  for (const [i, n] of nods.entries()) {
    while (n.run && !n.run.next(yield* one()).done) drive(mid, 0, 0.016);
    lead[i].show('halt', 1);
  }
  yield* fly(mid, last, false);
}
function* one() {
  return yield;
}

// ── on a plot of the Garden page: a butterfly or two (maintainer, 2026-12-25),
// a moth after dark. Two entries, so both butterflies can be there at once.
export const PLOT_VISITORS = [
  ...['amber', 'violet'].map(tint => ({
    id: `butterfly-${tint}`, name: 'Butterfly', lives: 'perch', when: ['day'], seasons: WARM, perHour: 6,
    art: [`butterfly-${tint}`], act: s => butterfly(s, `butterfly-${tint}`),
  })),
  { id: 'moth', name: 'Moth', lives: 'perch', when: ['dusk', 'night'], perHour: 6, art: ['moth'], act: s => butterfly(s, 'moth') },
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
    perHour: 4,
    art: ['butterfly-amber', 'butterfly-violet'],
    act: s => butterfly(s, s.pick(['butterfly-amber', 'butterfly-violet'])),
  },
  {
    id: 'robin',
    name: 'Robin',
    lives: 'ground',
    when: ['dawn', 'day', 'dusk'],
    perHour: 2.6,
    art: ['robin'],
    act: birds('robin'),
  },
  {
    id: 'bluebird',
    name: 'Bluebird',
    lives: 'ground',
    when: ['dawn', 'day', 'dusk'],
    perHour: 2.2,
    art: ['bluebird'],
    act: birds('bluebird'),
  },
  {
    id: 'squirrel',
    name: 'Squirrel',
    lives: 'ground',
    when: ['day', 'dusk'],
    perHour: 2,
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
    perHour: 4,
    art: [],
    act: fireflies,
  },
  {
    id: 'moth',
    name: 'Moth',
    lives: 'perch',
    when: ['dusk', 'night'],
    perHour: 3,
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
