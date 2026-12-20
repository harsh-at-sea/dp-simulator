// =============================================================
// hullWater.js — hull-water uniforms, 64-sample waterline lookup,
// relative water speed, and 60 s stern wake ring buffer.
//
// In simple English:
// Converts the ship's position, heading, speed, and current into
// shader uniforms so the ocean shader knows where the 80 m hull sits,
// how fast water is moving past it, and the curved path the stern
// took over the last ~60 seconds.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { DEG2RAD } from '../../utils/units.js';
import { HULL_DIMS, getWaterlineHalfBeam } from '../../../tools/ship/hullShape.js';   // Claude: new MV AEMA hull lines (moves to src/model when the new ship is fitted)

const WAKE_SAMPLES = CONFIG.ocean.wakeHistoryCount ?? 64;
const SAMPLE_INTERVAL = CONFIG.ocean.wakeSampleInterval ?? 0.95;

/**
 * Builds a 64-sample 1D DataTexture storing normalized half-beam (0..1,
 * scaled by HULL_DIMS.halfBeam) from zl = -40 (stem) to +40 (transom).
 */
export function createHullWaterlineTexture() {
  const width = 64;
  const data = new Uint8Array(width * 4)   // Claude: bytes, not floats (float textures cannot be smoothed on every GPU);
  const maxBeam = Math.max(0.1, HULL_DIMS.halfBeam);

  for (let i = 0; i < width; i++) {
    const u = i / (width - 1);
    const zl = -40.0 + u * (HULL_DIMS.sternZ + 40.0);          // stem (-40) to transom (+40)
    const hb = getWaterlineHalfBeam(zl) / maxBeam;
    const idx = i * 4;
    data[idx] = Math.round(255 * Math.max(0, Math.min(1, hb)));
    data[idx + 1] = 0;
    data[idx + 2] = 0;
    data[idx + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createHullWaterState() {
  const waterlineTex = createHullWaterlineTexture();

  // Ring buffer of recent stern positions (x, z, age) in world metres
  const wakeRing = Array.from({ length: WAKE_SAMPLES }, () => ({ x: 0, z: 0, active: false }));
  const uWakeHistory = Array.from({ length: WAKE_SAMPLES }, () => new THREE.Vector4(0, 0, 0, 0));
  let ringHead = 0;
  let sampleAccum = 0;
  let initialized = false;

  let currentVx = 0;
  let currentVz = 0;
  let prevRise = 0;
  let slapPulse = 0;

  const uniforms = {
    uHullWaterlineMap: { value: waterlineTex },
    uHullHalfLen: { value: 40.0 },
    uHullMaxBeam: { value: HULL_DIMS.halfBeam },
    uHullCargoDeckY: { value: CONFIG.ocean.cargoDeckClipY ?? HULL_DIMS.cargoDeckY },

    uShipPos: { value: new THREE.Vector2(0, 0) },
    uShipHeadingRad: { value: 0 },
    uShipSpeed: { value: 0 },          // Claude: speed over ground, m/s (the wake needs the ship to MOVE)
    uRelWaterSpeed: { value: 0 },
    uRelWaterDir: { value: new THREE.Vector2(0, 1) }, // flow direction relative to ship (-Z bow, +Z stern)

    uHullFoamEnable: { value: 1.0 },
    uWakeEnable: { value: 1.0 },
    uHullFoamWidth: { value: CONFIG.ocean.hullFoamWidth ?? 1.4 },
    uHullFoamStrength: { value: CONFIG.ocean.hullFoamStrength ?? 0.72 },
    uHullSlapRadius: { value: CONFIG.ocean.hullSlapRadius ?? 6.0 },
    uHullSlapStrength: { value: CONFIG.ocean.hullSlapStrength ?? 0.55 },
    uHullSlapPulse: { value: 0.0 },
    uBowWaveMinSpeedMs: { value: CONFIG.ocean.bowWaveMinSpeedMs ?? 0.5 },
    uBowWaveStrength: { value: CONFIG.ocean.bowWaveStrength ?? 0.85 },

    uWakeTrailLength: { value: CONFIG.ocean.wakeTrailLength ?? 150.0 },
    uWakeKelvinStrength: { value: CONFIG.ocean.wakeKelvinStrength ?? 0.32 },
    uWakeTrailStrength: { value: CONFIG.ocean.wakeTrailStrength ?? 0.28 },
    uWakeCount: { value: 0 },
    uWakeHistory: { value: uWakeHistory },
  };

  function setCurrent(toDeg, speedMs) {
    const rad = toDeg * DEG2RAD;
    currentVx = Math.sin(rad) * speedMs;
    currentVz = -Math.cos(rad) * speedMs;
  }

  function setEnabled(hullFoamOn, wakeOn) {
    uniforms.uHullFoamEnable.value = hullFoamOn ? 1.0 : 0.0;
    uniforms.uWakeEnable.value = wakeOn ? 1.0 : 0.0;
  }

  function update(dt, pose, simTime) {
    if (!pose) return;
    const h = (pose.headingDeg || 0) * DEG2RAD;
    const vx = pose.vx || 0;
    const vz = pose.vz || 0;

    // Relative water speed past the hull = ship velocity - current velocity
    const relX = vx - currentVx;
    const relZ = vz - currentVz;
    const relSpeed = Math.hypot(relX, relZ);

    uniforms.uShipPos.value.set(pose.x || 0, pose.z || 0);
    uniforms.uShipHeadingRad.value = h;
    uniforms.uRelWaterSpeed.value = relSpeed;
    uniforms.uShipSpeed.value = Math.hypot(vx, vz);

    if (relSpeed > 1e-4) {
      // Rotate world relative water vector into ship-local (xl, zl)
      const cosH = Math.cos(h);
      const sinH = Math.sin(h);
      const relXl = relX * cosH + relZ * sinH;
      const relZl = -relX * sinH + relZ * cosH;
      uniforms.uRelWaterDir.value.set(relXl / relSpeed, relZl / relSpeed);
    }

    // Hull slap pulse when heave rises sharply
    const heave = pose.heave || 0;
    const riseRate = dt > 1e-4 ? (heave - prevRise) / dt : 0;
    prevRise = heave;
    if (riseRate > 0.35) {
      slapPulse = Math.min(1.0, slapPulse + riseRate * dt * 1.4);
    } else {
      slapPulse = Math.max(0.0, slapPulse - dt * 0.22);
    }
    uniforms.uHullSlapPulse.value = slapPulse;

    // Stern world position (zl = +40)
    const sternX = (pose.x || 0) - Math.sin(h) * HULL_DIMS.sternZ;
    const sternZ = (pose.z || 0) + Math.cos(h) * HULL_DIMS.sternZ;

    if (!initialized) {
      for (let i = 0; i < WAKE_SAMPLES; i++) {
        wakeRing[i].x = sternX;
        wakeRing[i].z = sternZ;
        wakeRing[i].active = true;
      }
      initialized = true;
    } else {
      sampleAccum += Math.max(0, dt);
      if (sampleAccum >= SAMPLE_INTERVAL) {
        sampleAccum = 0;
        ringHead = (ringHead + 1) % WAKE_SAMPLES;
        wakeRing[ringHead].x = sternX;
        wakeRing[ringHead].z = sternZ;
        wakeRing[ringHead].active = true;
      }
    }

    let count = 0;
    for (let k = 0; k < WAKE_SAMPLES; k++) {
      const idx = (ringHead - k + WAKE_SAMPLES) % WAKE_SAMPLES;
      const entry = wakeRing[idx];
      if (!entry.active) continue;
      const age = k * SAMPLE_INTERVAL;
      uWakeHistory[k].set(entry.x, entry.z, age, 1.0);
      count++;
    }
    uniforms.uWakeCount.value = count;
    void simTime;
  }

  return {
    uniforms,
    setCurrent,
    setEnabled,
    update,
    dispose() {
      waterlineTex.dispose();
    },
  };
}

