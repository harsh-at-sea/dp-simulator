// =============================================================
// rain.js — rain streaks (Level 12). Visual only; switch: rain.
// Rain starts at Rough weather (Hs 2.5 m) and is heaviest in a storm.
// The drops live in a box around the camera (so rain is everywhere you
// look, for little cost), fall at 9 m/s and lean with the wind.
// Each drop is a short line; the number of drops comes from the quality setting.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

export function createRain(scene) {
  const R = CONFIG.graphics.rain;
  let max = 0, drops = null, mesh = null;
  let enabled = CONFIG.graphics.effects.rain;

  // (Re)build for a number of drops (quality setting)
  function build(count) {
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
    max = count;
    drops = new Float32Array(count * 3);                // x, y, z of each drop (relative to the box)
    for (let i = 0; i < count; i++) {
      drops[i * 3] = (Math.random() - 0.5) * R.boxSize;
      drops[i * 3 + 1] = Math.random() * R.boxHeight;
      drops[i * 3 + 2] = (Math.random() - 0.5) * R.boxSize;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
    mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xc8d4dc, transparent: true, opacity: 0.35, depthWrite: false }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  // Called every frame. windN / windE: wind velocity towards (m/s, world North / East)
  // light = brightness of the sky; clear = no drops closer than this (the camera is indoors)
  function update(dt, camera, Hs, windN, windE, underwater, light = 1, clear = 0) {
    const amount = Math.min(1, Math.max(0, (Hs - R.startHs) / (R.fullHs - R.startHs)));
    const show = enabled && mesh && amount > 0 && !underwater;
    if (mesh) mesh.visible = show;
    if (!show) return;
    const n = Math.max(1, Math.floor(max * (0.25 + 0.75 * amount)));   // light rain at first, heavy in a storm
    mesh.geometry.setDrawRange(0, n * 2);
    mesh.material.opacity = 0.10 + 0.14 * amount; mesh.material.color.setScalar(light);
    // Drops move with the wind (world x = East, z = -North)
    const vx = windE * 0.6, vz = -windN * 0.6, vy = -R.fallSpeed;
    const len = R.streakLength / R.fallSpeed;            // streak = the path over this many seconds
    const pos = mesh.geometry.attributes.position.array;
    const half = R.boxSize / 2, cx = camera.position.x, cy = camera.position.y - R.boxHeight * 0.4, cz = camera.position.z;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      drops[j] += vx * dt; drops[j + 1] += vy * dt; drops[j + 2] += vz * dt;
      if (drops[j + 1] < 0) drops[j + 1] += R.boxHeight;            // fell out of the box: back to the top
      if (drops[j] < -half) drops[j] += R.boxSize; else if (drops[j] > half) drops[j] -= R.boxSize;
      if (drops[j + 2] < -half) drops[j + 2] += R.boxSize; else if (drops[j + 2] > half) drops[j + 2] -= R.boxSize;
      const x = cx + drops[j], y = cy + drops[j + 1], z = cz + drops[j + 2];
      const k = i * 6;
      if (clear && Math.abs(drops[j]) < clear && Math.abs(drops[j + 2]) < clear) { pos.fill(-9999, k, k + 6); continue; }
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      pos[k + 3] = x - vx * len; pos[k + 4] = y - vy * len; pos[k + 5] = z - vz * len;
    }
    mesh.geometry.attributes.position.needsUpdate = true;
  }

  return { build, update, setEnabled: (on) => { enabled = on; } };
}
