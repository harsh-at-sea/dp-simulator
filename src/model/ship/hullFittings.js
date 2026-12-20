import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  HULL_DIMS,
  getHalfBreadthAt,
  getDeckY,
  getBulwarkHeight,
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

/**
 * 1. Horizontal rubber fender belt along both sides at y = 1.0 m (z = +39.6 to -30.0),
 *    leaving a rescue-zone gap from z = +4.5 to z = -4.0, with round end caps.
 */
function buildHorizontalFenderBelt(mats) {
  const group = new THREE.Group();
  group.name = 'horizontalFenderBelt';

  const y = 1.0;
  const radius = 0.28;
  const segments = [
    [39.6, 4.5],
    [-4.0, -30.0],
  ];

  for (const side of [-1, 1]) {
    for (const [zStart, zEnd] of segments) {
      const pts = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const z = zStart + (zEnd - zStart) * t;
        const x = side * (getHalfBreadthAt(z, y) + radius * 0.45);
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, steps, radius, 12, false),
        mats.rubber
      );
      tube.castShadow = true;
      group.add(tube);

      for (const endPt of [pts[0], pts[pts.length - 1]]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), mats.rubber);
        cap.position.copy(endPt);
        group.add(cap);
      }
    }
  }

  return group;
}

/**
 * 2. Vertical black fender pairs at z = +34, +22.5, +6.5, -16.5 (0.7 m apart),
 *    following the hull curve from y = 0.4 m up to the bulwark top.
 */
function buildVerticalFenderPairs(mats) {
  const group = new THREE.Group();
  group.name = 'verticalFenderPairs';

  const zCenters = [34.0, 22.5, 6.5, -16.5];
  const pairOffset = 0.35; // 0.7 m apart
  const radius = 0.17;
  const yBot = 0.4;

  for (const side of [-1, 1]) {
    for (const zc of zCenters) {
      for (const dz of [-pairOffset, pairOffset]) {
        const z = zc + dz;
        const yTop = getDeckY(z) + getBulwarkHeight(z);
        const pts = [];
        const steps = 12;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const y = yBot + (yTop - yBot) * t;
          const x = side * (getHalfBreadthAt(z, y) + radius * 0.42);
          pts.push(new THREE.Vector3(x, y, z));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, steps, radius, 10, false),
          mats.rubber
        );
        tube.castShadow = true;
        group.add(tube);
      }
    }
  }

  return group;
}

/**
 * 3. Anchor pockets (z = -35.2, y = +3.4): recessed pocket with stockless anchor
 *    (shank, crown, two flukes, shackle) + straight internal hawse pipe slanting
 *    up and inboard to a deck-level hawse collar on the forecastle deck.
 */
function buildAnchorPocketsAndHawse(mats) {
  const group = new THREE.Group();
  group.name = 'anchorPockets';

  const zPocket = -35.2;
  const yPocket = 3.4;

  for (const side of [-1, 1]) {
    const xShell = side * getHalfBreadthAt(zPocket, yPocket);
    const pocketGroup = new THREE.Group();
    pocketGroup.position.set(xShell, yPocket, zPocket);
    pocketGroup.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

    // Dark recessed pocket housing
    const recess = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.58, 0.36), mats.wireRope);
    recess.position.set(0, 0, -0.14);
    pocketGroup.add(recess);

    // Stockless anchor: shank, crown, two flukes, shackle
    const shank = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.38, 0.16), mats.darkSteel);
    shank.position.set(0, 0.14, 0.03);
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 14), mats.darkSteel);
    shackle.position.set(0, 0.88, 0.03);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.22), mats.darkSteel);
    crown.position.set(0, -0.54, 0.05);
    const flukeGeom = new THREE.BoxGeometry(0.3, 0.62, 0.12);
    const flukeL = new THREE.Mesh(flukeGeom, mats.darkSteel);
    flukeL.position.set(-0.44, -0.34, 0.07);
    flukeL.rotation.z = 0.26;
    const flukeR = new THREE.Mesh(flukeGeom, mats.darkSteel);
    flukeR.position.set(0.44, -0.34, 0.07);
    flukeR.rotation.z = -0.26;
    pocketGroup.add(shank, shackle, crown, flukeL, flukeR);

    // Straight internal hawse pipe from pocket back (-Z in pocketGroup local frame) up to deck
    // Claude fix: in this turned group local -Z points INBOARD and local x = -side points AFT.
    // (The original aimed the pipe to local +Z = outboard, so it ran up the outside of the hull.)
    const deckTopY = getDeckY(zPocket + 1.5) + 0.06;
    const startPt = new THREE.Vector3(0, 0.45, -0.28);
    const endPt = new THREE.Vector3(-side * 1.5, deckTopY - yPocket, -2.2); // 1.5 m aft, 2.2 m inboard, GUESS
    const spanVec = new THREE.Vector3().subVectors(endPt, startPt);
    const spanLen = spanVec.length();

    const pipeGeom = new THREE.CylinderGeometry(0.31, 0.31, spanLen, 16, 1, true);
    const pipeMesh = new THREE.Mesh(pipeGeom, mats.darkSteel);
    pipeMesh.position.copy(startPt).addScaledVector(spanVec, 0.5);
    pipeMesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      spanVec.clone().normalize()
    );
    pocketGroup.add(pipeMesh);

    // Deck-level hawse collar on forecastle deck
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.52, 0.16, 18),
      mats.darkSteel
    );
    collar.position.copy(endPt).add(new THREE.Vector3(0, 0.06, 0));
    pocketGroup.add(collar);

    group.add(pocketGroup);
  }

  return group;
}

/**
 * 4. Stern roller recessed across the top of the stern at z = +39.5 (6.0 m long,
 *    1.0 m dia, yellow, top flush with cargo deck y = 2.0), with cradle, bearing
 *    blocks, and a bulwark gap across its 6 m span.
 */
function buildSternRoller(mats) {
  const group = new THREE.Group();
  group.name = 'sternRoller';

  const length = 6.0;
  const radius = 0.5; // 1.0 m diameter
  // Claude fix: the original roller sat fully under the deck and inside the transom (invisible).
  // Now its top stands 0.15 m above the cargo deck and it sticks out 0.4 m behind the transom,
  // in the gap that hull.js leaves in the stern bulwark (STERN_ROLLER_GAP_HALF).
  const yTop = HULL_DIMS.cargoDeckY + 0.15; // 2.15
  const yCenter = yTop - radius; // 1.65
  const z = HULL_DIMS.sternZ - 0.1; // +39.9

  const roller = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, 24).rotateZ(Math.PI / 2),
    mats.safetyYellow
  );
  roller.position.set(0, yCenter, z);
  roller.castShadow = true;
  group.add(roller);

  // Steel recess cradle under the roller
  const cradle = new THREE.Mesh(
    new THREE.BoxGeometry(length + 0.4, 0.24, 1.15),
    mats.darkSteel
  );
  cradle.position.set(0, yCenter - radius - 0.08, z);
  group.add(cradle);

  // End flanges, bearing blocks, and bulwark gap cheek plates
  for (const side of [-1, 1]) {
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.16, radius * 1.16, 0.1, 24).rotateZ(Math.PI / 2),
      mats.darkSteel
    );
    flange.position.set(side * length * 0.5, yCenter, z);
    group.add(flange);

    const block = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.78), mats.darkSteel);
    block.position.set(side * (length * 0.5 + 0.3), yCenter - 0.1, z);
    group.add(block);

    // Cheek post marking the 6 m bulwark gap
    const cheek = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, HULL_DIMS.cargoBulwarkH, 0.55),
      mats.hullRed
    );
    cheek.position.set(side * 3.7, HULL_DIMS.cargoDeckY + HULL_DIMS.cargoBulwarkH * 0.5, HULL_DIMS.sternZ - 0.28);   // ends of the bulwark gap
    group.add(cheek);
  }

  return group;
}

/**
 * 5. Bulwark stays: triangular brackets inside the cargo deck bulwark every 2.5 m (InstancedMesh).
 */
function buildBulwarkStays(mats) {
  const zPositions = [];
  for (let z = HULL_DIMS.sternZ - 2.0; z >= HULL_DIMS.forecastleStepZ + 1.5; z -= 2.5) {
    zPositions.push(z);
  }

  const triShape = new THREE.Shape();
  triShape.moveTo(0, 0);
  triShape.lineTo(0.45, 0);
  triShape.lineTo(0, HULL_DIMS.cargoBulwarkH - 0.06);
  triShape.closePath();

  const stayGeom = new THREE.ExtrudeGeometry(triShape, {
    depth: 0.06,
    bevelEnabled: false,
  });
  stayGeom.translate(0, 0, -0.03);

  const total = zPositions.length * 2;
  const inst = new THREE.InstancedMesh(stayGeom, mats.hullRed, total);
  const dummy = new THREE.Object3D();
  let idx = 0;

  for (const side of [-1, 1]) {
    for (const z of zPositions) {
      const xInner = side * (getHalfBreadthAt(z, HULL_DIMS.cargoDeckY) - HULL_DIMS.bulwarkT);
      dummy.position.set(xInner, HULL_DIMS.cargoDeckY, z);
      dummy.rotation.set(0, side > 0 ? Math.PI : 0, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.name = 'bulwarkStays';
  return inst;
}

/**
 * 6. Freeing ports: rectangular openings (0.9 m x 0.3 m) at deck level (bottom at y = 2.0)
 *    every 4 m, with a flap plate hinged at the top edge.
 */
function buildFreeingPorts(mats) {
  const group = new THREE.Group();
  group.name = 'freeingPorts';

  const portH = 0.3;
  const portW = 0.9;
  const parts = [];

  for (let z = HULL_DIMS.sternZ - 4.0; z >= HULL_DIMS.forecastleStepZ + 3.0; z -= 4.0) {
    for (const side of [-1, 1]) {
      const xOuter = side * (getHalfBreadthAt(z, HULL_DIMS.cargoDeckY) - 0.02);
      const yBottom = HULL_DIMS.cargoDeckY;
      const yCenter = yBottom + portH * 0.5;

      const frame = new THREE.BoxGeometry(0.16, portH + 0.04, portW + 0.06);
      frame.translate(xOuter, yCenter, z);
      parts.push(prepForMerge(frame));

      // Top-hinged flap pivot at yBottom + portH
      const flap = new THREE.BoxGeometry(0.04, portH - 0.03, portW - 0.06);
      flap.translate(0, -(portH - 0.03) * 0.5, 0);
      flap.rotateX(side * 0.16);
      flap.translate(xOuter - side * 0.08, yBottom + portH, z);
      parts.push(prepForMerge(flap));
    }
  }

  const mesh = new THREE.Mesh(mergeGeometries(parts, false), mats.darkSteel);
  mesh.name = 'freeingPortFlaps';
  group.add(mesh);
  return group;
}

/**
 * 7. Mooring fittings: 2 double bollards per side aft (z = +34) & forecastle (z = -30),
 *    plus closed fairleads in the bulwark beside them.
 */
function buildMooringFittings(mats) {
  const group = new THREE.Group();
  group.name = 'hullMooringFittings';

  const postGeom = new THREE.CylinderGeometry(0.14, 0.16, 0.68, 14);
  const capGeom = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14);
  const baseGeom = new THREE.BoxGeometry(0.95, 0.06, 0.45);
  const fairleadGeom = new THREE.BoxGeometry(0.28, 0.24, 0.55);

  const clusters = [
    { z: 34.0, y: HULL_DIMS.cargoDeckY },
    { z: -30.0, y: getDeckY(-30.0) },
  ];

  for (const side of [-1, 1]) {
    for (const c of clusters) {
      const halfB = getHalfBreadthAt(c.z, c.y);
      for (const dz of [-1.2, 1.2]) {
        const z = c.z + dz;
        const xBollard = side * (halfB - 1.15); // GUESS

        const base = new THREE.Mesh(baseGeom, mats.darkSteel);
        base.position.set(xBollard, c.y + 0.03, z);
        group.add(base);

        for (const dx of [-0.26, 0.26]) {
          const post = new THREE.Mesh(postGeom, mats.darkSteel);
          post.position.set(xBollard + dx, c.y + 0.4, z);
          const cap = new THREE.Mesh(capGeom, mats.darkSteel);
          cap.position.set(xBollard + dx, c.y + 0.76, z);
          group.add(post, cap);
        }

        const fairlead = new THREE.Mesh(fairleadGeom, mats.darkSteel);
        fairlead.position.set(side * (halfB - 0.05), c.y + 0.42, z);
        group.add(fairlead);
      }
    }
  }

  return group;
}

/**
 * Adds all hull fittings onto the provided 'hull' group.
 */
export function addHullFittings(hull, mats) {
  hull.add(buildHorizontalFenderBelt(mats));
  hull.add(buildVerticalFenderPairs(mats));
  hull.add(buildAnchorPocketsAndHawse(mats));
  hull.add(buildSternRoller(mats));
  hull.add(buildBulwarkStays(mats));
  hull.add(buildFreeingPorts(mats));
  hull.add(buildMooringFittings(mats));
  hull.add(buildSternGuardRail(mats)); // Claude (20 Dec)
}

// -----------------------------------------------------------------------------
// Claude (20 Dec): stern guard rail. Across the stern-roller gap (x -3.6..+3.6) the deck was
// open to the sea. Real PSVs close it with REMOVABLE stanchions in deck sockets and two chains
// (taken out when cargo or anchors go over the roller). Yellow stanchions, sagging chains,
// plus a pipe guard rail on top of the transom bulwark on both sides of the gap. GUESS sizes.
// -----------------------------------------------------------------------------
function buildSternGuardRail(mats) {
  const g = new THREE.Group();
  g.name = 'sternGuardRail';
  const deckY = HULL_DIMS.cargoDeckY;            // 2.0
  const z = 39.3;                                 // just forward of the roller
  const H = 1.1;
  const xs = [-3.45, -1.75, 0, 1.75, 3.45];
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x9a9a95, roughness: 0.45, metalness: 0.8 });
  for (const x of xs) {
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 10), mats.darkSteel);
    socket.position.set(x, deckY + 0.05, z);
    g.add(socket);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, H, 10), mats.safetyYellow);
    post.position.set(x, deckY + H / 2, z);
    g.add(post);
    for (const h of [H * 0.55, H - 0.06]) {
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 5, 10), mats.darkSteel);
      eye.position.set(x, deckY + h, z);
      g.add(eye);
    }
  }
  // chains: sagging curves between neighbouring stanchions, two heights
  for (let i = 0; i < xs.length - 1; i++) {
    for (const h of [H * 0.55, H - 0.06]) {
      const a = xs[i], b = xs[i + 1];
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        pts.push(new THREE.Vector3(a + (b - a) * t, deckY + h - 0.12 * Math.sin(Math.PI * t), z));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.018, 5, false), chainMat));
    }
  }
  // pipe guard rail on top of the transom bulwark, outboard of the gap
  const top = deckY + HULL_DIMS.cargoBulwarkH;     // bulwark top 3.1
  const halfB = getHalfBreadthAt(39.8, top) - 0.25;
  for (const s of [-1, 1]) {
    const x0 = s * 3.75, x1 = s * halfB;
    const n = 4;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * (i / n);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), mats.safetyYellow);
      post.position.set(x, top + 0.3, 39.75);
      g.add(post);
    }
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, Math.abs(x1 - x0), 8), mats.safetyYellow);
    rail.rotation.z = Math.PI / 2;
    rail.position.set((x0 + x1) / 2, top + 0.6, 39.75);
    g.add(rail);
  }
  return g;
}