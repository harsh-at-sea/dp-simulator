// =============================================================
// hullMarks.js — markings painted on the hull side:
//   ship's name at the bow, draught marks at bow and stern,
//   the Plimsoll (load line) mark midships, and the anchor pockets.
//
// Each mark is a "decal": a small patch of mesh that sits 3 cm off the
// hull surface and follows its curve exactly (it uses the same
// halfBreadthAt() formula as the hull), with a canvas texture on it.
// Built in SHIP AXES (x forward, y starboard, z down).
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import * as S from './hullShape.js';
import { DRAUGHT_Z_TOP, DRAUGHT_Z_BOTTOM, PLIMSOLL_W, PLIMSOLL_Z_TOP, PLIMSOLL_Z_BOTTOM } from './hullTextures.js';

const H = CONFIG.hull;
const OFFSET = 0.03;   // m, gap between decal and hull (stops flickering)

// A patch of hull side from x0..x1 and z0 (top) .. z1 (bottom), on one side.
// Text must read left-to-right for someone looking at that side:
//   starboard side -> the bow is on the viewer's right, so u grows with x
//   port side      -> the bow is on the viewer's left,  so u grows towards the stern
function sidePatch(x0, x1, z0, z1, side, texZTop = z0, texZBottom = z1) {
  const nx = 24, nz = 24;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nx; i++) {
    const x = x0 + ((x1 - x0) * i) / nx;
    for (let j = 0; j <= nz; j++) {
      const z = z0 + ((z1 - z0) * j) / nz;
      pos.push(x, side * (S.halfBreadthAt(x, z) + OFFSET), z);
      const u = side > 0 ? (x - x0) / (x1 - x0) : (x1 - x) / (x1 - x0);
      const v = (texZBottom - z) / (texZBottom - texZTop);
      uv.push(u, v);
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = i * (nz + 1) + j, b = (i + 1) * (nz + 1) + j, c = b + 1, d = a + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Face outward (towards this side)
  const n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, Math.floor(pos.length / 6));
  if (n.y * side < 0) {
    const ix = g.index.array;
    for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    g.computeVertexNormals();
  }
  return g;
}

export function addHullMarks(frame, mats) {
  for (const side of [1, -1]) {
    // Ship's name on the forecastle side, 1.2 m tall letters (GUESS position)
    frame.add(new THREE.Mesh(sidePatch(23.0, 33.0, -3.6, -2.4, side), mats.nameDecal));

    // Forward draught marks near the stem
    const xf = 34.0;
    frame.add(new THREE.Mesh(
      sidePatch(xf - 0.4, xf + 0.4, DRAUGHT_Z_TOP, Math.min(DRAUGHT_Z_BOTTOM, S.keelZ(xf + 0.4) - 0.1), side, DRAUGHT_Z_TOP, DRAUGHT_Z_BOTTOM),
      mats.draught));

    // Aft draught marks near the transom (only where there is hull below them)
    const xa = -37.2;
    frame.add(new THREE.Mesh(
      sidePatch(xa - 0.4, xa + 0.4, DRAUGHT_Z_TOP, Math.min(DRAUGHT_Z_BOTTOM, S.keelZ(xa - 0.4) - 0.1), side, DRAUGHT_Z_TOP, DRAUGHT_Z_BOTTOM),
      mats.draught));

    // Plimsoll mark midships, load lines on the forward side
    const x0 = side > 0 ? -0.35 : -(PLIMSOLL_W - 0.35);
    frame.add(new THREE.Mesh(sidePatch(x0, x0 + PLIMSOLL_W, PLIMSOLL_Z_TOP, PLIMSOLL_Z_BOTTOM, side),
      side > 0 ? mats.plimsollStbd : mats.plimsollPort));

    // Anchor pocket (dark recess behind the anchor)
    const a = H.anchor;
    frame.add(new THREE.Mesh(sidePatch(a.x - 0.85, a.x + 0.85, -a.heightAboveWL - 1.25, -a.heightAboveWL + 1.25, side), mats.pocket));
  }
}
