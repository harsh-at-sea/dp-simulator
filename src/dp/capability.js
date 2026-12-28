// =============================================================
// capability.js — the DP capability of the ship.
//
// "If the weather came from THIS side, how strong a wind could she hold?"
// We ask that for 24 directions round the bow (every 15 degrees), with
// everything working and again after a failure. Two users:
//
//   createCapability()     the LIVE plot on the console: today's current, the
//                          thrusters that work now. One direction per call.
//   capabilityTable()      the ship's fixed PLOT AND TABLE, like the sheet
//                          carried on board: a chosen current, every failure
//                          case. This is the document a DPO plans the job with.
//
// Method (the usual simple one): wind, waves and current all come from the
// same side; the waves grow with the wind; the current stays the same. The wind
// is raised until the thrusters can no longer push back in all three ways at
// once: ahead/astern, sideways and turning. 10 % of the force is kept for gusts.
// The bow never stays exactly in line with the wind, so for every direction the
// worst angle within 5 degrees either side counts. Thrust lost to the current and
// to waves (tunnels) is taken off first. Waves count 1.5 x, because groups of big
// waves push harder than the average.
// Checked against the simulated ship: test/capabilityCheck.mjs.
// Real sheets are checked against sea trials. Ours are model values.
// =============================================================

import { CONFIG } from '../config.js';
import { createAllocator } from '../sim/allocation.js';
import { windForce, waveDrift, waterForce, add } from '../sim/forces.js';
import { knotsToMs, DEG2RAD } from '../utils/units.js';

const CP = CONFIG.capability;

export const DIRECTIONS = 24, MAX_WIND = CONFIG.capability.maxWindKn;                                            // every 15 deg; kn, we stop looking there
export const waveForWind = (kn) => 0.0024 * kn * kn + 0.03 * kn;          // m, matches the weather presets roughly (GUESS)
export const beaufort = (kn) => { const top = [0.9, 3.9, 6.9, 10.9, 16.9, 21.9, 27.9, 33.9, 40.9, 47.9, 55.9, 63.9]; const i = top.findIndex((v) => kn <= v); return i < 0 ? 12 : i; };

// Force the thrusters must give for a wind of kn knots from angle g (radians off the bow)
export function needFor(kn, g, currentKn) {
  const astern = Math.max(0, -Math.cos(g) * 3.4 - 2.4), group = CP.waveGroupFactor + (CP.asternWaveFactor - CP.waveGroupFactor) * astern;      // only within 45 degrees of the stern
  const v = knotsToMs(currentKn), F = add(windForce(knotsToMs(kn), g), waveDrift(waveForWind(kn), g, group), waterForce(v * Math.cos(g), v * Math.sin(g)));
  const m = 1 + CP.gustMarginPercent / 100; return { X: -F.X * m, Y: -F.Y * m, N: -F.N * m };
}
// The same thrusters, weaker by what the sea takes: same formulas as sim/thrusterModel.js
function weakened(model, kn, g, currentKn) {
  const TM = CONFIG.thrusterModel, v = knotsToMs(currentKn), u = v * Math.cos(g), big = Math.max(0, Math.min(1, (waveForWind(kn) - 2) / (CP.tunnelWaveLossHs - 2)));
  const list = model.list.map((t) => ({ ...t, powerLimit: (t.powerLimit ?? 1) * (t.type === 'tunnel' ? (1 - CP.tunnelWaveLoss * big) / (1 + TM.tunnelSpeedLoss * u * u) : 1 - TM.inflowLoss * v) }));
  return { list, byName: Object.fromEntries(list.map((t) => [t.name, t])) };
}
function holds(model, kn, g, currentKn) {
  const swing = CP.headingSwingDeg * DEG2RAD; return [0, -swing, swing].every((d) => holdsAt(model, kn, g + d, currentKn));
}
function holdsAt(model, kn, g, currentKn) {
  if (!model.list.some((t) => t.available)) return false;
  const need = needFor(kn, g, currentKn), r = createAllocator(weakened(model, kn, g, currentKn)).allocate(need).achieved;
  return Math.abs(need.X - r.X) < 12 && Math.abs(need.Y - r.Y) < 12 && Math.abs(need.N - r.N) < 500;
}
// Strongest wind she can hold from angle g: try the middle, halve the gap, 8 times
function limit(model, g, currentKn) {
  let lo = 0, hi = MAX_WIND; if (!holds(model, 0, g, currentKn)) return 0; if (holds(model, hi, g, currentKn)) return hi;
  for (let k = 0; k < 8; k++) { const mid = (lo + hi) / 2; if (holds(model, mid, g, currentKn)) lo = mid; else hi = mid; }
  return lo;
}
// A copy of the thrusters with some of them out of order
const without = (list, lost) => { const L = list.map((t) => ({ ...t, available: t.available && !lost(t) })); return { list: L, byName: Object.fromEntries(L.map((t) => [t.name, t])) }; };

export function createCapability(model) {
  const N = DIRECTIONS, intact = new Array(N).fill(0), failed = new Array(N).fill(0); let i = 0, currentKn = 0;
  function update(currentNowKn) {
    currentKn += (currentNowKn - currentKn) * 0.1; const g = (i / N) * 2 * Math.PI, by = (lost) => limit(without(model.list, lost), g, currentKn);
    intact[i] = by(() => false); failed[i] = Math.min(by((t) => t.bus === 'A'), by((t) => t.bus === 'B'));
    i = (i + 1) % N;
  }
  return { update, result: { intact, failed, max: MAX_WIND } };
}

// ---------- The ship's capability plot and table ----------
export const CASES = [
  { id: 'intact', name: 'Everything working', short: 'All working', lost: [() => false] },
  { id: 'tunnel', name: 'One bow tunnel lost', short: 'One tunnel lost', lost: [(t) => t.name === 'bowTunnel1', (t) => t.name === 'bowTunnel2'] },
  { id: 'azimuth', name: 'One stern azimuth lost', short: 'One azimuth lost', lost: [(t) => t.name === 'sternAzimuthPort', (t) => t.name === 'sternAzimuthStbd'] },
  { id: 'busA', name: 'Switchboard A lost (bow tunnel 1 and port azimuth)', short: 'Bus A lost', lost: [(t) => t.bus === 'A'] },
  { id: 'busB', name: 'Switchboard B lost (bow tunnel 2 and starboard azimuth)', short: 'Bus B lost', lost: [(t) => t.bus === 'B'] },
];
// thrusters = model.list from createThrusterModel(). Gives, for each case, 24 wind limits in knots.
export function capabilityTable(thrusters, currentKn = 1) {
  const list = thrusters.map((t) => ({ ...t, available: true, thrustLimit: t.maxThrust })), out = {};
  for (const c of CASES) out[c.id] = Array.from({ length: DIRECTIONS }, (_, i) => Math.min(...c.lost.map((f) => limit(without(list, f), (i / DIRECTIONS) * 2 * Math.PI, currentKn))));
  out.worst = out.intact.map((_, i) => Math.min(...CASES.slice(1).map((c) => out[c.id][i])));      // the worst single failure decides the safe limit of a DP-2 ship
  return { currentKn, cases: out };
}
