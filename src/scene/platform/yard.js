// =============================================================
// yard.js — paints and standard equipment for the oil rig.
// Every function builds one kind of machine in its own small frame
// (x along it, y up, floor at 0), so the decks can be filled with them the
// way a real platform is: vessels, pumps, coolers, cabinets, clad modules.
// Sizes are GUESSES from pictures.
// =============================================================

import * as THREE from 'three';
import { Kit, V } from '../../utils/kit.js';
export { Kit, V };

export function rigPaints() {
  const S = (name, color, roughness, metalness = 0, more = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more }); m.name = name; return m; };
  return {
    yellow: S('rigYellow', 0xd99a14, 0.5, 0.05), rail: S('railYellow', 0xe2b020, 0.5), cream: S('cladCream', 0xe0dac6, 0.6), white: S('cladWhite', 0xe4e6e2, 0.55), grey: S('rigGrey', 0x8b9291, 0.6, 0.15), dark: S('rigDark', 0x33393d, 0.65, 0.3), steel: S('steel', 0x8d9498, 0.42, 0.75), silver: S('insulated', 0xbfc4c6, 0.34, 0.85),
    brown: S('pipeBrown', 0x5a3a29, 0.7, 0.2), red: S('fireRed', 0xa8201a, 0.45), orange: S('orange', 0xd0500f, 0.5), blue: S('blue', 0x2f5f86, 0.55), green: S('green', 0x3d6b4f, 0.6), grating: S('grating', 0x555b5a, 0.85, 0.2), plate: S('deckPlate', 0x6d5748, 0.85), black: S('black', 0x1c1f21, 0.7), wire: S('wire', 0x2a2c2e, 0.6, 0.5), chrome: S('chrome', 0xd5dce3, 0.2, 0.9),
    rust: S('rust', 0x70452c, 0.85), pane: S('accWindowGlass', 0x10181c, 0.05, 0.2), lampOff: S('lampLens', 0xf4f1e2, 0.25), redLens: S('redLens', 0xb3140f, 0.2, 0, { emissive: 0x500300, emissiveIntensity: 0.4 }), frame: S('frame', 0xd8d6c8, 0.5), shade: S('shade', 0x0c0d0e, 0.95),
  };
}
export function random(seed) { let s = seed; return (a = 1, b = 0) => { s = (s * 16807) % 2147483647; return b + ((a - b) * (s - 1)) / 2147483646; }; }

const flange = (k, m, p, d, r) => k.cyl(m, p.clone().addScaledVector(d, -0.04), p.clone().addScaledVector(d, 0.04), r, r, 12);

export function vesselH(k, M, L, r, mat) {                      // horizontal separator on saddles
  const y = r + 0.8; k.lathe(mat, [[0, -L / 2 - r * 0.5], [r * 0.5, -L / 2 - r * 0.43], [r * 0.85, -L / 2 - r * 0.22], [r, -L / 2], [r, L / 2], [r * 0.85, L / 2 + r * 0.22], [r * 0.5, L / 2 + r * 0.43], [0, L / 2 + r * 0.5]], 0, y, 0, 20, { rz: -Math.PI / 2 });
  for (const q of [-0.32, 0.32]) { k.box(M.dark, 0.3, 0.9 + r * 0.4, r * 1.7, q * L, (0.9 + r * 0.4) / 2, 0, { b: 0 }); k.add(M.steel, new THREE.TorusGeometry(r + 0.01, 0.04, 3, 13).rotateY(Math.PI / 2).translate(q * L, y, 0)); }
  for (const q of [-0.38, -0.1, 0.12, 0.36]) { k.cyl(mat, V(q * L, y + r * 0.9, 0), V(q * L, y + r + 0.4, 0), 0.12, 0.12, 10); flange(k, M.steel, V(q * L, y + r + 0.4, 0), V(0, 1, 0), 0.2); }
  k.cyl(M.steel, V(0.24 * L, y, r * 0.9), V(0.24 * L, y, r + 0.25), 0.34, 0.34, 16); k.pipe(M.silver, [V(-0.1 * L, y + r + 0.4, 0), V(-0.1 * L, y + r + 1.0, 0), V(-0.1 * L, y + r + 1.0, r + 0.7), V(-0.1 * L, 0.2, r + 0.7)], 0.1, 8, { smooth: false });
  k.box(M.dark, L * 0.9, 0.2, r * 1.8, 0, 0.1, 0, { b: 0 });
}
export function vesselV(k, M, h, r, mat) {                      // vertical scrubber with ladder, rings and a top platform
  k.cyl(mat, V(0, 0, 0), V(0, 0.9, 0), r * 0.98, r * 0.98, 18); k.lathe(mat, [[r, 0.9], [r, h - r * 0.45], [r * 0.85, h - r * 0.2], [r * 0.5, h - r * 0.03], [0, h]], 0, 0, 0, 20);
  for (let y = 1.6; y < h - 0.6; y += 1.5) k.add(M.steel, new THREE.TorusGeometry(r + 0.015, 0.03, 3, 13).rotateX(Math.PI / 2).translate(0, y, 0));
  k.ladder(M.rail, V(0, 0.2, r + 0.22), V(0, h, r + 0.22), V(0, 0, 1), 0.4, h > 5); k.pipe(M.silver, [V(0, h - 0.1, 0), V(0, h + 0.6, 0), V(r + 0.5, h + 0.6, 0), V(r + 0.5, 0.2, 0)], 0.11, 8, { smooth: false });
  k.cyl(M.steel, V(-r * 0.9, h * 0.3, 0), V(-r - 0.25, h * 0.3, 0), 0.3, 0.3, 14); k.box(M.white, 0.06, 0.5, 0.35, -r - 0.05, h * 0.55, 0.3, { b: 0 });
}
export function pumpSkid(k, M, mat) {                            // motor, coupling guard, pump, pipes, on a frame
  k.box(M.dark, 3.4, 0.22, 1.5, 0, 0.11, 0, { b: 0.02 }); k.cyl(mat, V(-1.4, 0.85, 0), V(-0.1, 0.85, 0), 0.45, 0.45, 18); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; k.box(mat, 1.2, 0.05, 0.05, -0.75, 0.85 + Math.sin(a) * 0.47, Math.cos(a) * 0.47, { b: 0 }); }
  k.box(mat, 0.4, 0.35, 0.35, -0.75, 1.4, 0.1); k.box(M.dark, 1.1, 0.4, 0.7, -0.75, 0.38, 0, { b: 0 }); k.cyl(M.orange, V(-0.1, 0.85, 0), V(0.35, 0.85, 0), 0.22, 0.22, 12);
  k.cyl(M.blue, V(0.35, 0.85, 0), V(0.95, 0.85, 0), 0.55, 0.42, 18); k.pipe(M.steel, [V(0.95, 0.85, 0), V(1.6, 0.85, 0), V(1.6, 3.2, 0)], 0.16, 10, { smooth: false }); k.pipe(M.steel, [V(0.6, 1.3, 0), V(0.6, 3.2, 0)], 0.13, 10, { smooth: false }); flange(k, M.steel, V(0.6, 1.7, 0), V(0, 1, 0), 0.24); flange(k, M.steel, V(1.6, 1.7, 0), V(0, 1, 0), 0.28); valve(k, M, V(1.6, 2.4, 0), 0.3);
}
export function valve(k, M, p, r = 0.3) { k.box(M.dark, r, r * 1.3, r, p.x, p.y, p.z); k.cyl(M.steel, p, p.clone().add(V(0, 0, r * 1.7)), 0.03, 0.03, 6); k.add(M.red, new THREE.TorusGeometry(r * 0.8, 0.025, 3, 12).translate(p.x, p.y, p.z + r * 1.7)); k.box(M.red, r * 1.5, 0.03, 0.03, p.x, p.y, p.z + r * 1.7, { b: 0 }); }
export function exchanger(k, M, L, mat) {                       // two stacked shell-and-tube exchangers
  for (const y of [1.0, 2.35]) { k.cyl(mat, V(-L / 2, y, 0), V(L / 2, y, 0), 0.5, 0.5, 18); for (const s of [1, -1]) { k.cyl(M.steel, V((s * L) / 2, y, 0), V(s * (L / 2 + 0.12), y, 0), 0.62, 0.62, 18); k.cyl(mat, V(s * (L / 2 + 0.12), y, 0), V(s * (L / 2 + 0.6), y, 0), 0.5, 0.42, 18); } }
  for (const q of [-0.3, 0.3]) k.box(M.dark, 0.18, 2.4, 1.0, q * L, 1.2, 0, { b: 0 }); for (const q of [-0.4, 0.4]) k.pipe(M.silver, [V(q * L, 2.8, 0), V(q * L, 3.7, 0), V(q * L, 3.7, 0.9), V(q * L, 0.1, 0.9)], 0.11, 8, { smooth: false });
}
export function corrugated(k, mat, w, h, x, y, z, step = 0.42) {   // ribs on a wall in the local wall frame
  for (let q = -w / 2 + step / 2; q < w / 2; q += step) k.box(mat, step * 0.45, h, 0.06, x + q, y, z + 0.03, { b: 0 });
}
export function cladModule(k, M, w, h, d, mat, o = {}) {        // steel-clad building: ribbed walls, trims, doors, louvres
  k.box(mat, w, h, d, 0, h / 2, 0, { b: 0.03 }); for (const y of [0.1, h - 0.08]) k.box(o.trim || M.grey, w + 0.12, 0.2, d + 0.12, 0, y, 0, { b: 0.02 });
  [[V(0, 0, d / 2), V(0, 0, 1), w], [V(0, 0, -d / 2), V(0, 0, -1), w], [V(w / 2, 0, 0), V(1, 0, 0), d], [V(-w / 2, 0, 0), V(-1, 0, 0), d]].forEach(([p, nrm, L], i) => k.at(p, nrm, () => {
    corrugated(k, mat, L, h - 0.35, 0, h / 2, 0); if (o.plain) return;
    if (L > 3) { k.box(M.frame, 1.0, 2.1, 0.1, -L * 0.28, 1.15, 0.06); k.box(M.grey, 0.85, 1.95, 0.1, -L * 0.28, 1.12, 0.08); k.box(M.frame, 1.5, 1.0, 0.14, L * 0.22, h * 0.62, 0.06); for (let q = 0; q < 8; q++) k.box(M.dark, 1.36, 0.05, 0.1, L * 0.22, h * 0.62 - 0.42 + q * 0.12, 0.12, { rx: 0.6, b: 0 }); k.box(M.lampOff, 0.5, 0.1, 0.1, -L * 0.28, 2.45, 0.1); if (i % 2) k.box(M.red, 0.5, 0.7, 0.24, L * 0.02, 1.2, 0.12); }
    k.pipe(M.grey, [V(L * 0.42, 0.1, 0.14), V(L * 0.42, h, 0.14)], 0.06, 6, { smooth: false });
  }));
}
export function cooler(k, M, w, d) {                              // air cooler: fans on top of a tube bank on legs
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(M.grey, 0.18, 2.4, 0.18, (x * (w - 0.2)) / 2, 1.2, (z * (d - 0.2)) / 2, { b: 0 });
  k.box(M.silver, w, 0.7, d, 0, 2.7, 0); k.box(M.grey, w + 0.1, 0.12, d + 0.1, 0, 3.1, 0); const n = Math.max(1, Math.round(w / d)); for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5), r = (d / 2) * 0.86; k.cyl(M.grey, V(x, 3.1, 0), V(x, 3.5, 0), r, r, 24, true); k.cyl(M.shade, V(x, 3.2, 0), V(x, 3.24, 0), r * 0.98, r * 0.98, 24); for (let b = 0; b < 4; b++) k.box(M.steel, r * 0.9, 0.03, 0.22, x + Math.cos((b * Math.PI) / 2) * r * 0.48, 3.32, Math.sin((b * Math.PI) / 2) * r * 0.48, { ry: (-b * Math.PI) / 2, rx: 0.25, b: 0 }); for (let b = 0; b < 3; b++) k.add(M.steel, new THREE.TorusGeometry((r * (b + 1)) / 3, 0.015, 3, 14).rotateX(Math.PI / 2).translate(x, 3.5, 0)); }
}
export function cabinets(k, M, n) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.85; k.box(M.grey, 0.82, 2.0, 0.6, x, 1.1, 0, { b: 0.02 }); k.box(M.frame, 0.7, 1.75, 0.02, x, 1.1, 0.31, { b: 0 }); k.box(M.dark, 0.3, 0.2, 0.02, x, 1.7, 0.325, { b: 0 }); k.cyl(M.dark, V(x, 2.1, 0), V(x, 3.4, 0), 0.05, 0.05, 6); } k.box(M.dark, n * 0.85, 0.12, 0.7, 0, 0.06, 0, { b: 0 }); }
export function manifold(k, M, n, mats) { k.cyl(mats[0], V(-n * 0.32 - 0.3, 1.1, 0), V(n * 0.32 + 0.3, 1.1, 0), 0.24, 0.24, 14); k.cyl(mats[1], V(-n * 0.32 - 0.3, 2.1, -0.4), V(n * 0.32 + 0.3, 2.1, -0.4), 0.2, 0.2, 14); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.64; k.pipe(mats[i % 2], [V(x, 0, 0.5), V(x, 1.1, 0.5), V(x, 1.1, 0)], 0.1, 8, { smooth: false }); k.pipe(mats[(i + 1) % 2], [V(x, 1.1, 0), V(x, 2.1, 0), V(x, 2.1, -0.4), V(x, 4.0, -0.4)], 0.09, 8, { smooth: false }); valve(k, M, V(x, 1.62, 0.02), 0.2); } }
export function tank(k, M, w, h, d, mat) { k.box(mat, w, h, d, 0, h / 2 + 0.2, 0, { b: 0.04 }); for (let x = -w / 2 + 0.5; x < w / 2; x += 0.9) for (const s of [1, -1]) k.box(mat, 0.1, h, 0.12, x, h / 2 + 0.2, s * (d / 2 + 0.05), { b: 0 }); k.box(M.dark, w, 0.2, d, 0, 0.1, 0, { b: 0 }); k.rail(M.rail, [V(-w / 2, h + 0.2, -d / 2), V(w / 2, h + 0.2, -d / 2), V(w / 2, h + 0.2, d / 2), V(-w / 2, h + 0.2, d / 2)], { closed: true, r: 0.03, step: 1.8 }); k.ladder(M.rail, V(w / 2 + 0.14, 0, 0), V(w / 2 + 0.14, h + 1.2, 0), V(1, 0, 0)); }

// Bundle of parallel pipes along +x from a to b at height y, on hangers; some drop to the deck
export function pipeRun(k, M, rnd, L, n, { drop = 0, w = 0.34 } = {}) {
  const pal = [M.brown, M.silver, M.silver, M.rail, M.grey, M.red, M.silver, M.brown, M.green, M.white];
  for (let i = 0; i < n; i++) { const r = [0.07, 0.1, 0.13, 0.16, 0.1][Math.floor(rnd(5))], m = pal[Math.floor(rnd(pal.length))], z = (i - (n - 1) / 2) * w, a = rnd(L * 0.18), b = L - rnd(L * 0.18); k.cyl(m, V(a, 0, z), V(b, 0, z), r, r, 8); for (let q = 0; q < 2; q++) flange(k, M.steel, V(a + (b - a) * rnd(0.9, 0.1), 0, z), V(1, 0, 0), r * 1.6); for (const e of [a, b]) if (drop && rnd() < 0.75) { k.ball(m, V(e, 0, z), r, 8); k.cyl(m, V(e, 0, z), V(e, -drop, z), r, r, 8); if (rnd() < 0.5) valve(k, M, V(e, -drop + 1.3 + rnd(0.6), z), r * 1.9); } }
  for (let x = 1; x < L; x += 4.8) { k.box(M.yellow, 0.16, 0.18, n * w + 0.5, x, -0.24, 0, { b: 0 }); for (const s of [1, -1]) k.box(M.yellow, 0.1, 1.6, 0.1, x, 0.5, (s * (n * w + 0.4)) / 2, { b: 0 }); }
}
