import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds a detailed offshore pedestal lattice-boom crane matched to crane.png.
 * Local origin (0, 0, 0): centre of pedestal base resting on top deck (y = 35 m).
 * Default orientation: boom points along +Z (South) over the sea.
 * Triangle count: ~9,000–11,000 (well inside budget).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createCrane(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'PedestalCrane';

  // Yellow/black diagonal hazard stripe texture for rear counterweight
  function createHazardTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e6ab1c';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#181a1c';
    for (let x = -64; x < 320; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 16, 64);
      ctx.lineTo(x + 48, 0);
      ctx.lineTo(x + 32, 0);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const hazardMat = new THREE.MeshStandardMaterial({
    map: createHazardTexture(),
    roughness: 0.48,
    metalness: 0.35,
  });

  const Y_UP = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const tmpDir = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const unitCylGeom = new THREE.CylinderGeometry(1, 1, 1, 8, 1);

  // ---------------------------------------------------------------------------
  // 1. Cylindrical Pedestal, Base Gussets, Access Hatch & Inspection Walkway
  // ---------------------------------------------------------------------------
  const pedRadius = 1.65; // GUESS
  const pedHeight = 6.2; // GUESS

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(pedRadius, pedRadius * 1.06, pedHeight, 20),
    mats.jacketYellow
  );
  pedestal.position.y = pedHeight / 2;
  group.add(pedestal);

  // Base mounting flange & triangular gusset stiffeners
  const baseFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(pedRadius * 1.32, pedRadius * 1.36, 0.28, 20),
    mats.jacketYellow
  );
  baseFlange.position.y = 0.14;
  group.add(baseFlange);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.72), mats.jacketYellow);
    gusset.position.set(Math.cos(ang) * (pedRadius + 0.22), 0.78, Math.sin(ang) * (pedRadius + 0.22));
    gusset.rotation.y = -ang + Math.PI / 2;
    group.add(gusset);
  }

  // Small bolted inspection hatch door on pedestal side
  const hatchDoor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.05, 0.18), mats.jacketYellow);
  hatchDoor.position.set(0, 1.6, -pedRadius - 0.05);
  group.add(hatchDoor);

  // Circular inspection walkway around upper pedestal with yellow handrails
  const walkY = 4.65; // GUESS
  const walkOutR = 2.65; // GUESS
  const walkRing = new THREE.Mesh(
    new THREE.RingGeometry(pedRadius + 0.05, walkOutR, 24),
    mats.deckPlate
  );
  walkRing.rotation.x = -Math.PI / 2;
  walkRing.position.y = walkY;
  group.add(walkRing);

  const railR = walkOutR - 0.06;
  const railH = 1.05;
  for (const hr of [0.55, railH]) {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(railR, 0.035, 6, 28), mats.safetyYellow);
    torus.rotation.x = Math.PI / 2;
    torus.position.y = walkY + hr;
    group.add(torus);
  }
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const post = makeCylinderBetween(
      new THREE.Vector3(Math.cos(ang) * railR, walkY, Math.sin(ang) * railR),
      new THREE.Vector3(Math.cos(ang) * railR, walkY + railH, Math.sin(ang) * railR),
      0.032,
      0.032,
      mats.safetyYellow,
      6
    );
    if (post) group.add(post);
  }

  // Dark grey toothed slew ring bearing
  const slewRing = new THREE.Mesh(
    new THREE.CylinderGeometry(pedRadius * 1.12, pedRadius * 1.12, 0.55, 24),
    mats.steelDark
  );
  slewRing.position.y = pedHeight + 0.25;
  group.add(slewRing);

  // ---------------------------------------------------------------------------
  // 2. Rotating Upper House, Counterweight Stripes, Winch Drums & Operator Cab
  // ---------------------------------------------------------------------------
  const upperY = pedHeight + 0.55; // base of rotating turret (6.75 m)
  const house = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.75, 5.8), mats.jacketYellow);
  house.position.set(0, upperY + 1.38, -0.8);
  group.add(house);

  // Rear counterweight block with yellow/black hazard stripe band
  const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.85, 1.8), mats.jacketYellow);
  counterWeight.position.set(0, upperY + 0.95, -4.1);
  group.add(counterWeight);

  const stripeBand = new THREE.Mesh(new THREE.BoxGeometry(4.16, 0.48, 1.86), hazardMat);
  stripeBand.position.set(0, upperY + 0.35, -4.1);
  group.add(stripeBand);

  // Exposed hoist & luffing winch drums mounted on house roof
  for (const wz of [-0.9, -2.5]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.8, 16), mats.steelDark);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0, upperY + 3.25, wz);
    group.add(drum);
  }

  // Operator cab mounted on right/front side (+X, +Z) with dark glazing
  const cab = new THREE.Group();
  cab.position.set(2.35, upperY + 1.45, 1.55); // GUESS
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.45, 2.65), mats.jacketYellow);
  cab.add(cabBody);

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.65, 0.12), mats.windowGlass);
  frontGlass.position.set(0, 0.18, 1.32);
  const sideGlassOut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.45, 1.95), mats.windowGlass);
  sideGlassOut.position.set(0.76, 0.25, 0.15);
  cab.add(frontGlass, sideGlassOut);
  group.add(cab);

  // ---------------------------------------------------------------------------
  // 3. Tall Yellow A-Frame / Gantry Behind House
  // ---------------------------------------------------------------------------
  const aPeakL = new THREE.Vector3(-0.75, upperY + 8.6, -2.6); // GUESS
  const aPeakR = new THREE.Vector3( 0.75, upperY + 8.6, -2.6);
  const aLegs = [
    [new THREE.Vector3(-1.45, upperY + 2.6, -4.4), aPeakL],
    [new THREE.Vector3( 1.45, upperY + 2.6, -4.4), aPeakR],
    [new THREE.Vector3(-1.45, upperY + 2.6, -0.2), aPeakL],
    [new THREE.Vector3( 1.45, upperY + 2.6, -0.2), aPeakR],
    [aPeakL, aPeakR],
  ];
  for (const [p1, p2] of aLegs) {
    const m = makeCylinderBetween(p1, p2, 0.19, 0.21, mats.jacketYellow, 8);
    if (m) group.add(m);
  }
  // Cross tie bar mid-way up A-frame
  const aMid = makeCylinderBetween(
    new THREE.Vector3(-1.1, upperY + 5.6, -2.8),
    new THREE.Vector3( 1.1, upperY + 5.6, -2.8),
    0.14,
    0.14,
    mats.jacketYellow,
    8
  );
  if (aMid) group.add(aMid);

  // Gantry top sheave block
  const gantrySheave = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.3, 14), mats.steelDark);
  gantrySheave.rotation.z = Math.PI / 2;
  gantrySheave.position.set(0, upperY + 8.65, -2.6);
  group.add(gantrySheave);

  // ---------------------------------------------------------------------------
  // 4. Tapered Square-Section Lattice Boom (~35 m, raised 50 deg, InstancedMesh)
  // ---------------------------------------------------------------------------
  const boomLen = 35.0; // GUESS
  const elevAngle = THREE.MathUtils.degToRad(50); // raised 50 deg
  const boomOrigin = new THREE.Vector3(0, upperY + 1.25, 2.05);
  const boomDir = new THREE.Vector3(0, Math.sin(elevAngle), Math.cos(elevAngle)).normalize();
  const boomRight = new THREE.Vector3(1, 0, 0);
  const boomUp = new THREE.Vector3().crossVectors(boomDir, boomRight).normalize();

  const wStart = 2.15; // GUESS
  const wEnd = 0.92; // GUESS
  const bays = 14;
  const members = [];

  function boomCornersAt(t) {
    const w = THREE.MathUtils.lerp(wStart, wEnd, t) * 0.5;
    const c = boomOrigin.clone().addScaledVector(boomDir, boomLen * t);
    return [
      c.clone().addScaledVector(boomRight, -w).addScaledVector(boomUp, -w),
      c.clone().addScaledVector(boomRight,  w).addScaledVector(boomUp, -w),
      c.clone().addScaledVector(boomRight,  w).addScaledVector(boomUp,  w),
      c.clone().addScaledVector(boomRight, -w).addScaledVector(boomUp,  w),
    ];
  }

  for (let i = 0; i < bays; i++) {
    const c0 = boomCornersAt(i / bays);
    const c1 = boomCornersAt((i + 1) / bays);
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      members.push({ p1: c0[k], p2: c1[k], r: 0.115 }); // main chord
      members.push({ p1: c0[k], p2: c0[kn], r: 0.055 }); // horizontal batten
      members.push({ p1: c0[k], p2: c1[kn], r: 0.05 }); // diagonal lacing
    }
  }
  const tipCorners = boomCornersAt(1);
  for (let k = 0; k < 4; k++) {
    members.push({ p1: tipCorners[k], p2: tipCorners[(k + 1) % 4], r: 0.06 });
  }

  const latticeInst = new THREE.InstancedMesh(unitCylGeom, mats.jacketYellow, members.length);
  for (let i = 0; i < members.length; i++) {
    const { p1, p2, r } = members[i];
    tmpDir.subVectors(p2, p1);
    const len = tmpDir.length();
    tmpMid.addVectors(p1, p2).multiplyScalar(0.5);
    tmpQuat.setFromUnitVectors(Y_UP, tmpDir.normalize());
    dummy.position.copy(tmpMid);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(r, len, r);
    dummy.updateMatrix();
    latticeInst.setMatrixAt(i, dummy.matrix);
  }
  latticeInst.instanceMatrix.needsUpdate = true;
  group.add(latticeInst);

  // Boom tip sheave head
  const boomTip = boomOrigin.clone().addScaledVector(boomDir, boomLen);
  const tipHead = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.35), mats.jacketYellow);
  tipHead.position.copy(boomTip);
  tipHead.rotation.x = -elevAngle;
  group.add(tipHead);

  const tipSheave = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.42, 16), mats.steelDark);
  tipSheave.rotation.z = Math.PI / 2;
  tipSheave.position.copy(boomTip).addScaledVector(boomDir, 0.45);
  group.add(tipSheave);

  // ---------------------------------------------------------------------------
  // 5. Luffing Wires, Hoist Wire & Weighted Hook Block
  // ---------------------------------------------------------------------------
  for (const sx of [-0.45, -0.15, 0.15, 0.45]) {
    const luffWire = makeCylinderBetween(
      new THREE.Vector3(sx, upperY + 8.65, -2.6),
      boomTip.clone().add(new THREE.Vector3(sx * 0.7, 0.25, -0.2)),
      0.025,
      0.025,
      mats.steelDark,
      6
    );
    if (luffWire) group.add(luffWire);
  }

  // Hoist wire hanging vertically down toward sea/supply-vessel level
  const hookY = boomTip.y - 18.0; // GUESS
  const hookPos = new THREE.Vector3(boomTip.x, hookY, boomTip.z + 0.45);
  for (const wx of [-0.08, 0.08]) {
    const hw = makeCylinderBetween(
      new THREE.Vector3(boomTip.x + wx, boomTip.y - 0.15, boomTip.z + 0.45),
      new THREE.Vector3(hookPos.x + wx, hookPos.y + 0.7, hookPos.z),
      0.024,
      0.024,
      mats.steelDark,
      6
    );
    if (hw) group.add(hw);
  }

  // Yellow & dark steel hook block
  const blockBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.15, 0.56), mats.jacketYellow);
  blockBody.position.copy(hookPos);
  const blockStripe = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.3, 0.58), hazardMat);
  blockStripe.position.set(hookPos.x, hookPos.y - 0.18, hookPos.z);
  const hookLoop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 8, 14, Math.PI * 1.4), mats.steelDark);
  hookLoop.position.set(hookPos.x, hookPos.y - 0.85, hookPos.z);
  hookLoop.rotation.z = Math.PI * 0.8;
  group.add(blockBody, blockStripe, hookLoop);

  return group;
}