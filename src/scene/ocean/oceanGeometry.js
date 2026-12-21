// =============================================================
// oceanGeometry.js — level-of-detail sea mesh with no cracks.
// (Gemini Reply 1; rebuilt by Claude 20 Dec 2026: the first version left
//  thin gaps between the rings that showed as light-blue lines.)
//
// In simple English:
// Near the ship we want small triangles (0.5–1 m) so wave crests look
// smooth; far away small triangles are wasted. So the sea is made of
// square rings, one inside the other: fine in the middle, coarser outside,
// and a big flat horizon plane beyond the last ring.
//
// No gaps between rings:
//  - every ring is lined up on the SAME grid (the coarsest step), so the
//    edge points of one ring sit exactly on the edge points of the next;
//  - the last strip of each ring is a "zip": its inner edge has the ring's
//    own small spacing and its outer edge has the NEXT ring's bigger spacing.
//    Points at the same place get the same wave height in the shader, so
//    the surface is closed (no T-junction cracks).
// The whole set moves with the ship in jumps of the coarsest step, so the
// grid points always land on the same places in the world and the waves
// never "swim".
// =============================================================

import * as THREE from 'three';

const roundUp = (v, m) => Math.ceil(v / m - 1e-9) * m;

// Points round a square of half-size h, every `step` metres, starting at the
// (-h, -h) corner and going round. Returns [[x, z, t], ...], t = 0..1 along the loop.
function squareLoop(h, step) {
  const n = Math.round((2 * h) / step);          // points per side
  const pts = [];
  const side = (k, i) => {
    const a = -h + i * step;
    if (k === 0) return [a, -h];                 // north-ish edge, x increasing
    if (k === 1) return [h, a];                  // east edge, z increasing
    if (k === 2) return [-a, h];                 // south edge, x decreasing
    return [-h, -a];                             // west edge, z decreasing
  };
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) {
    const [x, z] = side(k, i);
    pts.push([x, z, (k * n + i) / (4 * n)]);
  }
  return pts;
}

// Triangles between two closed square loops (inner fine, outer coarse).
function zip(add, tri, inner, outer) {
  const ia = inner.map(([x, z]) => add(x, z));
  const oa = outer.map(([x, z]) => add(x, z));
  let i = 0, o = 0;
  const ni = inner.length, no = outer.length;
  while (i < ni || o < no) {
    const ti = i < ni ? (i + 1) / ni : 2;        // t of the NEXT point on each loop
    const to = o < no ? (o + 1) / no : 2;
    if (ti <= to) { tri(ia[i % ni], oa[o % no], ia[(i + 1) % ni]); i++; }
    else { tri(ia[i % ni], oa[o % no], oa[(o + 1) % no]); o++; }
  }
}

// One ring: fine grid from hole hIn to hMid, then a zip strip from hMid to hOut.
function buildRing(hIn, hMid, hOut, step, outerStep) {
  const pos = [], idx = [];
  const key = new Map();
  const add = (x, z) => {
    const k = `${Math.round(x * 100)},${Math.round(z * 100)}`;
    let v = key.get(k);
    if (v === undefined) { v = pos.length / 3; pos.push(x, 0, z); key.set(k, v); }
    return v;
  };
  // Winding: counter-clockwise seen from above, so the top is the front face.
  const tri = (a, b, c) => idx.push(a, c, b);

  const n = Math.round((2 * hMid) / step);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x0 = -hMid + i * step, z0 = -hMid + j * step;
    const xc = x0 + step / 2, zc = z0 + step / 2;
    if (hIn > 0 && Math.abs(xc) < hIn && Math.abs(zc) < hIn) continue;   // hole for the finer ring
    const a = add(x0, z0), b = add(x0 + step, z0), c = add(x0, z0 + step), d = add(x0 + step, z0 + step);
    tri(a, b, d); tri(a, d, c);
  }
  zip(add, tri, squareLoop(hMid, step), squareLoop(hOut, outerStep));

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// Flat horizon: zip from the last ring's edge out to the big square.
function buildHorizon(hIn, inStep, hOut) {
  const pos = [], idx = [];
  const add = (x, z) => { pos.push(x, 0, z); return pos.length / 3 - 1; };
  const tri = (a, b, c) => idx.push(a, c, b);
  zip(add, tri, squareLoop(hIn, inStep), squareLoop(hOut, hOut / 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/**
 * ringSpecs: [{ radius, step }, ...] from fine to coarse (CONFIG.ocean.quality[q].rings).
 * Each step must divide the next one (0.5, 1, 4, 16 ...). Radii are rounded up to fit.
 * Returns { group, rings, vertexCount, snapTo(x, z), dispose() }.
 */
export function buildOceanLodRings(ringSpecs, outerRadius, material) {
  const group = new THREE.Group();
  group.name = 'oceanLodRings';
  const rings = [];
  const extents = [];                                    // [{ half, step }] for the shader's chop fade
  let vertexCount = 0;
  const steps = ringSpecs.map((r) => r.step);
  const edgeStep = steps[steps.length - 1] * 4;          // spacing where the last ring meets the horizon
  const snapStep = edgeStep;                             // everything moves in jumps of this
  let hIn = 0;
  for (let i = 0; i < ringSpecs.length; i++) {
    const step = steps[i];
    const outerStep = i + 1 < steps.length ? steps[i + 1] : edgeStep;
    const hOut = roundUp(Math.max(ringSpecs[i].radius, hIn + 2 * outerStep), snapStep);
    const hMid = hOut - outerStep;
    const geom = buildRing(hIn, hMid, hOut, step, outerStep);
    const mesh = new THREE.Mesh(geom, material);
    mesh.name = `oceanRing_${i}`;
    mesh.frustumCulled = false;
    group.add(mesh);
    rings.push(mesh);
    vertexCount += geom.attributes.position.count;
    extents.push({ half: hOut, step });
    hIn = hOut;
  }
  const hz = new THREE.Mesh(buildHorizon(hIn, edgeStep, roundUp(outerRadius, snapStep)), material);
  hz.name = 'oceanOuterHorizon';
  hz.frustumCulled = false;
  group.add(hz);
  rings.push(hz);
  vertexCount += hz.geometry.attributes.position.count;

  function snapTo(x, z) {
    group.position.set(Math.round(x / snapStep) * snapStep, 0, Math.round(z / snapStep) * snapStep);
  }
  function dispose() { for (const m of rings) m.geometry.dispose(); }
  return { group, rings, extents, snapStep, vertexCount, snapTo, dispose };
}
