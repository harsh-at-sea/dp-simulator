// =============================================================
// dpEquipment.js — DP position-reference equipment on deck:
//
//   fanbeam  : laser unit on the bridge roof. Its head turns to keep
//              pointing at the reflector on the platform (that is how a
//              real Fanbeam measures range and bearing to the target).
//   tautwire : davit on the starboard side, a winch drum, the wire and a
//              clump weight that can be lowered to the seabed. In Level 8
//              the wire's angle gives the ship's position over the weight.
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
const TW = CONFIG.tautWire;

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

// ---------- Taut wire ----------
function createTautWire(M) {
  const g = new THREE.Group();
  g.name = 'tautwire';
  g.userData = { label: TW.label, isLabelled: true };
  const bars = new Batch(unitBar(), M.yellow, 'tautwireSteel');

  const x = TW.x;
  const deckZ = S.deckZ(x);                                  // cargo deck, z = -2.0
  const sideY = S.halfBreadthAt(x, S.topZ(x));               // ship's side at the bulwark top
  const colY = sideY - 1.3;                                  // davit column stands inboard of the cargo rail
  const tipY = sideY + TW.outreach;
  const tipZ = -TW.boomTipAboveWL;

  // Davit: column, boom out over the side, and a brace
  bars.bar(V(x, colY, deckZ), V(x, colY, tipZ + 0.3), 0.16);
  bars.bar(V(x, colY, tipZ + 0.2), V(x, tipY, tipZ), 0.11);
  bars.bar(V(x, colY, deckZ - 1.6), V(x, colY + (tipY - colY) * 0.55, tipZ + 0.12), 0.07);
  g.add(boxMesh(0.8, 0.8, 0.08, x, colY, deckZ - 0.04, M.yellow));     // foot plate

  // Sheave at the boom tip, with the angle-measuring head (gimbal) under it
  const sheave = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 20), M.grey);
  sheave.position.set(x, tipY, tipZ - 0.05);
  g.add(sheave);
  const head = boxMesh(0.3, 0.3, 0.35, x, tipY, tipZ + 0.3, M.darkGrey);
  head.name = 'tautwireHead';
  g.add(head);

  // Winch: drum (axis along the ship) in a frame, with a motor
  const drumY = colY - 1.3, drumZ = deckZ - 0.75;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 24), M.darkGrey);
  drum.rotation.z = Math.PI / 2;                             // cylinder axis -> ship x
  drum.position.set(x, drumY, drumZ);
  drum.name = 'tautwireDrum';
  g.add(drum);
  for (const dx of [-0.5, 0.5]) g.add(boxMesh(0.08, 1.2, 1.3, x + dx, drumY, deckZ - 0.65, M.yellow));
  g.add(boxMesh(0.6, 0.6, 0.6, x + 0.85, drumY, deckZ - 0.3, M.grey));   // hydraulic motor
  // Wire from the drum up to the boom root and out to the sheave
  bars.bar(V(x, drumY, drumZ - 0.45), V(x, colY, tipZ + 0.2), 0.012);

  // The hanging wire and the clump weight (these move)
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), M.black);
  wire.rotation.x = Math.PI / 2;                             // cylinder axis -> ship z (vertical)
  g.add(wire);
  const weight = new THREE.Group();
  weight.name = 'tautwireWeight';
  weight.add(vCylinder(TW.weightDiameter / 2, TW.weightDiameter / 2, 0.55, 0, 0, 0.1, M.black, 20));
  weight.add(vCylinder(0.05, 0.05, 0.2, 0, 0, -0.1, M.grey, 8));       // lifting eye
  g.add(weight);
  g.add(bars.build());

  // State: wire length paid out below the sheave
  const stowedLength = 0.9;
  const seabedZ = CONFIG.environment.waterDepth;              // seabed depth below WL (z down)
  const fullLength = seabedZ - tipZ - 0.65;                   // weight resting on the seabed
  let length = stowedLength;
  let target = stowedLength;
  let anchorLocal = null;       // Level 8: landing point on the seabed, in this group's axes (set every frame)
  const tip = new THREE.Vector3(x, tipY, tipZ);
  const down = new THREE.Vector3(0, 0, 1);
  const dir = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  function place() {
    if (anchorLocal && length >= fullLength - 0.01) {
      // Weight stays where it landed; the wire runs at an angle from the sheave down to it
      weight.position.copy(anchorLocal);
      dir.subVectors(anchorLocal, tip);
      const L = dir.length();
      wire.quaternion.setFromUnitVectors(yAxis, dir.normalize());
      wire.scale.set(1, L, 1);
      wire.position.copy(tip).addScaledVector(dir, L / 2);
      return;
    }
    weight.position.set(x, tipY, tipZ + length);
    wire.quaternion.setFromUnitVectors(yAxis, down);
    wire.scale.set(1, length, 1);
    wire.position.set(x, tipY, tipZ + length / 2);
  }
  place();

  function toggle() { target = target > stowedLength ? stowedLength : fullLength; }
  function lower() { target = fullLength; }
  function raise() { target = stowedLength; }
  // anchorWorld: THREE.Vector3 of the landed weight (world), or null
  function setAnchorWorld(anchorWorld) {
    if (!anchorWorld) { anchorLocal = null; return; }
    g.updateWorldMatrix(true, false);
    anchorLocal = g.worldToLocal(anchorWorld.clone());
    place();
  }
  function update(dt) {
    if (length === target) return;
    const step = TW.lowerSpeed * dt;
    length = length < target ? Math.min(target, length + step) : Math.max(target, length - step);
    drum.rotation.x += (length < target ? 1 : -1) * step / 0.45;  // drum turns as wire pays out
    place();
  }
  const status = () => ({
    deployed: length >= fullLength - 0.01,
    stowed: length <= stowedLength + 0.01,
    wireLength: length,
    weightDepth: tipZ + length,
    lowering: target > length, raising: target < length,
  });
  const headLever = { x, y: tipY, z: tipZ };     // sheave position in ship axes (for the sensor)
  return { group: g, toggle, lower, raise, update, status, setAnchorWorld, headLever };
}

// ---------- Markers for parts you cannot see (inside the ship) ----------
function createMarkers() {
  const g = new THREE.Group();
  g.name = 'dpMarkers';
  for (const key of ['gyro1', 'gyro2', 'gyro3', 'mru1', 'mru2']) {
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
  const tautWire = createTautWire(M);
  group.add(fanbeam.group, tautWire.group, createMarkers());
  return { group, fanbeam, tautWire };
}
