// =============================================================
// wheelhouse.js — the bridge seen from outside: eight sides, windows all
// round that lean OUTWARDS at the top.
//
// Why eight sides: the officer sees forward, sideways and aft with no blind
// corners. Why the lean: light from the consoles is reflected down to the
// deck instead of back into the officer's eyes at night, and spray falls off.
// Eye height on the bridge is about 15 m above the sea.
// Sizes are GUESSES from pictures of this ship type.
// =============================================================

import * as THREE from 'three';
import { Kit, V, offsetPolygon } from '../../utils/kit.js';

export const WH = {
  deckY: 13.2, sillY: 14.02, headY: 15.82, lean: 0.42, roofY: 17.0,
  // corners [x, z] of the inside of the window sill, clockwise from the port front corner
  poly: [[-3.5, -29.45], [3.5, -29.45], [7.65, -23.7], [7.65, -13.6], [5.1, -8.3], [-5.1, -8.3], [-7.65, -13.6], [-7.65, -23.7]],
  panes: [5, 5, 7, 4, 7, 4, 7, 5],                   // windows on each side, starting with the front
  doorSides: { 3: 1, 5: 2 },                          // side number: which bay has the door out to the walkway
};

export function buildWheelhouse(M) {
  const k = new Kit(), P = WH.poly, n = P.length, { deckY, sillY, headY, lean, roofY } = WH;
  const lip = offsetPolygon(P, 0.1), head = offsetPolygon(P, lean), F0 = offsetPolygon(P, 0.95), F1 = offsetPolygon(P, 0.98), F2 = offsetPolygon(P, 0.2), deck = offsetPolygon(P, 0.14);

  // Lower wall, skirting and sill
  k.wall(M.white, lip, deckY - 0.02, lip, sillY - 0.04);
  k.wall(M.dark, deck, deckY - 0.02, deck, deckY + 0.1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = V(lip[i][0], sillY, lip[i][1]), b = V(lip[j][0], sillY, lip[j][1]), c = V(head[j][0], headY, head[j][1]), d = V(head[i][0], headY, head[i][1]);
    const L = a.distanceTo(b), nx = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize(); if (nx.x * (a.x + b.x) + nx.z * (a.z + b.z + 37.8) < 0) nx.negate();
    const N = WH.panes[i], at = (u, v) => a.clone().lerp(b, u).lerp(d.clone().lerp(c, u), v), along = b.clone().sub(a).normalize();
    k.beam(M.white, a.clone().add(V(0, 0.02, 0)), b.clone().add(V(0, 0.02, 0)), 0.14, 0.2, nx, 0.02);            // sill
    k.beam(M.white, d, c, 0.16, 0.18, nx, 0.02);                                                                     // head
    k.cyl(M.frame, a.clone().addScaledVector(nx, 0.24).add(V(0, -0.14, 0)), b.clone().addScaledVector(nx, 0.24).add(V(0, -0.14, 0)), 0.024, 0.024, 8);     // hand rail for the window washer
    for (let q = 0; q <= N; q++) k.cyl(M.frame, at(q / N, 0).add(V(0, -0.14, 0)), at(q / N, 0).addScaledVector(nx, 0.24).add(V(0, -0.14, 0)), 0.014, 0.014, 6);
    k.beam(M.white, at(0, 0), at(0, 1), 0.3, 0.2, nx.clone().add(prevNormal(i)), 0.03);                               // corner post
    for (let q = 0; q < N; q++) {
      const u0 = (q + 0.075 * (q ? 1 : 1.6)) / N, u1 = (q + 1 - 0.075 * (q < N - 1 ? 1 : 1.6)) / N, isDoor = WH.doorSides[i] === q;
      if (q) k.beam(M.white, at(q / N, 0), at(q / N, 1), 0.17, 0.2, nx, 0.02);
      const A = at(u0, 0.05), B = at(u1, 0.05), C = at(u1, 0.95), D = at(u0, 0.95);
      if (isDoor) {
        const mid = a.clone().lerp(b, (q + 0.5) / N); mid.y = deckY; const flat = V(nx.x, 0, nx.z).normalize();
        k.at(mid, flat, () => { k.box(M.white, L / N, 2.62, 0.7, 0, 1.31, 0.12, { b: 0.05 }); k.move(0, 0, 0.47, () => { k.door(M, 0, { h: 1.95, sill: 0.2 }); }); k.box(M.steel, 0.9, 0.05, 0.4, 0, 0.12, 0.65); });
        continue;
      }
      for (const [p, r] of [[A, B], [B, C], [C, D], [D, A]]) k.beam(M.rubber, p.clone().addScaledVector(nx, 0.075), r.clone().addScaledVector(nx, 0.075), 0.045, 0.03, nx, 0.008);     // black gasket
      const quad = nx.dot(new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(D, A))) > 0 ? [A, B, C, D] : [B, A, D, C];
      const sh = (v) => v.clone().addScaledVector(nx, 0.05);
      k.plate(M.glassOut, ...quad.map(sh), 0); k.plate(M.glassIn, ...[quad[1], quad[0], quad[3], quad[2]].map(sh), 0);
      // straight-line wiper: motor box above, rail, arm and blade; a washer nozzle beside it
      if (i !== 2 && i !== 6) {
        const w = 0.1 + 0.55 * (((i * 7 + q * 3) % 5) / 5), top = at((q + 0.1) / N, 1.0).addScaledVector(nx, 0.14), end = at((q + 0.9) / N, 1.0).addScaledVector(nx, 0.14), m = at((q + 0.12 + w) / N, 1.0).addScaledVector(nx, 0.16);
        k.beam(M.dark, top, end, 0.05, 0.05, nx, 0.008); k.at(m, nx, () => { k.box(M.black, 0.14, 0.09, 0.1, 0, 0, 0.02); k.beam(M.rubber, V(0, 0, 0), V(0.03, -0.95, -0.04), 0.018, 0.014, V(0, 0, 1), 0); k.box(M.rubber, 0.014, 0.9, 0.03, 0.035, -0.95, -0.06, { b: 0 }); });
        k.cyl(M.steel, end, end.clone().addScaledVector(nx, 0.06).add(V(0, -0.05, 0)), 0.02, 0.012, 6);
      }
    }
  }
  function prevNormal(i) { const p = (i + n - 1) % n, dx = P[i][0] - P[p][0], dz = P[i][1] - P[p][1], v = V(dz, 0, -dx).normalize(); return v.x * (P[i][0] + P[p][0]) + v.z * (P[i][1] + P[p][1] + 37.8) < 0 ? v.negate() : v; }

  // Roof: soffit under the eaves, short upright, long sloping fascia, grey deck
  for (const inside of [true, false]) k.wall(M.white, head, headY + 0.06, F0, headY + 0.06, { inside });
  k.wall(M.white, F0, headY + 0.06, F1, headY + 0.24); k.wall(M.white, F1, headY + 0.24, F2, roofY + 0.05);
  k.deck(M.grey, offsetPolygon(P, 0.12), roofY, 0.02);
  const rim = [F2, 0.03, F1, headY + 0.24 - roofY - 0.0]; for (const [poly, y, r] of [[rim[0], roofY + 0.05, 0.03], [rim[2], headY + 0.24, 0.026]]) for (let i = 0; i < n; i++) { const j = (i + 1) % n; k.cyl(M.white, V(poly[i][0], y, poly[i][1]), V(poly[j][0], y, poly[j][1]), r, r, 8); k.ball(M.white, V(poly[i][0], y, poly[i][1]), r, 8); }
  for (let i = 0; i < n; i++) { k.cyl(M.white, V(F1[i][0], headY + 0.24, F1[i][1]), V(F2[i][0], roofY + 0.05, F2[i][1]), 0.022, 0.022, 6); const j = (i + 1) % n; for (const q of i % 2 ? [0.5] : [0.33, 0.67]) k.cyl(M.white, V(F1[i][0] + (F1[j][0] - F1[i][0]) * q, headY + 0.245, F1[i][1] + (F1[j][1] - F1[i][1]) * q), V(F2[i][0] + (F2[j][0] - F2[i][0]) * q, roofY + 0.05, F2[i][1] + (F2[j][1] - F2[i][1]) * q), 0.011, 0.011, 5); }   // plate joints
  // soffit lamps over the walkway
  for (const s of [1, -1]) for (const z of [-22, -18.6, -15.2]) k.box(M.lampOff, 0.14, 0.05, 0.5, s * 8.3, headY + 0.04, z);

  // Sidelights with their black screens (COLREG Annex I: matt black inboard screens)
  for (const s of [1, -1]) {
    k.box(M.white, 0.62, 0.06, 1.3, s * 8.82, headY + 0.5, -22.6); k.box(M.black, 0.05, 0.55, 1.3, s * 8.56, headY + 0.8, -22.6); k.box(M.black, 0.55, 0.55, 0.05, s * 8.82, headY + 0.8, -21.98); k.box(M.white, 0.1, 0.4, 1.0, s * 8.5, headY + 0.4, -22.6);
    k.cyl(M.black, V(s * 8.8, headY + 0.53, -22.35), V(s * 8.8, headY + 0.6, -22.35), 0.13, 0.13, 16); k.cyl(M.black, V(s * 8.8, headY + 0.88, -22.35), V(s * 8.8, headY + 0.96, -22.35), 0.14, 0.09, 16);
  }

  // Ship's name on the front of the wheelhouse roof
  const root = k.build('wheelhouse');
  for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 18), s > 0 ? M.greenLens : M.redLens); m.name = s > 0 ? 'sidelightStbd' : 'sidelightPort'; m.position.set(s * 8.8, headY + 0.74, -22.35); root.add(m); }
  const mk = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); root.add(o); };
  mk('bridgeEye', 0, 14.95, -27.4); mk('aftDpEye', 0, 15.3, -9.8);
  return root;
}
