// =============================================================
// trail.js — a yellow line on the water showing where the ship
// has been in the last 2 minutes (Level 5).
// One point is stored every second in a "ring buffer": when it is
// full, the oldest point is overwritten. The line is redrawn from
// the oldest point to the newest, ending at the ship's present position.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nedToWorld } from '../utils/coords.js';

export function createTrail(scene) {
  const T = CONFIG.trail;
  const n = Math.round(T.seconds / T.sampleEvery);          // stored points (120)
  const stored = [];                                        // { north, east }, oldest first
  const positions = new Float32Array((n + 1) * 3);          // + 1 for the live point at the ship
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: T.colour, transparent: true, opacity: 0.85 }));
  line.frustumCulled = false;
  line.name = 'trackTrail';
  scene.add(line);

  let timer = 0;
  const v = new THREE.Vector3();

  // Call every frame with the ship state, the frame time and the sea height function (Level 7)
  function update(dt, ship, seaHeight) {
    timer += dt;
    if (timer >= T.sampleEvery || stored.length === 0) {
      timer = 0;
      stored.push({ north: ship.north, east: ship.east });
      if (stored.length > n) stored.shift();
    }
    const all = [...stored, ship];
    all.forEach((p, i) => {
      nedToWorld(p.north, p.east, 0, v);
      v.y = (seaHeight ? seaHeight(v.x, v.z) : CONFIG.environment.seaLevel) + T.heightAboveSea;   // ride on the waves
      positions[i * 3] = v.x; positions[i * 3 + 1] = v.y; positions[i * 3 + 2] = v.z;
    });
    geo.setDrawRange(0, all.length);
    geo.attributes.position.needsUpdate = true;
  }

  function clear() { stored.length = 0; timer = 0; }

  return { update, clear };
}
