// =============================================================
// livingQuarters.js — where the crew live, at the west end of the rig:
//   lower block  y 17.5 - 35 m, hanging outside the deck edge
//   upper block  y 35 - 49 m, with the helideck on its roof
// Cream corrugated steel, yellow walkways on brackets round every floor,
// stairs, red fire cabinets, lifebuoys, air conditioners. The lifeboats hang
// under the lower block. Sizes are GUESSES from Harsh's reference pictures.
// =============================================================

import * as THREE from 'three';
import { Kit, V, corrugated } from './yard.js';

const FH = 3.5;

function block(k, M, { x0, x1, z0, z1, y0, floors, walks }) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = floors * FH;
  k.box(M.cream, w, h, d, cx, y0 + h / 2, cz, { b: 0.05 });
  const faces = [['S', V(cx, y0, z1), V(0, 0, 1), w], ['N', V(cx, y0, z0), V(0, 0, -1), w], ['E', V(x1, y0, cz), V(1, 0, 0), d], ['W', V(x0, y0, cz), V(-1, 0, 0), d]];
  for (const [f, p, n, L] of faces) k.at(p, n, () => {
    for (let i = 0; i < floors; i++) {
      const y = i * FH; corrugated(k, M.cream, L - 0.2, FH - 0.32, 0, y + FH / 2, 0, 0.36); k.box(M.frame, L + 0.14, 0.22, 0.16, 0, y + FH - 0.02, 0.05, { b: 0.02 });
      for (let x = -L / 2 + 1.5, q = 0; x < L / 2 - 1; x += 2.6, q++) {
        const r = (q * 7 + i * 3 + f.charCodeAt(0)) % 9;
        if (r === 4 || r === 8) k.move(x, y + 0.08, 0.06, () => k.door({ ...M, white: M.frame }, 0, { h: 2.0, sill: 0.1, w: 0.9 }));
        else k.window(M, 0.85, 1.05, x, y + 1.95, { r: 0.12, deep: 0.1 });
        if (r === 1) k.extinguisher(M, x + 1.25, y + 1.3); if (r === 5) k.lifebuoy(M, x + 1.3, y + 1.3); if (r === 2) { k.box(M.frame, 0.9, 0.7, 0.42, x + 1.3, y + 1.2, 0.24); k.cyl(M.dark, V(x + 1.3, y + 1.2, 0.44), V(x + 1.3, y + 1.2, 0.47), 0.27, 0.27, 16); } if (r === 7) k.box(M.grey, 0.4, 0.6, 0.2, x + 1.25, y + 1.4, 0.12);
        if (q % 2 === 0) k.bulkheadLamp(M, x, y + 2.95);
      }
    }
    for (const x of [-L / 2 + 0.5, L * 0.12, L / 2 - 0.55]) { k.cyl(M.grey, V(x, 0, 0.17), V(x, h, 0.17), 0.07, 0.07, 8); }
    k.box(M.steel, 0.4, h, 0.06, L * 0.12 + 0.45, h / 2, 0.14, { b: 0 });
  });
  // walkways: deck, edge beam, brackets, rail; one ring per chosen floor
  for (const [i, sides, W] of walks) {
    const y = y0 + i * FH, a = { x0: x0 - (sides.includes('W') ? W : 0), x1: x1 + (sides.includes('E') ? W : 0), z0: z0 - (sides.includes('N') ? W : 0), z1: z1 + (sides.includes('S') ? W : 0) }, strip = (xa, xb, za, zb) => k.box(M.grating, xb - xa, 0.1, zb - za, (xa + xb) / 2, y, (za + zb) / 2, { b: 0 });
    if (sides.includes('S')) strip(a.x0, a.x1, z1, a.z1); if (sides.includes('N')) strip(a.x0, a.x1, a.z0, z0); if (sides.includes('W')) strip(a.x0, x0, z0, z1); if (sides.includes('E')) strip(x1, a.x1, z0, z1);
    const e = 0.06, P = { SW: V(a.x0 + e, y + 0.05, a.z1 - e), SE: V(a.x1 - e, y + 0.05, a.z1 - e), NE: V(a.x1 - e, y + 0.05, a.z0 + e), NW: V(a.x0 + e, y + 0.05, a.z0 + e) };
    for (const [s, p, q] of [['S', P.SW, P.SE], ['E', P.SE, P.NE], ['N', P.NE, P.NW], ['W', P.NW, P.SW]]) if (sides.includes(s)) { k.rail(M.rail, [p, q], { r: 0.034, step: 1.6, kick: M.rail }); k.beam(M.yellow, p.clone().add(V(0, -0.18, 0)), q.clone().add(V(0, -0.18, 0)), 0.28, 0.12, V(0, 0, 1).add(V(0.01, 0, 0)), 0); const L = p.distanceTo(q), dir = q.clone().sub(p).normalize(), inn = s === 'S' ? V(0, 0, -1) : s === 'N' ? V(0, 0, 1) : s === 'E' ? V(-1, 0, 0) : V(1, 0, 0); for (let t = 0.6; t < L; t += 2.8) { const o = p.clone().addScaledVector(dir, t).add(V(0, -0.2, 0)); k.cyl(M.yellow, o, o.clone().addScaledVector(inn, W).add(V(0, -W * 0.9, 0)), 0.07, 0.07, 6); } }
  }
}

export function buildQuarters(M) {
  const k = new Kit({ far: true }), W = 1.5;
  block(k, M, { x0: -35.5, x1: -21.5, z0: -20, z1: 13, y0: 17.5, floors: 5, walks: [[1, 'SWN', W], [2, 'SWN', W], [3, 'SWN', W], [4, 'SWN', W]] });
  block(k, M, { x0: -33, x1: -21, z0: -21, z1: 1, y0: 35.1, floors: 4, walks: [[1, 'SENW', W], [2, 'SENW', W], [3, 'SENW', W]] });
  // carrying steel under the hanging lower block, tied back to the west legs
  for (const z of [-18, -8, 2, 11]) { k.beam(M.yellow, V(-36, 17.1, z), V(-20, 17.1, z), 0.5, 0.8, V(0, 1, 0), 0.02); k.cyl(M.yellow, V(-34.6, 16.8, z), V(-29.5, 11.2, z), 0.32, 0.32, 12); k.cyl(M.yellow, V(-29.5, 11.2, z), V(-29.5, 16.8, z), 0.36, 0.36, 12); }
  for (const x of [-35.2, -28.5]) k.beam(M.yellow, V(x, 17.1, -20), V(x, 17.1, 13), 0.4, 0.7, V(0, 1, 0), 0.02); k.beam(M.yellow, V(-29.5, 11.3, -18), V(-29.5, 11.3, 11), 0.5, 0.5, V(0, 1, 0), 0.02); for (const z of [-18, 11]) k.cyl(M.yellow, V(-29.5, 11.3, z), V(-20, 9, z * 0.95 + (z < 0 ? -1 : 6)), 0.34, 0.34, 12);
  // terrace on the lower block's roof, beside the upper block
  k.box(M.green, 13.6, 0.05, 11.6, -28.5, 35.03, 7.1, { b: 0 }); k.rail(M.rail, [V(-35.3, 35.08, -19.8), V(-35.3, 35.08, 12.8), V(-21.7, 35.08, 12.8)], { r: 0.034, step: 1.7, kick: M.rail });
  for (const [x, z] of [[-31.5, 9.6], [-27.4, 9.6]]) k.move(x, 35.06, z, () => { k.box(M.frame, 3.0, 1.7, 2.2, 0, 1.0, 0); for (const q of [-0.7, 0.7]) { k.cyl(M.dark, V(q, 1.85, 0), V(q, 2.0, 0), 0.55, 0.55, 22); k.add(M.steel, new THREE.TorusGeometry(0.56, 0.03, 6, 26).rotateX(Math.PI / 2).translate(q, 2.0, 0)); } for (let i = 0; i < 9; i++) k.box(M.dark, 2.7, 0.05, 0.1, 0, 0.5 + i * 0.13, 1.12, { rx: 0.6, b: 0 }); });
  k.lathe(M.white, [[0.9, 0], [0.9, 0.1], [0.4, 0.3], [0.35, 1.5], [0.9, 1.9], [1.3, 2.4], [1.35, 3.2], [1.0, 4.1], [0, 4.6]], -23.6, 35.05, 10, 28);
  // zig-zag stairs down the south face of both blocks
  for (let i = 0; i < 4; i++) { const y = 17.5 + (i + 1) * FH, up = i % 2, z = 13 + W + 0.55; if (i === 3) break; k.stairs(M.rail, M.rail, V(up ? -24 : -31, y + 0.05, z), V(up ? -28.4 : -26.6, y + FH, z), 0.9, V(0, 0, 1)); k.box(M.grating, 1.6, 0.09, 1.2, up ? -29.2 : -25.8, y + FH, z, { b: 0 }); k.box(M.grating, 1.4, 0.09, 1.2, up ? -23.4 : -31.7, y, z, { b: 0 }); k.rail(M.rail, [V(up ? -30 : -25, y + FH + 0.05, z - 0.5), V(up ? -30 : -25, y + FH + 0.05, z + 0.55), V(up ? -28.5 : -26.5, y + FH + 0.05, z + 0.55)], { r: 0.034, step: 1 }); }
  for (let i = 0; i < 3; i++) { const y = 35.1 + i * FH, up = i % 2, z = 1 + W + 0.55; k.stairs(M.rail, M.rail, V(up ? -23 : -30, y + 0.05, z), V(up ? -27.4 : -25.6, y + FH, z), 0.9, V(0, 0, 1)); k.box(M.grating, 1.6, 0.09, 1.2, up ? -28.2 : -24.8, y + FH, z, { b: 0 }); if (i) k.box(M.grating, 1.4, 0.09, 1.2, up ? -22.4 : -30.7, y, z, { b: 0 }); k.rail(M.rail, [V(up ? -29 : -24, y + FH + 0.05, z - 0.5), V(up ? -29 : -24, y + FH + 0.05, z + 0.55), V(up ? -27.5 : -25.5, y + FH + 0.05, z + 0.55)], { r: 0.034, step: 1 }); }
  // roof gear beside the helideck
  k.rail(M.rail, [V(-24.2, 49.15, 0.8), V(-21.2, 49.15, 0.8), V(-21.2, 49.15, -20.8), V(-24.2, 49.15, -20.8)], { r: 0.034, step: 1.7 }); k.box(M.frame, 1.8, 1.4, 3, -22.4, 49.85, -3.2); k.box(M.frame, 1.8, 1.2, 2.2, -22.4, 49.75, -16.6); for (const z of [-7.5, -13]) k.lathe(M.white, [[0.5, 0], [0.45, 0.8], [0.7, 1.1], [0.72, 1.9], [0.5, 2.4], [0, 2.6]], -22.6, 49.1, z, 24); k.cyl(M.white, V(-21.6, 49, -10), V(-21.6, 58, -10), 0.06, 0.02, 6);
  return k.build('livingQuarters');
}
