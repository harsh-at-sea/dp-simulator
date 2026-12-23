// =============================================================
// bow.js — the front of the ship above the water:
//   buildBowShell()  the red flared bow plating (one smooth surface)
//   buildBow(M)      the white sloping cap, the foremast, side windows,
//                    mooring openings, anchors, fittings
//
// Why the shape matters: each waterline is fuller than the one below it
// (that is FLARE). When the bow digs into a wave, the flare pushes the water
// outwards instead of letting it run over the deck. The closed cap keeps the
// mooring deck dry. Shape numbers: hullShape.js (GUESSES from pictures of
// this ship type, not a real vessel's lines plan).
// =============================================================

import * as THREE from 'three';
import { Kit, V } from '../../utils/kit.js';
import { BOW, HULL_DIMS, getHalfBreadthAt as hb, getStemZAtY, getSideTopY } from './hullShape.js';

// ---------- The red plating: rows from the waterline to the top edge, columns round the bow ----------
export function buildBowShell() {
  const R = 44, C = 92, P = [], U = [], I = [], n = 2 * C + 1, y0 = HULL_DIMS.bootTopHalfH, zA = BOW.blockAftZ;
  for (let j = 0; j <= R; j++) for (let i = -C; i <= C; i++) {
    const t = 1 - Math.pow(1 - (1 - Math.abs(i) / C), 1) , s = 1 - Math.pow(1 - t, 2.3), v = j / R;    // columns crowd together at the stem
    let y = y0 + (BOW.sideTopY - y0) * v, z = 0;
    for (let k = 0; k < 4; k++) { z = zA + (getStemZAtY(y) - zA) * s; y = y0 + (getSideTopY(z) - y0) * v; }
    const x = i === 0 ? 0 : Math.sign(i) * hb(z, y);
    P.push(x, y, z); U.push(z / 288, y / 32);
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < 2 * C; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

// Put something flat on the curved ship's side. s = +1 starboard, -1 port. Inside fn: x along the side, y up, z out.
export function onSide(k, s, z, y, fn) {
  const e = 0.25, dz = (hb(z + e, y) - hb(z - e, y)) / (2 * e), dy = (hb(z, y + e) - hb(z, y - e)) / (2 * e);
  return k.at(V(s * hb(z, y), y, z), V(s, -dy, -dz), fn);
}

const crownY = (z) => (z > -29.6 ? 13.2 : 13.2 + (11.72 - 13.2) * Math.min(1, (-29.6 - z) / 12.2));       // height of the cap's top deck
const crownK = (z) => { const t = Math.max(0, Math.min(1, (-18 - z) / 20)); return 0.945 - 0.33 * t * t * (3 - 2 * t); };  // its half-width as a share of the ship's

export function buildBow(M) {
  const k = new Kit(), zTip = getStemZAtY(BOW.peakY), zs = [];
  for (let i = 0; i <= 60; i++) zs.push(BOW.blockAftZ + (zTip + 0.02 - BOW.blockAftZ) * (1 - Math.pow(1 - i / 60, 1.7)));
  const E = (z) => { const y = getSideTopY(z); return V(Math.max(0.03, hb(z, y)), y, z); };
  const C = (z) => { const e = E(z); return V(e.x * crownK(z), crownY(z), z); };
  const flip = (p, s) => V(p.x * s, p.y, p.z);

  // ---------- White cap: steep side strip, then a white margin, then the blue-grey anti-slip deck ----------
  for (const s of [1, -1]) {
    k.loft(M.white, zs.map((z) => [flip(E(z), s), flip(C(z), s)]), { flip: s > 0 });
    k.loft(M.white, zs.map((z) => { const c = C(z), m = c.clone(); m.x = Math.max(0, c.x - 0.75); m.y += z > -30 ? 0 : 0.02; return [flip(c, s), flip(m, s)]; }), { flip: s > 0 });
    k.loft(M.blueGrey, zs.map((z) => { const c = C(z); return [V(s * Math.max(0, c.x - 0.75), c.y + (z > -30 ? 0 : 0.02), z), V(0, c.y + (z > -30 ? 0.0 : 0.02 + 0.08 * Math.min(1, c.x / 4)), z)]; }), { flip: s > 0 });
    k.pipe(M.white, zs.map((z) => flip(E(z), s).add(V(0, 0.02, 0))), 0.075, 8, { div: 130 });                     // half-round bar over the joint red / white
    k.pipe(M.frame, zs.map((z) => flip(C(z), s).add(V(0, 0.01, 0))), 0.035, 6, { div: 130 });                    // knuckle weld
    for (let z = -12; z > -40; z -= 2.8) k.beam(M.white, flip(E(z), s).add(V(0, 0.05, 0)), flip(C(z), s), 0.05, 0.05, V(s, 0.3, 0), 0.01);    // frames showing through
    // rail round the walkway outside the wheelhouse and down the cap
    const rail = [-8.4, -12, -16, -20, -23.6, -26.6, -29.4].map((z) => { const c = C(z); return V(s * (c.x - 0.12), c.y, z); });
    k.rail(M.white, rail, { step: 1.35 });
    k.rail(M.white, [-30.8, -33.4, -36, -38.2, -39.8].map((z) => { const c = C(z); return V(s * Math.max(0.25, c.x - 0.2), c.y, z); }), { step: 1.35 });
  }
  k.rail(M.white, [V(-C(-39.8).x + 0.2, crownY(-39.8), -39.8), V(0, crownY(-40.5), -40.55), V(C(-39.8).x - 0.2, crownY(-39.8), -39.8)], { step: 1 });

  // On the cap: hatch, mushroom vents, grab bars, pull-out steps
  k.move(0, crownY(-34.6) + 0.08, -34.6, () => { k.box(M.white, 1.3, 0.3, 1.3, 0, 0.12, 0); k.box(M.white, 1.42, 0.09, 1.42, 0, 0.32, 0); k.cyl(M.steel, V(0, 0.36, 0), V(0, 0.44, 0), 0.03); k.add(M.steel, new THREE.TorusGeometry(0.2, 0.018, 6, 20).rotateX(Math.PI / 2).translate(0, 0.45, 0)); for (const [a, b] of [[-0.72, -0.4], [-0.72, 0.4], [0.72, -0.4], [0.72, 0.4], [-0.4, 0.72], [0.4, 0.72]]) k.box(M.steel, 0.08, 0.1, 0.08, a, 0.3, b); });
  for (const [x, z, r] of [[2.4, -32.6, 0.32], [-2.4, -32.6, 0.32], [1.7, -36.6, 0.26], [-1.7, -36.6, 0.26]]) k.lathe(M.white, [[r * 0.55, -0.15], [r * 0.55, 0.62], [r, 0.62], [r * 1.05, 0.72], [r * 0.95, 0.84], [r * 0.5, 0.94], [0, 0.96]], x, crownY(z) + 0.02, z, 20);
  for (const s of [1, -1]) for (const z of [-31.8, -35.6]) { const y = crownY(z) + 0.02; k.box(M.dark, 0.34, 0.05, 0.62, s * 0.95, y + 0.08, z); }

  // ---------- Foremast: carries the forward white masthead light and the anchor light ----------
  {
    const z = -38.3, y = crownY(z), top = 17.55;
    k.lathe(M.white, [[0.42, 0], [0.42, 0.05], [0.2, 0.09], [0.17, 0.5], [0.13, top - y - 0.9], [0.09, top - y - 0.35]], 0, y, z, 16);
    for (const [x, dz] of [[0.95, 1.5], [-0.95, 1.5]]) { k.cyl(M.white, V(x, crownY(z + dz), z + dz), V(0, y + 3.1, z + 0.1), 0.06, 0.05, 10); k.box(M.white, 0.26, 0.03, 0.26, x, crownY(z + dz) + 0.03, z + dz); }
    k.ladder(M.steel, V(0, y + 0.4, z + 0.24), V(0, top - 0.75, z + 0.2), V(0, 0, 1), 0.34);
    k.box(M.white, 0.75, 0.04, 0.75, 0, top - 0.72, z - 0.05); k.rail(M.white, [V(0.35, top - 0.7, z + 0.28), V(0.35, top - 0.7, z - 0.4), V(-0.35, top - 0.7, z - 0.4), V(-0.35, top - 0.7, z + 0.28)], { h: 0.5, bars: 1, step: 0.7, r: 0.014 });
    k.cyl(M.white, V(0, top - 0.7, z), V(0, top + 0.95, z), 0.045, 0.03); lantern(k, M, M.lampOff, 0, top - 0.42, z - 0.24); lantern(k, M, M.lampOff, 0, top + 0.95, z);
    k.box(M.steel, 0.5, 0.03, 0.03, 0, top + 0.6, z); k.cyl(M.steel, V(0.24, top + 0.6, z), V(0.24, top + 1.5, z), 0.012, 0.006, 6);
    k.lathe(M.brass, [[0.02, 0.32], [0.1, 0.3], [0.13, 0.15], [0.2, 0.02], [0.21, 0]], 0.36, y + 2.35, z + 0.05, 20);                // the forward bell
    k.box(M.white, 0.5, 0.05, 0.06, 0.2, y + 2.7, z + 0.05);
  }

  // ---------- Windows, mooring openings and marks in the red side ----------
  const win = { ...M, frame: M.red };
  for (const s of [1, -1]) {
    for (const z of [-9.6, -11.4, -14.4, -16.2, -19.4, -21.2, -24.6, -27.4, -30.4]) onSide(k, s, z, getSideTopY(z) - 0.95, () => k.window(win, 0.62, 0.62, 0, 0, { r: 0.07 }));
    for (const z of [-10.4, -13.6, -15.4, -20.6, -26.2, -29]) onSide(k, s, z, 7.6, () => k.window(win, 0.62, 0.62, 0, 0, { r: 0.07 }));
    for (const z of [-9.6, -12.2, -26.8, -28.6]) onSide(k, s, z, 5.7, () => { k.cyl(M.red, V(0, 0, -0.05), V(0, 0, 0.05), 0.3, 0.3, 24); k.cyl(M.pane, V(0, 0, 0), V(0, 0, 0.056), 0.23, 0.23, 24); });
    for (const [z, w] of [[-17, 2.4], [-21.6, 3.6]]) onSide(k, s, z, 5.75, () => {                                    // openings in front of the winches
      k.box(M.red, w + 0.36, 1.06, 0.1, 0, 0, 0.02, { b: 0.04 }); k.box(M.shade, w, 0.72, 0.1, 0, 0, 0.032, { b: 0.01 });
      for (const q of [-w / 2 + 0.2, w / 2 - 0.2]) k.cyl(M.steel, V(q, -0.34, 0.1), V(q, 0.34, 0.1), 0.09, 0.09, 14); k.cyl(M.steel, V(-w / 2 + 0.1, -0.33, 0.1), V(w / 2 - 0.1, -0.33, 0.1), 0.07, 0.07, 12);
      for (let q = -w / 2 + 0.6; q < w / 2 - 0.4; q += 0.7) k.box(M.frame, 0.06, 0.7, 0.02, q, 0, 0.075, { b: 0 });
    });
    for (const [z, y] of [[-32.4, 5.6], [-37.2, 6.2]]) onSide(k, s, z, y, () => { k.add(M.red, new THREE.TorusGeometry(0.34, 0.09, 10, 26).scale(1.35, 1, 1)); k.cyl(M.shade, V(0, 0, -0.02), V(0, 0, 0.03), 0.36, 0.36, 24); });   // Panama fairleads
    // the shell door outline and long weld seams
    onSide(k, s, -10.2, 6.6, () => { for (const [a, b] of [[V(-1.4, -1.9, 0.01), V(-1.4, 2, 0.01)], [V(1.4, -1.9, 0.01), V(1.4, 2, 0.01)]]) k.cyl(M.red, a, b, 0.02, 0.02, 6); });
    for (const y of [4.8, 8.55]) { const line = []; for (let i = 0; i <= 40; i++) { const z = -8.1 + (getStemZAtY(y) + 1.4 + 8.1) * (i / 40); line.push(V(s * (hb(z, y) + 0.003), y, z)); } k.pipe(M.red, line, 0.028, 5, { div: 90 }); }
    anchor(k, M, s);
    // white crosses: the tugs' and thrusters' marks near the water
    for (const z of [-24.4, -26.2, -30.8, -32.6]) onSide(k, s, z, 1.05, () => { k.box(M.white, 0.34, 0.09, 0.012, 0, 0, 0.012, { b: 0, rz: 0.785 }); k.box(M.white, 0.34, 0.09, 0.012, 0, 0, 0.012, { b: 0, rz: -0.785 }); });
    // little overboard discharges with a stain-guard lip
    for (const [z, y] of [[-12.5, 2.4], [-15.2, 1.7], [-20.3, 2.2], [-23.1, 1.6]]) onSide(k, s, z, y, () => { k.cyl(M.dark, V(0, 0, -0.02), V(0, 0, 0.03), 0.09, 0.09, 12); k.box(M.red, 0.34, 0.03, 0.09, 0, 0.14, 0.04); });
  }
  const root = k.build('bow');
  const mh = new THREE.Object3D(); mh.name = 'mastheadFwd'; mh.position.set(0, 17.24, -38.56); root.add(mh);
  return root;
}

// Navigation lantern: round body, lens band, cap
export function lantern(k, M, lens, x, y, z, s = 1) {
  k.lathe(M.black, [[0.1 * s, 0], [0.12 * s, 0.03 * s], [0.12 * s, 0.07 * s]], x, y, z, 14); k.lathe(lens, [[0.1 * s, 0.07 * s], [0.115 * s, 0.13 * s], [0.115 * s, 0.22 * s], [0.1 * s, 0.28 * s]], x, y, z, 14);
  k.lathe(M.black, [[0.125 * s, 0.28 * s], [0.125 * s, 0.32 * s], [0.06 * s, 0.4 * s], [0, 0.41 * s]], x, y, z, 14); return k;
}

// Stockless anchor housed in a pocket: doubling plate, three rubbing bars, white anchor
function anchor(k, M, s) {
  onSide(k, s, -36.1, 3.6, () => {
    k.box(M.red, 2.0, 2.3, 0.12, 0, 0, 0, { b: 0.05 }); k.box(M.shade, 1.62, 1.92, 0.12, 0, 0, 0.012, { b: 0.02 });
    k.box(M.red, 2.3, 0.12, 0.3, 0, 1.18, 0.12, { b: 0.04 });                                                        // brow over the pocket
    k.box(M.white, 0.24, 1.55, 0.2, 0, 0.12, 0.16, { b: 0.05 });                                                     // shank
    k.add(M.steel, new THREE.TorusGeometry(0.15, 0.045, 8, 18).translate(0, 0.98, 0.18));
    k.box(M.white, 1.25, 0.32, 0.34, 0, -0.68, 0.18, { b: 0.08 });                                                   // crown
    for (const q of [1, -1]) { k.box(M.white, 0.3, 1.0, 0.2, q * 0.46, -0.2, 0.2, { b: 0.07, rz: q * -0.1 }); k.box(M.white, 0.2, 0.34, 0.16, q * 0.41, 0.36, 0.2, { b: 0.06, rz: q * 0.18 }); }  // flukes
    for (const q of [-0.62, 0.62]) k.beam(M.red, V(q, -1.0, 0.08), V(q, -1.7, 0.02), 0.1, 0.1, V(0, 0, 1));
  });
}
