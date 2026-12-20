import * as THREE from 'three';
import { createShipMaterials } from './materials.js';
import { addHullFittings } from './hullFittings.js';
import { applyHullPaint } from './hullPaint.js';

// Half-width of the gap in the stern bulwark over the stern roller (roller 6 m + bearing blocks), m
const STERN_ROLLER_GAP_HALF = 3.6;
import {
  HULL_DIMS,
  TUNNELS,
  POD_SEATS,
  buildStationZs,
  sampleStationProfile,
  getHalfBreadthAt,
  getKeelY,
  computeDisplacement,
  getDeckY,
  getBulwarkHeight,
} from './hullShape.js';

function snapPointToTunnelRim(pt) {
  for (const t of TUNNELS) {
    const dy = pt.y - t.y;
    const dz = pt.z - t.z;
    const dist = Math.hypot(dy, dz);
    if (dist < t.radius && dist > 1e-6) {
      const scale = t.radius / dist;
      pt.y = t.y + dy * scale;
      pt.z = t.z + dz * scale;
      const signX = pt.x < 0 ? -1 : 1;
      pt.x = signX * getHalfBreadthAt(pt.z, pt.y);
      return true;
    }
  }
  return false;
}

function isQuadInsideTunnel(a, b, c, d) {
  const cy = (a.y + b.y + c.y + d.y) * 0.25;
  const cz = (a.z + b.z + c.z + d.z) * 0.25;
  for (const t of TUNNELS) {
    const dy = cy - t.y;
    const dz = cz - t.z;
    // Claude: cut a slightly LARGER hole; the ragged edge is hidden under the conforming
    // collar plate added in createHull (buildTunnelOpening)
    const rc = t.radius + 0.2;
    if (dy * dy + dz * dz < rc * rc) {
      return true;
    }
  }
  return false;
}

/**
 * Builds the lofted outer shell split strictly along exact horizontal bands:
 * y >= +0.25 (red), [-0.25, +0.25) (boot-top), y < -0.25 (dark red-brown).
 */
function buildLoftedShell(stationZs, profiles, aboveMat, bootMat, belowMat) {
  const numStations = stationZs.length;
  const ptsPerStation = profiles[0].length;

  const loops = stationZs.map((z) => {
    const prof = profiles[0].length === ptsPerStation ? profiles[stationZs.indexOf(z)] : profiles[0];
    const loop = [];
    for (let i = ptsPerStation - 1; i >= 0; i--) {
      const src = prof[i];
      const p = { x: -src.x, y: src.y, z };
      loop.push(p); // Claude: no snapping to the tunnel rim (it bent quads into spikes)
    }
    for (let i = 1; i < ptsPerStation; i++) {
      const src = prof[i];
      const p = { x: src.x, y: src.y, z };
      loop.push(p);
    }
    return loop;
  });

  const loopLen = loops[0].length;
  const aboveTris = [];
  const bootTris = [];
  const belowTris = [];

  const pushTri = (arr, a, b, c) => {
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let s = 0; s < numStations - 1; s++) {
    const l0 = loops[s];
    const l1 = loops[s + 1];
    const segLen = Math.min(l0.length, l1.length);
    for (let i = 0; i < segLen - 1; i++) {
      const a = l0[i];
      const b = l0[i + 1];
      const c = l1[i + 1];
      const d = l1[i];
      if (!a || !b || !c || !d) continue;
      if (isQuadInsideTunnel(a, b, c, d)) continue;

      const avgY = (a.y + b.y + c.y + d.y) * 0.25;
      let target = aboveTris;
      if (avgY < -HULL_DIMS.bootTopHalfH) target = belowTris;
      else if (avgY < HULL_DIMS.bootTopHalfH) target = bootTris;

      pushTri(target, a, b, c);
      pushTri(target, a, c, d);
    }
  }

  const makeGeom = (arr, flipIfInward) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.computeVertexNormals();
    if (flipIfInward) {
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i += 3) {
        const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
        pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
        pos.setXYZ(i + 2, x1, y1, z1);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
    }
    // Claude fix: texture coordinates from the real position (the shell had none, so the paint
    // texture showed as one flat colour). hullPaint.js repeats its plate texture 12 x 2, so
    // u = z / 288, v = y / 32 gives one plate pattern every 24 m along and 16 m up (seams 6 m x 2 m).
    const P = g.attributes.position, uv = new Float32Array(P.count * 2);
    for (let i = 0; i < P.count; i++) { uv[2 * i] = P.getZ(i) / 288; uv[2 * i + 1] = P.getY(i) / 32; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  };

  const testGeom = new THREE.BufferGeometry();
  testGeom.setAttribute('position', new THREE.Float32BufferAttribute(aboveTris, 3));
  testGeom.computeVertexNormals();
  const posAttr = testGeom.attributes.position;
  const nrmAttr = testGeom.attributes.normal;
  let flip = false;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (x > 6.0 && y > 0.3 && y < 2.0 && z > -10 && z < 12) {
      if (nrmAttr.getX(i) < 0) flip = true;
      break;
    }
  }

  const aboveMesh = new THREE.Mesh(makeGeom(aboveTris, flip), aboveMat);
  aboveMesh.name = 'hullShellAbove';
  aboveMesh.castShadow = true;
  aboveMesh.receiveShadow = true;

  const bootMesh = new THREE.Mesh(makeGeom(bootTris, flip), bootMat);
  bootMesh.name = 'hullBootTop';
  bootMesh.receiveShadow = true;

  const belowMesh = new THREE.Mesh(makeGeom(belowTris, flip), belowMat);
  belowMesh.name = 'hullShellBelow';
  belowMesh.receiveShadow = true;

  return { aboveMesh, bootMesh, belowMesh };
}

/**
 * Station-fitted deck strip with upward-facing (+Y) normals.
 */
function buildStationDeckStrip(name, stationZs, profiles, zStart, zEnd, yOffset, mat) {
  const indices = [];
  for (let i = 0; i < stationZs.length; i++) {
    const z = stationZs[i];
    if (z <= zStart && z >= zEnd) indices.push(i);
  }

  const positions = [];
  const uvs = [];
  const triIndices = [];

  for (let k = 0; k < indices.length; k++) {
    const si = indices[k];
    const z = stationZs[si];
    const prof = profiles[si];
    const outerX = prof[prof.length - 1].x;
    const innerX = Math.max(0.04, outerX - HULL_DIMS.bulwarkT);
    const y = getDeckY(z) + yOffset;
    const v = k / Math.max(1, indices.length - 1);

    positions.push(-innerX, y, z);
    uvs.push(0, v);
    positions.push(innerX, y, z);
    uvs.push(1, v);

    if (k < indices.length - 1) {
      const r0 = k * 2;
      const r1 = (k + 1) * 2;
      triIndices.push(r0, r0 + 1, r1 + 1);
      triIndices.push(r0, r1 + 1, r1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(triIndices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Bulwark inner faces (pointing INBOARD toward centreline) and flat TOP CAPS (pointing UP +Y),
 * plus transom inner bulwark face pointing FORWARD (-Z).
 */
function buildBulwarkInnersCapsAndTransom(stationZs, profiles, mat) {
  const positions = [];
  const indices = [];

  for (const side of [-1, 1]) {
    const baseVertex = positions.length / 3;
    const n = stationZs.length;

    // 3 vertices per station: innerBottom, innerTop, outerTop
    for (let i = 0; i < n; i++) {
      const z = stationZs[i];
      const prof = profiles[i];
      const outerX = prof[prof.length - 1].x;
      const innerX = Math.max(0.03, outerX - HULL_DIMS.bulwarkT);
      const deckY = getDeckY(z);
      const topY = deckY + getBulwarkHeight(z);

      positions.push(side * innerX, deckY, z);
      positions.push(side * innerX, topY, z);
      positions.push(side * outerX, topY, z);
    }

    for (let i = 0; i < n - 1; i++) {
      const r0 = baseVertex + i * 3;
      const r1 = baseVertex + (i + 1) * 3;

      // Inner face normals strictly INBOARD (-X for starboard side=+1, +X for port side=-1)
      if (side > 0) {
        indices.push(r0, r1 + 1, r1, r0, r0 + 1, r1 + 1);
      } else {
        indices.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1);
      }

      // Top cap normals strictly UP (+Y)
      indices.push(r0 + 1, r0 + 2, r1 + 2, r0 + 1, r1 + 2, r1 + 1);
    }
  }

  // Transom inner bulwark face (cargoDeckY -> bulwarkTopY at z = +40, normal -Z)
  const sternProf = profiles[0];
  const sternOuterX = sternProf[sternProf.length - 1].x;
  const sternInnerX = Math.max(0.04, sternOuterX - HULL_DIMS.bulwarkT);
  const tDeckY = HULL_DIMS.cargoDeckY;
  const tTopY = tDeckY + HULL_DIMS.cargoBulwarkH;
  const tZ = HULL_DIMS.sternZ - HULL_DIMS.bulwarkT;
  // Claude fix: two pieces, leaving a gap in the middle for the stern roller
  for (const [xa, xb] of [[-sternInnerX, -STERN_ROLLER_GAP_HALF], [STERN_ROLLER_GAP_HALF, sternInnerX]]) {
    const tb = positions.length / 3;
    positions.push(xa, tDeckY, tZ);
    positions.push(xb, tDeckY, tZ);
    positions.push(xb, tTopY, tZ);
    positions.push(xa, tTopY, tZ);
    indices.push(tb, tb + 2, tb + 1, tb, tb + 3, tb + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'bulwarkInnerAndCaps';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the flat vertical transom plate closing z = +40.
 */
function buildTransomPlate(profile, mat) {
  const z = HULL_DIMS.sternZ;
  const shape = new THREE.Shape();
  for (let i = profile.length - 1; i >= 0; i--) {
    const p = profile[i];
    if (i === profile.length - 1) shape.moveTo(-p.x, p.y);
    else shape.lineTo(-p.x, p.y);
  }
  for (let i = 1; i < profile.length; i++) {
    const p = profile[i];
    shape.lineTo(p.x, p.y);
  }
  // Claude fix: notch in the top edge (down to the cargo deck) where the stern roller sits
  const topY = profile[profile.length - 1].y;
  shape.lineTo(STERN_ROLLER_GAP_HALF, topY);
  shape.lineTo(STERN_ROLLER_GAP_HALF, HULL_DIMS.cargoDeckY);
  shape.lineTo(-STERN_ROLLER_GAP_HALF, HULL_DIMS.cargoDeckY);
  shape.lineTo(-STERN_ROLLER_GAP_HALF, topY);
  shape.closePath();

  const geom = new THREE.ShapeGeometry(shape, 16);
  geom.translate(0, 0, z);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'transomPlate';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the vertical forecastle step bulkhead at z = -8 from y = 2.0 to y = 4.8.
 */
function buildForecastleStepPlate(profile, mat) {
  const z = HULL_DIMS.forecastleStepZ;
  const maxX = Math.max(0.5, profile[profile.length - 1].x - HULL_DIMS.bulwarkT);
  const h = HULL_DIMS.forecastleDeckY - HULL_DIMS.cargoDeckY;
  const geom = new THREE.BoxGeometry(maxX * 2, h, 0.25);
  geom.translate(0, HULL_DIMS.cargoDeckY + h * 0.5, z);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'forecastleStepPlate';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds a round, blunt half-ellipsoid bulbous bow (z = -31 to -40, peak near -38.5,
 * radius ~1.6 m wide x 1.9 m tall, blended smoothly into the hull).
 */
function buildBulbousBow(mat) {
  const zRoot = HULL_DIMS.bulbRootZ; // -31
  const zPeak = HULL_DIMS.bulbNosePeakZ; // -38.5
  const zTip = HULL_DIMS.bulbTipZ; // -40
  const radSegs = 28;
  const positions = [];
  const indices = [];

  const rings = [];
  // Fairing body from root (-31) to peak (-38.5)
  const bodySegs = 16;
  for (let i = 0; i <= bodySegs; i++) {
    const t = i / bodySegs;
    const z = zRoot + (zPeak - zRoot) * t;
    const env = Math.pow(Math.sin(t * Math.PI * 0.5), 0.45);
    rings.push({
      z,
      rx: Math.max(0.08, HULL_DIMS.bulbHalfW * env),
      ry: Math.max(0.08, HULL_DIMS.bulbHalfH * env),
      yC: HULL_DIMS.bulbCentreY + 0.15 * (1 - t),
    });
  }

  // Blunt half-ellipsoid nose cap from peak (-38.5) to tip (-40.0)
  const noseSegs = 10;
  for (let i = 1; i <= noseSegs; i++) {
    const u = i / noseSegs; // 0 -> 1
    const z = zPeak + (zTip - zPeak) * u;
    const cap = Math.sqrt(Math.max(0.0004, 1 - u * u));
    rings.push({
      z,
      rx: Math.max(0.02, HULL_DIMS.bulbHalfW * cap),
      ry: Math.max(0.02, HULL_DIMS.bulbHalfH * cap),
      yC: HULL_DIMS.bulbCentreY,
    });
  }

  for (const r of rings) {
    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      positions.push(Math.cos(a) * r.rx, r.yC + Math.sin(a) * r.ry, r.z);
    }
  }

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < radSegs; j++) {
      const r0 = i * (radSegs + 1) + j;
      const r1 = (i + 1) * (radSegs + 1) + j;
      indices.push(r0, r1, r1 + 1);
      indices.push(r0, r1 + 1, r0 + 1);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'bulbousBow';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Centreline skeg (0.6 m thick) from z = +14 to +35.5, bottom edge rising from -6.0 to -2.4.
 */
function buildCentreSkeg(mat) {
  const z0 = HULL_DIMS.skegStartZ; // +14
  const z1 = HULL_DIMS.skegEndZ; // +35.5
  const y0 = -6.0;
  const y1 = HULL_DIMS.skegEndY; // -2.4
  const yTop = -1.2;
  const ht = HULL_DIMS.skegThickness * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(z0, yTop);
  shape.lineTo(z1, yTop);
  shape.lineTo(z1, y1);
  shape.lineTo(z0, y0);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: HULL_DIMS.skegThickness,
    bevelEnabled: false,
  });
  geom.translate(0, 0, -ht);
  geom.rotateY(Math.PI / 2);

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'centreSkeg';
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Tapered bilge keels on both sides (z = -12 to +12, 0.45 m wide) at the turn of the bilge.
 */
function buildBilgeKeels(mat) {
  const zStart = HULL_DIMS.bilgeKeelStartZ; // -12
  const zEnd = HULL_DIMS.bilgeKeelEndZ; // +12
  const segs = 24;
  const width = HULL_DIMS.bilgeKeelWidth;
  const positions = [];
  const indices = [];

  for (const side of [-1, 1]) {
    const base = positions.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = zStart + (zEnd - zStart) * t;
      const taper = Math.sin(Math.min(1, Math.min(t, 1 - t) * 5) * Math.PI * 0.5);
      const w = Math.max(0.03, width * taper);
      const yBilge = getKeelY(z) + 1.05;
      const xRoot = side * getHalfBreadthAt(z, yBilge);
      const xTip = xRoot + side * w;

      positions.push(xRoot, yBilge + 0.04, z);
      positions.push(xTip, yBilge - 0.03, z);
      positions.push(xRoot, yBilge - 0.1, z);
    }

    for (let i = 0; i < segs; i++) {
      const r0 = base + i * 3;
      const r1 = base + (i + 1) * 3;
      if (side > 0) {
        indices.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1);
        indices.push(r0 + 1, r1 + 1, r1 + 2, r0 + 1, r1 + 2, r0 + 2);
      } else {
        indices.push(r0, r1 + 1, r1, r0, r0 + 1, r1 + 1);
        indices.push(r0 + 1, r1 + 2, r1 + 1, r0 + 1, r0 + 2, r1 + 2);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'bilgeKeels';
  mesh.receiveShadow = true;
  return mesh;
}

// -----------------------------------------------------------------------------
// Claude (finish pass, 20 Dec): clean bow-thruster tunnel opening. The shell has a hole cut a
// little larger than the tunnel; on each side a COLLAR plate (an annulus from r = R to R + 0.75
// that follows the hull surface, 1-2 cm proud, same paint and UVs as the shell) hides the ragged
// edge, a black rim ring marks the opening, vertical GRILLE bars follow the hull curve, and the
// tunnel SLEEVE runs from one side's hull surface to the other's (its ends follow the hull, so
// nothing sticks out). The propeller inside stays visible between the grille bars.
// -----------------------------------------------------------------------------
function buildTunnelOpening(hull, t, mats) {
  const R = t.radius;
  const SEG = 56;
  const off = t.name === 'tunnel1' ? 0.012 : 0.017;    // different offsets: overlapping collars never flicker
  const hb = (z, y) => getHalfBreadthAt(z, y);
  const collars = [];
  const darkInside = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.8, metalness: 0.3, side: THREE.DoubleSide });

  // sleeve
  {
    const pos = [];
    for (let i = 0; i < SEG; i++) {
      const a0 = (i / SEG) * Math.PI * 2, a1 = ((i + 1) / SEG) * Math.PI * 2;
      const y0 = t.y + Math.sin(a0) * R, z0 = t.z + Math.cos(a0) * R;
      const y1 = t.y + Math.sin(a1) * R, z1 = t.z + Math.cos(a1) * R;
      const x0 = hb(z0, y0), x1 = hb(z1, y1);
      pos.push(-x0, y0, z0, x0, y0, z0, x1, y1, z1, -x0, y0, z0, x1, y1, z1, -x1, y1, z1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const sleeve = new THREE.Mesh(g, darkInside);
    sleeve.name = t.name + 'Sleeve';
    hull.add(sleeve);
  }

  for (const side of [-1, 1]) {
    // collar plate (annulus) following the hull
    const RINGS = 5, R2 = R + 0.75;
    const pos = [], uv = [], idx = [];
    for (let r = 0; r <= RINGS; r++) {
      const rr = R + (R2 - R) * (r / RINGS);
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        const y = t.y + Math.sin(a) * rr, z = t.z + Math.cos(a) * rr;
        pos.push(side * (hb(z, y) + off), y, z);
        uv.push(z / 288, y / 32);                       // same UVs as the shell texture
      }
    }
    const row = SEG + 1;
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < SEG; i++) {
      const a = r * row + i, b = a + 1, c = a + row, d = c + 1;
      if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);   // normals point outward
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const collar = new THREE.Mesh(g, mats.hullRed);     // material replaced by the painted bottom material
    collar.name = t.name + 'Collar';
    collar.receiveShadow = true;
    hull.add(collar);
    collars.push(collar);

    // rim ring
    const rimPts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const y = t.y + Math.sin(a) * R, z = t.z + Math.cos(a) * R;
      rimPts.push(new THREE.Vector3(side * (hb(z, y) + 0.02), y, z));
    }
    const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, true), 64, 0.055, 8, true), mats.darkSteel);
    hull.add(rim);

    // vertical grille bars following the hull curve
    for (let dz = -R + 0.22; dz < R - 0.1; dz += 0.24) {
      const h = Math.sqrt(R * R - dz * dz) - 0.02;
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const y = t.y - h + (2 * h * k) / 8, z = t.z + dz;
        pts.push(new THREE.Vector3(side * (hb(z, y) + 0.02), y, z));
      }
      hull.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.022, 5, false), mats.darkSteel));
    }
  }
  return collars;
}

function getTunnelSpanX(z, y) {
  const halfB = getHalfBreadthAt(z, y);
  return Math.max(1.2, halfB * 2);
}

/**
 * Creates the 80 m PSV hull ('hull') — shape-first plain colours with level waterline & rims.
 */
export function createHull() {
  const mats = createShipMaterials();

  const hullRedPlain = mats.hullRed.clone();
  const bootTopPlain = new THREE.MeshStandardMaterial({
    color: 0x261414,
    roughness: 0.65,
    metalness: 0.25,
  });
  const hullBelowPlain = new THREE.MeshStandardMaterial({
    color: 0x4a1916,
    roughness: 0.72,
    metalness: 0.15,
  });
  const cargoDeckPlain = new THREE.MeshStandardMaterial({
    color: 0x6e4b32,
    roughness: 0.82,
    metalness: 0.08,
  });
  const foreDeckPlain = new THREE.MeshStandardMaterial({
    color: 0x6f767e,
    roughness: 0.7,
    metalness: 0.35,
  });

  const hull = new THREE.Group();
  hull.name = 'hull';

  const stationZs = buildStationZs(164);
  const profiles = stationZs.map((z) => sampleStationProfile(z));

  const { aboveMesh, bootMesh, belowMesh } = buildLoftedShell(
    stationZs,
    profiles,
    hullRedPlain,
    bootTopPlain,
    hullBelowPlain
  );
  hull.add(aboveMesh, bootMesh, belowMesh);

  hull.add(buildBulbousBow(hullBelowPlain));
  hull.add(buildCentreSkeg(hullBelowPlain));
  hull.add(buildBilgeKeels(hullBelowPlain));
  hull.add(buildTransomPlate(profiles[0], hullRedPlain));
  hull.add(buildBulwarkInnersCapsAndTransom(stationZs, profiles, hullRedPlain));

  const stepStationIdx = stationZs.findIndex((z) => Math.abs(z - HULL_DIMS.forecastleStepZ) < 1e-6);
  hull.add(buildForecastleStepPlate(profiles[Math.max(0, stepStationIdx)], hullRedPlain));

  hull.add(
    buildStationDeckStrip(
      'cargoDeck',
      stationZs,
      profiles,
      HULL_DIMS.sternZ,
      HULL_DIMS.forecastleStepZ,
      0.02,
      cargoDeckPlain
    )
  );
  hull.add(
    buildStationDeckStrip(
      'forecastleDeck',
      stationZs,
      profiles,
      HULL_DIMS.forecastleStepZ,
      HULL_DIMS.stemDeckZ,
      0.02,
      foreDeckPlain
    )
  );

  const tunnelCollars = [];
  for (const t of TUNNELS) {
    const marker = new THREE.Object3D();
    marker.name = t.name;
    marker.position.set(0, t.y, t.z);
    hull.add(marker);

    // Claude (finish pass): clean tunnel opening, see buildTunnelOpening()
    tunnelCollars.push(...buildTunnelOpening(hull, t, mats));
  }

  for (const pod of POD_SEATS) {
    const marker = new THREE.Object3D();
    marker.name = pod.name;
    marker.position.set(pod.x, pod.seatY - 0.12, pod.z);
    hull.add(marker);

    const seat = new THREE.Mesh(
      new THREE.CylinderGeometry(pod.radius, pod.radius * 1.05, 0.24, 24),
      mats.darkSteel
    );
    seat.position.set(pod.x, pod.seatY, pod.z);
    hull.add(seat);
  }

  const { displacementTonnes } = computeDisplacement(stationZs, profiles);
  hull.userData.displacementTonnes = displacementTonnes;
  console.log(`[hull] displacementTonnes = ${displacementTonnes.toFixed(1)} t`);

  // Reply 2: fenders, anchors, stern roller, stays, freeing ports, bollards
  addHullFittings(hull, mats);
  // Reply 3: paint, deck textures, red deck grid, name / draught / Plimsoll / rescue zone decals
  applyHullPaint(hull, mats);
  // the tunnel collar plates wear the same painted/texture material as the bottom shell
  const belowShell = hull.getObjectByName('hullShellBelow');
  for (const c of tunnelCollars) if (belowShell) c.material = belowShell.material;

  return hull;
}