// =============================================================
// hullTextures.js — paint, plate seams and markings, all drawn
// in code on HTML canvases (no image files to download).
//
// Ship axes: x forward, z DOWN (metres below the waterline).
// =============================================================

import * as THREE from 'three';

// ---------- Paint scheme ----------
export const PAINT = {
  antifouling: '#9b2a22',   // red below the waterline
  bootTop:     '#f2f2ee',   // thin white band at the waterline
  topsides:    '#1d3557',   // dark blue hull above water
  deck:        '#7b8085',   // grey deck
  bulwarkIn:   '#c9ccce',   // light grey inside of the bulwarks
  marks:       '#ffffff',   // white letters and draught marks
};

// The shell texture covers this area of the hull side (ship axes):
export const SHELL_X_AFT = -41;    // m
export const SHELL_X_FWD = 41;     // m
export const SHELL_Z_BOTTOM = 6.6; // m below WL (under the keel)
export const SHELL_Z_TOP = -7.8;   // m (above the highest bulwark top at the bow)
const BOOT_TOP_HALF = 0.25;        // m, the white band runs from 0.25 m below to 0.25 m above the waterline

// Texture coordinates for any point on the hull shell: u along the length, v up the side
export function shellUV(x, z) {
  return [
    (x - SHELL_X_AFT) / (SHELL_X_FWD - SHELL_X_AFT),
    (SHELL_Z_BOTTOM - z) / (SHELL_Z_BOTTOM - SHELL_Z_TOP),
  ];
}

function finish(canvas, { repeat = false, aniso = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Small random speckles so painted steel does not look like plastic
function speckle(g, w, h, count, alpha) {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    g.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 0.6})`;
    g.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 1 + rand() * 2);
  }
}

// ---------- 1. Hull shell: red / white / blue bands + plate seams ----------
export function makeShellTexture() {
  const W = 4096, Hh = 1024;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d');

  // canvas row (0 = top) <-> ship z
  const zToRow = (z) => ((z - SHELL_Z_TOP) / (SHELL_Z_BOTTOM - SHELL_Z_TOP)) * Hh;
  const xToCol = (x) => ((x - SHELL_X_AFT) / (SHELL_X_FWD - SHELL_X_AFT)) * W;

  // Paint bands
  g.fillStyle = PAINT.topsides;    g.fillRect(0, 0, W, zToRow(-BOOT_TOP_HALF));
  g.fillStyle = PAINT.bootTop;     g.fillRect(0, zToRow(-BOOT_TOP_HALF), W, zToRow(BOOT_TOP_HALF) - zToRow(-BOOT_TOP_HALF));
  g.fillStyle = PAINT.antifouling; g.fillRect(0, zToRow(BOOT_TOP_HALF), W, Hh - zToRow(BOOT_TOP_HALF));

  // Plate seams: horizontal "strakes" and vertical "butts" (welded joints between plates)
  g.strokeStyle = 'rgba(0,0,0,0.22)';
  g.lineWidth = 2;
  for (const z of [4.4, 2.2, -1.6, -4.0, -6.2]) {           // strake seams (GUESS spacing ~2.2 m)
    g.beginPath(); g.moveTo(0, zToRow(z)); g.lineTo(W, zToRow(z)); g.stroke();
  }
  for (let x = -39; x < 41; x += 6) {                         // plate butts every 6 m
    g.beginPath(); g.moveTo(xToCol(x), 0); g.lineTo(xToCol(x), Hh); g.stroke();
  }
  speckle(g, W, Hh, 9000, 0.08);
  return finish(cv);
}

// ---------- 2. Deck: grey steel with a raised non-slip pattern ----------
export function makeDeckTexture() {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = PAINT.deck;
  g.fillRect(0, 0, S, S);
  // Diamond tread pattern (each tile of the texture = 2 m of deck)
  for (let y = 0; y < S; y += 16) {
    for (let x = (y / 16) % 2 ? 8 : 0; x < S; x += 16) {
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(x + 3, y + 6, 8, 3);
      g.fillStyle = 'rgba(0,0,0,0.18)';       g.fillRect(x + 3, y + 9, 8, 1);
    }
  }
  // Deck plate joints
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 2;
  g.strokeRect(1, 1, S - 2, S - 2);
  speckle(g, S, S, 2500, 0.1);
  return finish(cv, { repeat: true });
}

// ---------- 3. Transom: paint bands + name + port of registry ----------
// Covers y -9.5..9.5 (left -> right seen from astern) and z -2.0 (deck) .. 2.4 (below the waterline)
export const TRANSOM_Y_HALF = 9.5;
export const TRANSOM_Z_TOP = -2.0;
export const TRANSOM_Z_BOTTOM = 2.4;
export function makeTransomTexture(name, port) {
  const W = 2048, Hh = 512;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d');
  const zToRow = (z) => ((z - TRANSOM_Z_TOP) / (TRANSOM_Z_BOTTOM - TRANSOM_Z_TOP)) * Hh;

  g.fillStyle = PAINT.topsides;    g.fillRect(0, 0, W, zToRow(-BOOT_TOP_HALF));
  g.fillStyle = PAINT.bootTop;     g.fillRect(0, zToRow(-BOOT_TOP_HALF), W, zToRow(BOOT_TOP_HALF) - zToRow(-BOOT_TOP_HALF));
  g.fillStyle = PAINT.antifouling; g.fillRect(0, zToRow(BOOT_TOP_HALF), W, Hh);

  // Name and port, below the stern roller
  g.fillStyle = PAINT.marks;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${Math.round(Hh * 0.13)}px "Arial Black", Arial, sans-serif`;
  g.fillText(name.toUpperCase(), W / 2, zToRow(-1.2));
  g.font = `bold ${Math.round(Hh * 0.075)}px Arial, sans-serif`;
  g.fillText(port.toUpperCase(), W / 2, zToRow(-0.62));
  speckle(g, W, Hh, 2000, 0.08);
  return finish(cv);
}

// ---------- 4. Ship's name for the bow (transparent background) ----------
export function makeNameTexture(name) {
  const W = 2048, Hh = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d');
  g.fillStyle = PAINT.marks;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 190;
  g.font = `bold ${size}px "Arial Black", Arial, sans-serif`;
  while (g.measureText(name.toUpperCase()).width > W * 0.95 && size > 40) {   // shrink long names to fit
    size -= 10;
    g.font = `bold ${size}px "Arial Black", Arial, sans-serif`;
  }
  g.fillText(name.toUpperCase(), W / 2, Hh / 2);
  return finish(cv);
}

// ---------- 5. Draught marks (metric) ----------
// Real rule: numbers are 10 cm tall, every 20 cm. The BOTTOM edge of each number
// is at that draught. Whole metres are written "3M", "4M"...
// The texture covers z from DRAUGHT_Z_TOP to DRAUGHT_Z_BOTTOM.
export const DRAUGHT_Z_TOP = -1.3;
export const DRAUGHT_Z_BOTTOM = 5.2;
export function makeDraughtTexture(minDraught, maxDraught) {
  const W = 256, Hh = 2048;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d');
  const pxPerM = Hh / (DRAUGHT_Z_BOTTOM - DRAUGHT_Z_TOP);
  const zToRow = (z) => (z - DRAUGHT_Z_TOP) * pxPerM;
  const T = 6.0;   // draughts are measured from the keel; keel is 6 m below the waterline

  g.fillStyle = PAINT.marks;
  g.textBaseline = 'bottom';
  const numH = 0.1 * pxPerM;   // 10 cm tall
  for (let d10 = Math.round(minDraught * 10); d10 <= Math.round(maxDraught * 10); d10 += 2) {
    const d = d10 / 10;
    const z = T - d;           // height of this draught on the hull
    const whole = d10 % 10 === 0;
    g.font = `bold ${Math.round(numH * 1.35)}px Arial, sans-serif`;
    g.textAlign = whole ? 'left' : 'center';
    const text = whole ? `${d}M` : `${d10 % 10}`;
    g.fillText(text, whole ? W * 0.12 : W * 0.5, zToRow(z));
  }
  return finish(cv);
}

// ---------- 6. Plimsoll (load line) mark ----------
// Circle 300 mm, line through it 450 mm, deck line above it, load lines on the
// FORWARD side. Sizes are the real ones (ICLL). Covers 1.3 m wide x 2.6 m tall.
export const PLIMSOLL_W = 1.3;
export const PLIMSOLL_Z_TOP = -2.3;
export const PLIMSOLL_Z_BOTTOM = 0.3;
export function makePlimsollTexture(forwardIsRight, letters, freeboard) {
  const W = 512, Hh = 1024;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d');
  const pxPerM = Hh / (PLIMSOLL_Z_BOTTOM - PLIMSOLL_Z_TOP);
  const zToRow = (z) => (z - PLIMSOLL_Z_TOP) * pxPerM;
  const m = (v) => v * pxPerM;
  const flip = (xpx) => (forwardIsRight ? xpx : W - xpx);   // load lines must be on the bow side
  const bar = (x0, z0, w, h) => {                            // x0 in metres from left, z0 = top edge
    const a = flip(m(x0)), b = flip(m(x0 + w));
    g.fillRect(Math.min(a, b), zToRow(z0), Math.abs(b - a), m(h));
  };
  g.fillStyle = PAINT.marks;
  // Thin dark edge round every mark, so white marks still show on the white boot-top band
  g.shadowColor = 'rgba(0,0,0,0.85)';
  g.shadowBlur = 5;
  const cx = 0.35;                                   // circle centre, metres from the left
  // Deck line: 300 mm x 25 mm, upper edge = freeboard above the circle centre
  bar(cx - 0.15, -freeboard, 0.3, 0.025);
  // Circle (ring) and horizontal line through it
  g.lineWidth = m(0.025);
  g.strokeStyle = PAINT.marks;
  g.beginPath(); g.arc(flip(m(cx)), zToRow(0), m(0.15 - 0.0125), 0, Math.PI * 2); g.stroke();
  bar(cx - 0.225, -0.0125, 0.45, 0.025);
  // Vertical line 540 mm forward of the circle centre, with the load lines (upper edges marked)
  const vx = cx + 0.54;
  bar(vx, -0.33, 0.025, 0.56);
  const lines = [ // [upper edge z, length to the forward side?, label]  (GUESS spacings for this ship)
    [-0.265, false, 'TF'], [-0.14, false, 'F'], [-0.125, true, 'T'],
    [0.0, true, 'S'], [0.125, true, 'W'], [0.175, true, 'WNA'],
  ];
  g.font = `bold ${Math.round(m(0.075))}px Arial, sans-serif`;
  g.textBaseline = 'top';
  for (const [z, fwd, label] of lines) {
    bar(fwd ? vx : vx - 0.23 + 0.025, z, 0.23, 0.025);
    const tx = fwd ? vx + 0.25 : vx - 0.23;
    g.textAlign = (fwd === forwardIsRight) ? 'left' : 'right';
    g.fillText(label, flip(m(tx)), zToRow(z - 0.06));
  }
  // Classification society letters either side of the circle (115 mm tall)
  g.font = `bold ${Math.round(m(0.115))}px Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  // (letters always read left -> right, so they are NOT mirrored on the port side)
  const circlePx = flip(m(cx));
  g.fillText(letters[0] || '', circlePx - m(0.2), zToRow(-0.02));
  g.fillText(letters[1] || '', circlePx + m(0.2), zToRow(-0.02));
  return finish(cv);
}

// ---------- 7. Anchor pocket: a dark recess with soft edges ----------
export function makePocketTexture() {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(S / 2, S / 2, S * 0.1, S / 2, S / 2, S * 0.5);
  grd.addColorStop(0, 'rgba(8,10,12,1)');
  grd.addColorStop(0.8, 'rgba(20,24,30,1)');
  grd.addColorStop(1, 'rgba(20,24,30,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.roundRect(8, 8, S - 16, S - 16, 40);
  g.fill();
  g.strokeStyle = 'rgba(160,170,180,0.6)';   // steel rim of the pocket
  g.lineWidth = 6;
  g.stroke();
  return finish(cv);
}

// ---------- All hull materials in one place ----------
export function makeHullMaterials({ name, port, loadLineLetters, freeboard }) {
  const deckTex = makeDeckTexture();
  const shellTex = makeShellTexture();
  const decal = (map) => new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: 0.6, metalness: 0.0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false,
  });
  return {
    shell:      new THREE.MeshStandardMaterial({ map: shellTex, roughness: 0.55, metalness: 0.15 }),
    shellBoth:  new THREE.MeshStandardMaterial({ map: shellTex, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }), // thin plates (bilge keels)
    transom:    new THREE.MeshStandardMaterial({ map: makeTransomTexture(name, port), roughness: 0.55, metalness: 0.15 }),
    deck:       new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85, metalness: 0.2 }),
    bulwarkIn:  new THREE.MeshStandardMaterial({ color: PAINT.bulwarkIn, roughness: 0.7, metalness: 0.1 }),
    bulkhead:   new THREE.MeshStandardMaterial({ color: 0xe9ebe8, roughness: 0.6, metalness: 0.1 }),
    dark:       new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.9, metalness: 0.2, side: THREE.DoubleSide }),
    steel:      new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.45, metalness: 0.7 }),
    rubber:     new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.95, metalness: 0.0 }),
    anchor:     new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.6, metalness: 0.5 }),
    roller:     new THREE.MeshStandardMaterial({ color: 0xd9a21b, roughness: 0.5, metalness: 0.4 }),
    nameDecal:  decal(makeNameTexture(name)),
    draught:    decal(makeDraughtTexture(1.0, 6.6)),
    plimsollStbd: decal(makePlimsollTexture(true, loadLineLetters, freeboard)),
    plimsollPort: decal(makePlimsollTexture(false, loadLineLetters, freeboard)),
    pocket:     decal(makePocketTexture()),
    deckTex,
  };
}
