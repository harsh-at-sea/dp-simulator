// =============================================================
// physics.js — how the ship really moves (the "truth").
//
// Newton's law for a floating ship in three directions: ahead (surge),
// sideways (sway) and turning (yaw), Fossen's standard form:
//
//     M dv/dt + C(v) v + D(vr) vr = thrusters + wind + wave drift
//
//   M  : the ship's mass plus the water it drags along (added mass)
//   C  : the effect of turning axes (a turning ship slides outwards)
//   D  : water resistance. It acts on vr, the speed THROUGH THE WATER,
//        so a current pushes a stopped ship by the very same formula.
// The DP never sees these numbers. It only gets sensor readings.
// =============================================================

import { CONFIG } from '../config.js';
import { waterForce } from './forces.js';
import { DEG2RAD, RAD2DEG, wrap360 } from '../utils/units.js';

export function shipMasses() {
  const P = CONFIG.physics, m = CONFIG.vessel.displacementTonnes;        // tonnes: kN / t = m/s2, so no factors of 1000
  const Iz = m * P.radiusOfGyration ** 2;
  return { m, Mx: m * (1 + P.addedMassSurge), My: m * (1 + P.addedMassSway), Mz: Iz * (1 + P.addedInertiaYaw) };
}

export function createVesselPhysics() {
  const P = CONFIG.physics, { m, Mx, My, Mz } = shipMasses(), start = CONFIG.vessel.start;
  const state = { north: start.north, east: start.east, headingDeg: start.headingDeg, u: 0, v: 0, r: 0 };   // m, deg, m/s, rad/s
  const water = { north: 0, east: 0 };
  let F = { X: 0, Y: 0, N: 0 }, hydro = { X: 0, Y: 0, N: 0 };

  function step(dt) {
    const { u, v, r } = state, h = state.headingDeg * DEG2RAD, c = Math.cos(h), s = Math.sin(h);
    const ur = u - (water.north * c + water.east * s), vr = v - (-water.north * s + water.east * c);        // speed through the water
    hydro = waterForce(ur, vr);
    const yawDrag = -(P.yawLinear * r + P.yawQuadratic * r * Math.abs(r)) / 1000;
    state.u += ((F.X + hydro.X + My * v * r) / Mx) * dt;
    state.v += ((F.Y + hydro.Y - Mx * u * r) / My) * dt;
    state.r += ((F.N + hydro.N + yawDrag) / Mz) * dt;
    state.north += (state.u * c - state.v * s) * dt;                     // new speeds, then new position: stays stable
    state.east += (state.u * s + state.v * c) * dt;
    state.headingDeg = wrap360(state.headingDeg + state.r * RAD2DEG * dt);
  }
  function reset() { Object.assign(state, { north: start.north, east: start.east, headingDeg: start.headingDeg, u: 0, v: 0, r: 0 }); F = { X: 0, Y: 0, N: 0 }; }
  return { state, step, reset, applyForces: (X, Y, N) => { F = { X, Y, N }; }, setWaterVelocity: (n, e) => { water.north = n; water.east = e; }, hydro: () => hydro, masses: { m, Mx, My, Mz } };
}
