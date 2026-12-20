// =============================================================
// waveMath.js — JavaScript twin of the ocean vertex shader.
//
// In simple English:
// The ocean shader pushes each water vertex both UP/DOWN and slightly
// SIDEWAYS (Gerstner waves) to make wave crests sharper and troughs flatter.
// Because the vertex shifted sideways, asking for the height at (x, z)
// needs 3 quick back-tracking steps (fixed-point iteration) to find which
// undisturbed point moved to (x, z). This guarantees spray, hull foam,
// and deck effects match the DRAWN water surface exactly.
// =============================================================

import { CONFIG } from '../../config.js';
import { DEG2RAD } from '../../utils/units.js';

const O = CONFIG.ocean;
const MAX_PHYS = O.maxPhysicsWaves;
const MAX_CHOP = O.maxChopWaves;

/**
 * Deterministic PRNG so chop wave phases match across reloads.
 */
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Shared ocean wave state copied directly into shader uniforms every frame.
 */
export function createWaveState() {
  const physA = new Float32Array(MAX_PHYS);
  const physK = new Float32Array(MAX_PHYS);
  const physW = new Float32Array(MAX_PHYS);
  const physP = new Float32Array(MAX_PHYS);
  const physQ = new Float32Array(MAX_PHYS);
  const physDx = new Float32Array(MAX_PHYS);
  const physDz = new Float32Array(MAX_PHYS);

  const chopA = new Float32Array(MAX_CHOP);
  const chopK = new Float32Array(MAX_CHOP);
  const chopW = new Float32Array(MAX_CHOP);
  const chopP = new Float32Array(MAX_CHOP);
  const chopDx = new Float32Array(MAX_CHOP);
  const chopDz = new Float32Array(MAX_CHOP);

  let chopCount = O.quality.High.chopCount;
  let chopEnabled = true;
  let centreX = 0;
  let centreZ = 0;
  let fadeRadius = CONFIG.waves.fadeRadius;
  let lastWindKey = '';

  /**
   * Copies the 5 physics trains from environment.js and computes safe Gerstner
   * steepness Q so that Σ (Q * k * a) <= ocean.gerstnerSteepnessCap (0.8).
   */
  function setPhysicsTrains(trains) {
    let rawSteepSum = 0;
    for (let i = 0; i < MAX_PHYS; i++) {
      const t = trains && trains[i];
      if (!t || t.a <= 0 || t.k <= 0) {
        physA[i] = 0;
        physK[i] = 0;
        physW[i] = 0;
        physP[i] = 0;
        physQ[i] = 0;
        physDx[i] = 1;
        physDz[i] = 0;
        continue;
      }
      physA[i] = t.a;
      physK[i] = t.k;
      physW[i] = t.w;
      physP[i] = t.phase;
      physDx[i] = t.dx;
      physDz[i] = t.dz;
      rawSteepSum += t.k * t.a;
    }

    // Scale Q down if the waves are very steep so the surface never loops over itself
    const maxAllowedQ = rawSteepSum > 1e-6 ? O.gerstnerSteepnessCap / rawSteepSum : 0;
    const q = Math.min(O.gerstnerQ, maxAllowedQ);
    for (let i = 0; i < MAX_PHYS; i++) {
      physQ[i] = physA[i] > 0 ? q : 0;
    }
  }

  /**
   * Builds visual-only short wind-chop waves (wavelength 1–12 m) aligned around
   * the wind travel direction. Total amplitude <= min(0.1 * Hs, 0.4 m).
   */
  function updateChop(windFromDeg, windSpeedMs, Hs, count) {
    chopCount = count;
    const key = `${windFromDeg.toFixed(1)}|${windSpeedMs.toFixed(1)}|${Hs.toFixed(2)}|${count}|${chopEnabled}`;
    if (key === lastWindKey) return;
    lastWindKey = key;

    const windFactor = Math.max(
      0,
      Math.min(1, (windSpeedMs - O.chopMinWindMs) / (O.chopFullWindMs - O.chopMinWindMs))
    );
    const maxTotal = chopEnabled && windFactor > 0 ? Math.min(0.1 * Math.max(0.05, Hs), O.chopMaxAmp) * windFactor : 0;

    if (maxTotal <= 1e-5 || count <= 0) {
      chopA.fill(0);
      return;
    }

    const rand = makeRng(90210);
    const travelDeg = windFromDeg + 180;
    let weightSum = 0;
    const weights = new Float32Array(count);

    for (let i = 0; i < MAX_CHOP; i++) {
      if (i >= count) {
        chopA[i] = 0;
        chopK[i] = 0;
        chopW[i] = 0;
        chopP[i] = 0;
        chopDx[i] = 1;
        chopDz[i] = 0;
        continue;
      }
      // Wavelengths spread between 1.2 m and 11.8 m
      const lambda = 1.2 + Math.pow(rand(), 1.2) * 10.6;
      const k = (2 * Math.PI) / lambda;
      const w = Math.sqrt(CONFIG.weather.gravity * k);
      const spread = (rand() * 2 - 1) * O.chopSpreadDeg;
      const ang = (travelDeg + spread) * DEG2RAD;
      chopK[i] = k;
      chopW[i] = w;
      chopDx[i] = Math.sin(ang);
      chopDz[i] = -Math.cos(ang);
      chopP[i] = rand() * Math.PI * 2;
      weights[i] = Math.sqrt(lambda);
      weightSum += weights[i];
    }

    for (let i = 0; i < count; i++) {
      chopA[i] = maxTotal * (weights[i] / Math.max(1e-6, weightSum));
    }
  }

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  /**
   * Forward Gerstner evaluation at undisturbed point (ox, oz) and time t.
   * Returns { x, y, z } displaced world coordinate.
   */
  function displaceAt(ox, oz, t) {
    const dist = Math.hypot(ox - centreX, oz - centreZ);
    const fade = 1 - smoothstep(fadeRadius * 0.6, fadeRadius, dist);
    if (fade <= 0) return { x: ox, y: 0, z: oz };

    let dx = 0;
    let dz = 0;
    let y = 0;

    for (let i = 0; i < MAX_PHYS; i++) {
      const a = physA[i];
      if (a <= 0) continue;
      const k = physK[i];
      const ph = k * (physDx[i] * ox + physDz[i] * oz) - physW[i] * t + physP[i];
      const c = Math.cos(ph);
      const s = Math.sin(ph);
      const qa = physQ[i] * a;
      dx -= physDx[i] * qa * s;
      dz -= physDz[i] * qa * s;
      y += a * c;
    }

    if (chopEnabled) {
      for (let i = 0; i < chopCount; i++) {
        const a = chopA[i];
        if (a <= 0) continue;
        const ph = chopK[i] * (chopDx[i] * ox + chopDz[i] * oz) - chopW[i] * t + chopP[i];
        y += a * Math.cos(ph);
      }
    }

    return {
      x: ox + dx * fade,
      y: y * fade,
      z: oz + dz * fade,
    };
  }

  /**
   * Height of the DRAWN sea surface at world (x, z) and time t, using
   * 3 fixed-point iterations to invert the Gerstner horizontal shift.
   */
  function surfaceHeight(x, z, t) {
    let ox = x;
    let oz = z;
    let d = displaceAt(ox, oz, t);
    for (let iter = 0; iter < 3; iter++) {
      ox = x - (d.x - ox);
      oz = z - (d.z - oz);
      d = displaceAt(ox, oz, t);
    }
    return d.y;
  }

  return {
    physA, physK, physW, physP, physQ, physDx, physDz,
    chopA, chopK, chopW, chopP, chopDx, chopDz,
    setPhysicsTrains,
    updateChop,
    setCentre(x, z) { centreX = x; centreZ = z; },
    setChopEnabled(on) { chopEnabled = !!on; lastWindKey = ''; },
    getChopCount: () => chopCount,
    surfaceHeight,
  };
}

