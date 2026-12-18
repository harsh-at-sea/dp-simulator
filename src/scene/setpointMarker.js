// =============================================================
// setpointMarker.js — shows the DP setpoint on the water (Level 9).
//   cyan ring + arrow : the operator's setpoint (position + heading)
//   small yellow ring : the target the DP is following right now
//                       (it walks to the setpoint at 0.3 m/s)
// Hidden when DP is off. Rides on the waves.
// =============================================================

import * as THREE from 'three';
import { nedToWorld } from '../utils/coords.js';
import { DEG2RAD } from '../utils/units.js';

function ringWithArrow(colour, radius, arrowLength) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.5, radius, 48), mat);
  ring.rotation.x = -Math.PI / 2;
  g.add(ring);
  if (arrowLength) {
    // heading arrow, pointing North (-z) before the group is turned
    const s = new THREE.Shape();
    s.moveTo(-0.6, 0); s.lineTo(0.6, 0); s.lineTo(0.6, arrowLength - 4); s.lineTo(2, arrowLength - 4);
    s.lineTo(0, arrowLength); s.lineTo(-2, arrowLength - 4); s.lineTo(-0.6, arrowLength - 4); s.closePath();
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
    arrow.rotation.x = -Math.PI / 2;
    g.add(arrow);
  }
  g.renderOrder = 4;
  return g;
}

export function createSetpointMarker(scene) {
  const setpoint = ringWithArrow(0x4fe3ff, 7, 16);
  const target = ringWithArrow(0xffd34d, 3, 0);
  scene.add(setpoint, target);

  // dpState = controller state; seaHeight(x, z) = wave height
  function update(dpState, seaHeight) {
    const on = dpState.mode !== 'OFF';
    setpoint.visible = target.visible = on;
    if (!on) return;
    const place = (obj, p) => {
      nedToWorld(p.north, p.east, 0, obj.position);
      obj.position.y = seaHeight(obj.position.x, obj.position.z) + 0.35;
      obj.rotation.y = -p.headingDeg * DEG2RAD;
    };
    place(setpoint, dpState.setpoint);
    place(target, dpState.target);
    target.visible = Math.hypot(dpState.setpoint.north - dpState.target.north, dpState.setpoint.east - dpState.target.east) > 0.5;
  }

  return { update };
}
