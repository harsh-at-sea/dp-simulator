// =============================================================
// platformLights.js — the platform lit up at dusk and night (Level 12).
// Visual only; part of the deckLights switch.
//   - warm deck lights along the edges of the three deck levels
//     (15, 25 and 35 m above the sea), drawn as one cloud of glowing points
//   - red obstruction lights on top of the tallest structures (derricks),
//     found automatically from the model (anything reaching above 70 m)
//   - two real lamps that light the topsides (not on Low quality)
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { glowTexture } from './shipLights.js';

export function createPlatformLights(platform) {
  const P = CONFIG.platform;
  const tex = glowTexture();
  const group = new THREE.Group();
  platform.add(group);                        // platform axes: x East, y up, z South, origin at its centre

  // ---------- Deck edge lights ----------
  const pos = [], col = [];
  const hx = P.deckEastWest / 2 + 0.6, hz = P.deckNorthSouth / 2 + 0.6, step = 6;
  const warm = new THREE.Color(0xffd48a);
  for (const y of P.deckLevels) {
    for (let x = -hx; x <= hx; x += step) for (const z of [-hz, hz]) { pos.push(x, y + 0.8, z); col.push(warm.r, warm.g, warm.b); }
    for (let z = -hz + step; z < hz; z += step) for (const x of [-hx, hx]) { pos.push(x, y + 0.8, z); col.push(warm.r, warm.g, warm.b); }
  }

  // ---------- Red obstruction lights on the tallest parts ----------
  platform.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(platform.matrixWorld).invert();
  const box = new THREE.Box3(), c = new THREE.Vector3();
  const red = new THREE.Color(0xff2a1a);
  const tops = [];
  platform.traverse((o) => {
    if (!o.isMesh || o.parent === group) return;
    box.setFromObject(o);
    if (box.max.y < 70 || box.max.y - box.min.y > 120) return;
    box.getCenter(c); c.y = box.max.y + 0.6;
    c.applyMatrix4(inv);
    if (tops.every((t) => t.distanceTo(c) > 6)) tops.push(c.clone());
  });
  for (const t of tops.slice(0, 6)) { pos.push(t.x, t.y, t.z); col.push(red.r, red.g, red.b); }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    map: tex, size: 3.2, vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  group.add(points);

  // ---------- Two lamps lighting the topsides ----------
  const lamps = [[-12, 42, 30], [14, 42, 30]].map(([x, y, z]) => {
    const l = new THREE.PointLight(0xffd8a0, 0, 140, 2);
    l.position.set(x, y, z);
    group.add(l);
    return l;
  });

  let enabled = CONFIG.graphics.effects.deckLights, realLamps = true;
  function update(dark, gain = 1) {
    points.material.color.setScalar(gain);
    const on = enabled && dark > 0.2;
    group.visible = on;
    points.material.opacity = Math.min(1, dark * 1.2);
    // (lamps stay in the scene and only dim to 0: switching a light on/off would make every
    //  material recompile and the picture stutter; Low quality removes them once)
    for (const l of lamps) { l.visible = realLamps; l.intensity = on ? 2600 * dark * gain : 0; }
  }

  return { update, setEnabled: (on) => { enabled = on; }, setLamps: (on) => { realLamps = on; }, obstructionLights: tops.length };
}
