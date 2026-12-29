// UI: the garden during a focus session: only the area being worked on, low
// along the foot of the screen, with what's growing now in the middle, in its
// own small light.
//
// Small and quiet on purpose (maintainer, 2026-12-22): it's company, not
// something to watch. No sun, no sky and no creatures; it sways, and that's
// all. On phones it runs across the foot and the row of buttons stands on its
// ground (focus-phone.js).

import { currentGarden } from './garden-data.js';
import { showcase } from './showcase.js';
import { createScene, skyLight } from './scene.js';
import { createWind } from './wind.js';
import { stream as randomStream } from './rng.js';
import { loadFlora } from './tint.js';
import { currentPlace } from '../place.js';
import { isMobileLayout } from '../sidebar.js';

const FRAME_MS = 32;
const MOST = { phone: 6, desktop: 9 }; // the growing one included
const PHONE_H = 252, PHONE_GROUND = 152;
const HEAD = 56;                       // room above the plants for a tall one
const LEAST_H = 96;                    // a window with less room than this gets no garden
// Where they stand, biggest first: [across, back 0 … near 1]. The middle is
// kept for the one that's growing.
const SPOTS = {
  phone: [[.27, .6], [.82, .5], [.11, .4], [.7, .2], [.38, .8]],
  desktop: [[.35, .6], [.67, .5], [.27, .3], [.76, .3], [.42, .8], [.2, .5], [.6, .8], [.83, .6]],
};
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

function layoutFor({ W, ground, phone }) {
  const s = phone ? .74 : .9;
  const near = x => ground - 7 * s * Math.exp(-(((x / W - .5) / .2) ** 2)) + 18 * s * Math.abs(x / W - .5);
  const back = x => near(x) - 9 * s;
  const ease = t => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
  const spots = SPOTS[phone ? 'phone' : 'desktop'];
  return {
    arc: null, stream: null, openSky: null, shrink: 1, hero: true,
    place(rank, i, item) {
      if (item.sprout) return { x: W / 2, y: near(W / 2) + 2, k: phone ? .8 : 1, haze: 0 };
      const p = spots[i];
      if (!p) return null;
      const x = W * p[0];
      return { x, y: back(x) + p[1] * 7 * s, k: s * (.7 + .1 * p[1] + (item.z === 2 ? .12 : 0)), haze: .28 - .14 * p[1] };
    },
    layers: [
      { ground: back, fade: phone ? 90 : 40, tone: .25, grass: 0 },
      { ground: near, fade: phone ? 100 : 54, tone: .5, grass: .7, spread: (v, x) => ({ y: near(x) + (phone ? 0 : 5 * v), k: .8 }) },
    ],
    solid: x => ease(x / W / .3) * ease((1 - x / W) / .3),
  };
}

// screen: the running session's element. area: { id, color }.
// Stops by itself once `screen` leaves the page.
export function startFocusGarden(screen, area) {
  const host = document.createElement('div'), canvas = document.createElement('canvas'), words = document.createElement('p');
  host.className = 'garden-focus';
  host.setAttribute('aria-hidden', 'true');
  words.className = 'garden-focus-words';
  host.append(canvas, words);
  screen.prepend(host);

  const breeze = createWind({ rng: randomStream(Date.now()), width: () => canvas.clientWidth || 800 });
  let scene = null, raf = 0, last = 0, building = 0;

  async function build() {
    const mine = ++building, phone = isMobileLayout();
    const box = screen.getBoundingClientRect();
    let W = Math.min(phone ? box.width : 860, box.width), H = PHONE_H, ground = PHONE_GROUND;
    if (!phone) {
      let room = Math.max(124, Math.round(box.height * .15));
      // A short window: never up into the buttons, and between the side columns.
      const done = screen.querySelector('.focus-col-center > .focus-done-btn').getBoundingClientRect();
      const tools = screen.querySelector('.focus-col-right').lastElementChild.getBoundingClientRect();
      room = Math.min(room, Math.floor(box.bottom - done.bottom - 8));
      if (tools.bottom > box.bottom - room) W = Math.max(320, Math.min(W, 2 * (tools.left - box.width / 2) - 24));
      host.hidden = room < LEAST_H;
      if (host.hidden) { scene = null; return; }
      H = room + HEAD;
      ground = H - 34;
    } else host.hidden = false;

    const garden = currentGarden();
    const items = showcase(garden && garden.plots.find(p => p.areaId === area.id), MOST[phone ? 'phone' : 'desktop']);
    try {
      await loadFlora(items.map(i => i.key));
    } catch { /* offline before the art was cached: the ground alone */ }
    if (mine !== building || !screen.isConnected) return;
    const sky = skyLight(new Date(), currentPlace());
    scene = createScene({
      canvas, W, H, phone, dark: true, layout: layoutFor({ W, ground, phone }), areas: [{ color: area.color, items }],
      bg: getComputedStyle(document.documentElement).getPropertyValue('--night-rgb').split(',').map(Number),
      sky: { ...sky, dusk: .87 }, // lanterns and seeds always lit: this screen is always dark
      wind: (x, t) => (reduced.matches ? 0 : breeze.wind(x, t)),
    });
    // It has no species until it's grown; until then this is its name.
    words.textContent = items.some(i => i.sprout) ? 'a seedling' : '';
    canvas.dataset.plants = String(items.length); // for the tests: what's drawn
    scene.frame(performance.now() / 1000);
    play();
  }

  function play() {
    cancelAnimationFrame(raf);
    raf = screen.isConnected && !document.hidden && !reduced.matches ? requestAnimationFrame(loop) : 0;
  }
  function loop(ms) {
    if (!screen.isConnected) return;
    raf = requestAnimationFrame(loop);
    if (!scene || (ms - last < FRAME_MS && ms >= last)) return;
    last = ms;
    scene.frame(ms / 1000);
  }

  // Fires first when the screen is put on the page, last when it's taken off.
  const sized = new ResizeObserver(() => { if (screen.isConnected) build(); else stop(); });
  function stop() {
    sized.disconnect();
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', play);
    reduced.removeEventListener('change', play);
  }
  sized.observe(screen);
  document.addEventListener('visibilitychange', play);
  reduced.addEventListener('change', play);
}
