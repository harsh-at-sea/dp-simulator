import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds the tapered lattice flare boom with internal gas riser pipe,
 * inclined access walkway + handrails, tip platform, flared burner shroud
 * (LatheGeometry), pilot igniter stack, and orange slightly transparent flame
 * (MeshBasicMaterial).
 *
 * Local origin (0, 0, 0): boom hinge pin base resting on top deck edge (y = 35 m).
 * Boom extends along local +Z, angled upward 30 deg (~45 m long // GUESS).
 * Rotate group around Y in platformModel.js to aim away from the helideck.
 * Triangle count: ~8,000–10,000 (well inside budget).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createFlare(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'FlareBoom';

  const flareSteelMat = new THREE.MeshStandardMaterial({
    color: 0xa4acb0, // Weathered light grey-silver steel from Flare Tower.png
    roughness: 0.58,
    metalness: 0.62,
  });
  const scorchedMat = new THREE.MeshStandardMaterial({
    color: 0x3b3532, // Heat-darkened flare tip shroud metal
    roughness: 0.72,
    metalness: 0.58,
  });

  const Y_UP = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const tmpDir = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const unitCylGeom = new THREE.CylinderGeometry(1, 1, 1, 8, 1);

  // ---------------------------------------------------------------------------
  // 1. Base Pin Hinges & Support Bracket
  // ---------------------------------------------------------------------------
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.3, 2.2), mats.steelDark);
  basePlate.position.set(0, 0.15, 0);
  group.add(basePlate);

  for (const sx of [-1.45, 1.45]) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, 0.9), mats.jacketYellow);
    lug.position.set(sx, 0.75, 0);
    group.add(lug);
  }

  // ---------------------------------------------------------------------------
  // 2. Tapered Lattice Flare Boom (~45 m long, angled upward 30 deg)
  // ---------------------------------------------------------------------------
  const boomLen = 45.0; // GUESS
  const elevAngle = THREE.MathUtils.degToRad(30); // angled upward 30 deg
  const origin = new THREE.Vector3(0, 1.1, 0);
  const dir = new THREE.Vector3(0, Math.sin(elevAngle), Math.cos(elevAngle)).normalize();
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();

  const wStart = 3.1; // GUESS
  const wEnd = 1.25; // GUESS
  const bays = 16;
  const members = [];

  function cornersAt(t) {
    const w = THREE.MathUtils.lerp(wStart, wEnd, t) * 0.5;
    const c = origin.clone().addScaledVector(dir, boomLen * t);
    return [
      c.clone().addScaledVector(right, -w).addScaledVector(up, -w),
      c.clone().addScaledVector(right,  w).addScaledVector(up, -w),
      c.clone().addScaledVector(right,  w).addScaledVector(up,  w),
      c.clone().addScaledVector(right, -w).addScaledVector(up,  w),
    ];
  }

  for (let i = 0; i < bays; i++) {
    const c0 = cornersAt(i / bays);
    const c1 = cornersAt((i + 1) / bays);
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      members.push({ p1: c0[k], p2: c1[k], r: 0.14 }); // main chord
      members.push({ p1: c0[k], p2: c0[kn], r: 0.065 }); // horizontal frame
      members.push({ p1: c0[k], p2: c1[kn], r: 0.055 }); // diagonal bracing
    }
  }
  const endCorners = cornersAt(1);
  for (let k = 0; k < 4; k++) {
    members.push({ p1: endCorners[k], p2: endCorners[(k + 1) % 4], r: 0.07 });
  }

  const latticeInst = new THREE.InstancedMesh(unitCylGeom, flareSteelMat, members.length);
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

  // ---------------------------------------------------------------------------
  // 3. Internal Flanged Gas Riser Pipe
  // ---------------------------------------------------------------------------
  const tipCenter = origin.clone().addScaledVector(dir, boomLen);
  const riserPipe = makeCylinderBetween(origin, tipCenter, 0.34, 0.36, mats.pipeGrey, 14);
  if (riserPipe) group.add(riserPipe);

  // Pipe flange collars spaced along the riser
  for (let f = 1; f < 6; f++) {
    const fp = origin.clone().addScaledVector(dir, boomLen * (f / 6));
    const flange = makeCylinderBetween(
      fp.clone().addScaledVector(dir, -0.09),
      fp.clone().addScaledVector(dir,  0.09),
      0.46,
      0.46,
      mats.steelDark,
      14
    );
    if (flange) group.add(flange);
  }

  // ---------------------------------------------------------------------------
  // 4. Inclined Walkway & Handrails Along Top Face of the Boom
  // ---------------------------------------------------------------------------
  const walkOffsetUp = 1.15;
  const wStartPt = origin.clone().addScaledVector(up, walkOffsetUp + 0.55);
  const wEndPt = tipCenter.clone().addScaledVector(up, 0.85);
  const walkDir = new THREE.Vector3().subVectors(wEndPt, wStartPt);
  const walkLen = walkDir.length();

  const walkDeck = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.12, walkLen),
    mats.deckPlate
  );
  walkDeck.position.copy(wStartPt).add(wEndPt).multiplyScalar(0.5);
  walkDeck.rotation.x = -elevAngle;
  group.add(walkDeck);

  for (const sx of [-0.46, 0.46]) {
    const rBot = wStartPt.clone().add(new THREE.Vector3(sx, 1.05, 0));
    const rTop = wEndPt.clone().add(new THREE.Vector3(sx, 1.05, 0));
    const rail = makeCylinderBetween(rBot, rTop, 0.032, 0.032, flareSteelMat, 6);
    if (rail) group.add(rail);

    const posts = 10;
    for (let i = 0; i <= posts; i++) {
      const bp = new THREE.Vector3().lerpVectors(wStartPt, wEndPt, i / posts).add(new THREE.Vector3(sx, 0, 0));
      const post = makeCylinderBetween(bp, bp.clone().add(new THREE.Vector3(0, 1.05, 0)), 0.025, 0.025, flareSteelMat, 6);
      if (post) group.add(post);
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Elevated Tip Platform, Handrails, Shrouded Flare Stack & Flame
  // ---------------------------------------------------------------------------
  const tipPlatY = tipCenter.y + 0.6;
  const tipPlatSize = 3.8; // GUESS
  const tipPlat = new THREE.Mesh(
    new THREE.BoxGeometry(tipPlatSize, 0.22, tipPlatSize),
    mats.deckPlate
  );
  tipPlat.position.set(tipCenter.x, tipPlatY, tipCenter.z);
  group.add(tipPlat);

  // Perimeter safety handrails on tip platform
  const th = tipPlatSize / 2 - 0.1;
  const tCorners = [
    new THREE.Vector3(tipCenter.x - th, tipPlatY + 0.11, tipCenter.z - th),
    new THREE.Vector3(tipCenter.x + th, tipPlatY + 0.11, tipCenter.z - th),
    new THREE.Vector3(tipCenter.x + th, tipPlatY + 0.11, tipCenter.z + th),
    new THREE.Vector3(tipCenter.x - th, tipPlatY + 0.11, tipCenter.z + th),
  ];
  for (let c = 0; c < 4; c++) {
    const a = tCorners[c];
    const b = tCorners[(c + 1) % 4];
    for (const h of [0.55, 1.1]) {
      const r = makeCylinderBetween(
        a.clone().add(new THREE.Vector3(0, h, 0)),
        b.clone().add(new THREE.Vector3(0, h, 0)),
        0.032,
        0.032,
        flareSteelMat,
        6
      );
      if (r) group.add(r);
    }
    const post = makeCylinderBetween(a, a.clone().add(new THREE.Vector3(0, 1.1, 0)), 0.032, 0.032, flareSteelMat, 6);
    if (post) group.add(post);
  }

  // Vertical flare burner stack
  const stackBase = new THREE.Vector3(tipCenter.x, tipPlatY, tipCenter.z);
  const stackTop = new THREE.Vector3(tipCenter.x, tipPlatY + 4.4, tipCenter.z);
  const stack = makeCylinderBetween(stackBase, stackTop, 0.42, 0.48, scorchedMat, 16);
  if (stack) group.add(stack);

  // Conical flare tip windshield / shroud built with LatheGeometry (from Flare Tower.png)
  const shroudPts = [
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.88, 0.0),
    new THREE.Vector2(0.76, 1.35),
    new THREE.Vector2(0.56, 1.85),
    new THREE.Vector2(0.50, 1.85),
    new THREE.Vector2(0.44, 0.0),
  ];
  const shroud = new THREE.Mesh(new THREE.LatheGeometry(shroudPts, 18), scorchedMat);
  shroud.position.set(tipCenter.x, tipPlatY + 2.75, tipCenter.z);
  group.add(shroud);

  // Smaller parallel pilot / igniter stack beside main burner
  const pilot = makeCylinderBetween(
    new THREE.Vector3(tipCenter.x + 1.0, tipPlatY, tipCenter.z + 0.3),
    new THREE.Vector3(tipCenter.x + 1.0, tipPlatY + 4.0, tipCenter.z + 0.3),
    0.16,
    0.18,
    flareSteelMat,
    10
  );
  if (pilot) group.add(pilot);

  // Orange slightly transparent flame (MeshBasicMaterial)
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(1.55, 6.2, 14), mats.flameOuter);
  flameOuter.position.set(tipCenter.x, tipPlatY + 7.2, tipCenter.z + 0.65);
  flameOuter.rotation.x = 0.24;
  group.add(flameOuter);

  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.82, 3.6, 12), mats.flameInner);
  flameInner.position.set(tipCenter.x, tipPlatY + 6.0, tipCenter.z + 0.35);
  flameInner.rotation.x = 0.22;
  group.add(flameInner);

  return group;
}