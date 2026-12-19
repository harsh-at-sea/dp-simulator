// =============================================================
// parts.js — shared building blocks for the superstructure and
// deck equipment: materials, and "batches" that turn hundreds of
// small repeated parts into ONE InstancedMesh each (fast).
//
// Everything is in SHIP AXES: x forward, y starboard, z DOWN.
// A height above the waterline h is written z = -h.
// =============================================================

import * as THREE from 'three';

// Dirt streaks for white paint (Level 12 polish): rain washes soot and rust
// down the accommodation walls, darker near the top edge of each panel.
// The canvas top is the top of the wall. superstructure.js sets the repeat.
let GRIME = null;
export function grimeTexture() {
  if (GRIME) return GRIME;
  const S = 256, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {                       // streaks hanging from the top edge
    const x = rand() * S, len = 30 + rand() * 150, w = 2 + rand() * 6;
    const gr = g.createLinearGradient(0, 0, 0, len);
    const rust = rand() < 0.25;
    gr.addColorStop(0, rust ? 'rgba(130,75,40,0.3)' : 'rgba(60,60,60,0.24)');
    gr.addColorStop(1, 'rgba(60,60,60,0)');
    g.fillStyle = gr; g.fillRect(x, 0, w, len);
  }
  const top = g.createLinearGradient(0, 0, 0, 24);     // soot along the top edge
  top.addColorStop(0, 'rgba(50,50,50,0.18)'); top.addColorStop(1, 'rgba(50,50,50,0)');
  g.fillStyle = top; g.fillRect(0, 0, S, 24);
  for (let i = 0; i < 400; i++) {                      // fine speckle
    g.fillStyle = `rgba(0,0,0,${rand() * 0.06})`;
    g.fillRect(rand() * S, rand() * S, 1 + rand() * 2, 1 + rand() * 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  GRIME = t;
  return t;
}

// ---------- Materials (one shared set) ----------
let MATS = null;
export function materials() {
  if (MATS) return MATS;
  const std = (color, roughness = 0.6, metalness = 0.2, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  MATS = {
    white:     std(0xeceeec, 0.55, 0.1),     // superstructure paint
    offWhite:  std(0xd9dcda, 0.6, 0.1),
    grey:      std(0x8d949a, 0.5, 0.5),      // machinery grey
    darkGrey:  std(0x3b4046, 0.6, 0.4),
    black:     std(0x16181b, 0.7, 0.3),
    yellow:    std(0xe0a21b, 0.5, 0.35),     // cranes, davits, safety yellow
    orange:    std(0xff6a13, 0.45, 0.05),    // rescue boat
    red:       std(0xb3261e, 0.5, 0.1),
    blueHull:  std(0x1d3557, 0.55, 0.15),
    rail:      std(0xd8dbd9, 0.5, 0.3),      // handrails
    deckFloor: std(0x6e7378, 0.85, 0.2),
    frame:     std(0x2b2f33, 0.5, 0.5),      // window frames
    // Bridge glass: dark, shiny, partly see-through (you can see the consoles inside)
    glass: new THREE.MeshStandardMaterial({
      color: 0x0d2733, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.42,
      envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false,
    }),
    portGlass: std(0x112b38, 0.1, 0.8),      // portholes and accommodation windows (opaque)
    navRed:    new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 2 }),
    navGreen:  new THREE.MeshStandardMaterial({ color: 0x20ff40, emissive: 0x10ff30, emissiveIntensity: 2 }),
    navWhite:  new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6d0, emissiveIntensity: 2 }),
    laser:     new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.35 }),
  };
  return MATS;
}

// ---------- Matrix helpers ----------
const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

// A unit-size part (centred, its long axis along Y) stretched to go from a to b
function matrixBetween(a, b, r) {
  _v.subVectors(b, a);
  const len = _v.length();
  _q.setFromUnitVectors(UP, _v.clone().normalize());
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), _q, new THREE.Vector3(r, len, r));
}

// ---------- Batches: collect, then build one InstancedMesh ----------
// bars:  round bars between two points (rails, posts, struts, wires)
// boxes: boxes at a position, oriented by a basis (windows, treads, plates)
export class Batch {
  constructor(geometry, material, name) {
    this.geometry = geometry;
    this.material = material;
    this.name = name;
    this.matrices = [];
  }
  bar(a, b, r) { if (a.distanceTo(b) > 1e-4) this.matrices.push(matrixBetween(a, b, r)); return this; }
  // size = [along xAxis, along yAxis, along zAxis] of the given basis; default basis = ship axes
  box(centre, size, xAxis = new THREE.Vector3(1, 0, 0), yAxis = new THREE.Vector3(0, 1, 0), zAxis = new THREE.Vector3(0, 0, 1)) {
    // If the three axes make a mirror image (left-handed), flip one. The parts are
    // symmetric, so the shape is the same, but now its faces point outwards.
    let z = zAxis.clone();
    if (new THREE.Vector3().crossVectors(xAxis, yAxis).dot(z) < 0) z.negate();
    const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, z).scale(new THREE.Vector3(...size));
    m.setPosition(centre);
    this.matrices.push(m);
    return this;
  }
  build() {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, Math.max(1, this.matrices.length));
    this.matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.count = this.matrices.length;
    mesh.name = this.name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
export const unitBar = () => new THREE.CylinderGeometry(1, 1, 1, 8);
export const unitBox = () => new THREE.BoxGeometry(1, 1, 1);

// Short-hand for a vector in ship axes
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- A simple solid box mesh in ship axes ----------
export function boxMesh(lx, ly, lz, cx, cy, cz, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(lx, ly, lz), mat);
  m.position.set(cx, cy, cz);
  return m;
}

// ---------- A vertical cylinder in ship axes (axis along z) ----------
export function vCylinder(rTop, rBottom, height, cx, cy, zTop, mat, seg = 24) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, height, seg);
  g.rotateX(-Math.PI / 2);                 // cylinder +Y -> ship -z (up)
  const m = new THREE.Mesh(g, mat);
  m.position.set(cx, cy, zTop + height / 2);
  return m;
}

// ---------- Railing along a polyline ----------
// points = ship-axes points at DECK level; posts every ~spacing, top rail + mid rail.
export function addRailing(bars, posts, points, { height = 1.0, spacing = 1.5, closed = false } = {}) {
  const pts = closed ? [...points, points[0]] : points;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.round(len / spacing));
    for (let k = 0; k <= n; k++) {
      if (k === n && i < pts.length - 2) continue;        // shared corner post drawn once
      const p = a.clone().lerp(b, k / n);
      posts.bar(p, p.clone().add(V(0, 0, -height)), 0.025);
    }
    bars.bar(a.clone().add(V(0, 0, -height)), b.clone().add(V(0, 0, -height)), 0.025);        // top rail
    bars.bar(a.clone().add(V(0, 0, -height / 2)), b.clone().add(V(0, 0, -height / 2)), 0.018); // knee rail
  }
}

// ---------- A straight stair flight from p0 (bottom) to p1 (top) ----------
// width across the flight; handrails both sides; treads every ~0.22 m of rise.
export function addStairFlight(bars, treads, p0, p1, width) {
  const run = V(p1.x - p0.x, p1.y - p0.y, 0);
  const across = V(-run.y, run.x, 0).normalize().multiplyScalar(width / 2);
  const rise = Math.abs(p1.z - p0.z);
  const nTreads = Math.max(2, Math.round(rise / 0.22));
  const dir = run.clone().normalize();
  for (const s of [1, -1]) {
    const off = across.clone().multiplyScalar(s);
    bars.bar(p0.clone().add(off), p1.clone().add(off), 0.05);                                  // stringer
    bars.bar(p0.clone().add(off).add(V(0, 0, -0.95)), p1.clone().add(off).add(V(0, 0, -0.95)), 0.022); // handrail
    bars.bar(p0.clone().add(off), p0.clone().add(off).add(V(0, 0, -0.95)), 0.022);
    bars.bar(p1.clone().add(off), p1.clone().add(off).add(V(0, 0, -0.95)), 0.022);
  }
  for (let k = 1; k < nTreads; k++) {
    const c = p0.clone().lerp(p1, k / nTreads);
    treads.box(c, [width - 0.05, 0.26, 0.04], across.clone().normalize(), dir, V(0, 0, 1));
  }
}

// ---------- DP console screen picture (drawn on a canvas) ----------
export function screenTexture(kind = 'dp') {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 192;
  const g = cv.getContext('2d');
  g.fillStyle = '#061018'; g.fillRect(0, 0, 256, 192);
  g.strokeStyle = '#2d6a8a'; g.lineWidth = 2; g.strokeRect(4, 4, 248, 184);
  if (kind === 'dp') {
    // Position plot: rings + ship outline in the middle
    g.strokeStyle = '#1f5f7a';
    for (const r of [25, 50, 75]) { g.beginPath(); g.arc(128, 100, r, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#9fe0ff';
    g.beginPath(); g.moveTo(128, 82); g.lineTo(136, 92); g.lineTo(136, 120); g.lineTo(120, 120); g.lineTo(120, 92); g.closePath(); g.fill();
    g.fillStyle = '#5be37a'; g.font = 'bold 14px monospace'; g.fillText('DP  AUTO POS', 10, 22);
    g.fillStyle = '#d0e8f0'; g.font = '12px monospace';
    g.fillText('HDG 000.0', 10, 180); g.fillText('POS OK', 180, 180);
  } else {
    // Generic radar / ECDIS picture
    g.strokeStyle = '#1f7a3a';
    g.beginPath(); g.arc(128, 96, 80, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(128, 96); g.lineTo(190, 50); g.stroke();
    g.fillStyle = '#7dff9a';
    for (let i = 0; i < 25; i++) g.fillRect(60 + ((i * 37) % 140), 40 + ((i * 53) % 110), 3, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.3 });
}

// ---------- Named marker (an empty point that labels and later levels can find) ----------
export function marker(name, x, y, z, label) {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(x, y, z);
  o.userData.label = label || name;
  o.userData.isLabelled = true;
  return o;
}
