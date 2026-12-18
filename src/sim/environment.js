// =============================================================
// environment.js — wind, gusts, current and waves (Level 7). No 3D code.
//
// Every physics step it gives the forces the weather puts on the hull
// (X ahead, Y to starboard in kN, N turning moment in kN·m) and the
// ship's motion in the waves (heave, roll, pitch) for the 3D model.
//
// WIND   F = 0.5 x air density x coefficient x area x (relative wind)^2
//        Relative wind = true wind minus the ship's own speed.
//        The coefficient depends on the angle g the wind comes from:
//          ahead  X = -cx cos(g) x frontal area      (head wind pushes astern)
//          side   Y = -cy sin(g) x side area         (stbd wind pushes to port)
//          turn   N = -cn sin(2g) x side area x length   + Y x 6 m
//        (curve shapes from Fossen 2011; the "+ Y x 6 m" is because the
//        accommodation is forward, so a side wind pushes the bow more).
// GUSTS  slowly wandering random number (each gust lasts 5-20 s) that
//        scales the wind between -15 % and +30 %.
// CURRENT the water itself moves. The hull's water resistance is worked out
//        from the ship's speed THROUGH THE WATER (in physics.js), so a current
//        pushes the ship like a wind pushes a sail. This module gives the
//        water velocity; physics reports the resulting force.
// WAVES  1. a slow DRIFT force that grows with wave height squared:
//           F = (1/16) x water density x g x Hs^2 x length x coefficient
//        2. the wave surface: 5 wave trains added together (the same
//           formula the sea shader draws), and from it the ship's
//           heave, roll and pitch.
// =============================================================

import { CONFIG } from '../config.js';
import { DEG2RAD, RAD2DEG, knotsToMs, wrap360 } from '../utils/units.js';

export function createEnvironment() {
  const W = CONFIG.weather, WI = CONFIG.wind, WV = CONFIG.waves, SM = CONFIG.shipMotion;
  const L = CONFIG.vessel.length, B = CONFIG.vessel.beam;

  // ---------- Settings (changed by the weather panel / presets) ----------
  const s = { windKn: 0, windFromDeg: 0, gusts: true, currentKn: 0, currentToDeg: 0, waveHs: 0, waveFromDeg: 0 };

  // ---------- Gusts: random target that changes every 5-20 s, followed smoothly ----------
  let seed = 4242;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gust = { factor: 0, target: 0, timeLeft: 0, dir: 0, dirTarget: 0, tau: 8 };
  const slow = { value: 0, target: 0, timeLeft: 0 };       // slow wander of the wave drift

  function updateGust(dt) {
    gust.timeLeft -= dt;
    if (gust.timeLeft <= 0) {
      const life = WI.gustTimeMin + rand() * (WI.gustTimeMax - WI.gustTimeMin);
      gust.timeLeft = life;
      gust.tau = life / 3;                                 // rise / fall time
      // more often a moderate gust, sometimes a strong one, sometimes a lull
      const r = rand();
      gust.target = r < 0.2 ? WI.gustMin * rand() : WI.gustMax * Math.pow(rand(), 0.7);
      gust.dirTarget = (rand() * 2 - 1) * WI.gustDirectionDeg;
    }
    const k = 1 - Math.exp(-dt / gust.tau);                // first-order filter = smooth gust
    const tgt = s.gusts ? gust.target : 0;
    gust.factor += (tgt - gust.factor) * k;
    gust.dir += ((s.gusts ? gust.dirTarget : 0) - gust.dir) * k;

    slow.timeLeft -= dt;
    if (slow.timeLeft <= 0) { slow.timeLeft = 30 + rand() * 40; slow.target = (rand() * 2 - 1) * WV.driftSlowVary; }
    slow.value += (slow.target - slow.value) * (1 - Math.exp(-dt / 20));
  }

  // ---------- Wave trains (rebuilt when height or direction changes) ----------
  // Each: amplitude a (m), wave number k (rad/m), frequency w (rad/s), direction it TRAVELS (dx, dz world), phase
  let waves = [];
  let waveKey = '';
  function buildWaves() {
    const key = `${s.waveHs.toFixed(2)}|${s.waveFromDeg.toFixed(1)}`;
    if (key === waveKey) return;
    waveKey = key;
    waves = [];
    const n = WV.components;
    if (s.waveHs < 0.01) return;
    const Tp = WV.periodFactor * Math.sqrt(s.waveHs);
    // Significant height Hs = 4 x standard deviation; n equal trains share the energy
    const m0 = (s.waveHs / 4) ** 2;
    const a = Math.sqrt((2 * m0) / n);
    let ph = 7;
    const prand = () => (ph = (ph * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0 : i / (n - 1) - 0.5;                     // -0.5 .. 0.5
      const T = Tp * (1 + 0.35 * f * (i % 2 ? -1 : 1));               // periods spread around Tp
      const w = (2 * Math.PI) / T;
      const k = (w * w) / W.gravity;                                  // deep-water: k = w^2 / g
      const travelDeg = s.waveFromDeg + 180 + f * 2 * WV.spreadDeg;   // waves travel AWAY from where they come from
      const t = travelDeg * DEG2RAD;
      // world axes: x = East, z = -North
      waves.push({ a, k, w, dx: Math.sin(t), dz: -Math.cos(t), phase: prand() * Math.PI * 2 });
    }
  }

  // Sea surface height (m) at world point (x, z) and time t — same formula as the sea shader
  function elevation(x, z, t) {
    let h = 0;
    for (const c of waves) h += c.a * Math.cos(c.k * (c.dx * x + c.dz * z) - c.w * t + c.phase);
    return h;
  }

  // ---------- Ship motion: three spring-mass systems driven by the wave surface ----------
  const motion = { heave: 0, roll: 0, pitch: 0, dHeave: 0, dRoll: 0, dPitch: 0 };   // m, deg
  function springStep(key, dkey, target, period, zeta, dt) {
    const wn = (2 * Math.PI) / period;
    const acc = wn * wn * (target - motion[key]) - 2 * zeta * wn * motion[dkey];
    motion[dkey] += acc * dt;
    motion[key] += motion[dkey] * dt;
  }

  // World position of a point on the ship (forward f, starboard sb from midships)
  function shipPointXZ(ship, f, sb) {
    const h = ship.headingDeg * DEG2RAD;
    const north = ship.north + f * Math.cos(h) - sb * Math.sin(h);
    const east = ship.east + f * Math.sin(h) + sb * Math.cos(h);
    return [east, -north];
  }

  function updateMotion(dt, ship, t) {
    const at = (f, sb) => { const [x, z] = shipPointXZ(ship, f, sb); return elevation(x, z, t); };
    const bow = at(0.42 * L, 0), stern = at(-0.42 * L, 0);
    const port = at(0, -0.45 * B), stbd = at(0, 0.45 * B), mid = at(0, 0);
    const heaveT = (bow + stern + port + stbd + mid) / 5;
    const pitchT = Math.atan2(bow - stern, 0.84 * L) * RAD2DEG;        // + = bow up
    const rollT = Math.atan2(port - stbd, 0.9 * B) * RAD2DEG;          // + = starboard side down
    springStep('heave', 'dHeave', heaveT, SM.heavePeriod, SM.heaveDamping, dt);
    springStep('pitch', 'dPitch', pitchT, SM.pitchPeriod, SM.pitchDamping, dt);
    springStep('roll', 'dRoll', rollT, SM.rollPeriod, SM.rollDamping, dt);
    motion.roll = Math.max(-SM.maxRollDeg, Math.min(SM.maxRollDeg, motion.roll));
    motion.pitch = Math.max(-SM.maxPitchDeg, Math.min(SM.maxPitchDeg, motion.pitch));
  }

  // ---------- Forces ----------
  const out = {
    wind: { X: 0, Y: 0, N: 0 }, waves: { X: 0, Y: 0, N: 0 }, total: { X: 0, Y: 0, N: 0 },
    relWindKn: 0, relWindFromDeg: 0, windNowKn: 0,
  };

  // Angle g that something comes FROM, off the bow (deg, + to starboard)
  const offBow = (fromDeg, headingDeg) => wrap360(fromDeg - headingDeg) * DEG2RAD;

  function windForce(ship) {
    const U = knotsToMs(s.windKn * (1 + gust.factor));
    const from = (s.windFromDeg + gust.dir) * DEG2RAD;
    // True wind velocity (where the air MOVES), North / East
    const wn = -U * Math.cos(from), we = -U * Math.sin(from);
    // Ship velocity North / East
    const h = ship.headingDeg * DEG2RAD, c = Math.cos(h), sn = Math.sin(h);
    const sN = ship.u * c - ship.v * sn, sE = ship.u * sn + ship.v * c;
    // Relative wind (air past the ship), turned into ship axes
    const rn = wn - sN, re = we - sE;
    const ru = rn * c + re * sn, rv = -rn * sn + re * c;              // along / across the ship
    const V = Math.hypot(ru, rv);
    const g = Math.atan2(-rv, -ru);                                    // angle it comes FROM, off the bow
    const q = 0.5 * W.airDensity * V * V;                               // dynamic pressure, Pa
    const X = -WI.cx * Math.cos(g) * WI.frontalArea * q;
    const Y = -WI.cy * Math.sin(g) * WI.sideArea * q;
    const N = -WI.cn * Math.sin(2 * g) * WI.sideArea * L * q + Y * WI.accommodationLever;
    out.wind = { X: X / 1000, Y: Y / 1000, N: N / 1000 };
    out.windNowKn = U / knotsToMs(1);
    out.relWindKn = V / knotsToMs(1);
    out.relWindFromDeg = wrap360(g * RAD2DEG);
  }

  function waveForce(ship) {
    if (s.waveHs < 0.01) { out.waves = { X: 0, Y: 0, N: 0 }; return; }
    const g = offBow(s.waveFromDeg, ship.headingDeg);
    const base = (1 / 16) * W.waterDensity * W.gravity * s.waveHs * s.waveHs * (1 + slow.value);
    const X = -base * B * WV.driftSurge * Math.cos(g);
    const Y = -base * L * WV.driftSway * Math.sin(g);
    const N = -base * L * L * WV.driftYaw * Math.sin(2 * g);
    out.waves = { X: X / 1000, Y: Y / 1000, N: N / 1000 };
  }

  // Water velocity North / East (m/s) for physics: the current SETS TOWARDS currentToDeg
  function waterVelocity() {
    const U = knotsToMs(s.currentKn), d = s.currentToDeg * DEG2RAD;
    return { north: U * Math.cos(d), east: U * Math.sin(d) };
  }

  // One physics step
  function update(dt, ship, t) {
    api.time = t;
    buildWaves();
    updateGust(dt);
    windForce(ship);
    waveForce(ship);
    updateMotion(dt, ship, t);
    out.total = {
      X: out.wind.X + out.waves.X,
      Y: out.wind.Y + out.waves.Y,
      N: out.wind.N + out.waves.N,
    };
    return out.total;
  }

  function set(values) { Object.assign(s, values); }
  function applyPreset(name) { if (W.presets[name]) set(W.presets[name]); }
  applyPreset(W.start);

  const api = {
    settings: s, set, applyPreset, update, waterVelocity, elevation, motion, time: 0,
    waveTrains: () => waves, readout: () => out,
  };
  return api;
}
