// UI: the Garden page's grass while the view moves. Its tufts were 5,700 of a
// frame's 6,200 drawImages. Tufts beside each other become one picture, a sod,
// and a view is a few hundred of those.
//
// A sod is two rows of grass, near enough one depth, so moving the camera only
// slides and scales it: it looks the same as its tufts one by one. Each has a
// canvas of its own: sharing a few large ones took Safari 13 ms a frame, not 1,
// and the maintainer's iPhone fell from 48 frames a second to 27 (2026-12-28).

const MOST_PX = 8e6;                  // all their pictures together, at most
const STEP = Math.log(1.35);          // drawn again when their size has changed this much
const PER_FRAME = 10;                 // …this many at a time
// Canvas px: grass taller than this is drawn tuft by tuft. Near sods are few
// tufts but nearly all the room: on a computer they pushed each other out and
// were all drawn again every frame (2026-12-28).
const TALL = 44;

// grass: scatter()'s tufts ({ x, z, h, row, cell }), furthest first.
// draw(g, tuft, place): one tuft, where place(tuft) says: { x, y, s }.
// → [{ x, z, h, ... }], furthest first, for drawSod.
export function makeSods(grass, { draw }) {
  const found = new Map();
  for (const o of grass) {
    const key = `${o.row},${o.cell}`;
    if (!found.has(key)) found.set(key, { tufts: [], row: o.row });
    found.get(key).tufts.push(o);
  }
  const sods = [...found.values()].map(({ tufts, row }) => {
    const tall = Math.max(...tufts.map(o => o.h));
    // A tuft leans outside its own place by a little over half its height.
    const left = Math.min(...tufts.map(o => o.x)) - tall * .7, right = Math.max(...tufts.map(o => o.x)) + tall * .7;
    return { tufts, row, z: tufts.reduce((a, o) => a + o.z, 0) / tufts.length, left, wide: right - left, tall, pic: null, used: 0 };
  }).sort((a, b) => b.z - a.z);

  let left = PER_FRAME, frame = 0, room = 0;
  // Over the limit: the ones longest out of sight go. false: all are in sight.
  function makeRoom(px) {
    if (room + px <= MOST_PX) return true;
    const old = sods.filter(s => s.pic && s.used < frame).sort((p, q) => p.used - q.used);
    for (const s of old) {
      room -= s.pic.canvas.width * s.pic.canvas.height;
      s.pic = null;
      if (room + px <= MOST_PX * .8) break;
    }
    return room + px <= MOST_PX;
  }
  function bake(sod, cam, level) {
    const res = Math.exp(level * STEP), s = cam.s(sod.z), y = cam.Y(sod.z);
    // How far its tufts stand above and below the row's middle, in trees.
    const off = sod.tufts.map(o => (cam.Y(o.z) - y) / s), up = sod.tall * 1.08 - Math.min(0, ...off), down = Math.max(0, ...off) + sod.tall * .05;
    const w = Math.ceil(sod.wide * res) + 2, h = Math.ceil((up + down) * res) + 2;
    if (sod.pic) { room -= sod.pic.canvas.width * sod.pic.canvas.height; sod.pic = null; }
    if (!makeRoom(w * h)) return false;
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = canvas.getContext('2d');
    room += w * h;
    sod.tufts.forEach((o, i) => draw(g, o, { x: 1 + (o.x - sod.left) * res, y: 1 + (up + off[i]) * res, s: cam.s(o.z) / s * res, shown: cam.s(o.z) }));
    sod.pic = { canvas, res, up, level };
    return true;
  }
  // ratio: canvas px per px.
  const levelOf = (sod, cam, ratio) => Math.round(Math.log(cam.s(sod.z) * ratio) / STEP);
  const single = (sod, cam, ratio) => sod.tall * cam.s(sod.z) * ratio > TALL;
  const isOn = (sod, cam, W, H) => {
    if (sod.z - cam.cz < .6) return false;
    const s = cam.s(sod.z), x = cam.X(sod.left, sod.z);
    return sod.tall * s >= 3 && x < W && x + sod.wide * s > 0 && cam.Y(sod.z) - sod.tall * 1.2 * s < H;
  };

  return {
    sods,
    // A new frame may draw a few again.
    next: () => { left = PER_FRAME; frame++; },
    draw(g, sod, cam, ratio, W, H) {
      if (!isOn(sod, cam, W, H)) return;
      const level = levelOf(sod, cam, ratio);
      const alone = () => sod.tufts.forEach(o => {
        const x = cam.X(o.x, o.z), s = cam.s(o.z);
        if (o.z - cam.cz > .6 && x > -40 && x < W + 40) draw(g, o, { x, y: cam.Y(o.z), s, shown: s, ratio });
      });
      if (single(sod, cam, ratio)) return alone();
      if (!sod.pic || (sod.pic.level !== level && left > 0)) { if (sod.pic) left--; if (!bake(sod, cam, level) && !sod.pic) return alone(); }
      const { canvas, res, up } = sod.pic, k = cam.s(sod.z) / res;
      sod.used = frame;
      g.drawImage(canvas, cam.X(sod.left, sod.z) - k, cam.Y(sod.z) - up * cam.s(sod.z) - k, canvas.width * k, canvas.height * k);
    },
    // At rest: gets a few ready for the next move, so its first frame isn't
    // slow. → whether any were left to do.
    ready(cam, ratio, W, H) {
      let n = 0;
      for (const sod of sods) {
        if (!isOn(sod, cam, W, H) || single(sod, cam, ratio)) continue;
        const level = levelOf(sod, cam, ratio);
        if (sod.pic && sod.pic.level === level) continue;
        if (n++ >= PER_FRAME) return true;
        if (!bake(sod, cam, level)) return false;
      }
      return n > 0;
    },
    room: () => room,
  };
}
