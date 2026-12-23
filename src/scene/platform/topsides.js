// =============================================================
// topsides.js — the three decks of the rig and everything standing on them.
//   cellar deck 15 m, main deck 25 m, top deck 35 m above the sea, 60 x 50 m.
// The south side (+z) is where the supply vessel works: its edge is kept
// clear, and the Fanbeam and CyScan targets hang there (config.js).
// The equipment is laid out in a grid of bays with a seeded random choice,
// so it is dense like the real thing but always comes out the same.
// =============================================================

import * as THREE from 'three';
import { Kit, V, random, vesselH, vesselV, pumpSkid, exchanger, cladModule, cooler, cabinets, manifold, tank, pipeRun, valve } from './yard.js';
import { signMaterial } from '../../utils/kit.js';

const HX = 30, HZ = 25, Y = [15, 25, 35];
const COLX = [-29.2, -18.5, -6.2, 6.2, 18.5, 29.2], COLZ = [-24.2, -13, 0, 13, 24.2];
const inQuarters = (x, z) => x < -19.5 && z > -22.5 && z < 15.5;       // the accommodation block stands here

// Big rolled / welded beam: web and two flanges, with stiffeners
function girder(k, mat, a, b, h = 1.2, w = 0.42, stiff = 2.4) {
  const L = a.distanceTo(b), d = b.clone().sub(a).normalize(); k.at(a.clone().lerp(b, 0.5), new THREE.Vector3().crossVectors(d, V(0, 1, 0)), () => { k.box(mat, L, h, 0.06, 0, -h / 2, 0, { b: 0 }); for (const y of [-0.03, -h + 0.03]) k.box(mat, L, 0.06, w, 0, y, 0, { b: 0 }); if (stiff) for (let x = -L / 2 + stiff / 2; x < L / 2; x += stiff) k.box(mat, 0.05, h, w * 0.85, x, -h / 2, 0, { b: 0 }); });
}
const tube = (k, m, a, b, r) => k.cyl(m, a, b, r, r, 12);

export function buildTopsides(M) {
  const k = new Kit({ far: true }), rnd = random(4242);

  // ---------- Structure ----------
  for (const y of Y) {
    for (const s of [1, -1]) { girder(k, M.yellow, V(-HX, y, s * HZ), V(HX, y, s * HZ), 1.35); girder(k, M.yellow, V(s * HX, y, -HZ), V(s * HX, y, HZ), 1.35); }
    for (const x of COLX) girder(k, M.yellow, V(x, y - 0.12, -HZ), V(x, y - 0.12, HZ), 1.0, 0.36, 0); for (let z = -20; z <= 20; z += 5) girder(k, M.yellow, V(-HX, y - 0.1, z), V(HX, y - 0.1, z), 0.7, 0.26, 0);
    k.box(M.grating, HX * 2, 0.08, HZ * 2, 0, y + 0.0, 0, { b: 0 });
    for (let i = 0; i < 9; i++) k.box(i % 3 ? M.plate : M.green, rnd(12, 6), 0.03, rnd(9, 5), rnd(22, -22), y + 0.055 + i * 0.0015, rnd(18, -18), { b: 0 });
    const e = 0.12; k.rail(M.rail, [V(-HX + e, y + 0.04, HZ - e), V(HX - e, y + 0.04, HZ - e), V(HX - e, y + 0.04, -HZ + e), V(-HX + e, y + 0.04, -HZ + e)], { closed: true, step: 1.9, r: 0.032, h: 1.1, kick: M.rail });
  }
  for (let l = 0; l < 2; l++) {
    const a = Y[l], b = Y[l + 1] - 0.9;
    for (const x of COLX) for (const z of COLZ) if (Math.abs(x) > 29 || Math.abs(z) > 24 || (Math.abs(x) < 19 && Math.abs(z) === 13)) { tube(k, M.yellow, V(x, a, z), V(x, b, z), 0.42); k.cyl(M.yellow, V(x, a, z), V(x, a + 0.5, z), 0.75, 0.45, 12); k.cyl(M.yellow, V(x, b - 0.7, z), V(x, b, z), 0.45, 0.8, 12); }
    for (const z of [-24.2, 24.2]) for (let i = 0; i < 5; i++) { const x0 = COLX[i], x1 = COLX[i + 1], up = (i + l) % 2; if (i === 2) { tube(k, M.yellow, V(x0, a + 0.4, z), V((x0 + x1) / 2, b - 0.2, z), 0.33); tube(k, M.yellow, V(x1, a + 0.4, z), V((x0 + x1) / 2, b - 0.2, z), 0.33); } else tube(k, M.yellow, V(x0, up ? a + 0.4 : b - 0.3, z), V(x1, up ? b - 0.3 : a + 0.4, z), 0.33); }
    for (const x of [29.2, -29.2]) for (let i = 0; i < 4; i++) { if (x < 0 && i > 0 && i < 3) continue; const up = (i + l) % 2; tube(k, M.yellow, V(x, up ? a + 0.4 : b - 0.3, COLZ[i]), V(x, up ? b - 0.3 : a + 0.4, COLZ[i + 1]), 0.33); }
  }
  // great braces from the legs out to the edges of the cellar deck
  for (const sx of [1, -1]) for (const sz of [1, -1]) { const p = V(sx * 19.3, 7.2, sz * 19.3); for (const q of [V(sx * 29.4, 14, sz * 19), V(sx * 19, 14, sz * 24.4), V(sx * 28.6, 14, sz * 24), V(sx * 6.5, 14, sz * 19)]) { tube(k, M.yellow, p, q, 0.52); k.cyl(M.yellow, q.clone().add(V(0, -0.4, 0)), q.clone().add(V(0, 0.2, 0)), 0.7, 0.9, 12); } }
  // hanging walkway under the cellar deck
  for (const [a, b] of [[V(-12, 10.2, 14), V(16, 10.2, 14)], [V(16, 10.2, 14), V(16, 10.2, -14)]]) { const L = a.distanceTo(b), m = a.clone().lerp(b, 0.5), al = Math.abs(b.x - a.x) > 1; k.box(M.grating, al ? L : 1.2, 0.08, al ? 1.2 : L, m.x, m.y, m.z, { b: 0 }); const o = al ? V(0, 0, 0.58) : V(0.58, 0, 0); for (const s of [1, -1]) k.rail(M.rail, [a.clone().addScaledVector(o, s), b.clone().addScaledVector(o, s)], { step: 2, r: 0.03 }); for (let t = 0.1; t < 1; t += 0.2) for (const s of [1, -1]) k.cyl(M.rail, a.clone().lerp(b, t).addScaledVector(o, s), a.clone().lerp(b, t).addScaledVector(o, s).setY(14), 0.05, 0.05, 6); }

  // ---------- Balconies hanging out over the edge: they break the straight line of the decks ----------
  const balcony = (side, c, w, d, y) => {                                              // side: 'S' 'N' 'E'
    const f = side === 'S' ? [V(c, y, HZ), 0] : side === 'N' ? [V(c, y, -HZ), Math.PI] : [V(HX, y, c), Math.PI / 2];
    k.move(f[0].x, f[0].y, f[0].z, () => { k.box(M.grating, w, 0.09, d, 0, 0, d / 2, { b: 0 }); k.box(M.yellow, w + 0.1, 0.3, 0.14, 0, -0.18, d, { b: 0 }); for (const s of [1, -1]) { k.box(M.yellow, 0.14, 0.3, d, (s * w) / 2, -0.18, d / 2, { b: 0 }); k.cyl(M.yellow, V(s * (w / 2 - 0.3), -0.2, d), V(s * (w / 2 - 0.3), -d * 0.9 - 0.4, 0.1), 0.09, 0.09, 8); } k.rail(M.rail, [V(-w / 2, 0.05, 0), V(-w / 2, 0.05, d - 0.06), V(w / 2, 0.05, d - 0.06), V(w / 2, 0.05, 0)], { step: 1.5, r: 0.032 }); }, f[1]);
    return f;
  };
  balcony('S', -23.5, 7, 1.5, 25); balcony('S', 10, 5, 1.2, 25); balcony('S', -8, 9, 1.4, 35); balcony('N', -8, 14, 3, 15); balcony('N', 12, 10, 3.4, 25); balcony('N', -10, 8, 2.4, 35);
  balcony('E', 8, 12, 3.2, 20); balcony('E', -16, 9, 2.6, 25); balcony('E', 12, 8, 2.4, 30); balcony('E', 0, 10, 3, 15);
  const onBalcony = (side, c, y, fn) => { const f = side === 'N' ? [c, y, -HZ, Math.PI] : [HX, y, c, Math.PI / 2]; k.move(f[0], f[1] + 0.05, f[2], fn, f[3]); };
  onBalcony('N', -8, 15, () => { k.move(-3.6, 0, 1.6, () => vesselV(k, M, 4.2, 0.7, M.cream)); k.move(0.4, 0, 1.4, () => cabinets(k, M, 4)); k.move(4.6, 0, 1.6, () => pumpSkid(k, M, M.green)); });
  onBalcony('N', 12, 25, () => { k.move(0, 0, 1.8, () => vesselH(k, M, 6.4, 0.95, M.silver)); });
  onBalcony('E', 8, 20, () => { k.move(-2.6, 0, 1.6, () => exchanger(k, M, 4.2, M.silver)); k.move(3.4, 0, 1.5, () => vesselV(k, M, 4.6, 0.7, M.white)); });
  onBalcony('E', 0, 15, () => { k.move(0, 0, 1.4, () => manifold(k, M, 9, [M.brown, M.silver])); });
  onBalcony('E', -16, 25, () => { k.move(0, 0, 1.3, () => tank(k, M, 5, 2.2, 1.7, M.cream)); });

  // ---------- Equipment on the cellar and main decks ----------
  const cells = []; for (let l = 0; l < 2; l++) for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) cells.push([l, -25.6 + i * 6.4, -20.4 + j * 6.8, i === 0 || i === 8 || j === 0 || j === 6 ? 2 : i === 1 || i === 7 || j === 1 || j === 5 ? 1 : 0]);
  const vm = [M.cream, M.silver, M.white, M.grey, M.silver, M.brown];
  for (const [l, x, z, ring] of cells) {
    if (inQuarters(x - 1, z) && l === 1) continue; if (inQuarters(x, z) && x < -21 && l === 0 && ring === 2 && z > -14 && z < 12) continue;
    const y = Y[l] + 0.05, turn = rnd() < 0.5 ? 0 : Math.PI / 2, m = vm[Math.floor(rnd(vm.length))];
    if (ring === 0) { if (rnd() < 0.8) k.move(x, y, z, () => cladModule(k, M, 6, rnd(8, 5.5), 6.2, rnd() < 0.5 ? M.grey : M.cream, { plain: true })); continue; }
    const pick = rnd();
    k.move(x, y, z, () => {
      if (pick < 0.16) { vesselH(k, M, 4.4, 0.95, m); k.move(0, 4.2, 0, () => { k.box(M.grating, 5.4, 0.1, 3.2, 0, 0, 0, { b: 0 }); k.rail(M.rail, [V(-2.7, 0, -1.6), V(2.7, 0, -1.6), V(2.7, 0, 1.6), V(-2.7, 0, 1.6)], { closed: true, r: 0.03, step: 2 }); for (const [a, b] of [[-2.6, -1.5], [2.6, -1.5], [-2.6, 1.5], [2.6, 1.5]]) k.box(M.yellow, 0.2, 4.2, 0.2, a, -2.1, b, { b: 0 }); if (rnd() < 0.6) vesselH(k, M, 3.6, 0.7, vm[Math.floor(rnd(vm.length))]); }); }
      else if (pick < 0.3) { for (const q of [-1.7, 0.2, 2.0]) k.move(q, 0, rnd(0.8, -0.8), () => vesselV(k, M, rnd(7.6, 4.5), rnd(0.85, 0.55), vm[Math.floor(rnd(vm.length))])); }
      else if (pick < 0.42) { k.move(0, 0, -1.4, () => pumpSkid(k, M, M.green)); k.move(0, 0, 1.4, () => pumpSkid(k, M, M.blue)); k.move(-2.4, 4.6, -1, () => pipeRun(k, M, rnd, 5, 6)); }
      else if (pick < 0.54) { exchanger(k, M, 4.4, m); k.move(-2.4, 5.4, -1.2, () => pipeRun(k, M, rnd, 5, 7, { drop: 3 })); }
      else if (pick < 0.66) { manifold(k, M, 7, [M.brown, M.silver]); k.move(0, 0, -2.2, () => cabinets(k, M, 5)); k.move(-2.6, 6.2, 1, () => pipeRun(k, M, rnd, 5.2, 8)); }
      else if (pick < 0.8) cladModule(k, M, 5.4, rnd(7.8, 4.4), 4.8, rnd() < 0.6 ? M.cream : M.white);
      else if (pick < 0.9) { tank(k, M, 4.6, 3.2, 3.6, rnd() < 0.5 ? M.grey : M.cream); k.move(-2.2, 6.4, 0, () => pipeRun(k, M, rnd, 4.6, 6, { drop: 2.6 })); }
      else { cooler(k, M, 5, 2.6); k.move(-2.4, 6, 0, () => pipeRun(k, M, rnd, 5, 6)); }
    }, turn);
  }
  // Pipe racks round the faces, two storeys each, and the riser bundle on the east side
  for (const l of [0, 1]) {
    for (const h of [8.0, 4.7]) { const y = Y[l] + h; k.move(-18, y, 22.6, () => pipeRun(k, M, rnd, 46, h > 6 ? 7 : 4, { drop: h > 6 ? 2.2 : h - 0.2 })); k.move(-26, y, -22.6, () => pipeRun(k, M, rnd, 52, h > 6 ? 7 : 5, { drop: 2.4 })); k.move(27.4, y, 22, () => pipeRun(k, M, rnd, 44, h > 6 ? 7 : 5, { drop: 2.4 }), Math.PI / 2); }
    for (const [z, s] of [[21.2, 1], [-21.0, -1]]) { k.box(M.steel, 54, 0.06, 0.7, 0, Y[l] + 6.6, z, { b: 0 }); for (let i = -3; i <= 3; i++) k.cyl(M.black, V(-26, Y[l] + 6.66, z + i * 0.09), V(26, Y[l] + 6.66, z + i * 0.09), 0.035, 0.035, 5); }
  }
  for (let i = 0; i < 16; i++) { const z = -14.5 + i * 0.72, x = 31 + (i % 2) * 0.75, r = [0.2, 0.26, 0.16, 0.3][i % 4], m = [M.brown, M.rust, M.grey, M.brown, M.silver][(i * 3) % 5]; k.cyl(m, V(x, -4, z), V(x, 34 + (i % 3) * 1.2, z), r, r, 10); k.ball(m, V(x, 34 + (i % 3) * 1.2, z), r, 10); k.cyl(m, V(x, 34 + (i % 3) * 1.2, z), V(27, 34 + (i % 3) * 1.2, z), r, r, 10); }
  for (const y of [4.5, 10, 14.2, 19.5, 24.2, 29.5]) { k.box(M.yellow, 2.4, 0.3, 12.6, 31.1, y, -9, { b: 0.03 }); for (const z of [-15, -3]) k.cyl(M.yellow, V(31, y, z), V(y < 12 ? 21 : 29.5, y < 12 ? y : y - 0.8, z), 0.16, 0.16, 8); }

  // ---------- Outside stairs on the south-east and the north ----------
  const flight = (x, z, y0, dir, side) => { const m = M.rail; k.stairs(m, m, V(x, y0, z), V(x + dir * 5.2, y0 + 5, z), 0.95, V(0, 0, 1)); k.box(M.grating, 1.5, 0.09, 2.6, x + dir * 5.95, y0 + 5, z + side * 0.75, { b: 0 }); k.box(M.yellow, 1.5, 0.26, 0.1, x + dir * 5.95, y0 + 4.86, z + side * 2.0, { b: 0 }); };
  for (const [x, z0, s] of [[13.0, HZ + 0.7, 1], [2, -HZ - 0.7, -1]]) for (const y of [15, 25]) {
    flight(x, z0, y, 1, s); k.stairs(M.rail, M.rail, V(x + 5.2, y + 5, z0 + s * 1.3), V(x, y + 10, z0 + s * 1.3), 0.95, V(0, 0, 1)); k.box(M.grating, 1.5, 0.09, 2.6, x - 0.75, y + 10, z0 + s * 0.75, { b: 0 });
    k.rail(M.rail, [V(x + 5.25, y + 5, z0 + s * 2.05), V(x + 6.7, y + 5, z0 + s * 2.05), V(x + 6.7, y + 5, z0 - s * 0.5)], { r: 0.032, step: 1.4 }); k.rail(M.rail, [V(x, y + 10, z0 + s * 2.05), V(x - 1.5, y + 10, z0 + s * 2.05), V(x - 1.5, y + 10, z0 - s * 0.5)], { r: 0.032, step: 1.4 });
    for (const q of [x + 6.6, x - 1.4]) k.cyl(M.yellow, V(q, y - 0.5, z0 + s * 2), V(q, y + (q > x ? 5 : 10), z0 + s * 2), 0.09, 0.09, 8); k.beam(M.yellow, V(x + 6.6, y + 4.8, z0 + s * 2), V(x + 6.6, y + 4.8, z0 - s * 0.7), 0.14, 0.2, V(0, 1, 0)); k.beam(M.yellow, V(x + 6.6, y - 0.5, z0 + s * 2), V(x + 6.6, y - 0.5, z0 - s * 0.7), 0.14, 0.2, V(0, 1, 0)); k.beam(M.yellow, V(x - 1.4, y - 0.5, z0 + s * 2), V(x - 1.4, y - 0.5, z0 - s * 0.7), 0.14, 0.2, V(0, 1, 0));
  }

  // ---------- Name board, safety things and lamps on the faces ----------
  const board = signMaterial('AEMA  ALPHA', { bg: '#f2c419', fg: '#111111', w: 1024, h: 200, size: 150, border: true }), note = signMaterial('500 m SAFETY ZONE\nCALL VHF CH 16 BEFORE ENTRY', { bg: '#f4f4ee', fg: '#a01812', w: 1024, h: 256, size: 70, border: true });
  for (const [p, d] of [[V(-6, 27.6, HZ + 0.12), V(0, 0, 1)], [V(HX + 0.12, 21.6, 20), V(1, 0, 0)], [V(-14, 21, -HZ - 0.1), V(0, 0, -1)]]) k.at(p, d, () => { k.box(M.frame, 9.2, 1.9, 0.08, 0, 0, 0.02); k.add(board, new THREE.PlaneGeometry(9, 1.75).translate(0, 0, 0.066)); });
  k.at(V(-6, 25.95, HZ + 0.12), V(0, 0, 1), () => { k.box(M.frame, 5.4, 1.35, 0.07, 0, -0.1, 0.02); k.add(note, new THREE.PlaneGeometry(5.2, 1.25).translate(0, -0.1, 0.06)); });
  for (const y of Y) for (let x = -26; x <= 26; x += 6.5) for (const s of [1, -1]) k.at(V(x, y + 1.0, s * (HZ - 0.1)), V(0, 0, s), () => { const q = Math.round(x + y) % 3; if (q === 0) k.lifebuoy({ ...M, frame: M.frame }, 0, -0.35); else if (q === 1) k.extinguisher(M, 0, -0.4); k.cyl(M.rail, V(1.6, -1, 0), V(1.6, 1.9, 0), 0.04, 0.04, 6); k.box(M.lampOff, 0.7, 0.12, 0.16, 1.6, 1.92, 0.12); });

  topDeck(k, M, rnd);
  return k.build('topsides');
}

// ---------- Top deck: pipe deck, power modules, coolers, mud tanks ----------
function topDeck(k, M, rnd) {
  const y = Y[2] + 0.06;
  // pipe racks with drill pipe and casing, and the ramp up to the drill floor
  for (const [x0, n, r, m] of [[-13, 15, 0.13, M.brown], [-9.4, 9, 0.2, M.rust], [-5.6, 18, 0.1, M.steel]]) for (let row = 0; row < 3; row++) for (let i = 0; i < n - row; i++) { const x = x0 + (i + row * 0.5) * r * 2.02, yy = y + 0.5 + r + row * r * 1.75; k.cyl(m, V(x, yy, 7), V(x, yy, 16.5 + ((i * 7) % 4) * 0.1), r, r, 8); }
  for (const z of [8.5, 11.8, 15]) { k.box(M.yellow, 12.6, 0.4, 0.3, -7.6, y + 0.25, z, { b: 0 }); for (const x of [-13.7, -9.8, -5.9, -1.6]) k.box(M.yellow, 0.22, 2.1, 0.22, x, y + 1.05, z, { b: 0 }); }
  k.box(M.grating, 2.0, 0.25, 17, 1.4, y + 0.7, 9.5, { b: 0 }); for (const s of [1, -1]) k.box(M.yellow, 0.16, 0.6, 17, 1.4 + s * 1.05, y + 0.6, 9.5, { b: 0 }); k.beam(M.grating, V(4.6, y + 0.8, 3.5), V(5.6, y + 9.6, -1.8), 2.0, 0.2, V(0, 0.5, 1));
  // generators: clad housings with intake filters and exhaust stacks
  for (const x of [-15.5, -9.6]) k.move(x, y, -18.5, () => { cladModule(k, M, 5.2, 4.2, 9, M.cream); k.move(0, 4.2, -1.6, () => { k.box(M.grey, 4.4, 2.2, 3.6, 0, 1.3, 0); for (let q = 0; q < 7; q++) k.box(M.dark, 4.1, 0.06, 0.12, 0, 0.45 + q * 0.28, 1.84, { rx: 0.6, b: 0 }); }); k.cyl(M.silver, V(0.6, 4.2, 3), V(0.6, 10.4, 3), 0.75, 0.75, 20); k.cyl(M.shade, V(0.6, 10.39, 3), V(0.6, 10.42, 3), 0.68, 0.68, 20); for (const q of [5.4, 7.4, 9.4]) k.add(M.steel, new THREE.TorusGeometry(0.77, 0.04, 6, 24).rotateX(Math.PI / 2).translate(0.6, q, 3)); });
  k.move(-13, y, -7.5, () => cladModule(k, M, 6.5, 5.2, 6, M.white)); k.move(-13, y + 5.2, -7.5, () => { for (const q of [-1.7, 1.7]) k.box(M.grey, 2.4, 1.5, 2.6, q, 0.8, 0); k.rail(M.rail, [V(-3.2, 0, -2.9), V(3.2, 0, -2.9), V(3.2, 0, 2.9), V(-3.2, 0, 2.9)], { closed: true, r: 0.03, step: 1.8 }); });
  k.move(-13.4, y, 1.2, () => tank(k, M, 6, 2.6, 4.2, M.grey)); k.move(12.5, y, 9.5, () => cooler(k, M, 9, 3.6)); k.move(12.5, y, 14.6, () => cooler(k, M, 9, 3.6)); k.move(9, y, 20.4, () => vesselH(k, M, 7, 1.1, M.silver)); k.move(17.5, y, 20.6, () => cabinets(k, M, 4));
  for (const [x, z, h] of [[17.6, 1.6, 9], [15.6, 1.8, 7.4], [19.4, 2.2, 6.4]]) k.move(x, y, z, () => vesselV(k, M, h, 0.95, z > 2 ? M.cream : M.silver));
  for (const [x, z, m] of [[-24, 20.5, M.blue], [-24, 23.1 - 5.4, M.orange], [-16.5, 21, M.green]]) k.move(x, y, z, () => cladModule(k, M, 6, 2.5, 2.4, m, { plain: true, trim: m }));
  // pipe bridges crossing the deck
  k.move(-17, y + 6.4, -12.6, () => pipeRun(k, M, rnd, 34, 9, { drop: 4 })); k.move(3.6, y + 5, 22.5, () => pipeRun(k, M, rnd, 24, 6, { drop: 4.6 }), Math.PI / 2); k.move(20.8, y + 5.6, 19, () => pipeRun(k, M, rnd, 34, 7, { drop: 5 }), Math.PI / 2);
  for (const [x, z] of [[-17, -12.6], [-6, -12.6], [15, -12.6], [3.6, 20], [3.6, 8], [20.8, 16], [20.8, 4], [20.8, -8]]) for (const s of [1.3, -1.3]) k.box(M.yellow, 0.24, 6, 0.24, x + (x === 3.6 || x === 20.8 ? s : 0), y + 3, z + (x === 3.6 || x === 20.8 ? 0 : s), { b: 0 });
  // flood-light masts
  for (const [x, z] of [[-29, 24], [2, 24], [-16.5, -24], [29, 6]]) { k.cyl(M.grey, V(x, y, z), V(x, y + 9, z), 0.12, 0.08, 8); for (const s of [1, -1]) k.floodlight(M, V(x + s * 0.4, y + 8.9, z), V(s * 0.4, -0.6, z > 0 ? 0.7 : -0.7), 1.2); k.box(M.grey, 1.3, 0.08, 0.08, x, y + 8.7, z, { b: 0 }); }
}
