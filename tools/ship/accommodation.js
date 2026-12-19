import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createShipMaterials } from './materials.js';
import {
  HULL_DIMS,
  getDeckHalfBeam,
  getDeckY,
} from './hullShape.js';

function prepForMerge(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function buildLoftedWallStrip({
  name,
  zStart,
  zEnd,
  yBotFn,
  yTopFn,
  xInsetFn,
  material,
  steps = 56,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (const side of [-1, 1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const z = zStart + (zEnd - zStart) * t;
      const y0 = yBotFn(z);
      const y1 = yTopFn(z);
      const x = side * Math.max(0.18, xInsetFn(z, y0, y1));

      positions.push(x, y0, z);
      uvs.push(t, 0);
      positions.push(x, y1, z);
      uvs.push(t, 1);
    }

    for (let i = 0; i < steps; i++) {
      const r0 = base + i * 2;
      const r1 = base + (i + 1) * 2;
      if (side > 0) {
        indices.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1);
      } else {
        indices.push(r0, r1 + 1, r1, r0, r0 + 1, r1 + 1);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildDeckCapStrip({ name, zStart, zEnd, yFn, halfWidthFn, material, steps = 48 }) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = zStart + (zEnd - zStart) * t;
    const y = yFn(z);
    const hw = Math.max(0.18, halfWidthFn(z));

    positions.push(-hw, y, z);
    uvs.push(0, t);
    positions.push(hw, y, z);
    uvs.push(1, t);

    if (i < steps) {
      const r0 = i * 2;
      const r1 = (i + 1) * 2;
      indices.push(r0, r0 + 1, r1 + 1, r0, r1 + 1, r1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

function buildHandrailRun(points, height, mat) {
  const parts = [];
  const dummy = new THREE.Object3D();
  const postGeom = new THREE.CylinderGeometry(0.024, 0.024, height, 6);

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const g = postGeom.clone();
    g.translate(p.x, p.y + height * 0.5, p.z);
    parts.push(prepForMerge(g));

    if (i < points.length - 1) {
      const q = points[i + 1];
      const v0 = new THREE.Vector3(p.x, p.y + height, p.z);
      const v1 = new THREE.Vector3(q.x, q.y + height, q.z);
      const dir = new THREE.Vector3().subVectors(v1, v0);
      const len = dir.length();
      if (len > 0.02) {
        const rail = new THREE.CylinderGeometry(0.024, 0.024, len, 6);
        dummy.position.copy(v0).addScaledVector(dir, 0.5);
        dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
        dummy.updateMatrix();
        rail.applyMatrix4(dummy.matrix);
        parts.push(prepForMerge(rail));
      }
    }
  }
  return new THREE.Mesh(mergeGeometries(parts, false), mat);
}

function buildDeckhouse(mats, accWindowGlassMat) {
  const group = new THREE.Group();
  group.name = 'deckhouse';

  const zAft = -1.5;
  const zFwd = HULL_DIMS.forecastleStepZ; // -8.0
  const len = Math.abs(zAft - zFwd);
  const zMid = (zAft + zFwd) * 0.5;
  const bulwarkTopY = HULL_DIMS.cargoDeckY + HULL_DIMS.cargoBulwarkH; // 3.1
  const topDeckY = 7.6;

  const portHalfB = getDeckHalfBeam(-4.8);
  const portWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, topDeckY - bulwarkTopY, len),
    mats.hullRed
  );
  portWall.position.set(-portHalfB + 0.14, bulwarkTopY + (topDeckY - bulwarkTopY) * 0.5, zMid);
  portWall.castShadow = true;
  portWall.receiveShadow = true;
  group.add(portWall);

  // Starboard rescue-boat recess (z = -2.5 to -8.0, floor y = 3.2, h = 3.0, depth = 4.5)
  const recessFloorY = 3.2; // GUESS
  const recessH = 3.0;
  const recessDepth = 4.5; // GUESS
  const stbdX = portHalfB;

  const floor = new THREE.Mesh(new THREE.BoxGeometry(recessDepth, 0.18, 5.5), mats.darkSteel);
  floor.position.set(stbdX - recessDepth * 0.5, recessFloorY - 0.09, -5.25);
  group.add(floor);

  for (const dz of [-1.4, 1.4]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 0.35), mats.rubber);
    pad.position.set(stbdX - 1.6, recessFloorY + 0.11, -5.25 + dz);
    group.add(pad);
  }

  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, recessH, 5.5),
    mats.superstructureWhite
  );
  backWall.position.set(stbdX - recessDepth + 0.12, recessFloorY + recessH * 0.5, -5.25);
  group.add(backWall);

  const cheekFwd = new THREE.Mesh(
    new THREE.BoxGeometry(recessDepth, recessH, 0.24),
    mats.superstructureWhite
  );
  cheekFwd.position.set(stbdX - recessDepth * 0.5, recessFloorY + recessH * 0.5, -7.88);
  group.add(cheekFwd);

  const cheekAft = new THREE.Mesh(
    new THREE.BoxGeometry(recessDepth, recessH, 0.24),
    mats.superstructureWhite
  );
  cheekAft.position.set(stbdX - recessDepth * 0.5, recessFloorY + recessH * 0.5, -2.58);
  group.add(cheekAft);

  const aftCap = new THREE.Mesh(
    new THREE.BoxGeometry(portHalfB * 1.9, topDeckY - bulwarkTopY, 1.0),
    mats.hullRed
  );
  aftCap.position.set(0, bulwarkTopY + (topDeckY - bulwarkTopY) * 0.5, -2.0);
  aftCap.castShadow = true;
  group.add(aftCap);

  const upperBand = new THREE.Mesh(
    new THREE.BoxGeometry(portHalfB * 1.9, topDeckY - (recessFloorY + recessH), 5.5),
    mats.superstructureWhite
  );
  upperBand.position.set(
    0,
    recessFloorY + recessH + (topDeckY - (recessFloorY + recessH)) * 0.5,
    -5.25
  );
  group.add(upperBand);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(portHalfB * 1.94, 0.18, len + 0.2),
    mats.darkSteel
  );
  roof.position.set(0, topDeckY + 0.09, zMid);
  roof.receiveShadow = true;
  group.add(roof);

  const frcRecess = new THREE.Object3D();
  frcRecess.name = 'frcRecess';
  frcRecess.position.set(stbdX - recessDepth * 0.5, recessFloorY, -5.25);
  group.add(frcRecess);

  // Claude: removed the old floating stair treads (no stringers or rails) that stood
  // in the middle of the deckhouse aft face. The stair towers in accommodationDetails.js
  // replace them.

  const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.11, 10, 18), mats.rescueOrange);
  buoy.position.set(-1.5, 4.5, zAft + 0.12);
  group.add(buoy);

  const dhWin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.08), accWindowGlassMat);
  dhWin.position.set(2.9, 5.4, zAft + 0.04);
  group.add(dhWin);

  return group;
}

function getForecastleRoofTopY(z) {
  if (z >= -29.4) return 10.4;
  const t = Math.max(0, Math.min(1, (-29.4 - z) / (-29.4 - HULL_DIMS.stemDeckZ)));
  return 10.4 + 0.8 * t; // GUESS
}

function buildAccommodationBlock(mats, accWindowGlassMat) {
  const group = new THREE.Group();
  group.name = 'accommodationBlock';

  const zStart = HULL_DIMS.forecastleStepZ; // -8.0
  const zStem = HULL_DIMS.stemDeckZ; // -39.8

  // Flush A/B red side walls continuing all the way to the stem above bulwark top
  group.add(
    buildLoftedWallStrip({
      name: 'abTierRedWalls',
      zStart,
      zEnd: zStem,
      yBotFn: (z) => getDeckY(z) + HULL_DIMS.foreBulwarkH,
      yTopFn: (z) => getForecastleRoofTopY(z),
      xInsetFn: (z) => getDeckHalfBeam(z),
      material: mats.hullRed,
      steps: 64,
    })
  );

  // Full-width B-deck walkway from z = -8.0 to -31.0
  group.add(
    buildDeckCapStrip({
      name: 'bDeckFullWalkway',
      zStart,
      zEnd: -31.0,
      yFn: () => 10.4,
      halfWidthFn: (z) => getDeckHalfBeam(z),
      material: mats.superstructureWhite,
      steps: 40,
    })
  );

  // Handrails at outer edge of B-deck walkway
  for (const side of [-1, 1]) {
    const railPts = [];
    for (let z = zStart; z >= -29.0; z -= 2.4) {
      railPts.push({ x: side * (getDeckHalfBeam(z) - 0.1), y: 10.48, z });
    }
    group.add(buildHandrailRun(railPts, 1.0, mats.superstructureWhite));
  }

  // Enclosed V-shaped white forecastle roof deck
  group.add(
    buildDeckCapStrip({
      name: 'forecastleVDeck',
      zStart: -29.4,
      zEnd: zStem,
      yFn: (z) => getForecastleRoofTopY(z) + 0.08,
      halfWidthFn: (z) => Math.max(0.12, getDeckHalfBeam(z) - 0.08),
      material: mats.superstructureWhite,
      steps: 36,
    })
  );

  // Rounded bull-nose coaming along V-deck edge
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const z = -29.4 + (zStem - -29.4) * t;
      pts.push(new THREE.Vector3(side * getDeckHalfBeam(z), getForecastleRoofTopY(z), z));
    }
    const coaming = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.3, 10, false),
      mats.superstructureWhite
    );
    coaming.name = side < 0 ? 'forecastleCoamingPort' : 'forecastleCoamingStbd';
    group.add(coaming);

    const railPts = pts.filter((_, idx) => idx % 3 === 0).map((p) => ({
      x: p.x * 0.96,
      y: p.y + 0.25,
      z: p.z,
    }));
    group.add(buildHandrailRun(railPts, 0.95, mats.superstructureWhite));
  }

  // C tier (white, inset ~0.8 m, y = 10.4 to 13.2, z = -8.0 to -29.4)
  const cEnd = -29.4;
  group.add(
    buildLoftedWallStrip({
      name: 'cTierWhiteWalls',
      zStart,
      zEnd: cEnd,
      yBotFn: () => 10.4,
      yTopFn: () => 13.2,
      xInsetFn: (z) => Math.max(0.35, getDeckHalfBeam(z) - 0.8),
      material: mats.superstructureWhite,
      steps: 36,
    })
  );

  // Closed aft bulkheads at z = -8.0 (plain doors removed; replaced by watertight doors in Reply 3)
  const abHalfW = getDeckHalfBeam(zStart);
  const abAftWall = new THREE.Mesh(
    new THREE.BoxGeometry(abHalfW * 2, 2.8, 0.28),
    mats.hullRed
  );
  abAftWall.name = 'abTierAftBulkhead';
  abAftWall.position.set(0, 7.6 + 1.4, zStart + 0.14);
  group.add(abAftWall);

  const cDeckHalfW = Math.max(0.4, getDeckHalfBeam(-10.0) - 0.8);
  const cAftWall = new THREE.Mesh(
    new THREE.BoxGeometry(cDeckHalfW * 2, 2.8, 0.28),
    mats.superstructureWhite
  );
  cAftWall.name = 'cTierAftBulkhead';
  cAftWall.position.set(0, 10.4 + 1.4, zStart + 0.14);
  group.add(cAftWall);

  // Forward closing bulkhead at z = -31.0
  const fwdClose = new THREE.Mesh(
    new THREE.BoxGeometry(getDeckHalfBeam(zEndPlaceholder(zStart)) * 1.6, 5.2, 0.28),
    mats.hullRed
  );
  fwdClose.position.set(0, 7.6, -31.0);
  group.add(fwdClose);

  // Deck vents
  const ventParts = [];
  for (const sx of [-4.2, 4.2]) {
    const v = new THREE.CylinderGeometry(0.22, 0.25, 0.9, 10);
    v.translate(sx, 10.85, -9.8);
    ventParts.push(prepForMerge(v));
  }
  group.add(new THREE.Mesh(mergeGeometries(ventParts, false), mats.superstructureWhite));

  return group;
}

function zEndPlaceholder(fallback) {
  return fallback === -8.0 ? -31.0 : fallback;
}

export function createAccommodation() {
  const mats = createShipMaterials();
  const accWindowGlass = new THREE.MeshStandardMaterial({
    name: 'accWindowGlass',
    color: 0x1a2630,
    metalness: 0.55,
    roughness: 0.18,
  });

  const acc = new THREE.Group();
  acc.name = 'accommodation';

  acc.add(buildDeckhouse(mats, accWindowGlass));
  acc.add(buildAccommodationBlock(mats, accWindowGlass));

  return acc;
}