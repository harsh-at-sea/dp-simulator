// =============================================================
// sensors.js — the DP sensors as pieces of hardware (Level 8).
//
// This is the ONLY DP file that sees the true physics state. Each sensor
// turns the truth into a READING the way the real device would:
// with noise, small offsets, its own update rate and its own limits.
// Everything after this (voting, references, Kalman filter, and the DP
// controller in Level 9) works only from these readings.
//
//   DGPS 1, 2   antenna position (North, East): 1 Hz, noise + slow wander
//   Fanbeam     range + bearing (relative to the bow) to the reflector on the platform
//   Taut wire   wire offset from the clump weight on the seabed (from the wire angle)
//   Gyro 1-3    heading, each with its own small offset
//   Wind 1, 2   relative wind speed and direction off the bow, at the mast top
//   MRU 1, 2    roll and pitch
//
// Each sensor also has a TEST FAULT (set from the sensor panel):
//   ok / frozen (repeats the last value) / jump (sudden offset) / drift (offset grows) / off (no data)
//   / zero (wind sensor reads 0 kn, Level 11)
// Level 11 builds proper failure scenarios on top of this.
// =============================================================

import { CONFIG } from '../config.js';
import { leverToNE, gauss } from './geometry.js';
import { wrap360 } from '../utils/units.js';

const SM = CONFIG.sensorModel;
const SEN = CONFIG.sensors;

function makeSensor(name, label, kind, rateHz) {
  return {
    name, label, kind, period: 1 / rateHz, timer: Math.random() / rateHz,
    fault: 'ok', faultTime: 0,            // test fault and how long it has been on
    reading: null,                         // latest reading (object) or null = no data
    time: 0,                               // when the latest reading was taken (s)
    fresh: false,                          // true for one DP cycle after a new reading
  };
}

export function createSensors(tautWireHeadLever) {
  const list = [
    makeSensor('dgps1', 'DGPS 1', 'position', SM.dgps.rateHz),
    makeSensor('dgps2', 'DGPS 2', 'position', SM.dgps.rateHz),
    makeSensor('fanbeam', 'Fanbeam', 'position', SM.fanbeam.rateHz),
    makeSensor('tautwire', 'Taut wire', 'position', SM.tautWire.rateHz),
    makeSensor('gyro1', 'Gyro 1', 'gyro', SM.gyro.rateHz),
    makeSensor('gyro2', 'Gyro 2', 'gyro', SM.gyro.rateHz),
    makeSensor('gyro3', 'Gyro 3', 'gyro', SM.gyro.rateHz),
    makeSensor('anemo1', 'Wind 1', 'wind', SM.wind.rateHz),
    makeSensor('anemo2', 'Wind 2', 'wind', SM.wind.rateHz),
    makeSensor('mru1', 'MRU 1', 'mru', SM.mru.rateHz),
    makeSensor('mru2', 'MRU 2', 'mru', SM.mru.rateHz),
  ];
  const byName = Object.fromEntries(list.map((s) => [s.name, s]));

  // Slow DGPS wander (Gauss-Markov: a random value that drifts back towards zero)
  const wander = { dgps1: { n: 0, e: 0 }, dgps2: { n: 0, e: 0 } };

  // Fanbeam reflector on the platform (fixed, North / East)
  const P = CONFIG.platform, FT = CONFIG.fanbeamTarget;
  const reflector = { north: P.north + FT.northOffset, east: P.east + FT.eastOffset };

  // Taut wire: where the clump weight landed on the seabed (true position), set when it lands
  const tautWire = { anchor: null, lever: tautWireHeadLever };

  // True position (North / East) of a point on the ship
  function trueNE(truth, lever) {
    const o = leverToNE(lever, truth.ship.headingDeg, truth.motion.roll, truth.motion.pitch);
    return { north: truth.ship.north + o.north, east: truth.ship.east + o.east };
  }

  // ---------- What each sensor measures (perfect value + its own errors) ----------
  const measure = {
    dgps(s, truth) {
      const a = trueNE(truth, SEN[s.name]);
      const w = wander[s.name];
      const k = Math.exp(-s.period / SM.dgps.wanderTime);
      const kick = SM.dgps.wander * Math.sqrt(1 - k * k);
      w.n = w.n * k + kick * gauss();
      w.e = w.e * k + kick * gauss();
      return { north: a.north + w.n + SM.dgps.noise * gauss(), east: a.east + w.e + SM.dgps.noise * gauss() };
    },
    fanbeam(s, truth) {
      const u = trueNE(truth, SEN.fanbeam);
      const dn = reflector.north - u.north, de = reflector.east - u.east;
      const range = Math.hypot(dn, de);
      if (range > SM.fanbeam.maxRange) return null;                         // out of range: no reading
      const trueBearing = Math.atan2(de, dn) * 180 / Math.PI;
      return {
        range: range + SM.fanbeam.rangeNoise * gauss(),
        relBearingDeg: wrap360(trueBearing - truth.ship.headingDeg + SM.fanbeam.bearingNoiseDeg * gauss()),
      };
    },
    tautwire(s, truth) {
      if (!truth.tautWire.deployed) { tautWire.anchor = null; return null; } // weight not on the seabed
      const head = trueNE(truth, tautWire.lever);
      if (!tautWire.anchor) tautWire.anchor = { ...head };                   // it just landed, straight below the head
      const off = { north: head.north - tautWire.anchor.north, east: head.east - tautWire.anchor.east };
      // the sensor head measures the wire angle; offset = depth x tan(angle) (noise 0.3 m)
      return { offN: off.north + SM.tautWire.noise * gauss(), offE: off.east + SM.tautWire.noise * gauss() };
    },
    gyro(s, truth) {
      const i = Number(s.name.slice(-1)) - 1;
      return { headingDeg: wrap360(truth.ship.headingDeg + SM.gyro.offsetsDeg[i] + SM.gyro.noiseDeg * gauss()) };
    },
    wind(s, truth) {
      const i = Number(s.name.slice(-1)) - 1;
      return {
        speedKn: Math.max(0, truth.relWindKn + SM.wind.speedNoiseKn * gauss()),
        fromDeg: wrap360(truth.relWindFromDeg + SM.wind.offsetsDeg[i] + SM.wind.dirNoiseDeg * gauss()),   // off the bow
      };
    },
    mru(s, truth) {
      const i = Number(s.name.slice(-1)) - 1;
      return {
        rollDeg: truth.motion.roll + SM.mru.offsetsDeg[i] + SM.mru.noiseDeg * gauss(),
        pitchDeg: truth.motion.pitch + SM.mru.offsetsDeg[i] + SM.mru.noiseDeg * gauss(),
      };
    },
  };
  const how = (s) => (s.name.startsWith('dgps') ? 'dgps' : s.kind === 'position' ? s.name : s.kind);

  // ---------- Test faults ----------
  function applyFault(s, value, dt) {
    if (s.fault === 'ok' || value === null) return value;
    if (s.fault === 'off') return null;
    if (s.fault === 'frozen') return s.reading ?? value;
    if (s.fault === 'zero') return 'speedKn' in value ? { ...value, speedKn: 0 } : value;   // dead wind sensor (Level 11 drill)
    const t = s.faultTime;
    const size = s.fault === 'jump' ? 1 : t * SM.faultDriftPerS;          // jump = full size at once, drift grows
    const v = { ...value };
    if ('north' in v) { const d = s.fault === 'jump' ? SM.faultJumpM : size; v.north += d; }
    if ('range' in v) v.range += s.fault === 'jump' ? SM.faultJumpM : size;
    if ('offN' in v) v.offN += s.fault === 'jump' ? SM.faultJumpM : size;
    if ('headingDeg' in v) v.headingDeg = wrap360(v.headingDeg + (s.fault === 'jump' ? SM.faultJumpDeg : size));
    if ('fromDeg' in v) v.fromDeg = wrap360(v.fromDeg + (s.fault === 'jump' ? SM.faultJumpDeg * 8 : size * 4));   // wind: 40 deg
    if ('rollDeg' in v) v.rollDeg += s.fault === 'jump' ? SM.faultJumpDeg : size;
    return v;
  }

  // ---------- Every physics step: take readings when each sensor is due ----------
  // truth = { ship, motion: {roll, pitch}, relWindKn, relWindFromDeg, tautWire: {deployed} }, t = sim time
  function update(dt, truth, t) {
    for (const s of list) {
      s.fresh = false;
      if (s.fault !== 'ok') s.faultTime += dt;
      s.timer -= dt;
      if (s.timer > 0) continue;
      s.timer += s.period;
      const raw = measure[how(s)](s, truth);
      const value = applyFault(s, raw, dt);
      s.reading = value;
      s.time = t;
      s.fresh = true;
    }
  }

  function setFault(name, fault) {
    const s = byName[name];
    if (!s) return;
    s.fault = fault;
    s.faultTime = 0;
  }

  // Forget the last readings (the ship was put back at the start: old readings would look like a huge jump).
  // Added 19 Dec 2026 with the screen redesign's Reset button.
  function clearReadings() {
    for (const s of list) { s.reading = null; s.time = 0; s.fresh = false; s.timer = 0; }
  }

  return { list, byName, update, setFault, clearReadings, reflector, tautWire };
}
