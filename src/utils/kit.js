// =============================================================
// kit.js — the "fabrication yard": small tools that make steel parts.
//
// Real steel has thickness, small bevels on every edge, stiffeners, rails
// and weld seams. Those little edges catch the light, and that is what the
// eye reads as "real". So every plate here is a solid with bevels, not a
// flat picture.
//
// A Kit collects parts by material and joins them into ONE mesh per
// material at the end (fast to draw). Axes for the ship:
// x starboard, y up, z aft (the bow is towards -z), metres.
//   k.at(position, facing, fn)   build something on a wall: inside fn,
//                                x = along the wall, y = up, z = out of it
// =============================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// Polygon tools: points [x, z], counted clockwise seen from above
export function offsetPolygon(pts, d) {                         // d > 0 = bigger
  const n = pts.length, area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = Math.sign(area) || 1;
  const line = pts.map((p, i) => { const q = pts[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), nx = (dz / l) * sg, nz = (-dx / l) * sg; return { x: p[0] + nx * d, z: p[1] + nz * d, dx, dz }; });
  return pts.map((_, i) => { const a = line[(i + n - 1) % n], b = line[i], c = a.dx * b.dz - a.dz * b.dx; if (Math.abs(c) < 1e-6) return [b.x, b.z]; const t = ((b.x - a.x) * b.dz - (b.z - a.z) * b.dx) / c; return [a.x + a.dx * t, a.z + a.dz * t]; });
}

export class Kit {
  // far = true: for things never seen from close by (the rig). Thin bars get fewer sides, small plates no bevels.
  constructor({ far = false } = {}) { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; this.far = far; }
  get m() { return this.stack[this.stack.length - 1]; }
  add(mat, g) {
    g = g.index ? g.toNonIndexed() : g;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(this.m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g); return this;
  }
  with(matrix, fn) { this.stack.push(new THREE.Matrix4().multiplyMatrices(this.m, matrix)); fn(this); this.stack.pop(); return this; }
  move(x, y, z, fn, ry = 0) { return this.with(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), fn); }
  at(p, normal, fn, up = UP) {                                  // local frame on a surface: z = normal, y as close to "up" as possible
    const z = normal.clone().normalize(), x = new THREE.Vector3().crossVectors(up, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
    return this.with(new THREE.Matrix4().makeBasis(x, y, z).setPosition(p), fn);
  }
  mirror(fn) { for (const s of [1, -1]) fn(s); return this; }

  // ---------- Solids ----------
  box(mat, w, h, d, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, b } = {}) {       // b = bevel size, m
    b = b ?? Math.min(0.03, w * 0.12, h * 0.12, d * 0.12); if (this.far && Math.min(w, h, d) < 1.5) b = 0;
    const g = b > 0.002 ? bevelBox(w, h, d, b) : new THREE.BoxGeometry(w, h, d);
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')));
    g.translate(x, y, z); return this.add(mat, g);
  }
  cyl(mat, a, b, r0, r1 = r0, seg = 10, open = false) {                                  // from point a to point b
    const d = new THREE.Vector3().subVectors(b, a), L = d.length(); if (L < 1e-5) return this;
    if (this.far) { const r = Math.max(r0, r1); seg = Math.min(seg, r < 0.05 ? 3 : r < 0.12 ? 4 : r < 0.25 ? 6 : r < 0.6 ? 10 : 24); open = open || r < 0.12; }
    const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, open);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).setPosition(V((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)));
    return this.add(mat, g);
  }
  beam(mat, a, b, w, d, n, bev) {                                 // square bar from a to b; n = the direction its d side faces
    const y = b.clone().sub(a), L = y.length(); y.normalize(); const z = n.clone().addScaledVector(y, -n.dot(y)).normalize(), x = new THREE.Vector3().crossVectors(y, z);
    return this.with(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a.clone().lerp(b, 0.5)), () => this.box(mat, w, L, d, 0, 0, 0, { b: bev }));
  }
  pipe(mat, pts, r, seg = 8, { closed = false, smooth = true, div } = {}) {
    if (!smooth) { for (let i = 0; i < pts.length - 1; i++) { this.cyl(mat, pts[i], pts[i + 1], r, r, seg); if (i) this.ball(mat, pts[i], r, seg); } return this; }
    return this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), div || pts.length * 5, r, seg, closed));
  }
  ball(mat, p, r, seg = 10) {
    if (this.far) { if (r < 0.06) return this; seg = 6; }
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)); g.translate(p.x, p.y, p.z); return this.add(mat, g); }
  lathe(mat, prof, x = 0, y = 0, z = 0, seg = 24, { rx = 0, rz = 0 } = {}) {               // prof = [[radius, height], ...]
    const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))); g.translate(x, y, z); return this.add(mat, g);
  }
  // Flat four-cornered plate (corners in order, seen from its good side, counter-clockwise), t = thickness behind it
  plate(mat, a, b, c, d, t = 0.04) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize().multiplyScalar(-t), A = [a, b, c, d], B = A.map((p) => p.clone().add(n)), P = [], UVs = [];
    const quad = (p, q, r, s) => { for (const v of [p, q, r, p, r, s]) P.push(v.x, v.y, v.z); UVs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
    quad(...A); if (t > 0) { quad(B[3], B[2], B[1], B[0]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(A[j], A[i], B[i], B[j]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UVs, 2)); g.computeVertexNormals(); return this.add(mat, g);
  }
  // Skin between rings of points (all rings the same length). smooth = rounded shading
  loft(mat, rings, { closed = false, smooth = true, flip = false, uv } = {}) {
    const n = rings[0].length, P = [], U = [], I = []; rings.forEach((r) => r.forEach((p) => { P.push(p.x, p.y, p.z); const q = uv ? uv(p) : [0, 0]; U.push(q[0], q[1]); }));
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const a = i * n + j, b = i * n + ((j + 1) % n), c = a + n, d = b + n; if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); if (!smooth) g = g.toNonIndexed(); g.computeVertexNormals(); return this.add(mat, g);
  }
  // Loft from Vector3 rings where the mesh runs over the ship from port to starboard etc. Use `both` for thin sheets seen from two sides
  sheet(mat, rings, o = {}) { this.loft(mat, rings, o); return this.loft(mat, rings, { ...o, flip: !o.flip }); }
  // Horizontal deck plate with a polygon outline [x, z]; top surface at y, thickness t
  deck(mat, poly, y, t = 0.08, edge = mat) {
    const tri = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []), P = [], P2 = [];
    for (const f of tri) { let [a, b, c] = f.map((i) => poly[i]); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) [b, c] = [c, b]; for (const q of [a, b, c]) P.push(q[0], y, q[1]); for (const q of [a, c, b]) P2.push(q[0], y - t, q[1]); }
    for (const [arr, m] of [[P, mat], [P2, edge]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); this.add(m, g); }
    if (t > 0.01) this.wall(edge, poly, y - t, poly, y); return this;
  }
  // Wall strip round a polygon, from polygon A at height ya to polygon B at height yb (good side outwards)
  wall(mat, A, ya, B, yb, { skip = [], inside = false } = {}) {
    const n = A.length, area = A.reduce((s, p, i) => { const q = A[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), P = [];
    for (let i = 0; i < n; i++) { if (skip.includes(i)) continue; const j = (i + 1) % n, a = [A[i][0], ya, A[i][1]], b = [A[j][0], ya, A[j][1]], c = [B[j][0], yb, B[j][1]], d = [B[i][0], yb, B[i][1]]; const q = (area > 0) !== inside ? [a, d, c, a, c, b] : [a, b, c, a, c, d]; q.forEach((p) => P.push(...p)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return this.add(mat, g);
  }

  // ---------- Fittings ----------
  // Guard rail along points on deck level: stanchions, top rail and two lower bars, kick plate if wanted
  rail(mat, pts, { h = 1.05, step = 1.4, bars = 2, closed = false, r = 0.021, kick = null } = {}) {
    const P = closed ? [...pts, pts[0]] : pts, y = (p, q) => V(p.x, p.y + q, p.z);
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = a.distanceTo(b), n = Math.max(1, Math.round(L / step));
      this.cyl(mat, y(a, h), y(b, h), r * 1.15, r * 1.15, 8);
      for (let k = 1; k <= bars; k++) this.cyl(mat, y(a, (h * k) / (bars + 1)), y(b, (h * k) / (bars + 1)), r * 0.72, r * 0.72, 6);
      for (let k = i === 0 && !closed ? 0 : 1; k <= n; k++) { const p = a.clone().lerp(b, k / n); this.cyl(mat, p, y(p, h), r, r, 6); if (!this.far) this.box(mat, 0.09, 0.012, 0.09, p.x, p.y + 0.006, p.z, { b: 0 }); }
      this.ball(mat, y(b, h), r * 1.2, 6);
      if (kick) { const d = b.clone().sub(a).normalize(), nrm = V(d.z, 0, -d.x); this.at(a.clone().lerp(b, 0.5).add(V(0, 0.06, 0)), nrm, () => this.box(kick, L, 0.12, 0.008, 0, 0, 0, { b: 0 })); }
    }
    return this;
  }
  ladder(mat, a, b, out, w = 0.42, cage = false) {                // vertical or sloped rung ladder, out = direction away from the wall
    const d = b.clone().sub(a), L = d.length(), side = new THREE.Vector3().crossVectors(d.clone().normalize(), out).normalize().multiplyScalar(w / 2);
    for (const s of [1, -1]) this.cyl(mat, a.clone().addScaledVector(side, s), b.clone().addScaledVector(side, s), 0.026, 0.026, 6);
    const n = Math.floor(L / 0.3); for (let i = 1; i < n; i++) { const p = a.clone().addScaledVector(d, i / n); this.cyl(mat, p.clone().add(side), p.clone().sub(side), 0.014, 0.014, 6); }
    if (cage) { const S = side.clone().normalize(), O = out.clone().normalize(), ring = (p) => [-90, -60, -30, 0, 30, 60, 90].map((q) => { const A = (q * Math.PI) / 180; return p.clone().addScaledVector(S, Math.sin(A) * 0.36).addScaledVector(O, 0.06 + Math.cos(A) * 0.66); }); const lo = 2.2 / L, m = Math.max(2, Math.round((L - 2.2) / 0.9)); let prev; for (let i = 0; i <= m; i++) { const r = ring(a.clone().addScaledVector(d, lo + ((1 - lo) * i) / m)); this.pipe(mat, r, 0.015, 5, { smooth: false }); if (prev) for (const q of [0, 2, 4, 6]) this.cyl(mat, prev[q], r[q], 0.012, 0.012, 5); prev = r; } }
    return this;
  }
  stairs(mat, rail, a, b, w = 0.8, side) {                          // straight flight from a (foot) to b (top); side = unit vector across
    const run = V(b.x - a.x, 0, b.z - a.z), n = Math.max(3, Math.round((b.y - a.y) / 0.21)), dir = run.clone().normalize(), ry = Math.atan2(dir.x, dir.z);
    for (const s of [0.5, -0.5]) { const o = side.clone().multiplyScalar(w * s), p = a.clone().add(o), q = b.clone().add(o), L = p.distanceTo(q); this.with(new THREE.Matrix4().compose(p.clone().lerp(q, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), q.clone().sub(p).normalize()), V(1, 1, 1)), () => this.box(mat, 0.05, 0.2, L, 0, 0, 0, { b: 0.008 })); const H = V(0, 0.95, 0); this.cyl(rail, p.clone().add(H), q.clone().add(H), 0.022, 0.022, 8); this.cyl(rail, p.clone().add(V(0, 0.5, 0)), q.clone().add(V(0, 0.5, 0)), 0.014, 0.014, 6); for (let i = 0; i <= 4; i++) { const t = p.clone().lerp(q, i / 4); this.cyl(rail, t, t.clone().add(H), 0.018, 0.018, 6); } }
    for (let i = 1; i <= n; i++) { const p = a.clone().lerp(b, (i - 0.5) / n); this.box(mat, w - 0.05, 0.03, 0.24, p.x, a.y + ((b.y - a.y) * i) / n - 0.015, p.z, { ry, b: 0.005 }); }
    return this;
  }
  // Framed window in the local wall frame: w x h, at x, y
  window(M, w, h, x = 0, y = 0, { r = 0.09, deep = 0.05 } = {}) {
    if (this.far) { this.box(M.frame, w + 0.24, h + 0.24, deep, x, y, deep / 2); this.box(M.pane, w, h, 0.03, x, y, deep + 0.005); this.box(M.frame, w + 0.3, 0.04, 0.14, x, y + h / 2 + 0.16, deep + 0.05); return this; }
    const ring = (W, H, R) => { const s = new THREE.Shape(), a = W / 2, b = H / 2; s.moveTo(-a + R, -b); s.lineTo(a - R, -b); s.quadraticCurveTo(a, -b, a, -b + R); s.lineTo(a, b - R); s.quadraticCurveTo(a, b, a - R, b); s.lineTo(-a + R, b); s.quadraticCurveTo(-a, b, -a, b - R); s.lineTo(-a, -b + R); s.quadraticCurveTo(-a, -b, -a + R, -b); return s; };
    const f = ring(w + 0.12, h + 0.12, r + 0.05); f.holes.push(ring(w, h, r)); const g = new THREE.ExtrudeGeometry(f, { depth: deep, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 4 }); g.translate(x, y, 0); this.add(M.frame, g);
    const p = new THREE.ShapeGeometry(ring(w, h, r), 4); p.translate(x, y, 0.012); this.add(M.pane, p);
    for (const [bx, by] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0]]) this.cyl(M.steel, V(x + bx * (w / 2 + 0.035), y + by * h * 0.32, deep), V(x + bx * (w / 2 + 0.035), y + by * h * 0.32, deep + 0.018), 0.014, 0.014, 6);
    if (h > 0.45) this.box(M.frame, w + 0.24, 0.02, 0.09, x, y + h / 2 + 0.11, 0.05, { rx: 0.25, b: 0.004 });       // rain gutter ("eyebrow")
    return this;
  }
  // Weathertight steel door in the local wall frame, foot at y = 0
  door(M, x = 0, { w = 0.8, h = 1.85, sill = 0.35, colour = M.white, glass = true } = {}) {
    if (this.far) { this.box(M.frame, w + 0.2, h + 0.2, 0.06, x, sill + h / 2, 0.03); this.box(colour, w, h, 0.07, x, sill + h / 2, 0.07); this.box(M.steel, 0.05, 0.3, 0.12, x + w * 0.3, sill + h * 0.5, 0.12); this.box(M.lampOff, 0.34, 0.09, 0.1, x, sill + h + 0.3, 0.06); return this; }
    const y = sill + h / 2; this.box(M.frame, w + 0.2, h + 0.2, 0.06, x, y, 0.03, { b: 0.02 }); this.box(colour, w, h, 0.07, x, y, 0.07, { b: 0.02 }); this.box(colour, w * 0.72, h * 0.3, 0.02, x, y - h * 0.25, 0.108, { b: 0.008 });
    if (glass) { this.cyl(M.frame, V(x, y + h * 0.22, 0.1), V(x, y + h * 0.22, 0.13), 0.17, 0.17, 20); this.cyl(M.pane, V(x, y + h * 0.22, 0.1), V(x, y + h * 0.22, 0.134), 0.135, 0.135, 20); }
    for (const s of [-1, 1]) for (const q of [-0.36, 0, 0.36]) { this.cyl(M.steel, V(x + s * (w / 2 + 0.02), y + q * h, 0.06), V(x + s * (w / 2 + 0.02), y + q * h, 0.15), 0.018, 0.018, 6); this.box(M.steel, 0.13, 0.03, 0.02, x + s * (w / 2 - 0.02), y + q * h, 0.145, { rz: s * 0.5, b: 0.004 }); }
    this.pipe(M.steel, [V(x + w * 0.3, y - 0.12, 0.1), V(x + w * 0.3, y - 0.1, 0.17), V(x + w * 0.3, y + 0.1, 0.17), V(x + w * 0.3, y + 0.12, 0.1)], 0.012, 6); this.box(M.lampOff, 0.34, 0.09, 0.1, x, sill + h + 0.3, 0.06, { b: 0.02 }); return this;
  }
  bulkheadLamp(M, x, y) { this.box(M.frame, 0.52, 0.12, 0.07, x, y, 0.035); this.box(M.lampOff, 0.46, 0.08, 0.05, x, y, 0.085, { b: 0.02 }); return this; }
  lifebuoy(M, x, y) { const g = new THREE.TorusGeometry(0.29, 0.07, this.far ? 5 : 10, this.far ? 14 : 28); g.translate(x, y, 0.1); this.add(M.orange, g); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.785; this.box(M.white, 0.11, 0.16, 0.155, x + Math.cos(a) * 0.29, y + Math.sin(a) * 0.29, 0.1, { rz: a, b: 0.02 }); } this.box(M.frame, 0.1, 0.76, 0.04, x, y, 0.02); return this; }
  extinguisher(M, x, y) { this.box(M.red, 0.42, 0.72, 0.22, x, y, 0.11, { b: 0.03 }); this.box(M.white, 0.2, 0.2, 0.01, x, y + 0.14, 0.225, { b: 0 }); return this; }
  floodlight(M, p, dir, s = 1) { this.at(p, dir, () => { this.box(M.black, 0.42 * s, 0.32 * s, 0.14 * s, 0, 0, 0); this.box(M.lampOff, 0.36 * s, 0.26 * s, 0.02, 0, 0, 0.075 * s, { b: 0.006 }); for (let i = -3; i <= 3; i++) this.box(M.black, 0.01, 0.28 * s, 0.06 * s, i * 0.05 * s, 0, -0.09 * s, { b: 0 }); this.pipe(M.steel, [V(0.24 * s, 0, 0), V(0.24 * s, -0.22 * s, 0), V(-0.24 * s, -0.22 * s, 0), V(-0.24 * s, 0, 0)], 0.014, 5, { smooth: false }); }); return this; }

  build(name) {
    const root = new THREE.Group(); root.name = name;
    for (const [mat, list] of this.parts) { const mesh = new THREE.Mesh(mergeGeometries(list, false), mat); mesh.castShadow = mesh.receiveShadow = true; mesh.name = `${name}_${mat.name || 'part'}`; root.add(mesh); }
    return root;
  }
}

// Box with bevelled edges: 6 faces, 12 edge strips, 8 corner triangles
function bevelBox(w, h, d, b) {
  const X = w / 2, Y = h / 2, Z = d / 2, P = [], N = []; const s3 = Math.SQRT1_2;
  const tri = (a, c, e, n) => { const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], k = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]; for (const p of k >= 0 ? [a, c, e] : [a, e, c]) { P.push(...p); N.push(...n); } };
  const quad = (a, c, e, f, n) => { tri(a, c, e, n); tri(a, e, f, n); };
  for (const s of [1, -1]) {
    quad([s * X, -Y + b, -Z + b], [s * X, Y - b, -Z + b], [s * X, Y - b, Z - b], [s * X, -Y + b, Z - b], [s, 0, 0]);
    quad([-X + b, s * Y, -Z + b], [X - b, s * Y, -Z + b], [X - b, s * Y, Z - b], [-X + b, s * Y, Z - b], [0, s, 0]);
    quad([-X + b, -Y + b, s * Z], [X - b, -Y + b, s * Z], [X - b, Y - b, s * Z], [-X + b, Y - b, s * Z], [0, 0, s]);
    for (const t of [1, -1]) {
      quad([s * X, t * (Y - b), -Z + b], [s * X, t * (Y - b), Z - b], [s * (X - b), t * Y, Z - b], [s * (X - b), t * Y, -Z + b], [s * s3, t * s3, 0]);
      quad([s * X, -Y + b, t * (Z - b)], [s * X, Y - b, t * (Z - b)], [s * (X - b), Y - b, t * Z], [s * (X - b), -Y + b, t * Z], [s * s3, 0, t * s3]);
      quad([-X + b, s * Y, t * (Z - b)], [X - b, s * Y, t * (Z - b)], [X - b, s * (Y - b), t * Z], [-X + b, s * (Y - b), t * Z], [0, s * s3, t * s3]);
      for (const q of [1, -1]) tri([s * X, t * (Y - b), q * (Z - b)], [s * (X - b), t * Y, q * (Z - b)], [s * (X - b), t * (Y - b), q * Z], [s * 0.577, t * 0.577, q * 0.577]);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}

// ---------- One set of paints for the whole ship ----------
export function shipPaints() {
  const S = (name, color, roughness, metalness = 0, more = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more }); m.name = name; return m; };
  return {
    shade: S('shade', 0x0c0d0e, 0.95), red: S('hullRed', 0x9c2a1e, 0.45, 0.05), white: S('white', 0xe9ebe8, 0.42, 0.02), frame: S('frame', 0xd9dcda, 0.45, 0.05), black: S('mastBlack', 0x23262a, 0.5, 0.15), steel: S('steel', 0x8d9498, 0.4, 0.75), dark: S('darkSteel', 0x3a3f45, 0.55, 0.5),
    cream: S('cream', 0xe2d9c3, 0.45, 0.05), green: S('deckGreen', 0x2f5f47, 0.75), grey: S('deckGrey', 0x7d8583, 0.8), blueGrey: S('foredeck', 0x8fa0a6, 0.72), yellow: S('yellow', 0xdba514, 0.45), orange: S('orange', 0xd9480f, 0.5), blue: S('radarBlue', 0x1b57b5, 0.35), dome: S('dome', 0xeef0ee, 0.28),
    rubber: S('rubber', 0x1b1d1f, 0.88), brass: S('brass', 0xb08d3e, 0.35, 0.9), wire: S('wire', 0x2a2c2e, 0.6, 0.5), chrome: S('chrome', 0xd5dce3, 0.16, 0.94),
    pane: S('accWindowGlass', 0x10181c, 0.05, 0.2), glassOut: S('windowGlass', 0x101c20, 0.03, 0.1, { transparent: true, opacity: 0.8, depthWrite: false }), glassIn: S('windowGlassIn', 0xcfe3e0, 0.03, 0, { transparent: true, opacity: 0.06, depthWrite: false }),
    lampOff: S('lampLens', 0xf4f1e2, 0.25), redLens: S('redLens', 0xb3140f, 0.2, 0, { emissive: 0x500300, emissiveIntensity: 0.4 }), greenLens: S('greenLens', 0x0d8a3c, 0.2, 0, { emissive: 0x003a12, emissiveIntensity: 0.4 }),
  };
}

// Text on a small sign, as a material (used for nameboards and notices)
export function signMaterial(text, { bg = '#f4f5f2', fg = '#111', w = 1024, h = 128, size = 92, border = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); if (border) { g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); }
  g.fillStyle = fg; g.font = `600 ${size}px "Segoe UI", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; text.split('\n').forEach((t, i, a) => g.fillText(t, w / 2, h / 2 + (i - (a.length - 1) / 2) * size * 1.15 + size * 0.05));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }); m.name = 'sign'; return m;
}
