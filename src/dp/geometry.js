// =============================================================
// geometry.js — where a point on the ship is on the chart (Level 8).
// A sensor sits at a "lever arm" (x forward, y starboard, z down from
// midships on the waterline). When the ship heads, rolls and pitches,
// that point swings around. A DGPS antenna 21 m up the mast moves
// about 3.7 m sideways for a 10 degree roll, so the DP must take the
// roll and pitch (from the MRU) into account.
// =============================================================

import { DEG2RAD } from '../utils/units.js';

// Offset of a lever arm in North / East (m), for heading, roll (+ stbd down), pitch (+ bow up), in degrees.
// Rotation order: roll about x, then pitch about y, then heading about z (the standard ship convention).
export function leverToNE(lever, headingDeg, rollDeg = 0, pitchDeg = 0) {
  const p = rollDeg * DEG2RAD, t = pitchDeg * DEG2RAD, h = headingDeg * DEG2RAD;
  const { x, y, z } = lever;
  // roll (about x)
  const y1 = y * Math.cos(p) - z * Math.sin(p);
  const z1 = y * Math.sin(p) + z * Math.cos(p);
  // pitch (about y)
  const x2 = x * Math.cos(t) + z1 * Math.sin(t);
  // heading (about z, down)
  return {
    north: x2 * Math.cos(h) - y1 * Math.sin(h),
    east: x2 * Math.sin(h) + y1 * Math.cos(h),
  };
}

// Full 3D turn of a ship-axes vector (x fwd, y stbd, z down) into North / East / Down, same rotation
// as leverToNE. Used by the HPR, whose transponder is 100 m below the ship.
export function bodyToNED(v, headingDeg, rollDeg = 0, pitchDeg = 0) {
  const p = rollDeg * DEG2RAD, t = pitchDeg * DEG2RAD, h = headingDeg * DEG2RAD;
  const y1 = v.y * Math.cos(p) - v.z * Math.sin(p);
  const z1 = v.y * Math.sin(p) + v.z * Math.cos(p);
  const x2 = v.x * Math.cos(t) + z1 * Math.sin(t);
  const z2 = -v.x * Math.sin(t) + z1 * Math.cos(t);
  return { north: x2 * Math.cos(h) - y1 * Math.sin(h), east: x2 * Math.sin(h) + y1 * Math.cos(h), down: z2 };
}

// The opposite: North / East / Down vector -> ship axes (what a sensor fixed to the tilted hull sees)
export function nedToBody(n, e, d, headingDeg, rollDeg = 0, pitchDeg = 0) {
  const p = rollDeg * DEG2RAD, t = pitchDeg * DEG2RAD, h = headingDeg * DEG2RAD;
  const x2 = n * Math.cos(h) + e * Math.sin(h);
  const y1 = -n * Math.sin(h) + e * Math.cos(h);
  const x = x2 * Math.cos(t) - d * Math.sin(t);
  const z1 = x2 * Math.sin(t) + d * Math.cos(t);
  return { x, y: y1 * Math.cos(p) + z1 * Math.sin(p), z: -y1 * Math.sin(p) + z1 * Math.cos(p) };
}

// Smallest difference a - b between two headings, in -180 .. 180
export function angleDiff(a, b) {
  return ((a - b + 540) % 360) - 180;
}

// Gaussian random number (mean 0, sigma 1)
export function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
