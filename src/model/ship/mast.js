// =============================================================
// mast.js — the bridge roof ("monkey island") and the main mast, after
// Harsh's three-view mast picture:
//   white mast house with a sloping front, black tapered mast with a ladder,
//   lower platform  : blue S-band radar (sees far, sees through rain)
//   middle platform : white X-band radar (sharp picture close in)
//   top cage        : DGPS aerials, wind sensors, yardarm with signal halyards
//   topmast         : red-white-red "restricted in ability to manoeuvre" lights
//   roof            : satellite domes, searchlights, Fanbeam and CyScan lasers,
//                     compass, funnel with its exhaust pipes, whip aerials
// The DP sensors' positions are the ones in config.js (sensors): if you move
// something here, move it there too, because the DP corrects for them.
// =============================================================

import * as THREE from 'three';
import { Kit, V, offsetPolygon, signMaterial } from '../../utils/kit.js';
import { WH } from './wheelhouse.js';
import { lantern } from './bow.js';
import { CONFIG } from '../../config.js';

const R = WH.roofY, ZM = -21;                              // roof height, mast centre line z
const S = CONFIG.sensors, pos = (s) => V(s.y, -s.z, -s.x);     // ship axes -> model axes

// Mast tube: outline at height y (rounded rectangle, wider at the foot, leaning aft on its front face)
const FOOT = 19.95, HEAD = 28.3;
function tubeRing(y) {
  const t = (y - FOOT) / (HEAD - FOOT), a = 0.95 - 0.4 * t, front = 1.5 - 0.75 * t, back = 1.15 - 0.4 * t, r = [];
  for (let i = 0; i < 28; i++) { const q = (i / 28) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), p = 0.55; r.push(V(Math.sign(c) * Math.pow(Math.abs(c), p) * a, y, ZM + Math.sign(s) * Math.pow(Math.abs(s), p) * (s > 0 ? back : front))); }
  return r;
}

export function addMast(parent, M) {
  const k = new Kit(), g = new THREE.Group(); g.name = 'monkeyIslandAssembly';
  const moving = [];
  const spin = (name, p, build, extra) => { const q = new Kit(); build(q); const o = q.build(name); o.position.copy(p); Object.assign(o.userData, extra); moving.push(o); return o; };
  const mark = (name, p, child) => { const o = new THREE.Object3D(); o.name = name; o.position.copy(p); if (child) { child.position.set(0, 0, 0); o.add(child); } g.add(o); return o; };

  // ---------- Roof edge rail ----------
  k.rail(M.white, offsetPolygon(WH.poly, -0.08).map(([x, z]) => V(x, R, z)), { closed: true, step: 1.4 });

  // ---------- Mast house: white, sloping front, deck and rails on top ----------
  const H = 19.9, zf = -25.6, za = -17.4, w = 2.75;
  { // side outline in z-y, pushed across the ship
    const o = [[zf, R], [zf, 18.7], [zf + 1.05, H], [za, H], [za, R]], cw = w, ch = 0.55;
    for (let i = 0; i < 4; i++) { const [z0, y0] = o[i], [z1, y1] = o[i + 1]; const c0 = i === 0 ? cw - ch : i === 1 ? cw - ch : cw, c1 = i <= 1 ? cw - ch : cw; if (i === 2) continue; k.plate(M.white, V(c0, y0, z0), V(-c0, y0, z0), V(-c1, y1, z1), V(c1, y1, z1), 0.05); }
    for (const s of [1, -1]) {
      const q = (a, b, c, d) => (s > 0 ? k.plate(M.white, a, b, c, d, 0.05) : k.plate(M.white, b, a, d, c, 0.05));
      q(V(s * w, R, zf + 0.55), V(s * (w - ch), R, zf), V(s * (w - ch), 18.7, zf), V(s * w, 18.7, zf + 0.55)); q(V(s * w, 18.7, zf + 0.55), V(s * (w - ch), 18.7, zf), V(s * (w - ch), H, zf + 1.05), V(s * w, H, zf + 1.6)); q(V(s * w, R, za), V(s * w, R, zf + 0.55), V(s * w, 18.7, zf + 0.55), V(s * w, 18.7, za)); q(V(s * w, 18.7, za), V(s * w, 18.7, zf + 0.55), V(s * w, H, zf + 1.6), V(s * w, H, za));
    }
    k.deck(M.grey, [[-w - 0.05, za + 0.05], [-w - 0.05, zf + 1.6], [-w + ch, zf + 1.0], [w - ch, zf + 1.0], [w + 0.05, zf + 1.6], [w + 0.05, za + 0.05]].reverse(), H + 0.03, 0.08, M.white);
    k.rail(M.white, [V(w, H, za), V(w, H, zf + 1.65), V(w - ch, H, zf + 1.12), V(-w + ch, H, zf + 1.12), V(-w, H, zf + 1.65), V(-w, H, za)], { closed: true, step: 1.2 });
    k.at(V(0, R, zf), V(0, 0, -1), () => { k.move(1.45, 0.1, 0, () => { k.box(M.frame, 0.82, 1.35, 0.08, 0, 0.8, 0.03, { b: 0.03 }); k.box(M.white, 0.68, 1.2, 0.08, 0, 0.8, 0.06, { b: 0.03 }); for (const y of [0.4, 1.2]) k.box(M.steel, 0.16, 0.05, 0.05, -0.36, y, 0.1); k.box(M.steel, 0.05, 0.3, 0.05, 0.24, 0.8, 0.12); }); k.cyl(M.frame, V(-2.0, 1.0, 0.09), V(0.9, 1.0, 0.09), 0.022, 0.022, 8); k.bulkheadLamp(M, -0.2, 1.62); });
    k.at(V(w, R, zf + 2.4), V(1, 0, 0), () => { k.extinguisher(M, 0.6, 1.25); k.move(-0.9, 0, 0, () => k.door(M, 0, { h: 1.75, sill: 0.25 })); k.pipe(M.white, [V(-1.9, 0, 0.12), V(-1.9, 2.2, 0.12), V(-2.1, 2.6, 0.12), V(-2.1, 2.9, 0.12)], 0.05, 8); k.box(M.frame, 0.5, 0.7, 0.2, -2.8, 1.4, 0.1); });
    k.at(V(-w, R, zf + 2.4), V(-1, 0, 0), () => { k.extinguisher(M, -0.6, 1.25); k.box(M.frame, 0.9, 0.7, 0.05, 2.0, 1.9, 0.02); for (let i = 0; i < 8; i++) k.box(M.dark, 0.8, 0.03, 0.05, 2.0, 1.62 + i * 0.08, 0.04, { rx: 0.5, b: 0 }); k.pipe(M.white, [V(3.2, 0, 0.12), V(3.2, 1.9, 0.12), V(3.7, 2.4, 0.12), V(3.7, 2.9, 0.12)], 0.05, 8); });
    k.ladder(M.white, V(-1.6, R, za + 0.16), V(-1.6, H + 1.0, za + 0.16), V(0, 0, 1), 0.42);
    k.box(M.white, 1.6, 0.9, 0.8, 1.0, R + 0.46, za + 0.55, { b: 0.05 });
  }
  for (const s of [1, -1]) searchlight(k, M, s * 1.55, H + 0.03, zf + 1.75, 0.34, 0.5);

  // ---------- The black mast ----------
  const rings = []; for (let i = 0; i <= 14; i++) rings.push(tubeRing(FOOT - 0.05 + ((HEAD - FOOT + 0.05) * i) / 14));
  k.loft(M.black, rings, { closed: true });
  for (const y of [FOOT + 0.05, 22.2, 24.9]) { const a = tubeRing(y - 0.04).map((p) => p.clone()), b = tubeRing(y + 0.04); for (const r of [a, b]) r.forEach((p) => { p.x *= 1.045; p.z = ZM + (p.z - ZM) * 1.035; }); k.loft(M.black, [a, b], { closed: true }); }        // weld collars
  const front = (y) => ZM - (1.5 - (0.75 * (y - FOOT)) / (HEAD - FOOT));
  k.ladder(M.frame, V(0, FOOT, front(FOOT) - 0.17), V(0, HEAD, front(HEAD) - 0.17), V(0, 0, -1), 0.44);
  k.at(V(0.93, 20.9, ZM + 0.1), V(1, 0.05, 0), () => { k.box(M.black, 0.62, 1.15, 0.06, 0, 0, 0.02, { b: 0.05 }); for (const y of [-0.35, 0.35]) k.box(M.steel, 0.12, 0.04, 0.05, 0.25, y, 0.07); });
  for (const s of [1, -1]) for (const o of [0, 0.09, 0.18]) k.cyl(M.rubber, V(s * (0.5 + o), FOOT, ZM + 1.2), V(s * (0.28 + o * 0.7), HEAD - 0.1, ZM + 0.8), 0.028, 0.028, 6);       // cables up the back

  // Platform: chequer deck with an edge channel, knee brackets like shark fins, rail
  function platform(y, poly, { rail = M.black, h = 1.0, arms = [] } = {}) {
    k.deck(M.black, poly, y, 0.05); for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; k.beam(M.black, V(p[0], y - 0.07, p[1]), V(q[0], y - 0.07, q[1]), 0.17, 0.05, V(0, 0, 1).add(V(0.001, 0, 0)), 0.008); }
    k.rail(rail, offsetPolygon(poly, -0.05).map(([x, z]) => V(x, y, z)), { closed: true, h, step: 0.95, r: 0.017 });
    for (const [x0, z0, x1, z1, drop] of arms) { const a = V(x0, y - 0.08, z0), b = V(x1, y - 0.08, z1), c = V(x0, y - drop, z0), e = V(x1, y - 0.2, z1); k.plate(M.black, a, b, e, c, 0.05); k.beam(M.black, c, e, 0.14, 0.05, b.clone().sub(a).cross(V(0, 1, 0)), 0.006); }
  }
  const wingPoly = (hx, zf0, za0, c) => [[-hx, zf0 + c], [-hx, za0 - 0.4], [-hx + 0.5, za0], [hx - 0.5, za0], [hx, za0 - 0.4], [hx, zf0 + c], [1.0, zf0], [-1.0, zf0]].reverse();
  platform(22.15, wingPoly(3.1, -24.75, -20.1, 1.9), { arms: [[0.8, ZM, 3.0, ZM, 0.95], [-0.8, ZM, -3.0, ZM, 0.95], [0.45, -22.2, 0.7, -24.6, 0.8], [-0.45, -22.2, -0.7, -24.6, 0.8]] });
  platform(24.85, wingPoly(2.6, -24.1, -20.2, 1.6), { arms: [[0.7, ZM, 2.5, ZM, 0.85], [-0.7, ZM, -2.5, ZM, 0.85], [0.4, -21.9, 0.6, -24.0, 0.7], [-0.4, -21.9, -0.6, -24.0, 0.7]] });
  // top cage: octagon with a double rail, knee braces below
  const oct = [[-1.95, -22.0], [-1.95, -20.0], [-1.1, -19.15], [1.1, -19.15], [1.95, -20.0], [1.95, -22.0], [1.1, -22.85], [-1.1, -22.85]].reverse();
  platform(HEAD, oct, { h: 1.25 });
  for (const [x, z] of [[1.8, ZM - 0.6], [1.8, ZM + 0.6], [-1.8, ZM - 0.6], [-1.8, ZM + 0.6]]) k.cyl(M.black, V(x * 0.35, 26.8, ZM + (z - ZM) * 0.8), V(x, HEAD - 0.1, z), 0.05, 0.05, 8);
  // lamp arms under the cage
  for (const s of [1, -1]) { k.beam(M.black, V(s * 0.4, 26.75, ZM - 0.4), V(s * 2.3, 26.75, ZM - 0.4), 0.09, 0.09, V(0, 1, 0)); lantern(k, M, M.redLens, s * 2.2, 26.8, ZM - 0.4, 1.15); k.lathe(M.steel, [[0, 0], [0.16, 0.05], [0.18, 0.2], [0.12, 0.34], [0, 0.36]], s * 1.55, 26.82, ZM - 0.4, 16); lantern(k, M, M.redLens, s * 3.02, 22.17, ZM - 1.6, 1.1); lantern(k, M, M.redLens, s * 2.52, 24.87, ZM - 1.4, 1.1); }

  // ---------- Radars ----------
  const radar = (cfg, L, H0, mat, name, rpm) => {
    const p = pos(cfg), y0 = name === 'radar1' ? 24.86 : 22.16;
    k.lathe(M.white, [[0.36, 0], [0.36, 0.06], [0.2, 0.12], [0.2, p.y - y0 - 0.78], [0.3, p.y - y0 - 0.7]], p.x, y0, p.z, 20);
    k.box(M.white, 0.62, 0.52, 0.72, p.x, p.y - 0.46, p.z, { b: 0.11 }); k.cyl(M.white, V(p.x, p.y - 0.22, p.z), V(p.x, p.y - 0.1, p.z), 0.17, 0.13, 20);
    const a = spin('antenna', p, (q) => { q.box(M.white, 0.5, 0.1, 0.22, 0, -0.07, 0, { b: 0.03 }); const n = 14, ring = (x, sc) => { const o = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; o.push(V(x, 0.12 + Math.sin(t) * H0 * 0.5 * sc, Math.cos(t) * 0.17 * sc)); } return o; };
      q.loft(mat, [ring(-L / 2 + 0.09, 1), ring(L / 2 - 0.09, 1)], { closed: true, flip: true }); for (const s of [1, -1]) q.loft(M.white, [ring(s * (L / 2 - 0.1), 1.05), ring(s * (L / 2 - 0.03), 1.05), ring(s * L / 2, 0.75), ring(s * L / 2, 0.01)], { closed: true, flip: s > 0 });
      if (L > 3) for (const s of [1, -1]) q.at(V(0, 0.12, s * 0.175), V(0, 0, s), () => q.box(M.white, 0.9, 0.08, 0.004, 0, 0, 0, { b: 0 })); }, { rpm });
    mark(name, p, a);
  };
  radar(S.radar1, 2.0, 0.17, M.white, 'radar1', 26); radar(S.radar2, 3.95, 0.27, M.blue, 'radar2', 22);

  // ---------- Yardarm with signal halyards ----------
  for (const s of [1, -1]) {
    k.cyl(M.black, V(s * 1.9, HEAD + 0.35, ZM), V(s * 3.3, HEAD + 0.35, ZM), 0.05, 0.035, 8); k.cyl(M.black, V(s * 1.95, HEAD + 1.25, ZM), V(s * 3.1, HEAD + 0.38, ZM), 0.022, 0.022, 6);
    for (const x of [2.4, 3.2]) { k.cyl(M.steel, V(s * x, HEAD + 0.3, ZM), V(s * x, HEAD + 0.12, ZM), 0.025, 0.025, 6); for (const o of [0, 0.07]) k.cyl(M.frame, V(s * x + o, HEAD + 0.12, ZM), V(s * (x + 0.6) + o, R + 1.05, ZM + 2.8), 0.006, 0.006, 4); }
    k.cyl(M.black, V(s * 1.9, HEAD, ZM - 0.9), V(s * 1.9, HEAD + 2.0, ZM - 0.9), 0.055, 0.04, 8);
    k.cyl(M.white, V(s * 1.95, HEAD + 1.0, ZM + 0.95), V(s * 1.95, HEAD + 5.6, ZM + 0.95), 0.02, 0.007, 6);
  }
  // Ship's flag of the host country is not carried: only the halyards

  // ---------- Topmast ----------
  for (const [x, z] of [[0.55, 0.5], [-0.55, 0.5], [0, -0.75]]) k.cyl(M.black, V(x, HEAD, ZM + z), V(x * 0.25, 31.6, ZM + z * 0.25), 0.055, 0.045, 8);
  for (const y of [29.2, 30.1, 31.0]) { const t = 1 - ((y - HEAD) / 3.3) * 0.75, a = [[0.55, 0.5], [-0.55, 0.5], [0, -0.75]].map(([x, z]) => V(x * t, y, ZM + z * t)); for (let i = 0; i < 3; i++) k.cyl(M.black, a[i], a[(i + 1) % 3], 0.025, 0.025, 6); }
  k.cyl(M.black, V(0, 31.2, ZM), V(0, 34.3, ZM), 0.09, 0.05, 12); k.cyl(M.steel, V(0, 34.3, ZM), V(0, 35.6, ZM), 0.02, 0.006, 6); for (const a of [0, 2.1, 4.2]) k.cyl(M.steel, V(0, 34.35, ZM), V(Math.cos(a) * 0.16, 34.9, ZM + Math.sin(a) * 0.16), 0.008, 0.005, 5);
  k.add(M.black, new THREE.TorusGeometry(0.55, 0.022, 6, 28).rotateX(Math.PI / 2).translate(0, 31.6, ZM)); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.4; k.cyl(M.black, V(0, 31.6, ZM), V(Math.cos(a) * 0.55, 31.6, ZM + Math.sin(a) * 0.55), 0.018, 0.018, 5); }
  k.cyl(M.black, V(0.55, 31.6, ZM), V(0.55, 32.5, ZM), 0.03, 0.025, 6); k.lathe(M.white, [[0.07, 0], [0.07, 0.24], [0.03, 0.3], [0, 0.3]], 0.55, 32.5, ZM, 12); k.cyl(M.black, V(-0.55, 31.6, ZM), V(-0.55, 32.8, ZM), 0.02, 0.01, 6);
  // Red-white-red lights on brackets on the aft face, 2 m apart (COLREG Rule 27, shown while on DP)
  [['ramTop', 33.9, M.redLens], ['ramMid', 31.9, M.lampOff], ['ramBottom', 29.9, M.redLens]].forEach(([n, y, m]) => { k.beam(M.black, V(0, y - 0.26, ZM + 0.05), V(0, y - 0.26, ZM + 0.72), 0.07, 0.04, V(0, 1, 0)); lantern(k, M, m, 0, y - 0.18, ZM + 0.62, 1.15); mark(n, V(0, y, ZM + 0.62)); });
  // Second masthead light (the higher one, Rule 23) on the front of the cage, horn below it
  k.beam(M.black, V(0, 27.55, front(27.5) + 0.1), V(0, 27.55, front(27.5) - 0.65), 0.1, 0.05, V(0, 1, 0)); lantern(k, M, M.lampOff, 0, 27.58, front(27.5) - 0.52, 1.2); mark('mastheadAft', V(0, 27.78, front(27.5) - 0.55));
  k.at(V(0.75, 24.45, -23.2), V(0.2, -0.1, -1), () => { k.lathe(M.steel, [[0.05, 0], [0.06, 0.25], [0.1, 0.42], [0.24, 0.56], [0.22, 0.57], [0.07, 0.4]], 0, 0, 0, 20, { rx: Math.PI / 2 }); });

  // ---------- DP sensors on the cage ----------
  for (const n of ['dgps1', 'dgps2']) { const p = pos(S[n]); k.cyl(M.black, V(p.x, HEAD, p.z), V(p.x, p.y - 0.42, p.z), 0.045, 0.045, 10); k.lathe(M.dome, [[0.06, -0.42], [0.1, -0.36], [0.2, -0.3], [0.215, -0.2], [0.215, 0.1], [0.19, 0.24], [0.12, 0.34], [0, 0.38]], p.x, p.y, p.z, 22); mark(n, p); }
  for (const n of ['anemo1', 'anemo2', 'anemo3']) {
    const p = pos(S[n]), s = Math.sign(p.x);
    if (n === 'anemo3') k.cyl(M.black, V(p.x, HEAD, p.z), V(p.x, p.y - 0.2, p.z), 0.05, 0.035, 10);            // its own pole on the front of the cage
    else k.pipe(M.black, [V(s * 1.9, HEAD + 1.6, ZM), V(p.x - s * 0.1, HEAD + 1.6, ZM), V(p.x, HEAD + 1.75, ZM), V(p.x, p.y - 0.24, ZM)], 0.03, 8); k.cyl(M.black, V(p.x, p.y - 0.26, p.z), V(p.x, p.y - 0.02, p.z), 0.055, 0.045, 12);
    const holder = mark(n, p);
    const cups = spin('cups', V(0, 0.06, 0), (q) => { q.cyl(M.black, V(0, -0.06, 0), V(0, 0.05, 0), 0.03, 0.03, 8); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, c = V(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2); q.cyl(M.steel, V(0, 0, 0), c, 0.008, 0.008, 5); q.add(M.black, new THREE.SphereGeometry(0.055, 10, 6, 0, Math.PI).rotateY(-a).translate(c.x, c.y, c.z)); } });
    const vane = spin('vane', V(0, -0.2, 0), (q) => { q.cyl(M.steel, V(0, 0, -0.32), V(0, 0, 0.3), 0.01, 0.01, 6); q.box(M.black, 0.01, 0.2, 0.18, 0, 0.03, 0.3, { b: 0 }); q.ball(M.black, V(0, 0, -0.32), 0.028, 8); });
    holder.add(cups, vane);
  }

  // ---------- On the roof ----------
  for (const s of [1, -1]) {
    satDome(k, M, s * 5.0, R, -25.0, 1.02); searchlight(k, M, s * 3.1, R, -28.4, 0.42, 1.15); searchlight(k, M, s * 6.7, R, -21.8, 0.42, 1.15);
    for (const [x, z, h] of [[6.95, -23.6, 8.6], [6.95, -14.2, 6.8]]) { k.cyl(M.white, V(s * x, R, z), V(s * x, R + 1.7, z), 0.045, 0.035, 8); k.cyl(M.frame, V(s * x, R + 1.7, z), V(s * x, R + h, z), 0.016, 0.004, 6); for (const [a, b] of [[0.45, 0.4], [-0.45, 0.4]]) k.cyl(M.white, V(s * x + a, R, z + b), V(s * x, R + 1.2, z), 0.018, 0.018, 6); }
  }
  satDome(k, M, 4.7, R, -13.4, 0.72); k.lathe(M.dome, [[0.1, 0], [0.1, 0.9], [0.24, 0.95], [0.28, 1.1], [0.24, 1.32], [0.1, 1.42], [0, 1.43]], -2.0, R, -27.2, 20);
  // standard magnetic compass on the centre line
  k.lathe(M.white, [[0.3, 0], [0.3, 0.06], [0.22, 0.12], [0.19, 0.95], [0.25, 1.05], [0.25, 1.12]], 0, R, -26.6, 20); k.lathe(M.white, [[0.25, 1.12], [0.24, 1.26], [0.15, 1.38], [0, 1.41]], 0, R, -26.6, 20); for (const s of [1, -1]) k.ball(M.dark, V(s * 0.36, R + 1.02, -26.6), 0.1, 14);
  // Fanbeam: laser head on a pedestal in front
  const fb = pos(S.fanbeam); k.lathe(M.white, [[0.32, 0], [0.32, 0.05], [0.14, 0.1], [0.12, fb.y - R - 0.36], [0.22, fb.y - R - 0.3], [0.22, fb.y - R - 0.24]], fb.x, R, fb.z, 20);
  const holder = new THREE.Group(); holder.name = 'fanbeamUnit'; g.add(holder); const fm = new THREE.Object3D(); fm.name = 'fanbeam'; fm.position.copy(fb); holder.add(fm);
  holder.add(spin('head', fb, (q) => { q.cyl(M.white, V(0, -0.24, 0), V(0, -0.16, 0), 0.2, 0.2, 20); q.box(M.white, 0.46, 0.34, 0.42, 0, 0.02, 0, { b: 0.05 }); q.box(M.shade, 0.32, 0.14, 0.02, 0, 0.05, -0.215, { b: 0 }); q.box(M.white, 0.5, 0.03, 0.5, 0, 0.21, -0.02); }));
  // funnel casing (port, aft) with four angled exhausts; vents and lockers to starboard
  funnel(k, M, -4.6, R, -13.6);
  k.box(M.white, 1.5, 1.1, 1.1, 2.2, R + 0.56, -10.6, { b: 0.06 }); k.box(M.white, 1.0, 0.9, 0.8, 4.0, R + 0.46, -10.2, { b: 0.06 }); for (const [x, z] of [[1.0, -13.2], [-1.4, -10.6]]) k.lathe(M.white, [[0.18, 0], [0.18, 0.7], [0.32, 0.7], [0.33, 0.8], [0.28, 0.92], [0, 1.0]], x, R, z, 18);
  k.box(M.white, 1.1, 1.0, 0.7, 6.2, R + 0.52, -17.2, { b: 0.05 }); k.box(M.orange, 0.9, 0.5, 0.5, -6.4, R + 0.27, -18.4, { b: 0.05 });
  for (const [x, z] of [[2.4, -16.2], [-2.4, -16.2]]) k.pipe(M.steel, [V(x, R + 0.1, z), V(x, R + 0.1, -9.4)], 0.04, 6);
  mark('dpAlertLamps', V(-3.4, R + 0.05, -8.9));

  const still = k.build('mastStatic'); g.add(still);
  const ants = [], cups = [], vanes = []; let head = null, t = 0;
  g.traverse((o) => { if (o.name === 'antenna') ants.push(o); else if (o.name === 'cups') cups.push(o); else if (o.name === 'vane') vanes.push(o); else if (o.name === 'head') head = o; });
  g.userData.update = (dt = 0) => {
    t += dt; for (const a of ants) a.rotation.y -= Math.PI * 2 * (a.userData.rpm / 60) * dt;
    for (const c of cups) c.rotation.y += 9.5 * dt;                                                  // GUESS, not tied to the wind speed
    for (const v of vanes) v.rotation.y = Math.sin(t * 0.45) * 0.35;
    if (head) head.rotation.y = Math.sin(t * 0.8) * 0.65;
  };
  parent.add(g); return g;
}

// Searchlight on a tripod: drum, glass, yoke
function searchlight(k, M, x, y, z, r, h) {
  for (const a of [0.5, 2.6, 4.7]) { k.cyl(M.white, V(x + Math.cos(a) * h * 0.32, y, z + Math.sin(a) * h * 0.32), V(x, y + h * 0.8, z), 0.02, 0.02, 6); k.box(M.white, 0.12, 0.02, 0.12, x + Math.cos(a) * h * 0.32, y + 0.01, z + Math.sin(a) * h * 0.32, { b: 0 }); }
  k.cyl(M.white, V(x, y, z), V(x, y + h, z), 0.05, 0.07, 12); k.box(M.white, 0.24, 0.2, 0.24, x, y + h * 0.86, z);
  for (const s of [1, -1]) k.box(M.white, 0.03, r * 1.5, 0.1, x + s * (r + 0.03), y + h + r * 0.72, z); k.box(M.white, r * 2 + 0.1, 0.04, 0.1, x, y + h, z);
  const c = V(x, y + h + r + 0.05, z), d = V(0, -0.06, -1).normalize();
  k.at(c, d, () => { k.lathe(M.white, [[0, -0.3], [r * 0.6, -0.27], [r * 0.95, -0.1], [r, 0.2], [r * 1.05, 0.21], [r * 1.05, 0.26], [r * 0.94, 0.26]], 0, 0, 0, 24, { rx: Math.PI / 2 }); k.cyl(M.dark, V(0, 0, 0.17), V(0, 0, 0.215), r * 0.94, r * 0.94, 24); k.cyl(M.lampOff, V(0, 0, 0.17), V(0, 0, 0.23), r * 0.3, r * 0.3, 16); });
}
// Satellite dome on a flared pedestal with tripod stays
function satDome(k, M, x, y, z, r) {
  k.lathe(M.white, [[r * 0.6, 0], [r * 0.6, 0.05], [r * 0.34, 0.12], [r * 0.22, 0.45], [r * 0.2, r * 1.15], [r * 0.3, r * 1.4], [r * 0.62, r * 1.62], [r * 0.7, r * 1.66]], x, y, z, 24);
  k.lathe(M.dome, [[0, r * 1.66], [r * 0.86, r * 1.68], [r * 0.97, r * 1.76], [r, r * 1.9], [r, r * 2.75], [r * 0.95, r * 3.05], [r * 0.82, r * 3.32], [r * 0.6, r * 3.54], [r * 0.32, r * 3.68], [0, r * 3.72]], x, y, z, 32); k.add(M.frame, new THREE.TorusGeometry(r * 1.005, 0.018, 6, 40).rotateX(Math.PI / 2).translate(x, y + r * 1.95, z));
  for (const a of [0.3, 2.4, 4.5]) k.cyl(M.white, V(x + Math.cos(a) * r * 0.95, y, z + Math.sin(a) * r * 0.95), V(x + Math.cos(a) * r * 0.2, y + r * 1.25, z + Math.sin(a) * r * 0.2), 0.028, 0.028, 8);
}
// Funnel: white tapered casing, black top, four exhaust pipes bent aft
function funnel(k, M, x, y, z) {
  const sq = (hx, hz, c, h, dz = 0) => [[-hx, -hz + c], [-hx, hz - c], [-hx + c, hz], [hx - c, hz], [hx, hz - c], [hx, -hz + c], [hx - c, -hz], [-hx + c, -hz]].map(([a, b]) => V(x + a, y + h, z + b + dz));
  const a = sq(1.5, 1.6, 0.25, 0), b = sq(1.22, 1.3, 0.22, 2.3, 0.15), c = sq(1.18, 1.25, 0.22, 2.95, 0.2), f = { closed: true, smooth: false, flip: true };
  k.loft(M.white, [a, b], f); k.loft(M.black, [b, c], f); k.deck(M.black, c.map((p) => [p.x, p.z]), y + 2.95, 0.02);
  k.at(V(x - 1.36, y + 1.2, z), V(-1, 0.12, 0), () => { k.box(M.frame, 1.2, 0.95, 0.05, 0, 0, 0); for (let i = 0; i < 9; i++) k.box(M.dark, 1.08, 0.03, 0.05, 0, -0.36 + i * 0.09, 0.03, { rx: 0.5, b: 0 }); });
  k.at(V(x + 1.36, y + 0.1, z + 0.2), V(1, 0.12, 0), () => k.door(M, 0, { h: 1.6, sill: 0.15, glass: false })); k.ladder(M.steel, V(x - 0.4, y, z + 1.72), V(x - 0.4, y + 3, z + 1.52), V(0, 0, 1), 0.36);
  for (const [px, pz, r, h] of [[-0.55, -0.35, 0.27, 1.35], [0.45, -0.45, 0.27, 1.35], [-0.2, 0.55, 0.2, 1.0], [0.7, 0.5, 0.14, 0.8]]) {
    const p = V(x + px, y + 2.9, z + pz + 0.2), pts = [p, p.clone().add(V(0, h * 0.6, 0)), p.clone().add(V(0, h * 0.95, 0.22)), p.clone().add(V(0, h * 1.25, 0.75))]; k.pipe(M.black, pts, r, 18, { div: 18 }); const e = pts[3], d = pts[3].clone().sub(pts[2]).normalize();
    k.cyl(M.shade, e.clone().addScaledVector(d, -0.05), e.clone().addScaledVector(d, 0.012), r * 0.86, r * 0.86, 18); k.at(e, d, () => k.add(M.dark, new THREE.TorusGeometry(r, 0.02, 6, 22))); k.cyl(M.steel, p, p.clone().add(V(0, 0.08, 0)), r * 1.3, r * 1.3, 18);
  }
}
