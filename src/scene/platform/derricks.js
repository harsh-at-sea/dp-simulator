// =============================================================
// derricks.js — the two drilling towers.
//   Derrick A: red and white, on a white steel-clad base (drill floor 9.5 m
//              above the top deck). Top about 92 m above the sea.
//   Derrick B: grey steel with a clad band half-way up and the pipe bundle
//              running down below it.
// A derrick lifts the drill string: the travelling block (yellow) hangs on
// steel wires from the crown at the top; joints of drill pipe stand racked
// inside. Sizes are GUESSES from pictures.
// =============================================================

import * as THREE from 'three';
import { Kit, V, cladModule, corrugated } from './yard.js';

// Lattice tower: half-width w(t) from y0 to y1 in n bays, colour(t) gives the paint
function lattice(k, cx, cz, y0, y1, w0, w1, n, colour, { leg = 0.24, br = 0.11 } = {}) {
  const at = (i, a) => { const t = i / n, w = w0 + (w1 - w0) * t, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]][a % 4]; return V(cx + c[0] * w, y0 + (y1 - y0) * t, cz + c[1] * w); };
  for (let i = 0; i < n; i++) for (let a = 0; a < 4; a++) {
    const m = colour(i / n), p = at(i, a), q = at(i + 1, a), p2 = at(i, a + 1), q2 = at(i + 1, a + 1), o = V((p.x + p2.x) / 2 - cx, 0, (p.z + p2.z) / 2 - cz);
    k.beam(m, p, q, leg * 1.5, leg * 1.5, V(p.x - cx, 0, p.z - cz), 0.02); k.beam(m, q, q2, br * 2.2, br * 1.6, o, 0); k.cyl(m, p, q2, br, br, 6); k.cyl(m, p2, q, br, br, 6);
    k.box(m, 0.5, 0.5, 0.5, q.x, q.y, q.z, { b: 0 });
  }
  return at;
}
const ringDeck = (k, M, x, y, z, w, out, rail) => { k.box(M.grating, 2 * (w + out), 0.1, out, x, y, z + w + out / 2, { b: 0 }); k.box(M.grating, 2 * (w + out), 0.1, out, x, y, z - w - out / 2, { b: 0 }); k.box(M.grating, out, 0.1, 2 * w, x + w + out / 2, y, z, { b: 0 }); k.box(M.grating, out, 0.1, 2 * w, x - w - out / 2, y, z, { b: 0 }); const e = w + out - 0.05; k.rail(rail, [V(x - e, y + 0.05, z - e), V(x + e, y + 0.05, z - e), V(x + e, y + 0.05, z + e), V(x - e, y + 0.05, z + e)], { closed: true, r: 0.035, step: 1.5 }); for (const s of [1, -1]) for (const q of [1, -1]) k.cyl(rail, V(x + s * e, y - 0.1, z + q * e), V(x + s * w, y - out * 1.1, z + q * w), 0.07, 0.07, 6); };

function insides(k, M, x, z, floor, top, block, wIn) {                  // pipe stands, guide rails, wires, travelling block and top drive
  for (let i = 0; i < 11; i++) for (let j = 0; j < 5; j++) for (const s of [1, -1]) { const px = x + s * (wIn * 0.42 + j * 0.2), pz = z - wIn * 0.62 + i * 0.2; k.cyl(j % 2 ? M.brown : M.rust, V(px, floor, pz), V(px + s * 0.12, floor + 27, pz + 0.1), 0.075, 0.075, 5); }
  for (const s of [1, -1]) k.box(M.grey, 0.22, top - floor, 0.22, x + s * 0.9, (top + floor) / 2, z + wIn * 0.3, { b: 0 });
  for (let i = 0; i < 6; i++) k.cyl(M.wire, V(x - 0.5 + i * 0.2, block + 1.4, z + 0.2), V(x - 0.4 + i * 0.16, top, z + 0.2), 0.02, 0.02, 4);
  k.box(M.rail, 1.7, 2.6, 0.9, x, block, z + 0.2, { b: 0.18 }); k.cyl(M.grey, V(x, block - 1.3, z + 0.2), V(x, block - 2.2, z + 0.2), 0.25, 0.25, 12); k.box(M.blue, 1.3, 2.4, 1.2, x, block - 3.4, z + 0.2, { b: 0.1 }); k.cyl(M.steel, V(x, block - 4.6, z + 0.2), V(x, floor, z + 0.2), 0.09, 0.09, 8);
}
function crown(k, M, x, y, z, w, paint) {
  ringDeck(k, M, x, y, z, w, 1.0, paint); k.box(M.grating, w * 2, 0.1, w * 2, x, y, z, { b: 0 }); for (const s of [-0.5, 0, 0.5]) { k.cyl(M.rail, V(x + s - 0.09, y + 0.8, z), V(x + s + 0.09, y + 0.8, z), 0.62, 0.62, 20); } k.box(paint, 1.8, 0.4, 0.5, x, y + 0.3, z);
  for (const s of [1, -1]) k.beam(paint, V(x + s * w, y, z - w), V(x + s * 0.4, y + 3.6, z), 0.14, 0.14, V(0, 0, 1), 0); k.beam(paint, V(x - 0.7, y + 3.6, z), V(x + 0.7, y + 3.6, z), 0.2, 0.2, V(0, 0, 1), 0); k.cyl(paint, V(x, y + 3.6, z), V(x, y + 6.6, z), 0.05, 0.02, 6); k.cyl(M.redLens, V(x + 0.5, y + 3.7, z), V(x + 0.5, y + 4.1, z), 0.16, 0.16, 10); k.cyl(M.redLens, V(x + w + 0.9, y + 1.1, z + w), V(x + w + 0.9, y + 1.45, z + w), 0.14, 0.14, 10);
}

export function buildDerricks(M) {
  const k = new Kit({ far: true }), y = 35.05;
  // ---------- A: clad base, then the red and white tower ----------
  const ax = 7.5, az = -8, base = 9.4; const R = { ...M };
  k.move(ax, y, az, () => {
    k.box(M.white, 13.4, base - 1.4, 12.4, 0, (base - 1.4) / 2 + 1.0, 0, { b: 0.04 });
    for (const [p, n, L] of [[V(0, 0, 6.2), V(0, 0, 1), 13.4], [V(0, 0, -6.2), V(0, 0, -1), 13.4], [V(6.7, 0, 0), V(1, 0, 0), 12.4], [V(-6.7, 0, 0), V(-1, 0, 0), 12.4]]) k.at(p, n, () => { corrugated(k, M.white, L, base - 1.8, 0, base / 2 + 0.3, 0, 0.5); k.box(M.grey, L + 0.2, 0.35, 0.2, 0, base - 0.3, 0.08); k.box(M.grey, L + 0.2, 0.3, 0.2, 0, 1.1, 0.08); k.move(-L * 0.3, 1.1, 0.06, () => k.door(M, 0, { h: 2.0, sill: 0.1, colour: M.grey })); k.box(M.frame, 2.2, 1.6, 0.16, L * 0.2, 4.2, 0.08); for (let q = 0; q < 12; q++) k.box(M.dark, 2.0, 0.05, 0.12, L * 0.2, 3.5 + q * 0.12, 0.15, { rx: 0.6, b: 0 }); for (const q of [-0.35, 0, 0.35]) k.box(M.lampOff, 0.8, 0.14, 0.16, L * q, base - 0.9, 0.15); });
    for (const [a, b] of [[-5, -4.6], [5, -4.6], [-5, 4.6], [5, 4.6], [0, 4.6], [0, -4.6]]) k.box(M.yellow, 0.7, 1.2, 0.7, a, 0.5, b, { b: 0.02 });
    k.box(M.grating, 15, 0.14, 14, 0, base, 0, { b: 0 }); k.rail(M.rail, [V(-7.4, base + 0.07, -6.9), V(7.4, base + 0.07, -6.9), V(7.4, base + 0.07, 6.9), V(-7.4, base + 0.07, 6.9)], { closed: true, r: 0.035, step: 1.6 });
    k.move(-5.6, base + 0.07, 4.9, () => cladModule(k, M, 2.8, 2.6, 2.8, M.cream)); k.at(V(-5.6, base + 1.7, 6.32), V(0, 0, 1), () => k.window(M, 2, 1.0)); k.move(5.4, base + 0.07, -4.6, () => { k.box(M.green, 2.6, 1.8, 2.2, 0, 0.9, 0); k.cyl(M.wire, V(-1, 1.6, 1.4), V(1, 1.6, 1.4), 0.7, 0.7, 18); for (const s of [1, -1]) k.cyl(M.green, V(s, 1.6, 1.4), V(s * 1.1, 1.6, 1.4), 1.0, 1.0, 20); });
  });
  k.stairs(M.rail, M.rail, V(ax + 1, y, az + 7.6), V(ax + 7.4, y + base / 2, az + 7.6), 0.95, V(0, 0, 1)); k.box(M.grating, 1.3, 0.09, 2.4, ax + 8, y + base / 2, az + 8.2, { b: 0 }); k.stairs(M.rail, M.rail, V(ax + 7.4, y + base / 2, az + 8.8), V(ax + 1, y + base, az + 8.8), 0.95, V(0, 0, 1)); k.box(M.grating, 1.6, 0.09, 2.6, ax + 0.2, y + base, az + 8, { b: 0 }); k.cyl(M.yellow, V(ax + 8.5, y, az + 9.2), V(ax + 8.5, y + base / 2, az + 9.2), 0.1, 0.1, 8);
  const fa = y + base, ta = 88.4; lattice(k, ax, az, fa, ta, 4.9, 1.15, 13, (t) => (t < 0.24 ? M.white : t < 0.5 ? M.red : t < 0.82 ? M.white : M.red));
  insides(k, M, ax, az, fa, ta, 71, 4.4); ringDeck(k, M, ax, fa + 14.6, az, 3.9, 1.0, M.white); ringDeck(k, M, ax, fa + 27, az, 2.95, 1.1, M.red); k.at(V(ax, fa + 28.6, az + 4.0), V(0, 0, 1), () => { k.box(M.white, 7.6, 2.4, 0.06, 0, -0.2, 0); corrugated(k, M.white, 7.6, 2.4, 0, -0.2, 0.02, 0.45); });
  crown(k, M, ax, ta, az, 1.2, M.red); k.ladder(M.rail, V(ax - 5.2, fa, az + 2), V(ax - 3.0, fa + 26, az + 1.6), V(-1, 0, 0), 0.5, true); k.ladder(M.rail, V(ax - 2.9, fa + 27, az + 0.6), V(ax - 1.4, ta, az + 0.3), V(-1, 0, 0), 0.5, true);
  k.pipe(M.silver, [V(ax + 5.0, fa, az - 3), V(ax + 4.2, fa + 14, az - 2.6), V(ax + 3.6, fa + 16, az - 2.2), V(ax + 1.4, fa + 12, az)], 0.12, 8);

  // ---------- B: grey tower on open legs with a clad band ----------
  const bx = 24.4, bz = -8.6, G = () => M.grey; lattice(k, bx, bz, y, y + 21, 4.3, 3.7, 5, G, { leg: 0.3, br: 0.14 });
  k.move(bx, y + 21, bz, () => { k.box(M.grey, 9.4, 5.0, 9.4, 0, 2.5, 0, { b: 0.05 }); for (const [p, n] of [[V(0, 2.5, 4.7), V(0, 0, 1)], [V(0, 2.5, -4.7), V(0, 0, -1)], [V(4.7, 2.5, 0), V(1, 0, 0)], [V(-4.7, 2.5, 0), V(-1, 0, 0)]]) k.at(p, n, () => { corrugated(k, M.grey, 9.2, 4.4, 0, 0, 0, 0.5); k.window(M, 1.3, 0.8, -2.2, 0.4); k.window(M, 1.3, 0.8, -0.4, 0.4); k.box(M.frame, 1.5, 1.2, 0.12, 2.6, 0.2, 0.06); k.box(M.lampOff, 1.1, 0.16, 0.18, 0, 2.2, 0.16); }); });
  ringDeck(k, M, bx, y + 21.0, bz, 4.7, 1.1, M.rail); ringDeck(k, M, bx, y + 26.1, bz, 3.6, 1.4, M.rail); k.box(M.grating, 7.4, 0.1, 7.4, bx, y + 26.1, bz, { b: 0 });
  const fb = y + 26.1, tb = 83.5; lattice(k, bx, bz, fb, tb, 3.3, 1.05, 8, G); ringDeck(k, M, bx, fb + 12.2, bz, 2.3, 0.9, M.grey); crown(k, M, bx, tb, bz, 1.1, M.grey); k.box(M.rail, 1.5, 2.2, 0.9, bx, fb + 15, bz, { b: 0.16 }); for (let i = 0; i < 4; i++) k.cyl(M.wire, V(bx - 0.3 + i * 0.2, fb + 16, bz), V(bx - 0.3 + i * 0.2, tb, bz), 0.02, 0.02, 4);
  k.ladder(M.rail, V(bx - 4.2, y, bz + 1), V(bx - 3.9, y + 20, bz + 1), V(-1, 0, 0), 0.5, true);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) k.cyl((i + j) % 3 ? M.brown : M.silver, V(bx - 2 + i * 0.48, y - 0.2, bz - 1.2 + j * 0.7), V(bx - 1.8 + i * 0.44, y + 21, bz - 1.1 + j * 0.66), 0.13 + ((i * j) % 3) * 0.03, 0.13, 7);
  return k.build('derricks');
}
