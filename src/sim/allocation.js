// =============================================================
// allocation.js — thrust allocation (Level 6, improved in Level 9).
// Question: "the ship needs X kN ahead, Y kN to starboard and N kN·m of
// turn. How hard should each thruster push, and which way?"
//
// HOW IT DECIDES (plain words):
//  1. Every thruster is written as "pushing pieces": a tunnel has one
//     (sideways); an azimuth has two (fore-aft and sideways), because it can
//     point any way. Each piece adds to X, Y and N:  N = x * sideways - y * fore-aft.
//  2. FIRST GUESS — the weighted pseudo-inverse: three equations (X, Y, N) but
//     six pieces, so many answers work; take the one with the least effort
//     measured against each thruster's size (weight = 1 / max thrust^2):
//         f = W^-1 B^T (B W^-1 B^T)^-1 tau
//  3. RESPECT THE LIMITS AND SHARE OUT — the first guess may ask a thruster for
//     more than 100 %, or point a stern pod into its forbidden zone. So, one
//     thruster at a time, each thruster looks at what is STILL MISSING and moves
//     to the setting that makes up as much of it as it can, then is clipped:
//       - no thruster above its maximum,
//       - a stern pod never points into its forbidden zone (±20 deg either side
//         of blowing into the other pod); it sits on the zone edge on the side
//         it is already on, so it never has to swing the long way round.
//     Going round all thrusters 25 times shares the work out until nothing better
//     can be found. Heading (N) gets priority over position when not everything
//     can be done, like real DP systems: losing heading puts the ship beam-on to
//     the weather, which is worse.
//  4. Report how much of the demand was achieved.
// Failed (unavailable) thrusters are simply left out. A thruster whose bus is
// short of power (Level 11) is clipped at its power limit instead of 100 %.
// Runs at the DP rate (10 Hz); the thruster model then ramps to the commands.
// =============================================================

import { CONFIG } from '../config.js';
import { DEG2RAD, RAD2DEG, wrap360, wrap180 } from '../utils/units.js';

// 3 x 3 matrix inverse (row-major array of 9)
function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
          B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
          C / det, -(a * h - b * g) / det, (a * e - b * d) / det];
}

// Weighted minimum-effort (pseudo-inverse) solution for the given pieces and demand tau = [X, Y, N]
function pseudoInverse(pieces, tau) {
  if (pieces.length === 0) return [];
  const M = new Array(9).fill(0);
  for (const p of pieces) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M[r * 3 + c] += p.b[r] * p.w * p.b[c];
  const eps = 1e-6 * (M[0] + M[4] + M[8] + 1);       // keeps it solvable if some direction is impossible
  M[0] += eps; M[4] += eps; M[8] += eps;
  const Mi = inv3(M);
  if (!Mi) return pieces.map(() => 0);
  const lam = [0, 1, 2].map((r) => Mi[r * 3] * tau[0] + Mi[r * 3 + 1] * tau[1] + Mi[r * 3 + 2] * tau[2]);
  return pieces.map((p) => p.w * (p.b[0] * lam[0] + p.b[1] * lam[1] + p.b[2] * lam[2]));
}

export function createAllocator(model) {
  const A = CONFIG.allocation;
  const half = A.forbiddenZoneHalfDeg;
  // How much a missed kN·m of turn "costs" compared with a missed kN of push:
  // 1/lever^2 (20 m) x priority. A small effort cost prefers the big pods over the tunnels.
  const wN = A.headingPriority / (A.headingLever * A.headingLever);
  const effort = (t) => A.effortPenalty * (300 / t.maxThrust) ** 2;
  const cap = (t) => t.maxThrust * (t.powerLimit ?? 1);   // most thrust this thruster can give now
  const last = { demand: { X: 0, Y: 0, N: 0 }, achieved: { X: 0, Y: 0, N: 0 }, percent: { X: 100, Y: 100, N: 100 } };

  // Keep an azimuth force (fx, fy) inside its limits: max thrust, and out of the forbidden zone
  function limitAzimuth(t, fx, fy) {
    let mag = Math.hypot(fx, fy);
    const c = cap(t);
    if (mag > c) { fx *= c / mag; fy *= c / mag; mag = c; }
    // the zone protects the OTHER pod: with that pod dead there is nothing to protect
    if (mag < 1e-9 || t.forbiddenCentre === null || !model.list.some((o) => o !== t && o.type === 'azimuth' && o.available)) return [fx, fy];
    const ang = Math.atan2(fy, fx) * RAD2DEG;
    if (Math.abs(wrap180(ang - t.forbiddenCentre)) >= half) return [fx, fy];
    // Inside the zone: slide to the zone edge on the side the pod is already on,
    // keeping only the part of the push that points along that edge
    const side = wrap180(t.angle - t.forbiddenCentre) || wrap180(ang - t.forbiddenCentre) || 1;
    const edge = (t.forbiddenCentre + Math.sign(side) * half) * DEG2RAD;
    const ux = Math.cos(edge), uy = Math.sin(edge);
    const along = Math.max(0, fx * ux + fy * uy);
    return [along * ux, along * uy];
  }

  // demand: { X kN, Y kN, N kN·m }  ->  sets cmdThrust / cmdAngle on every thruster
  function allocate(demand) {
    const tau = [demand.X, demand.Y, demand.N];
    const live = model.list.filter((t) => t.available);

    // ---- Step 2: first guess from the weighted pseudo-inverse ----
    const pieces = [];
    for (const t of live) {
      const w = t.maxThrust * t.maxThrust;
      if (t.type === 'azimuth') pieces.push({ t, part: 'fx', b: [1, 0, -t.y], w });
      pieces.push({ t, part: 'fy', b: [0, 1, t.x], w });
    }
    const f0 = pseudoInverse(pieces, tau);
    const F = new Map(live.map((t) => [t, { fx: 0, fy: 0 }]));
    pieces.forEach((p, k) => { F.get(p.t)[p.part] = f0[k]; });

    // ---- Step 3: respect the limits, then share out, thruster by thruster ----
    for (const t of live) {                          // clip the first guess
      const s = F.get(t);
      if (t.type === 'tunnel') s.fy = Math.max(-cap(t), Math.min(cap(t), s.fy));
      else [s.fx, s.fy] = limitAzimuth(t, s.fx, s.fy);
    }
    for (let sweep = 0; sweep < A.sweeps; sweep++) {
      for (const t of live) {
        const s = F.get(t);
        // What is still missing if this thruster did nothing?
        const got = sum(F);
        const r = [tau[0] - got.X + s.fx, tau[1] - got.Y + s.fy, tau[2] - got.N + (t.x * s.fy - t.y * s.fx)];
        const lam = effort(t);
        if (t.type === 'tunnel') {
          // best sideways push for the missing Y and N (1 unknown)
          const best = (r[1] + wN * t.x * r[2]) / (1 + wN * t.x * t.x + lam);
          s.fy = Math.max(-cap(t), Math.min(cap(t), best));
        } else {
          // best (fx, fy) for the missing X, Y and N (2 unknowns: a 2 x 2 solve), then clip
          const a11 = 1 + wN * t.y * t.y + lam, a12 = -wN * t.x * t.y, a22 = 1 + wN * t.x * t.x + lam;
          const b1 = r[0] - wN * t.y * r[2], b2 = r[1] + wN * t.x * r[2];
          const det = a11 * a22 - a12 * a12;
          const fx = (a22 * b1 - a12 * b2) / det, fy = (a11 * b2 - a12 * b1) / det;
          [s.fx, s.fy] = limitAzimuth(t, fx, fy);
        }
      }
    }

    // ---- Write the commands ----
    for (const t of model.list) {
      if (!t.available) { t.cmdThrust = 0; continue; }
      const s = F.get(t);
      if (t.type === 'tunnel') { t.cmdThrust = s.fy; continue; }
      const mag = Math.hypot(s.fx, s.fy);
      if (mag < A.minAzimuthThrust * t.maxThrust) { t.cmdThrust = 0; continue; }   // keep the old angle
      t.cmdThrust = mag;
      t.cmdAngle = wrap360(Math.atan2(s.fy, s.fx) * RAD2DEG);
    }

    // ---- Step 4: how much of the demand do the commands deliver? ----
    const got = sum(F);
    const pct = (want, have) => (Math.abs(want) < 1 ? 100 : Math.max(0, Math.min(100, (have / want) * 100)));
    last.demand = { ...demand };
    last.achieved = got;
    last.percent = { X: pct(demand.X, got.X), Y: pct(demand.Y, got.Y), N: pct(demand.N, got.N) };
    return last;
  }

  function sum(F) {
    let X = 0, Y = 0, N = 0;
    for (const [t, s] of F) { X += s.fx; Y += s.fy; N += t.x * s.fy - t.y * s.fx; }
    return { X, Y, N };
  }

  return { allocate, result: () => last };
}
