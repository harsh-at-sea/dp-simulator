// =============================================================
// house.js — everything between the wheelhouse and the cargo deck:
//   the aft wall of the accommodation (doors, windows, stairs, lights),
//   the two red deckhouses with green decks on top (the starboard one is
//   the garage of the fast rescue craft), deck crane, life rafts, vents.
// Decks: cargo 2.0 m, A 4.8, B 7.6, C 10.4, bridge 13.2 (above the waterline).
// Sizes are GUESSES from pictures of this ship type.
// =============================================================

import * as THREE from 'three';
import { Kit, V } from '../../utils/kit.js';
import { BOW } from './hullShape.js';

const ZW = BOW.blockAftZ, ZA = BOW.recessAftZ, TOP = BOW.recessTopY, IN = 4.1;      // aft wall z, deckhouse end z, green deck height, inner wall x

export function buildHouse(M) {
  const k = new Kit();

  // ---------- Aft wall of the accommodation ----------
  k.box(M.white, 17.86, 5.62, 0.16, 0, 10.38, ZW - 0.02, { b: 0.02 });                                     // B, C and bridge deck height
  k.box(M.white, 2 * IN, 5.6, 0.12, 0, 4.8, ZW, { b: 0 });                                                  // main deck and A deck, in the alcove
  k.box(M.white, 17.9, 0.16, 0.5, 0, 13.12, ZW + 0.1, { b: 0.04 });
  for (const s of [1, -1]) k.box(M.red, 0.14, 2.9, 0.3, s * 8.95, 9.0, ZW + 0.02, { b: 0.04 });
  k.at(V(0, 0, ZW + 0.07), V(0, 0, 1), () => {
    for (let x = -7.2; x <= 7.3; x += 2.4) k.box(M.white, 0.07, 5.3, 0.09, x + 0.35, 10.4, 0.04, { b: 0.01 });     // stiffeners
    for (const x of [-6.6, -3.4, 3.4, 6.6]) k.window(M, 0.75, 0.75, x, 11.9);
    for (const x of [-7.9, -1.5, 1.5, 7.9]) k.window(M, 0.75, 0.75, x, 9.15);
    k.move(0, 10.4, 0, () => { k.door(M, 0); k.lifebuoy(M, 1.25, 1.0); k.extinguisher(M, -1.2, 1.0); k.bulkheadLamp(M, 2.0, 2.2); k.bulkheadLamp(M, -2.0, 2.2); });
    k.move(0, TOP, 0, () => { k.door(M, 5.2); k.door(M, -5.2); k.lifebuoy(M, 6.3, 1.0); k.lifebuoy(M, -6.3, 1.0); k.extinguisher(M, 3.9, 0.95); k.bulkheadLamp(M, 5.2, 2.75); k.bulkheadLamp(M, -5.2, 2.75); });
    k.move(0, 2.02, 0, () => { k.door(M, -2.6, { w: 0.95 }); k.door(M, 0.6, { w: 1.3, h: 2.0, glass: false, colour: M.frame }); k.extinguisher(M, -1.2, 1.1); k.bulkheadLamp(M, -1.0, 2.55); k.bulkheadLamp(M, 2.4, 2.55); for (const x of [2.2, 2.7, 3.2]) { k.box(M.frame, 0.4, 0.62, 0.22, x, 1.3, 0.11); k.cyl(M.dark, V(x, 0.98, 0.1), V(x, 0.1, 0.1), 0.03); } });
    k.move(0, 4.8, 0, () => { k.window(M, 0.75, 0.75, -2.4, 1.5); k.door(M, 0.6); k.bulkheadLamp(M, 0.6, 2.55); });
    // cable trays, pipes and ducts running up the wall
    for (const x of [-4.55, 4.55]) { k.box(M.steel, 0.36, 5.4, 0.05, x, 10.4, 0.12, { b: 0 }); for (let i = -3; i <= 3; i++) k.cyl(M.rubber, V(x + i * 0.045, 7.7, 0.16), V(x + i * 0.045, 13.0, 0.16), 0.019, 0.019, 5); }
    for (const [x, r, m] of [[-8.45, 0.07, M.red], [-8.2, 0.05, M.white], [8.45, 0.07, M.white], [8.22, 0.045, M.red]]) { k.cyl(m, V(x, 7.6, 0.16), V(x, 13.0, 0.16), r, r, 10); for (let y = 8.2; y < 13; y += 1.2) k.box(M.steel, r * 3.4, 0.05, 0.14, x, y, 0.1, { b: 0 }); }
    for (const x of [-5.9, 5.9]) k.box(M.frame, 0.95, 0.7, 0.24, x, 10.05, 0.12), louvre(k, M, x, 10.05, 0.25, 0.8, 0.55);
    k.box(M.steel, 12.6, 0.05, 0.22, 0, 13.0, 0.2, { b: 0 });
  });
  for (const x of [-5.8, -2.9, 2.9, 5.8]) { k.beam(M.steel, V(x, 12.95, ZW), V(x, 12.95, ZW + 0.75), 0.07, 0.07, V(0, 1, 0)); k.floodlight(M, V(x, 12.72, ZW + 0.78), V(-x * 0.02, -0.75, 1)); }

  // Balcony outside the C deck door, and the stairs from the green deck up to it
  k.box(M.white, 6.4, 0.1, 1.35, 0, 10.36, ZW + 0.75); k.box(M.green, 6.3, 0.02, 1.28, 0, 10.42, ZW + 0.75, { b: 0 });
  for (const x of [-2.9, 0, 2.9]) k.beam(M.white, V(x, 10.3, ZW + 1.3), V(x, 9.3, ZW + 0.1), 0.08, 0.08, V(0, 1, 1));
  k.rail(M.white, [V(2.35, 10.42, ZW + 1.38), V(-3.15, 10.42, ZW + 1.38), V(-3.15, 10.42, ZW + 0.12)], { step: 1.2 });
  k.stairs(M.white, M.white, V(6.0, TOP, ZW + 1.02), V(3.2, 10.42, ZW + 1.02), 0.72, V(0, 0, 1));

  // ---------- Stairs in the alcove: cargo deck -> A deck -> green deck ----------
  k.stairs(M.white, M.white, V(-3.5, 2.03, ZW + 5.4), V(-0.8, 4.8, ZW + 5.4), 0.85, V(0, 0, 1));
  k.box(M.white, 1.6, 0.08, 3.0, 0.0, 4.76, ZW + 4.35); k.box(M.green, 1.55, 0.02, 2.95, 0.0, 4.81, ZW + 4.35, { b: 0 }); k.box(M.white, 7.9, 0.08, 1.6, 0, 4.76, ZW + 0.85); k.box(M.white, 1.6, 0.08, 1.3, 0, 4.76, ZW + 2.2);
  for (const [x, z] of [[-0.7, 5.75], [0.7, 5.75], [0.7, 2.95]]) k.cyl(M.white, V(x, 2, ZW + z), V(x, 4.75, ZW + z), 0.07, 0.07, 10);
  k.rail(M.white, [V(0.78, 4.81, ZW + 3.5), V(0.78, 4.81, ZW + 1.65), V(3.95, 4.81, ZW + 1.65)], { step: 1 }); k.rail(M.white, [V(-0.78, 4.81, ZW + 4.9), V(-0.78, 4.81, ZW + 1.65), V(-3.95, 4.81, ZW + 1.65)], { step: 1 }); k.rail(M.white, [V(-0.78, 4.81, ZW + 5.83), V(0.78, 4.81, ZW + 5.83), V(0.78, 4.81, ZW + 4.75)], { step: 0.8 });
  k.stairs(M.white, M.white, V(0.8, 4.81, ZW + 4.1), V(3.6, TOP, ZW + 4.1), 0.85, V(0, 0, 1)); k.box(M.white, 0.55, 0.08, 1.1, 3.85, TOP - 0.04, ZW + 4.1);
  // footbridge joining the two green decks along the wall
  k.box(M.white, 2 * IN, 0.12, 1.25, 0, TOP - 0.06, ZW + 0.68); k.box(M.green, 2 * IN, 0.02, 1.2, 0, TOP + 0.012, ZW + 0.68, { b: 0 }); k.rail(M.white, [V(-IN, TOP + 0.02, ZW + 1.28), V(IN, TOP + 0.02, ZW + 1.28)], { step: 1.3 });

  // Tugger winch and hydraulic pipes in the alcove (the ship type has them here)
  k.move(1.9, 2.02, ZW + 5.0, () => { k.box(M.yellow, 1.9, 0.14, 1.5, 0, 0.07, 0); for (const s of [1, -1]) { k.box(M.yellow, 0.14, 1.05, 1.0, s * 0.72, 0.6, 0); k.cyl(M.yellow, V(s * 0.6, 0.65, 0), V(s * 0.66, 0.65, 0), 0.5, 0.5, 26); } k.cyl(M.wire, V(-0.6, 0.65, 0), V(0.6, 0.65, 0), 0.34, 0.34, 26); for (let i = 0; i < 12; i++) k.add(M.dark, new THREE.TorusGeometry(0.345, 0.022, 5, 22).rotateY(Math.PI / 2).translate(-0.52 + i * 0.095, 0.65, 0)); k.cyl(M.dark, V(0.8, 0.65, 0), V(1.35, 0.65, 0), 0.24, 0.2, 18); });
  for (let i = 0; i < 4; i++) k.pipe(i === 1 ? M.red : M.yellow, [V(-3.9, 2.25 + i * 0.16, ZW + 0.5), V(-3.9, 2.25 + i * 0.16, ZW + 6.5), V(-3.9 + 0.02, 2.25 + i * 0.16, ZW + 7.6)], 0.045, 8, { smooth: false });

  // ---------- The two deckhouses ----------
  for (const s of [1, -1]) {
    const roof = [[s * IN, ZW], [s * 8.98, ZW], [s * 8.98, ZA], [s * IN, ZA]];
    k.deck(M.green, roof, TOP, 0.02, M.green); k.box(M.white, 8.98 - IN, 0.34, ZA - ZW, s * (8.98 + IN) / 2, TOP - 0.19, (ZW + ZA) / 2, { b: 0.05 });
    k.rail(M.white, [V(s * 8.86, TOP, ZW + 0.2), V(s * 8.86, TOP, ZA - 0.12), V(s * (IN + 0.12), TOP, ZA - 0.12), V(s * (IN + 0.12), TOP, ZW + (s > 0 ? 4.75 : 1.4))], { step: 1.25, kick: M.white });
    if (s > 0) k.rail(M.white, [V(IN + 0.12, TOP, ZW + 3.55), V(IN + 0.12, TOP, ZW + 1.4)], { step: 1 });
    // inner wall and aft wall
    k.box(M.white, 0.12, TOP - 2.2, ZA - ZW, s * IN, 2 + (TOP - 2.2) / 2, (ZW + ZA) / 2, { b: 0.02 });
    k.box(M.red, 8.95 - IN, TOP - 2.3, 0.14, s * (8.95 + IN) / 2, 2 + (TOP - 2.3) / 2, ZA, { b: 0.03 });
    k.at(V(s * 6.5, 2.02, ZA + 0.07), V(0, 0, 1), () => { k.door(M, -s * 1.4, { colour: M.white }); k.window(M, 0.6, 0.6, s * 0.9, 3.9); k.window(M, 0.6, 0.6, -s * 1.3, 3.9); k.bulkheadLamp(M, 0, 2.7); k.lifebuoy(M, s * 0.1, 1.25); k.extinguisher(M, s * 1.2, 1.05); for (const x of [-1.9, 1.9]) k.box(M.red, 0.08, 4.8, 0.12, x, 2.6, 0.05); });
    k.box(M.red, 0.12, 0.5, ZA - ZW, s * 8.96, TOP - 0.36, (ZW + ZA) / 2, { b: 0.03 });                    // lintel along the ship's side
    // the wing plate that runs the side down into the bulwark
    const wing = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; wing.push([V(s * 8.99, 3.05, ZA - 0.05 + t * 3.0), V(s * 8.99, 3.08 + (TOP - 3.08) * Math.pow(1 - t, 2.2), ZA - 0.05 + t * 3.0)]); }
    k.sheet(M.red, wing, { flip: s < 0 }); k.pipe(M.red, wing.map((w) => w[1]), 0.07, 8);
  }
  // Port deckhouse: closed side with a long mooring opening and doors
  k.box(M.red, 0.12, TOP - 3.4, ZA - ZW, -8.96, 3.0 + (TOP - 3.4) / 2, (ZW + ZA) / 2, { b: 0.02 });
  k.at(V(-9.02, 0, -4), V(-1, 0, 0), () => { k.box(M.red, 3.7, 1.0, 0.08, 0, 5.75, 0.02, { b: 0.03 }); k.box(M.shade, 3.4, 0.72, 0.08, 0, 5.75, 0.032, { b: 0.01 }); k.cyl(M.steel, V(-1.65, 5.42, 0.09), V(1.65, 5.42, 0.09), 0.07); for (const x of [-1.5, 1.5]) k.cyl(M.steel, V(x, 5.4, 0.09), V(x, 6.1, 0.09), 0.08); for (const x of [-3, 3]) k.window({ ...M, frame: M.red }, 0.6, 0.6, x, 5.75); });
  k.at(V(-IN + 0.07, 2.02, -4.6), V(1, 0, 0), () => { k.door(M, 1.6); k.bulkheadLamp(M, 1.6, 2.6); k.box(M.frame, 0.8, 1.6, 0.35, 0.1, 1.1, 0.17); louvre(k, M, 0.1, 1.2, 0.35, 0.6, 0.9); });

  // Starboard deckhouse: the rescue craft's garage, open to the sea
  k.box(M.white, 0.1, 4.2, ZA - ZW, IN + 0.12, 5.2, (ZW + ZA) / 2, { b: 0 });
  k.box(M.grey, 8.9 - IN, 0.14, ZA - ZW, (8.95 + IN) / 2, 3.13, (ZW + ZA) / 2, { b: 0.03 }); k.box(M.red, 0.2, 0.22, ZA - ZW, 8.92, 3.14, (ZW + ZA) / 2, { b: 0.04 });
  k.box(M.white, 8.9 - IN, 4.2, 0.08, (8.95 + IN) / 2, 5.2, ZA - 0.1, { b: 0 }); k.box(M.white, 8.9 - IN, 4.2, 0.08, (8.95 + IN) / 2, 5.2, ZW + 0.12, { b: 0 });
  for (const z of [ZW + 0.16, ZA - 0.16]) k.box(M.red, 0.3, 4.3, 0.34, 8.88, 5.25, z, { b: 0.05 });
  for (const [z, d] of [[ZW + 0.3, 1], [ZA - 0.3, -1]]) k.plate(M.red, ...(d > 0 ? [V(8.99, 7.1, z), V(8.99, 6.1, z), V(8.99, 6.1, z + 0.01), V(8.99, 7.1, z + 1)] : [V(8.99, 7.1, z), V(8.99, 7.1, z - 1), V(8.99, 6.1, z - 0.01), V(8.99, 6.1, z)]), 0.1);   // rounded-corner gussets
  for (let r = 0; r < 4; r++) { const y = 3.55 + r * 0.72; for (const q of [0, 0.66]) { k.lathe(M.white, [[0, 0], [0.18, 0.03], [0.28, 0.12], [0.3, 0.25], [0.3, 2.9], [0.28, 3.05], [0.18, 3.14], [0, 3.17]], 5.35, y, ZA - 0.55 - q, 22, { rz: -Math.PI / 2 }); k.cyl(M.steel, V(8.5, y, ZA - 0.55 - q), V(8.66, y, ZA - 0.55 - q), 0.06, 0.06, 10); } }          // stacked air bottles
  for (const x of [5.6, 8.1]) k.box(M.steel, 0.08, 3.1, 1.5, x, 4.7, ZA - 0.88, { b: 0.01 });
  k.at(V(IN + 0.17, 0, -5.4), V(1, 0, 0), () => { for (const [x, m] of [[-1.6, M.red], [-1.4, M.white], [-1.2, M.yellow], [1.9, M.white]]) k.pipe(m, [V(x, 3.3, 0.1), V(x, 6.6, 0.1), V(x, 6.9, 0.4), V(x, 6.9, 3.6)], 0.045, 8); k.box(M.frame, 0.6, 0.8, 0.22, 0.3, 5.0, 0.11); k.box(M.red, 0.5, 0.7, 0.2, 1.1, 4.9, 0.1); k.bulkheadLamp(M, 0, 6.6); k.lifebuoy(M, -0.6, 5.0); for (let x = -2; x <= 2.1; x += 1) k.box(M.white, 0.07, 4, 0.1, x - 0.2, 5.2, 0.03, { b: 0 }); });
  for (let z = ZW + 1; z < ZA; z += 1.4) k.box(M.white, 4.6, 0.2, 0.08, 6.6, TOP - 0.44, z, { b: 0.01 });
  k.box(M.lampOff, 1.4, 0.05, 0.16, 6.6, TOP - 0.52, -3.6);

  // ---------- On the green decks ----------
  const raft = (x, z) => { k.lathe(M.white, [[0, 0], [0.3, 0.02], [0.36, 0.1], [0.37, 0.62], [0.4, 0.64], [0.4, 0.7], [0.37, 0.72], [0.36, 1.24], [0.3, 1.32], [0, 1.34]], x, TOP + 0.58, z - 0.67, 22, { rx: Math.PI / 2 }); for (const q of [-0.4, 0.4]) { k.box(M.steel, 0.7, 0.24, 0.07, x, TOP + 0.16, z + q); k.add(M.black, new THREE.TorusGeometry(0.385, 0.014, 5, 24).translate(x, TOP + 0.58, z + q)); } };
  for (const z of [-1.4, -3.0]) raft(-8.3, z); for (const z of [-1.4, -3.0]) raft(8.3, z);
  // air-conditioning condensers with fans
  for (const [x, z] of [[-5.4, -5.3], [-5.4, -3.6]]) { k.box(M.frame, 1.7, 1.05, 1.3, x, TOP + 0.62, z); louvre3(k, M, x, TOP + 0.62, z + 0.66, 1.5, 0.8); for (const q of [-0.4, 0.4]) { k.cyl(M.dark, V(x + q, TOP + 1.14, z), V(x + q, TOP + 1.2, z), 0.34, 0.34, 22); k.add(M.steel, new THREE.TorusGeometry(0.34, 0.02, 6, 24).rotateX(Math.PI / 2).translate(x + q, TOP + 1.21, z)); k.box(M.steel, 0.66, 0.012, 0.05, x + q, TOP + 1.21, z, { b: 0 }); k.box(M.steel, 0.05, 0.012, 0.66, x + q, TOP + 1.21, z, { b: 0 }); } for (const q of [-0.7, 0.7]) k.box(M.steel, 0.1, 0.12, 1.2, x + q, TOP + 0.06, z); }
  for (const [x, z, r] of [[-7.2, -6.4, 0.34], [-3.4 - IN + 2.2, -1.1, 0.26], [5.0, -0.9, 0.26]]) k.lathe(M.white, [[r * 0.6, 0], [r * 0.6, 0.9], [r, 0.9], [r * 1.05, 1.02], [r * 0.9, 1.16], [r * 0.4, 1.26], [0, 1.27]], x, TOP, z, 20);
  k.box(M.white, 1.6, 0.8, 0.7, 5.3, TOP + 0.42, -2.2, { b: 0.05 }); k.box(M.yellow, 1.0, 0.55, 0.55, 7.6, TOP + 0.3, -5.8, { b: 0.05 });
  deckCrane(k, M, 6.6, TOP, -4.3);

  const root = k.build('house');
  for (const s of [-1, 1]) { const f = new THREE.Object3D(); f.name = s < 0 ? 'floodlightPort' : 'floodlightStbd'; f.position.set(s * 5.8, 12.7, ZW + 0.95); root.add(f); }
  const mk = (n, x, y, z) => { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); root.add(o); };
  mk('frcRecess', 6.75, 3.2, -5.05); mk('frcDavitSpot', 8.25, 3.2, -6.95);
  return root;
}

// Ventilation louvre in a wall frame / on a face looking aft
function louvre(k, M, x, y, z, w, h) { k.box(M.dark, w, h, 0.02, x, y, z, { b: 0 }); for (let i = 0; i <= Math.round(h / 0.09); i++) k.box(M.frame, w, 0.015, 0.07, x, y - h / 2 + i * 0.09, z + 0.02, { rx: 0.6, b: 0 }); }
const louvre3 = louvre;

// Small knuckle-boom provision crane, folded
function deckCrane(k, M, x, y, z) {
  k.lathe(M.cream, [[0.62, 0], [0.62, 0.06], [0.42, 0.12], [0.38, 1.7], [0.5, 1.78], [0.5, 1.95], [0, 1.96]], x, y, z, 24);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; k.cyl(M.steel, V(x + Math.cos(a) * 0.55, y + 0.05, z + Math.sin(a) * 0.55), V(x + Math.cos(a) * 0.55, y + 0.11, z + Math.sin(a) * 0.55), 0.03, 0.03, 6); }
  k.box(M.cream, 0.8, 0.75, 1.0, x, y + 2.3, z, { b: 0.08 }); k.box(M.dark, 0.5, 0.5, 0.5, x + 0.55, y + 2.25, z + 0.2);
  const A = V(x, y + 2.7, z), B = V(x - 0.2, y + 3.75, z + 2.7), C = V(x - 0.35, y + 2.2, z + 3.7);
  k.beam(M.cream, A, B, 0.34, 0.46, V(0, 1, -0.4), 0.05); k.beam(M.cream, B, C, 0.26, 0.34, V(0, 0.5, 1), 0.04);
  k.cyl(M.cream, V(x, y + 2.0, z + 0.45), V(x - 0.1, y + 2.75, z + 1.25), 0.1, 0.1, 12); k.cyl(M.chrome, V(x - 0.1, y + 2.75, z + 1.25), V(x - 0.13, y + 3.05, z + 1.55), 0.055, 0.055, 10);
  k.cyl(M.cream, B.clone().add(V(0, 0.3, -0.9)), B.clone().add(V(0, 0.05, 0.35)), 0.075, 0.075, 10);
  for (const p of [A, B]) k.cyl(M.steel, p.clone().add(V(-0.28, 0, 0)), p.clone().add(V(0.28, 0, 0)), 0.09, 0.09, 14);
  k.cyl(M.wire, C, C.clone().add(V(0, -0.5, 0)), 0.014, 0.014, 6); k.box(M.yellow, 0.18, 0.26, 0.12, C.x, C.y - 0.6, C.z); k.add(M.steel, new THREE.TorusGeometry(0.09, 0.025, 8, 16, 4.6).translate(C.x, C.y - 0.82, C.z));
}
