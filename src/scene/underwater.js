// =============================================================
// underwater.js — switches the look when the camera goes below
// the sea surface: blue fog, no sky, and the surface seen from below.
// Works for every camera, including the orbit camera if you
// drag it under the water.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

export function createUnderwater(scene, skyParts) {
  const above = { ...CONFIG.fog };   // Level 12: atmosphere.js changes these for storm and night (setAboveFog)
  const below = CONFIG.underwater;

  // Normal haze above water
  scene.fog = new THREE.Fog(above.colour, above.near, above.far);
  const aboveColour = new THREE.Color(above.colour);
  const belowColour = new THREE.Color(below.colour);

  // The Water mirror is one-sided (only visible from above).
  // This second plane faces DOWN, so it is only visible from below.
  const underside = new THREE.Mesh(
    new THREE.PlaneGeometry(CONFIG.sea.size, CONFIG.sea.size),
    new THREE.MeshBasicMaterial({
      color: below.surfaceColour,
      transparent: true,
      opacity: below.surfaceOpacity,
      depthWrite: false,
    })
  );
  underside.rotation.x = Math.PI / 2;                    // face downwards
  underside.position.y = CONFIG.environment.seaLevel - 0.05;
  scene.add(underside);

  let isUnder = null;  // unknown at the start, so the first update always applies

  // Call every frame with the active camera
  function update(camera) {
    const nowUnder = camera.position.y < CONFIG.environment.seaLevel;
    if (nowUnder === isUnder) return;   // nothing changed
    isUnder = nowUnder;

    if (isUnder) {
      scene.fog.color.copy(belowColour);
      scene.fog.near = below.near;
      scene.fog.far = below.far;
      scene.background = belowColour;
      skyParts.sky.visible = false;
    } else {
      scene.fog.color.copy(aboveColour);
      scene.fog.near = above.near;
      scene.fog.far = above.far;
      scene.background = null;
      skyParts.sky.visible = true;
    }
  }

  // Level 12: haze above water changes with storm and night
  function setAboveFog(colour, near, far) {
    aboveColour.set(colour);
    above.near = near; above.far = far;
    if (isUnder === false) { scene.fog.color.copy(aboveColour); scene.fog.near = near; scene.fog.far = far; }
  }

  return { update, setAboveFog, isUnderwater: () => isUnder };
}
