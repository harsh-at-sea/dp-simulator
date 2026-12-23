// =============================================================
// forces.js — the three weather forces, as plain formulas.
//
// The real ship (physics) and the DP computer (its built-in "ship
// model", the capability plot) use the same formulas. The DP only gets
// MEASURED numbers to put in them, so it is close, never perfect.
//
// g = angle the weather comes FROM, off the bow (radians, + = starboard).
// Results: X ahead, Y to starboard in kN; N bow to starboard in kN·m.
// =============================================================

import { CONFIG } from '../config.js';

const W = CONFIG.weather, WI = CONFIG.wind, C = CONFIG.current, WV = CONFIG.waves, P = CONFIG.physics;
const L = CONFIG.vessel.length, B = CONFIG.vessel.beam, T = CONFIG.vessel.draught;

// Wind: F = 1/2 x air density x speed^2 x area x coefficient (Fossen 2011 shapes)
export function windForce(v, g) {
  const q = (0.5 * W.airDensity * v * v) / 1000;
  const X = -WI.cx * Math.cos(g) * WI.frontalArea * q;
  const Y = -WI.cy * Math.sin(g) * WI.sideArea * q;
  return { X, Y, N: -WI.cn * Math.sin(2 * g) * WI.sideArea * L * q + Y * WI.accommodationLever };
}

// Wave drift: waves bounce off the hull and push it slowly along. Grows with wave height squared.
export function waveDrift(hs, g, factor = 1) {
  const base = ((1 / 16) * W.waterDensity * W.gravity * hs * hs * factor) / 1000;
  return {
    X: -base * B * WV.driftSurge * Math.cos(g),
    Y: -base * L * WV.driftSway * Math.sin(g),
    N: -base * L * L * WV.driftYaw * Math.sin(2 * g),
  };
}

// Water resistance for a speed THROUGH THE WATER (ur ahead, vr to starboard). A current is just this with the ship stopped.
export function waterForce(ur, vr) {
  const damp = (lin, quad, x) => -(lin * x + quad * x * Math.abs(x)) / 1000;
  const N = (0.5 * W.waterDensity * C.yawCoefficient * L * L * T * 2 * ur * vr) / 1000;   // oblique flow turns the ship side-on
  return { X: damp(P.surgeLinear, P.surgeQuadratic, ur), Y: damp(P.swayLinear, P.swayQuadratic, vr), N };
}
export const add = (...f) => f.reduce((s, x) => ({ X: s.X + x.X, Y: s.Y + x.Y, N: s.N + x.N }), { X: 0, Y: 0, N: 0 });
