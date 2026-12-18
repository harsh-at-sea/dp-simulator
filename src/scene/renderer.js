// renderer.js — creates the WebGL renderer and the empty 3D scene.

import * as THREE from 'three';

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });

  // Sharp on high-DPI screens, but capped at 2x so a laptop GPU is not overloaded
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  // Film-like tone mapping: bright sun glitter does not turn into flat white
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.55;

  // Shadows (soft edges). Only objects with castShadow / receiveShadow take part.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  container.appendChild(renderer.domElement);
  return renderer;
}

export function createScene() {
  return new THREE.Scene();
}

// Calls onResize(width, height) whenever the browser window changes size
export function handleResize(renderer, onResize) {
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    onResize(w, h);
  });
}
