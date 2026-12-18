// =============================================================
// buoy.js — a yellow marker buoy at the origin (North 0, East 0).
// It stays fixed, so when the ship drifts you can see by how much.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nedToWorld } from '../utils/coords.js';

export function createBuoy(scene) {
  const c = CONFIG.buoy;
  const r = c.diameter / 2;
  const group = new THREE.Group();
  group.name = 'Buoy';

  const yellow = new THREE.MeshStandardMaterial({ color: 0xffd000, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });

  // Body: a cylinder, 1 m under water and partly above
  const bodyHeight = 1 + c.heightAboveWater * 0.55;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, bodyHeight, 20), yellow);
  body.position.y = bodyHeight / 2 - 1;
  group.add(body);

  // Small mast on top
  const mastHeight = c.heightAboveWater * 0.45;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, mastHeight, 6), dark);
  mast.position.y = body.position.y + bodyHeight / 2 + mastHeight / 2;
  group.add(mast);

  // Yellow X topmark (special-mark buoy)
  for (const angle of [Math.PI / 4, -Math.PI / 4]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), yellow);
    bar.rotation.z = angle;
    bar.position.y = c.heightAboveWater - 0.05;
    group.add(bar);
  }

  nedToWorld(c.north, c.east, 0, group.position);
  scene.add(group);
  return group;
}
