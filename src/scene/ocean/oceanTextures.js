// =============================================================
// oceanTextures.js — procedural tileable normal map for small ripples.
//
// In simple English:
// We build a height field from many tiny sine waves that each fit an
// exact whole number of times across the square image (so there are no
// seams when it repeats). Then we convert the slopes into RGB normal
// colours (red = X slope, green = Y slope, blue = upward).
// =============================================================

import * as THREE from 'three';

export function makeRippleNormalMap(size = 256, waveCount = 70) {
  const heights = new Float32Array(size * size);

  let seed = 12345;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  for (let w = 0; w < waveCount; w++) {
    let kx = Math.round((rand() * 2 - 1) * 28);
    let ky = Math.round((rand() * 2 - 1) * 28);
    if (kx === 0 && ky === 0) kx = 1;
    const k = Math.hypot(kx, ky);
    const amp = 1 / k;
    const phase = rand() * Math.PI * 2;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const a = (2 * Math.PI * (kx * x + ky * y)) / size + phase;
        heights[y * size + x] += amp * Math.sin(a);
      }
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 3.0;
  const h = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      data[i] = ((-dx * invLen) * 0.5 + 0.5) * 255;
      data[i + 1] = ((-dy * invLen) * 0.5 + 0.5) * 255;
      data[i + 2] = (invLen * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

