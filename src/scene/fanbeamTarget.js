// =============================================================
// fanbeamTarget.js — the reflector the ship's Fanbeam laser aims at.
// A real Fanbeam target is a tall cylinder of prisms (or reflective
// tape) fixed on the platform, facing the area where ships work.
// It sits on the platform's south face (the side the PSV works on).
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nedToWorld } from '../utils/coords.js';

export function createFanbeamTarget(scene) {
  const p = CONFIG.platform, t = CONFIG.fanbeamTarget;
  const g = new THREE.Group();
  g.name = 'fanbeamTarget';
  g.userData = { label: 'Fanbeam target', isLabelled: true };

  // Prism cylinder: silver with a slight glow so it shows up from the ship
  const prismMat = new THREE.MeshStandardMaterial({
    color: 0xf2f2f2, emissive: 0x332a10, roughness: 0.15, metalness: 0.9,
  });
  const prisms = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 24), prismMat);
  g.add(prisms);
  // Yellow-black striped backing board and bracket, so it is easy to spot
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.4, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xffcc00, roughness: 0.6 }));
  board.position.z = -0.3;                        // behind the prisms (world -z = North = towards the platform)
  g.add(board);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.6, roughness: 0.4 }));
  arm.position.set(0, -0.6, -0.6);
  g.add(arm);

  // Position: platform centre + offsets (north/east/up), in world axes.
  // No rotation needed: the prisms face South, towards the working area.
  nedToWorld(p.north + t.northOffset, p.east + t.eastOffset, t.up, g.position);
  scene.add(g);
  return g;
}
