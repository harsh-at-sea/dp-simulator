// =============================================================
// hull.js — builds the 3D hull of the PSV.
//
// Everything here is built in SHIP AXES (x forward, y starboard, z down,
// origin midships on the waterline) inside a "ship frame" group that turns
// ship axes into Three.js axes (see utils/coords.js).
//
// How the shell is made ("lofting"):
//   1. Take ~170 stations (cross-sections) along the length (hullShape.js).
//   2. Each station is a list of ~39 points from the keel up to the bulwark top.
//   3. Join point j of station i to point j of station i+1 with two triangles.
//      All those triangles together make one smooth skin.
//   4. Do it for starboard, mirror it for port, and merge into one geometry.
// =============================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config.js';
import { createShipFrame } from '../utils/coords.js';
import * as S from './hullShape.js';
import { shellUV, makeHullMaterials, TRANSOM_Y_HALF, TRANSOM_Z_TOP, TRANSOM_Z_BOTTOM } from './hullTextures.js';
import { addHullFittings } from './hullFittings.js';
import { addHullMarks } from './hullMarks.js';

const H = CONFIG.hull;
const TH = CONFIG.thrusters;

// -------------------------------------------------------------
// Helper: make a mesh skin from a grid of points.
// rows[i][j] = [x, y, z]; triangles join row i to row i+1.
// -------------------------------------------------------------
function gridGeometry(rows, uvOf, keepQuad = () => true) {
  const nCol = rows[0].length;
  const pos = [], uv = [], idx = [];
  for (const row of rows) {
    for (const [x, y, z] of row) {
      pos.push(x, y, z);
      uv.push(...uvOf(x, y, z));
    }
  }
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < nCol - 1; j++) {
      if (!keepQuad(i, j)) continue;
      const a = i * nCol + j, b = (i + 1) * nCol + j, c = (i + 1) * nCol + j + 1, d = i * nCol + j + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Helper: make sure a surface faces OUTWARD. We look at the normal of one
// vertex we know, and if it points the wrong way we reverse every triangle.
function faceOutward(geom, vertexIndex, outwardDir) {
  geom.computeVertexNormals();
  const n = new THREE.Vector3().fromBufferAttribute(geom.attributes.normal, vertexIndex);
  if (n.dot(outwardDir) < 0) {
    const ix = geom.index.array;
    for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    geom.index.needsUpdate = true;
    geom.computeVertexNormals();
  }
  return geom;
}

// -------------------------------------------------------------
// 1. SHELL (one side). side = +1 starboard, -1 port.
// Holes are cut in the side for the two bow tunnel thrusters.
// -------------------------------------------------------------
function buildShellSide(side) {
  const xs = S.stationList();
  const rows = xs.map((x) => S.stationPoints(x).map(([y, z]) => [x, side * y, z]));

  const tunnels = [TH.bowTunnel1, TH.bowTunnel2].map((t) => ({ x: t.x, z: t.z, r: t.diameter / 2 }));
  const inTunnel = (x, z) => tunnels.find((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < t.r ** 2);

  // Decide which quads to remove (their centre is inside a tunnel hole)
  const nCol = rows[0].length;
  const removed = new Set();
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < nCol - 1; j++) {
      const q = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]];
      const cx = q.reduce((s, p) => s + p[0], 0) / 4;
      const cz = q.reduce((s, p) => s + p[2], 0) / 4;
      if (inTunnel(cx, cz)) removed.add(i * nCol + j);
    }
  }

  // Snap the corner points that lie inside a hole onto the hole's edge,
  // so the openings come out round instead of jagged.
  for (const row of rows) {
    for (const p of row) {
      const t = inTunnel(p[0], p[2]);
      if (t) {
        const ang = Math.atan2(p[2] - t.z, p[0] - t.x);
        p[0] = t.x + t.r * Math.cos(ang);
        p[2] = t.z + t.r * Math.sin(ang);
        p[1] = side * S.halfBreadthAt(p[0], p[2]);
      }
    }
  }

  const g = gridGeometry(rows, (x, y, z) => shellUV(x, z), (i, j) => !removed.has(i * nCol + j));
  // A point midships at the waterline must face to its own side
  const iMid = xs.findIndex((x) => x >= 0);
  return faceOutward(g, iMid * nCol + S.POINTS_BELOW, new THREE.Vector3(0, side, 0));
}

// -------------------------------------------------------------
// 2. BULBOUS BOW: a body of elliptical sections, round at the tip.
// Its back half is hidden inside the hull.
// -------------------------------------------------------------
function buildBulb() {
  const b = H.bulb;
  const nRing = 36, nSeg = 32;
  const rows = [];
  for (let i = 0; i <= nRing; i++) {
    const s = 1 - Math.pow(1 - i / nRing, 1.6);             // more rings near the tip
    const x = b.backX + (b.tipX - b.backX) * s;
    const p = s < 0.5 ? 1 : Math.sqrt(Math.max(0, 1 - ((s - 0.5) / 0.5) ** 2)); // round nose
    const row = [];
    for (let k = 0; k <= nSeg; k++) {
      const phi = (k / nSeg) * Math.PI * 2;
      row.push([x, b.halfWidth * p * Math.cos(phi), b.centreZ + b.halfHeight * p * Math.sin(phi)]);
    }
    rows.push(row);
  }
  const g = gridGeometry(rows, (x, y, z) => shellUV(x, z));
  return faceOutward(g, Math.floor(nRing / 3) * (nSeg + 1), new THREE.Vector3(0, 1, 0));
}

// -------------------------------------------------------------
// 3. CENTRE SKEG: a vertical fin under the stern for course stability.
// Outline drawn in (x, z), then given thickness across the ship.
// -------------------------------------------------------------
function buildSkeg() {
  const shape = new THREE.Shape();
  shape.moveTo(H.midbodyAftX, 6.0);     // front, at keel depth (merges into the hull)
  shape.lineTo(-26, 5.2);               // bottom edge stays deep while the hull rises
  shape.lineTo(-32, 4.4);
  shape.lineTo(-35.5, 2.4);             // aft end meets the flat stern bottom
  shape.lineTo(-35.5, 1.6);             // top edge is hidden inside the hull
  shape.lineTo(H.midbodyAftX, 1.6);
  shape.closePath();
  const t = H.skeg.thickness;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: t - 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2,
  });
  g.rotateX(Math.PI / 2);               // extrusion direction -> across the ship (y)
  g.translate(0, (t - 0.2) / 2, 0);     // centre it on the centreline
  // Re-map texture coordinates so the skeg gets the same red paint as the hull
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let k = 0; k < p.count; k++) uv.setXY(k, ...shellUV(p.getX(k), p.getZ(k)));
  return g;
}

// -------------------------------------------------------------
// 4. TRANSOM: the flat stern plate, from the bottom up to the cargo deck.
// -------------------------------------------------------------
function buildTransom() {
  const x = H.transomX;
  const zDeck = S.deckZ(x);
  const stbd = S.stationPoints(x).filter(([, z]) => z >= 0);   // underwater part of the section
  for (let k = 1; k <= 6; k++) {                                // above water, up to the deck
    const z = (zDeck * k) / 6;
    stbd.push([S.halfBreadthAt(x, z), z]);
  }
  const outline = [...stbd.map(([y, z]) => [y, z]), ...stbd.slice().reverse().map(([y, z]) => [-y, z])];
  const zc = (S.keelZ(x) + zDeck) / 2;
  const pos = [x, 0, zc], uv = [], idx = [];
  const uvOf = (y, z) => [(y + TRANSOM_Y_HALF) / (2 * TRANSOM_Y_HALF), (TRANSOM_Z_BOTTOM - z) / (TRANSOM_Z_BOTTOM - TRANSOM_Z_TOP)];
  uv.push(...uvOf(0, zc));
  outline.forEach(([y, z]) => { pos.push(x, y, z); uv.push(...uvOf(y, z)); });
  // A "fan" of triangles from the centre point to every pair of outline points
  for (let k = 1; k < outline.length; k++) idx.push(0, k, k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return faceOutward(g, 0, new THREE.Vector3(-1, 0, 0));
}

// -------------------------------------------------------------
// 5. DECKS: low cargo deck aft, raised forecastle deck forward,
// and the vertical step (bulkhead) between them.
// -------------------------------------------------------------
function buildDecks() {
  const t = H.bulwarkThickness;
  const xs = S.stationList();
  const deckRows = (list) => list.map((x) => {
    const z = S.deckZ(x);
    const w = Math.max(0.01, S.halfBreadthAt(x, z) - t);
    return [[x, -w, z], [x, 0, z], [x, w, z]];
  });
  const deckUV = (x, y) => [x / 2, y / 2];          // non-slip texture repeats every 2 m
  const aft = gridGeometry(deckRows(xs.filter((x) => x < H.forecastleStartX)), deckUV);
  const fwd = gridGeometry(deckRows(xs.filter((x) => x >= H.forecastleStartX)), deckUV);
  faceOutward(aft, 1, new THREE.Vector3(0, 0, -1));  // decks face UP (= -z in ship axes)
  faceOutward(fwd, 1, new THREE.Vector3(0, 0, -1));

  // Forecastle front bulkhead (the step face, facing aft)
  const x = H.forecastleStartX;
  const zLow = S.deckZ(x - 0.01), zHigh = S.deckZ(x);
  const rows = [];
  for (let k = 0; k <= 4; k++) {
    const z = zLow + ((zHigh - zLow) * k) / 4;
    const w = S.halfBreadthAt(x, z);
    rows.push([[x, -w, z], [x, w, z]]);
  }
  const step = faceOutward(gridGeometry(rows, (px, y, z) => [y / 4, z / 4]), 0, new THREE.Vector3(-1, 0, 0));
  return { aft, fwd, step };
}

// -------------------------------------------------------------
// 6. THRUSTER OPENINGS: bow tunnel tubes and stern pod seats.
// -------------------------------------------------------------
function buildOpenings(mats, frame) {
  // Bow tunnels: a tube right across the ship, its ends exactly on the hull side
  for (const t of [TH.bowTunnel1, TH.bowTunnel2]) {
    const r = t.diameter / 2, n = 48;
    const rows = [];
    const rim = { stbd: [], port: [] };
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2;
      const x = t.x + r * Math.cos(a), z = t.z + r * Math.sin(a);
      const y = S.halfBreadthAt(x, z);
      rows.push([[x, -y, z], [x, y, z]]);
      if (k < n) {
        const xr = t.x + (r + 0.05) * Math.cos(a), zr = t.z + (r + 0.05) * Math.sin(a);
        const yr = S.halfBreadthAt(xr, zr) + 0.03;
        rim.stbd.push(new THREE.Vector3(xr, yr, zr));
        rim.port.push(new THREE.Vector3(xr, -yr, zr));
      }
    }
    frame.add(new THREE.Mesh(gridGeometry(rows, (x, y, z) => [y / 4, x / 4]), mats.dark));
    for (const pts of [rim.stbd, rim.port]) {
      const curve = new THREE.CatmullRomCurve3(pts, true);
      frame.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.07, 8, true), mats.steel));
    }
  }

  // Stern azimuth pods: round steel seats on the flat stern bottom (pods hang here in Level 4)
  const mounts = {};
  for (const [key, p] of [['sternAzimuthPort', TH.sternAzimuthPort], ['sternAzimuthStbd', TH.sternAzimuthStbd]]) {
    const zb = S.bottomZAt(p.x, p.y);
    const seat = new THREE.CylinderGeometry(1.4, 1.5, 0.3, 40);
    seat.rotateX(Math.PI / 2);
    seat.translate(p.x, p.y, zb + 0.1);
    frame.add(new THREE.Mesh(seat, mats.steel));
    mounts[key] = { x: p.x, y: p.y, z: zb + 0.25 };   // underside of the seat, ship axes
  }

  mounts.bowTunnel1 = { ...TH.bowTunnel1 };
  mounts.bowTunnel2 = { ...TH.bowTunnel2 };
  return mounts;
}

// -------------------------------------------------------------
// Build everything and return the ship frame group
// -------------------------------------------------------------
export function createHull() {
  const v = CONFIG.vessel;
  const mats = makeHullMaterials({
    name: v.name, port: v.homePort, loadLineLetters: v.loadLineLetters, freeboard: H.mainDeckAboveWL,
  });
  const frame = createShipFrame();
  frame.name = 'Hull';

  // Shell + bulb + skeg merged into ONE geometry (one draw call, fast).
  // Each part already has smooth normals, so we keep them (no recompute after merging).
  const parts = [buildShellSide(1), buildShellSide(-1), buildBulb(), buildSkeg()]
    .map((g) => (g.index ? g.toNonIndexed() : g));
  const shell = mergeGeometries(parts);
  frame.add(new THREE.Mesh(shell, mats.shell));

  frame.add(new THREE.Mesh(buildTransom(), mats.transom));
  const decks = buildDecks();
  frame.add(new THREE.Mesh(decks.aft, mats.deck));
  frame.add(new THREE.Mesh(decks.fwd, mats.deck));
  frame.add(new THREE.Mesh(decks.step, mats.bulkhead));

  const mounts = buildOpenings(mats, frame);
  addHullFittings(frame, mats);
  addHullMarks(frame, mats);

  // Displacement from the actual hull shape (fresh check for Level 5 physics)
  const volume = S.underwaterVolume();
  const displacementTonnes = (volume * 1.025);   // sea water 1.025 t/m³
  console.log(`Hull: underwater volume ${volume.toFixed(0)} m³ -> displacement ${displacementTonnes.toFixed(0)} t`);

  frame.userData = { mounts, volume, displacementTonnes, deckMaterial: mats.deck };   // deckMaterial: Level 12 wet-deck look
  return frame;
}
