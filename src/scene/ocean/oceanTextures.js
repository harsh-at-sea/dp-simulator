// =============================================================
// oceanTextures.js — procedural tileable normal map and two-scale
// cellular/Voronoi foam textures generated in code.
//
// In simple English:
// We build a height field from many tiny sine waves that each fit an
// exact whole number of times across the square image (so there are no
// seams when it repeats). Then we convert the slopes into RGB normal
// colours (red = X slope, green = Y slope, blue = upward).
// We also generate two seamless cellular/bubble foam maps (coarse
// broken patches and fine lacy bubbles) so whitecaps have real edges.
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
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a seamless two-channel cellular/Voronoi + bubble foam DataTexture:
 *   R = coarse Voronoi cell foam (broken whitecap patches)
 *   G = fine cellular bubble lace (edges and trailing foam)
 *   B = directional streak noise
 *   A = combined alpha mask
 */
export function makeFoamTextures(size = 256) {
  const cells = 16;
  const ptsX = new Float32Array(cells * cells);
  const ptsY = new Float32Array(cells * cells);

  let seed = 88421;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const idx = j * cells + i;
      ptsX[idx] = i + 0.15 + rand() * 0.7;
      ptsY[idx] = j + 0.15 + rand() * 0.7;
    }
  }

  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const gy = (y / size) * cells;
    const cy = Math.floor(gy);
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cells;
      const cx = Math.floor(gx);

      let d1 = 999;
      let d2 = 999;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = (cy + dy + cells) % cells;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = (cx + dx + cells) % cells;
          const px = cx + dx + (ptsX[ny * cells + nx] - Math.floor(ptsX[ny * cells + nx]));
          const py = cy + dy + (ptsY[ny * cells + nx] - Math.floor(ptsY[ny * cells + nx]));
          const dist = Math.hypot(gx - px, gy - py);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }

      const edge = Math.max(0, 1 - Math.min(1, (d2 - d1) * 3.6));
      const bubble = Math.pow(edge, 1.45);
      const cellFill = Math.max(0, 1 - Math.min(1, d1 * 1.35));

      // Fine secondary bubble lace using wrapped trig interference
      const p1 = Math.sin((x / size) * Math.PI * 2 * 19 + edge * 5.0);
      const p2 = Math.cos((y / size) * Math.PI * 2 * 23 - cellFill * 4.0);
      const lace = Math.max(0, Math.min(1, (p1 * p2 * 0.5 + 0.5) * (0.45 + 0.75 * bubble)));

      // Streaked grain along X
      const streak = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.sin((y / size) * Math.PI * 2 * 32 + cellFill * 3.2)));

      const i = (y * size + x) * 4;
      data[i] = Math.round(Math.min(1, cellFill * 0.7 + bubble * 0.55) * 255);
      data[i + 1] = Math.round(Math.min(1, lace * 0.85 + bubble * 0.35) * 255);
      data[i + 2] = Math.round(streak * 255);
      data[i + 3] = Math.round(Math.min(1, bubble * 0.75 + lace * 0.45) * 255);
    }
  }

  const foamMap = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  foamMap.wrapS = foamMap.wrapT = THREE.RepeatWrapping;
  foamMap.magFilter = THREE.LinearFilter;
  foamMap.minFilter = THREE.LinearMipmapLinearFilter;
  foamMap.generateMipmaps = true;
  foamMap.needsUpdate = true;

  return foamMap;
}

