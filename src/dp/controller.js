// =============================================================
// controller.js — turns "where we are" and "where we should be" into
// a push (X ahead, Y sideways, in kN) and a turn (N, in kN·m).
//
// The push is the sum of four simple parts:
//   P  : a spring. The further off, the harder it pulls back.
//   D  : a brake. It works against speed, so the ship does not overshoot.
//        On a planned move it also holds the push we KNOW the move needs:
//        mass x acceleration + water resistance. So she starts and stops
//        together with the moving target, not behind it.
//   I  : the steady part. The Kalman filter estimates the unknown force
//        (current, wave drift, model errors) and we push back exactly
//        that. A textbook PID learns this with an integral; estimating
//        it is what modern DP systems do, and it cannot "wind up".
//   FF : wind feed-forward. Wind is measured, so we push back at once,
//        before it has moved the ship.
//
// Modes: OFF (standby or joystick), HEADING (joystick + auto heading),
//        POSITION (full DP). With "vane" on, the DP also chooses the
//        heading: it lets the bow look for the weather, which needs the
//        least thrust.
// =============================================================

import { CONFIG } from '../config.js';
import { angleDiff } from './geometry.js';
import { shipMasses } from '../sim/physics.js';
import { windForce, waterForce } from '../sim/forces.js';
import { DEG2RAD, RAD2DEG, knotsToMs, wrap360 } from '../utils/units.js';

const C = CONFIG.dpController, P = CONFIG.physics;
const clamp = (x, lim) => Math.max(-lim, Math.min(lim, x));

// Kp = M w^2 (spring), Kd = 2 z M w minus the damping the water gives for free. Units: kN/m, kN/(m/s); yaw per radian.
function gainsFor(name) {
  const g = C.gainSets[name], M = shipMasses(), z = C.damping, wp = (2 * Math.PI) / g.posPeriod, wy = (2 * Math.PI) / g.yawPeriod;
  const make = (m, w, lin) => ({ kp: m * w * w, kd: Math.max(0, 2 * z * m * w - lin / 1000) });
  return { x: make(M.Mx, wp, P.surgeLinear), y: make(M.My, wp, P.swayLinear), n: make(M.Mz, wy, P.yawLinear) };
}

export function createDpController() {
  let gainName = C.startGains, K = gainsFor(gainName), wasLost = false, settle = 0; const M = shipMasses();
  const zero = () => ({ X: 0, Y: 0, N: 0 });
  const s = {
    mode: 'OFF', vane: false,
    setpoint: { north: 0, east: 0, headingDeg: 0 },    // where the operator wants the ship
    target: { north: 0, east: 0, headingDeg: 0 },      // where the loop aims now: it glides to the setpoint
    targetVel: { north: 0, east: 0, r: 0 }, targetAcc: { north: 0, east: 0 },
    oldSpot: null,                                     // after POSITION LOST: where she was told to be before. The operator decides
    error: { ahead: 0, stbd: 0, dist: 0, headingDeg: 0 },
    parts: { P: zero(), I: zero(), D: zero(), FF: zero() }, demand: zero(), wind: { speedKn: 0, fromDeg: 0 }, avgNE: { north: 0, east: 0 }, avg: zero(),
    steady: { speed: 0, rot: 0 },                      // steady speed ahead (m/s) and steady turn (deg/s): the target never arrives, it keeps moving
    moveSpeed: C.setpointSpeed, turnRate: C.setpointTurnRate,
  };

  function setMode(mode, est) {
    if (mode === s.mode) return;
    s.oldSpot = null; wasLost = false; settle = 0; s.steady.speed = s.steady.rot = 0;
    const wasOff = s.mode === 'OFF';
    if (mode !== 'OFF' && est) {                                        // "bumpless": start from where the ship IS
      if (wasOff || mode === 'POSITION') { s.setpoint.north = s.target.north = est.north; s.setpoint.east = s.target.east = est.east; s.targetVel.north = s.targetVel.east = 0; }
      if (wasOff) { s.setpoint.headingDeg = s.target.headingDeg = est.headingDeg; s.targetVel.r = 0; }
    }
    if (mode !== 'POSITION') s.vane = false;
    s.mode = mode;
  }
  const setGains = (n) => { if (C.gainSets[n]) { gainName = n; K = gainsFor(n); } };
  const moveSetpoint = (dN, dE) => { s.oldSpot = null; s.steady.speed = 0; s.setpoint.north += dN; s.setpoint.east += dE; };
  const setSetpoint = (n, e) => { s.oldSpot = null; s.steady.speed = 0; s.setpoint.north = n; s.setpoint.east = e; };
  const setHeading = (d) => { s.vane = false; s.steady.rot = 0; s.setpoint.headingDeg = wrap360(d); };
  const turnSetpoint = (d) => setHeading(s.setpoint.headingDeg + d);
  const setVane = (on) => { s.steady.rot = 0; s.vane = on && s.mode === 'POSITION'; if (!s.vane) s.setpoint.headingDeg = s.target.headingDeg; };
  const setMoveLimits = (speed, turn) => { if (speed) s.moveSpeed = speed; if (turn) s.turnRate = turn; };

  // Steady speed: how far does she still go when the order is Stop? First down to the normal move speed, then the soft stop
  const stopDistance = (v) => { const m = Math.min(v, s.moveSpeed), hard = (1.5 * s.moveSpeed) / C.accelTime; return (v * v - m * m) / (2 * hard) + (m * m) / ((1.6 * s.moveSpeed) / C.stopTime); };
  function setSteadySpeed(speed) {
    if (s.mode !== 'POSITION') return;
    if (speed) { s.oldSpot = null; s.steady.speed = speed; return; }
    const v = Math.hypot(s.targetVel.north, s.targetVel.east), d = stopDistance(v); s.steady.speed = 0;
    if (v > 0.01) { s.setpoint.north = s.target.north + (s.targetVel.north / v) * d; s.setpoint.east = s.target.east + (s.targetVel.east / v) * d; }
  }
  function setSteadyTurn(rot) {
    if (s.mode !== 'POSITION') return; s.vane = false;
    if (rot) { s.steady.rot = rot; return; }
    const r = s.targetVel.r * RAD2DEG; s.steady.rot = 0; s.setpoint.headingDeg = wrap360(s.target.headingDeg + (Math.sign(r) * r * r) / ((1.6 * s.turnRate) / C.accelTime));
  }

  // Which way does the weather come from? The DP's average push points into it.
  function headIntoWeather() {
    if (Math.hypot(s.avgNE.north, s.avgNE.east) < 5) return null;
    const dir = Math.atan2(s.avgNE.east, s.avgNE.north) * RAD2DEG;
    setHeading(s.setpoint.headingDeg + 0.5 * angleDiff(dir, s.setpoint.headingDeg));
    return s.setpoint.headingDeg;
  }

  // The target glides: it speeds up gently, runs at the chosen speed, and slows down in time to stop on the spot
  function glide(dt) {
    const dN = s.setpoint.north - s.target.north, dE = s.setpoint.east - s.target.east, d = Math.hypot(dN, dE), acc = s.moveSpeed / C.accelTime, brake = s.moveSpeed / C.stopTime;
    if (s.steady.speed) {                                                 // steady speed: run along the heading, the setpoint comes with it
      const hh = s.target.headingDeg * DEG2RAD, aN = Math.cos(hh) * s.steady.speed - s.targetVel.north, aE = Math.sin(hh) * s.steady.speed - s.targetVel.east, a = Math.hypot(aN, aE), k = a > acc * dt ? (acc * dt) / a : 1;
      s.targetVel.north += aN * k; s.targetVel.east += aE * k; s.target.north += s.targetVel.north * dt; s.target.east += s.targetVel.east * dt; s.setpoint.north = s.target.north; s.setpoint.east = s.target.east; turn(dt); return;
    }
    const want = Math.min(s.moveSpeed, Math.sqrt(2 * brake * d * 0.8)), wN = d > 0.01 ? (dN / d) * want : 0, wE = d > 0.01 ? (dE / d) * want : 0;
    const aN = wN - s.targetVel.north, aE = wE - s.targetVel.east, a = Math.hypot(aN, aE), k = a > acc * dt * 1.5 ? (acc * dt * 1.5) / a : 1;
    s.targetVel.north += aN * k; s.targetVel.east += aE * k;
    if (d < 0.05 && Math.hypot(s.targetVel.north, s.targetVel.east) < 0.02) { s.target.north = s.setpoint.north; s.target.east = s.setpoint.east; s.targetVel.north = s.targetVel.east = 0; }
    else { s.target.north += s.targetVel.north * dt; s.target.east += s.targetVel.east * dt; }
    turn(dt);
  }
  function turn(dt) {
    if (s.steady.rot) {
      const ra = s.turnRate / C.accelTime, r0 = s.targetVel.r * RAD2DEG, r = r0 + clamp(s.steady.rot - r0, ra * dt);
      s.target.headingDeg = s.setpoint.headingDeg = wrap360(s.target.headingDeg + r * dt); s.targetVel.r = r * DEG2RAD; return;
    }
    const dh = angleDiff(s.setpoint.headingDeg, s.target.headingDeg), ra = s.turnRate / C.accelTime, wr = Math.sign(dh) * Math.min(s.turnRate, Math.sqrt(2 * ra * Math.abs(dh) * 0.8)), r0 = s.targetVel.r * RAD2DEG;
    let r = r0 + clamp(wr - r0, ra * dt * 1.5);
    if (Math.abs(dh) < 0.02 && Math.abs(r) < 0.02) { r = 0; s.target.headingDeg = s.setpoint.headingDeg; }
    s.target.headingDeg = wrap360(s.target.headingDeg + r * dt); s.targetVel.r = r * DEG2RAD;
  }

  // Position back after POSITION LOST: she may have drifted far, perhaps towards the rig. Do NOT
  // drive back unasked. Take the place where she is now, stop there, and let the operator choose.
  function positionBack(dt, est) {
    if (s.mode !== 'POSITION') return;
    if (!est.valid) { if (est.mode === 'POSITION LOST') wasLost = true; return; }
    if (wasLost) { wasLost = false; settle = C.returnSettleSeconds; s.oldSpot = s.oldSpot || { north: s.setpoint.north, east: s.setpoint.east }; }
    if (settle <= 0) return;
    settle -= dt; s.steady.speed = s.steady.rot = 0;
    s.setpoint.north = s.target.north = est.north; s.setpoint.east = s.target.east = est.east;
    s.targetVel.north = s.targetVel.east = 0;                             // the D part brakes the drift at once
  }
  const answerReturn = (goBack) => { const o = s.oldSpot; if (!o) return false; s.oldSpot = null; if (goBack) { settle = 0; s.setpoint.north = o.north; s.setpoint.east = o.east; } return true; };

  // How long until the planned move and turn are finished? Run the glide ahead in one-second steps
  function timeToGo() {
    if (s.mode !== 'POSITION') return 0; let d = Math.hypot(s.setpoint.north - s.target.north, s.setpoint.east - s.target.east), v = Math.hypot(s.targetVel.north, s.targetVel.east), t = 0; const acc = s.moveSpeed / C.accelTime, brake = s.moveSpeed / C.stopTime;
    while (d > 0.1 && t < 7200) { const want = Math.min(s.moveSpeed, Math.sqrt(1.6 * brake * d)); v += Math.max(-acc * 1.5, Math.min(acc * 1.5, want - v)); v = Math.max(v, 0.01); d -= v; t++; }
    const dh = Math.abs(angleDiff(s.setpoint.headingDeg, s.target.headingDeg)); return Math.max(t, !s.vane && dh > 0.5 ? dh / s.turnRate + C.accelTime : 0);
  }

  // Called at 10 Hz. est = Kalman filter output, wind = voted wind
  function update(dt, est, wind) {
    if (s.mode === 'OFF' || !est?.headingValid) { s.demand = zero(); s.parts = { P: zero(), I: zero(), D: zero(), FF: zero() }; if (est) { s.error = { ...s.error, dist: 0 }; } return s.demand; }
    positionBack(dt, est);
    const posOn = s.mode === 'POSITION' && est.valid, on = posOn ? 1 : 0;
    if (s.vane && posOn) {                                                // auto weathervane: turn towards the side the push goes to
      const f = Math.hypot(s.avg.X, s.avg.Y);
      if (f > 8) s.setpoint.headingDeg = wrap360(s.setpoint.headingDeg + clamp((s.avg.Y / Math.max(f, 40)) * 0.5, C.vaneRate) * dt);
    }
    const v0 = { ...s.targetVel }; glide(dt);
    s.targetAcc.north = (s.targetVel.north - v0.north) / dt; s.targetAcc.east = (s.targetVel.east - v0.east) / dt;

    const h = est.headingDeg * DEG2RAD, c = Math.cos(h), n = Math.sin(h);
    const eN = s.target.north - est.north, eE = s.target.east - est.east, ex = eN * c + eE * n, ey = -eN * n + eE * c;
    const eh = angleDiff(s.target.headingDeg, est.headingDeg) * DEG2RAD;
    s.error = { ahead: ex, stbd: ey, dist: Math.hypot(eN, eE), headingDeg: eh * RAD2DEG };
    const du = s.targetVel.north * c + s.targetVel.east * n - est.u, dv = -s.targetVel.north * n + s.targetVel.east * c - est.v, dr = s.targetVel.r - est.rDegS * DEG2RAD;

    const lim = C.biasLimit, far = Math.min(1, C.maxPullMetres / Math.max(0.01, Math.hypot(ex, ey)));      // far away? pull steadily, do not go wild
    const Pp = { X: on * K.x.kp * ex * far, Y: on * K.y.kp * ey * far, N: K.n.kp * eh }, Dd = { X: on * K.x.kd * du, Y: on * K.y.kd * dv, N: K.n.kd * dr };
    const tu = s.targetVel.north * c + s.targetVel.east * n, tv = -s.targetVel.north * n + s.targetVel.east * c, drag = waterForce(tu, tv);      // the push the planned move needs
    Dd.X += on * (M.Mx * (s.targetAcc.north * c + s.targetAcc.east * n) - drag.X); Dd.Y += on * (M.My * (-s.targetAcc.north * n + s.targetAcc.east * c) - drag.Y);
    const I = { X: -on * clamp(est.bias.X, lim.X), Y: -on * clamp(est.bias.Y, lim.Y), N: -clamp(est.bias.N, lim.N) };
    const kf = 1 - Math.exp(-dt / C.windFilterSeconds);
    s.wind.speedKn += (wind.speedKn - s.wind.speedKn) * kf; s.wind.fromDeg = wrap360(s.wind.fromDeg + angleDiff(wind.fromDeg, s.wind.fromDeg) * kf);
    const w = windForce(knotsToMs(s.wind.speedKn), s.wind.fromDeg * DEG2RAD);
    const FF = { X: -on * w.X, Y: -on * w.Y, N: -w.N };
    s.parts = { P: Pp, I, D: Dd, FF };
    s.demand = {}; for (const a of ['X', 'Y', 'N']) s.demand[a] = clamp(Pp[a] + Dd[a] + I[a] + FF[a], C.demandLimit[a]);

    const ka = 1 - Math.exp(-dt / C.weatherFilterSeconds);
    const wx = I.X + FF.X, wy = I.Y + FF.Y;
    s.avgNE.north += (wx * c - wy * n - s.avgNE.north) * ka; s.avgNE.east += (wx * n + wy * c - s.avgNE.east) * ka;
    for (const a of ['X', 'Y', 'N']) s.avg[a] += (I[a] + FF[a] - s.avg[a]) * ka;      // the steady push against the weather alone
    return s.demand;
  }
  // Where would she stop if the order came now?
  const stopsAt = () => { const v = Math.hypot(s.targetVel.north, s.targetVel.east), k = v > 0.01 ? stopDistance(v) / v : 0; return { north: s.target.north + s.targetVel.north * k, east: s.target.east + s.targetVel.east * k }; };
  return { state: s, update, timeToGo, setSteadySpeed, setSteadyTurn, stopsAt, setMode, setGains, moveSetpoint, turnSetpoint, setSetpoint, setHeading, setVane, setMoveLimits, answerReturn, headIntoWeather, gains: () => ({ name: gainName, ...K }) };
}
