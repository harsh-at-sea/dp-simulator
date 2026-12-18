// =============================================================
// controller.js — the DP control loop (Level 9), run at 10 Hz.
// Uses ONLY the estimate (Kalman filter) and the measured wind — never the truth.
//
// EVERY 0.1 s:
//  1. ERROR: setpoint minus estimated position, turned into the ship's own
//     axes (how far ahead / to starboard the setpoint is), and the heading error.
//  2. PID, one for surge, one for sway, one for yaw:
//       P  pushes in proportion to the error      (a spring back to the spot)
//       D  pushes against the ship's SPEED        (a brake; the speed comes from
//          the Kalman filter, not from differentiating noisy positions)
//       I  slowly builds up while an error stays  (learns the steady push of
//          current and waves). Anti-windup: it stops growing when the thrusters
//          are already at their limit, and it is capped.
//  3. WIND FEED-FORWARD: from the measured wind and the ship's wind areas we
//     work out the wind force NOW and push against it at once, before the ship
//     has moved. Gusts are answered early.
//  4. The total demand (X ahead, Y to starboard, N turn) goes to thrust allocation.
//
// MODES: OFF (keys drive the thrusters), AUTO HEADING (DP holds heading; keys
// still push ahead/sideways), AUTO POSITION (DP holds position and heading).
// Switching on takes the present estimated position/heading as the setpoint,
// so nothing jerks.
// The setpoint the loop follows (the TARGET) walks towards the operator's setpoint
// at 0.3 m/s and 5 deg/s, so the ship moves smoothly to a new spot.
// =============================================================

import { CONFIG } from '../config.js';
import { angleDiff } from './geometry.js';
import { DEG2RAD, RAD2DEG, knotsToMs, wrap360 } from '../utils/units.js';

const C = CONFIG.dpController;
const P = CONFIG.physics;
const WI = CONFIG.wind;

// Masses the DP knows about (its "vessel model")
function masses() {
  const m = CONFIG.vessel.displacementTonnes * 1000;
  return {
    Mx: m * (1 + P.addedMassSurge),
    My: m * (1 + P.addedMassSway),
    Mz: m * P.radiusOfGyration ** 2 * (1 + P.addedInertiaYaw),
  };
}

// Gains for one gain set (SI: N/m, N per m/s, N/(m·s); yaw in N·m per rad ...)
function gainsFor(name) {
  const g = C.gainSets[name], M = masses(), z = C.damping;
  const wp = (2 * Math.PI) / g.posPeriod, wy = (2 * Math.PI) / g.yawPeriod;
  const make = (mass, w, linDamp) => {
    const kp = mass * w * w;
    return { kp, kd: Math.max(0, 2 * z * mass * w - linDamp), ki: kp / g.integralTime };
  };
  return {
    x: make(M.Mx, wp, P.surgeLinear),
    y: make(M.My, wp, P.swayLinear),
    n: make(M.Mz, wy, P.yawLinear),
  };
}

// Wind force on the ship from the MEASURED relative wind (same model as the ship's wind areas)
function windForceFromSensors(speedKn, fromOffBowDeg) {
  const V = knotsToMs(speedKn), g = fromOffBowDeg * DEG2RAD;
  const q = 0.5 * CONFIG.weather.airDensity * V * V;
  const X = -WI.cx * Math.cos(g) * WI.frontalArea * q;
  const Y = -WI.cy * Math.sin(g) * WI.sideArea * q;
  const N = -WI.cn * Math.sin(2 * g) * WI.sideArea * CONFIG.vessel.length * q + Y * WI.accommodationLever;
  return { X: X / 1000, Y: Y / 1000, N: N / 1000 };     // kN, kN·m
}

const clamp = (x, lim) => Math.max(-lim, Math.min(lim, x));

export function createDpController() {
  let gainName = C.startGains;
  let K = gainsFor(gainName);
  const s = {
    mode: 'OFF',                                    // 'OFF' | 'HEADING' | 'POSITION'
    setpoint: { north: 0, east: 0, headingDeg: 0 },   // where the operator wants the ship
    target: { north: 0, east: 0, headingDeg: 0 },     // where the loop is aiming now (walks to the setpoint)
    targetVel: { north: 0, east: 0, r: 0 },
    integral: { X: 0, Y: 0, N: 0 },                  // kN, kN, kN·m (already multiplied by Ki)
    error: { ahead: 0, stbd: 0, dist: 0, headingDeg: 0 },
    parts: { P: { X: 0, Y: 0, N: 0 }, I: { X: 0, Y: 0, N: 0 }, D: { X: 0, Y: 0, N: 0 }, FF: { X: 0, Y: 0, N: 0 } },
    demand: { X: 0, Y: 0, N: 0 },
    wind: { speedKn: 0, fromDeg: 0 },
    avgNE: { north: 0, east: 0 },                   // slow average of the DP force (North/East), for "head into weather"
  };

  // ---------- Operator actions ----------
  function setMode(mode, est) {
    if (mode === s.mode) return;
    const wasOff = s.mode === 'OFF';
    if (mode !== 'OFF' && est) {
      // Bumpless: start from where the ship IS (estimated)
      if (wasOff || mode === 'POSITION') {
        s.setpoint.north = s.target.north = est.north;
        s.setpoint.east = s.target.east = est.east;
      }
      if (wasOff) s.setpoint.headingDeg = s.target.headingDeg = est.headingDeg;
      if (wasOff) s.integral = { X: 0, Y: 0, N: 0 };
    }
    if (mode === 'OFF') s.integral = { X: 0, Y: 0, N: 0 };
    s.mode = mode;
  }
  function setGains(name) { if (C.gainSets[name]) { gainName = name; K = gainsFor(name); } }
  function moveSetpoint(dN, dE) { s.setpoint.north += dN; s.setpoint.east += dE; }
  function turnSetpoint(dDeg) { s.setpoint.headingDeg = wrap360(s.setpoint.headingDeg + dDeg); }
  function setSetpoint(north, east) { s.setpoint.north = north; s.setpoint.east = east; }
  function setHeading(deg) { s.setpoint.headingDeg = wrap360(deg); }

  // Head into weather: turn the bow towards where the weather comes FROM.
  // The DP's long-term average force pushes AGAINST the weather, so it points into it.
  // A ship's side has far more drag than its bow, so this force direction exaggerates
  // the angle: we turn only HALF way each press. 2-3 presses (a minute apart) settle it.
  function headIntoWeather() {
    if (Math.hypot(s.avgNE.north, s.avgNE.east) < 5) return null;      // too little weather to tell
    const forceDir = Math.atan2(s.avgNE.east, s.avgNE.north) * RAD2DEG;
    const deg = wrap360(s.setpoint.headingDeg + 0.5 * angleDiff(forceDir, s.setpoint.headingDeg));
    setHeading(deg);
    return deg;
  }

  // ---------- Every 0.1 s ----------
  // est = Kalman estimate; wind = voted wind {speedKn, fromDeg}; achieved = allocation % {X, Y, N}
  function update(dt, est, wind, achieved) {
    const zero = { X: 0, Y: 0, N: 0 };
    if (s.mode === 'OFF' || !est || !est.headingValid) { s.demand = zero; return s.demand; }
    const posOn = s.mode === 'POSITION' && est.valid;

    // 1. Walk the target towards the setpoint (limited speed and turn rate)
    const dN = s.setpoint.north - s.target.north, dE = s.setpoint.east - s.target.east;
    const d = Math.hypot(dN, dE), step = Math.min(d, C.setpointSpeed * dt);
    s.targetVel.north = d > 1e-6 ? (dN / d) * step / dt : 0;
    s.targetVel.east = d > 1e-6 ? (dE / d) * step / dt : 0;
    s.target.north += s.targetVel.north * dt;
    s.target.east += s.targetVel.east * dt;
    const dh = angleDiff(s.setpoint.headingDeg, s.target.headingDeg);
    const turn = clamp(dh, C.setpointTurnRate * dt);
    s.target.headingDeg = wrap360(s.target.headingDeg + turn);
    s.targetVel.r = (turn / dt) * DEG2RAD;

    // 2. Errors in the ship's axes
    const h = est.headingDeg * DEG2RAD, c = Math.cos(h), sn = Math.sin(h);
    const eN = s.target.north - est.north, eE = s.target.east - est.east;
    const ex = eN * c + eE * sn;                       // m, setpoint is this far AHEAD
    const ey = -eN * sn + eE * c;                      // m, and this far to STARBOARD
    const eh = angleDiff(s.target.headingDeg, est.headingDeg) * DEG2RAD;   // rad
    s.error = { ahead: ex, stbd: ey, dist: Math.hypot(eN, eE), headingDeg: eh * RAD2DEG };
    // speed error (target speed minus estimated ship speed), ship axes
    const tu = s.targetVel.north * c + s.targetVel.east * sn, tv = -s.targetVel.north * sn + s.targetVel.east * c;
    const du = tu - est.u, dv = tv - est.v, dr = s.targetVel.r - est.rDegS * DEG2RAD;

    // 3. PID (results in kN / kN·m)
    const Pp = { X: posOn ? K.x.kp * ex / 1000 : 0, Y: posOn ? K.y.kp * ey / 1000 : 0, N: K.n.kp * eh / 1000 };
    const Dd = { X: posOn ? K.x.kd * du / 1000 : 0, Y: posOn ? K.y.kd * dv / 1000 : 0, N: K.n.kd * dr / 1000 };
    // Integral with anti-windup: do not grow further while allocation cannot deliver (< 98 %)
    const grow = (axis, ki, e, on) => {
      if (!on) { s.integral[axis] = 0; return; }
      const add = (ki * e * dt) / 1000;
      const saturated = achieved && achieved[axis] < 98 && Math.sign(add) === Math.sign(s.integral[axis] || add);
      if (!saturated) s.integral[axis] = clamp(s.integral[axis] + add, C.integralLimit[axis]);
    };
    grow('X', K.x.ki, ex, posOn);
    grow('Y', K.y.ki, ey, posOn);
    grow('N', K.n.ki, eh, true);

    // 4. Wind feed-forward from the measured (relative) wind, smoothed a little
    const kf = 1 - Math.exp(-dt / C.windFilterSeconds);
    s.wind.speedKn += (wind.speedKn - s.wind.speedKn) * kf;
    s.wind.fromDeg = wrap360(s.wind.fromDeg + angleDiff(wind.fromDeg, s.wind.fromDeg) * kf);
    const w = windForceFromSensors(s.wind.speedKn, s.wind.fromDeg);
    const FF = {
      X: posOn ? -w.X * C.windFeedForward : 0,
      Y: posOn ? -w.Y * C.windFeedForward : 0,
      N: -w.N * C.windFeedForward,
    };

    s.parts = { P: Pp, I: { ...s.integral }, D: Dd, FF };
    s.demand = {
      X: clamp(Pp.X + Dd.X + s.integral.X + FF.X, C.demandLimit.X),
      Y: clamp(Pp.Y + Dd.Y + s.integral.Y + FF.Y, C.demandLimit.Y),
      N: clamp(Pp.N + Dd.N + s.integral.N + FF.N, C.demandLimit.N),
    };

    // Slow average of the force the DP uses, in North/East (for "head into weather")
    const ka = 1 - Math.exp(-dt / C.weatherFilterSeconds);
    const fN = s.demand.X * c - s.demand.Y * sn, fE = s.demand.X * sn + s.demand.Y * c;
    s.avgNE.north += (fN - s.avgNE.north) * ka;
    s.avgNE.east += (fE - s.avgNE.east) * ka;
    return s.demand;
  }

  return {
    state: s, update, setMode, setGains, moveSetpoint, turnSetpoint, setSetpoint, setHeading, headIntoWeather,
    gains: () => ({ name: gainName, ...K }),
  };
}
