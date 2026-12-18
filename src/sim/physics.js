// =============================================================
// physics.js — how the ship moves (Level 5). No 3D code in here.
//
// THREE DEGREES OF FREEDOM, measured in the ship's own axes:
//   u = surge speed  (m/s, + ahead)
//   v = sway speed   (m/s, + to starboard)
//   r = yaw rate     (rad/s, + turning to starboard / clockwise)
// Position on the chart: north, east (m) and heading (deg, clockwise from North).
//
// THE EQUATIONS (Newton's 2nd law, F = m a, once for each direction):
//
//   Mx * du/dt = X  + My * v * r  -  Du(u)
//   My * dv/dt = Y  - Mx * u * r  -  Dv(v)
//   Mz * dr/dt = N                -  Dr(r)
//
//   X, Y, N  = total pushing force ahead, sideways, and turning moment
//              (from thrusters, wind, current and waves in later levels)
//   Mx, My   = ship mass + "added mass" (water that moves with the hull:
//              a little going ahead, a lot going sideways)
//   Mz       = yaw inertia (mass x radius of gyration^2) + added inertia
//   D(...)   = water resistance = linear x speed + quadratic x speed x |speed|
//              measured with the speed THROUGH THE WATER (ur, vr). If the
//              water itself moves (current, Level 7), the same resistance
//              pushes the ship along with it — that is the current force.
//   v*r, u*r = turning terms: the ship's axes rotate while it moves, so a
//              ship moving ahead and turning feels a sideways "push"
//              (the same effect that pushes you outward in a turning car).
//              (The small Munk moment from added mass is left out: at DP
//              speeds of a knot or two it is tiny.)
//
// Then the body speeds are turned into North / East speeds with the heading:
//   dNorth/dt = u cos(heading) - v sin(heading)
//   dEast/dt  = u sin(heading) + v cos(heading)
//   dHeading/dt = r
//
// INTEGRATION: semi-implicit Euler at the fixed 50 Hz step:
//   first  speed    = speed    + acceleration x dt
//   then   position = position + NEW speed x dt
// Using the new speed for the position makes it more stable than plain Euler.
// =============================================================

import { CONFIG } from '../config.js';
import { DEG2RAD, RAD2DEG, msToKnots, wrap360 } from '../utils/units.js';

// hullDisplacementTonnes: what the 3D hull floats at (worked out in hull.js), used only
// if config.physics.useHullDisplacement is true.
export function createVesselPhysics({ hullDisplacementTonnes } = {}) {
  const P = CONFIG.physics;

  // ---------- Mass and inertia ----------
  const tonnes = P.useHullDisplacement && hullDisplacementTonnes
    ? Math.round(hullDisplacementTonnes)
    : CONFIG.vessel.displacementTonnes;
  const m = tonnes * 1000;                                  // kg
  const Mx = m * (1 + P.addedMassSurge);                    // kg, surge
  const My = m * (1 + P.addedMassSway);                     // kg, sway
  const Iz = m * P.radiusOfGyration ** 2;                   // kg·m², yaw
  const Mz = Iz * (1 + P.addedInertiaYaw);

  // ---------- State ----------
  const start = CONFIG.vessel.start;
  const state = {
    north: start.north, east: start.east, headingDeg: start.headingDeg,  // chart position
    u: 0, v: 0, r: 0,                                                    // body speeds
  };

  // Forces for the coming steps (N and N·m inside; kN and kN·m outside)
  let X = 0, Y = 0, N = 0;

  // Water velocity North / East (m/s): the current (Level 7)
  const water = { north: 0, east: 0 };
  function setWaterVelocity(north, east) { water.north = north; water.east = east; }
  const currentForce = { X: 0, Y: 0 };           // kN, how much the current adds (for the HUD)

  // Total force ahead X (kN), sideways Y (kN, + to starboard), turning moment N (kN·m, + to starboard).
  // Later levels add up thrusters, wind, current and waves and call this once per step.
  function applyForces(Xk, Yk, Nk) {
    X = Xk * 1000; Y = Yk * 1000; N = Nk * 1000;
  }

  // Water resistance: linear + quadratic (the quadratic part keeps the sign with x*|x|)
  const damp = (lin, quad, x) => lin * x + quad * x * Math.abs(x);

  // One fixed physics step
  function step(dt) {
    const { u, v, r } = state;

    // 0. Speed through the water: ship speed minus the current, in ship axes
    const hh = state.headingDeg * DEG2RAD, ch = Math.cos(hh), sh = Math.sin(hh);
    const uc = water.north * ch + water.east * sh;        // current along the ship
    const vc = -water.north * sh + water.east * ch;       // current across the ship
    const ur = u - uc, vr = v - vc;
    const Du = damp(P.surgeLinear, P.surgeQuadratic, ur);
    const Dv = damp(P.swayLinear, P.swayQuadratic, vr);
    // The current's share = resistance with current minus resistance in still water
    currentForce.X = -(Du - damp(P.surgeLinear, P.surgeQuadratic, u)) / 1000;
    currentForce.Y = -(Dv - damp(P.swayLinear, P.swayQuadratic, v)) / 1000;

    // 1. Accelerations from F = m a
    const du = (X + My * v * r - Du) / Mx;
    const dv = (Y - Mx * u * r - Dv) / My;
    const dr = (N - damp(P.yawLinear, P.yawQuadratic, r)) / Mz;

    // 2. New speeds
    state.u += du * dt;
    state.v += dv * dt;
    state.r += dr * dt;

    // 3. New position with the NEW speeds (semi-implicit Euler)
    const h = state.headingDeg * DEG2RAD;
    const c = Math.cos(h), s = Math.sin(h);
    state.north += (state.u * c - state.v * s) * dt;
    state.east  += (state.u * s + state.v * c) * dt;
    state.headingDeg = wrap360(state.headingDeg + state.r * RAD2DEG * dt);
  }

  function reset() {
    Object.assign(state, { north: start.north, east: start.east, headingDeg: start.headingDeg, u: 0, v: 0, r: 0 });
    X = Y = N = 0;
  }

  // Handy numbers for the HUD
  function readout() {
    return {
      uKn: msToKnots(state.u),
      vKn: msToKnots(state.v),
      rDegMin: state.r * RAD2DEG * 60,                       // deg/min (DP consoles use this)
      speedKn: msToKnots(Math.hypot(state.u, state.v)),
      forces: { X: X / 1000, Y: Y / 1000, N: N / 1000 },
      current: { ...currentForce },
    };
  }

  console.log(`Physics: mass ${tonnes} t, Mx ${(Mx / 1e6).toFixed(2)}e6 kg, My ${(My / 1e6).toFixed(2)}e6 kg, Mz ${(Mz / 1e9).toFixed(2)}e9 kg·m²`);
  return { state, applyForces, setWaterVelocity, step, reset, readout, masses: { m, Mx, My, Mz } };
}
