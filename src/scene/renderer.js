// renderer.js — creates the WebGL renderer and the empty 3D scene.
// From Level 10 the 3D view fills its container (#viewport, the left two-thirds
// of the screen), not the whole window: the DP console takes the right third.

import * as THREE from 'three';

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });

  // Sharp on high-DPI screens, but capped at 2x so a laptop GPU is not overloaded
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);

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

// Calls onResize(width, height) now and whenever the 3D area changes size
export function handleResize(renderer, onResize) {
  const container = renderer.domElement.parentElement;
  const apply = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h);
    onResize(w, h);
  };
  window.addEventListener('resize', apply);
  apply();
}
