// Pure station/half-breadth maths for the 80 m PSV hull (no Three.js scene/mesh code).
// Axes: Y up, -Z = bow (forward), +Z = stern, +X = starboard, origin at (0, 0, 0) waterline midships.

export const HULL_DIMS = {
  loa: 80.0,
  sternZ: 40.0,
  stemDeckZ: -39.8,
  stemWaterlineZ: -38.6,
  bulbTipZ: -40.0,
  bulbNosePeakZ: -38.5,
  bulbRootZ: -31.0,
  halfBeam: 9.0,
  parallelStartZ: -12.0,
  parallelEndZ: 14.0,
  draft: 6.0,
  keelY: -6.0,
  cargoDeckY: 2.0,
  forecastleStepZ: -8.0,
  forecastleDeckY: 4.8,
  forecastleStemY: 6.3,
  cargoBulwarkH: 1.1,
  foreBulwarkH: 1.0,
  bulwarkT: 0.12,
  sternFlatY: -2.2, // GUESS
  bootTopHalfH: 0.25,
  bulbCentreY: -4.0,
  bulbHalfW: 1.6, // 3.2 m wide
  bulbHalfH: 1.9, // 3.8 m tall
  skegStartZ: 14.0,
  skegEndZ: 35.5,
  skegThickness: 0.6,
  skegEndY: -2.4,
  bilgeKeelStartZ: -12.0,
  bilgeKeelEndZ: 12.0,
  bilgeKeelWidth: 0.45,
  waterDensity: 1.025, // t/m^3
};

export const TUNNELS = [
  { name: 'tunnel1', z: -30.0, y: -3.8, radius: 0.95 }, // diameter 1.9 m
  { name: 'tunnel2', z: -27.0, y: -3.8, radius: 0.95 },
];

export const POD_SEATS = [
  { name: 'podPort', x: -5.0, z: 36.0, radius: 1.5, seatY: -2.2 }, // GUESS seatY matches flat stern
  { name: 'podStbd', x: 5.0, z: 36.0, radius: 1.5, seatY: -2.2 },
];

// Constant station row counts so every station has identical length & ordering.
const N_BELOW_BOOT = 18;
const M_DECK_BAND = 14;
const K_BULWARK_BAND = 6;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deck height (excluding bulwark) at station z.
 */
export function getDeckY(z) {
  if (z >= HULL_DIMS.forecastleStepZ) {
    return HULL_DIMS.cargoDeckY;
  }
  const t = Math.max(
    0,
    Math.min(1, (HULL_DIMS.forecastleStepZ - z) / (HULL_DIMS.forecastleStepZ - HULL_DIMS.stemDeckZ))
  );
  return HULL_DIMS.forecastleDeckY + (HULL_DIMS.forecastleStemY - HULL_DIMS.forecastleDeckY) * (t * t);
}

/**
 * Bulwark height above deck at station z.
 */
export function getBulwarkHeight(z) {
  return z >= HULL_DIMS.forecastleStepZ ? HULL_DIMS.cargoBulwarkH : HULL_DIMS.foreBulwarkH;
}

/**
 * Keel/bottom-of-hull height at station z (aft skeg + rising forefoot into stem).
 */
export function getKeelY(z) {
  if (z >= HULL_DIMS.parallelEndZ) {
    const t = smoothstep(HULL_DIMS.parallelEndZ, HULL_DIMS.sternZ, z);
    return HULL_DIMS.keelY + (HULL_DIMS.sternFlatY - HULL_DIMS.keelY) * Math.pow(t, 1.35);
  }
  if (z <= HULL_DIMS.parallelStartZ) {
    const t = smoothstep(HULL_DIMS.parallelStartZ, HULL_DIMS.stemWaterlineZ, z);
    return HULL_DIMS.keelY + 2.6 * Math.pow(t, 1.75); // GUESS forefoot rise
  }
  return HULL_DIMS.keelY;
}

/**
 * Raked stem Z coordinate at a given height y.
 */
export function getStemZAtY(y) {
  const t = Math.max(0, Math.min(1, y / HULL_DIMS.forecastleStemY));
  return HULL_DIMS.stemWaterlineZ + (HULL_DIMS.stemDeckZ - HULL_DIMS.stemWaterlineZ) * t;
}

/**
 * Half-breadth at waterline (y = 0) for station z.
 */
export function getWaterlineHalfBeam(z) {
  if (z >= HULL_DIMS.parallelStartZ && z <= HULL_DIMS.parallelEndZ) {
    return HULL_DIMS.halfBeam;
  }
  if (z > HULL_DIMS.parallelEndZ) {
    const t = Math.max(
      0,
      Math.min(1, (z - HULL_DIMS.parallelEndZ) / (HULL_DIMS.sternZ - HULL_DIMS.parallelEndZ))
    );
    return HULL_DIMS.halfBeam * (1 - 0.24 * t * t); // GUESS
  }
  const t = Math.max(
    0,
    Math.min(1, (HULL_DIMS.parallelStartZ - z) / (HULL_DIMS.parallelStartZ - HULL_DIMS.stemWaterlineZ))
  );
  return HULL_DIMS.halfBeam * Math.pow(1 - t, 1.45);
}

/**
 * Generates ordered station z coordinates from stern (+40) to raked stem (-39.8).
 */
export function buildStationZs(count = 164) {
  const zs = [];
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const z = HULL_DIMS.sternZ + (HULL_DIMS.stemDeckZ - HULL_DIMS.sternZ) * u;
    zs.push(z);
  }
  const stepZ = HULL_DIMS.forecastleStepZ;
  let closestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < zs.length; i++) {
    const d = Math.abs(zs[i] - stepZ);
    if (d < bestDist) {
      bestDist = d;
      closestIdx = i;
    }
  }
  zs[closestIdx] = stepZ;
  return zs;
}

/**
 * Evaluates starboard (+X) half-breadth at a specific station z and height y,
 * including exact raked stem edge pinching and V/U bow shaping.
 */
export function getHalfBreadthAt(z, y) {
  const deckY = getDeckY(z);
  const keelY = getKeelY(z);
  const wlHalfB = getWaterlineHalfBeam(z);

  const bowFactor = z < HULL_DIMS.parallelStartZ
    ? smoothstep(HULL_DIMS.parallelStartZ, HULL_DIMS.stemWaterlineZ, z)
    : 0;

  const bowFlare = z < HULL_DIMS.parallelStartZ
    ? 1 + 0.18 * smoothstep(HULL_DIMS.parallelStartZ, HULL_DIMS.stemDeckZ, z) // GUESS
    : 1.0;

  const sternFlare = z > HULL_DIMS.parallelEndZ
    ? 1 + 0.04 * smoothstep(HULL_DIMS.parallelEndZ, HULL_DIMS.sternZ, z) // GUESS
    : 1.0;

  const isMidbody = z >= HULL_DIMS.parallelStartZ && z <= HULL_DIMS.parallelEndZ;
  const bilgeR = isMidbody ? 1.2 : 0.65 * (1 - 0.5 * bowFactor);
  const vExponent = 1.0 + 1.15 * bowFactor;

  let x;
  if (y <= keelY + bilgeR) {
    const u = Math.max(0, Math.min(1, (y - keelY) / Math.max(0.05, bilgeR)));
    const flatHalf = Math.max(0.015, (wlHalfB - bilgeR) * (1 - bowFactor * 0.85));
    const arc = Math.sin(u * Math.PI * 0.5);
    x = flatHalf + arc * Math.max(0.01, wlHalfB - flatHalf);
    if (z > 18 && u < 0.35) {
      x *= 0.35 + 0.65 * (u / 0.35);
    }
  } else {
    const denom = Math.max(0.1, deckY - (keelY + bilgeR));
    const u = Math.max(0, Math.min(1, (y - (keelY + bilgeR)) / denom));
    const flareScale = y <= 0 ? 1.0 : bowFlare * sternFlare;
    const xBot = Math.max(0.015, wlHalfB * Math.pow(1 - bowFactor * 0.55, 0.5));
    const xTop = Math.max(0.03, wlHalfB * flareScale);
    x = xBot + (xTop - xBot) * Math.pow(u, 1 / vExponent);
  }

  const stemZ = getStemZAtY(y);
  if (z < stemZ + 1.8) {
    const edgeT = Math.max(0, Math.min(1, (z - (stemZ - 0.25)) / 2.05));
    x *= Math.pow(edgeT, 1.45);
  }

  return Math.max(0.002, x);
}

/**
 * Evaluates a station profile with a FIXED constant point count and order.
 */
export function sampleStationProfile(z) {
  const deckY = getDeckY(z);
  const bulwarkTopY = deckY + getBulwarkHeight(z);
  const keelY = getKeelY(z);
  const bootBot = -HULL_DIMS.bootTopHalfH;
  const bootTop = HULL_DIMS.bootTopHalfH;

  const pts = [{ x: 0, y: keelY }];

  for (let i = 1; i <= N_BELOW_BOOT; i++) {
    const u = i / (N_BELOW_BOOT + 1);
    const y = keelY + (bootBot - keelY) * u;
    pts.push({ x: getHalfBreadthAt(z, y), y });
  }

  for (const y of [bootBot, 0.0, bootTop]) {
    pts.push({ x: getHalfBreadthAt(z, y), y });
  }

  for (let i = 1; i <= M_DECK_BAND; i++) {
    const u = i / (M_DECK_BAND + 1);
    const y = bootTop + (deckY - bootTop) * u;
    pts.push({ x: getHalfBreadthAt(z, y), y });
  }

  pts.push({ x: getHalfBreadthAt(z, deckY), y: deckY });

  for (let i = 1; i <= K_BULWARK_BAND; i++) {
    const u = i / K_BULWARK_BAND;
    const y = deckY + (bulwarkTopY - deckY) * u;
    pts.push({ x: getHalfBreadthAt(z, y), y });
  }

  return pts;
}

/**
 * Computes underwater volume (m^3) and displacement (tonnes) from submerged station areas (y <= 0).
 */
export function computeDisplacement(stationZs, profiles) {
  const areas = profiles.map((pts) => {
    let halfArea = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      if (p0.y >= 0 && p1.y >= 0) continue;

      let a = p0;
      let b = p1;
      if (a.y > 0) {
        const frac = (0 - a.y) / (b.y - a.y);
        a = { x: a.x + (b.x - a.x) * frac, y: 0 };
      } else if (b.y > 0) {
        const frac = (0 - b.y) / (a.y - b.y);
        b = { x: b.x + (a.x - b.x) * frac, y: 0 };
      }
      halfArea += 0.5 * (a.x + b.x) * Math.abs(b.y - a.y);
    }
    return halfArea * 2;
  });

  let volumeM3 = 0;
  for (let i = 0; i < stationZs.length - 1; i++) {
    const dz = Math.abs(stationZs[i + 1] - stationZs[i]);
    volumeM3 += 0.5 * (areas[i] + areas[i + 1]) * dz;
  }

  const bulbLen = Math.abs(HULL_DIMS.bulbTipZ - HULL_DIMS.bulbRootZ);
  const bulbVol = (Math.PI / 6) * HULL_DIMS.bulbHalfW * HULL_DIMS.bulbHalfH * bulbLen * 0.72; // GUESS
  volumeM3 += bulbVol;

  const displacementTonnes = volumeM3 * HULL_DIMS.waterDensity;
  return { volumeM3, displacementTonnes };
}