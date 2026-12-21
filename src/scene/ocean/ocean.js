// =============================================================
// ocean.js — main controller for MV AEMA's ocean system.
//
// In simple English:
// Connects the LOD ring geometry, procedural normal map and foam maps,
// hull-water interaction uniforms, wave math, custom shader, and optional
// planar reflection camera (High quality). Exposes the exact API expected
// by main.js and atmosphere.js.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { DEG2RAD } from '../../utils/units.js';
import { createWaveState } from './waveMath.js';
import { makeRippleNormalMap, makeFoamTextures } from './oceanTextures.js';
import { createHullWaterState } from './hullWater.js';
import { buildOceanLodRings } from './oceanGeometry.js';
import { oceanVertexShader, oceanFragmentShader } from './oceanShader.js';

export function createSea(scene) {
  const O = CONFIG.ocean;
  const C = CONFIG.sea;
  const F = CONFIG.fog;
  const UW = CONFIG.underwater;

  const waveState = createWaveState();
  const hullWater = createHullWaterState();
  const normalMap = makeRippleNormalMap(O.normalMapSize, O.normalMapWaves);
  const foamMap = makeFoamTextures(O.normalMapSize);

  // Planar reflection render target (only rendered on High quality + reflection enabled)
  let reflectSize = O.quality.High.reflectionSize;
  const reflectRT = new THREE.WebGLRenderTarget(reflectSize, reflectSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });
  const reflectCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const mirrorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const uniforms = {
    uPhysA: { value: waveState.physA },
    uPhysK: { value: waveState.physK },
    uPhysW: { value: waveState.physW },
    uPhysP: { value: waveState.physP },
    uPhysQ: { value: waveState.physQ },
    uPhysDx: { value: waveState.physDx },
    uPhysDz: { value: waveState.physDz },

    uChopA: { value: waveState.chopA },
    uChopK: { value: waveState.chopK },
    uChopW: { value: waveState.chopW },
    uChopP: { value: waveState.chopP },
    uChopDx: { value: waveState.chopDx },
    uChopDz: { value: waveState.chopDz },
    uChopCount: { value: waveState.getChopCount() },

    uTime: { value: 0 },
    uWaveCentre: { value: new THREE.Vector2(0, 0) },
    uWaveFade: { value: CONFIG.waves.fadeRadius },
    uTextureMatrix: { value: textureMatrix },

    uNormalMap: { value: normalMap },
    uFoamMap: { value: foamMap },
    uReflectMap: { value: reflectRT.texture },
    uUseReflection: { value: 0 },
    uReflectionMix: { value: O.reflectionMix },
    uReflectionDistort: { value: O.reflectionDistort },
    uDetailLayers: { value: 3 },

    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color(C.sunColour) },
    uWaterColor: { value: new THREE.Color(C.waterColour) },
    uSkyHorizon: { value: new THREE.Color(F.colour) },
    uSkyZenith: { value: new THREE.Color(0x2d6aa8) },
    uUnderwaterColor: { value: new THREE.Color(UW.surfaceColour) },
    uUnderwaterOpacity: { value: UW.surfaceOpacity },

    uWindDir: { value: new THREE.Vector2(-0.7, 0.7) },
    uWindSpeed: { value: 7.7 },
    uCurrentVel: { value: new THREE.Vector2(0, 0) },

    uDetailScaleA: { value: O.detailScaleA },
    uDetailScaleB: { value: O.detailScaleB },
    uDetailScaleC: { value: O.detailScaleC },
    uDetailFadeDist: { value: O.detailFadeDist },
    uSubsurfaceStrength: { value: O.subsurfaceStrength },
    uSunSpecPower: { value: O.sunSpecPower },
    uSunSpecIntensity: { value: O.sunSpecIntensity },
    uFresnelBias: { value: O.fresnelBias },
    uFresnelPower: { value: O.fresnelPower },

    uWaveAmp: { value: 0.001 },
    uFoam: { value: 0 },
    uFoamLight: { value: 1 },
    uDarkness: { value: 0 },

    uFoamBeaufortMinMs: { value: O.foamBeaufortMinMs ?? 3.5 },
    uFoamBeaufortFullMs: { value: O.foamBeaufortFullMs ?? 17.5 },
    uFoamJacobianThresh: { value: O.foamJacobianThresh ?? 0.72 },
    uFoamCrestRatio: { value: O.foamCrestRatio ?? 1.15 },
    uFoamDecayRate: { value: O.foamDecayRate ?? 0.14 },
    uFoamAdvectScale: { value: O.foamAdvectScale ?? 0.45 },
    uFoamStreakMinMs: { value: O.foamStreakMinMs ?? 13.9 },
    uFoamStreakStrength: { value: O.foamStreakStrength ?? 0.78 },
    uFoamCellScaleA: { value: O.foamCellScaleA ?? 0.16 },
    uFoamCellScaleB: { value: O.foamCellScaleB ?? 0.52 },
    uFoamDetailScale: { value: O.quality.High.foamDetailScale ?? 1.0 },
    uFoamLaceEdgeLow: { value: O.foamLaceEdgeLow ?? 0.42 },
    uFoamLaceEdgeHigh: { value: O.foamLaceEdgeHigh ?? 0.74 },
    uFoamStreakEdgeLow: { value: O.foamStreakEdgeLow ?? 0.58 },
    uFoamStreakEdgeHigh: { value: O.foamStreakEdgeHigh ?? 0.86 },
    uFoamBrightnessScale: { value: O.foamBrightnessScale ?? 0.94 },

    ...hullWater.uniforms,

    fogColor: { value: new THREE.Color(F.colour) },
    fogNear: { value: F.near },
    fogFar: { value: F.far },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: oceanVertexShader,
    fragmentShader: oceanFragmentShader,
    side: THREE.DoubleSide,
    transparent: true,
  });

  // Expose a single root Mesh so legacy callers referencing `sea.water.material.uniforms` keep working
  let qualityName = CONFIG.graphics.quality in O.quality ? CONFIG.graphics.quality : 'High';
  let lod = buildOceanLodRings(O.quality[qualityName].rings, O.outerRadius, material);

  // Claude: tell the shader the ring sizes so it can fade waves the grid cannot draw
  uniforms.uRingHalf = { value: new THREE.Vector4() };
  uniforms.uRingStep = { value: new THREE.Vector4() };
  uniforms.uRingCentre = { value: new THREE.Vector2() };
  function setRingUniforms() {
    const e = lod.extents, last = e[e.length - 1];
    const get = (i) => e[Math.min(i, e.length - 1)];
    uniforms.uRingHalf.value.set(get(0).half, get(1).half, get(2).half, 1e6);
    uniforms.uRingStep.value.set(get(0).step, get(1).step, get(2).step, i3(e, last));
  }
  const i3 = (e, last) => (e.length > 3 ? e[3].step : last.step);
  setRingUniforms();

  const water = new THREE.Mesh(new THREE.BufferGeometry(), material);
  water.name = 'oceanRoot';
  water.frustumCulled = false;
  water.add(lod.group);
  scene.add(water);

  // State
  const calmColour = new THREE.Color(C.waterColour);
  const stormColour = new THREE.Color(0x1b3238);
  let darkness = 0;
  let lastHs = -1;
  let windFromDeg = 50;
  let windSpeedMs = 7.7;
  let reflectionEnabled = true;
  let shipPose = { x: 0, z: 0, headingDeg: 0, heave: 0, rollDeg: 0, pitchDeg: 0, vx: 0, vz: 0 };

  const enabled = {
    chop: true,
    foam: true,
    hullFoam: true,
    wake: true,
    spray: true,
    spindrift: true,
    reflection: true,
  };

  function applyQuality(name) {
    const q = O.quality[name];
    if (!q) return;
    qualityName = name;

    water.remove(lod.group);
    lod.dispose();
    lod = buildOceanLodRings(q.rings, O.outerRadius, material);
    water.add(lod.group);
    setRingUniforms();

    uniforms.uDetailLayers.value = q.detailLayers;
    uniforms.uFoamDetailScale.value = q.foamDetailScale ?? 1.0;
    uniforms.uUseReflection.value = q.reflection && reflectionEnabled && enabled.reflection ? 1 : 0;

    if (reflectSize !== q.reflectionSize) {
      reflectSize = q.reflectionSize;
      reflectRT.setSize(reflectSize, reflectSize);
    }

    waveState.updateChop(windFromDeg, windSpeedMs, Math.max(0.1, lastHs), q.chopCount);
    uniforms.uChopCount.value = waveState.getChopCount();
  }

  function setSunDirection(dir) {
    uniforms.uSunDir.value.copy(dir).normalize();
  }

  function setSky(horizonColour, zenithColour) {
    if (horizonColour) uniforms.uSkyHorizon.value.copy(horizonColour);
    if (zenithColour) uniforms.uSkyZenith.value.copy(zenithColour);
  }

  function setShip(pose) {
    if (pose) shipPose = pose;
  }

  function setWind(fromDeg, speedMs) {
    windFromDeg = fromDeg;
    windSpeedMs = speedMs;
    const travelRad = (fromDeg + 180) * DEG2RAD;
    uniforms.uWindDir.value.set(Math.sin(travelRad), -Math.cos(travelRad));
    uniforms.uWindSpeed.value = speedMs;
    waveState.updateChop(windFromDeg, windSpeedMs, Math.max(0.1, lastHs), O.quality[qualityName].chopCount);
    uniforms.uChopCount.value = waveState.getChopCount();
  }

  function setCurrent(toDeg, speedMs) {
    const rad = toDeg * DEG2RAD;
    uniforms.uCurrentVel.value.set(Math.sin(rad) * speedMs, -Math.cos(rad) * speedMs);
    hullWater.setCurrent(toDeg, speedMs);
  }

  function setEnabled(key, on) {
    if (key in enabled) enabled[key] = !!on;
    if (key === 'chop') {
      waveState.setChopEnabled(enabled.chop);
      waveState.updateChop(windFromDeg, windSpeedMs, Math.max(0.1, lastHs), O.quality[qualityName].chopCount);
      uniforms.uChopCount.value = waveState.getChopCount();
    }
    if (key === 'foam') {
      const h = lastHs;
      lastHs = -1;
      setSeaState(Math.max(0, h));
    }
    if (key === 'hullFoam' || key === 'wake') {
      hullWater.setEnabled(enabled.hullFoam, enabled.wake);
    }
    if (key === 'reflection') {
      reflectionEnabled = enabled.reflection;
      uniforms.uUseReflection.value = O.quality[qualityName].reflection && reflectionEnabled ? 1 : 0;
    }
  }

  function setSeaState(Hs) {
    if (Math.abs(Hs - lastHs) < 0.01) return;
    lastHs = Hs;
    const k = Math.min(1, Hs / 6);
    uniforms.uWaterColor.value.copy(calmColour).lerp(stormColour, k).multiplyScalar(1 - 0.85 * darkness);
    uniforms.uFoam.value = enabled.foam ? Math.max(0.05, Math.min(1, (Hs - 0.8) / 4.2)) : 0;
    waveState.updateChop(windFromDeg, windSpeedMs, Hs, O.quality[qualityName].chopCount);
    uniforms.uChopCount.value = waveState.getChopCount();
  }

  const foamBase = () => 1 - 0.92 * darkness;
  function setDarkness(d) {
    darkness = d;
    lastHs = -1;
    uniforms.uDarkness.value = d;
    uniforms.uFoamLight.value = foamBase();
  }
  function setFlash(f) {
    uniforms.uFoamLight.value = foamBase() + (O.foamFlashBoost ?? 0.9) * f;
  }

  const clipPlane = new THREE.Plane();
  const _n = new THREE.Vector3(), _p = new THREE.Vector3(), _clip = new THREE.Vector4(), _q = new THREE.Vector4();
  const CLIP_DEPTH = 0.3;   // m below calm sea level where the reflection stops (waves move the surface a little)
  const qCam = new THREE.Quaternion();
  const lookAtPos = new THREE.Vector3();
  const viewVec = new THREE.Vector3();
  const targetVec = new THREE.Vector3();
  function renderReflection(renderer, camera) {
    if (uniforms.uUseReflection.value < 0.5 || !renderer || !camera) return;
    water.visible = false;

    reflectCamera.copy(camera);
    reflectCamera.position.y = -camera.position.y;
    viewVec.set(0, 0, -1).applyQuaternion(camera.quaternion);
    viewVec.y = -viewVec.y;
    targetVec.copy(reflectCamera.position).add(viewVec);
    reflectCamera.up.set(0, -1, 0).applyQuaternion(camera.quaternion);
    reflectCamera.lookAt(targetVec);
    reflectCamera.updateMatrixWorld();
    reflectCamera.updateProjectionMatrix();

    // Claude (21 Dec): cut away everything BELOW the water in the reflection picture.
    // Without this, the underwater jacket legs, seabed etc. were mirrored up above the
    // sea and showed as black shadows when the camera was low. Same trick as Three.js
    // Reflector: tilt the reflection camera's near plane so it lies on the water surface.
    mirrorPlane.setFromNormalAndCoplanarPoint(_n.set(0, 1, 0), _p.set(0, -CLIP_DEPTH, 0));
    mirrorPlane.applyMatrix4(reflectCamera.matrixWorldInverse);
    _clip.set(mirrorPlane.normal.x, mirrorPlane.normal.y, mirrorPlane.normal.z, mirrorPlane.constant);
    const e = reflectCamera.projectionMatrix.elements;
    _q.x = (Math.sign(_clip.x) + e[8]) / e[0];
    _q.y = (Math.sign(_clip.y) + e[9]) / e[5];
    _q.z = -1.0;
    _q.w = (1.0 + e[10]) / e[14];
    _clip.multiplyScalar(2.0 / _clip.dot(_q));
    e[2] = _clip.x;
    e[6] = _clip.y;
    e[10] = _clip.z + 1.0;
    e[14] = _clip.w;
    reflectCamera.projectionMatrixInverse.copy(reflectCamera.projectionMatrix).invert();

    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(reflectCamera.projectionMatrix);
    textureMatrix.multiply(reflectCamera.matrixWorldInverse);

    const prevRT = renderer.getRenderTarget();
    renderer.setRenderTarget(reflectRT);
    renderer.render(scene, reflectCamera);
    renderer.setRenderTarget(prevRT);
    water.visible = true;
    void clipPlane; void qCam; void lookAtPos; void mirrorPlane;
  }

  function update(dt, waveTrains, centreX, centreZ, simTime, Hs) {
    waveState.setPhysicsTrains(waveTrains);
    waveState.setCentre(centreX, centreZ);

    uniforms.uTime.value = simTime;
    uniforms.uWaveCentre.value.set(centreX, centreZ);
    uniforms.uWaveAmp.value = Math.max(0.001, Hs / 4);

    if (scene.fog) {
      uniforms.fogColor.value.copy(scene.fog.color);
      uniforms.fogNear.value = scene.fog.near;
      uniforms.fogFar.value = scene.fog.far;
    }

    hullWater.update(dt, shipPose, simTime);
    lod.snapTo(centreX, centreZ);
    uniforms.uRingCentre.value.set(lod.group.position.x, lod.group.position.z);
    setSeaState(Hs);
  }

  applyQuality(qualityName);

  return {
    water,
    setSunDirection,
    setSky,
    update,
    setDarkness,
    setFlash,
    setShip,
    setWind,
    setCurrent,
    setQuality: applyQuality,
    setEnabled,
    renderReflection,
    surfaceHeight: waveState.surfaceHeight,
    getVertexCount: () => lod.vertexCount,
  };
}

