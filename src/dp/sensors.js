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
//   CyScan      range + bearing to its prism target on the platform (a second laser)
//   HPR         sound: where the seabed transponder is, seen from the transducer under the hull
//               (in SHIP axes, so it tilts with roll and pitch: the MRU is needed to correct it)
//   (The taut wire was removed on 21 Dec 2026: CyScan and HPR took its place.)
//   Gyro 1-3    heading, each with its own small offset
//   Wind 1-3    relative wind speed and direction off the bow, at the mast top
//   MRU 1-3     roll, pitch and heave
//
// Each sensor also has a TEST FAULT (set from the sensor panel):
//   ok / frozen (repeats the last value) / jump (sudden offset) / drift (offset grows) / off (no data)
//   / zero (wind sensor reads 0 kn, Level 11)
// Level 11 builds proper failure scenarios on top of this.
// =============================================================

import { CONFIG } from '../config.js';
import { leverToNE, nedToBody, gauss } from './geometry.js';
import { wrap360 } from '../utils/units.js';

const SM = CONFIG.sensorModel;
const SKIP = Symbol('no new reading');   // a lost laser pulse / sound ping: keep the last reading, no fresh data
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

export function createSensors() {
  const list = [
    makeSensor('dgps1', 'DGPS 1', 'position', SM.dgps.rateHz),
    makeSensor('dgps2', 'DGPS 2', 'position', SM.dgps.rateHz),
    makeSensor('fanbeam', 'Fanbeam', 'position', SM.fanbeam.rateHz),
    makeSensor('cyscan', 'CyScan', 'position', SM.cyscan.rateHz),
    makeSensor('hpr', 'HPR', 'position', SM.hpr.rateHz),
    makeSensor('gyro1', 'Gyro 1', 'gyro', SM.gyro.rateHz),
    makeSensor('gyro2', 'Gyro 2', 'gyro', SM.gyro.rateHz),
    makeSensor('gyro3', 'Gyro 3', 'gyro', SM.gyro.rateHz),
    makeSensor('anemo1', 'Wind 1', 'wind', SM.wind.rateHz),
    makeSensor('anemo2', 'Wind 2', 'wind', SM.wind.rateHz),
    makeSensor('anemo3', 'Wind 3', 'wind', SM.wind.rateHz),
    makeSensor('mru1', 'MRU 1', 'mru', SM.mru.rateHz),
    makeSensor('mru2', 'MRU 2', 'mru', SM.mru.rateHz),
    makeSensor('mru3', 'MRU 3', 'mru', SM.mru.rateHz),
  ];
  const byName = Object.fromEntries(list.map((s) => [s.name, s]));

  // Slow DGPS wander (Gauss-Markov: a random value that drifts back towards zero)
  const wander = { dgps1: { n: 0, e: 0 }, dgps2: { n: 0, e: 0 } };

  // Fanbeam reflector on the platform (fixed, North / East)
  const P = CONFIG.platform, FT = CONFIG.fanbeamTarget;
  const reflector = { north: P.north + FT.northOffset, east: P.east + FT.eastOffset };

  // CyScan prism target on the platform, and the HPR transponder on the seabed (fixed, known positions)
  const CT = CONFIG.cyscanTarget, HT = CONFIG.hprTransponder;
  const cyscanTarget = { north: P.north + CT.northOffset, east: P.east + CT.eastOffset };
  const transponder = { north: HT.north, east: HT.east, depth: CONFIG.environment.waterDepth };

  // Lasers in bad weather (rain, spray, fog): more noise, and some readings are lost
  const LW = SM.laserWeather;
  function laser(truth, lever, target, M) {
    const hs = truth.hs || 0;
    const lost = Math.min(LW.maxDropout, Math.max(0, (hs - LW.dropoutFromHs) * LW.dropoutPerHs));
    if (Math.random() < lost) return SKIP;                                  // this pulse was lost (no new reading)
    const k = 1 + LW.noisePerHs * hs;
    const u = trueNE(truth, lever);
    const dn = target.north - u.north, de = target.east - u.east;
    const range = Math.hypot(dn, de);
    if (range > M.maxRange) return null;                                   // out of range: no reading
    const trueBearing = Math.atan2(de, dn) * 180 / Math.PI;
    return {
      range: range + k * M.rangeNoise * gauss(),
      relBearingDeg: wrap360(trueBearing - truth.ship.headingDeg + k * M.bearingNoiseDeg * gauss()),
    };
  }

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
    fanbeam(s, truth) { return laser(truth, SEN.fanbeam, reflector, SM.fanbeam); },
    cyscan(s, truth) { return laser(truth, SEN.cyscan, cyscanTarget, SM.cyscan); },
    hpr(s, truth) {
      // Noise and lost pings: thruster noise and air bubbles (big waves) drown the sound
      const H = SM.hpr, load = truth.thrustLoad || 0, hs = truth.hs || 0;
      if (Math.random() < H.dropoutAtFullThrust * load + H.dropoutPerHsAbove3 * Math.max(0, hs - 3)) return SKIP;   // ping lost
      const u = trueNE(truth, SEN.hpr);
      const dn = transponder.north - u.north, de = transponder.east - u.east;
      const dd = transponder.depth - (SEN.hpr.z - (truth.motion.heave || 0));     // depth below the transducer
      // The transducer is bolted to the hull: it sees the transponder in SHIP axes (tilted by roll and pitch)
      const b = nedToBody(dn, de, dd, truth.ship.headingDeg, truth.motion.roll, truth.motion.pitch);
      const slant = Math.hypot(dn, de, dd);
      const sigma = Math.max(H.minNoise, H.noiseFraction * slant) * (1 + H.thrustNoise * load + H.seaNoise * hs);
      return { bx: b.x + sigma * gauss(), by: b.y + sigma * gauss(), bz: b.z + 0.5 * sigma * gauss() };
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
        heave: truth.motion.heave + 0.03 * gauss(),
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
    if ('bx' in v) v.bx += s.fault === 'jump' ? SM.faultJumpM : size;
    if ('headingDeg' in v) v.headingDeg = wrap360(v.headingDeg + (s.fault === 'jump' ? SM.faultJumpDeg : size));
    if ('fromDeg' in v) v.fromDeg = wrap360(v.fromDeg + (s.fault === 'jump' ? SM.faultJumpDeg * 8 : size * 4));   // wind: 40 deg
    if ('rollDeg' in v) v.rollDeg += s.fault === 'jump' ? SM.faultJumpDeg : size;
    return v;
  }

  // ---------- Every physics step: take readings when each sensor is due ----------
  // truth = { ship, motion: {roll, pitch, heave}, relWindKn, relWindFromDeg, hs (wave height, m), thrustLoad (0..1) }, t = sim time
  function update(dt, truth, t) {
    for (const s of list) {
      s.fresh = false;
      if (s.fault !== 'ok') s.faultTime += dt;
      s.timer -= dt;
      if (s.timer > 0) continue;
      s.timer += s.period;
      const raw = measure[how(s)](s, truth);
      if (raw === SKIP && s.fault === 'ok') continue;
      const value = applyFault(s, raw === SKIP ? s.reading : raw, dt);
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

  return { list, byName, update, setFault, clearReadings, reflector, cyscanTarget, transponder };
}
