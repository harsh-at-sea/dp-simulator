import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// =============================================================================
// MAST TOWER (Claude, 20 Dec 2026) — built from Harsh's 3-view reference picture.
//
// Bottom to top, on the bridge roof (roof top y 16.54), mast centre x 0, z -21:
//   white mast house (top y 19.54) with doors, fire box, ladder, roof rail, searchlights
//   black plated column (chamfered square, tapering) with a ladder up the front
//   LOWER platform  y 21.0  — S-band radar (blue 3.6 m array)      marker 'radar2'
//   MIDDLE platform y 24.0  — X-band radar (white 2.4 m array)     marker 'radar1'
//   light bar       y 25.8  — red lamps at the ends, white lamps inboard
//   TOP platform    y 28.0  — railing cage, yard arm ±3.8, GNSS domes 'dgps1/2',
//                             wind sensors 'anemo1/2', domes, whips, topmast to y 32.6
//   wire stays from the yard arm down to the roof
// Lamp markers: 'mastheadFwd' (front bracket), 'ramTop/Mid/Bottom' (aft face), 'whistle'.
// Moving children: 'antenna' (radars, userData.rpm), 'cups' and 'vane' (wind sensors).
// All sizes are GUESSES scaled from the picture. Units: metres. Axes: Y up, -Z bow, +X stbd.
// =============================================================================

const UP = new THREE.Vector3(0, 1, 0);

function prep(geom) {
  // Same attribute set on every piece so they can be merged
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  return g;
}

// A bag of geometry pieces per material, merged into one mesh each at the end (few draw calls)
class Parts {
  constructor() { this.lists = new Map(); }
  add(mat, geom) {
    if (!this.lists.has(mat)) this.lists.set(mat, []);
    this.lists.get(mat).push(prep(geom));
  }
  box(mat, w, h, d, x, y, z) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    this.add(mat, g);
  }
  // Round bar / pipe from point a to point b
  tube(mat, a, b, r, seg = 8) {
    const d = new THREE.Vector3().subVectors(b, a);
    const len = d.length();
    if (len < 1e-4) return;
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    const m = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    g.translate(m.x, m.y, m.z);
    this.add(mat, g);
  }
  // Handrail run: posts every <= 1.2 m, top rail at h, knee rail at h/2, toe board
  rail(mat, a, b, h = 1.0, toeMat = null) {
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.ceil(len / 1.2));
    for (let i = 0; i <= n; i++) {
      const p = a.clone().lerp(b, i / n);
      this.tube(mat, p, p.clone().setY(p.y + h), 0.025, 6);
    }
    for (const f of [0.5, 1.0]) {
      this.tube(mat, a.clone().setY(a.y + h * f), b.clone().setY(b.y + h * f), 0.022, 6);
    }
    if (toeMat) {
      const g = new THREE.BoxGeometry(len, 0.1, 0.012);
      g.rotateY(-Math.atan2(b.z - a.z, b.x - a.x));
      g.translate((a.x + b.x) / 2, a.y + 0.05, (a.z + b.z) / 2);
      this.add(toeMat, g);
    }
  }
  build(group) {
    for (const [mat, list] of this.lists) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
}

function marker(name, x, y, z) {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.set(x, y, z);
  return o;
}

export function buildMastTower(mats) {
  const g = new THREE.Group();
  g.name = 'mastTower';

  // ---------------- materials ----------------
  const white = mats.superstructureWhite;
  const mastGrey = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.62, metalness: 0.35 });
  const deckBlack = new THREE.MeshStandardMaterial({ color: 0x1b1e21, roughness: 0.8, metalness: 0.3 });
  const railBlack = new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.55, metalness: 0.5 });
  const radarWhite = new THREE.MeshStandardMaterial({ color: 0xf1f2ef, roughness: 0.4, metalness: 0.05 });
  const radarBlue = mats.radarBlue || new THREE.MeshStandardMaterial({ color: 0x1d4fa3, roughness: 0.4 });
  const domeWhite = new THREE.MeshStandardMaterial({ color: 0xf4f5f3, roughness: 0.35 });
  const wire = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.6, metalness: 0.6 });
  const redLamp = new THREE.MeshStandardMaterial({ color: 0xc81e1e, emissive: 0x9b1010, emissiveIntensity: 0.6, roughness: 0.3 });
  const whiteLamp = new THREE.MeshStandardMaterial({ color: 0xf6f6ef, emissive: 0xd8d8cc, emissiveIntensity: 0.45, roughness: 0.25 });
  const lampBody = new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.5, metalness: 0.5 });
  const door = new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.6, metalness: 0.3 });
  const fireRed = new THREE.MeshStandardMaterial({ color: 0xc0262a, roughness: 0.5 });
  const yellow = mats.safetyYellow;

  const P = new Parts();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const ROOF = 16.54;
  const MZ = -21.0;                   // mast centre z
  const HOUSE_TOP = 19.54;
  const TOP_DECK = 28.0;

  // ---------------- 1. MAST HOUSE ----------------
  // White box 5.0 (x) x 4.0 (z) x 3.0 m with chamfered upper side edges.
  const HW = 2.5, HD = 2.0, HH = HOUSE_TOP - ROOF, CH = 0.35;
  const prof = new THREE.Shape();
  prof.moveTo(-HW, 0); prof.lineTo(HW, 0); prof.lineTo(HW, HH - CH);
  prof.lineTo(HW - CH, HH); prof.lineTo(-HW + CH, HH); prof.lineTo(-HW, HH - CH); prof.closePath();
  const houseGeo = new THREE.ExtrudeGeometry(prof, { depth: HD * 2, bevelEnabled: false });
  houseGeo.translate(0, ROOF, MZ - HD);
  P.add(white, houseGeo);
  // doors: front (port of centre, clear of the column ladder foot) and both sides
  P.box(door, 0.85, 1.95, 0.05, -1.2, ROOF + 1.0, MZ - HD - 0.02);
  P.box(door, 0.05, 1.95, 0.85, -HW - 0.02, ROOF + 1.0, MZ + 0.6);
  P.box(door, 0.05, 1.95, 0.85, HW + 0.02, ROOF + 1.0, MZ + 0.6);
  for (const [x, z, rot] of [[-1.2, MZ - HD - 0.05, 0], [-HW - 0.05, MZ + 0.6, 1], [HW + 0.05, MZ + 0.6, 1]]) {
    // small door window + 6 dogs
    const w = new THREE.BoxGeometry(rot ? 0.02 : 0.28, 0.28, rot ? 0.28 : 0.02);
    w.translate(x, ROOF + 1.55, z);
    P.add(mats.cabGlass, w);
    for (const dy of [0.45, 1.0, 1.55]) for (const s of [-1, 1]) {
      const dg = new THREE.BoxGeometry(rot ? 0.06 : 0.05, 0.04, rot ? 0.05 : 0.06);
      dg.translate(rot ? x : x + s * 0.4, ROOF + dy, rot ? z + s * 0.4 : z);
      P.add(yellow, dg);
    }
  }
  P.box(fireRed, 0.45, 0.6, 0.12, 0.9, ROOF + 1.3, MZ - HD - 0.06);           // fire box
  P.box(white, 0.6, 0.06, 0.6, 1.4, HOUSE_TOP + 0.03, MZ + 1.2);               // roof hatch
  for (const x of [-1.8, -0.6]) P.tube(white, V(x, ROOF + 0.9, MZ - HD - 0.12), V(x, ROOF + 1.9, MZ - HD - 0.12), 0.02, 6); // grab rails
  // vertical ladder up the starboard aft corner of the house to its roof
  for (const dx of [-0.2, 0.2]) P.tube(white, V(HW + 0.18, ROOF, MZ + 1.6 + dx), V(HW + 0.18, HOUSE_TOP + 1.0, MZ + 1.6 + dx), 0.025, 6);
  for (let y = ROOF + 0.3; y < HOUSE_TOP; y += 0.3) P.tube(white, V(HW + 0.18, y, MZ + 1.4), V(HW + 0.18, y, MZ + 1.8), 0.015, 5);
  // roof rail (gap at the ladder), inboard of the chamfer
  const rI = HW - CH - 0.05, dI = HD - 0.1;
  P.rail(white, V(-rI, HOUSE_TOP, MZ - dI), V(rI, HOUSE_TOP, MZ - dI), 1.0);
  P.rail(white, V(-rI, HOUSE_TOP, MZ - dI), V(-rI, HOUSE_TOP, MZ + dI), 1.0);
  P.rail(white, V(-rI, HOUSE_TOP, MZ + dI), V(rI, HOUSE_TOP, MZ + dI), 1.0);
  P.rail(white, V(rI, HOUSE_TOP, MZ - dI), V(rI, HOUSE_TOP, MZ + 1.1), 1.0);
  // 2 searchlights on short posts on the front corners of the house roof
  for (const s of [-1, 1]) {
    const x = s * 1.6, z = MZ - 1.45;
    P.tube(white, V(x, HOUSE_TOP, z), V(x, HOUSE_TOP + 0.55, z), 0.05, 10);
    P.box(white, 0.18, 0.12, 0.3, x, HOUSE_TOP + 0.6, z);
    const drum = new THREE.CylinderGeometry(0.2, 0.2, 0.42, 16);
    drum.rotateX(Math.PI / 2);
    drum.translate(x, HOUSE_TOP + 0.86, z - 0.05);
    P.add(white, drum);
    const lens = new THREE.CircleGeometry(0.17, 16);
    lens.rotateY(Math.PI);
    lens.translate(x, HOUSE_TOP + 0.86, z - 0.265);
    P.add(whiteLamp, lens);
  }

  // ---------------- 2. MAST COLUMN ----------------
  // Chamfered square section, 1.4 x 1.2 m at the bottom tapering to 0.9 x 0.8 m at the top platform.
  const colY0 = HOUSE_TOP, colY1 = TOP_DECK + 0.1;
  const colW = (y) => 1.4 - 0.5 * (y - colY0) / (colY1 - colY0);
  const colD = (y) => 1.2 - 0.4 * (y - colY0) / (colY1 - colY0);
  {
    const sec = (w, d, c) => [[-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c],
      [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c]];
    const b = sec(colW(colY0), colD(colY0), 0.16), t = sec(colW(colY1), colD(colY1), 0.11);
    const pos = [];
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const p0 = [b[i][0], colY0, MZ + b[i][1]], p1 = [b[j][0], colY0, MZ + b[j][1]];
      const p2 = [t[j][0], colY1, MZ + t[j][1]], p3 = [t[i][0], colY1, MZ + t[i][1]];
      pos.push(...p0, ...p2, ...p1, ...p0, ...p3, ...p2);  // outward-facing winding
    }
    for (let i = 1; i < 7; i++) pos.push(t[0][0], colY1, MZ + t[0][1], t[i + 1][0], colY1, MZ + t[i + 1][1], t[i][0], colY1, MZ + t[i][1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    P.add(mastGrey, geo);
  }
  // plate seams / stiffening rings on the column
  for (const y of [22.5, 25.4, 26.9]) {
    P.box(mastGrey, colW(y) + 0.04, 0.05, colD(y) + 0.04, 0, y, MZ);
  }
  // cable tray up the aft face
  for (let y = 19.9; y < 27.8; y += 0.6) P.box(railBlack, 0.3, 0.03, 0.08, 0, y, MZ + colD(y) / 2 + 0.06);
  P.tube(railBlack, V(-0.12, 19.6, MZ + 0.66), V(-0.12, 27.9, MZ + 0.5), 0.02, 5);
  P.tube(railBlack, V(0.12, 19.6, MZ + 0.66), V(0.12, 27.9, MZ + 0.5), 0.02, 5);

  // Ladder up the FRONT face, from the house roof through every platform to the top platform
  const LZ = -21.8;                                 // ladder plane (in front of the column face)
  for (const x of [-0.22, 0.22]) {
    P.tube(white, V(x, HOUSE_TOP, LZ), V(x, TOP_DECK + 1.1, LZ), 0.025, 6);
  }
  for (let y = HOUSE_TOP + 0.28; y < TOP_DECK + 0.05; y += 0.3) P.tube(white, V(-0.22, y, LZ), V(0.22, y, LZ), 0.016, 5);
  for (let y = HOUSE_TOP + 0.6; y < TOP_DECK; y += 1.5) {      // stand-off brackets to the column face
    for (const x of [-0.22, 0.22]) P.tube(white, V(x, y, LZ), V(x, y, MZ - colD(y) / 2), 0.015, 5);
  }

  // ---------------- platform helper ----------------
  // Deck plate x [x0,x1], z [z0,z1] at y, with a 0.9 x 0.55 m hole where the ladder passes,
  // knee brackets from the column under the outer edge, handrails on the open sides.
  function platform({ y, x0, x1, z0, z1, braceDrop, rails }) {
    const T = 0.08, hy = y - T / 2;
    const hx0 = -0.45, hx1 = 0.45, hz0 = LZ - 0.3, hz1 = LZ + 0.25;   // ladder hole
    const slab = (ax, bx, az, bz) => { if (bx - ax > 0.01 && bz - az > 0.01) P.box(deckBlack, bx - ax, T, bz - az, (ax + bx) / 2, hy, (az + bz) / 2); };
    slab(x0, x1, z0, hz0);
    slab(x0, x1, hz1, z1);
    slab(x0, hx0, hz0, hz1);
    slab(hx1, x1, hz0, hz1);
    // edge beam
    P.box(deckBlack, x1 - x0, 0.16, 0.06, (x0 + x1) / 2, y - 0.12, z0);
    P.box(deckBlack, 0.06, 0.16, z1 - z0, x0, y - 0.12, (z0 + z1) / 2);
    P.box(deckBlack, 0.06, 0.16, z1 - z0, x1, y - 0.12, (z0 + z1) / 2);
    // knee brackets: from the column (braceDrop below the deck) out to the deck edge
    const yb = y - braceDrop;
    const front = MZ - colD(yb) / 2;
    for (const x of [-0.35, 0.35]) P.tube(deckBlack, V(x, yb, front), V(x * 2.2, y - 0.1, z0 + 0.15), 0.05, 6);
    for (const s of [-1, 1]) {
      const side = s * colW(yb) / 2;
      P.tube(deckBlack, V(side, yb, MZ - 0.2), V(s > 0 ? x1 - 0.15 : x0 + 0.15, y - 0.1, (z0 + MZ) / 2), 0.05, 6);
      P.tube(deckBlack, V(side, yb, MZ + 0.2), V(s > 0 ? x1 - 0.15 : x0 + 0.15, y - 0.1, z1 - 0.15), 0.04, 6);
    }
    // handrails
    for (const [a, b] of rails) P.rail(railBlack, a, b, 1.0, yellow);
  }

  // ---------------- 3. LOWER PLATFORM + S-band radar ----------------
  const L = { y: 21.0, x0: -3.0, x1: 3.0, z0: -25.0, z1: -19.8 };
  platform({
    ...L, braceDrop: 1.1,
    rails: [
      [V(L.x0, L.y, L.z0), V(L.x1, L.y, L.z0)],
      [V(L.x0, L.y, L.z0), V(L.x0, L.y, L.z1)],
      [V(L.x1, L.y, L.z0), V(L.x1, L.y, L.z1)],
      [V(L.x0, L.y, L.z1), V(-0.8, L.y, L.z1)],
      [V(0.8, L.y, L.z1), V(L.x1, L.y, L.z1)],
    ],
  });
  // radar2: pedestal + gearbox so the array turns above the 1.0 m rails
  const R2 = V(0, 22.25, -23.7);
  P.tube(radarWhite, V(R2.x, L.y, R2.z), V(R2.x, L.y + 0.55, R2.z), 0.22, 16);
  P.box(radarWhite, 0.72, 0.5, 0.9, R2.x, L.y + 0.8, R2.z);
  P.tube(radarWhite, V(R2.x, L.y + 1.05, R2.z), V(R2.x, R2.y - 0.1, R2.z), 0.16, 14);
  const radar2 = new THREE.Group();
  radar2.name = 'antenna';
  radar2.userData.rpm = 22;
  radar2.position.copy(R2);
  {
    const arr = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 3.34, 4, 10).rotateZ(Math.PI / 2), radarBlue);
    const caps = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.3), radarWhite);
    caps.position.set(1.8, 0, 0);
    const caps2 = caps.clone(); caps2.position.x = -1.8;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.32), radarWhite);
    neck.position.y = -0.14;
    radar2.add(arr, caps, caps2, neck);
  }
  g.add(radar2);
  g.add(marker('radar2', R2.x, R2.y, R2.z));

  // red lamps on posts at the outer front corners (as in the picture)
  for (const s of [-1, 1]) {
    const x = s * (L.x1 - 0.1), z = L.z0 + 0.1;
    P.tube(railBlack, V(x, L.y + 1.0, z), V(x, L.y + 1.2, z), 0.03, 6);
    const lamp = new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12); lamp.translate(x, L.y + 1.32, z); P.add(redLamp, lamp);
    const cap = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12); cap.translate(x, L.y + 1.45, z); P.add(lampBody, cap);
  }

  // ---------------- 4. MIDDLE PLATFORM + X-band radar ----------------
  const M = { y: 24.0, x0: -2.3, x1: 2.3, z0: -24.4, z1: -20.3 };
  platform({
    ...M, braceDrop: 1.0,
    rails: [
      [V(M.x0, M.y, M.z0), V(M.x1, M.y, M.z0)],
      [V(M.x0, M.y, M.z0), V(M.x0, M.y, M.z1)],
      [V(M.x1, M.y, M.z0), V(M.x1, M.y, M.z1)],
    ],
  });
  const R1 = V(0, 25.2, -23.2);
  P.tube(radarWhite, V(R1.x, M.y, R1.z), V(R1.x, M.y + 0.5, R1.z), 0.16, 14);
  P.box(radarWhite, 0.5, 0.38, 0.62, R1.x, M.y + 0.68, R1.z);
  P.tube(radarWhite, V(R1.x, M.y + 0.87, R1.z), V(R1.x, R1.y - 0.08, R1.z), 0.12, 12);
  const radar1 = new THREE.Group();
  radar1.name = 'antenna';
  radar1.userData.rpm = 24;
  radar1.position.copy(R1);
  {
    const arr = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 2.24, 4, 10).rotateZ(Math.PI / 2), radarWhite);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.24), radarWhite);
    neck.position.y = -0.1;
    radar1.add(arr, neck);
  }
  g.add(radar1);
  g.add(marker('radar1', R1.x, R1.y, R1.z));
  for (const s of [-1, 1]) {
    const x = s * (M.x1 - 0.1), z = M.z0 + 0.1;
    P.tube(railBlack, V(x, M.y + 1.0, z), V(x, M.y + 1.2, z), 0.03, 6);
    const lamp = new THREE.CylinderGeometry(0.08, 0.08, 0.2, 12); lamp.translate(x, M.y + 1.3, z); P.add(redLamp, lamp);
    const cap = new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12); cap.translate(x, M.y + 1.42, z); P.add(lampBody, cap);
  }
  // loudspeaker / whistle under the middle platform, starboard of the ladder
  {
    const hz = MZ - colD(23.4) / 2;
    P.tube(railBlack, V(0.5, 23.4, hz), V(0.5, 23.4, hz - 0.2), 0.03, 6);
    const horn = new THREE.CylinderGeometry(0.17, 0.06, 0.34, 14, 1, true);
    horn.rotateX(-Math.PI / 2);
    horn.translate(0.5, 23.4, hz - 0.37);
    P.add(white, horn);
    g.add(marker('whistle', 0.5, 23.4, hz - 0.37));
  }

  // ---------------- 5. LIGHT BAR ----------------
  const BY = 25.8, BX = 2.6;
  P.box(mastGrey, BX * 2, 0.14, 0.14, 0, BY, MZ);
  for (const s of [-1, 1]) P.tube(mastGrey, V(s * colW(24.7) / 2, 24.7, MZ), V(s * (BX - 0.3), BY - 0.07, MZ), 0.045, 6);
  for (const s of [-1, 1]) {
    // red lamps hanging under the bar ends, white lamps inboard on top
    const xe = s * (BX - 0.08);
    P.tube(lampBody, V(xe, BY - 0.07, MZ), V(xe, BY - 0.25, MZ), 0.02, 5);
    const rl = new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12); rl.translate(xe, BY - 0.37, MZ); P.add(redLamp, rl);
    const rc = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12); rc.translate(xe, BY - 0.25, MZ); P.add(lampBody, rc);
    const xw = s * 1.4;
    const wl = new THREE.SphereGeometry(0.1, 12, 8); wl.translate(xw, BY + 0.2, MZ); P.add(whiteLamp, wl);
    const wb = new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10); wb.translate(xw, BY + 0.1, MZ); P.add(lampBody, wb);
  }
  // forward masthead light on a bracket standing out in front of the ladder
  {
    const y = 26.4, face = MZ - colD(y) / 2;
    P.box(railBlack, 0.08, 0.06, 0.6, 0.32, y - 0.15, face - 0.25);        // bracket arm (starboard of the ladder)
    P.box(railBlack, 0.4, 0.05, 0.08, 0.14, y - 0.15, face - 0.52);
    const l = new THREE.CylinderGeometry(0.09, 0.09, 0.24, 12); l.translate(0, y, -21.95); P.add(whiteLamp, l);
    const c = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12); c.translate(0, y + 0.14, -21.95); P.add(lampBody, c);
    const b = new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12); b.translate(0, y - 0.14, -21.95); P.add(lampBody, b);
    g.add(marker('mastheadFwd', 0, y, -21.95));
  }
  // RAM all-round lights (red-white-red) on brackets on the AFT face, one vertical line, 2 m apart
  for (const [name, y, mat] of [['ramTop', 27.4, redLamp], ['ramMid', 25.4, whiteLamp], ['ramBottom', 23.4, redLamp]]) {
    const face = MZ + colD(y) / 2;
    P.box(railBlack, 0.06, 0.06, 0.24, 0, y - 0.16, face + 0.1);
    const l = new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12); l.translate(0, y, -20.2); P.add(mat, l);
    const c = new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12); c.translate(0, y + 0.13, -20.2); P.add(lampBody, c);
    const b = new THREE.CylinderGeometry(0.1, 0.1, 0.04, 12); b.translate(0, y - 0.13, -20.2); P.add(lampBody, b);
    g.add(marker(name, 0, y, -20.2));
  }

  // ---------------- 6. TOP PLATFORM, YARD ARM, TOPMAST ----------------
  const T = { y: TOP_DECK, x0: -1.7, x1: 1.7, z0: -22.7, z1: -19.3 };
  platform({
    ...T, braceDrop: 1.3,
    rails: [
      [V(T.x0, T.y, T.z0), V(T.x1, T.y, T.z0)],
      [V(T.x0, T.y, T.z1), V(T.x1, T.y, T.z1)],
      [V(T.x0, T.y, T.z0), V(T.x0, T.y, T.z1)],
      [V(T.x1, T.y, T.z0), V(T.x1, T.y, T.z1)],
    ],
  });
  // taller cage: extra top rail at 1.1 m on the same posts' line
  for (const [a, b] of [[V(T.x0, 0, T.z0), V(T.x1, 0, T.z0)], [V(T.x0, 0, T.z1), V(T.x1, 0, T.z1)],
    [V(T.x0, 0, T.z0), V(T.x0, 0, T.z1)], [V(T.x1, 0, T.z0), V(T.x1, 0, T.z1)]]) {
    P.tube(railBlack, a.clone().setY(T.y + 1.1), b.clone().setY(T.y + 1.1), 0.022, 6);
  }
  for (const [x, z] of [[T.x0, T.z0], [T.x1, T.z0], [T.x0, T.z1], [T.x1, T.z1]]) P.tube(railBlack, V(x, T.y + 1.0, z), V(x, T.y + 1.1, z), 0.025, 6);

  // Yard arm just under the top deck, reaching x ±3.8, with braces to the column
  const YY = 28.35 - 0.5, YX = 3.8;           // yard at y 27.85 (under the deck edge), brace below
  P.box(railBlack, YX * 2, 0.12, 0.12, 0, YY, MZ);
  for (const s of [-1, 1]) {
    P.tube(railBlack, V(s * colW(26.6) / 2, 26.6, MZ), V(s * (YX - 0.4), YY - 0.06, MZ), 0.04, 6);
    // GNSS post on the yard end
    P.tube(railBlack, V(s * 3.3, YY, MZ), V(s * 3.3, 28.65, MZ), 0.035, 8);
  }
  // GNSS (DGPS) mushroom domes on the yard ends
  for (const [name, s] of [['dgps1', -1], ['dgps2', 1]]) {
    const x = s * 3.3;
    const base = new THREE.CylinderGeometry(0.1, 0.12, 0.12, 14); base.translate(x, 28.71, MZ); P.add(domeWhite, base);
    const dome = new THREE.SphereGeometry(0.16, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.translate(x, 28.77, MZ); P.add(domeWhite, dome);
    g.add(marker(name, x, 28.85, MZ));
  }
  // tall whips on the yard ends (outboard of the GNSS domes)
  for (const s of [-1, 1]) {
    P.tube(railBlack, V(s * 3.75, YY, MZ), V(s * 3.75, YY + 0.4, MZ), 0.04, 6);
    P.tube(white, V(s * 3.75, YY + 0.4, MZ), V(s * 3.75, YY + 5.2, MZ), 0.018, 5);
  }

  // Wind sensors: L-arms from the top rail out past the cage, vane + cups on each
  for (const [name, s] of [['anemo1', -1], ['anemo2', 1]]) {
    const x = s * 1.7;
    P.tube(railBlack, V(s * 1.2, T.y + 1.1, T.z0), V(s * 1.2, 29.6, T.z0), 0.03, 6);
    P.tube(railBlack, V(s * 1.2, 29.6, T.z0), V(x, 29.6, MZ), 0.03, 6);
    P.tube(railBlack, V(x, 29.6, MZ), V(x, 29.82, MZ), 0.025, 6);
    const head = new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10); head.translate(x, 29.87, MZ); P.add(domeWhite, head);
    g.add(marker(name, x, 29.9, MZ));
    // cups (spin) — 3 arms with half-sphere cups, above the head
    const cups = new THREE.Group();
    cups.name = 'cups';
    cups.position.set(x, 30.02, MZ);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4).rotateZ(Math.PI / 2), lampBody);
      arm.position.set(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1);
      arm.rotation.y = -a;
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(Math.PI / 2), lampBody);
      cup.position.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2);
      cup.rotation.y = -a;
      cups.add(arm, cup);
    }
    g.add(cups);
    // vane (turns into the wind) just below the cups
    const vane = new THREE.Group();
    vane.name = 'vane';
    vane.position.set(x, 29.93, MZ);
    const vb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5).rotateX(Math.PI / 2), lampBody);
    vb.position.z = 0.08;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.12, 0.14), lampBody);
    fin.position.z = 0.26;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 8).rotateX(-Math.PI / 2), lampBody);
    nose.position.z = -0.16;
    vane.add(vb, fin, nose);
    g.add(vane);
  }

  // Topmast: tripod from the top deck to y 30.8, then a pole to y 32.6, small cross + lamps, lightning rod
  const tmZ = MZ + 0.3;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    P.tube(railBlack, V(Math.cos(a) * 0.55, T.y, tmZ + Math.sin(a) * 0.55), V(0, 30.8, tmZ), 0.04, 6);
  }
  P.tube(railBlack, V(0, 30.6, tmZ), V(0, 32.4, tmZ), 0.05, 8);
  P.tube(railBlack, V(0, 32.4, tmZ), V(0, 33.0, tmZ), 0.012, 5);             // lightning rod
  P.box(railBlack, 1.4, 0.06, 0.06, 0, 31.4, tmZ);
  for (const s of [-1, 1]) {
    const l = new THREE.SphereGeometry(0.07, 10, 8); l.translate(s * 0.62, 31.52, tmZ); P.add(whiteLamp, l);
    P.tube(white, V(s * 0.68, 31.43, tmZ), V(s * 0.68, 33.2, tmZ), 0.012, 5); // short whips on the cross
  }
  const topLamp = new THREE.SphereGeometry(0.08, 10, 8); topLamp.translate(0, 32.47, tmZ); P.add(whiteLamp, topLamp);

  // Small white domes (AIS / satellite compass / GPS) and short antennas on the cage corners
  for (const [x, z, h, r] of [[-1.55, T.z0 + 0.15, 0.45, 0.09], [1.55, T.z0 + 0.15, 0.6, 0.11], [-1.55, T.z1 - 0.15, 0.3, 0.07]]) {
    P.tube(railBlack, V(x, T.y + 1.1, z), V(x, T.y + 1.1 + h, z), 0.025, 6);
    const c = new THREE.CylinderGeometry(r, r, r * 2.6, 14); c.translate(x, T.y + 1.1 + h + r * 1.3, z); P.add(domeWhite, c);
    const d = new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); d.translate(x, T.y + 1.1 + h + r * 2.6, z); P.add(domeWhite, d);
  }
  P.tube(white, V(1.55, T.y + 1.1, T.z1 - 0.15), V(1.55, T.y + 3.4, T.z1 - 0.15), 0.014, 5);
  P.tube(white, V(-0.9, T.y + 1.1, T.z1), V(-0.9, T.y + 2.6, T.z1), 0.014, 5);

  // ---------------- 7. WIRE STAYS from the yard ends to the roof ----------------
  for (const s of [-1, 1]) {
    const top = V(s * (YX - 0.1), YY, MZ);
    for (const z of [-27.5, -14.5]) {
      const foot = V(s * 7.4, ROOF, z);
      P.tube(wire, top, foot, 0.012, 4);
      P.box(railBlack, 0.12, 0.08, 0.12, foot.x, ROOF + 0.04, foot.z);   // deck eye
    }
    // halyards from the topmast cross to the yard ends
    P.tube(wire, V(s * 0.68, 31.4, tmZ), V(s * (YX - 0.1), YY + 0.06, MZ), 0.008, 3);
  }

  // ---------------- 8. EXTRAS (Claude, 20 Dec — Harsh's choice) ----------------
  addDeckFloodlightsAndCctv(g, P, { white, railBlack, lampBody, whiteLamp, V, MZ, TOP_DECK, L });
  addSafetyFittings(g, P, { white, railBlack, yellow, V, MZ, LZ, colD, colW, HOUSE_TOP, TOP_DECK, L, M });
  addMastHouseMachinery(P, { white, railBlack, lampBody, V, ROOF, HOUSE_TOP, MZ, HW, HD });

  P.build(g);
  return g;
}

// -----------------------------------------------------------------------------
// Deck floodlights + CCTV. Floodlights on the TOP platform's aft rail, aimed aft and down
// at the cargo deck; markers 'mastFloodPort' / 'mastFloodStbd' (the simulator can put real
// spot lamps there at night). Two CCTV cameras on the lower platform's aft corners look
// aft over the deck. GUESS sizes.
// -----------------------------------------------------------------------------
function addDeckFloodlightsAndCctv(g, P, c) {
  const { white, railBlack, lampBody, whiteLamp, V, MZ, TOP_DECK, L } = c;
  const aim = new THREE.Vector3(0, 2.0, 15.0);          // middle of the cargo deck
  for (const [name, s] of [['mastFloodPort', -1], ['mastFloodStbd', 1]]) {
    const pos = new THREE.Vector3(s * 1.15, TOP_DECK + 0.75, -19.05);
    // bracket from the aft rail
    P.box(railBlack, 0.06, 0.06, 0.3, pos.x, TOP_DECK + 0.95, -19.18);
    P.box(railBlack, 0.06, 0.3, 0.06, pos.x, TOP_DECK + 0.82, -19.05);
    // lamp housing turned to look at the deck (housing built facing +Z, then aimed)
    const lamp = new THREE.Group();
    lamp.position.copy(pos);
    lamp.lookAt(aim.clone().setX(pos.x * 3));
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.18), lampBody);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.24), whiteLamp);
    lens.position.z = 0.092;
    const fins = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.06), railBlack);
    fins.position.z = -0.12;
    const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 4, 12, Math.PI), railBlack);
    yoke.rotation.z = Math.PI;
    lamp.add(body, lens, fins, yoke);
    g.add(lamp);
    const m = new THREE.Object3D();
    m.name = name;
    m.position.copy(pos);
    m.lookAt(aim.clone().setX(pos.x * 3));
    g.add(m);
  }
  // CCTV cameras on the lower platform's aft corners
  for (const s of [-1, 1]) {
    const x = s * (L.x1 - 0.1), z = L.z1 - 0.05, y = L.y + 1.05;
    P.box(railBlack, 0.05, 0.05, 0.22, x, y - 0.02, z + 0.08);
    const cam = new THREE.Group();
    cam.position.set(x, y + 0.08, z + 0.2);
    cam.lookAt(x * 1.5, 2.0, 12.0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.34), white);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.4), white);
    hood.position.set(0, 0.075, 0.03);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), lampBody);
    glass.position.z = 0.171;
    cam.add(housing, hood, glass);
    g.add(cam);
  }
}

// -----------------------------------------------------------------------------
// Safety fittings: fall-arrest rail up the middle of the mast ladder, a radar isolator
// (safety) switch box next to each radar, and RADAR RADIATION HAZARD signs on the front
// rails of both radar platforms. GUESS sizes.
// -----------------------------------------------------------------------------
function makeHazardSignTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 192;
  const x = cv.getContext('2d');
  x.fillStyle = '#f2c200'; x.fillRect(0, 0, 256, 192);
  x.strokeStyle = '#111'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 184);
  // warning triangle with a radar "beam" symbol
  x.beginPath(); x.moveTo(128, 18); x.lineTo(198, 118); x.lineTo(58, 118); x.closePath();
  x.lineWidth = 7; x.stroke();
  x.fillStyle = '#111';
  x.beginPath(); x.arc(128, 98, 7, 0, Math.PI * 2); x.fill();
  x.lineWidth = 4;
  for (const r of [16, 27]) { x.beginPath(); x.arc(128, 98, r, -Math.PI * 0.85, -Math.PI * 0.15); x.stroke(); }
  x.font = 'bold 22px sans-serif'; x.textAlign = 'center';
  x.fillText('RADAR', 128, 146);
  x.font = 'bold 17px sans-serif';
  x.fillText('RADIATION HAZARD', 128, 172);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function addSafetyFittings(g, P, c) {
  const { white, railBlack, yellow, V, MZ, LZ, colD, colW, HOUSE_TOP, TOP_DECK, L, M } = c;
  // fall-arrest rail: a steel C-rail fixed to the middle of every rung
  P.box(railBlack, 0.05, TOP_DECK + 1.0 - HOUSE_TOP - 0.2, 0.04, 0, (HOUSE_TOP + 0.2 + TOP_DECK + 1.0) / 2, LZ - 0.035);
  // isolator switch boxes on the column side beside each radar platform (port side)
  for (const y of [L.y + 1.1, M.y + 1.1]) {
    const x = -colW(y) / 2 - 0.09, z = MZ - 0.15;
    P.box(yellow, 0.16, 0.36, 0.28, x, y, z);
    P.box(railBlack, 0.04, 0.12, 0.05, x - 0.1, y + 0.02, z);                  // red-handled switch (dark base)
    const h = new THREE.BoxGeometry(0.03, 0.03, 0.12); h.translate(x - 0.13, y + 0.06, z);
    P.add(new THREE.MeshStandardMaterial({ color: 0xc0262a, roughness: 0.4 }), h);
    P.tube(railBlack, V(x, y - 0.18, z), V(x, y - 0.95, z), 0.02, 5);            // conduit down to the deck
  }
  // RADAR RADIATION HAZARD signs on the front rails (starboard of the radar)
  const signMat = new THREE.MeshStandardMaterial({ map: makeHazardSignTexture(), roughness: 0.6, side: THREE.DoubleSide });
  for (const [y, z] of [[L.y, L.z0], [M.y, M.z0]]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.36), signMat);
    sign.position.set(1.25, y + 0.72, z - 0.03);
    sign.rotation.y = Math.PI;                                                  // faces forward (-Z)
    g.add(sign);
  }
}

// -----------------------------------------------------------------------------
// Mast house machinery: an air-conditioning condenser with two fan grilles on the aft wall,
// louvred vents high on both side walls, junction boxes and cable conduits running from the
// house up into the mast. GUESS sizes.
// -----------------------------------------------------------------------------
function addMastHouseMachinery(P, c) {
  const { white, railBlack, lampBody, V, ROOF, HOUSE_TOP, MZ, HW, HD } = c;
  const aftFace = MZ + HD;                       // -19.0
  // A/C condenser on four short legs against the aft wall (port side, clear of the stbd ladder)
  const ax = -1.15, az = aftFace + 0.42;
  for (const dx of [-0.6, 0.6]) for (const dz of [-0.25, 0.25]) P.tube(railBlack, V(ax + dx, ROOF, az + dz), V(ax + dx, ROOF + 0.25, az + dz), 0.025, 5);
  P.box(white, 1.4, 0.85, 0.62, ax, ROOF + 0.25 + 0.425, az);
  for (const dx of [-0.34, 0.34]) {
    const ring = new THREE.TorusGeometry(0.26, 0.025, 6, 20); ring.translate(ax + dx, ROOF + 0.7, az + 0.32); P.add(railBlack, ring);
    const hub = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10); hub.rotateX(Math.PI / 2); hub.translate(ax + dx, ROOF + 0.7, az + 0.32); P.add(railBlack, hub);
    for (let k = 0; k < 4; k++) {                                  // grille bars
      const bar = new THREE.BoxGeometry(0.5, 0.012, 0.012);
      bar.rotateZ((k * Math.PI) / 4);
      bar.translate(ax + dx, ROOF + 0.7, az + 0.33);
      P.add(railBlack, bar);
    }
  }
  // pipes from the condenser into the house wall
  P.tube(railBlack, V(ax + 0.55, ROOF + 0.5, az - 0.31), V(ax + 0.55, ROOF + 0.5, aftFace + 0.02), 0.025, 6);
  P.tube(railBlack, V(ax + 0.4, ROOF + 0.4, az - 0.31), V(ax + 0.4, ROOF + 0.4, aftFace + 0.02), 0.02, 6);
  // louvred vents high on both side walls, forward of the side doors
  for (const s of [-1, 1]) {
    const x = s * (HW + 0.03), z = MZ - 1.1;
    P.box(railBlack, 0.04, 0.5, 0.8, x, ROOF + 2.05, z);
    for (let i = 0; i < 6; i++) {
      const sl = new THREE.BoxGeometry(0.05, 0.03, 0.74);
      sl.rotateZ(s * 0.6);
      sl.translate(x + s * 0.03, ROOF + 1.85 + i * 0.08, z);
      P.add(white, sl);
    }
  }
  // junction boxes + conduits on the aft wall, conduits running up the wall into the mast column
  for (const [x, y] of [[0.5, ROOF + 1.6], [1.0, ROOF + 1.2]]) {
    P.box(white, 0.3, 0.36, 0.14, x, y, aftFace + 0.07);
    P.box(lampBody, 0.06, 0.06, 0.03, x, y - 0.1, aftFace + 0.15);
  }
  for (const x of [0.42, 0.58]) {
    P.tube(railBlack, V(x, ROOF + 1.78, aftFace + 0.05), V(x, HOUSE_TOP - 0.05, aftFace + 0.05), 0.018, 5);
    P.tube(railBlack, V(x, HOUSE_TOP - 0.05, aftFace + 0.05), V(x * 0.3, HOUSE_TOP + 0.02, MZ + 0.62), 0.018, 5);
  }
}
