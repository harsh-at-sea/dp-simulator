// =============================================================
// allocation.js — thrust allocation (Level 6).
// Question: "the ship needs X kN ahead, Y kN to starboard and N kN·m of
// turn. How hard should each thruster push, and which way?"
//
// HOW IT DECIDES (plain words):
//  1. Every thruster is written as "pushing pieces":
//       a tunnel has one piece (sideways);
//       an azimuth has two (a fore-aft piece and a sideways piece),
//       because it can point any way.
//     Each piece adds to X, Y and N:  N = x * sideways - y * fore-aft.
//  2. Three equations (X, Y, N) but six pieces: many answers work.
//     We take the one that uses the LEAST effort, where effort is measured
//     against each thruster's size (weight = 1 / max thrust^2). So the big
//     300 kN azimuths do more of the work than the 110 kN tunnels.
//     This is the "weighted pseudo-inverse":
//         f = W^-1 B^T (B W^-1 B^T)^-1 tau
//     B = how each piece affects X, Y, N;  tau = demand;  f = the pieces.
//  3. Turn the two azimuth pieces back into a thrust and an angle.
//  4. Clip to the limits. If any thruster would go over 100 %, the whole push
//     is turned down TOGETHER until the first one reaches 100 % (so the push
//     keeps its direction and does not upset the heading). An azimuth must not
//     point into its FORBIDDEN ZONE (±20 deg either side of blowing into the
//     other pod); it is moved to the zone edge instead.
//  5. Whatever demand is now missing is SHARED OUT again over the thrusters
//     that still have spare capacity (a few passes), clipped the same way.
//  6. Report how much of the demand was achieved.
// Failed (unavailable) thrusters are simply left out of the sums.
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

// Weighted minimum-effort solution for the given pieces and demand tau = [X, Y, N]
function solve(pieces, tau) {
  if (pieces.length === 0) return [];
  // M = B W^-1 B^T (3 x 3); W^-1 = capacity^2 for each piece
  const M = new Array(9).fill(0);
  for (const p of pieces) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M[r * 3 + c] += p.b[r] * p.w * p.b[c];
  // A tiny extra on the diagonal keeps it solvable when some direction is impossible
  // (for example only the tunnels left: nothing can push ahead).
  const eps = 1e-6 * (M[0] + M[4] + M[8] + 1);
  M[0] += eps; M[4] += eps; M[8] += eps * 1e3;
  const Mi = inv3(M);
  if (!Mi) return pieces.map(() => 0);
  const lam = [0, 1, 2].map((r) => Mi[r * 3] * tau[0] + Mi[r * 3 + 1] * tau[1] + Mi[r * 3 + 2] * tau[2]);
  return pieces.map((p) => p.w * (p.b[0] * lam[0] + p.b[1] * lam[1] + p.b[2] * lam[2]));
}

export function createAllocator(model) {
  const A = CONFIG.allocation;
  const last = { demand: { X: 0, Y: 0, N: 0 }, achieved: { X: 0, Y: 0, N: 0 }, percent: { X: 100, Y: 100, N: 100 } };

  // demand: { X kN, Y kN, N kN·m }  ->  sets cmdThrust / cmdAngle on every thruster
  function allocate(demand) {
    const tau = [demand.X, demand.Y, demand.N];
    const live = model.list.filter((t) => t.available);
    // Working forces per thruster: fx, fy (kN, ship axes)
    const F = new Map(live.map((t) => [t, { fx: 0, fy: 0, full: false }]));

    for (let pass = 0; pass <= A.redistributePasses; pass++) {
      // What is still missing?
      const got = sum(F);
      const rest = [tau[0] - got.X, tau[1] - got.Y, tau[2] - got.N];
      if (Math.hypot(rest[0], rest[1], rest[2] / 30) < 0.5) break;   // close enough (N scaled by ~a lever arm)

      // Pieces from thrusters that still have room
      const pieces = [];
      for (const t of live) {
        if (F.get(t).full) continue;
        const w = t.maxThrust * t.maxThrust;
        if (t.type === 'azimuth') pieces.push({ t, part: 'fx', b: [1, 0, -t.y], w });
        pieces.push({ t, part: 'fy', b: [0, 1, t.x], w });
      }
      if (pieces.length === 0) break;
      const f = solve(pieces, rest);
      const add = new Map();
      pieces.forEach((p, k) => {
        const a = add.get(p.t) || { dfx: 0, dfy: 0 };
        a[p.part === 'fx' ? 'dfx' : 'dfy'] += f[k];
        add.set(p.t, a);
      });

      // Clip by turning the WHOLE extra push down together (factor k, 0..1) until the
      // first thruster reaches 100 %. The push keeps its direction and its turn balance.
      let k = 1;
      for (const [t, a] of add) k = Math.min(k, roomFactor(t, F.get(t), a));
      for (const [t, a] of add) {
        const s = F.get(t);
        s.fx += k * a.dfx; s.fy += k * a.dfy;
        if (roomFactor(t, s, a) < 1e-3) s.full = true;   // this one is at 100 %: no more work for it
      }

      // Forbidden zone: an azimuth pointing into it is moved to the nearer edge
      // (keeping only the useful part of its push) and gets no more work
      for (const t of live) {
        if (t.type !== 'azimuth') continue;
        const s = F.get(t);
        const mag = Math.hypot(s.fx, s.fy);
        const ang = Math.atan2(s.fy, s.fx) * RAD2DEG;
        if (mag < 1e-6 || !model.inZone(t, ang)) continue;
        const off = wrap180(ang - t.forbiddenCentre);
        const edge = t.forbiddenCentre + Math.sign(off || 1) * A.forbiddenZoneHalfDeg;
        const m2 = mag * Math.max(0, Math.cos((ang - edge) * DEG2RAD));
        s.fx = m2 * Math.cos(edge * DEG2RAD);
        s.fy = m2 * Math.sin(edge * DEG2RAD);
        s.full = true;
      }
    }

    // Write the commands
    for (const t of model.list) {
      if (!t.available) { t.cmdThrust = 0; continue; }
      const s = F.get(t);
      if (t.type === 'tunnel') { t.cmdThrust = s.fy; continue; }
      const mag = Math.hypot(s.fx, s.fy);
      if (mag < A.minAzimuthThrust * t.maxThrust) { t.cmdThrust = 0; continue; }   // keep the old angle
      t.cmdThrust = mag;
      t.cmdAngle = wrap360(Math.atan2(s.fy, s.fx) * RAD2DEG);
    }

    // How much of the demand do the commands deliver?
    const got = sum(F);
    const pct = (want, have) => (Math.abs(want) < 1 ? 100 : Math.max(0, Math.min(100, (have / want) * 100)));
    last.demand = { ...demand };
    last.achieved = got;
    last.percent = { X: pct(demand.X, got.X), Y: pct(demand.Y, got.Y), N: pct(demand.N, got.N) };
    return last;
  }

  // How much of the extra push a (dfx, dfy) this thruster can still take: 0..1
  function roomFactor(t, s, a) {
    if (t.type === 'tunnel') {
      if (Math.abs(a.dfy) < 1e-9) return 1;
      const limit = Math.sign(a.dfy) * t.maxThrust;
      return Math.max(0, Math.min(1, (limit - s.fy) / a.dfy));
    }
    // azimuth: |(fx + k dfx, fy + k dfy)| <= max  ->  solve the quadratic for k
    const A2 = a.dfx * a.dfx + a.dfy * a.dfy;
    if (A2 < 1e-12) return 1;
    const B2 = 2 * (s.fx * a.dfx + s.fy * a.dfy);
    const C2 = s.fx * s.fx + s.fy * s.fy - t.maxThrust * t.maxThrust;
    if (C2 >= 0) return 0;
    const k = (-B2 + Math.sqrt(B2 * B2 - 4 * A2 * C2)) / (2 * A2);
    return Math.max(0, Math.min(1, k));
  }

  function sum(F) {
    let X = 0, Y = 0, N = 0;
    for (const [t, s] of F) { X += s.fx; Y += s.fy; N += t.x * s.fy - t.y * s.fx; }
    return { X, Y, N };
  }

  return { allocate, result: () => last };
}
