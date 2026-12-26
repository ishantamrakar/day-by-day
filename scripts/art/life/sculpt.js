/* Sculpting for the creatures. Bodies are smooth unions of round cones and
   ellipsoids (signed distances), meshed with surface nets and pushed onto the true
   surface: one soft form with no seams, where joined spheres look like a toy kit.
   Wings are thin closed glass sheets. */
import * as THREE from 'three';
export const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const C = h => new THREE.Color(h);

/** round cone from a to b. o: k (blend), b2 (end colour) */
export const rc = (a, b, ra, rb, color, o = {}) => ({ t: 0, a, b, ra, rb, c: C(color), c2: C(o.c2 || color), k: o.k ?? .08 });
/** ellipsoid; basis = [X, Y, Z] unit vectors */
export const ell = (p, r, color, o = {}) => ({ t: 1, a: p, r, c: C(color), c2: C(color), k: o.k ?? .08, B: o.basis || [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)] });

/** a local frame (a head on a neck): at(x,y,z) → world */
export function frame(pos, { yaw = 0, pitch = 0, roll = 0, s = 1 } = {}) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, yaw, pitch, 'YZX'));
  const basis = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)].map(v => v.applyQuaternion(q));
  return { at: (x, y, z = 0) => V(x * s, y * s, z * s).applyQuaternion(q).add(pos), basis, s };
}
export const lerp = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : Object.fromEntries(Object.keys(a).map(k => [k, lerp(a[k], b[k], t)])));

function dist(q, x, y, z, out) {
  const a = q.a; let px = x - a.x, py = y - a.y, pz = z - a.z;
  if (q.t === 0) {
    const bx = q.b.x - a.x, by = q.b.y - a.y, bz = q.b.z - a.z, L = bx * bx + by * by + bz * bz || 1e-9;
    let h = (px * bx + py * by + pz * bz) / L; h = h < 0 ? 0 : h > 1 ? 1 : h; out.h = h;
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (q.ra + (q.rb - q.ra) * h);
  }
  const [X, Y, Z] = q.B, r = q.r;
  const u = px * X.x + py * X.y + pz * X.z, v = px * Y.x + py * Y.y + pz * Y.z, w = px * Z.x + py * Z.y + pz * Z.z;
  const k0 = Math.hypot(u / r[0], v / r[1], w / r[2]), k1 = Math.hypot(u / r[0] ** 2, v / r[1] ** 2, w / r[2] ** 2); out.h = 0;
  return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
}
const tmp = { h: 0 };
function field(P, x, y, z) {
  let d = 1e3;
  for (const q of P) { const e = dist(q, x, y, z, tmp), k = q.k, h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; }
  return d;
}
export function sculpt(P, cell = .03) {
  const lo = V(1e3, 1e3, 1e3), hi = V(-1e3, -1e3, -1e3);
  for (const q of P) for (const [p, r] of q.t ? [[q.a, Math.max(...q.r)]] : [[q.a, q.ra], [q.b, q.rb]]) { lo.min(V(p.x - r, p.y - r, p.z - r)); hi.max(V(p.x + r, p.y + r, p.z + r)); }
  lo.addScalar(-cell * 3); hi.addScalar(cell * 3);
  const n = ['x', 'y', 'z'].map(k => Math.ceil((hi[k] - lo[k]) / cell) + 1), [nx, ny, nz] = n;
  const F = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k), S = 6;
  for (let K = 0; K < nz; K += S) for (let J = 0; J < ny; J += S) for (let I = 0; I < nx; I += S) {
    const c = field(P, lo.x + (I + S / 2) * cell, lo.y + (J + S / 2) * cell, lo.z + (K + S / 2) * cell), far = Math.abs(c) > cell * S * 1.6;
    for (let k = K; k < Math.min(nz, K + S); k++) for (let j = J; j < Math.min(ny, J + S); j++) for (let i = I; i < Math.min(nx, I + S); i++) F[id(i, j, k)] = far ? c : field(P, lo.x + i * cell, lo.y + j * cell, lo.z + k * cell);
  }
  const vid = new Int32Array(F.length).fill(-1), pos = [], nor = [], colr = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const e = cell * .35;
  const grad = (x, y, z) => V(field(P, x + e, y, z) - field(P, x - e, y, z), field(P, x, y + e, z) - field(P, x, y - e, z), field(P, x, y, z + e) - field(P, x, y, z - e)).multiplyScalar(1 / (2 * e));
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const f = []; let m = 0; for (let c = 0; c < 8; c++) { f[c] = F[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (f[c] < 0) m |= 1 << c; }
    if (!m || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, ct = 0;
    for (const [a, b] of E) if ((f[a] < 0) !== (f[b] < 0)) { const t = f[a] / (f[a] - f[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; ct++; }
    const p = V(lo.x + (i + sx / ct) * cell, lo.y + (j + sy / ct) * cell, lo.z + (k + sz / ct) * cell); let g;
    for (let q = 0; q < 2; q++) { g = grad(p.x, p.y, p.z); p.addScaledVector(g, -THREE.MathUtils.clamp(field(P, p.x, p.y, p.z), -cell, cell) / Math.max(.2, g.lengthSq())); }
    g = grad(p.x, p.y, p.z).normalize();
    let W = 0, r = 0, gr = 0, b = 0; // markings melt into each other over ~2% of a unit
    let best = 1e3; const ds = P.map(q => { const d = dist(q, p.x, p.y, p.z, tmp); best = Math.min(best, d); return [d, tmp.h, q]; });
    for (const [d, h, q] of ds) { const w = Math.exp(-(d - best) / .022); W += w; r += w * (q.c.r + (q.c2.r - q.c.r) * h); gr += w * (q.c.g + (q.c2.g - q.c.g) * h); b += w * (q.c.b + (q.c2.b - q.c.b) * h); }
    vid[id(i, j, k)] = pos.length / 3; pos.push(p.x, p.y, p.z); nor.push(g.x, g.y, g.z); colr.push(r / W, gr / W, b / W);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, k)] < 0;
    if (s !== F[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s);
    if (s !== F[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s);
    if (s !== F[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(idx);
  return g;
}

/** A closed, thin, cambered sheet. s: 0 root → 1 tip. lead/trail(s): chord ends in x.
    ang(s): dihedral in radians, so wings can bend along their length. */
export function sheet({ span, lead, trail, ang, thick = .02, camber = .04, color, side = 1, root = V(0, 0, 0), N = 22, M = 10 }) {
  const pos = [], col = [], idx = [], row = 2 * (M + 1); let y = 0, z = 0;
  for (let i = 0; i <= N; i++) {
    const s = i / N; if (i) { const a = ang(s - .5 / N); y += Math.sin(a) * span / N; z += Math.cos(a) * span / N; }
    const a = ang(s);
    for (const f of [1, -1]) for (let j = 0; j <= M; j++) {
      const c = j / M, tip = Math.sqrt(1 - s ** 7 * .985), x = lead(s) + (trail(s) - lead(s)) * (.42 + (c - .42) * tip); // chord closes to a rounded tip
      const off = camber * Math.sin(Math.PI * c) * (1 - s * .5) + f * thick * Math.sqrt(Math.max(0, c * (1 - c))) * 2 * Math.sqrt(1 - s ** 4 * .98);
      pos.push(root.x + x, root.y + y + off * Math.cos(a), root.z + side * (z - off * Math.sin(a)));
      const q = C(color(s, c)); col.push(q.r, q.g, q.b);
    }
  }
  for (let i = 0; i < N; i++) for (let f = 0; f < 2; f++) for (let j = 0; j < M; j++) {
    const a = i * row + f * (M + 1) + j, b = a + row; (f === 0) === (side > 0) ? idx.push(a, a + 1, b, a + 1, b + 1, b) : idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function tube(points, r0, r1, seg = 24) {
  const cv = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(cv, seg, 1, 10, false), p = g.attributes.position;
  for (let i = 0; i <= seg; i++) { const c = cv.getPointAt(i / seg), r = r0 + (r1 - r0) * i / seg; for (let j = 0; j <= 10; j++) { const k = i * 11 + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); } }
  g.computeVertexNormals(); return g;
}
/** two-bone leg: hip, foot → the joint between; bend +1 forward, -1 back */
export function knee(h, f, l1, l2, bend) {
  const dx = f.x - h.x, dy = f.y - h.y, D = Math.min(Math.hypot(dx, dy), (l1 + l2) * .9995), a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), q = Math.sqrt(Math.max(0, l1 * l1 - a * a)), L = Math.hypot(dx, dy) || 1;
  return V(h.x + dx / L * a - dy / L * q * bend, h.y + dy / L * a + dx / L * q * bend, h.z + (f.z - h.z) * a / D);
}
