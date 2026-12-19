// =============================================================
// spray.js — bow spray (Level 12). Visual only; switch: bowSpray.
// Two points at the bow (port and starboard, near the forecastle deck edge)
// are checked every frame against the wave surface under them:
//   gap  = how high the deck edge is above the water there
//   rise = how fast the water is coming up towards it (m/s)
// When the bow slams into a rising wave (rise fast AND the crest close to the
// deck), a burst of white droplets is thrown up and out, blown downwind, and
// falls back under gravity.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createShipFrame } from '../utils/coords.js';

export function createSpray(scene, vesselRoot) {
  const S = CONFIG.graphics.spray;
  let enabled = CONFIG.graphics.effects.bowSpray;

  // Bow points in ship axes (x fwd, y stbd, z down): forecastle deck edge near the stem
  const frame = createShipFrame();
  vesselRoot.add(frame);
  const sides = [-1, 1].map((s) => {
    const o = new THREE.Object3D();
    o.position.set(34, s * 5.2, -1.5);        // 1.5 m above the waterline, on the flare of the bow
    frame.add(o);
    return { o, side: s, prevGap: null, cooldown: 0 };
  });

  let max = 0, pts = null, vel = null, life = null, next = 0;
  const geo = new THREE.BufferGeometry();
  const mat = new THREE.PointsMaterial({ map: dot(), size: 0.9, color: 0xeef6fa, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  function build(count) {
    max = count; next = 0;
    pts = new Float32Array(count * 3); vel = new Float32Array(count * 3); life = new Float32Array(count);
    for (let i = 0; i < count; i++) pts[i * 3 + 1] = -1000;     // parked far below until used
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  }

  const p = new THREE.Vector3(), out = new THREE.Vector3(), q = new THREE.Quaternion();
  let slams = 0;

  // windE, windN: wind velocity towards (m/s); elevation(x, z) = sea surface height there
  function update(dt, elevation, windN, windE) {
    points.visible = enabled && max > 0;
    if (!points.visible) return;
    vesselRoot.getWorldQuaternion(q);
    for (const b of sides) {
      b.o.getWorldPosition(p);
      const gap = p.y - elevation(p.x, p.z);              // deck edge height above the water
      const rise = b.prevGap === null ? 0 : (b.prevGap - gap) / Math.max(dt, 1e-3);
      b.prevGap = gap;
      b.cooldown -= dt;
      if (rise > S.minRelativeSpeed && gap < S.maxGapToDeck && b.cooldown <= 0) {
        b.cooldown = 0.8;
        slams++;
        const n = Math.floor(max * S.burstSize * Math.min(1.5, rise / 3));
        out.set(b.side, 0, 0).applyQuaternion(q);         // outward from the ship's side (model x = starboard)
        for (let i = 0; i < n; i++) {
          const k = next; next = (next + 1) % max;
          pts[k * 3] = p.x + (Math.random() - 0.5) * 3; pts[k * 3 + 1] = p.y - 0.5; pts[k * 3 + 2] = p.z + (Math.random() - 0.5) * 3;
          const sOut = 2 + Math.random() * 5, up = 3 + Math.random() * (3 + rise * 1.5);
          vel[k * 3] = out.x * sOut + windE * 0.3 + (Math.random() - 0.5) * 2;
          vel[k * 3 + 1] = up;
          vel[k * 3 + 2] = out.z * sOut - windN * 0.3 + (Math.random() - 0.5) * 2;
          life[k] = S.particleLife * (0.6 + 0.4 * Math.random());
        }
      }
    }
    // Move every live droplet
    for (let k = 0; k < max; k++) {
      if (life[k] <= 0) continue;
      life[k] -= dt;
      if (life[k] <= 0) { pts[k * 3 + 1] = -1000; continue; }
      vel[k * 3 + 1] -= 9.81 * dt;
      vel[k * 3] += windE * 0.4 * dt; vel[k * 3 + 2] -= windN * 0.4 * dt;   // blown downwind
      pts[k * 3] += vel[k * 3] * dt; pts[k * 3 + 1] += vel[k * 3 + 1] * dt; pts[k * 3 + 2] += vel[k * 3 + 2] * dt;
    }
    geo.attributes.position.needsUpdate = true;
  }

  return { build, update, setEnabled: (on) => { enabled = on; }, slams: () => slams };
}

// Soft round dot for each droplet
function dot() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.4)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
