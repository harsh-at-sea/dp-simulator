// =============================================================
// sky.js — physical sky (Three.js Sky addon), the sun light,
// and image-based lighting taken from the sky.
// Call setSun(elevationDeg, azimuthDeg) any time to move the sun.
// Level 12: the light can come from another direction than the sky's sun
// (at night the sun is below the horizon but the moon lights the scene):
// setLightDirection(dir) / null; refreshEnvironment() re-captures the sky.
// =============================================================

import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { CONFIG } from '../config.js';
import { bearingElevationToDir } from '../utils/coords.js';

export function createSky(scene, renderer) {
  const c = CONFIG.sky;

  // ---- Sky dome: a big box with a shader that computes sky colour ----
  const sky = new Sky();
  sky.scale.setScalar(c.size);
  const u = sky.material.uniforms;
  u.turbidity.value = c.turbidity;
  u.rayleigh.value = c.rayleigh;
  u.mieCoefficient.value = c.mieCoefficient;
  u.mieDirectionalG.value = c.mieDirectionalG;
  scene.add(sky);

  // ---- Direct sunlight (lights the ship and platform) ----
  const sunLight = new THREE.DirectionalLight(0xfff1dc, CONFIG.sun.lightIntensity);
  scene.add(sunLight);
  scene.add(sunLight.target);

  // ---- Shadows: the sun draws a shadow map in a square around the ship ----
  const sh = CONFIG.sun.shadowArea;
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(CONFIG.sun.shadowMapSize, CONFIG.sun.shadowMapSize);
  Object.assign(sunLight.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 1, far: 800 });
  sunLight.shadow.bias = -0.0004;        // stops "shadow acne" stripes on flat decks
  sunLight.shadow.normalBias = 0.04;
  const shadowCentre = new THREE.Vector3();

  // Keep the shadow square centred on the ship as it moves
  let lightDirection = null;   // null = the light comes from the sun
  function placeSunLight() {
    sunLight.target.position.copy(shadowCentre);
    sunLight.position.copy(shadowCentre).addScaledVector(lightDirection || sunDirection, 400);
  }
  function setShadowCentre(worldPos) {
    shadowCentre.copy(worldPos);
    placeSunLight();
  }

  // Soft fill light: sky blue from above, sea blue from below
  const fill = new THREE.HemisphereLight(0xbcd6ff, 0x0c2a3a, 0.35);
  scene.add(fill);

  // ---- Environment lighting: the sky is "photographed" into a texture
  //      so metal surfaces reflect the real sky colours ----
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  let envTarget = null;

  const sunDirection = new THREE.Vector3();
  const listeners = [];  // other parts (the sea) that need to know where the sun is

  function setSun(elevationDeg, azimuthDeg) {
    bearingElevationToDir(azimuthDeg, elevationDeg, sunDirection);

    u.sunPosition.value.copy(sunDirection);
    placeSunLight();

    refreshEnvironment();
    listeners.forEach(fn => fn(sunDirection));
  }

  // Rebuild the sky lighting texture (move sky into a temporary scene, capture, move back)
  function refreshEnvironment() {
    if (envTarget) envTarget.dispose();
    const wasVisible = sky.visible;
    sky.visible = true;
    envScene.add(sky);
    envTarget = pmrem.fromScene(envScene);
    scene.add(sky);
    sky.visible = wasVisible;
    scene.environment = envTarget.texture;
  }

  function setLightDirection(dir) { lightDirection = dir; placeSunLight(); }

  function onSunChange(fn) {
    listeners.push(fn);
    fn(sunDirection);
  }

  setSun(CONFIG.sun.elevationDeg, CONFIG.sun.azimuthDeg);

  return { sky, sunLight, fill, sunDirection, setSun, onSunChange, setShadowCentre, setLightDirection, refreshEnvironment };
}
