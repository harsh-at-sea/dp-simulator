import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// =============================================================================
// BRIDGE INTERIOR — conning console forward and the DP STATION aft (Claude, 20 Dec 2026)
//
// Forward (along the front windows, split around the centreline so the bridge camera sees out):
//   port half   : ECDIS with 2 screens            'scrEcdisA', 'scrEcdisB'
//   stbd half   : radar with 2 screens            'scrRadarA', 'scrRadarB'
//   centre      : low steering stand + autopilot (kept below the window sill)
//   2 high pilot chairs
// Aft (along the aft windows, operator sits facing AFT over the cargo deck):
//   main DP operator station : 2 widescreens     'scrDpPosition', 'scrDpThrusters'
//                              keyboard, trackball, 3-axis DP joystick, mode-button panel
//   second DP station (DP-2) : 2 screens         'scrDp2Env', 'scrDp2Alarms'
//   independent joystick     : 1 screen          'scrIjs', thruster levers
//   2 DP operator chairs with armrest control pods
// Every screen is a plane with an unlit material; bridgeScreens.js draws the live pages on it.
// Window sill y 14.05, deck y 13.2. Sizes are GUESSES from real DP bridges.
// =============================================================================

const DECK = 13.2;
const UP = new THREE.Vector3(0, 1, 0);

function prep(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  return g;
}
class Parts {
  constructor() { this.m = new Map(); }
  add(mat, g) { if (!this.m.has(mat)) this.m.set(mat, []); this.m.get(mat).push(prep(g)); }
  box(mat, w, h, d, x, y, z, rx = 0, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); this.add(mat, g); }
  cyl(mat, rt, rb, h, x, y, z, seg = 16) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y + h / 2, z); this.add(mat, g); }
  build(group) { for (const [mat, list] of this.m) { const mesh = new THREE.Mesh(mergeGeometries(list, false), mat); mesh.receiveShadow = true; group.add(mesh); } }
}

// A screen: bezel + glass plane named `name`. Placed at (x, y, z), facing direction `faceZ`
// (-1 = faces the bow, +1 = faces aft), tilted back by `tilt` radians.
function screen(group, P, M, { name, w, h, x, y, z, faceZ, tilt = 0.3 }) {
  const s = new THREE.Group();
  s.position.set(x, y, z);
  s.rotation.order = 'YXZ';
  s.rotation.y = faceZ < 0 ? Math.PI : 0;          // plane normal +Z -> faces aft; turn for the bow
  s.rotation.x = -tilt;                            // lean the top away from the viewer
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.04), M.bezel);
  bezel.position.z = -0.022;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x0c1418 }));
  glass.name = name;
  glass.userData.screenSize = [w, h];
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.06), M.bezel);
  stand.position.set(0, -h / 2 - 0.04, -0.05);
  s.add(bezel, glass, stand);
  group.add(s);
  return glass;
}

function chair(group, M, { x, z, faceZ, high = false }) {
  // DP / pilot chair: star base, gas column, seat, high back, headrest, armrests with control pods
  const c = new THREE.Group();
  c.position.set(x, DECK, z);
  c.rotation.y = faceZ > 0 ? Math.PI : 0;          // model built facing -Z (the bow)
  const P = new Parts();
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const leg = new THREE.BoxGeometry(0.05, 0.04, 0.34); leg.translate(0, 0.06, 0.17); leg.rotateY(a); P.add(M.chrome, leg);
  }
  const colH = high ? 0.62 : 0.42;
  P.cyl(M.chrome, 0.035, 0.05, colH, 0, 0.06, 0);
  const seatY = 0.06 + colH;
  P.box(M.seat, 0.52, 0.1, 0.5, 0, seatY + 0.05, 0);
  P.box(M.seat, 0.5, 0.72, 0.1, 0, seatY + 0.48, 0.26, -0.12);        // back (leans back)
  P.box(M.seat, 0.3, 0.16, 0.08, 0, seatY + 0.92, 0.32, -0.12);       // headrest
  for (const s of [-1, 1]) {
    P.box(M.bezel, 0.07, 0.05, 0.42, s * 0.3, seatY + 0.28, -0.02);   // armrest
    P.box(M.bezel, 0.05, 0.22, 0.05, s * 0.3, seatY + 0.16, 0.12);
    P.box(M.panel, 0.12, 0.06, 0.18, s * 0.3, seatY + 0.33, -0.14);   // control pod
  }
  if (high) { P.box(M.chrome, 0.4, 0.03, 0.05, 0, 0.35, -0.24); }      // foot rest
  P.build(c);
  group.add(c);
}

export function buildBridgeInterior(mats) {
  const g = new THREE.Group();
  g.name = 'bridgeConsoles';
  const M = {
    console: new THREE.MeshStandardMaterial({ color: 0x3b4148, roughness: 0.55, metalness: 0.35 }),
    top: new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.6, metalness: 0.3 }),
    bezel: new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.4, metalness: 0.4 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.5, metalness: 0.4 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x1f2328, roughness: 0.85 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0x9ea5ab, roughness: 0.3, metalness: 0.9 }),
    key: new THREE.MeshStandardMaterial({ color: 0x0f1113, roughness: 0.6 }),
    yellow: mats.safetyYellow,
    btnGreen: new THREE.MeshStandardMaterial({ color: 0x1f9d3a, emissive: 0x0c6b22, emissiveIntensity: 0.8 }),
    btnAmber: new THREE.MeshStandardMaterial({ color: 0xd98a0b, emissive: 0x8a5304, emissiveIntensity: 0.8 }),
    btnRed: new THREE.MeshStandardMaterial({ color: 0xc81e1e, emissive: 0x7a0f0f, emissiveIntensity: 0.8 }),
    btnBlue: new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x12357a, emissiveIntensity: 0.6 }),
  };
  const P = new Parts();
  const screens = [];

  // Workstation module: cabinet + sloped desk top, along x from x0 to x1, front face at zFront
  // (the side the operator sits), console depth d, faces dir (-1 bow / +1 aft = towards the operator).
  function desk(x0, x1, zBack, d, dir, h = 0.78) {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    const zc = zBack - dir * d / 2;                       // centre of the cabinet
    P.box(M.console, w, h, d, cx, DECK + h / 2, zc);
    // sloped writing top (higher at the back)
    const slope = new THREE.BoxGeometry(w + 0.04, 0.05, d * 0.75);
    slope.rotateX(dir > 0 ? -0.22 : 0.22);
    slope.translate(cx, DECK + h + 0.06, zBack - dir * d * 0.42);
    P.add(M.top, slope);
    // raised screen shelf at the back
    P.box(M.console, w, 0.22, 0.32, cx, DECK + h + 0.11, zBack - dir * 0.16);
    // kick plate
    P.box(M.bezel, w, 0.08, 0.02, cx, DECK + 0.04, zBack - dir * (d + 0.005));
  }
  // row of illuminated push buttons
  function buttons(x0, y, z, n, mat, step = 0.045) {
    for (let i = 0; i < n; i++) P.box(mat, 0.032, 0.014, 0.032, x0 + i * step, y, z);
  }

  // ---------------- FORWARD conning console ----------------
  const zF = -29.15;                                      // inner face of the front lower band
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -3.7 : 0.8, x1 = s < 0 ? -0.8 : 3.7;
    desk(x0, x1, zF, 0.85, +1, 0.74);
    const names = s < 0 ? ['scrEcdisA', 'scrEcdisB'] : ['scrRadarA', 'scrRadarB'];
    const cx = (x0 + x1) / 2;
    names.forEach((n, i) => {
      screens.push(screen(g, P, M, { name: n, w: 0.62, h: 0.38, x: cx + (i - 0.5) * 0.7, y: DECK + 1.1, z: zF + 0.2, faceZ: +1, tilt: 0.28 }));
    });
    // trackball, keyboard, rotary knobs
    P.box(M.key, 0.42, 0.02, 0.15, cx - 0.35, DECK + 0.86, zF + 0.6);
    P.cyl(M.chrome, 0.035, 0.035, 0.03, cx + 0.25, DECK + 0.84, zF + 0.62, 12);
    buttons(cx - 0.6, DECK + 0.87, zF + 0.42, 12, s < 0 ? M.btnGreen : M.btnAmber);
    chair(g, M, { x: s * 1.75, z: -27.45, faceZ: -1, high: true });
  }
  // centre: low steering stand with a small wheel + autopilot panel (stays below the sill, y < 14.0)
  P.box(M.console, 0.7, 0.62, 0.55, 0, DECK + 0.31, zF + 0.5);
  P.box(M.top, 0.72, 0.05, 0.4, 0, DECK + 0.66, zF + 0.55, 0.25);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), M.bezel);
  wheel.rotation.x = -0.9; wheel.position.set(0, DECK + 0.74, zF + 0.86);
  g.add(wheel);
  buttons(-0.2, DECK + 0.7, zF + 0.38, 9, M.btnBlue);

  // ---------------- AFT DP station ----------------
  const zA = -8.55;                                        // inner face of the aft lower band
  // main DP operator station (centre)
  desk(-1.45, 1.45, zA, 0.95, -1, 0.78);
  screens.push(screen(g, P, M, { name: 'scrDpPosition', w: 0.66, h: 0.4, x: -0.36, y: DECK + 1.12, z: zA - 0.2, faceZ: -1, tilt: 0.3 }));
  screens.push(screen(g, P, M, { name: 'scrDpThrusters', w: 0.66, h: 0.4, x: 0.36, y: DECK + 1.12, z: zA - 0.2, faceZ: -1, tilt: 0.3 }));
  // operator panel: keyboard, trackball, mode buttons, 3-axis DP joystick (right hand)
  P.box(M.key, 0.46, 0.02, 0.16, -0.35, DECK + 0.89, zA - 0.62);
  P.cyl(M.chrome, 0.04, 0.04, 0.03, 0.05, DECK + 0.87, zA - 0.62, 12);
  P.box(M.panel, 0.5, 0.04, 0.22, -0.3, DECK + 0.89, zA - 0.38);
  buttons(-0.52, DECK + 0.915, zA - 0.42, 6, M.btnGreen);
  buttons(-0.52, DECK + 0.915, zA - 0.34, 6, M.btnAmber);
  P.box(M.panel, 0.3, 0.06, 0.28, 0.62, DECK + 0.89, zA - 0.55);           // joystick housing
  P.cyl(M.bezel, 0.03, 0.04, 0.16, 0.62, DECK + 0.92, zA - 0.55, 12);       // stick
  P.cyl(M.bezel, 0.06, 0.05, 0.08, 0.62, DECK + 1.08, zA - 0.55, 16);       // twist grip
  buttons(0.51, DECK + 0.925, zA - 0.45, 4, M.btnBlue, 0.07);
  // second DP operator station (DP-2 redundancy), port
  desk(-3.4, -1.55, zA, 0.95, -1, 0.78);
  screens.push(screen(g, P, M, { name: 'scrDp2Env', w: 0.56, h: 0.34, x: -2.9, y: DECK + 1.1, z: zA - 0.2, faceZ: -1, tilt: 0.3 }));
  screens.push(screen(g, P, M, { name: 'scrDp2Alarms', w: 0.56, h: 0.34, x: -2.18, y: DECK + 1.1, z: zA - 0.2, faceZ: -1, tilt: 0.3 }));
  P.box(M.key, 0.42, 0.02, 0.15, -2.5, DECK + 0.89, zA - 0.62);
  buttons(-2.95, DECK + 0.915, zA - 0.4, 10, M.btnGreen);
  // independent joystick (IJS) + thruster levers, starboard
  desk(1.55, 3.4, zA, 0.95, -1, 0.78);
  screens.push(screen(g, P, M, { name: 'scrIjs', w: 0.56, h: 0.34, x: 2.15, y: DECK + 1.1, z: zA - 0.2, faceZ: -1, tilt: 0.3 }));
  for (let i = 0; i < 4; i++) {                                              // 4 thruster levers
    const lx = 2.0 + i * 0.22;
    P.box(M.panel, 0.08, 0.03, 0.2, lx, DECK + 0.9, zA - 0.55);
    P.cyl(M.chrome, 0.012, 0.012, 0.14, lx, DECK + 0.91, zA - 0.55, 8);
    P.cyl(i < 2 ? M.btnRed : M.btnBlue, 0.025, 0.025, 0.04, lx, DECK + 1.05, zA - 0.55, 10);
  }
  P.box(M.panel, 0.26, 0.06, 0.24, 3.0, DECK + 0.89, zA - 0.5);              // IJS stick
  P.cyl(M.bezel, 0.025, 0.035, 0.14, 3.0, DECK + 0.92, zA - 0.5, 12);
  // alarm lamp column + phone on the main desk
  for (const [i, m] of [[0, M.btnRed], [1, M.btnAmber], [2, M.btnGreen]].map(([k, mm]) => [k, mm])) {
    P.cyl(m, 0.035, 0.035, 0.05, 1.32, DECK + 1.0 + i * 0.055, zA - 0.12, 12);
  }
  P.box(M.bezel, 0.1, 0.06, 0.2, -1.3, DECK + 0.9, zA - 0.3);
  // DP chairs facing aft
  chair(g, M, { x: 0, z: -10.25, faceZ: +1, high: false });
  chair(g, M, { x: -2.5, z: -10.25, faceZ: +1, high: false });

  P.build(g);
  g.userData.screens = screens;
  return g;
}
