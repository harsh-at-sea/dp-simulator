// =============================================================
// rig.js — how close is the ship to the rig? Measured from her HULL, not from
// her middle: she is 84 m long, so bow-on her bow is 42 m nearer than her middle.
// Used by the DP (refuse an order), the panel, the plot and the 3D guides.
// =============================================================
import { CONFIG } from '../config.js';

const P = CONFIG.platform, HN = P.deckNorthSouth / 2, HE = P.deckEastWest / 2;
export const RIG_LIMIT = CONFIG.follow.rigLimit;
// The outline of the hull: m ahead of the middle, m to starboard
export const OUTLINE = [[42, 0], [30, 7.4], [14, 9], [-28, 9], [-40, 7.8], [-40, -7.8], [-28, -9], [14, -9], [30, -7.4]];
const POINTS = OUTLINE.flatMap(([a, b], i) => { const [c, d] = OUTLINE[(i + 1) % OUTLINE.length]; return [0, 0.25, 0.5, 0.75].map((f) => [a + (c - a) * f, b + (d - b) * f]); });

// Shortest line from the hull to the rig's deck edge, for a middle at (n, e) and a heading
export function hullToRig(n, e, headingDeg) {
  const h = (headingDeg * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h); let best = { d: Infinity };
  for (const [a, b] of POINTS) { const pn = n + a * c - b * s, pe = e + a * s + b * c, rn = Math.max(P.north - HN, Math.min(P.north + HN, pn)), re = Math.max(P.east - HE, Math.min(P.east + HE, pe)), d = Math.hypot(pn - rn, pe - re); if (d < best.d) best = { d, pn, pe, rn, re }; }
  return best;
}
export const rigDistance = (n, e, headingDeg) => hullToRig(n, e, headingDeg).d;
// The worst moment of a turn on the spot: from heading a to b the short way
export function rigDistanceInTurn(n, e, a, b) { const t = (((b - a) % 360) + 540) % 360 - 180; let m = Infinity; for (let i = 0; i <= 12; i++) m = Math.min(m, rigDistance(n, e, a + (t * i) / 12)); return m; }
