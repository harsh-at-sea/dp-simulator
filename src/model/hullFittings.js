// =============================================================
// hullFittings.js — steelwork fitted to the hull:
//   bulwarks (with stays), bilge keels, rubber fenders,
//   anchors in their pockets, and the stern roller.
// Built in SHIP AXES (x forward, y starboard, z down).
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import * as S from './hullShape.js';
import { shellUV } from './hullTextures.js';

const H = CONFIG.hull;

// Small helper: a strip of quads between two lists of points
function strip(listA, listB, uvOf = (x, y, z) => [x / 4, z / 4]) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < listA.length; i++) {
    for (const p of [listA[i], listB[i]]) { pos.push(...p); uv.push(...uvOf(...p)); }
  }
  for (let i = 0; i < listA.length - 1; i++) {
    const a = 2 * i, b = 2 * i + 1, c = 2 * i + 3, d = 2 * i + 2;
    idx.push(a, d, b, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- Bulwarks: inner face, top cap, end caps and stays ----------
// The OUTER face of the bulwark is the hull shell itself (it runs up to the bulwark top).
function addBulwarks(frame, mats) {
  const t = H.bulwarkThickness;
  const xs = S.stationList();
  const regions = [
    xs.filter((x) => x < H.forecastleStartX),    // cargo deck bulwark
    xs.filter((x) => x >= H.forecastleStartX),   // forecastle bulwark
  ];
  const innerMat = mats.bulwarkIn.clone();
  innerMat.side = THREE.DoubleSide;

  for (const list of regions) {
    for (const side of [1, -1]) {
      const deckIn = [], topIn = [], topOut = [];
      for (const x of list) {
        const zd = S.deckZ(x), zt = S.topZ(x);
        deckIn.push([x, side * (S.halfBreadthAt(x, zd) - t), zd]);
        topIn.push([x, side * (S.halfBreadthAt(x, zt) - t), zt]);
        topOut.push([x, side * S.halfBreadthAt(x, zt), zt]);
      }
      frame.add(new THREE.Mesh(strip(deckIn, topIn), innerMat));     // inner face
      frame.add(new THREE.Mesh(strip(topIn, topOut), innerMat));     // flat top cap
      // End caps (small plates where a bulwark run stops)
      for (const k of [0, list.length - 1]) {
        frame.add(new THREE.Mesh(strip([deckIn[k], topIn[k]], [[deckIn[k][0], side * S.halfBreadthAt(deckIn[k][0], deckIn[k][2]), deckIn[k][2]], topOut[k]]), innerMat));
      }
    }
  }

  // Bulwark stays: triangular brackets every 2.5 m inside the cargo deck bulwark
  const stayShape = new THREE.Shape();
  stayShape.moveTo(0, 0); stayShape.lineTo(0.45, 0); stayShape.lineTo(0, H.bulwarkHeight - 0.05); stayShape.closePath();
  const stayGeo = new THREE.ExtrudeGeometry(stayShape, { depth: 0.08, bevelEnabled: false });
  const positions = [];
  for (let x = H.transomX + 2; x < H.forecastleStartX - 1; x += 2.5) positions.push(x);
  const stays = new THREE.InstancedMesh(stayGeo, mats.bulwarkIn, positions.length * 2);
  const m = new THREE.Matrix4();
  let n = 0;
  for (const x of positions) {
    const zd = S.deckZ(x);
    for (const side of [1, -1]) {
      const y = side * (S.halfBreadthAt(x, zd) - H.bulwarkThickness);
      // The bracket shape is drawn flat: its X = distance inboard, its Y = height.
      // makeBasis turns: shape X -> inboard (-side * y), shape Y -> up (-z), thickness -> along the ship
      m.makeBasis(new THREE.Vector3(0, -side, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(side, 0, 0));
      m.setPosition(x, y, zd);
      stays.setMatrixAt(n++, m);
    }
  }
  frame.add(stays);
}

// ---------- Bilge keels: thin fins on the turn of the bilge, midbody only ----------
// They damp rolling. Each one is a ribbon sticking straight out of the bilge curve.
function addBilgeKeels(frame, mats) {
  const bk = H.bilgeKeel;
  for (const side of [1, -1]) {
    const base = [], tip = [];
    for (let x = bk.fromX; x <= bk.toX + 1e-6; x += 0.5) {
      const a = S.halfBreadthWL(x), b = S.keelZ(x), n = S.sectionPower(x);
      const th = Math.PI / 4;                                  // the middle of the bilge turn
      const y = a * Math.pow(Math.sin(th), 2 / n);
      const z = b * Math.pow(Math.cos(th), 2 / n);
      // Outward direction = gradient of the superellipse (y/a)^n + (z/b)^n
      const gy = (n * Math.pow(y, n - 1)) / Math.pow(a, n);
      const gz = (n * Math.pow(z, n - 1)) / Math.pow(b, n);
      const len = Math.hypot(gy, gz);
      const w = bk.width * Math.min(1, (x - bk.fromX) / 3, (bk.toX - x) / 3);   // tapered ends
      base.push([x, side * y, z]);
      tip.push([x, side * (y + (gy / len) * w), z + (gz / len) * w]);
    }
    frame.add(new THREE.Mesh(strip(base, tip, (x, y, z) => shellUV(x, z)), mats.shellBoth));
  }
}

// ---------- Fenders: a rubber belt along each side ----------
function addFenders(frame, mats) {
  const f = H.fender;
  const z = -f.heightAboveWL;
  for (const side of [1, -1]) {
    const pts = [];
    for (let x = f.fromX; x <= f.toX + 1e-6; x += 1) pts.push(new THREE.Vector3(x, side * (S.halfBreadthAt(x, z) + f.radius * 0.8), z));
    const curve = new THREE.CatmullRomCurve3(pts);
    frame.add(new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 2, f.radius, 10, false), mats.rubber));
    for (const p of [pts[0], pts[pts.length - 1]]) {          // round end caps
      const cap = new THREE.Mesh(new THREE.SphereGeometry(f.radius, 12, 8), mats.rubber);
      cap.position.copy(p);
      frame.add(cap);
    }
  }
}

// ---------- Anchors: a stockless anchor sitting in each bow pocket ----------
function makeAnchor(mat) {
  // Built standing up: local X along the hull, local Y up, local Z out of the hull
  const g = new THREE.Group();
  const shank = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.7, 0.22), mat);
  shank.position.set(0, 0.05, 0.2);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.32), mat);
  crown.position.set(0, -0.85, 0.22);
  g.add(shank, crown);
  for (const s of [1, -1]) {                                   // two flukes pointing up
    const fluke = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 0.14), mat);
    fluke.position.set(s * 0.34, -0.42, 0.26);
    fluke.rotation.z = -s * 0.32;
    g.add(fluke);
  }
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 8, 16), mat);
  shackle.position.set(0, 0.95, 0.2);
  shackle.rotation.y = Math.PI / 2;
  g.add(shackle);
  return g;
}

function addAnchors(frame, mats) {
  const a = H.anchor;
  const z = -a.heightAboveWL;
  for (const side of [1, -1]) {
    const d = 0.01;
    const hx = (S.halfBreadthAt(a.x + d, z) - S.halfBreadthAt(a.x - d, z)) / (2 * d);
    const hz = (S.halfBreadthAt(a.x, z + d) - S.halfBreadthAt(a.x, z - d)) / (2 * d);
    const out = new THREE.Vector3(-hx, 1, -hz);                // outward normal for starboard
    out.y *= side;
    out.normalize();
    const up = new THREE.Vector3(0, 0, -1);                    // up in ship axes
    const along = new THREE.Vector3().crossVectors(up, out).normalize();
    const upOnHull = new THREE.Vector3().crossVectors(out, along).normalize();
    const anchor = makeAnchor(mats.anchor);
    anchor.matrixAutoUpdate = false;
    anchor.matrix.makeBasis(along, upOnHull, out);
    anchor.matrix.setPosition(a.x, side * S.halfBreadthAt(a.x, z), z);
    frame.add(anchor);

    // Hawse pipe opening on the forecastle deck (where the chain goes down)
    const zd = S.deckZ(a.x + 0.4);
    const hawse = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.25, 20), mats.steel);
    hawse.rotation.x = Math.PI / 2;
    hawse.position.set(a.x + 0.4, side * (S.halfBreadthAt(a.x + 0.4, zd) - 1.2), zd - 0.1);
    frame.add(hawse);
  }
}

// ---------- Stern roller (optional, see config) ----------
function addSternRoller(frame, mats) {
  const r = H.sternRoller;
  if (!r.enabled) return;
  const x = H.transomX + 0.1;
  const z = S.deckZ(x) - 0.05;
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(r.radius, r.radius, r.length, 32), mats.roller);
  roller.position.set(x, 0, z);                 // cylinder axis is already along ship y (across the stern)
  frame.add(roller);
  for (const s of [1, -1]) {                    // bearing housings at each end
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 1.2), mats.steel);
    housing.position.set(x + 0.2, s * (r.length / 2 + 0.25), z - 0.1);
    frame.add(housing);
  }
}

export function addHullFittings(frame, mats) {
  addBulwarks(frame, mats);
  addBilgeKeels(frame, mats);
  addFenders(frame, mats);
  addAnchors(frame, mats);
  addSternRoller(frame, mats);
}
