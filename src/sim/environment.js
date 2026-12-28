// =============================================================
// environment.js — wind, current, waves, and how the hull answers.
//
// WIND    : a mean speed plus turbulence. Real wind has slow swings
//           (about a minute) and quick gusts (seconds); both are random
//           but smooth.
// CURRENT : sets towards a direction, and wanders a little.
// WAVES   : hundreds of waves from the JONSWAP spectrum (seaState.js).
//           They do two very different things to a ship:
//   first order  : roll, pitch, heave, and a sway to and fro of a metre
//                  or two, in time with the waves. Nobody can stop
//                  this. A DP must NOT fight it (see the wave filter
//                  in dp/estimator.js).
//   second order : a steady push that swells and fades as groups of big
//                  waves pass. This one the DP must hold against.
// =============================================================

import { CONFIG } from '../config.js';
import { createWaveField } from './seaState.js';
import { windForce, waveDrift, add } from './forces.js';
import { DEG2RAD, RAD2DEG, knotsToMs, msToKnots, wrap360 } from '../utils/units.js';

function randomFilter(tau) {                                     // smooth random number, average 0, spread 1, "memory" tau seconds
  let x = 0;
  const g = () => Math.sqrt(-2 * Math.log(1 - Math.random() * 0.999999)) * Math.cos(2 * Math.PI * Math.random());
  return { step(dt) { const k = Math.exp(-dt / tau); x = x * k + Math.sqrt(1 - k * k) * g(); return x; }, get value() { return x; }, reset() { x = 0; } };
}
const sinc = (x) => (Math.abs(x) < 1e-4 ? 1 : Math.sin(x) / x);
const slopeFit = (q) => (Math.abs(q) < 1e-3 ? 1 : (3 * (Math.sin(q) - q * Math.cos(q))) / (q * q * q));   // best straight line through a sine, over a hull length

export function createEnvironment() {
  const W = CONFIG.weather, WI = CONFIG.wind, SM = CONFIG.shipMotion;
  const L = CONFIG.vessel.length * 0.94, B = CONFIG.vessel.beam, T = CONFIG.vessel.draught;

  const s = { windKn: 0, windFromDeg: 0, gusts: true, currentKn: 0, currentToDeg: 0, waveHs: 0, waveFromDeg: 0 };
  // The weather builds up smoothly: "now" walks towards the settings
  const now = { windKn: 0, windFromDeg: 0, currentKn: 0, currentToDeg: 0, waveHs: 0, waveFromDeg: 0 };
  let seaFrom = 0, seaTo = 0;
  const field = createWaveField();

  const slow = randomFilter(WI.slowGustSeconds), quick = randomFilter(WI.quickGustSeconds), swing = randomFilter(40), cur = randomFilter(180), curDir = randomFilter(240);
  const motion = { heave: 0, roll: 0, pitch: 0, dHeave: 0, dRoll: 0, dPitch: 0 };      // m, deg
  const wave = { surge: 0, sway: 0, yawDeg: 0 };                                        // first-order movement in the horizontal plane
  let envelope = 1;                                                                      // wave groups: 1 = average push
  const out = { wind: { X: 0, Y: 0, N: 0 }, waves: { X: 0, Y: 0, N: 0 }, total: { X: 0, Y: 0, N: 0 }, relWindKn: 0, relWindFromDeg: 0, windNowKn: 0, windNowFromDeg: 0, currentNowKn: 0 };
  let instant = true;

  function spring(key, dkey, target, period, zeta, dt) {
    const wn = (2 * Math.PI) / period;
    motion[dkey] += (wn * wn * (target - motion[key]) - 2 * zeta * wn * motion[dkey]) * dt;
    motion[key] += motion[dkey] * dt;
  }

  // The hull cannot follow waves shorter than itself: a long ship averages them out.
  // For every wave: how much of it does the whole hull feel? (this is what naval architects call the RAO)
  function shipInWaves(dt, ship, t) {
    const h = ship.headingDeg * DEG2RAD, fx = Math.sin(h), fz = -Math.cos(h), sx = Math.cos(h), sz = Math.sin(h);   // bow and starboard in world axes
    const x = ship.east, z = -ship.north, m = field.mix(t);
    let heave = 0, pitch = 0, roll = 0, surge = 0, sway = 0, yaw = 0, eta = 0, energy = 0;
    for (const c of field.components()) {
      const a = c.a0 + (c.a1 - c.a0) * m; if (a < 1e-5) continue;
      const th = c.kx * x + c.kz * z - c.w * t + c.ph, co = Math.cos(th), si = Math.sin(th);
      const kl = c.kx * fx + c.kz * fz, kb = c.kx * sx + c.kz * sz;
      const SL = sinc((kl * L) / 2), SB = sinc((kb * B) / 2), deep = Math.exp(-c.k * T * 0.5);
      const fl = slopeFit((kl * L) / 2), fb = slopeFit((kb * B) / 2);
      eta += a * co; energy += a * a;
      heave += a * SL * SB * deep * co;
      pitch += -a * kl * fl * SB * deep * si;
      roll += a * kb * fb * SL * deep * si;
      surge += -(kl / c.k) * a * SL * SB * deep * si;
      sway += -(kb / c.k) * a * SL * SB * deep * si;
      yaw += -(kb / c.k) * a * kl * fl * deep * co;
    }
    spring('heave', 'dHeave', heave, SM.heavePeriod, SM.heaveDamping, dt);
    spring('pitch', 'dPitch', Math.atan(pitch) * RAD2DEG, SM.pitchPeriod, SM.pitchDamping, dt);
    spring('roll', 'dRoll', Math.atan(roll) * RAD2DEG * SM.rollSlope, SM.rollPeriod, SM.rollDamping, dt);
    motion.roll = Math.max(-SM.maxRollDeg, Math.min(SM.maxRollDeg, motion.roll));
    motion.pitch = Math.max(-SM.maxPitchDeg, Math.min(SM.maxPitchDeg, motion.pitch));
    wave.surge = surge * SM.horizontalShare; wave.sway = sway * SM.horizontalShare; wave.yawDeg = yaw * RAD2DEG * SM.horizontalShare;
    // Wave groups: average of 2 eta^2 over about one group, compared with the long-term average of
    // the waves that are really in this sea (the sum of a^2). So the average push is always 1 x the formula,
    // whichever side the waves come from.
    const mean = Math.max(0.002, energy);
    envelope += ((2 * eta * eta) / mean - envelope) * (1 - Math.exp(-dt / CONFIG.waves.groupSeconds));
  }

  function forces(dt, ship) {
    // Wind now
    slow.step(dt); quick.step(dt); swing.step(dt);
    const g = s.gusts ? WI.turbulence * (0.62 * slow.value + 0.78 * quick.value) : 0;
    const U = Math.max(0, knotsToMs(now.windKn) * (1 + g)), from = (now.windFromDeg + (s.gusts ? WI.directionWander * swing.value : 0)) * DEG2RAD;
    // Relative wind = air movement minus ship movement, in ship axes
    const h = ship.headingDeg * DEG2RAD, c = Math.cos(h), n = Math.sin(h);
    const rn = -U * Math.cos(from) - (ship.u * c - ship.v * n), re = -U * Math.sin(from) - (ship.u * n + ship.v * c);
    const ru = rn * c + re * n, rv = -rn * n + re * c, V = Math.hypot(ru, rv), gw = Math.atan2(-rv, -ru);
    out.wind = windForce(V, gw);
    out.windNowKn = msToKnots(U); out.windNowFromDeg = wrap360(from * RAD2DEG); out.relWindKn = msToKnots(V); out.relWindFromDeg = wrap360(gw * RAD2DEG);
    out.waves = now.waveHs > 0.01 ? waveDrift(now.waveHs, wrap360(now.waveFromDeg - ship.headingDeg) * DEG2RAD, envelope) : { X: 0, Y: 0, N: 0 };
    out.total = add(out.wind, out.waves);
  }

  function waterVelocity() {
    const U = knotsToMs(Math.max(0, now.currentKn * (1 + 0.08 * cur.value))), d = (now.currentToDeg + 4 * curDir.value) * DEG2RAD;
    out.currentNowKn = msToKnots(U);
    return { north: U * Math.cos(d), east: U * Math.sin(d) };
  }

  function update(dt, ship, t) {
    const k = instant ? 1 : 1 - Math.exp(-dt / 8);
    const turn = (a, b) => wrap360(a + (((b - a + 540) % 360) - 180) * k);
    now.windKn += (s.windKn - now.windKn) * k; now.currentKn += (s.currentKn - now.currentKn) * k;
    now.windFromDeg = turn(now.windFromDeg, s.windFromDeg); now.currentToDeg = turn(now.currentToDeg, s.currentToDeg); now.waveFromDeg = turn(now.waveFromDeg, s.waveFromDeg);
    const before = now.waveHs;
    if (field.set({ hs: s.waveHs, fromDeg: s.waveFromDeg, windMs: knotsToMs(s.windKn) }, t, instant)) { seaFrom = instant ? s.waveHs : before; seaTo = s.waveHs; seaTime = t; seaInstant = instant; }
    now.waveHs = field.hsNow(seaFrom, seaTo, t);
    instant = false;
    cur.step(dt); curDir.step(dt);
    shipInWaves(dt, ship, t);
    forces(dt, ship);
    return out.total;
  }
  let seaTime = 0, seaInstant = true;

  function set(values) { Object.assign(s, values); }
  function applyPreset(name, atOnce = false) { if (W.presets[name]) { set(W.presets[name]); if (atOnce) instant = true; } }
  applyPreset(W.start, true);

  return {
    settings: s, now, set, applyPreset, update, waterVelocity, motion, wave, jump: () => { instant = true; },
    elevation: field.elevation, readout: () => out, force: () => out, envelope: () => envelope,
    sea: () => ({ instant: seaInstant, hs: s.waveHs, fromDeg: s.waveFromDeg, windMs: knotsToMs(s.windKn), t0: seaTime }),
  };
}
