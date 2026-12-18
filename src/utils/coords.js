// =============================================================
// coords.js — the ONLY place that converts between
// navigation coordinates and Three.js coordinates.
//
// Navigation (used by physics and DP):
//   North (m), East (m), Up (m), heading in degrees clockwise from North.
//
// Three.js world (used only for drawing):
//   x = East, y = Up, z = -North   (Three.js is "y up")
//
// A ship model is built with its bow pointing along -z (= North).
// So heading 0 means the model is not rotated.
// =============================================================

import * as THREE from 'three';
import { DEG2RAD } from './units.js';

// North/East/Up -> Three.js position
export function nedToWorld(north, east, up = 0, target = new THREE.Vector3()) {
  return target.set(east, up, -north);
}

// Three.js position -> { north, east, up }
export function worldToNed(v) {
  return { north: -v.z, east: v.x, up: v.y };
}

// Heading (deg, clockwise from North) -> Three.js rotation around y.
// Three.js turns counter-clockwise for positive angles, so we flip the sign.
export function headingToRotationY(headingDeg) {
  return -headingDeg * DEG2RAD;
}

// A point fixed on the ship (forward, starboard, up) -> world position.
// Used by cameras now, and by sensors later (e.g. where the DGPS antenna is).
export function shipPointToWorld(ship, forward, starboard, up, target = new THREE.Vector3()) {
  const h = ship.headingDeg * DEG2RAD;
  // forward axis = (cos h, sin h) in (N, E); starboard axis = (-sin h, cos h)
  const north = ship.north + forward * Math.cos(h) - starboard * Math.sin(h);
  const east  = ship.east  + forward * Math.sin(h) + starboard * Math.cos(h);
  return nedToWorld(north, east, up, target);
}

// -------------------------------------------------------------
// SHIP AXES (the naval-architecture convention), used to build the hull
// and later to place thrusters and sensors:
//   x = forward, y = starboard, z = DOWN, origin = midships on the waterline.
// Our 3D model axes are: bow along -Z, starboard along +X, up along +Y.
// So:  model X = ship y,  model Y = -ship z,  model Z = -ship x.
// -------------------------------------------------------------

// One ship point -> model point
export function shipToModel(x, y, z, target = new THREE.Vector3()) {
  return target.set(y, -z, -x);
}

// The same conversion as a rotation matrix (it is a pure rotation, no mirror)
export const SHIP_TO_MODEL = new THREE.Matrix4().set(
  0, 1,  0, 0,
  0, 0, -1, 0,
 -1, 0,  0, 0,
  0, 0,  0, 1
);

// A group whose children are positioned in SHIP axes.
// Put it inside the vessel model; it turns ship axes into model axes.
export function createShipFrame() {
  const frame = new THREE.Group();
  frame.name = 'ShipFrame (x fwd, y stbd, z down)';
  frame.setRotationFromMatrix(SHIP_TO_MODEL);
  return frame;
}

// Bearing (deg, clockwise from North) and elevation (deg) -> unit direction in Three.js.
// Used for the sun.
export function bearingElevationToDir(bearingDeg, elevationDeg, target = new THREE.Vector3()) {
  const b = bearingDeg * DEG2RAD;
  const e = elevationDeg * DEG2RAD;
  const north = Math.cos(e) * Math.cos(b);
  const east  = Math.cos(e) * Math.sin(b);
  const up    = Math.sin(e);
  return nedToWorld(north, east, up, target).normalize();
}
