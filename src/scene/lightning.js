// =============================================================
// lightning.js — lightning flashes in a storm (visual only).
//
// From the storm wave height up (config.graphics.lightning.startHs), every
// 6-20 s a bolt strikes the sea a few kilometres away. One strike =
// 2 or 3 quick flickers in about half a second:
//   - a jagged white bolt from the cloud base down to the sea,
//   - the whole scene lights up (the soft sky light and the exposure jump up).
// No new lights are added: a new light would make Three.js rebuild every
// shader and the picture would freeze for a moment.
// No thunder sound (kept simple).
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

export function createLightning(scene, skyParts, renderer, sea) {
  const L = CONFIG.graphics.lightning;
  let enabled = CONFIG.graphics.effects.lightning;
  let wait = L.minGapSeconds, t = -1, flickers = [];
  let strikes = 0;

  const mat = new THREE.MeshBasicMaterial({
    color: 0xdfe8ff, transparent: true, opacity: 0, fog: false, toneMapped: false,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  bolt.frustumCulled = false;
  bolt.visible = false;
  scene.add(bolt);

  // A jagged path from the cloud base to the sea, plus 2-3 short branches.
  // Each piece is a flat ribbon turned to face the camera.
  function buildBolt(camera) {
    const ang = Math.random() * Math.PI * 2;
    const dist = L.minDistance + Math.random() * (L.maxDistance - L.minDistance);
    const base = new THREE.Vector3(camera.position.x + Math.sin(ang) * dist, 0, camera.position.z + Math.cos(ang) * dist);
    const toCam = new THREE.Vector3().subVectors(camera.position, base).setY(0).normalize();
    const side = new THREE.Vector3(-toCam.z, 0, toCam.x);       // across the line of sight
    const pts = [];
    const steps = 14;
    let x = 0;
    for (let i = 0; i <= steps; i++) {
      x += (Math.random() - 0.5) * 120;
      pts.push(base.clone().addScaledVector(side, x).setY(L.cloudHeight * (1 - i / steps)));
    }
    const pieces = [{ pts, width: L.boltWidth }];
    for (let b = 0; b < 3; b++) {                                  // branches off the main bolt
      const start = 2 + Math.floor(Math.random() * 8), dir = Math.random() < 0.5 ? -1 : 1;
      const br = [pts[start].clone()];
      for (let i = 1; i < 5; i++) br.push(br[i - 1].clone().addScaledVector(side, dir * (40 + Math.random() * 60)).setY(br[i - 1].y - L.cloudHeight / steps));
      pieces.push({ pts: br, width: L.boltWidth * 0.5 });
    }
    const pos = [];
    for (const { pts: p, width } of pieces) {
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], c = p[i + 1], h = width / 2;
        const a1 = a.clone().addScaledVector(side, -h), a2 = a.clone().addScaledVector(side, h);
        const c1 = c.clone().addScaledVector(side, -h), c2 = c.clone().addScaledVector(side, h);
        pos.push(...a1.toArray(), ...a2.toArray(), ...c2.toArray(), ...a1.toArray(), ...c2.toArray(), ...c1.toArray());
      }
    }
    bolt.geometry.dispose();
    bolt.geometry = new THREE.BufferGeometry();
    bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }

  // Every frame, AFTER atmosphere.update (which sets the normal light levels)
  function update(dt, camera, Hs, underwater) {
    const stormy = enabled && Hs >= L.startHs;
    if (t < 0) {                                       // waiting for the next strike
      bolt.visible = false;
      sea.setFlash(0);
      if (!stormy) { wait = Math.max(wait, L.minGapSeconds * 0.5); return; }
      wait -= dt;
      if (wait > 0) return;
      buildBolt(camera);
      strikes++;
      const n = 2 + Math.floor(Math.random() * 2);   // 2 or 3 flickers
      flickers = [];
      for (let i = 0, s = 0; i < n; i++) { flickers.push([s, s + 0.06 + Math.random() * 0.05]); s += 0.12 + Math.random() * 0.12; }
      t = 0;
    }
    const t0 = t;
    t += dt;
    // A flicker shows if it happened at any moment during this frame (so a slow laptop does not miss it)
    const on = flickers.some(([a, b]) => b >= t0 && a <= t);
    const end = flickers[flickers.length - 1][1];
    const flash = on ? 1 : 0;
    bolt.visible = on && !underwater;
    mat.opacity = flash;
    skyParts.fill.intensity += flash * L.flashFill;
    renderer.toneMappingExposure += flash * L.flashExposure;
    sea.setFlash(flash);
    if (t > end) { t = -1; wait = L.minGapSeconds + Math.random() * (L.maxGapSeconds - L.minGapSeconds); }
  }

  return {
    update,
    setEnabled: (on) => { enabled = on; if (!on) { t = -1; bolt.visible = false; sea.setFlash(0); } },
    strikes: () => strikes,
    strikeNow: () => { wait = 0; },                     // for testing: next frame strikes (if stormy)
  };
}
