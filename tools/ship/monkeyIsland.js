import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createShipMaterials } from './materials.js';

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

function createRailBox(length, height, postsCount, mat) {
  const parts = [];
  const postGeom = new THREE.CylinderGeometry(0.02, 0.02, height, 6);
  for (let i = 0; i < postsCount; i++) {
    const t = postsCount === 1 ? 0 : i / (postsCount - 1);
    const x = -length * 0.5 + t * length;
    const p = postGeom.clone();
    p.translate(x, height * 0.5, 0);
    parts.push(prepForMerge(p));
  }
  for (const frac of [0.52, 1.0]) {
    const rail = new THREE.CylinderGeometry(0.02, 0.02, length, 6);
    rail.rotateZ(Math.PI / 2);
    rail.translate(0, height * frac, 0);
    parts.push(prepForMerge(rail));
  }
  return new THREE.Mesh(mergeGeometries(parts, false), mat);
}

/**
 * Builds the black mast, yard arm, radar platform, top cross bar, and mast ladder rungs.
 */
function buildMastStructure(mats) {
  const g = new THREE.Group();
  g.name = 'mastStructure';

  const mastZ = -21.0;
  const roofY = 16.54;
  const topY = 26.8;
  const mastH = topY - roofY;

  const mastParts = [];
  const gratingParts = [];

  // Tapered main mast pole + base collar
  const pole = new THREE.CylinderGeometry(0.14, 0.34, mastH, 16);
  pole.translate(0, roofY + mastH * 0.5, mastZ);
  mastParts.push(prepForMerge(pole));

  const collar = new THREE.CylinderGeometry(0.46, 0.52, 0.28, 16);
  collar.translate(0, roofY + 0.14, mastZ);
  mastParts.push(prepForMerge(collar));

  // Diagonal support struts from roof to mast
  for (const [sx, sz] of [
    [-0.95, mastZ - 0.95],
    [0.95, mastZ - 0.95],
    [-0.95, mastZ + 0.95],
    [0.95, mastZ + 0.95],
  ]) {
    const a = new THREE.Vector3(sx, roofY, sz);
    const b = new THREE.Vector3(0, roofY + 3.4, mastZ);
    const dir = new THREE.Vector3().subVectors(b, a);
    // Claude fix: a geometry has no .position/.quaternion (that crashed the page) — turn and
    // move the geometry itself instead.
    const strut = new THREE.CylinderGeometry(0.045, 0.055, dir.length(), 8);
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    strut.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    strut.translate(mid.x, mid.y, mid.z);
    mastParts.push(prepForMerge(strut));
  }

  // Cross trees / yard arm at y = 21.2 reaching x ±3.4 with end grating platforms
  const yardY = 21.2;
  const yardBar = new THREE.CylinderGeometry(0.09, 0.09, 6.8, 10);
  yardBar.rotateZ(Math.PI / 2);
  yardBar.translate(0, yardY, mastZ);
  mastParts.push(prepForMerge(yardBar));

  for (const side of [-1, 1]) {
    const plat = new THREE.BoxGeometry(1.1, 0.08, 1.1);
    plat.translate(side * 3.15, yardY - 0.04, mastZ);
    gratingParts.push(prepForMerge(plat));

    const railF = createRailBox(1.1, 0.85, 3, mats.wireRope);
    railF.position.set(side * 3.15, yardY, mastZ - 0.55);
    g.add(railF);
    const railA = createRailBox(1.1, 0.85, 3, mats.wireRope);
    railA.position.set(side * 3.15, yardY, mastZ + 0.55);
    g.add(railA);
  }

  // Radar platform on FRONT of mast at y = 19.4 reaching ~2.3 m forward (to z ~ -23.3)
  const radarPlatY = 19.4;
  const platLen = 2.55; // GUESS clears 1.2 m X-band sweep radius
  const platZCenter = mastZ - platLen * 0.5 + 0.25;
  const radarPlat = new THREE.BoxGeometry(2.4, 0.1, platLen);
  radarPlat.translate(0, radarPlatY - 0.05, platZCenter);
  gratingParts.push(prepForMerge(radarPlat));

  for (const side of [-1, 1]) {
    const sideRail = createRailBox(platLen, 0.9, 3, mats.wireRope);
    sideRail.rotation.y = Math.PI / 2;
    sideRail.position.set(side * 1.2, radarPlatY, platZCenter);
    g.add(sideRail);
  }
  const frontRail = createRailBox(2.4, 0.9, 3, mats.wireRope);
  frontRail.position.set(0, radarPlatY, platZCenter - platLen * 0.5);
  g.add(frontRail);

  // Ladder rungs on mast up to radar platform & yard arm
  const rungCount = 16;
  const rungs = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.42, 6).rotateZ(Math.PI / 2),
    mats.wireRope,
    rungCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rungCount; i++) {
    const y = roofY + 0.5 + i * 0.35;
    dummy.position.set(0, y, mastZ + 0.32);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    rungs.setMatrixAt(i, dummy.matrix);
  }
  rungs.instanceMatrix.needsUpdate = true;
  g.add(rungs);

  // Top cross bar at y = 26.2 reaching x ±1.3
  const topBar = new THREE.CylinderGeometry(0.055, 0.055, 2.6, 8);
  topBar.rotateZ(Math.PI / 2);
  topBar.translate(0, 26.2, mastZ);
  mastParts.push(prepForMerge(topBar));

  g.add(new THREE.Mesh(mergeGeometries(mastParts, false), mats.wireRope));
  g.add(new THREE.Mesh(mergeGeometries(gratingParts, false), mats.darkSteel));
  return g;
}

/**
 * Builds DGPS domes, spinning anemometers ('cups'), Fanbeam ('head'), and X-band radar1 ('antenna').
 */
function buildDpSensorsAndRadar1(mats, animTargets) {
  const g = new THREE.Group();
  g.name = 'dpSensorsAndRadar1';

  // DGPS1 & DGPS2 markers + white mushroom domes on yard-arm ends
  for (const [name, x] of [
    ['dgps1', -3.1],
    ['dgps2', 3.1],
  ]) {
    const marker = new THREE.Object3D();
    marker.name = name;
    marker.position.set(x, 21.75, -21.0);
    g.add(marker);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.45, 8), mats.wireRope);
    mast.position.set(x, 21.42, -21.0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), mats.superstructureWhite);
    dome.position.set(x, 21.62, -21.0);
    g.add(mast, dome);
  }

  // Anemometers 1 & 2 with spinning child group 'cups'
  for (const [name, x] of [
    ['anemo1', -1.1],
    ['anemo2', 1.1],
  ]) {
    const marker = new THREE.Object3D();
    marker.name = name;
    marker.position.set(x, 26.75, -21.0);
    g.add(marker);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.45, 8), mats.wireRope);
    base.position.set(x, 26.42, -21.0);
    g.add(base);

    const cups = new THREE.Group();
    cups.name = 'cups';
    cups.position.set(x, 26.72, -21.0);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 8), mats.darkSteel);
    cups.add(hub);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6).rotateZ(Math.PI / 2), mats.superstructureWhite);
      arm.position.set(Math.cos(a) * 0.11, 0, Math.sin(a) * 0.11);
      arm.rotation.y = -a;
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6, 0, Math.PI), mats.safetyYellow);
      cup.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
      cup.rotation.y = -a;
      cups.add(arm, cup);
    }
    g.add(cups);
    animTargets.anemos.push(cups);
  }

  // Fanbeam laser at front roof edge (0, 17.15, -29.9) with panning child 'head'
  const fanbeam = new THREE.Object3D();
  fanbeam.name = 'fanbeam';
  fanbeam.position.set(0, 17.15, -29.9);
  g.add(fanbeam);

  const fbPed = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.42, 12), mats.superstructureWhite);
  fbPed.position.set(0, 16.75, -29.9);
  g.add(fbPed);

  const fbHead = new THREE.Group();
  fbHead.name = 'head';
  fbHead.position.set(0, 17.15, -29.9);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.28), mats.superstructureWhite);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12).rotateX(Math.PI / 2), mats.cabGlass);
  lens.position.set(0, 0, -0.15);
  fbHead.add(housing, lens);
  g.add(fbHead);
  animTargets.fanbeamHead = fbHead;

  // X-band radar1 (2.4 m open array) on radar platform at (0, 19.75, -22.6)
  const radar1 = new THREE.Object3D();
  radar1.name = 'radar1';
  radar1.position.set(0, 19.75, -22.6);
  g.add(radar1);

  const r1Ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.32, 14), mats.superstructureWhite);
  r1Ped.position.set(0, 19.56, -22.6);
  g.add(r1Ped);

  const r1Antenna = new THREE.Group();
  r1Antenna.name = 'antenna';
  r1Antenna.position.set(0, 19.75, -22.6);
  const arrayMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 0.26), mats.superstructureWhite);
  arrayMesh.castShadow = true;
  r1Antenna.add(arrayMesh);
  g.add(r1Antenna);
  animTargets.radar1Antenna = r1Antenna;

  return g;
}

/**
 * Adds the monkey island mast & DP sensors (Reply 1) onto `superstructureGroup`,
 * with userData.update(dt) driving radar1 (24 rpm), anemometer cups, and Fanbeam pan.
 */
export function addMonkeyIsland(superstructureGroup) {
  const mats = createShipMaterials();
  const miGroup = new THREE.Group();
  miGroup.name = 'monkeyIslandAssembly';

  const animTargets = {
    anemos: [],
    fanbeamHead: null,
    radar1Antenna: null,
    radar2Antenna: null,
    elapsed: 0,
  };

  miGroup.add(buildMastStructure(mats));
  miGroup.add(buildDpSensorsAndRadar1(mats, animTargets));

  miGroup.userData.animTargets = animTargets;
  miGroup.userData.update = (dt = 0) => {
    animTargets.elapsed += dt;
    const rps1 = 24 / 60; // 24 rpm
    if (animTargets.radar1Antenna) {
      animTargets.radar1Antenna.rotation.y += Math.PI * 2 * rps1 * dt;
    }
    if (animTargets.radar2Antenna) {
      animTargets.radar2Antenna.rotation.y += Math.PI * 2 * (22 / 60) * dt;
    }
    for (const cups of animTargets.anemos) {
      cups.rotation.y += 9.5 * dt; // GUESS cup spin speed
    }
    if (animTargets.fanbeamHead) {
      animTargets.fanbeamHead.rotation.y = Math.sin(animTargets.elapsed * 0.8) * 0.65;
    }
  };

  superstructureGroup.add(miGroup);
  return miGroup;
}