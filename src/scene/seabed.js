// =============================================================
// seabed.js — a flat sandy seabed at the water depth in config.js.
// The taut wire weight lands on it, and the jacket legs stand on it.
// (Only visible in the underwater view; the water fog hides it beyond ~75 m.)
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

export function createSeabed(scene) {
  // Sand texture: light speckles and ripples drawn on a canvas
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#8a7a5a';
  g.fillRect(0, 0, 256, 256);
  let seed = 3;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,230,0.12)';
    g.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  g.strokeStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 256; y += 16) {          // sand ripples
    g.beginPath();
    for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + 3 * Math.sin(x / 20));
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(200, 200);                    // one tile = 10 m

  const seabed = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 2000),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 1.0, metalness: 0 })
  );
  seabed.rotation.x = -Math.PI / 2;            // lie flat, facing up
  seabed.position.y = -CONFIG.environment.waterDepth;
  seabed.name = 'seabed';
  seabed.receiveShadow = false;
  scene.add(seabed);
  return seabed;
}
