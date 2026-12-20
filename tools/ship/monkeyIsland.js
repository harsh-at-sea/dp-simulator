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

function createChamferedColumnGeom(yBot, yTop, wBot, dBot, wTop, dTop, chamfer = 0.14) {
  const h = yTop - yBot;
  const shape = new THREE.Shape();
  const hw = wBot * 0.5;
  const hd = dBot * 0.5;
  const c = Math.min(chamfer, hw * 0.35, hd * 0.35);

  shape.moveTo(-hw + c, -hd);
  shape.lineTo(hw - c, -hd);
  shape.lineTo(hw, -hd + c);
  shape.lineTo(hw, hd - c);
  shape.lineTo(hw - c, hd);
  shape.lineTo(-hw + c, hd);
  shape.lineTo(-hw, hd - c);
  shape.lineTo(-hw, -hd + c);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
  geom.rotateX(-Math.PI / 2);

  // Taper upper vertices to (wTop / wBot, dTop / dBot)
  const sx = wTop / wBot;
  const sz = dTop / dBot;
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / h));
    const scaleX = 1 + (sx - 1) * t;
    const scaleZ = 1 + (sz - 1) * t;
    pos.setXYZ(i, pos.getX(i) * scaleX, yBot + y, pos.getZ(i) * scaleZ);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

function addStrutGeom(parts, a, b, radiusTop, radiusBot = radiusTop) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const g = new THREE.CylinderGeometry(radiusTop, radiusBot, len, 8);
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate(mid.x, mid.y, mid.z);
  parts.push(prepForMerge(g));
}

function addKneeBrackets(parts, { xHalf, zFront, zBack, yTop, yDrop, countX = 3 }) {
  for (let i = 0; i < countX; i++) {
    const t = countX === 1 ? 0.5 : i / (countX - 1);
    const x = -xHalf + t * xHalf * 2;
    const pTop = new THREE.Vector3(x, yTop - 0.08, zFront + 0.15);
    const pBot = new THREE.Vector3(x, yTop - yDrop, zBack - 0.1);
    addStrutGeom(parts, pBot, pTop, 0.055, 0.075);
  }
}

/**
 * Replaces Reply-1 mast structure: mast house, chamfered black mast column,
 * front vertical ladder, S-band/X-band/crow's-nest platforms, yard arm,
 * topmast, and wire stays (structure only; sensors/lights added in Replies 2-3).
 */
function buildMastStructure(mats) {
  const g = new THREE.Group();
  g.name = 'mastStructure';

  const mastX = 0.0;
  const mastZ = -21.0;
  const roofY = 16.54;

  const whiteParts = [];
  const blackParts = [];
  const steelParts = [];
  const redParts = [];
  const dummy = new THREE.Object3D();

  // 1. MAST HOUSE (white box 4.6 x 3.6 x 3.0 m, top y 19.54) // GUESS
  const mhW = 4.6;
  const mhD = 3.6;
  const mhH = 3.0;
  const mhTopY = roofY + mhH; // 19.54

  const mhBody = new THREE.BoxGeometry(mhW, mhH - 0.16, mhD);
  mhBody.translate(mastX, roofY + (mhH - 0.16) * 0.5, mastZ);
  whiteParts.push(prepForMerge(mhBody));

  const mhRoof = new THREE.BoxGeometry(mhW + 0.24, 0.18, mhD + 0.24);
  mhRoof.translate(mastX, mhTopY - 0.09, mastZ);
  whiteParts.push(prepForMerge(mhRoof));

  // Watertight doors with small windows (front & sides) + hatch + red fire box + grab rails
  const doorFront = new THREE.BoxGeometry(0.86, 1.95, 0.1);
  doorFront.translate(1.15, roofY + 1.05, mastZ - mhD * 0.5 - 0.04);
  steelParts.push(prepForMerge(doorFront));

  for (const side of [-1, 1]) {
    const doorSide = new THREE.BoxGeometry(0.1, 1.95, 0.86);
    doorSide.translate(mastX + side * (mhW * 0.5 + 0.04), roofY + 1.05, mastZ + 0.4);
    steelParts.push(prepForMerge(doorSide));

    const grab = new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6);
    grab.translate(mastX + side * (mhW * 0.5 + 0.1), roofY + 1.4, mastZ - 0.8);
    steelParts.push(prepForMerge(grab));
  }

  const fireBox = new THREE.BoxGeometry(0.46, 0.62, 0.2);
  fireBox.translate(-1.35, roofY + 1.35, mastZ - mhD * 0.5 - 0.09);
  redParts.push(prepForMerge(fireBox));

  const mhHatch = new THREE.BoxGeometry(0.85, 0.16, 0.85);
  mhHatch.translate(-1.1, mhTopY + 0.08, mastZ + 0.7);
  steelParts.push(prepForMerge(mhHatch));

  // Mast-house roof handrails
  const mhRailF = createRailBox(mhW - 0.2, 0.95, 4, mats.superstructureWhite);
  mhRailF.position.set(mastX, mhTopY, mastZ - mhD * 0.5 + 0.1);
  g.add(mhRailF);
  for (const side of [-1, 1]) {
    const mhRailS = createRailBox(mhD - 0.2, 0.95, 4, mats.superstructureWhite);
    mhRailS.rotation.y = Math.PI / 2;
    mhRailS.position.set(mastX + side * (mhW * 0.5 - 0.1), mhTopY, mastZ);
    g.add(mhRailS);
  }

  // Side vertical ladder up mast house (port side)
  const mhLadderStiles = new THREE.BoxGeometry(0.05, mhH + 0.6, 0.42);
  mhLadderStiles.translate(-mhW * 0.5 - 0.16, roofY + (mhH + 0.6) * 0.5, mastZ - 1.15);
  steelParts.push(prepForMerge(mhLadderStiles));

  // Two searchlights on short posts at front corners of mast-house roof
  for (const side of [-1, 1]) {
    const post = new THREE.CylinderGeometry(0.06, 0.08, 0.52, 10);
    post.translate(side * (mhW * 0.5 - 0.25), mhTopY + 0.26, mastZ - mhD * 0.5 + 0.25);
    whiteParts.push(prepForMerge(post));

    const lamp = new THREE.CylinderGeometry(0.18, 0.18, 0.36, 12);
    lamp.rotateX(Math.PI / 2);
    lamp.translate(side * (mhW * 0.5 - 0.25), mhTopY + 0.6, mastZ - mhD * 0.5 + 0.18);
    whiteParts.push(prepForMerge(lamp));
  }

  // 2. BLACK CHAMFERED MAST COLUMN (y 19.54 -> 28.0, 1.3 x 1.1 -> 0.8 x 0.7) // GUESS
  const colTopY = 28.0;
  const colGeom = createChamferedColumnGeom(mhTopY, colTopY, 1.3, 1.1, 0.8, 0.7, 0.14);
  colGeom.translate(mastX, 0, mastZ);
  blackParts.push(prepForMerge(colGeom));

  // Cable trays & brackets on column sides
  for (const side of [-1, 1]) {
    const tray = new THREE.BoxGeometry(0.14, colTopY - mhTopY - 0.4, 0.28);
    tray.translate(mastX + side * 0.62, (mhTopY + colTopY) * 0.5, mastZ + 0.1);
    steelParts.push(prepForMerge(tray));
  }

  // Uncaged vertical ladder running up FRONT face through platform hatches
  const ladderRungCount = 26;
  const ladderRungs = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.44, 6).rotateZ(Math.PI / 2),
    mats.darkSteel,
    ladderRungCount
  );
  for (let i = 0; i < ladderRungCount; i++) {
    const y = roofY + 0.4 + i * 0.45;
    dummy.position.set(mastX, y, mastZ - 0.78);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    ladderRungs.setMatrixAt(i, dummy.matrix);
  }
  ladderRungs.instanceMatrix.needsUpdate = true;
  g.add(ladderRungs);

  // 3. LOWER PLATFORM (S-band radar, y 21.0, 5.4 x 2.4 m forward) // GUESS
  const lowerY = 21.0;
  const lowerPlat = new THREE.BoxGeometry(5.4, 0.12, 2.4);
  lowerPlat.translate(mastX, lowerY - 0.06, mastZ - 1.45);
  blackParts.push(prepForMerge(lowerPlat));
  addKneeBrackets(blackParts, { xHalf: 2.3, zFront: mastZ - 2.55, zBack: mastZ - 0.55, yTop: lowerY, yDrop: 1.35, countX: 3 });

  const lowerRailF = createRailBox(5.35, 0.85, 6, mats.darkSteel);
  lowerRailF.position.set(mastX, lowerY, mastZ - 2.62);
  g.add(lowerRailF);
  for (const side of [-1, 1]) {
    const r = createRailBox(2.35, 0.85, 3, mats.darkSteel);
    r.rotation.y = Math.PI / 2;
    r.position.set(side * 2.68, lowerY, mastZ - 1.45);
    g.add(r);

    const lampBox = new THREE.BoxGeometry(0.24, 0.28, 0.24);
    lampBox.translate(side * 2.65, lowerY + 0.98, mastZ - 2.58);
    whiteParts.push(prepForMerge(lampBox));
  }

  // 4. MIDDLE PLATFORM (X-band radar, y 24.0, 4.2 x 2.0 m forward) // GUESS
  const midY = 24.0;
  const midPlat = new THREE.BoxGeometry(4.2, 0.12, 2.0);
  midPlat.translate(mastX, midY - 0.06, mastZ - 1.25);
  blackParts.push(prepForMerge(midPlat));
  addKneeBrackets(blackParts, { xHalf: 1.75, zFront: mastZ - 2.15, zBack: mastZ - 0.52, yTop: midY, yDrop: 1.15, countX: 3 });

  const midRailF = createRailBox(4.15, 0.85, 5, mats.darkSteel);
  midRailF.position.set(mastX, midY, mastZ - 2.22);
  g.add(midRailF);
  for (const side of [-1, 1]) {
    const r = createRailBox(1.95, 0.85, 3, mats.darkSteel);
    r.rotation.y = Math.PI / 2;
    r.position.set(side * 2.08, midY, mastZ - 1.25);
    g.add(r);

    const lampBox = new THREE.BoxGeometry(0.2, 0.24, 0.2);
    lampBox.translate(side * 2.05, midY + 0.95, mastZ - 2.2);
    whiteParts.push(prepForMerge(lampBox));
  }

  // 5. LIGHT CROSS-BAR (y 25.8, x ±2.4 + braces)
  const crossY = 25.8;
  const crossBar = new THREE.BoxGeometry(4.8, 0.14, 0.16);
  crossBar.translate(mastX, crossY, mastZ - 0.48);
  blackParts.push(prepForMerge(crossBar));
  for (const side of [-1, 1]) {
    addStrutGeom(
      blackParts,
      new THREE.Vector3(side * 0.55, crossY - 1.05, mastZ - 0.48),
      new THREE.Vector3(side * 2.15, crossY, mastZ - 0.48),
      0.04,
      0.045
    );
  }

  // 6. TOP PLATFORM ("crow's nest", y 28.0, 2.8 x 2.8 m) + YARD ARM (y 28.4, x ±3.6) + TOPMAST (y 32.0)
  const topY = 28.0;
  const topPlat = new THREE.BoxGeometry(2.8, 0.12, 2.8);
  topPlat.translate(mastX, topY - 0.06, mastZ);
  blackParts.push(prepForMerge(topPlat));
  addKneeBrackets(blackParts, { xHalf: 1.05, zFront: mastZ - 1.3, zBack: mastZ - 0.42, yTop: topY, yDrop: 1.1, countX: 2 });

  for (const dz of [-1.38, 1.38]) {
    const r = createRailBox(2.76, 1.1, 4, mats.darkSteel);
    r.position.set(mastX, topY, mastZ + dz);
    g.add(r);
  }
  for (const side of [-1, 1]) {
    const r = createRailBox(2.76, 1.1, 4, mats.darkSteel);
    r.rotation.y = Math.PI / 2;
    r.position.set(side * 1.38, topY, mastZ);
    g.add(r);
  }

  // Yard arm at y 28.4 reaching x ±3.6 + braces
  const yardY = 28.4;
  const yardArm = new THREE.BoxGeometry(7.2, 0.14, 0.16);
  yardArm.translate(mastX, yardY, mastZ);
  blackParts.push(prepForMerge(yardArm));
  for (const side of [-1, 1]) {
    addStrutGeom(
      blackParts,
      new THREE.Vector3(side * 0.7, topY - 0.35, mastZ),
      new THREE.Vector3(side * 3.1, yardY, mastZ),
      0.04,
      0.05
    );
  }

  // Topmast up to y 32.0 + cross at y 30.8 + lightning rod
  const topmast = new THREE.CylinderGeometry(0.05, 0.14, 4.0, 12);
  topmast.translate(mastX, topY + 2.0, mastZ);
  blackParts.push(prepForMerge(topmast));

  const topCross = new THREE.BoxGeometry(1.4, 0.08, 0.08);
  topCross.translate(mastX, 30.8, mastZ);
  blackParts.push(prepForMerge(topCross));

  const lightningRod = new THREE.CylinderGeometry(0.012, 0.03, 0.9, 8);
  lightningRod.translate(mastX, 32.45, mastZ);
  steelParts.push(prepForMerge(lightningRod));

  // Wire stays (~8 stays from yard arm ends & top platform corners to roof/house corners)
  const stayAnchors = [
    [new THREE.Vector3(-3.6, yardY, mastZ), new THREE.Vector3(-7.7, roofY, -16.0)],
    [new THREE.Vector3(3.6, yardY, mastZ), new THREE.Vector3(7.7, roofY, -16.0)],
    [new THREE.Vector3(-3.6, yardY, mastZ), new THREE.Vector3(-7.7, roofY, -26.0)],
    [new THREE.Vector3(3.6, yardY, mastZ), new THREE.Vector3(7.7, roofY, -26.0)],
    [new THREE.Vector3(-1.4, topY, mastZ - 1.4), new THREE.Vector3(-2.3, mhTopY, mastZ - 1.8)],
    [new THREE.Vector3(1.4, topY, mastZ - 1.4), new THREE.Vector3(2.3, mhTopY, mastZ - 1.8)],
    [new THREE.Vector3(-1.4, topY, mastZ + 1.4), new THREE.Vector3(-2.3, mhTopY, mastZ + 1.8)],
    [new THREE.Vector3(1.4, topY, mastZ + 1.4), new THREE.Vector3(2.3, mhTopY, mastZ + 1.8)],
  ];
  for (const [a, b] of stayAnchors) {
    addStrutGeom(steelParts, a, b, 0.022, 0.022);
  }

  g.add(new THREE.Mesh(mergeGeometries(whiteParts, false), mats.superstructureWhite));
  g.add(new THREE.Mesh(mergeGeometries(blackParts, false), mats.wireRope));
  g.add(new THREE.Mesh(mergeGeometries(steelParts, false), mats.darkSteel));
  g.add(new THREE.Mesh(mergeGeometries(redParts, false), mats.hullRed));

  return g;
}

/**
 * Adds the monkey island assembly (Reply 1 structure) onto `superstructureGroup`,
 * keeping userData.update(dt) ready for Reply 2/3 antennas, cups, vanes, and Fanbeam head.
 */
export function addMonkeyIsland(superstructureGroup) {
  const mats = createShipMaterials();
  const miGroup = new THREE.Group();
  miGroup.name = 'monkeyIslandAssembly';

  const animTargets = {
    antennas: [],
    cups: [],
    vanes: [],
    fanbeamHead: null,
    elapsed: 0,
  };

  miGroup.add(buildMastStructure(mats));

  miGroup.traverse((obj) => {
    if (obj.name === 'antenna') animTargets.antennas.push(obj);
    if (obj.name === 'cups') animTargets.cups.push(obj);
    if (obj.name === 'vane') animTargets.vanes.push(obj);
    if (obj.name === 'head') animTargets.fanbeamHead = obj;
  });

  miGroup.userData.animTargets = animTargets;
  miGroup.userData.update = (dt = 0) => {
    animTargets.elapsed += dt;
    for (const ant of animTargets.antennas) {
      const rpm = ant.userData.rpm ?? 24;
      ant.rotation.y += Math.PI * 2 * (rpm / 60) * dt;
    }
    for (const cups of animTargets.cups) {
      cups.rotation.y += 9.5 * dt; // GUESS
    }
    for (const vane of animTargets.vanes) {
      vane.rotation.y = Math.sin(animTargets.elapsed * 0.45) * 0.35; // GUESS
    }
    if (animTargets.fanbeamHead) {
      animTargets.fanbeamHead.rotation.y = Math.sin(animTargets.elapsed * 0.8) * 0.65;
    }
  };

  superstructureGroup.add(miGroup);
  return miGroup;
}