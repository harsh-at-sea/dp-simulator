import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createShipMaterials, createSwlPlateTexture } from './materials.js';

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
 * Closed box-section boom built from extruded side cheeks and top/bottom flange plates
 * running consistently from z = 0 (pivot) toward -Z (tip).
 */
function createClosedBoxBoomGeometry({
  length,
  rootW,
  tipW,
  rootH,
  tipH,
  wallT = 0.055,
}) {
  const parts = [];
  const halfRootW = rootW * 0.5;

  // Side cheek trapezoid in (distance along -Z, Y) -> extruded along X, rotated to run along -Z
  const cheekShape = new THREE.Shape();
  cheekShape.moveTo(0, -rootH * 0.5);
  cheekShape.lineTo(length, -tipH * 0.5);
  cheekShape.lineTo(length, tipH * 0.5);
  cheekShape.lineTo(0, rootH * 0.5);
  cheekShape.closePath();

  const cheekGeom = new THREE.ExtrudeGeometry(cheekShape, {
    depth: wallT,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  // Claude fix: rotateY(+PI/2) turns shape +X into -Z (forward). -PI/2 (the original) pointed the cheeks aft.
  cheekGeom.rotateY(Math.PI / 2); // Shape +X -> -Z, Shape +Y -> +Y, thickness -> +X (0..wallT)

  const portCheek = cheekGeom.clone();
  portCheek.translate(-halfRootW, 0, 0);
  parts.push(prepForMerge(portCheek));

  const stbdCheek = cheekGeom.clone();
  stbdCheek.translate(halfRootW - wallT, 0, 0);
  parts.push(prepForMerge(stbdCheek));

  // Top & bottom plates spanning cleanly between the cheeks along -Z
  const avgW = (rootW + tipW) * 0.5;
  const pitchSlope = Math.atan2((tipH - rootH) * 0.5, length);

  const topPlate = new THREE.BoxGeometry(avgW, wallT, length);
  topPlate.rotateX(pitchSlope);
  topPlate.translate(0, (rootH + tipH) * 0.25, -length * 0.5);
  parts.push(prepForMerge(topPlate));

  const botPlate = new THREE.BoxGeometry(avgW, wallT, length);
  botPlate.rotateX(-pitchSlope);
  botPlate.translate(0, -(rootH + tipH) * 0.25, -length * 0.5);
  parts.push(prepForMerge(botPlate));

  return mergeGeometries(parts, false);
}

/**
 * Creates a pin boss lug pair at a hinge pivot.
 */
function createPinBosses(radius, width, spanX, mat) {
  const g = new THREE.Group();
  const bossGeom = new THREE.CylinderGeometry(radius, radius, width, 18);
  bossGeom.rotateZ(Math.PI / 2);
  for (const sx of [-spanX * 0.5, spanX * 0.5]) {
    const m = new THREE.Mesh(bossGeom, mat);
    m.position.x = sx;
    g.add(m);
  }
  const pin = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, spanX + width * 1.1, 14).rotateZ(Math.PI / 2),
    mat
  );
  g.add(pin);
  return g;
}

/**
 * Creates a hydraulic cylinder + rod assembly whose update(anchorWorld, attachWorld)
 * aims the assembly from anchor to attach and slides the rod to bridge the span.
 */
function createHydraulicRamPair(cylRadius, rodRadius, mats) {
  const group = new THREE.Group();
  const cylLen = 1.65; // GUESS
  const rodLen = 1.55; // GUESS

  const cylGeom = new THREE.CylinderGeometry(cylRadius, cylRadius, cylLen, 16);
  cylGeom.rotateY(Math.PI / 2); // Align cylinder length along +X for lookAt/quat or use Y-up vector
  const cylMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(cylRadius, cylRadius, cylLen, 16),
    mats.craneCream
  );
  cylMesh.castShadow = true;
  group.add(cylMesh);

  const glandMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(cylRadius * 1.2, cylRadius * 1.2, 0.1, 16),
    mats.darkSteel
  );
  group.add(glandMesh);

  const rodMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rodRadius, rodRadius, rodLen, 14),
    mats.chromeRod
  );
  rodMesh.castShadow = true;
  group.add(rodMesh);

  const upVec = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  // Claude fix: the anchor and the attach pin belong to DIFFERENT parts (e.g. slew and main boom);
  // the original used one parent for both, so the ram did not follow the boom.
  function updateBetween(anchorParent, anchorLocal, attachParent, attachLocal) {
    const aWorld = anchorLocal.clone().applyMatrix4(anchorParent.matrixWorld);
    const bWorld = attachLocal.clone().applyMatrix4(attachParent.matrixWorld);

    const aInGroup = group.parent ? group.parent.worldToLocal(aWorld.clone()) : aWorld;
    const bInGroup = group.parent ? group.parent.worldToLocal(bWorld.clone()) : bWorld;

    group.position.copy(aInGroup);
    dir.subVectors(bInGroup, aInGroup);
    const dist = Math.max(dir.length(), 0.2);
    dir.normalize();
    quat.setFromUnitVectors(upVec, dir);

    cylMesh.quaternion.copy(quat);
    glandMesh.quaternion.copy(quat);
    rodMesh.quaternion.copy(quat);

    const cylCenterDist = Math.min(cylLen * 0.5, dist * 0.55);
    cylMesh.position.copy(dir).multiplyScalar(cylCenterDist);
    glandMesh.position.copy(dir).multiplyScalar(cylCenterDist * 2);

    const rodEndDist = dist;
    const rodCenterDist = rodEndDist - rodLen * 0.5;
    rodMesh.position.copy(dir).multiplyScalar(rodCenterDist);
  }

  return { group, updateBetween };
}

/**
 * Builds the 10 t @ 10 m marine knuckle-boom provision crane ('provisionCrane').
 * Default pose: folded tight in a "Z" pointing toward -Z, all parts >= y = 0.
 */
export function createProvisionCrane({
  pedestalHeight = 2.0, // GUESS
  pedestalRadius = 0.45, // GUESS
  mainBoomLength = 5.5, // GUESS
  jibLength = 5.0, // GUESS
  slewAngle = 0,
  mainBoomPitch = 0.55, // Raised to form "Z" park (Claude: 0.46 -> 0.55 so the folded jib and hook clear the deck)
  jibFoldAngle = -2.28, // Folded back/down alongside main boom toward -Z
  hookDrop = 0.3, // m of wire from jib tip to hook block (short: hook secured at sea) GUESS
} = {}) {
  const mats = createShipMaterials();
  const swlMat = new THREE.MeshStandardMaterial({
    map: createSwlPlateTexture({
      title: 'PROVISION CRANE',
      swl: 'SWL 10 t @ 10 m',
      subtitle: 'MARINE KNUCKLE-BOOM',
    }),
    roughness: 0.4,
    metalness: 0.2,
  });

  const crane = new THREE.Group();
  crane.name = 'provisionCrane';

  // ---------------------------------------------------------------------------
  // 1. PEDESTAL (red, base flange + bolts + slew bearing)
  // ---------------------------------------------------------------------------
  const pedParts = [];
  const flange = new THREE.CylinderGeometry(pedestalRadius * 1.28, pedestalRadius * 1.35, 0.14, 28);
  flange.translate(0, 0.07, 0);
  pedParts.push(prepForMerge(flange));

  const col = new THREE.CylinderGeometry(pedestalRadius * 0.96, pedestalRadius, pedestalHeight - 0.14, 28);
  col.translate(0, 0.14 + (pedestalHeight - 0.14) * 0.5, 0);
  pedParts.push(prepForMerge(col));

  const pedestalMesh = new THREE.Mesh(mergeGeometries(pedParts, false), mats.pedestalRed);
  pedestalMesh.castShadow = true;
  pedestalMesh.receiveShadow = true;
  crane.add(pedestalMesh);

  // Bolts around base flange
  const boltCount = 24;
  const bolts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.06, 6),
    mats.darkSteel,
    boltCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < boltCount; i++) {
    const a = (i / boltCount) * Math.PI * 2;
    dummy.position.set(
      Math.cos(a) * pedestalRadius * 1.24,
      0.16,
      Math.sin(a) * pedestalRadius * 1.24
    );
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bolts.setMatrixAt(i, dummy.matrix);
  }
  bolts.instanceMatrix.needsUpdate = true;
  crane.add(bolts);

  // ---------------------------------------------------------------------------
  // 2. SLEWING COLUMN ('slew') — pivot at slew bearing centre
  // ---------------------------------------------------------------------------
  const slew = new THREE.Group();
  slew.name = 'slew';
  slew.position.set(0, pedestalHeight, 0);
  slew.rotation.y = slewAngle;
  crane.add(slew);

  const slewBearing = new THREE.Mesh(
    new THREE.CylinderGeometry(pedestalRadius * 1.12, pedestalRadius * 1.12, 0.24, 28),
    mats.darkSteel
  );
  slewBearing.position.y = 0.12;
  slew.add(slewBearing);

  const columnH = 1.45; // GUESS
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(pedestalRadius * 0.92, pedestalRadius * 1.02, columnH, 24),
    mats.craneCream
  );
  column.position.y = 0.24 + columnH * 0.5;
  column.castShadow = true;
  slew.add(column);

  // Hydraulic Power Unit (HPU) box on rear/port side of slewing base
  const hpuBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.85), mats.craneCream);
  hpuBox.position.set(-0.55, 0.62, 0.35);
  hpuBox.castShadow = true;
  slew.add(hpuBox);

  // Control stand (open deck-side station, no closed cab)
  const ctrlStand = new THREE.Group();
  ctrlStand.position.set(0.68, 0.42, 0.15);
  const standPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.14), mats.darkSteel);
  standPost.position.y = 0.475;
  const standHead = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.26, 0.36), mats.safetyYellow);
  standHead.position.y = 0.98;
  ctrlStand.add(standPost, standHead);
  slew.add(ctrlStand);

  // SWL 10 t @ 10 m rating plate
  const swlMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.32), swlMat);
  swlMesh.position.set(0, 1.05, pedestalRadius * 0.98);
  slew.add(swlMesh);

  // ---------------------------------------------------------------------------
  // 3. MAIN BOOM ('mainBoom') — pivot at boom foot pin
  // ---------------------------------------------------------------------------
  const boomFootLocal = new THREE.Vector3(0, 1.48, -0.25);
  const mainBoom = new THREE.Group();
  mainBoom.name = 'mainBoom';
  mainBoom.position.copy(boomFootLocal);
  mainBoom.rotation.x = mainBoomPitch;
  slew.add(mainBoom);

  mainBoom.add(createPinBosses(0.16, 0.18, 0.72, mats.darkSteel));

  const mainBoomGeom = createClosedBoxBoomGeometry({
    length: mainBoomLength,
    rootW: 0.62,
    tipW: 0.46,
    rootH: 0.76,
    tipH: 0.52,
    wallT: 0.045,
  });
  const mainBoomMesh = new THREE.Mesh(mainBoomGeom, mats.craneCream);
  mainBoomMesh.castShadow = true;
  mainBoomMesh.receiveShadow = true;
  mainBoom.add(mainBoomMesh);

  // Hoist winch mounted on main boom
  const winchDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.56, 20).rotateZ(Math.PI / 2),
    mats.darkSteel
  );
  winchDrum.position.set(0, 0.55, -1.15);
  mainBoom.add(winchDrum);

  const winchWire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 0.46, 16).rotateZ(Math.PI / 2),
    mats.wireRope
  );
  winchWire.position.copy(winchDrum.position);
  mainBoom.add(winchWire);

  // Hydraulic hoses routed along port side of main boom
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, -0.15, -0.15),
    new THREE.Vector3(-0.31, -0.12, -mainBoomLength * 0.45),
    new THREE.Vector3(-0.26, -0.08, -mainBoomLength + 0.1),
  ]);
  const hoseMesh = new THREE.Mesh(
    new THREE.TubeGeometry(hoseCurve, 16, 0.025, 8, false),
    mats.rubber
  );
  mainBoom.add(hoseMesh);

  // ---------------------------------------------------------------------------
  // 4. KNUCKLE JIB ('jib') — pivot at knuckle pin on boom tip
  // ---------------------------------------------------------------------------
  const jib = new THREE.Group();
  jib.name = 'jib';
  jib.position.set(0, 0, -mainBoomLength);
  jib.rotation.x = jibFoldAngle;
  mainBoom.add(jib);

  jib.add(createPinBosses(0.13, 0.15, 0.54, mats.darkSteel));

  const jibGeom = createClosedBoxBoomGeometry({
    length: jibLength,
    rootW: 0.46,
    tipW: 0.32,
    rootH: 0.54,
    tipH: 0.36,
    wallT: 0.038,
  });
  const jibMesh = new THREE.Mesh(jibGeom, mats.craneCream);
  jibMesh.castShadow = true;
  jib.add(jibMesh);

  // Yellow/black hazard band near jib tip
  const hazardBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.42, 0.34),
    mats.hazardStripe
  );
  hazardBand.position.set(0, 0, -jibLength + 0.35);
  jib.add(hazardBand);

  // Jib tip sheave
  const tipSheave = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.11, 18).rotateZ(Math.PI / 2),
    mats.darkSteel
  );
  tipSheave.position.set(0, 0.04, -jibLength);
  jib.add(tipSheave);

  // ---------------------------------------------------------------------------
  // 5. HOOK HANG ('hookHang') + HOOK BLOCK + LATCH + 'hookPoint'
  // ---------------------------------------------------------------------------
  const hookHang = new THREE.Group();
  hookHang.name = 'hookHang';
  hookHang.position.set(0, -0.18, -jibLength + 0.12);
  jib.add(hookHang);

  // Claude fix: wire length is an option (short when parked: with 0.85 m the hook went through the deck).
  // Block, hook, latch and hookPoint sit in 'hookBlock', moved up by however much shorter the wire is.
  const wireDrop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, hookDrop, 8),
    mats.wireRope
  );
  wireDrop.position.y = -hookDrop * 0.5;
  hookHang.add(wireDrop);
  const hookBlock = new THREE.Group();
  hookBlock.name = 'hookBlock';
  hookBlock.position.y = 0.85 - hookDrop;
  hookHang.add(hookBlock);

  const blockBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.18), mats.safetyYellow);
  blockBody.position.y = -0.95;
  hookBlock.add(blockBody);

  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.13, 0),
    new THREE.Vector3(0, -1.35, 0.05),
    new THREE.Vector3(0, -1.52, -0.12),
    new THREE.Vector3(0, -1.42, -0.26),
    new THREE.Vector3(0, -1.31, -0.17),
  ]);
  const hookMesh = new THREE.Mesh(
    new THREE.TubeGeometry(hookCurve, 14, 0.055, 8, false),
    mats.darkSteel
  );
  hookBlock.add(hookMesh);

  // Safety latch across hook throat
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.025), mats.safetyYellow);
  latch.position.set(0, -1.33, -0.06);
  latch.rotation.x = 0.45;
  hookBlock.add(latch);

  const hookPoint = new THREE.Object3D();
  hookPoint.name = 'hookPoint';
  hookPoint.position.set(0, -1.55, -0.12);
  hookBlock.add(hookPoint);

  // ---------------------------------------------------------------------------
  // 6. HYDRAULIC RAMS (cylinder + chrome rod, dynamically aimed in update())
  // ---------------------------------------------------------------------------
  const luffRam = createHydraulicRamPair(0.11, 0.068, mats);
  slew.add(luffRam.group);

  const knuckleRam = createHydraulicRamPair(0.085, 0.052, mats);
  mainBoom.add(knuckleRam.group);

  const luffAnchorLocal = new THREE.Vector3(0, 0.58, -0.45);
  const luffAttachLocal = new THREE.Vector3(0, -0.34, -2.25);   // under the main boom, MAIN BOOM coordinates

  const knuckleAnchorLocal = new THREE.Vector3(0, 0.36, -mainBoomLength + 0.65);
  const knuckleAttachLocal = new THREE.Vector3(0, 0.25, -1.35);  // on the jib, JIB coordinates

  const invHookQuat = new THREE.Quaternion();
  const parentQuat = new THREE.Quaternion();

  function update() {
    crane.updateMatrixWorld(true);

    // Keep luffing ram pinned between slew and mainBoom
    luffRam.updateBetween(slew, luffAnchorLocal, mainBoom, luffAttachLocal);

    // Keep knuckle ram pinned between mainBoom and jib
    knuckleRam.updateBetween(mainBoom, knuckleAnchorLocal, jib, knuckleAttachLocal);

    // Keep hookHang strictly vertical (world -Y)
    if (hookHang.parent) {
      hookHang.parent.getWorldQuaternion(parentQuat);
      invHookQuat.copy(parentQuat).invert();
      hookHang.quaternion.copy(invHookQuat);
    }
  }

  crane.userData.update = update;
  update();

  return crane;
}