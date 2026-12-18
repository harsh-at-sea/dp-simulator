// =============================================================
// thrusterModel.js — the thrusters as machines (Level 6). No 3D code.
//
// One object per thruster. Each has:
//   position (x forward, y starboard of midships, m), type (tunnel / azimuth),
//   maximum thrust (kN), switchboard (bus A / B), available or failed,
//   COMMANDED thrust and angle (what allocation asks for) and
//   ACTUAL thrust and angle (what the machine has reached so far).
//
// Real thrusters cannot jump: every 0.02 s step the actual values move
// towards the commanded ones, no faster than
//   thrust: 0 -> 100 % in about 5 s   (20 % per second)
//   angle : 10 degrees per second    (azimuths only, the short way round,
//                                     but never through the forbidden zone)
// While an azimuth is still turning, its thrust is multiplied by
// cos(angle error), so it does not push hard in the wrong direction.
//
// FORCE FROM ONE THRUSTER (ship axes, thrust T at angle a, position x, y):
//   surge  Fx = T cos(a)          sway Fy = T sin(a)
//   yaw    N  = x * Fy - y * Fx   (a sideways push at the bow turns the bow,
//                                  a fore-aft push off the centreline turns it too)
// Tunnels only push sideways: Fx = 0, Fy = T (+ = to starboard).
//
// Level 11 adds failures (set by power.js and failures.js):
//   available = false  tripped or its bus is dead: spins down fast (50 %/s)
//   powerLimit         share of max thrust the bus can power (1 = full)
//   stuck              drive-off: runs at full thrust at a fixed angle, whatever
//                      allocation commands (the DP does not know; it sees only
//                      that the thruster is not following its command)
// =============================================================

import { CONFIG } from '../config.js';
import { DEG2RAD, wrap360, wrap180 } from '../utils/units.js';

// Forbidden zone of each stern azimuth: thrust pointing AWAY from the other pod
// would blow its wash straight into it. Centre = bearing to the other pod + 180 deg.
function forbiddenCentres(list) {
  const az = list.filter((t) => t.type === 'azimuth');
  for (const t of az) {
    const other = az.find((o) => o !== t);
    if (!other) continue;
    const bearing = Math.atan2(other.y - t.y, other.x - t.x) / DEG2RAD;   // deg, clockwise from the bow
    t.forbiddenCentre = wrap360(bearing + 180);
  }
}

export function createThrusterModel() {
  const TM = CONFIG.thrusterModel;
  const half = CONFIG.allocation.forbiddenZoneHalfDeg;

  const list = Object.entries(CONFIG.thrusters).map(([name, c]) => ({
    name, label: c.label, type: c.type, x: c.x, y: c.y,
    maxThrust: c.maxThrust, bus: c.bus,
    available: true,               // false = tripped or no power (set by power.js)
    tripped: false,                // tripped by a drill or the operator
    stuck: null,                   // drive-off drill: { angle } = stuck at full thrust at this angle
    powerLimit: 1,                 // share of max thrust its bus can supply (power.js)
    status: 'OK',                  // OK / TRIPPED / NO POWER / LIMITED (for the console)
    cmdThrust: 0, cmdAngle: 0,     // kN (tunnel: signed, + = to starboard), deg
    thrust: 0, angle: 0,           // ACTUAL
    forbiddenCentre: null,
  }));
  forbiddenCentres(list);
  const byName = Object.fromEntries(list.map((t) => [t.name, t]));

  // Is angle a (deg) inside this azimuth's forbidden zone?
  const inZone = (t, a) => t.forbiddenCentre !== null && Math.abs(wrap180(a - t.forbiddenCentre)) < half;

  // Which way to turn from the actual angle to the target: the short way, unless
  // that passes through the forbidden zone, then the long way round.
  function turnDirection(t, target) {
    const diff = wrap180(target - t.angle);
    if (t.forbiddenCentre === null || Math.abs(diff) < 1e-6) return diff;
    const toZone = wrap180(t.forbiddenCentre - t.angle);
    const crosses = Math.sign(toZone) === Math.sign(diff) && Math.abs(toZone) < Math.abs(diff);
    return crosses ? diff - Math.sign(diff) * 360 : diff;
  }

  // One physics step: actual values chase the commands
  function update(dt) {
    const maxThrustStep = (TM.thrustRampPercentPerS / 100) * dt;   // fraction of max per step
    const tripStep = (CONFIG.failures.tripStopPercentPerS / 100) * dt;
    const maxTurn = TM.slewRateDegPerS * dt;
    for (const t of list) {
      const cap = t.maxThrust * t.powerLimit;                       // most thrust the bus can power now
      if (t.stuck && t.available) {
        // Drive-off: control lost, full thrust at a fixed angle
        t.angle = t.stuck.angle;
        const step = maxThrustStep * t.maxThrust;
        t.thrust += Math.max(-step, Math.min(step, cap - t.thrust));
        continue;
      }
      let target = t.available ? Math.max(-cap, Math.min(cap, t.cmdThrust)) : 0;
      if (t.type === 'azimuth') {
        // Turn towards the commanded angle
        const go = turnDirection(t, t.cmdAngle);
        t.angle = wrap360(t.angle + Math.max(-maxTurn, Math.min(maxTurn, go)));
        // Ease off while still turning (and inside the forbidden zone)
        if (TM.reduceThrustWhileTurning) target *= Math.max(0, Math.cos(wrap180(t.cmdAngle - t.angle) * DEG2RAD));
        if (inZone(t, t.angle)) target *= 0.3;
      }
      // Ramp the thrust (falls fast when tripped, unpowered or above what the bus can give)
      const fast = !t.available || Math.abs(t.thrust) > cap;
      const step = (fast ? tripStep : maxThrustStep) * t.maxThrust;
      t.thrust += Math.max(-step, Math.min(step, target - t.thrust));
    }
  }

  // Total force from all thrusters: X, Y in kN and N in kN·m (ready for physics.applyForces)
  function forces() {
    let X = 0, Y = 0, N = 0;
    for (const t of list) {
      let fx, fy;
      if (t.type === 'tunnel') { fx = 0; fy = t.thrust; }
      else { fx = t.thrust * Math.cos(t.angle * DEG2RAD); fy = t.thrust * Math.sin(t.angle * DEG2RAD); }
      X += fx; Y += fy; N += t.x * fy - t.y * fx;
    }
    return { X, Y, N };
  }

  // For the 3D model: % rpm from thrust. Propeller thrust grows with rpm squared,
  // so rpm % = sqrt(thrust %), keeping the sign (tunnels run both ways).
  function visualFor(t) {
    const f = t.thrust / t.maxThrust;
    return { rpmPercent: Math.sign(f) * Math.sqrt(Math.abs(f)) * 100, angleDeg: t.angle };
  }

  return { list, byName, update, forces, visualFor, inZone };
}
