// =============================================================
// rov.js — a small underwater robot (ROV) that works near the ship, and the
// "follow target" function of the DP.
//
// The ROV swims slowly round a rectangle south of the rig. The HPR hears a
// beacon on it, so the DP knows where it is (with some noise).
// FOLLOW: the DP remembers where the ship stands relative to the ROV. While the
// ROV stays inside a watch circle the ship does not move: she would waste
// power chasing every wiggle. When it leaves the circle, the setpoint takes one
// step, and the circle is drawn again round the ROV.
// Follow stops by itself when the HPR is lost, or when it would bring the
// ship too close to the rig.
// =============================================================
import { CONFIG } from '../config.js';

const F = CONFIG.follow, P = CONFIG.platform;
export const rigDistance = (n, e) => Math.hypot(Math.max(0, Math.abs(n - P.north) - P.deckNorthSouth / 2), Math.max(0, Math.abs(e - P.east) - P.deckEastWest / 2));

export function createRov() {
  const s = { launched: false, following: false, north: 0, east: 0, depth: F.rovDepth, headingDeg: 180, seen: null, centre: null, radius: F.watchRadius, stopped: '' };
  let leg = 1;
  function launch(ship) { if (s.launched) return; s.launched = true; leg = 1; s.route = F.route.map(([n, e]) => [ship.north + n, ship.east + e]); [s.north, s.east] = s.route[0]; s.seen = null; }
  function recall() { s.launched = s.following = false; s.centre = s.seen = null; s.stopped = ''; }

  // the robot itself, 50 x a second
  function step(dt) {
    if (!s.launched) return; const [n, e] = s.route[leg], dn = n - s.north, de = e - s.east, d = Math.hypot(dn, de), go = F.rovSpeed * dt;
    if (d < go) { leg = (leg + 1) % s.route.length; return; }
    s.north += (dn / d) * go; s.east += (de / d) * go; s.headingDeg = (Math.atan2(de, dn) * 180) / Math.PI;
  }
  function start() { s.following = true; s.centre = null; s.stopped = ''; }
  function stop(why = '') { s.following = false; s.centre = null; s.stopped = why; }

  // the DP side, 10 x a second. heard = does the HPR work? Gives a step { north, east } for the setpoint, or null
  function follow(dt, heard, setpoint) {
    if (!s.launched) return null;
    if (heard) { const noise = () => (Math.random() + Math.random() - 1) * F.fixNoise, n = s.north + noise(), e = s.east + noise(), k = Math.min(1, dt / 3); s.seen = s.seen ? { north: s.seen.north + (n - s.seen.north) * k, east: s.seen.east + (e - s.seen.east) * k } : { north: n, east: e }; }
    else { s.seen = null; if (s.following) stop('the HPR does not hear the ROV'); return null; }
    if (!s.following) return null;
    if (!s.centre) { s.centre = { ...s.seen }; return null; }
    const dn = s.seen.north - s.centre.north, de = s.seen.east - s.centre.east; if (Math.hypot(dn, de) < s.radius) return null;
    if (rigDistance(setpoint.north + dn, setpoint.east + de) < F.rigLimit) { stop('the next step would be too close to the rig'); return null; }
    s.centre = { ...s.seen }; return { north: dn, east: de };
  }
  return { state: s, launch, recall, step, start, stop, follow };
}
