// =============================================================
// hullShape.js — the MATHS of the hull shape. No 3D drawing here.
//
// Ship axes: x forward, y starboard, z DOWN (metres below the waterline),
// origin midships on the waterline. Above water z is negative.
//
// How a naval architect describes a hull:
//   - "Stations" = cross-sections cut across the ship at many x positions.
//   - Each station has a half-breadth (distance from centreline to the side)
//     that changes with depth.
// Here every station below the waterline is a "superellipse":
//      (y / a)^n + (z / b)^n = 1
//   a = half-breadth at the waterline, b = depth to the bottom,
//   n = shape power: n = 2 gives a round/V section (bow),
//                    n = 12 gives a box with a small rounded bilge (midships).
// Above the waterline the side goes up to the bulwark top, flaring out at the bow.
// =============================================================

import { CONFIG } from '../config.js';

const H = CONFIG.hull;
const B2 = CONFIG.vessel.beam / 2;      // 9 m, half the beam
const T = CONFIG.vessel.draught;        // 6 m

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => t * t * (3 - 2 * t);   // smooth 0 -> 1 curve (no sudden kinks)

// 0 in the midbody, rising to 1 at the stem / at the transom
function bowT(x)   { return clamp01((x - H.midbodyFwdX) / (H.stemWaterlineX - H.midbodyFwdX)); }
function sternT(x) { return clamp01((H.midbodyAftX - x) / (H.midbodyAftX - H.transomX)); }

// ---------- Waterline half-breadth: a ----------
export function halfBreadthWL(x) {
  if (x > H.midbodyFwdX) {
    // Bow: the waterline narrows to the stem (shape set by entranceShape)
    const t = bowT(x);
    return Math.max(H.stemHalfWidth, B2 * Math.pow(Math.max(0, 1 - Math.pow(t, H.entranceShape)), 0.65));
  }
  if (x < H.midbodyAftX) {
    // Stern: stays almost full width (PSVs have wide, flat sterns for the pods)
    const t = sternT(x);
    return B2 - H.transomWLNarrowing * t * t;
  }
  return B2;
}

// ---------- Half-breadth at the top of the shell (bulwark top) ----------
// Forward it shrinks more slowly than the waterline -> the bow FLARES outwards.
export function halfBreadthTop(x) {
  if (x > H.flareStartX) {
    const t = clamp01((x - H.flareStartX) / (H.stemDeckX - H.flareStartX));
    return Math.max(H.stemHalfWidth, B2 * Math.pow(Math.max(0, 1 - Math.pow(t, H.bowDeckShape)), H.bowDeckFullness));
  }
  return B2;
}

// ---------- Depth of the bottom at the centreline: b ----------
export function keelZ(x) {
  if (x > H.forefootStartX) {
    // Forefoot: the keel rises in a curve up to the stem
    const t = clamp01((x - H.forefootStartX) / (H.stemDeckX - H.forefootStartX));
    return T * Math.pow(Math.cos((Math.PI / 2) * t), 0.8);
  }
  if (x < H.midbodyAftX) {
    // Aft run: the bottom rises to a flat area under the stern (azimuth pods hang here)
    const t = clamp01(sternT(x) / 0.75);
    return T - (T - H.transomBottomZ) * smooth(t);
  }
  return T;   // flat bottom along the midbody
}

// ---------- Section shape power: n ----------
export function sectionPower(x) {
  if (x > H.midbodyFwdX) return H.sectionPowerMid - (H.sectionPowerMid - H.sectionPowerBow) * Math.pow(bowT(x), 1.2);
  if (x < H.midbodyAftX) return H.sectionPowerMid - (H.sectionPowerMid - H.sectionPowerStern) * sternT(x);
  return H.sectionPowerMid;
}

// ---------- Deck and shell-top heights (negative = above water) ----------
export function deckZ(x) {
  if (x < H.forecastleStartX) return -H.mainDeckAboveWL;           // low cargo deck aft
  const t = clamp01((x - H.forecastleStartX) / (H.stemDeckX - H.forecastleStartX));
  return -(H.forecastleDeckAboveWL + (H.stemDeckAboveWL - H.forecastleDeckAboveWL) * t * t);  // sheer
}
export function bulwarkHeightAt(x) {
  return x < H.forecastleStartX ? H.bulwarkHeight : H.forecastleBulwarkHeight;
}
export function topZ(x) {
  return deckZ(x) - bulwarkHeightAt(x);
}

// ---------- THE KEY FUNCTION: half-breadth of the hull side at (x, z) ----------
export function halfBreadthAt(x, z) {
  const a = halfBreadthWL(x);
  if (z >= 0) {                                   // below the waterline: superellipse
    const b = keelZ(x);
    if (b < 1e-4 || z >= b) return H.stemHalfWidth;
    const n = sectionPower(x);
    return Math.max(H.stemHalfWidth, a * Math.pow(1 - Math.pow(z / b, n), 1 / n));
  }
  // above the waterline: from the waterline out to the bulwark top (flare)
  const s = Math.min(1, z / topZ(x));            // 0 at waterline, 1 at bulwark top
  return a + (halfBreadthTop(x) - a) * Math.pow(s, H.flarePower);
}

// ---------- Depth of the hull bottom under any point (x, y) ----------
// Used to put the azimuth thruster mounts exactly on the hull.
export function bottomZAt(x, y) {
  const a = halfBreadthWL(x);
  const b = keelZ(x);
  const n = sectionPower(x);
  const r = Math.min(1, Math.abs(y) / a);
  return b * Math.pow(1 - Math.pow(r, n), 1 / n);
}

// ---------- Points of one station (starboard half), keel centreline -> bulwark top ----------
// Returns [y, z] pairs. Below water we walk round the superellipse, then
// re-space the points EVENLY along the outline (about every 35 cm midships),
// so the flat bottom and straight sides get as many points as the bilge.
// That is what lets us cut neat round holes for the thrusters.
export const POINTS_BELOW = 44;
export const POINTS_ABOVE = 10;
export function stationPoints(x, nBelow = POINTS_BELOW, nAbove = POINTS_ABOVE) {
  const a = halfBreadthWL(x);
  const b = keelZ(x);
  const n = sectionPower(x);

  // 1. Many points round the curve, from the keel (angle 0) to the waterline (angle 90°)
  const dense = [];
  const M = 600;
  for (let i = 0; i <= M; i++) {
    const th = (Math.PI / 2) * (i / M);
    const y = i === 0 ? 0 : Math.max(H.stemHalfWidth, a * Math.pow(Math.sin(th), 2 / n));
    const z = i === M ? 0 : b * Math.pow(Math.cos(th), 2 / n);
    dense.push([y, z]);
  }
  // 2. Measure the length along the curve
  const len = [0];
  for (let i = 1; i <= M; i++) len.push(len[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  // 3. Pick nBelow+1 points at equal distances along it
  const pts = [];
  let k = 0;
  for (let i = 0; i <= nBelow; i++) {
    const target = (len[M] * i) / nBelow;
    while (k < M - 1 && len[k + 1] < target) k++;
    const f = len[k + 1] > len[k] ? (target - len[k]) / (len[k + 1] - len[k]) : 0;
    pts.push([
      dense[k][0] + (dense[k + 1][0] - dense[k][0]) * Math.min(1, f),
      dense[k][1] + (dense[k + 1][1] - dense[k][1]) * Math.min(1, f),
    ]);
  }
  const zt = topZ(x);
  for (let j = 1; j <= nAbove; j++) {
    const z = zt * (j / nAbove);
    pts.push([halfBreadthAt(x, z), z]);
  }
  return pts;
}

// ---------- Station positions along the length ----------
// Closer together where the shape changes fast (bow and stern).
// x = forecastleStartX appears TWICE: once for the low cargo deck, once for the
// raised forecastle, so the deck step is a clean vertical step.
export function stationList() {
  const xs = [];
  const run = (from, to, step) => { for (let x = from; x < to - 1e-6; x += step) xs.push(+x.toFixed(3)); };
  run(H.transomX, -30, 0.5);
  run(-30, H.forecastleStartX, 1.0);
  xs.push(H.forecastleStartX - 0.001);          // last station of the low deck
  run(H.forecastleStartX, 24, 0.5);              // first station of the forecastle
  run(24, H.stemDeckX, 0.2);
  xs.push(H.stemDeckX);
  return xs;
}

// ---------- Underwater volume (for the displacement) ----------
// Adds up the area of every underwater cross-section along the length (Simpson's idea).
export function underwaterVolume() {
  const dx = 0.1;
  let vol = 0;
  for (let x = H.transomX; x <= H.stemDeckX; x += dx) {
    const b = keelZ(x);
    if (b <= 0) continue;
    const nz = 60;
    let area = 0;
    for (let k = 0; k < nz; k++) {
      const z = (k + 0.5) * (b / nz);
      area += 2 * halfBreadthAt(x, z) * (b / nz);   // both sides
    }
    vol += area * dx;
  }
  return vol;   // m³ (the bulb and skeg add about 1 % more, not counted)
}
