import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HULL_DIMS, getHalfBreadthAt } from './hullShape.js';

// =============================================================================
// CARGO DECK OUTFIT (Claude, 20 Dec 2026)
//   crashRails  — side crash barriers along port and starboard of the cargo deck (steel uprights
//                 every 2.5 m at the bulwark stays, three heavy rails, yellow), with gaps at
//                 the aft mooring bollards
//   deckSockets — yellow cargo securing sockets at the red grid crossings
//   deckCargo   — a typical rig-supply load: 20 ft and 10 ft offshore containers with sling
//                 sets, drill-pipe / casing bundles on timber dunnage, open cargo baskets,
//                 chemical IBC tanks, a gas-cylinder rack and a waste skip, lashed with chains
// Everything stays clear of the crane pedestal, boom rest and stern roller.
// Model axes: Y up, -Z bow, +X starboard. All sizes are GUESSES / standard offshore units.
// =============================================================================

const DECK = HULL_DIMS.cargoDeckY + 0.035;       // top of the deck sheathing

function prep(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  return g;
}

class Parts {
  constructor() { this.m = new Map(); }
  add(mat, g) { if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(prep(g)); }
  box(mat, w, h, d, x, y, z, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); this.add(mat, g); }
  tube(mat, a, b, r, seg = 8) {
    const d = new THREE.Vector3().subVectors(b, a); const len = d.length(); if (len < 1e-4) return;
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const c = a.clone().add(b).multiplyScalar(0.5); g.translate(c.x, c.y, c.z); this.add(mat, g);
  }
  build(group) {
    for (const [mat, list] of this.m) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), mat);
      mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    }
  }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------- canvas textures ----------------
function containerTexture(baseHex, label, sub, w = 1024, h = 512) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  c.fillStyle = baseHex; c.fillRect(0, 0, w, h);
  // corrugation ribs
  for (let x = 0; x < w; x += 18) {
    c.fillStyle = 'rgba(0,0,0,0.13)'; c.fillRect(x, 0, 5, h);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(x + 6, 0, 3, h);
  }
  // frame rails top/bottom
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, 0, w, 16); c.fillRect(0, h - 22, w, 22);
  // text
  c.fillStyle = '#ffffff';
  c.font = `bold ${Math.round(h * 0.16)}px sans-serif`; c.textAlign = 'left';
  c.fillText(label, 40, h * 0.42);
  c.font = `bold ${Math.round(h * 0.07)}px sans-serif`;
  c.fillText(sub, 40, h * 0.58);
  c.fillText('MAX GROSS 10,000 kg   TARE 2,450 kg', 40, h * 0.7);
  // dirt
  for (let i = 0; i < 600; i++) { c.fillStyle = `rgba(40,30,20,${Math.random() * 0.12})`; c.fillRect(Math.random() * w, h * 0.6 + Math.random() * h * 0.4, 3, 6 + Math.random() * 20); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------- crash bulwark ----------------
// A heavy red wall along both sides keeps the cargo off the ship's side. It has long slots (so
// water runs off and lashings can pass) and stiffeners on the outboard face.
function buildCrashRails(P, M) {
  const X = 8.2, z0 = 1.4, z1 = 30.6, L = z1 - z0, zc = (z0 + z1) / 2, r = M.railRed;     // stairs land in front of z0
  for (const s of [-1, 1]) {
    for (const [y, h] of [[0.32, 0.5], [1.06, 0.5], [1.84, 0.52], [2.42, 0.26]]) P.box(r, 0.09, h, L, s * X, DECK + y, zc);
    P.box(r, 0.34, 0.06, L, s * X, DECK + 2.58, zc); P.tube(r, V(s * (X - 0.15), DECK + 2.55, z0), V(s * (X - 0.15), DECK + 2.55, z1), 0.07, 10);
    for (let z = z0; z <= z1 + 0.01; z += L / 14) {
      P.box(r, 0.3, 2.56, 0.07, s * (X + 0.13), DECK + 1.28, z); P.box(r, 0.14, 2.56, 0.16, s * X, DECK + 1.28, z); P.box(M.steelDark, 0.5, 0.03, 0.34, s * X, DECK + 0.015, z);
      P.tube(r, V(s * (X + 0.1), DECK + 1.7, z), V(s * 8.78, DECK + 0.95, z), 0.05, 6);
    }
    for (let z = z0 + 3; z < z1; z += 6.2) { P.box(M.white, 0.02, 0.2, 0.5, s * (X - 0.05), DECK + 1.84, z); P.box(M.railYellow, 0.28, 0.24, 0.34, s * (X - 0.02), DECK + 0.72, z + 1.4); }   // bay numbers, lashing points
    // stern quarters: the bulwark sweeps up towards the corner
    const N = 14, top = (t) => 3.1 + 2.0 * t * t * (3 - 2 * t), hb = (z) => getHalfBreadthAt(z, 3.0);
    const pos = [], q = (a, b, c, d) => { for (const p of [a, b, c, a, c, d, a, c, b, a, d, c]) pos.push(p.x, p.y, p.z); };
    for (let i = 0; i < N; i++) { const za = 30.6 + (9.4 * i) / N, zb = 30.6 + (9.4 * (i + 1)) / N, ta = top(Math.min(1, i / 8)), tb = top(Math.min(1, (i + 1) / 8)); for (const o of [0, -0.12]) q(V(s * (hb(za) + o), 3.05, za), V(s * (hb(zb) + o), 3.05, zb), V(s * (hb(zb) + o), tb, zb), V(s * (hb(za) + o), ta, za)); P.tube(r, V(s * (hb(za) - 0.06), ta, za), V(s * (hb(zb) - 0.06), tb, zb), 0.1, 10); }
    const xa = hb(40) - 0.02; q(V(s * xa, 3.05, 39.98), V(s * 4.6, 3.05, 39.98), V(s * 4.9, 4.7, 39.98), V(s * xa, 5.1, 39.98)); q(V(s * xa, 3.05, 39.86), V(s * 4.6, 3.05, 39.86), V(s * 4.9, 4.7, 39.86), V(s * xa, 5.1, 39.86));
    P.tube(r, V(s * xa, 5.1, 39.92), V(s * 4.9, 4.7, 39.92), 0.1, 10); P.tube(r, V(s * 4.9, 4.7, 39.92), V(s * 4.55, 3.0, 39.92), 0.1, 10);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); P.add(r, g);
    for (let z = 32; z < 39.8; z += 1.5) P.box(r, 0.34, 2.6, 0.06, s * (hb(z) - 0.28), 3.4, z);
    for (const z of [34.6, 37.6]) { P.box(M.black, 0.03, 0.62, 1.7, s * (hb(z) + 0.012), 3.95, z); for (const e of [-0.34, 0.34]) P.box(r, 0.08, 0.08, 1.9, s * (hb(z) + 0.02), 3.95 + e, z); for (const e of [-0.9, 0.9]) P.box(r, 0.08, 0.7, 0.08, s * (hb(z) + 0.02), 3.95, z + e); for (const e of [-0.55, 0, 0.55]) P.tube(M.steelDark, V(s * (hb(z) + 0.03), 3.66, z + e), V(s * (hb(z) + 0.03), 4.24, z + e), 0.06, 10); }    // mooring openings with rollers
  }
}

// ---------------- deck sockets at the red grid crossings ----------------
function buildDeckSockets(P, M) {
  for (const x of [-4.5, 0, 4.5]) {
    for (let z = HULL_DIMS.sternZ - 3.6; z > -1.0; z -= 3.6) {
      const g = new THREE.CylinderGeometry(0.11, 0.12, 0.04, 12); g.translate(x, DECK + 0.01, z); P.add(M.railYellow, g);
      const ring = new THREE.TorusGeometry(0.07, 0.018, 5, 10); ring.rotateX(Math.PI / 2); ring.translate(x, DECK + 0.04, z); P.add(M.steelDark, ring);
    }
  }
}

// ---------------- cargo units ----------------
function container(group, P, M, { x, z, len, w = 2.44, h = 2.59, color, label, sub, rot = 0 }) {
  const g = new THREE.Group();
  g.position.set(x, DECK + 0.1, z);
  g.rotation.y = rot;
  const tex = containerTexture(color, label, sub);
  const side = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.3 });
  const plain = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.3 });
  // box: [+x, -x, +y, -y, +z, -z] ; long axis along z
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), [side, side, plain, plain, plain, plain]);
  body.position.y = h / 2;
  body.castShadow = true;
  g.add(body);
  // corner posts + corner castings, bottom rails, doors bars on the aft end
  const parts = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.BoxGeometry(0.16, h, 0.16); p.translate(sx * (w / 2 - 0.06), h / 2, sz * (len / 2 - 0.06)); parts.push(prep(p));
    for (const yy of [0.08, h - 0.08]) { const c = new THREE.BoxGeometry(0.2, 0.16, 0.2); c.translate(sx * (w / 2 - 0.06), yy, sz * (len / 2 - 0.06)); parts.push(prep(c)); }
  }
  for (const sx of [-1, 1]) { const r = new THREE.BoxGeometry(0.1, 0.16, len); r.translate(sx * (w / 2 - 0.02), 0.08, 0); parts.push(prep(r)); }
  for (const dx of [-0.6, -0.25, 0.25, 0.6]) { const bar = new THREE.CylinderGeometry(0.025, 0.025, h - 0.3, 6); bar.translate(dx, h / 2, len / 2 + 0.03); parts.push(prep(bar)); }
  const frame = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.7), roughness: 0.6, metalness: 0.4 }));
  frame.castShadow = true;
  g.add(frame);
  // 4-leg sling set lying on the roof to a master link
  const top = h + 0.02;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const a = V(sx * (w / 2 - 0.1), top, sz * (len / 2 - 0.1)), b = V(0.15, top + 0.04, 0.2);
    const d = new THREE.Vector3().subVectors(b, a); const l = d.length();
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, l, 5), M.wire);
    sl.position.copy(a).add(b).multiplyScalar(0.5); sl.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    g.add(sl);
  }
  const link = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 14), M.steelDark);
  link.rotation.x = Math.PI / 2; link.position.set(0.15, top + 0.05, 0.2);
  g.add(link);
  group.add(g);
  // lashing chains from the bottom corner castings to deck sockets (world coords)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const local = V(sx * (w / 2), 0.25, sz * (len / 2)).applyAxisAngle(V(0, 1, 0), rot);
    const a = V(x + local.x, DECK + 0.1 + 0.25, z + local.z);
    const out = V(sx * 0.7, 0, sz * 0.7).applyAxisAngle(V(0, 1, 0), rot);
    const b = V(a.x + out.x, DECK + 0.02, a.z + out.z);
    P.tube(M.chain, a, b, 0.02, 5);
  }
}

function pipeBundle(group, P, M, { x, z, length = 12, rows = [6, 5, 4], r = 0.17, color = 0x47505a }) {
  const pipeMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.6 });
  const capMat = M.capBlue;
  const n = rows.reduce((a, b) => a + b, 0);
  const pipeGeo = new THREE.CylinderGeometry(r, r, length, 14, 1, true);
  pipeGeo.rotateX(Math.PI / 2);
  const pipes = new THREE.InstancedMesh(pipeGeo, pipeMat, n);
  const capGeo = new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.12, 14);
  capGeo.rotateX(Math.PI / 2);
  const caps = new THREE.InstancedMesh(capGeo, capMat, n * 2);
  const dm = new THREE.Object3D();
  let i = 0, ci = 0;
  // dunnage: 4 timber bearers across the bundle
  const width = rows[0] * 2 * r + 0.3;
  for (const dz of [-length * 0.38, -length * 0.13, length * 0.13, length * 0.38]) P.box(M.timber, width, 0.2, 0.25, x, DECK + 0.1, z + dz);
  rows.forEach((count, layer) => {
    const y = DECK + 0.2 + r + layer * r * 1.732;
    for (let k = 0; k < count; k++) {
      const px = x - (count - 1) * r + k * 2 * r;
      dm.position.set(px, y, z); dm.updateMatrix(); pipes.setMatrixAt(i++, dm.matrix);
      for (const e of [-1, 1]) { dm.position.set(px, y, z + e * (length / 2 + 0.05)); dm.updateMatrix(); caps.setMatrixAt(ci++, dm.matrix); }
    }
  });
  pipes.castShadow = true;
  group.add(pipes, caps);
  // chain lashings over the bundle at the bearers
  const topY = DECK + 0.2 + r + (rows.length - 1) * r * 1.732 + r;
  for (const dz of [-length * 0.38, length * 0.38]) {
    const pts = [V(x - width / 2, DECK + 0.05, z + dz), V(x - width / 2 + 0.2, topY - 0.15, z + dz), V(x, topY + 0.02, z + dz), V(x + width / 2 - 0.2, topY - 0.15, z + dz), V(x + width / 2, DECK + 0.05, z + dz)];
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.02, 5, false), M.chain));
  }
}

function cargoBasket(group, P, M, { x, z, len = 6.0, w = 2.4, h = 1.2, color = 0x1f5fa8, rot = 0 }) {
  const g = new THREE.Group(); g.position.set(x, DECK, z); g.rotation.y = rot;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.35 });
  const parts = [];
  const add = (geo, tx, ty, tz) => { geo.translate(tx, ty, tz); parts.push(prep(geo)); };
  add(new THREE.BoxGeometry(w, 0.08, len), 0, 0.12, 0);                       // floor
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.06, h - 0.2, len), sx * (w / 2 - 0.03), h / 2 + 0.1, 0);   // side walls (mesh panels)
  for (const sz of [-1, 1]) add(new THREE.BoxGeometry(w, h - 0.2, 0.06), 0, h / 2 + 0.1, sz * (len / 2 - 0.03));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.BoxGeometry(0.14, h + 0.1, 0.14), sx * (w / 2 - 0.07), (h + 0.1) / 2, sz * (len / 2 - 0.07));
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.12, 0.12, len), sx * (w / 2 - 0.06), h + 0.04, 0);         // top rails
  for (let zz = -len / 2 + 1.2; zz < len / 2 - 0.5; zz += 1.2) for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.08, h, 0.08), sx * (w / 2 - 0.04), h / 2, zz);
  const m = new THREE.Mesh(mergeGeometries(parts, false), mat); m.castShadow = true; g.add(m);
  // contents: a few pipes/fittings and drums
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.5, metalness: 0.4 });
  for (const [dx, dz] of [[-0.6, -1.8], [0.0, -1.8], [0.6, -1.8], [-0.6, -1.15]]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 16), drumMat); d.position.set(dx, 0.6, dz); g.add(d);
  }
  const fit = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.2, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.4, metalness: 0.7 }));
  fit.position.set(0.3, 0.45, 1.1); g.add(fit);
  group.add(g);
}

function ibcTank(group, M, x, z) {
  const g = new THREE.Group(); g.position.set(x, DECK, z);
  const cage = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.16, 1.0), new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.4, metalness: 0.7, wireframe: true }));
  cage.position.y = 0.73;
  const tank = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.02, 0.92), new THREE.MeshStandardMaterial({ color: 0xf2f2ea, roughness: 0.3, transparent: true, opacity: 0.92 }));
  tank.position.y = 0.7;
  const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.15, 1.0), new THREE.MeshStandardMaterial({ color: 0x3a3f44, roughness: 0.7 }));
  pallet.position.y = 0.075;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12), M.capBlue);
  lid.position.y = 1.24;
  g.add(pallet, tank, cage, lid);
  group.add(g);
}

function gasRack(group, M, x, z) {
  const g = new THREE.Group(); g.position.set(x, DECK, z);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.9, 1.2), new THREE.MeshStandardMaterial({ color: 0x9e2a2b, roughness: 0.6, metalness: 0.4, wireframe: true }));
  frame.position.y = 0.95;
  g.add(frame);
  const colors = [0x1a1a1a, 0x6b8e23, 0x1f5fa8];
  let i = 0;
  for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz += 2) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 1.55, 12), new THREE.MeshStandardMaterial({ color: colors[i++ % 3], roughness: 0.4, metalness: 0.5 }));
    c.position.set(ix * 0.38, 0.85, iz * 0.27);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), c.material);
    cap.position.set(ix * 0.38, 1.625, iz * 0.27);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), M.steelDark);
    valve.position.set(ix * 0.38, 1.76, iz * 0.27);
    g.add(c, cap, valve);
  }
  group.add(g);
}

function wasteSkip(group, M, x, z) {
  const g = new THREE.Group(); g.position.set(x, DECK, z);
  const mat = new THREE.MeshStandardMaterial({ color: 0xd9a01a, roughness: 0.6, metalness: 0.35, side: THREE.DoubleSide });
  // trapezoid skip: wider at the top
  const prof = new THREE.Shape();
  prof.moveTo(-1.1, 0); prof.lineTo(1.1, 0); prof.lineTo(1.4, 1.1); prof.lineTo(-1.4, 1.1); prof.closePath();
  const hole = new THREE.Path(); hole.moveTo(-1.0, 0.1); hole.lineTo(1.0, 0.1); hole.lineTo(1.3, 1.1); hole.lineTo(-1.3, 1.1); hole.closePath();
  const sideGeo = new THREE.ExtrudeGeometry(prof, { depth: 1.6, bevelEnabled: false });
  sideGeo.translate(0, 0, -0.8);
  const skip = new THREE.Mesh(sideGeo, mat);
  skip.castShadow = true;
  g.add(skip);
  const label = document.createElement('canvas'); label.width = 256; label.height = 64;
  const c = label.getContext('2d'); c.fillStyle = '#d9a01a'; c.fillRect(0, 0, 256, 64); c.fillStyle = '#111'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center'; c.fillText('GENERAL WASTE', 128, 44);
  const lt = new THREE.CanvasTexture(label); lt.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshStandardMaterial({ map: lt }));
  sign.position.set(0, 0.6, 0.81);
  g.add(sign);
  group.add(g);
}

export function createDeckOutfit({ cargo = true } = {}) {
  const root = new THREE.Group();
  root.name = 'deckOutfit';
  const M = {
    railRed: new THREE.MeshStandardMaterial({ color: 0x9c2a1e, roughness: 0.5, metalness: 0.05 }),
    white: new THREE.MeshStandardMaterial({ color: 0xe6e8e4, roughness: 0.5 }),
    railYellow: new THREE.MeshStandardMaterial({ color: 0xe3b11b, roughness: 0.55, metalness: 0.35 }),
    black: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.6, metalness: 0.6 }),
    chain: new THREE.MeshStandardMaterial({ color: 0x8f8f8a, roughness: 0.45, metalness: 0.85 }),
    wire: new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.6, metalness: 0.6 }),
    timber: new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.85 }),
    capBlue: new THREE.MeshStandardMaterial({ color: 0x1f5fa8, roughness: 0.5 }),
  };
  const P = new Parts();
  const rails = new THREE.Group(); rails.name = 'crashRails';
  buildCrashRails(P, M);
  buildDeckSockets(P, M);
  P.build(rails);
  root.add(rails);

  if (cargo) {
    const cg = new THREE.Group(); cg.name = 'deckCargo';
    const CP = new Parts();
    // starboard forward: two 20 ft offshore containers, end to end, fore-aft
    container(cg, CP, M, { x: 5.9, z: 3.8, len: 6.06, color: '#c8441b', label: 'AEMA OFFSHORE', sub: "20' OFFSHORE CONTAINER  DNV 2.7-1" });
    container(cg, CP, M, { x: 5.9, z: 10.4, len: 6.06, color: '#1f6fb2', label: 'AEMA OFFSHORE', sub: "20' OFFSHORE CONTAINER  DNV 2.7-1" });
    // starboard middle: a 10 ft container
    container(cg, CP, M, { x: 5.9, z: 16.2, len: 2.99, color: '#2f7d32', label: 'AEMA', sub: "10' CONTAINER" });
    // centre: casing and drill-pipe bundles on dunnage (12 m joints)
    pipeBundle(cg, CP, M, { x: 1.4, z: 9.5, length: 12, rows: [6, 5, 4], r: 0.17, color: 0x4b5660 });
    pipeBundle(cg, CP, M, { x: 1.6, z: 24.0, length: 12, rows: [8, 7], r: 0.13, color: 0x6b4a3a });
    // port aft (behind the crane pedestal): open cargo baskets
    cargoBasket(cg, CP, M, { x: -5.4, z: 31.3, color: 0x1f5fa8 });
    // starboard aft: IBC chemical tanks, gas-cylinder rack, waste skip
    for (const [x, z] of [[4.4, 21.0], [5.7, 21.0], [7.0, 21.0], [4.4, 22.2], [5.7, 22.2]]) ibcTank(cg, M, x, z);
    gasRack(cg, M, 6.4, 25.4);
    wasteSkip(cg, M, 5.6, 31.0);
    // port forward (ahead of the boom rest): another 20 ft container
    container(cg, CP, M, { x: -5.6, z: 3.3, len: 6.06, color: '#e0a21a', label: 'AEMA OFFSHORE', sub: "20' OFFSHORE CONTAINER  DNV 2.7-1", rot: 0 });
    CP.build(cg);
    root.add(cg);
  }
  return root;
}
