// units.js — small unit helpers used everywhere.

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

// 1 knot = 1852 m per hour
export const MS_PER_KNOT = 1852 / 3600;

export function knotsToMs(kn) { return kn * MS_PER_KNOT; }
export function msToKnots(ms) { return ms / MS_PER_KNOT; }

// Keep a heading in the range 0 .. 360 degrees
export function wrap360(deg) {
  return ((deg % 360) + 360) % 360;
}

// Keep an angle difference in the range -180 .. +180 degrees
// (e.g. heading error 350 -> -10, so the ship turns the short way)
export function wrap180(deg) {
  const a = wrap360(deg);
  return a > 180 ? a - 360 : a;
}
