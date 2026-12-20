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

/**
 * Single-arm luffing/knuckle hydraulic FRC davit ('rescueDavit').
 * Origin (0,0,0) = base centre on recess floor ('frcDavitSpot' at x 8.25, y 3.2, z -7.15).
 * deploy = 0: stowed under 3.0 m ceiling, hook above boat liftPoint (world ~6.75, 5.65, -5.29).
 * deploy = 1: swung/luffed out through opening so hook hangs ~1.5 m outboard of x 9.0.
 */
export function createRescueDavit({ deploy = 0 } = {}) {
  const mats = createShipMaterials();
  const davit = new THREE.Group();
  davit.name = 'rescueDavit';

  const dummy = new THREE.Object3D();

  // 1. Base flange + bolts + pedestal column (kept low to stay under 3.0 m recess ceiling)
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.1, 20), mats.darkSteel);
  basePlate.position.y = 0.05;
  davit.add(basePlate);

  const bolts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.05, 6),
    mats.safetyYellow,
    12
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 0.42, 0.12, Math.sin(a) * 0.42);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bolts.setMatrixAt(i, dummy.matrix);
  }
  bolts.instanceMatrix.needsUpdate = true;
  davit.add(bolts);

  const pedH = 1.15; // GUESS fits well under 3.0 m recess ceiling
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, pedH, 18), mats.pedestalRed);
  pedestal.position.y = 0.1 + pedH * 0.5;
  pedestal.castShadow = true;
  davit.add(pedestal);

  // Control box with levers & emergency stop on pedestal
  const ctrlBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.24), mats.safetyYellow);
  ctrlBox.position.set(0.0, 0.72, -0.34);
  const eStop = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), mats.hullRed);
  eStop.rotation.x = Math.PI / 2;
  eStop.position.set(0.08, 0.84, -0.47);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.03), mats.darkSteel);
  lever.position.set(-0.08, 0.82, -0.48);
  davit.add(ctrlBox, eStop, lever);

  // Winch drum mounted on aft side of pedestal
  const winchDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.34, 14).rotateZ(Math.PI / 2),
    mats.darkSteel
  );
  winchDrum.position.set(0, 0.88, 0.38);
  davit.add(winchDrum);

  const winchWireCoil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.28, 12).rotateZ(Math.PI / 2),
    mats.wireRope
  );
  winchWireCoil.position.copy(winchDrum.position);
  davit.add(winchWireCoil);

  // 2. Slewing group ('slew')
  const slew = new THREE.Group();
  slew.name = 'slew';
  slew.position.set(0, 0.1 + pedH, 0);
  davit.add(slew);

  const slewCol = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.46, 16), mats.craneCream);
  slewCol.position.y = 0.23;
  slew.add(slewCol);

  // Painter bracket / arm stub on forward side of slew head
  const painterBracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.55), mats.safetyYellow);
  painterBracket.position.set(0, 0.18, -0.32);
  slew.add(painterBracket);

  // 3. Inner luffing arm ('arm') — plate box section
  const armPivotLocal = new THREE.Vector3(0, 0.38, 0);
  const arm = new THREE.Group();
  arm.name = 'arm';
  arm.position.copy(armPivotLocal);
  slew.add(arm);

  const innerLen = 1.4; // GUESS (Claude: 1.65 -> 1.4 so the stowed elbow stays under the 3.0 m ceiling)
  const innerParts = [];
  for (const sx of [-0.11, 0.11]) {
    const cheek = new THREE.BoxGeometry(0.05, 0.24, innerLen);
    cheek.translate(sx, 0, innerLen * 0.5);
    innerParts.push(prepForMerge(cheek));
  }
  const innerTop = new THREE.BoxGeometry(0.27, 0.05, innerLen);
  innerTop.translate(0, 0.1, innerLen * 0.5);
  const innerBot = new THREE.BoxGeometry(0.27, 0.05, innerLen);
  innerBot.translate(0, -0.1, innerLen * 0.5);
  innerParts.push(prepForMerge(innerTop), prepForMerge(innerBot));
  const armMesh = new THREE.Mesh(mergeGeometries(innerParts, false), mats.craneCream);
  armMesh.castShadow = true;
  arm.add(armMesh);

  // 4. Outer knuckle arm ('outerArm')
  const outerArm = new THREE.Group();
  outerArm.name = 'outerArm';
  outerArm.position.set(0, 0, innerLen);
  arm.add(outerArm);

  const outerLen = 1.35; // GUESS
  const outerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, outerLen), mats.craneCream);
  outerMesh.position.set(0, 0, outerLen * 0.5);
  outerMesh.castShadow = true;
  outerArm.add(outerMesh);

  // Arm-tip sheave + 'armTip' marker
  const tipSheave = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.09, 14).rotateZ(Math.PI / 2),
    mats.darkSteel
  );
  tipSheave.position.set(0, 0, outerLen);
  outerArm.add(tipSheave);

  const armTip = new THREE.Object3D();
  armTip.name = 'armTip';
  armTip.position.set(0, 0, outerLen);
  outerArm.add(armTip);

  // 5. Hook group ('hook') kept vertical in world space
  const hook = new THREE.Group();
  hook.name = 'hook';
  hook.position.set(0, 0, outerLen);
  outerArm.add(hook);

  const shockCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10), mats.safetyYellow);
  shockCyl.position.y = -0.22;
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.12), mats.darkSteel);
  block.position.y = -0.44;
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.55, 0),
    new THREE.Vector3(0, -0.72, 0.05),
    new THREE.Vector3(0, -0.86, -0.1),
    new THREE.Vector3(0, -0.76, -0.22),
  ]);
  const hookMesh = new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 12, 0.036, 8, false), mats.darkSteel);
  hook.add(shockCyl, block, hookMesh);
  // Claude fix: hook assembly 75 % size, so with the arm tip just under the recess ceiling the
  // hook bottom (0.65 m below the tip) sits in the boat's lifting ring.
  for (const c of hook.children) { c.position.multiplyScalar(0.75); c.scale.multiplyScalar(0.75); }

  // 6. Hydraulic luffing ram (cylinder + chrome rod, re-aimed in update())
  const ramAnchorLocal = new THREE.Vector3(0, 0.15, -0.28);
  const ramAttachLocal = new THREE.Vector3(0, -0.05, 0.72);
  const ramGroup = new THREE.Group();
  ramGroup.name = 'luffRam';
  slew.add(ramGroup);

  const cylLen = 0.65;
  const rodLen = 0.68;
  const ramCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, cylLen, 12), mats.craneCream);
  const ramRod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, rodLen, 10), mats.chromeRod);
  ramGroup.add(ramCyl, ramRod);

  // 7. Fall wire from winch drum to arm-tip sheave (unit cylinder stretched in update())
  const fallWire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), mats.wireRope);
  slew.add(fallWire);

  // Helper vectors for update()
  const upY = new THREE.Vector3(0, 1, 0);
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const vMid = new THREE.Vector3();
  const qInv = new THREE.Quaternion();
  const qParent = new THREE.Quaternion();
  const drumLocalSlew = winchDrum.position.clone().sub(slew.position);

  function aimRam() {
    vA.copy(ramAnchorLocal);
    vB.copy(ramAttachLocal).applyQuaternion(arm.quaternion).add(arm.position);
    vDir.subVectors(vB, vA);
    const dist = Math.max(0.15, vDir.length());
    vDir.normalize();

    ramGroup.position.copy(vA);
    const q = new THREE.Quaternion().setFromUnitVectors(upY, vDir);
    ramCyl.quaternion.copy(q);
    ramRod.quaternion.copy(q);

    ramCyl.position.copy(vDir).multiplyScalar(Math.min(cylLen * 0.5, dist * 0.55));
    ramRod.position.copy(vDir).multiplyScalar(dist - rodLen * 0.5);
  }

  function updateFallWire() {
    slew.updateMatrixWorld(true);
    armTip.getWorldPosition(vB);
    slew.worldToLocal(vB);
    vDir.subVectors(vB, drumLocalSlew);
    const len = Math.max(0.05, vDir.length());
    vMid.addVectors(drumLocalSlew, vB).multiplyScalar(0.5);
    fallWire.position.copy(vMid);
    fallWire.quaternion.setFromUnitVectors(upY, vDir.normalize());
    fallWire.scale.set(1, len, 1);
  }

  // Claude rewrite: Gemini's angles had stowed and deployed swapped and never put the hook
  // over the boat. Now the arm tip is aimed at a TARGET point with 2-link inverse kinematics:
  //   stowed  (0): tip just under the ceiling, straight above the boat's lifting ring
  //                (world 6.75, 6.0, -5.29 = local -1.5, 2.8, 1.86 from 'frcDavitSpot')
  //   deployed(1): tip 2.25 m outboard of the davit (hook ~1.5 m outside the ship's side)
  // The slew turns from over the boat, through "pointing aft", to "pointing outboard", so the
  // arm never swings through the boat.
  const TIP_STOWED = new THREE.Vector3(-1.5, 2.8, 1.86);   // davit coordinates (GUESS from markers)
  const TIP_OUT = new THREE.Vector3(2.25, 2.4, 0.0);
  const SLEW_STOWED = Math.atan2(TIP_STOWED.x, TIP_STOWED.z); // arm points along local +Z
  const SLEW_OUT = Math.atan2(TIP_OUT.x, TIP_OUT.z);
  const pivotY = slew.position.y + armPivotLocal.y;
  function solveArm(horiz, rise) {
    // returns [inner rotation.x, outer rotation.x]; negative rotation.x lifts the arm
    const r = Math.min(innerLen + outerLen - 0.001, Math.hypot(horiz, rise));
    const phi = Math.atan2(rise, horiz);
    const cosD = (innerLen * innerLen + r * r - outerLen * outerLen) / (2 * innerLen * r);
    const a1 = phi + Math.acos(Math.max(-1, Math.min(1, cosD)));      // elbow up
    const ex = innerLen * Math.cos(a1), ey = innerLen * Math.sin(a1);
    const a2 = Math.atan2(rise - ey, horiz - ex);                       // outer arm elevation
    return [-a1, -(a2 - a1)];
  }
  const tipT = new THREE.Vector3();
  function setDeploy(t) {
    const k = Math.max(0, Math.min(1, t));
    slew.rotation.y = THREE.MathUtils.lerp(SLEW_STOWED, SLEW_OUT, k);
    tipT.lerpVectors(TIP_STOWED, TIP_OUT, k);
    const horiz = Math.hypot(tipT.x, tipT.z);
    const [r1, r2] = solveArm(horiz, tipT.y - pivotY);
    arm.rotation.x = r1;
    outerArm.rotation.x = r2;
    davit.userData.deploy = k;
    davit.userData.update();
  }

  davit.userData.deploy = deploy;
  davit.userData.setDeploy = setDeploy;
  davit.userData.update = () => {
    aimRam();
    davit.updateMatrixWorld(true);
    if (hook.parent) {
      hook.parent.getWorldQuaternion(qParent);
      qInv.copy(qParent).invert();
      hook.quaternion.copy(qInv);
    }
    updateFallWire();
  };

  setDeploy(deploy);
  return davit;
}