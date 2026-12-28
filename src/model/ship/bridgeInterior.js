// =============================================================
// bridgeInterior.js — the bridge from the inside.
//
//   FORWARD  conning position: port desk = ECDIS (electronic charts), starboard
//            desk = radars, steering stand in the middle (kept low so the
//            window stays clear), instrument panel overhead, two pilot chairs.
//   AFT      the DP desk, facing the cargo deck. Three stations:
//              centre     DP operator 1: position page + thruster page
//              port       DP operator 2 (DP-2 needs a second, separate station)
//              starboard  independent joystick (IJS): works even if DP fails
//   MIDDLE   chart table, GMDSS radio station, stairs down, coffee corner.
//
// The screens named 'scr...' are live: bridgeScreens.js draws the real DP
// data on them. Sizes are GUESSES from pictures of real DP bridges.
// Deck height 13.2, window sill 14.02 (metres above the waterline).
// =============================================================

import * as THREE from 'three';
import { Kit, V, offsetPolygon } from '../../utils/kit.js';
import { WH } from './wheelhouse.js';

const Y = WH.deckY;

// ---------- Paints and printed panels (drawn once on a canvas) ----------
function canvasMat(w, h, draw, glow = 0) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, ...(glow ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: glow } : {}) });
}
const FONT = '"Segoe UI", Arial, sans-serif';
// push-button panel: rows of [text, lamp colour or null]
function buttonPanel(title, rows) {
  return canvasMat(1024, 512, (g, w, h) => {
    g.fillStyle = '#2a2f33'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#c9d2d4'; g.font = `600 30px ${FONT}`; g.textBaseline = 'middle'; g.fillText(title, 30, 40);
    const y0 = 72, rh = (h - y0 - 20) / rows.length;
    rows.forEach((r, j) => r.forEach(([t, lamp], i) => { const bw = (w - 40) / r.length, x = 20 + i * bw, y = y0 + j * rh; g.fillStyle = '#0c0e10'; g.fillRect(x + 5, y + 5, bw - 10, rh - 10); g.fillStyle = lamp ? '#dfe5e3' : '#9aa2a3'; g.fillRect(x + 9, y + 8, bw - 18, rh - 20); if (lamp) { g.fillStyle = lamp; g.fillRect(x + 16, y + rh - 32, bw - 32, 10); } g.fillStyle = '#15181a'; g.font = `600 ${Math.min(24, (bw / t.length) * 1.55)}px ${FONT}`; g.textAlign = 'center'; g.fillText(t, x + bw / 2, y + rh / 2 - 10); g.textAlign = 'left'; }));
  }, 0.1);
}
function dials(list) {                                     // overhead analogue instruments: [title, unit, min, max, value]
  return canvasMat(256 * list.length, 256, (g, w, h) => {
    g.fillStyle = '#23272a'; g.fillRect(0, 0, w, h);
    list.forEach(([t, u, lo, hi, val], i) => {
      const cx = 128 + i * 256, cy = 122, r = 96, A = (v) => (-225 + (270 * (v - lo)) / (hi - lo)) * (Math.PI / 180); g.beginPath(); g.arc(cx, cy, r + 9, 0, 7); g.fillStyle = '#0a0b0c'; g.fill(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = '#e9e7dc'; g.fill();
      g.strokeStyle = '#111'; g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 17px ${FONT}`;
      for (let k = 0; k <= 20; k++) { const v = lo + ((hi - lo) * k) / 20, a = A(v), q = k % 5 ? 0.86 : 0.78; g.lineWidth = k % 5 ? 2 : 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95); g.lineTo(cx + Math.cos(a) * r * q, cy + Math.sin(a) * r * q); g.stroke(); if (k % 5 === 0) g.fillText(String(Math.round(Math.abs(v))), cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6); }
      g.font = `600 15px ${FONT}`; g.fillText(u, cx, cy + 46); const a = A(val); g.strokeStyle = '#b01b12'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx - Math.cos(a) * 18, cy - Math.sin(a) * 18); g.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82); g.stroke(); g.beginPath(); g.arc(cx, cy, 9, 0, 7); g.fill(); g.fillStyle = '#d5dad8'; g.font = `600 20px ${FONT}`; g.fillText(t, cx, 242);
    });
  }, 0.12);
}
function chartPaper() {                                     // a paper chart: depths, land, compass roses
  return canvasMat(1024, 720, (g, w, h) => {
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); g.fillStyle = '#f3efe0'; g.fillRect(0, 0, w, h); g.fillStyle = '#cfe2ea'; g.beginPath(); g.moveTo(0, 500); g.bezierCurveTo(300, 380, 420, 640, 1024, 420); g.lineTo(1024, 720); g.lineTo(0, 720); g.fill(); g.fillStyle = '#e8d49a'; g.beginPath(); g.moveTo(0, 620); g.bezierCurveTo(260, 540, 380, 720, 520, 720); g.lineTo(0, 720); g.fill();
    g.strokeStyle = '#8898a0'; g.lineWidth = 1; for (let x = 0; x < w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 120) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#333'; g.font = '13px serif'; for (let i = 0; i < 260; i++) g.fillText(String(12 + Math.floor(rnd() * 80)), rnd() * w, rnd() * 560); g.strokeStyle = '#a3288c'; for (const [x, y] of [[300, 220], [760, 260]]) for (const r of [70, 54]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); for (let a = 0; a < 6.28; a += 0.175) { g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6)); g.stroke(); } }
    g.strokeStyle = '#222'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(120, 90); g.lineTo(520, 330); g.lineTo(900, 190); g.stroke(); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16);
  });
}

function interiorPaints() {
  const S = (color, roughness, metalness = 0, o = {}) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.6, ...o }), { name: 'insideBridge' }), glow = (c, i) => S(c, 0.4, 0, { emissive: c, emissiveIntensity: i });
  return {
    wall: S(0xb9bdb8, 0.75), lining: S(0x8d928f, 0.7), ceil: S(0x9a9f9d, 0.9), rib: S(0x7f8583, 0.7), floor: S(0x39444c, 0.88), floor2: S(0x2c353c, 0.9), wood: S(0x7a5534, 0.55), desk: S(0x8f979a, 0.5, 0.15), deskDark: S(0x2b3034, 0.55, 0.1), top: S(0x202428, 0.42), trim: S(0x14171a, 0.5), leather: S(0x1b1d20, 0.52), stitch: S(0x3a3e42, 0.6), chrome: S(0xaab0b4, 0.28, 0.9), black: S(0x0e1012, 0.35), rubber: S(0x101113, 0.9), white: S(0xd8dad5, 0.5), red: S(0xa32018, 0.5), orange: S(0xd9480f, 0.5), sofa: S(0x2f4a5e, 0.9), paper: S(0xe9e6da, 0.9), brass: S(0xb08d3e, 0.35, 0.9), green: S(0x2e7d4f, 0.6), blue: S(0x2458a6, 0.55),
    lampG: glow(0x1fae49, 0.8), lampA: glow(0xe09a12, 0.8), lampR: glow(0xd0241b, 0.7), lampB: glow(0x2f6fe0, 0.6), light: glow(0xfff3da, 0.55),
  };
}

export function buildBridgeInterior() {
  const M = interiorPaints(), k = new Kit(), g = new THREE.Group(); g.name = 'bridgeConsoles';
  const P = WH.poly, inner = offsetPolygon(P, -0.02), n = P.length, ceilY = 15.86, headIn = offsetPolygon(P, WH.lean - 0.06);

  // ---------- Room: floor, lined walls, ceiling with panels and lights ----------
  k.deck(M.floor, inner, Y + 0.022, 0.02); k.deck(M.floor2, [[-2.9, -27.9], [2.9, -27.9], [5.6, -23.6], [5.6, -13.8], [3.6, -10.9], [-3.6, -10.9], [-5.6, -13.8], [-5.6, -23.6]], Y + 0.026, 0.002);
  k.wall(M.wall, inner, Y, inner, WH.sillY - 0.03, { inside: true }); k.wall(M.trim, offsetPolygon(P, -0.03), Y, offsetPolygon(P, -0.03), Y + 0.1, { inside: true });
  k.wall(M.ceil, headIn, ceilY, headIn.map(() => [0, -19]), ceilY, { inside: true });
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = V(P[i][0], WH.sillY, P[i][1]), b = V(P[j][0], WH.sillY, P[j][1]), c = a.clone().add(b).multiplyScalar(0.5).sub(V(0, WH.sillY, -19)).setY(0).normalize(); k.beam(M.trim, a.clone().addScaledVector(c, -0.1).add(V(0, -0.02, 0)), b.clone().addScaledVector(c, -0.1).add(V(0, -0.02, 0)), 0.05, 0.3, c, 0.01); const d = V(headIn[i][0], ceilY - 0.1, headIn[i][1]), e = V(headIn[j][0], ceilY - 0.1, headIn[j][1]); k.beam(M.rib, d.addScaledVector(c, -0.12), e.addScaledVector(c, -0.12), 0.2, 0.26, c, 0.03);
    const N = WH.panes[i], h0 = V(headIn[i][0], ceilY - 0.1, headIn[i][1]), h1 = V(headIn[j][0], ceilY - 0.1, headIn[j][1]); for (let q = 0; q <= N; q++) k.beam(M.lining, a.clone().lerp(b, q / N).addScaledVector(c, -0.09), h0.clone().lerp(h1, q / N).addScaledVector(c, -0.09), q % N ? 0.25 : 0.46, 0.07, c, 0.02); }                  // window posts, lined
  for (let z = -27.6; z <= -9.6; z += 1.5) { const w = z < -23.5 ? 7.4 - (-23.5 - z) * 0.72 : z > -13.6 ? 7.4 - (z + 13.6) * 0.5 : 7.4; k.box(M.rib, w * 2, 0.03, 0.04, 0, ceilY - 0.012, z, { b: 0 }); }
  for (let x = -6; x <= 6; x += 1.5) k.box(M.rib, 0.04, 0.03, Math.abs(x) > 3.5 ? 12 : 19, x, ceilY - 0.012, -18.7, { b: 0 });
  for (const [x, z] of [[-3.75, -24.6], [3.75, -24.6], [-3.75, -20.1], [3.75, -20.1], [0, -20.1], [-3.75, -15.6], [3.75, -15.6], [0, -15.6], [-2.25, -11.1], [2.25, -11.1]]) { k.box(M.white, 1.3, 0.05, 0.3, x, ceilY - 0.03, z, { b: 0.01 }); k.box(M.light, 1.2, 0.02, 0.22, x, ceilY - 0.058, z, { b: 0 }); }
  for (const [x, z] of [[-1.5, -25.4], [1.5, -25.4], [0, -12.6]]) { k.lathe(M.white, [[0, -0.03], [0.12, -0.03], [0.15, 0]], x, ceilY - 0.03, z, 18); k.lathe(M.rib, [[0, -0.07], [0.05, -0.07], [0.06, -0.03]], x, ceilY - 0.03, z, 12); }
  for (const s of [1, -1]) k.pipe(M.chrome, [V(s * 3.0, ceilY - 0.32, -26.6), V(s * 5.6, ceilY - 0.32, -23.4), V(s * 5.6, ceilY - 0.32, -13.8), V(s * 3.6, ceilY - 0.32, -10.8)], 0.019, 8, { smooth: false });    // grab rails on the ceiling

  // ---------- Building blocks ----------
  const screens = [];
  function screen(name, w, h, x, y, z, ry, tilt) {                // live screen: thin frame, stand, unlit picture
    const s = new THREE.Group(); s.name = 'monitorUnit'; s.position.set(x, y, z); s.rotation.set(-tilt, ry, 0, 'YXZ');
    const q = new Kit(); q.box(M.black, w + 0.05, h + 0.06, 0.035, 0, -0.008, -0.022, { b: 0.008 }); q.box(M.trim, w * 0.8, h * 0.7, 0.05, 0, 0, -0.055, { b: 0.015 }); q.box(M.trim, 0.09, 0.26, 0.04, 0, -h / 2 - 0.06, -0.05); q.box(M.lampG, 0.012, 0.005, 0.004, w / 2 - 0.02, -h / 2 - 0.022, -0.003, { b: 0 });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x0c1418 })); glass.name = name; glass.userData.screenSize = [w, h];
    s.add(q.build('monitorFrame'), glass); g.add(s); screens.push(glass);
  }
  // Desk in its own frame: x along the desk, z = towards the operator (0 = back edge), y = 0 the floor
  const D = 0.92;
  function desk(w, { h = 0.76, doors = 2, shelf = true } = {}) {
    k.box(M.deskDark, w - 0.06, 0.1, D - 0.2, 0, 0.05, D / 2 - 0.08); k.box(M.desk, w, h - 0.12, D - 0.1, 0, (h + 0.08) / 2, D / 2 - 0.05, { b: 0.025 });
    for (let i = 0; i < doors; i++) { const dw = (w - 0.1) / doors, x = -w / 2 + 0.05 + dw * (i + 0.5); k.box(M.desk, dw - 0.03, h - 0.26, 0.02, x, h / 2 + 0.03, D - 0.09, { b: 0.008 }); k.box(M.chrome, 0.1, 0.018, 0.02, x, h - 0.17, D - 0.07, { b: 0.004 }); for (let q = 0; q < 5; q++) k.box(M.trim, dw * 0.5, 0.008, 0.004, x, 0.2 + q * 0.028, D - 0.077, { b: 0 }); }
    k.box(M.top, w + 0.04, 0.045, D * 0.68, 0, h + 0.05, D * 0.65, { rx: 0.17, b: 0.015 }); k.cyl(M.rubber, V(-w / 2 - 0.02, h - 0.01, D + 0.0), V(w / 2 + 0.02, h - 0.01, D + 0.0), 0.028, 0.028, 10);          // padded front edge
    if (shelf) { k.box(M.desk, w, 0.2, 0.3, 0, h + 0.1, 0.15, { b: 0.03 }); k.box(M.top, w, 0.02, 0.27, 0, h + 0.205, 0.15, { b: 0 }); }
    for (const s of [1, -1]) k.box(M.wood, 0.03, h + 0.1, D - 0.02, s * (w / 2 + 0.015), (h + 0.1) / 2, D / 2 - 0.02, { b: 0.01 });
    k.cyl(M.chrome, V(-w / 2 + 0.1, 0.24, D + 0.02), V(w / 2 - 0.1, 0.24, D + 0.02), 0.018, 0.018, 8);                                                                                                 // foot rail
  }
  const onTop = (z, fn, x = 0, h = 0.76) => k.with(new THREE.Matrix4().makeRotationX(0.17).setPosition(x, h + 0.075 - (z - D * 0.65) * 0.172, z), fn);        // on the sloping desk top
  const panel = (mat, w, h, x, z) => onTop(z, () => { k.box(M.trim, w + 0.02, 0.014, h + 0.02, 0, 0.004, 0, { b: 0.003 }); const p = new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(0, 0.0125, 0); k.add(mat, p); }, x);
  const keyboard = (x, z) => onTop(z, () => { k.box(M.black, 0.44, 0.022, 0.15, 0, 0.012, 0, { b: 0.006 }); for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) k.box(M.stitch, 0.023, 0.008, 0.021, -0.196 + c * 0.028, 0.026, -0.056 + r * 0.028, { b: 0 }); }, x);
  const trackball = (x, z) => onTop(z, () => { k.box(M.black, 0.13, 0.025, 0.15, 0, 0.012, 0, { b: 0.008 }); k.ball(M.red, V(0, 0.026, -0.01), 0.03, 14); for (const q of [-0.045, 0, 0.045]) k.box(M.stitch, 0.036, 0.008, 0.025, q, 0.027, 0.052, { b: 0 }); }, x);
  const lever = (x, z, knob, ang = -0.35) => onTop(z, () => { k.box(M.black, 0.1, 0.05, 0.24, 0, 0.02, 0, { b: 0.012 }); k.cyl(M.chrome, V(0, 0.04, 0), V(0, 0.04 + Math.cos(ang) * 0.14, Math.sin(ang) * 0.14), 0.011, 0.011, 8); k.cyl(knob, V(-0.035, 0.04 + Math.cos(ang) * 0.15, Math.sin(ang) * 0.15), V(0.035, 0.04 + Math.cos(ang) * 0.15, Math.sin(ang) * 0.15), 0.022, 0.022, 12); for (let i = -3; i <= 3; i++) k.box(M.white, 0.014, 0.002, 0.003, 0.036, 0.047, i * 0.03, { b: 0 }); }, x);
  const azimuth = (x, z, a) => onTop(z, () => { k.cyl(M.black, V(0, 0, 0), V(0, 0.035, 0), 0.095, 0.09, 28); k.add(M.white, new THREE.TorusGeometry(0.082, 0.003, 4, 36).rotateX(Math.PI / 2).translate(0, 0.037, 0)); k.move(0, 0.035, 0, () => { k.cyl(M.stitch, V(0, 0, 0), V(0, 0.05, 0), 0.055, 0.05, 24); k.cyl(M.chrome, V(0, 0.05, 0), V(0, 0.13, -0.06), 0.01, 0.01, 8); k.ball(M.black, V(0, 0.14, -0.065), 0.026, 14); }, a); }, x);
  const joystick = (x, z, s = 1) => onTop(z, () => { k.box(M.black, 0.26 * s, 0.05, 0.26 * s, 0, 0.02, 0, { b: 0.014 }); k.lathe(M.rubber, [[0.085, 0], [0.075, 0.012], [0.08, 0.024], [0.055, 0.036], [0.058, 0.048], [0.03, 0.062]], 0, 0.045, 0, 22); k.cyl(M.chrome, V(0, 0.1, 0), V(0, 0.15, 0), 0.012, 0.012, 10); k.lathe(M.black, [[0, 0], [0.026, 0.004], [0.032, 0.03], [0.029, 0.075], [0.036, 0.09], [0.03, 0.108], [0, 0.112]], 0, 0.145, 0, 20); k.cyl(M.lampR, V(0, 0.252, 0), V(0, 0.258, 0), 0.009, 0.009, 10); for (const [a, b, m] of [[-0.09, 0.09, M.lampG], [0.09, 0.09, M.lampA], [-0.09, -0.09, M.lampB], [0.09, -0.09, M.lampB]]) k.cyl(m, V(a * s, 0.045, b * s), V(a * s, 0.054, b * s), 0.012, 0.012, 12); }, x);
  const phone = (x, z) => onTop(z, () => { k.box(M.black, 0.1, 0.03, 0.2, 0, 0.015, 0, { b: 0.008 }); k.box(M.trim, 0.05, 0.03, 0.19, 0, 0.045, 0, { b: 0.012 }); k.pipe(M.rubber, [V(0, 0.03, 0.09), V(0.04, 0.01, 0.14), V(0.1, 0.0, 0.1), V(0.12, 0, 0)], 0.006, 5); }, x);

  // Operator chair: star base, column, bucket seat with bolsters, headrest, arm pods. Faces -z in its own frame.
  function chair(x, z, ry, tall) {
    k.move(x, Y + 0.03, z, () => {
      const h = tall ? 0.6 : 0.44; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; k.beam(M.chrome, V(0, 0.09, 0), V(Math.cos(a) * 0.33, 0.05, Math.sin(a) * 0.33), 0.055, 0.035, V(0, 1, 0), 0.01); k.ball(M.rubber, V(Math.cos(a) * 0.33, 0.035, Math.sin(a) * 0.33), 0.035, 8); }
      k.cyl(M.chrome, V(0, 0.05, 0), V(0, h - 0.06, 0), 0.055, 0.035, 14); k.box(M.trim, 0.36, 0.05, 0.36, 0, h - 0.03, 0.02);
      k.box(M.leather, 0.42, 0.13, 0.5, 0, h + 0.06, 0, { b: 0.045 }); for (const s of [1, -1]) k.box(M.leather, 0.1, 0.16, 0.5, s * 0.235, h + 0.09, 0, { b: 0.04, rz: s * 0.18 }); k.box(M.leather, 0.44, 0.1, 0.12, 0, h + 0.055, -0.26, { b: 0.04, rx: 0.25 });
      k.with(new THREE.Matrix4().makeRotationX(0.17).setPosition(0, h + 0.13, 0.25), () => { for (let i = 0; i < 4; i++) k.box(M.leather, 0.38, 0.17, 0.11, 0, 0.1 + i * 0.165, i === 0 ? -0.012 : 0, { b: 0.035 }); for (const s of [1, -1]) k.box(M.leather, 0.1, 0.62, 0.17, s * 0.225, 0.34, -0.03, { b: 0.045, ry: s * -0.2 }); k.box(M.trim, 0.42, 0.66, 0.03, 0, 0.36, 0.065, { b: 0.012 }); k.box(M.leather, 0.29, 0.2, 0.12, 0, 0.83, -0.02, { b: 0.045 }); for (const s of [1, -1]) k.cyl(M.chrome, V(s * 0.07, 0.68, 0.01), V(s * 0.07, 0.8, 0.01), 0.009, 0.009, 6); });
      for (const s of [1, -1]) { k.box(M.trim, 0.05, 0.22, 0.07, s * 0.32, h + 0.14, 0.12); k.box(M.leather, 0.085, 0.05, 0.36, s * 0.32, h + 0.275, 0.0, { b: 0.02 }); k.box(M.black, 0.12, 0.05, 0.17, s * 0.32, h + 0.285, -0.24, { b: 0.014 }); k.cyl(M.chrome, V(s * 0.32, h + 0.31, -0.24), V(s * 0.32, h + 0.36, -0.24), 0.009, 0.009, 8); k.ball(M.black, V(s * 0.32, h + 0.37, -0.24), 0.018, 10); k.box(s > 0 ? M.lampG : M.lampA, 0.02, 0.006, 0.014, s * 0.32 + 0.035, h + 0.312, -0.2, { b: 0 }); }
      if (tall) { k.add(M.chrome, new THREE.TorusGeometry(0.2, 0.014, 8, 26).rotateX(Math.PI / 2).translate(0, 0.27, -0.12)); }
      k.box(M.rubber, 0.09, 0.012, 1.7, 0.42, -0.004, 0, { b: 0 }); k.box(M.rubber, 0.09, 0.012, 1.7, -0.42, -0.004, 0, { b: 0 });                               // deck rails the chair slides on
    }, ry);
  }

  const pAlert = buttonPanel('NAVIGATION ALERTS', [[['BNWAS', '#36c25a'], ['GPS 1', '#36c25a'], ['GPS 2', '#36c25a'], ['GYRO', '#36c25a']], [['AIS', '#36c25a'], ['VDR', '#36c25a'], ['DIM', null], ['ACK', '#f0b21c']]]);
  const pEngine = buttonPanel('PROPULSION', [[['BOW T1', '#36c25a'], ['BOW T2', '#36c25a'], ['AZI P', '#36c25a'], ['AZI S', '#36c25a']], [['EM STOP', '#e23a2c'], ['EM STOP', '#e23a2c'], ['EM STOP', '#e23a2c'], ['EM STOP', '#e23a2c']]]);
  const pDp = buttonPanel('DP CONTROL', [[['JOYSTICK', '#e8ecea'], ['AUTO POS', '#36c25a'], ['AUTO HDG', '#36c25a'], ['WEATHER VANE', '#e8ecea'], ['STANDBY', null]], [['SURGE', '#36c25a'], ['SWAY', '#36c25a'], ['YAW', '#36c25a'], ['GAIN', '#e8ecea'], ['PRESENT POS', null]], [['DGPS 1', '#36c25a'], ['DGPS 2', '#36c25a'], ['FANBEAM', '#36c25a'], ['CYSCAN', '#36c25a'], ['HPR', '#36c25a']]]);
  const pDp2 = buttonPanel('THRUSTERS  /  ALARMS', [[['T1 ON', '#36c25a'], ['T2 ON', '#36c25a'], ['T3 ON', '#36c25a'], ['T4 ON', '#36c25a']], [['CONSEQ', '#36c25a'], ['PAGE', null], ['SILENCE', '#f0b21c'], ['ACK', '#f0b21c']]]);
  const pIjs = buttonPanel('INDEPENDENT JOYSTICK', [[['TAKE', '#36c25a'], ['AUTO HDG', '#e8ecea'], ['HIGH', null], ['LOW', '#e8ecea']]]);
  const pDials = dials([['RUDDER / AZI PORT', 'deg', -180, 180, 0], ['RATE OF TURN', 'deg/min', -60, 60, 0], ['SPEED LOG', 'knots', -5, 20, 0.4], ['AZI PORT', '% rpm', 0, 100, 38], ['AZI STBD', '% rpm', 0, 100, 38], ['WIND SPEED', 'knots', 0, 80, 22]]);

  // ---------- Forward desks (backs against the front windows) ----------
  const zF = -29.32;
  for (const s of [-1, 1]) {
    const cx = s * 2.2;
    k.move(cx, Y + 0.03, zF, () => {
      desk(2.65, { h: 0.72 }); keyboard(-0.35, 0.68); trackball(0.05, 0.68); phone(s * 1.15, 0.6); panel(s < 0 ? pAlert : pEngine, 0.5, 0.25, s * -0.95 + (s < 0 ? -0.05 : 0.05), 0.56);
      if (s > 0) { lever(0.45, 0.62, M.red); lever(0.6, 0.62, M.green); } else { azimuth(0.42, 0.6, 0.4); azimuth(0.66, 0.6, -0.4); }
    });
    (s < 0 ? ['scrEcdisA', 'scrEcdisB'] : ['scrRadarA', 'scrRadarB']).forEach((nm, i) => screen(nm, 0.64, 0.4, cx + (i - 0.5) * 0.72, Y + 1.17, zF + 0.26, 0, 0.2));
    // side desks following the slanted window, for docking and lookout
    const a = V(s * 3.75, 0, -29.0), b = V(s * 7.35, 0, -24.0), mid = a.clone().lerp(b, 0.42), nrm = V(-s * 0.81, 0, 0.585);
    k.move(mid.x + nrm.x * 0.12, Y + 0.03, mid.z + nrm.z * 0.12, () => { desk(2.1, { h: 0.7, shelf: false }); azimuth(-0.3, 0.55, 0); azimuth(0.05, 0.55, 0); lever(0.45, 0.55, M.blue); phone(-0.8, 0.55); onTop(0.5, () => k.box(M.black, 0.22, 0.05, 0.16, 0, 0.03, 0, { b: 0.01 }), 0.85, 0.7); }, Math.atan2(nrm.x, nrm.z));
    chair(s * 2.0, -27.35, 0, true);
  }
  // steering stand, low, on the centre line
  k.move(0, Y + 0.03, zF + 0.32, () => { k.box(M.desk, 0.62, 0.62, 0.5, 0, 0.31, 0, { b: 0.04 }); k.box(M.top, 0.64, 0.045, 0.44, 0, 0.645, 0.04, { rx: 0.3, b: 0.015 }); k.with(new THREE.Matrix4().makeRotationX(0.95).setPosition(0, 0.66, 0.3), () => { k.add(M.black, new THREE.TorusGeometry(0.155, 0.017, 10, 32)); for (const r of [0, 2.1, 4.2]) k.beam(M.black, V(0, 0, 0), V(Math.sin(r) * 0.15, Math.cos(r) * 0.15, 0), 0.028, 0.014, V(0, 0, 1)); k.cyl(M.black, V(0, 0, -0.14), V(0, 0, 0.02), 0.035, 0.035, 14); }); k.box(M.black, 0.26, 0.012, 0.12, 0, 0.7, -0.08, { rx: 0.3 }); k.box(M.lampA, 0.18, 0.004, 0.05, 0, 0.71, -0.075, { rx: 0.3, b: 0 }); });
  // instruments hanging from the ceiling above the front windows
  k.with(new THREE.Matrix4().makeRotationX(0.32).setPosition(0, ceilY - 0.2, -28.9), () => { k.box(M.deskDark, 2.3, 0.36, 0.16, 0, 0, -0.09, { b: 0.03 }); k.add(pDials, new THREE.PlaneGeometry(2.04, 0.34).translate(0, 0, -0.008)); });
  for (const x of [-2.4, 2.4]) { k.box(M.black, 0.34, 0.24, 0.14, x, ceilY - 0.22, -28.7, { rx: 0.3, b: 0.02 }); k.box(M.lampG, 0.2, 0.05, 0.005, x, ceilY - 0.2, -28.625, { rx: 0.3, b: 0 }); }

  // ---------- Aft DP desk (facing aft: the desk frame is turned round) ----------
  const zA = -8.47;
  k.move(0, Y + 0.03, zA, () => {
    desk(2.75, { h: 0.74, doors: 3 }); panel(pDp, 0.62, 0.31, -0.02, 0.6); keyboard(0.62, 0.68); trackball(1.0, 0.68); joystick(-0.62, 0.62); phone(-1.15, 0.58);
    for (const [i, m] of [M.lampG, M.lampA, M.lampR].entries()) k.cyl(m, V(1.22, 0.97 + i * 0.075, 0.12), V(1.22, 1.04 + i * 0.075, 0.12), 0.034, 0.034, 16); k.cyl(M.black, V(1.22, 0.93, 0.12), V(1.22, 0.97, 0.12), 0.04, 0.04, 16);
    k.box(M.black, 0.3, 0.13, 0.12, -1.2, 1.0, 0.14, { b: 0.015 }); for (let i = 0; i < 6; i++) k.box(M.stitch, 0.2, 0.006, 0.004, -1.2, 0.96 + i * 0.016, 0.203, { b: 0 });       // printer / talk-back
  }, Math.PI);
  screen('scrDpPosition', 0.7, 0.43, -0.4, Y + 1.19, zA - 0.24, Math.PI, 0.2); screen('scrDpThrusters', 0.7, 0.43, 0.4, Y + 1.19, zA - 0.24, Math.PI, 0.2);
  screen('camA', 0.72, 0.42, -0.42, Y + 2.02, zA - 0.12, Math.PI, -0.16); screen('camB', 0.72, 0.42, 0.42, Y + 2.02, zA - 0.12, Math.PI, -0.16);      // two camera pictures over the desk (view/cctv.js)
  for (const s of [-1, 1]) {                                       // side stations, turned in towards the operator
    k.move(s * 2.55, Y + 0.03, zA - 0.02, () => {
      desk(2.0, { h: 0.74 });
      if (s < 0) { panel(pDp2, 0.5, 0.25, -0.1, 0.6); keyboard(-0.62, 0.66); trackball(0.35, 0.66); joystick(0.62, 0.62, 0.9); } else { panel(pIjs, 0.36, 0.18, 0.35, 0.62); joystick(0.0, 0.62); [0, 1, 2, 3].forEach((i) => lever(-0.35 - i * 0.15, 0.62, i < 2 ? M.red : M.blue, i % 2 ? 0.25 : -0.3)); }
    }, Math.PI);
  }
  screen('scrDp2Env', 0.6, 0.37, -2.9, Y + 1.16, zA - 0.26, Math.PI, 0.2); screen('scrDp2Alarms', 0.6, 0.37, -2.22, Y + 1.16, zA - 0.26, Math.PI, 0.2); screen('scrIjs', 0.6, 0.37, 2.4, Y + 1.16, zA - 0.26, Math.PI, 0.2);
  chair(0, -10.45, Math.PI, false); chair(-2.55, -10.45, Math.PI, false);

  // ---------- Middle of the bridge ----------
  const pChart = chartPaper();
  k.move(-4.3, Y + 0.03, -19.4, () => {                             // chart table
    k.box(M.wood, 1.25, 0.86, 2.3, 0, 0.45, 0, { b: 0.02 }); for (let i = 0; i < 5; i++) { k.box(M.wood, 0.02, 0.13, 2.1, 0.63, 0.16 + i * 0.155, 0, { b: 0.006 }); for (const q of [-0.5, 0.5]) k.box(M.brass, 0.02, 0.02, 0.16, 0.65, 0.17 + i * 0.155, q, { b: 0 }); }
    k.box(M.top, 1.35, 0.04, 2.4, 0, 0.9, 0); k.add(pChart, new THREE.PlaneGeometry(1.7, 1.15).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0.03, 0.924, 0)); k.box(M.paper, 0.32, 0.03, 0.24, -0.4, 0.94, 0.95); k.beam(M.wood, V(-0.3, 0.935, -0.4), V(0.4, 0.935, 0.1), 0.06, 0.012, V(0, 1, 0), 0.002); k.pipe(M.black, [V(-0.55, 0.92, -1.05), V(-0.55, 1.3, -1.05), V(-0.35, 1.45, -0.95), V(-0.1, 1.38, -0.8)], 0.012, 6); k.cyl(M.black, V(-0.1, 1.4, -0.8), V(-0.02, 1.3, -0.75), 0.03, 0.06, 14);
  });
  k.move(-7.0, Y + 0.03, -18.6, () => { k.box(M.desk, 0.7, 0.78, 3.6, 0, 0.4, 0, { b: 0.02 }); k.box(M.wood, 0.72, 0.03, 3.65, 0, 0.8, 0); for (const z of [-1.2, 0, 1.2]) k.box(M.desk, 0.02, 0.62, 1.05, 0.36, 0.42, z, { b: 0.008 }); let bx = -1.6; for (let i = 0; i < 22; i++) { const w = 0.035 + ((i * 7) % 5) * 0.009, m = [M.blue, M.red, M.green, M.paper, M.black, M.orange][(i * 5) % 6]; k.box(m, 0.2, 0.24 + ((i * 3) % 4) * 0.015, w, -0.05, 0.95, bx + w / 2, { b: 0.003 }); bx += w + 0.004; } });
  k.move(6.95, Y + 0.03, -19.2, () => {                              // GMDSS radio station
    k.box(M.desk, 0.8, 0.74, 2.6, 0, 0.37, 0, { b: 0.02 }); k.box(M.top, 0.86, 0.035, 2.65, 0, 0.76, 0); k.box(M.deskDark, 0.4, 0.42, 2.3, 0.16, 0.99, 0, { b: 0.02 });
    [-0.85, -0.3, 0.25, 0.8].forEach((z, i) => { k.box(M.black, 0.03, 0.3, 0.46, -0.045, 1.0, z, { b: 0.006 }); k.box(i % 2 ? M.lampA : M.lampB, 0.006, 0.08, 0.2, -0.063, 1.06, z - 0.06, { b: 0 }); for (let q = 0; q < 8; q++) k.box(M.stitch, 0.01, 0.022, 0.03, -0.063, 0.96 - (q > 3 ? 0.04 : 0), z - 0.14 + (q % 4) * 0.045, { b: 0 }); k.cyl(M.chrome, V(-0.06, 1.05, z + 0.16), V(-0.085, 1.05, z + 0.16), 0.022, 0.022, 14); k.box(M.black, 0.05, 0.16, 0.06, -0.08, 0.93, z + 0.2, { b: 0.012 }); }); k.box(M.red, 0.012, 0.05, 0.05, -0.064, 0.9, -1.02);
  });
  chair(5.9, -19.2, -Math.PI / 2, false);
  // stairs down, with rails and a glass screen
  k.move(3.6, Y + 0.03, -16.2, () => { k.box(M.black, 1.2, 0.02, 2.4, 0, 0.0, 0, { b: 0 }); for (let i = 0; i < 4; i++) k.box(M.floor, 1.05, 0.03, 0.24, 0, -0.01 + 0.014 - i * 0.0, 0.95 - i * 0.28, { b: 0.004 }); k.rail(M.chrome, [V(-0.65, 0, 1.2), V(-0.65, 0, -1.25), V(0.65, 0, -1.25), V(0.65, 0, 1.2)], { h: 0.98, step: 0.8, bars: 2, r: 0.019 }); });
  // sofa and low table, coffee corner, lockers, safety gear
  k.move(-6.7, Y + 0.03, -14.6, () => { for (const z of [-0.75, 0, 0.75]) { k.box(M.sofa, 0.62, 0.2, 0.72, 0.02, 0.36, z, { b: 0.06 }); k.box(M.sofa, 0.18, 0.5, 0.72, -0.3, 0.64, z, { b: 0.06, rz: 0.12 }); } k.box(M.wood, 0.75, 0.24, 2.3, -0.02, 0.13, 0, { b: 0.02 }); });
  k.move(-5.3, Y + 0.03, -14.6, () => { k.box(M.wood, 0.55, 0.04, 1.0, 0, 0.5, 0); k.cyl(M.chrome, V(0, 0, 0), V(0, 0.49, 0), 0.04, 0.04, 12); k.cyl(M.chrome, V(0, 0, 0), V(0, 0.02, 0), 0.2, 0.2, 20); k.lathe(M.white, [[0.028, 0], [0.036, 0.09], [0.03, 0.088], [0.024, 0.01], [0, 0.008]], 0.1, 0.52, 0.2, 14); });
  k.move(6.7, Y + 0.03, -14.7, () => { k.box(M.desk, 0.62, 0.86, 1.7, 0, 0.43, 0, { b: 0.02 }); k.box(M.wood, 0.66, 0.035, 1.75, 0, 0.88, 0); k.box(M.black, 0.32, 0.36, 0.26, 0.05, 1.08, 0.4, { b: 0.03 }); k.box(M.chrome, 0.22, 0.02, 0.2, -0.08, 0.92, 0.4); k.lathe(M.chrome, [[0, 0], [0.075, 0], [0.08, 0.16], [0.05, 0.22], [0, 0.23]], 0, 0.9, -0.1, 18); for (let i = 0; i < 4; i++) k.lathe(M.white, [[0.028, 0], [0.036, 0.09], [0.03, 0.088], [0.024, 0.01], [0, 0.008]], -0.12, 0.9, -0.5 + i * 0.1, 12); });
  for (const [x, z, ry] of [[5.95, -11.2, -2.05], [-5.95, -11.2, 2.05]]) k.move(x, Y + 0.03, z, () => { k.box(M.desk, 1.3, 0.78, 0.45, 0, 0.39, 0, { b: 0.02 }); k.box(M.wood, 1.34, 0.03, 0.5, 0, 0.8, 0); for (const q of [-0.33, 0.33]) k.box(M.desk, 0.6, 0.62, 0.02, q, 0.4, 0.23, { b: 0.008 }); k.box(M.orange, 0.36, 0.2, 0.26, -0.3, 0.92, 0, { b: 0.03 }); k.cyl(M.red, V(0.35, 0.82, 0), V(0.35, 1.2, 0), 0.07, 0.07, 16); }, ry);
  // two inner pillars carrying the mast above, with noticeboards
  for (const s of [1, -1]) { k.box(M.wall, 0.34, ceilY - Y, 0.34, s * 2.2, (ceilY + Y) / 2, -20.6, { b: 0.04 }); k.box(M.wood, 0.02, 0.6, 0.28, s * 2.2 + s * 0.18, Y + 1.5, -20.6, { b: 0.006 }); k.box(M.paper, 0.01, 0.4, 0.22, s * 2.2 + s * 0.195, Y + 1.52, -20.6, { b: 0 }); k.box(M.red, 0.16, 0.4, 0.16, s * 2.2, Y + 0.5, -20.35, { b: 0.05 }); }

  g.add(k.build('bridgeInteriorParts'));
  g.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = false;
    // The room's light comes from windows all round. The ceiling would only "see" the dark sea below it, so its
    // lighting direction is turned upwards: it then takes the brightness of the sky, by day and by night.
    if (o.material === M.ceil || o.material === M.rib) { const q = o.geometry.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, 0, 1, 0); }
  });
  g.userData.screens = screens;
  return g;
}
