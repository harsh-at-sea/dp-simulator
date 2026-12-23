// =============================================================
// seaState.js — the sea, described as numbers. No drawing here.
//
// A real sea is hundreds of waves of different length and direction
// added together. How much energy each length carries is known from
// North Sea measurements: the JONSWAP spectrum. We
//   1. lay a grid of possible waves (kx, kz) over three square patches
//      of water (big waves, medium waves, ripples),
//   2. give every grid wave a random size and phase, scaled by JONSWAP,
//   3. add them all up.
// The graphics card adds all of them (world/oceanFFT.js). The physics
// adds only the strongest ones of the big patch, but they are the SAME
// waves with the SAME phases, so the ship rides exactly what you see.
//
// Both sides call this file with the same seed. That is the whole trick.
// =============================================================

import { CONFIG } from '../config.js';

const G = CONFIG.weather.gravity;
const TAU = Math.PI * 2;

// Small seeded random generator: same seed -> same sea in the worker and in the 3D view
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The random numbers never change, only their scaling does. So when the weather
// changes, each wave grows or shrinks smoothly instead of the whole sea jumping.
const noiseCache = new Map();
function gaussNoise(cascade, n) {
  const key = cascade + ':' + n;
  if (noiseCache.has(key)) return noiseCache.get(key);
  const r = rng(CONFIG.sea.seed + cascade * 7919);
  const out = new Float32Array(n * n * 2);
  for (let i = 0; i < out.length; i += 2) {
    const m = Math.sqrt(-2 * Math.log(1 - r() * 0.999999)), a = TAU * r();
    out[i] = m * Math.cos(a); out[i + 1] = m * Math.sin(a);
  }
  noiseCache.set(key, out);
  return out;
}

// Dispersion: how fast a wave of wavenumber k runs in water of this depth
const DEPTH = CONFIG.environment.waterDepth;
export const omegaOf = (k) => Math.sqrt(G * k * Math.tanh(Math.min(20, k * DEPTH)));

export const peakPeriod = (hs) => Math.max(1.6, CONFIG.sea.periodFactor * Math.sqrt(Math.max(hs, 0.05)));

// JONSWAP energy per rad/s (not yet scaled to the wanted wave height)
function jonswap(w, wp) {
  const gamma = CONFIG.sea.jonswapGamma;
  const sigma = w <= wp ? 0.07 : 0.09;
  const r = Math.exp(-((w - wp) ** 2) / (2 * sigma * sigma * wp * wp));
  return Math.pow(w, -5) * Math.exp(-1.25 * Math.pow(wp / w, 4)) * Math.pow(gamma, r);
}

// Total energy of that shape (needed to scale it to Hs)
function jonswapArea(wp) {
  let m0 = 0; const dw = wp / 60;
  for (let w = wp * 0.4; w < wp * 12; w += dw) m0 += jonswap(w, wp) * dw;
  return m0;
}

// Directional spreading cos^2s: long waves are well aligned, short ones run all over
const spreadCache = new Map();
function spreadNorm(s) {
  const key = Math.round(s * 4);
  if (!spreadCache.has(key)) {
    let a = 0; const n = 180;
    for (let i = 0; i < n; i++) a += Math.pow(Math.abs(Math.cos(((i / n) * TAU - Math.PI) / 2)), 2 * s) * (TAU / n);
    spreadCache.set(key, 1 / a);
  }
  return spreadCache.get(key);
}

// h0 for one patch. Returns Float32Array n*n*2 (real, imaginary), centred grid.
// kx index i -> (i - n/2) * dk. World axes: x = East, z = -North (South positive).
export function buildSpectrum(cascade, n, { hs, fromDeg, windMs }) {
  const c = CONFIG.sea.cascades[cascade];
  const dk = TAU / c.size;
  const wp = TAU / peakPeriod(hs);
  const scale = (hs * hs) / 16 / jonswapArea(wp);
  const dir = ((fromDeg + 180) * Math.PI) / 180;              // the way the waves TRAVEL
  const dx = Math.sin(dir), dz = -Math.cos(dir);
  const noise = gaussNoise(cascade, n);
  const out = new Float32Array(n * n * 2);
  // Short waves are made by the wind blowing NOW: they vanish in a calm even if a swell runs
  const windShort = Math.min(1, Math.max(0.05, (windMs - 1) / 9));
  for (let j = 0; j < n; j++) {
    const kz = (j - n / 2) * dk;
    for (let i = 0; i < n; i++) {
      const kx = (i - n / 2) * dk;
      const k = Math.hypot(kx, kz);
      if (k < c.kMin || k >= c.kMax || k < 1e-6 || i === 0 || j === 0) continue;
      const w = omegaOf(k);
      const kd = Math.min(20, k * DEPTH);
      const dwdk = (G * (Math.tanh(kd) + kd / Math.cosh(kd) ** 2)) / (2 * w);   // group speed
      const ratio = w / wp;
      const s = CONFIG.sea.spreading * (ratio < 1 ? Math.pow(ratio, 5) : Math.pow(ratio, -2.5)) + CONFIG.sea.spreadingMin;
      const cosT = (kx * dx + kz * dz) / k;
      const half = Math.sqrt(Math.max(0, (1 + cosT) / 2));    // cos(theta / 2)
      const D = spreadNorm(s) * Math.pow(half, 2 * s);
      // Capillary / viscous cut-off for the smallest ripples
      const small = Math.exp(-((k / 60) ** 2));
      const wind = ratio > 3 ? windShort + (1 - windShort) * Math.exp(-(ratio - 3)) : 1;
      const E = scale * jonswap(w, wp) * D * (dwdk / k) * dk * dk * small * wind;
      const a = 0.5 * Math.sqrt(Math.max(0, E));
      const q = (j * n + i) * 2;
      out[q] = noise[q] * a; out[q + 1] = noise[q + 1] * a;
    }
  }
  return out;
}

// ---------- The physics side: the strongest waves of the big patch ----------
export function createWaveField() {
  const S = CONFIG.sea;
  const n = S.physicsGrid;                                     // must equal the drawn grid of patch 0
  const dk = TAU / S.cascades[0].size;
  let from = null, to = null, t0 = 0;
  let comps = [];                                              // { kx, kz, k, w, ph, a0, a1 }
  let key = '';

  function set(sea, t, instant = false) {
    const next = `${sea.hs.toFixed(2)}|${sea.fromDeg.toFixed(1)}|${sea.windMs.toFixed(1)}`;
    if (next === key) return false;
    key = next;
    const target = buildSpectrum(0, n, sea);
    if (!to || instant) from = target;
    else {                                                     // start from what the sea is right now
      const m = mix(t); const cur = new Float32Array(target.length);
      for (let i = 0; i < cur.length; i++) cur[i] = from[i] + (to[i] - from[i]) * m;
      from = cur;
    }
    to = target; t0 = t;
    // strongest waves first
    const list = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = (j * n + i) * 2;
      const a0 = 2 * Math.hypot(from[q], from[q + 1]), a1 = 2 * Math.hypot(to[q], to[q + 1]);
      const m = Math.max(a0, a1);
      if (m < 1e-5) continue;
      const kx = (i - n / 2) * dk, kz = (j - n / 2) * dk, k = Math.hypot(kx, kz);
      const src = a1 > a0 ? to : from;
      list.push({ kx, kz, k, w: omegaOf(k), ph: Math.atan2(src[q + 1], src[q]), a0, a1, m });
    }
    list.sort((p, q) => q.m - p.m);
    comps = list.slice(0, S.physicsWaves);
    return true;
  }
  const mix = (t) => { const x = Math.min(1, Math.max(0, (t - t0) / S.changeSeconds)); return x * x * (3 - 2 * x); };

  function elevation(x, z, t) {
    const m = mix(t); let h = 0;
    for (const c of comps) h += (c.a0 + (c.a1 - c.a0) * m) * Math.cos(c.kx * x + c.kz * z - c.w * t + c.ph);
    return h;
  }
  return { set, elevation, mix, components: () => comps, hsNow: (hs0, hs1, t) => hs0 + (hs1 - hs0) * mix(t) };
}
