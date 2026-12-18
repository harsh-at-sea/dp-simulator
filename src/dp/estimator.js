// =============================================================
// estimator.js — Kalman filter (Level 8). Works only from the accepted
// position references and the voted heading.
//
// THE IDEA (plain words): keep a best guess of where the ship is AND how
// fast it is moving, plus a number for how sure we are (the variance P).
// Every 0.1 s:
//   1. PREDICT: move the guess forward with its own speed
//        position = position + speed x 0.1 s
//      and become a little LESS sure (the ship may have sped up or slowed
//      down without us knowing: "process noise").
//   2. CORRECT: for each accepted reference, compare what it says with the
//      guess. Move the guess part of the way towards it:
//        gain K = how unsure we are / (how unsure we are + how noisy the reference is)
//        guess  = guess + K x (reference - guess)
//      A very steady reference (small variance) gets a big K and pulls hard;
//      a jumpy one gets a small K. The speed is corrected too, because a
//      reference that is always "ahead" of the guess means we are faster
//      than we thought. After each correction we are MORE sure.
// This is done separately for North, East and heading (constant-velocity model).
//
// DEAD RECKONING: if every position reference drops out, only step 1 runs:
// the ship is assumed to carry on at its last speed. Uncertainty grows.
// After 30 s the position is declared LOST.
// =============================================================

import { CONFIG } from '../config.js';
import { angleDiff } from './geometry.js';
import { wrap360, msToKnots } from '../utils/units.js';

// One axis: state x = [position, speed], covariance P (2 x 2)
function axis(q) {
  return {
    x: [0, 0], P: [[100, 0], [0, 1]], q,
    predict(dt) {
      const [p, v] = this.x;
      this.x = [p + v * dt, v];
      const [[a, b], [c, d]] = this.P;
      // P = F P F^T + Q   with F = [[1, dt], [0, 1]] and white-acceleration Q
      const q = this.q * this.q;
      this.P = [
        [a + dt * (b + c) + dt * dt * d + q * dt ** 4 / 4, b + dt * d + q * dt ** 3 / 2],
        [c + dt * d + q * dt ** 3 / 2, d + q * dt * dt],
      ];
    },
    // measurement of the position with variance r; innovation y = measured - predicted
    correct(y, r) {
      const [[a, b], [c, d]] = this.P;
      const S = a + r;                       // how unsure the difference is
      const k0 = a / S, k1 = c / S;          // Kalman gains for position and speed
      this.x = [this.x[0] + k0 * y, this.x[1] + k1 * y];
      this.P = [[(1 - k0) * a, (1 - k0) * b], [c - k1 * a, d - k1 * b]];
    },
  };
}

export function createEstimator() {
  const E = CONFIG.estimator;
  const n = axis(E.accelNoise), e = axis(E.accelNoise), h = axis(E.yawAccelNoiseDeg);
  let started = false, headingStarted = false;
  let lastFix = -Infinity;                  // sim time of the last accepted position reference
  const out = {
    north: 0, east: 0, headingDeg: 0, vN: 0, vE: 0, u: 0, v: 0, rDegS: 0,
    sigmaPos: 99, sigmaHeadingDeg: 99, valid: false, mode: 'STARTING', refsUsed: 0,
    speedKn: 0, drSeconds: 0, headingValid: false,
  };

  // Called at 10 Hz. refs = accepted references [{north, east, variance}], heading = voted gyro (deg) or null
  function update(dt, t, refs, heading) {
    // Heading filter (heading is an angle: work with the wrapped difference)
    if (heading !== null) {
      if (!headingStarted) { h.x = [heading, 0]; h.P = [[0.1, 0], [0, 0.01]]; headingStarted = true; }
      else { h.predict(dt); h.correct(angleDiff(heading, h.x[0]), 0.1 * 0.1 / 3); h.x[0] = wrap360(h.x[0]); }
    } else if (headingStarted) h.predict(dt);

    // Position filters
    if (!started && refs.length) {
      const w = refs.reduce((s, r) => s + 1 / r.variance, 0);
      n.x = [refs.reduce((s, r) => s + r.north / r.variance, 0) / w, 0];
      e.x = [refs.reduce((s, r) => s + r.east / r.variance, 0) / w, 0];
      n.P = [[4, 0], [0, 0.25]]; e.P = [[4, 0], [0, 0.25]];
      started = true;
    } else if (started) {
      n.predict(dt); e.predict(dt);
      for (const r of refs) {                // one correction per NEW reading of each accepted reference
        if (!r.fresh) continue;              // (using the same reading twice would make the filter over-confident)
        n.correct(r.north - n.x[0], r.variance);
        e.correct(r.east - e.x[0], r.variance);
      }
    }
    if (refs.length) lastFix = t;

    // Results
    const dr = t - lastFix;
    out.mode = !started ? 'STARTING' : refs.length ? 'REFERENCES' : dr <= E.deadReckoningSeconds ? 'DEAD RECKONING' : 'POSITION LOST';
    out.valid = started && dr <= E.deadReckoningSeconds;
    out.refsUsed = refs.length;
    out.drSeconds = refs.length ? 0 : Math.min(dr, 999);
    out.north = n.x[0]; out.east = e.x[0];
    out.vN = n.x[1]; out.vE = e.x[1];
    out.headingDeg = wrap360(h.x[0]);
    out.rDegS = h.x[1];
    const hr = out.headingDeg * Math.PI / 180;
    out.u = out.vN * Math.cos(hr) + out.vE * Math.sin(hr);       // speed ahead (m/s)
    out.v = -out.vN * Math.sin(hr) + out.vE * Math.cos(hr);      // speed to starboard (m/s)
    out.speedKn = msToKnots(Math.hypot(out.vN, out.vE));
    out.sigmaPos = Math.sqrt(Math.max(n.P[0][0], e.P[0][0]));    // m, 1 sigma: how sure it is
    out.sigmaHeadingDeg = Math.sqrt(h.P[0][0]);
    out.headingValid = headingStarted && heading !== null;
    return out;
  }

  return { update, out };
}
