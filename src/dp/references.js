// =============================================================
// references.js — position reference systems (Level 8).
// Works only from sensor READINGS (plus the voted heading and MRU).
//
// 1. CONVERT each reading to "where is the ship's centre (midships on
//    the waterline)?" in North / East metres:
//      DGPS      antenna position  - lever arm turned by heading, roll, pitch
//      Fanbeam   reflector position - range in the direction (heading + bearing)
//                                   - lever arm of the Fanbeam unit
//      CyScan    the same as the Fanbeam, with its own prism target
//      HPR       transponder position (known) - the measured vector from the
//                transducer to the transponder, turned from ship axes to
//                North / East / Down with heading, roll and pitch
//                - lever arm of the transducer
//    (Taut wire removed 21 Dec 2026: replaced by CyScan and HPR.)
//    Without the MRU (roll/pitch) a mast-top antenna swings metres sideways
//    as the ship rolls; with it, that swing is taken out.
// 2. CHECK each one:
//      NO DATA      nothing received (or out of range)
//      FROZEN       exactly the same value for 4 s
//      JUMP         moved more than 4 m further than the ship could have
//      MEDIAN       with 3 or more references: more than 4 m from the median
//                   of all of them (the odd one out is rejected)
//      DISAGREES    with 2 or fewer: more than 6 m from the Kalman estimate
// 3. WEIGHT: each accepted reference gets weight = 1 / its variance (how much
//    it jitters around the OTHER accepted references). A steady laser gets more
//    say than a jumpy DGPS. Weights are shown as % of the total.
//    (Fixed 19 Dec 2026: the jitter used to be measured against the Kalman
//    estimate. After a drive-off the estimate lagged far behind, every reference
//    then looked "jumpy", got almost no weight, and the estimate never caught
//    up — the DP chased a wrong position. Comparing references with each other
//    cannot be fooled by a wrong estimate.)
// =============================================================

import { CONFIG } from '../config.js';
import { leverToNE, bodyToNED } from './geometry.js';
import { DEG2RAD } from '../utils/units.js';

const R = CONFIG.references;
const SM = CONFIG.sensorModel;
const SEN = CONFIG.sensors;

// Nominal accuracy of each reference (m, 1 sigma): the starting point for its weight
const NOMINAL = {
  dgps1: Math.hypot(SM.dgps.noise, SM.dgps.wander),
  dgps2: Math.hypot(SM.dgps.noise, SM.dgps.wander),
  fanbeam: Math.max(0.25, SM.fanbeam.rangeNoise),
  cyscan: Math.max(0.15, SM.cyscan.rangeNoise),
  hpr: Math.max(SM.hpr.minNoise, SM.hpr.noiseFraction * CONFIG.environment.waterDepth) * 1.5,
};

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function createReferences(sensors) {
  const names = ['dgps1', 'dgps2', 'fanbeam', 'cyscan', 'hpr'];
  const refs = Object.fromEntries(names.map((n) => [n, {
    name: n, label: sensors.byName[n].label,
    lastTime: -1, pos: null, fresh: false,
    status: 'NO DATA', accepted: false, weight: 0, enabled: true,   // enabled: operator can switch a reference off
    variance: NOMINAL[n] ** 2, frozenKey: '', frozenSince: 0, jumpUntil: -1,
  }]));

  // Position of the ship's centre from one reading. heading/roll/pitch = voted values.
  function convert(name, rd, heading, roll, pitch, estimate) {
    const roll0 = roll, pitch0 = pitch;
    const lever = (l) => leverToNE(l, heading, R.useMruCorrection ? roll : 0, R.useMruCorrection ? pitch : 0);
    if (name.startsWith('dgps')) {
      const o = lever(SEN[name]);
      return { north: rd.north - o.north, east: rd.east - o.east };
    }
    if (name === 'fanbeam' || name === 'cyscan') {
      const target = name === 'fanbeam' ? sensors.reflector : sensors.cyscanTarget;
      const b = (heading + rd.relBearingDeg) * DEG2RAD;                 // true bearing to the target
      const u = { north: target.north - rd.range * Math.cos(b), east: target.east - rd.range * Math.sin(b) };
      const o = lever(SEN[name]);
      return { north: u.north - o.north, east: u.east - o.east };
    }
    if (name === 'hpr') {
      // The vector was measured in ship axes: turn it to North / East with heading, roll, pitch.
      // Without the MRU, 1 degree of roll at 100 m depth = 1.7 m error.
      const roll = R.useMruCorrection ? roll0 : 0, pitch = R.useMruCorrection ? pitch0 : 0;
      const v = bodyToNED({ x: rd.bx, y: rd.by, z: rd.bz }, heading, roll, pitch);
      const tr = sensors.transponder;
      const o = lever(SEN.hpr);
      return { north: tr.north - v.north - o.north, east: tr.east - v.east - o.east };
    }
    return null;
  }

  // Called by the DP at 10 Hz. voted = voting output; estimate = Kalman { north, east, vN, vE, valid } or null
  function update(t, voted, estimate) {
    const heading = voted.heading.value;
    const candidates = [];

    for (const n of names) {
      const r = refs[n], s = sensors.byName[n];
      r.accepted = false;
      r.fresh = false;
      if (!r.enabled) { r.status = 'DISABLED'; r.pos = null; r.lastTime = -1; continue; }   // switched off by the DPO
      if (!s.reading || heading === null) { r.status = 'NO DATA'; r.pos = null; continue; }

      // Frozen: identical reading for too long
      const key = JSON.stringify(s.reading);
      if (key !== r.frozenKey) { r.frozenKey = key; r.frozenSince = t; }
      if (t - r.frozenSince > R.frozenSeconds) { r.status = 'FROZEN'; continue; }

      // New reading? Convert it
      if (s.time !== r.lastTime) {
        const pos = convert(n, s.reading, heading, voted.mru.rollDeg, voted.mru.pitchDeg, estimate);
        if (!pos) { r.status = 'WAITING'; continue; }
        // Jump: moved much more than the estimated ship speed allows
        if (r.pos) {
          const dt = s.time - r.lastTime;
          const eN = estimate ? estimate.vN * dt : 0, eE = estimate ? estimate.vE * dt : 0;
          const jump = Math.hypot(pos.north - r.pos.north - eN, pos.east - r.pos.east - eE);
          if (jump > R.jumpLimit) r.jumpUntil = t + R.jumpHoldSeconds;
        }
        r.pos = pos;
        r.lastTime = s.time;
        r.fresh = true;                      // a NEW reading this cycle (the Kalman filter may use it once)
      }
      if (t < r.jumpUntil) { r.status = 'JUMP'; continue; }
      if (t - r.lastTime > 3) { r.status = 'OLD DATA'; continue; }
      candidates.push(r);
    }

    // Odd-one-out tests
    if (candidates.length >= 3) {
      const mN = median(candidates.map((r) => r.pos.north)), mE = median(candidates.map((r) => r.pos.east));
      for (const r of candidates) r.status = Math.hypot(r.pos.north - mN, r.pos.east - mE) > R.medianLimit ? 'MEDIAN' : 'OK';
    } else if (estimate && estimate.valid) {
      const far = candidates.map((r) => Math.hypot(r.pos.north - estimate.north, r.pos.east - estimate.east) > R.innovationLimit);
      const allFar = far.length > 0 && far.every(Boolean);
      // if every reference disagrees with the estimate, it is more likely the estimate that is off: keep them
      candidates.forEach((r, i) => { r.status = far[i] && !allFar ? 'DISAGREES' : 'OK'; });
    } else {
      for (const r of candidates) r.status = 'OK';
    }

    showTests(t, heading, estimate, candidates);

    // Weights from each reference's jitter around the average of the OTHER accepted references
    const accepted = candidates.filter((r) => r.status === 'OK');
    for (const r of accepted) {
      r.accepted = true;
      const others = accepted.filter((o) => o !== r);
      let target = NOMINAL[r.name] ** 2;                 // alone: drift back to its normal accuracy
      if (others.length) {
        const oN = others.reduce((s, o) => s + o.pos.north, 0) / others.length;
        const oE = others.reduce((s, o) => s + o.pos.east, 0) / others.length;
        const e2 = (r.pos.north - oN) ** 2 + (r.pos.east - oE) ** 2;
        target = Math.max(target, e2 / 2);
      }
      r.variance = 0.98 * r.variance + 0.02 * target;   // slow running average
    }
    const total = accepted.reduce((s, r) => s + 1 / r.variance, 0);
    for (const r of Object.values(refs)) r.weight = r.accepted ? (1 / r.variance) / total : 0;

    return accepted.map((r) => ({ name: r.name, north: r.pos.north, east: r.pos.east, variance: r.variance, fresh: r.fresh }));
  }

  // The same tests as above, written down one by one, so the operator (and a judge) can see WHY a
  // reference is used or not. 'ok', 'bad', or 'idle' when the test is not needed now.
  function showTests(t, heading, estimate, candidates) {
    const enough = candidates.length >= 3, mN = enough ? median(candidates.map((r) => r.pos.north)) : 0, mE = enough ? median(candidates.map((r) => r.pos.east)) : 0;
    for (const r of Object.values(refs)) {
      const live = r.enabled && !!sensors.byName[r.name].reading && heading !== null, seen = live && !!r.pos, T = (state, value, limit) => ({ state, value, limit });
      const still = t - r.frozenSince, age = t - r.lastTime, mid = seen && enough ? Math.hypot(r.pos.north - mN, r.pos.east - mE) : null, pre = seen && estimate?.valid ? Math.hypot(r.pos.north - estimate.north, r.pos.east - estimate.east) : null;
      r.tests = {
        data: T(!r.enabled ? 'idle' : live && age <= 3 ? 'ok' : 'bad', live ? age : null, 3),
        frozen: T(!live ? 'idle' : still > R.frozenSeconds ? 'bad' : 'ok', live ? still : null, R.frozenSeconds),
        jump: T(!live ? 'idle' : t < r.jumpUntil ? 'bad' : 'ok', null, R.jumpLimit),
        middle: T(mid === null ? 'idle' : mid > R.medianLimit ? 'bad' : 'ok', mid, R.medianLimit),
        model: T(pre === null || enough ? 'idle' : pre > R.innovationLimit ? 'bad' : 'ok', pre, R.innovationLimit),
      };
    }
  }

  function setEnabled(name, on) { if (refs[name]) refs[name].enabled = on; }

  return { update, refs, setEnabled, list: () => names.map((n) => refs[n]) };
}
