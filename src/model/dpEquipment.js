// =============================================================
// dpEquipment.js — DP position-reference equipment on deck:
//
//   fanbeam  : laser unit on the bridge roof. Its head turns to keep
//              pointing at the reflector on the platform (that is how a
//              real Fanbeam measures range and bearing to the target).
//   (The taut wire was removed on 21 Dec 2026: CyScan and HPR replaced it.
//    Those two are built in vessel.js.)
//
// Plus invisible named markers for the sensors inside the ship (gyro1-3,
// mru1-2) and the thruster positions, so labels and later levels can find them.
// Built in SHIP AXES (x forward, y starboard, z DOWN).
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import * as S from './hullShape.js';
import { materials, Batch, unitBar, V, boxMesh, vCylinder, marker } from './parts.js';

const SEN = CONFIG.sensors;

// ---------- Fanbeam ----------
function createFanbeam(M) {
  const p = SEN.fanbeam;
  const g = new THREE.Group();
  g.name = 'fanbeam';
  g.position.set(p.x, p.y, p.z);
  g.userData = { label: p.label, isLabelled: true };

  // Fixed base on a short pedestal down to the roof
  g.add(vCylinder(0.16, 0.2, 0.42, 0, 0, 0.0, M.grey, 20));
  // Pan head: turns left/right (yaw) to follow the target
  const pan = new THREE.Group();
  pan.name = 'fanbeamPan';
  pan.add(boxMesh(0.42, 0.34, 0.36, 0, 0, -0.18, M.white));          // scanner housing
  // Tilt part: the lens window, which tips up/down (pitch)
  const tilt = new THREE.Group();
  tilt.name = 'fanbeamTilt';
  tilt.position.set(0, 0, -0.2);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 20), M.black);
  lens.rotation.z = -Math.PI / 2;                                      // lens faces forward (+x)
  lens.position.x = 0.22;
  tilt.add(lens);
  // The laser beam (real Fanbeam light is invisible; we draw it faintly, only when labels are on)
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), M.laser);
  beam.rotation.z = -Math.PI / 2;                                      // along +x
  beam.name = 'fanbeamBeam';
  beam.visible = false;
  beam.castShadow = false;
  tilt.add(beam);
  pan.add(tilt);
  g.add(pan);

  const local = new THREE.Vector3();
  // Point the head at the target (a world position). Called every frame.
  function aim(targetWorld, showBeam) {
    local.copy(targetWorld);
    g.worldToLocal(local);                                               // target in Fanbeam axes (= ship axes)
    pan.rotation.z = Math.atan2(local.y, local.x);                       // yaw towards the target
    const horiz = Math.hypot(local.x, local.y);
    const up = -(local.z + 0.2);
    tilt.rotation.y = Math.atan2(up, horiz);                             // pitch up/down to the target
    const range = Math.hypot(horiz, up);
    beam.visible = showBeam;
    beam.scale.set(1, range, 1);
    beam.position.x = range / 2;
    return range;
  }
  return { group: g, aim };
}

// ---------- Markers for parts you cannot see (inside the ship) ----------
function createMarkers() {
  const g = new THREE.Group();
  g.name = 'dpMarkers';
  for (const key of ['gyro1', 'gyro2', 'gyro3', 'mru1', 'mru2', 'mru3']) {
    const p = SEN[key];
    g.add(marker(key, p.x, p.y, p.z, p.label + ' (inside)'));
  }
  const T = CONFIG.thrusters;
  g.add(marker('thr_bowTunnel1', T.bowTunnel1.x, 0, T.bowTunnel1.z, 'Bow tunnel 1'));
  g.add(marker('thr_bowTunnel2', T.bowTunnel2.x, 0, T.bowTunnel2.z, 'Bow tunnel 2'));
  for (const [key, label] of [['sternAzimuthPort', 'Azimuth port'], ['sternAzimuthStbd', 'Azimuth stbd']]) {
    const p = T[key];
    g.add(marker('thr_' + key, p.x, p.y, S.bottomZAt(p.x, p.y) + 1.5, label));
  }
  return g;
}

// =============================================================
export function createDpEquipment() {
  const M = materials();
  const group = new THREE.Group();
  group.name = 'DpEquipment';
  const fanbeam = createFanbeam(M);
  group.add(fanbeam.group, createMarkers());
  return { group, fanbeam };
}
