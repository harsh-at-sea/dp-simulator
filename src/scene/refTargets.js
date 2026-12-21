// =============================================================
// refTargets.js — what the CyScan and the HPR "look at" (21 Dec 2026).
//
//   CyScan target : a tall cylinder of glass prisms on the platform's south
//                   face (west end). The spinning laser on the ship's bridge
//                   roof measures the range and bearing to it.
//   HPR transponder: a yellow acoustic beacon in a frame on the seabed, 100 m
//                   down. The transducer under the hull "pings" it with sound
//                   and measures where it is.
// Visual only; the positions come from config.js (cyscanTarget, hprTransponder),
// the same numbers the sensors use.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nedToWorld } from '../utils/coords.js';

export function createCyscanTarget(scene) {
  const p = CONFIG.platform, t = CONFIG.cyscanTarget;
  const g = new THREE.Group();
  g.name = 'cyscanTarget';
  g.userData = { label: 'CyScan target', isLabelled: true };
  const prismMat = new THREE.MeshStandardMaterial({ color: 0xe8f4ff, emissive: 0x10202a, roughness: 0.1, metalness: 0.95 });
  const prisms = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.4, 24), prismMat);
  const caps = new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.5 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 20), caps);
  top.position.y = 0.74;
  const bot = top.clone();
  bot.position.y = -0.74;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.0),
    new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: 0.6, roughness: 0.4 }));
  arm.position.set(0, -0.8, -0.5);
  g.add(prisms, top, bot, arm);
  nedToWorld(p.north + t.northOffset, p.east + t.eastOffset, t.up, g.position);
  scene.add(g);
  return g;
}

export function createHprTransponder(scene) {
  const t = CONFIG.hprTransponder;
  const g = new THREE.Group();
  g.name = 'hprTransponder';
  g.userData = { label: t.label, isLabelled: true };
  const yellow = new THREE.MeshStandardMaterial({ color: 0xf2c21b, roughness: 0.45 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff6a13, roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x4d5358, metalness: 0.6, roughness: 0.5 });
  // tripod frame standing on the seabed
  const top = new THREE.Vector3(0, 1.05, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const foot = new THREE.Vector3(Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75);
    const d = new THREE.Vector3().subVectors(top, foot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, d.length(), 8), steel);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    leg.position.copy(foot).addScaledVector(d, 0.5);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12), steel);
    pad.position.copy(foot).y = 0.02;
    g.add(leg, pad);
  }
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.1, 16), yellow);   // transponder
  body.position.y = 1.55;                                                                   // stands on the tripod top
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10), orange);            // acoustic head, facing up
  head.position.y = 2.15;
  const float = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 10, 24), orange);      // buoyancy collar
  float.rotation.x = Math.PI / 2;
  float.position.y = 1.85;
  g.add(body, head, float);
  nedToWorld(t.north, t.east, -CONFIG.environment.waterDepth, g.position);
  scene.add(g);
  return g;
}
