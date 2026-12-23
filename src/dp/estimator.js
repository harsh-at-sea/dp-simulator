// =============================================================
// estimator.js — the ship model inside the DP computer (Kalman filter).
//
// Ten times a second it does two things:
//   PREDICT : "I know the ship's mass, the thrust I ordered and the wind
//              I measure. Where should the ship be 0.1 s later?"
//   CORRECT : compare with each new reading. Trust a steady reference
//              more than a jumpy one.
//
// It keeps 15 numbers in its head:
//   0-2   position north, east and heading (the SLOW movement)
//   3-5   speed ahead, speed to starboard, rate of turn
//   6-8   the unknown force: everything the model cannot explain, which
//         at sea is mostly current and wave drift. Consoles show it as
//         "DP current".
//   9-14  the wave movement: to-and-fro in time with the waves, for
//         north, east and heading.
//
// The last group is the WAVE FILTER, the heart of every real DP. The
// ship swings a metre or two with each wave and no thruster can stop it.
// Splitting that swing off lets the controller answer only the slow drift.
// Without it the thrusters would hammer up and down with every wave.
// =============================================================

import { CONFIG } from '../config.js';
import { angleDiff } from './geometry.js';
import { shipMasses } from '../sim/physics.js';
import { windForce } from '../sim/forces.js';
import { wrap360, knotsToMs, msToKnots, DEG2RAD, RAD2DEG } from '../utils/units.js';

const NX = 15;

export function createEstimator() {
  const E = CONFIG.estimator, P = CONFIG.physics, M = shipMasses();
  const x = new Float64Array(NX);
  let Pm = new Float64Array(NX * NX), Fm = new Float64Array(NX * NX), T1 = new Float64Array(NX * NX);
  let started = false, headingStarted = false, lastFix = -Infinity;
  const out = {
    north: 0, east: 0, headingDeg: 0, vN: 0, vE: 0, u: 0, v: 0, rDegS: 0, sigmaPos: 99, sigmaHeadingDeg: 99, valid: false, mode: 'STARTING', refsUsed: 0,
    speedKn: 0, drSeconds: 0, headingValid: false, bias: { X: 0, Y: 0, N: 0 }, wave: { north: 0, east: 0, headingDeg: 0 }, wavePeriod: 8, current: { speedKn: 0, toDeg: 0 },
  };

  // ---- The wave filter tunes itself: period and size of the waves from the MRU's heave
  const sea = { w: (2 * Math.PI) / 8, var: 0.01, mean: 0, last: 0, since: 0 };
  function listenToHeave(heave, dt) {
    sea.mean += (heave - sea.mean) * dt / 60;
    const y = heave - sea.mean; sea.var += (y * y - sea.var) * dt / 60; sea.since += dt;
    if (sea.last < 0 && y >= 0) { if (sea.since > 3 && sea.since < 18) sea.w += ((2 * Math.PI) / sea.since - sea.w) * 0.12; sea.since = 0; }
    sea.last = y;
  }

  function predict(dt, tau) {
    const h = x[2], c = Math.cos(h), s = Math.sin(h), [u, v, r] = [x[3], x[4], x[5]];
    const bX = x[6] * c + x[7] * s, bY = -x[6] * s + x[7] * c;                      // unknown force in ship axes
    const dX = (P.surgeLinear * u + P.surgeQuadratic * u * Math.abs(u)) / 1000, dY = (P.swayLinear * v + P.swayQuadratic * v * Math.abs(v)) / 1000, dN = (P.yawLinear * r + P.yawQuadratic * r * Math.abs(r)) / 1000;
    const kX = (P.surgeLinear + 2 * P.surgeQuadratic * Math.abs(u)) / 1000, kY = (P.swayLinear + 2 * P.swayQuadratic * Math.abs(v)) / 1000, kN = (P.yawLinear + 2 * P.yawQuadratic * Math.abs(r)) / 1000;
    const w = sea.w, z = E.waveDamping, F = Fm; F.fill(0); for (let i = 0; i < NX; i++) F[i * NX + i] = 1;
    const set = (i, j, val) => { F[i * NX + j] += val * dt; };
    set(0, 2, -u * s - v * c); set(0, 3, c); set(0, 4, -s); set(1, 2, u * c - v * s); set(1, 3, s); set(1, 4, c); set(2, 5, 1);
    set(3, 2, bY / M.Mx); set(3, 3, -kX / M.Mx); set(3, 6, c / M.Mx); set(3, 7, s / M.Mx);
    set(4, 2, -bX / M.My); set(4, 4, -kY / M.My); set(4, 6, -s / M.My); set(4, 7, c / M.My);
    set(5, 5, -kN / M.Mz); set(5, 8, 1 / M.Mz);
    for (let k = 9; k < 15; k += 2) { set(k, k + 1, 1); set(k + 1, k, -w * w); set(k + 1, k + 1, -2 * z * w); }

    x[0] += (u * c - v * s) * dt; x[1] += (u * s + v * c) * dt; x[2] += r * dt;
    x[3] += ((tau.X + bX - dX) / M.Mx) * dt; x[4] += ((tau.Y + bY - dY) / M.My) * dt; x[5] += ((tau.N + x[8] - dN) / M.Mz) * dt;
    for (let k = 9; k < 15; k += 2) { const a = x[k], b = x[k + 1]; x[k + 1] = b + (-w * w * a - 2 * z * w * b) * dt; x[k] = a + x[k + 1] * dt; }

    // P = F P F' + Q
    for (let i = 0; i < NX; i++) for (let j = 0; j < NX; j++) { let a = 0; for (let k = 0; k < NX; k++) { const f = F[i * NX + k]; if (f) a += f * Pm[k * NX + j]; } T1[i * NX + j] = a; }
    for (let i = 0; i < NX; i++) for (let j = 0; j <= i; j++) { let a = 0; for (let k = 0; k < NX; k++) { const f = F[j * NX + k]; if (f) a += T1[i * NX + k] * f; } Pm[i * NX + j] = Pm[j * NX + i] = a; }
    const q = (i, val) => { Pm[i * NX + i] += val * val * dt; };
    q(3, E.speedNoise); q(4, E.speedNoise); q(5, E.yawNoiseDeg * DEG2RAD); q(6, E.biasNoise[0]); q(7, E.biasNoise[1]); q(8, E.biasNoise[2]);
    // wave states: noise size chosen so that their spread equals the movement expected from the heave
    const size = Math.sqrt(sea.var) * 0.8 + 0.02, kw = size * Math.sqrt(4 * z * w);
    q(10, kw); q(12, kw); q(14, (size * kw / size) * 0.012);
  }

  // One reading y of state i plus wave state j (j = the "speed" half, which passes only movement near the wave period)
  function correct(i, j, innovation, variance) {
    const H = new Float64Array(NX), K = new Float64Array(NX); let S = variance;
    for (let a = 0; a < NX; a++) H[a] = Pm[a * NX + i] + Pm[a * NX + j];
    S += H[i] + H[j];
    for (let a = 0; a < NX; a++) { K[a] = H[a] / S; x[a] += K[a] * innovation; }
    for (let a = 0; a < NX; a++) for (let b = 0; b <= a; b++) { Pm[a * NX + b] -= K[a] * H[b]; Pm[b * NX + a] = Pm[a * NX + b]; }
  }

  // refs = accepted references [{north, east, variance, fresh}], heading = voted gyro or null,
  // thrust = what the thrusters report (kN), wind = voted relative wind, heave = MRU heave
  function update(dt, t, refs, heading, { thrust = { X: 0, Y: 0, N: 0 }, wind = { speedKn: 0, fromDeg: 0 }, heave = 0 } = {}) {
    listenToHeave(heave, dt);
    if (!started && refs.length && heading !== null) {
      const w = refs.reduce((s, r) => s + 1 / r.variance, 0);
      x.fill(0); x[0] = refs.reduce((s, r) => s + r.north / r.variance, 0) / w; x[1] = refs.reduce((s, r) => s + r.east / r.variance, 0) / w; x[2] = heading * DEG2RAD;
      Pm.fill(0); [2, 2, 1e-4, 0.1, 0.1, 1e-5, 2000, 2000, 1e6, 0.05, 0.05, 0.05, 0.05, 1e-6, 1e-6].forEach((v, i) => { Pm[i * NX + i] = v; });
      started = headingStarted = true;
    } else if (started) {
      const f = windForce(knotsToMs(wind.speedKn), wind.fromDeg * DEG2RAD);
      predict(dt, { X: thrust.X + f.X, Y: thrust.Y + f.Y, N: thrust.N + f.N });
      if (heading !== null) correct(2, 14, angleDiff(heading, wrap360((x[2] + x[14]) * RAD2DEG)) * DEG2RAD, (E.gyroNoiseDeg * DEG2RAD) ** 2);
      for (const r of refs) if (r.fresh) {                                        // each reading is used once
        correct(0, 10, r.north - x[0] - x[10], r.variance);
        correct(1, 12, r.east - x[1] - x[12], r.variance);
      }
      const lim = CONFIG.dpController.biasLimit; for (const [k, m] of [[6, lim.Y * 1.6], [7, lim.Y * 1.6], [8, lim.N * 1.6]]) x[k] = Math.max(-m, Math.min(m, x[k]));
    }
    if (refs.length) lastFix = t;

    const dr = t - lastFix, h = x[2], c = Math.cos(h), s = Math.sin(h);
    out.mode = !started ? 'STARTING' : refs.length ? 'REFERENCES' : dr <= E.deadReckoningSeconds ? 'DEAD RECKONING' : 'POSITION LOST';
    out.valid = started && dr <= E.deadReckoningSeconds; out.refsUsed = refs.length; out.drSeconds = refs.length ? 0 : Math.min(dr, 999);
    out.north = x[0]; out.east = x[1]; out.headingDeg = wrap360(h * RAD2DEG); out.u = x[3]; out.v = x[4]; out.rDegS = x[5] * RAD2DEG;
    out.vN = x[3] * c - x[4] * s; out.vE = x[3] * s + x[4] * c; out.speedKn = msToKnots(Math.hypot(x[3], x[4]));
    out.bias = { X: x[6] * c + x[7] * s, Y: -x[6] * s + x[7] * c, N: x[8] };
    out.wave = { north: x[10], east: x[12], headingDeg: x[14] * RAD2DEG }; out.wavePeriod = (2 * Math.PI) / sea.w; out.heaveSpread = Math.sqrt(sea.var);
    out.sigmaPos = Math.sqrt(Math.max(0, Pm[0], Pm[NX + 1])); out.sigmaHeadingDeg = Math.sqrt(Math.max(0, Pm[2 * NX + 2])) * RAD2DEG;
    out.headingValid = headingStarted && heading !== null;
    out.current = asCurrent(out.bias, h);
    return out;
  }

  // "DP current": which current would push the ship with this unknown force? (contains wave drift too, as on real consoles)
  function asCurrent(b, h) {
    const inv = (F, lin, quad) => { const f = Math.abs(F) * 1000; return Math.sign(F) * (-lin + Math.sqrt(lin * lin + 4 * quad * f)) / (2 * quad); };
    const u = inv(b.X, P.surgeLinear, P.surgeQuadratic), v = inv(b.Y, P.swayLinear, P.swayQuadratic);
    return { speedKn: msToKnots(Math.hypot(u, v)), toDeg: wrap360((h + Math.atan2(v, u)) * RAD2DEG) };
  }
  return { update, out };
}
