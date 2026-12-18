import * as THREE from 'three';
import { createMaterials } from './materials.js';

/**
 * Builds the two drilling derricks matching Offshore platform overall.jpg (primary)
 * and Above towers.png (secondary 3-angle reference):
 *   1. Taller Red-and-White derrick with white lower deck house & white mid-block
 *   2. Slightly shorter Dark Grey derrick with white mid-block & external pipe bundle
 *
 * Local origin (0, 0, 0): base resting on the top deck (y = 35 m in world space).
 * Uses InstancedMesh for repeated horizontal girts and diagonal bracing.
 * Triangle count: ~11,000–14,000 for both derricks combined (under 40,000 budget).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createDerricks(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'DrillingDerricks';

  const Y_UP = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const tmpDir = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();

  // Shared cylinder unit geometry scaled per instance
  const unitCylGeom = new THREE.CylinderGeometry(1, 1, 1, 8, 1);

  function addMemberBucket(bucket, p1, p2, radius) {
    bucket.push({ p1: p1.clone(), p2: p2.clone(), r: radius });
  }

  function buildInstancedMembers(parent, bucket, material) {
    if (!bucket.length) return;
    const inst = new THREE.InstancedMesh(unitCylGeom, material, bucket.length);
    for (let i = 0; i < bucket.length; i++) {
      const { p1, p2, r } = bucket[i];
      tmpDir.subVectors(p2, p1);
      const len = tmpDir.length();
      if (len < 0.001) continue;
      tmpMid.addVectors(p1, p2).multiplyScalar(0.5);
      tmpQuat.setFromUnitVectors(Y_UP, tmpDir.normalize());
      dummy.position.copy(tmpMid);
      dummy.quaternion.copy(tmpQuat);
      dummy.scale.set(r, len, r);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    parent.add(inst);
  }

  // Adds a square horizontal platform with perimeter handrails
  function addPlatform(parent, x, y, z, sizeX, sizeZ, plateMat, railMat) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(sizeX, 0.35, sizeZ), plateMat);
    plate.position.set(x, y, z);
    parent.add(plate);

    const railBucket = [];
    const hx = sizeX / 2 - 0.1;
    const hz = sizeZ / 2 - 0.1;
    const railH = 1.1;
    const corners = [
      new THREE.Vector3(x - hx, y + 0.18, z - hz),
      new THREE.Vector3(x + hx, y + 0.18, z - hz),
      new THREE.Vector3(x + hx, y + 0.18, z + hz),
      new THREE.Vector3(x - hx, y + 0.18, z + hz),
    ];

    for (let c = 0; c < 4; c++) {
      const a = corners[c];
      const b = corners[(c + 1) % 4];
      // Top & mid rails
      for (const hFrac of [1.0, 0.52]) {
        addMemberBucket(
          railBucket,
          a.clone().add(new THREE.Vector3(0, railH * hFrac, 0)),
          b.clone().add(new THREE.Vector3(0, railH * hFrac, 0)),
          0.038
        );
      }
      // Corner & mid posts
      const posts = 3;
      for (let p = 0; p < posts; p++) {
        const bp = new THREE.Vector3().lerpVectors(a, b, p / (posts - 1));
        addMemberBucket(railBucket, bp, bp.clone().add(new THREE.Vector3(0, railH, 0)), 0.035);
      }
    }
    buildInstancedMembers(parent, railBucket, railMat);
  }

  // ---------------------------------------------------------------------------
  // 1. DERRICK A: Taller Red-and-White Lattice Derrick (left in reference photos)
  // ---------------------------------------------------------------------------
  const derrickA = new THREE.Group();
  derrickA.name = 'RedWhiteDerrick';
  derrickA.position.set(-7.5, 0, -4.0); // middle/north-east cluster relative to platform centre // GUESS
  group.add(derrickA);

  // Lower white enclosed drill-floor / machinery house on top deck
  const subHouse = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 7.2, 10.2), // GUESS
    mats.whiteCladding
  );
  subHouse.position.set(0, 3.6, 0);
  derrickA.add(subHouse);

  // Trim cap on machinery house + roof walkway rail
  addPlatform(derrickA, 0, 7.35, 0, 12.2, 10.8, mats.deckPlate, mats.safetyYellow);

  const aLevels = [7.2, 13.5, 19.8, 26.1, 32.4, 38.7, 45.0, 51.0]; // 7 bays; top ~55 m above deck (~90 m ASL) // GUESS
  const aHalfBot = 4.6; // GUESS
  const aHalfTop = 1.9; // GUESS

  const aRedBucket = [];
  const aWhiteBucket = [];

  function aHalfAt(y) {
    const t = (y - aLevels[0]) / (aLevels[aLevels.length - 1] - aLevels[0]);
    return THREE.MathUtils.lerp(aHalfBot, aHalfTop, t);
  }

  for (let i = 0; i < aLevels.length - 1; i++) {
    const y0 = aLevels[i];
    const y1 = aLevels[i + 1];
    const h0 = aHalfAt(y0);
    const h1 = aHalfAt(y1);

    // Paint bands matching real photo (red crown/top, white mid-upper, alternating lower)
    const bucket = (i >= 5 || i === 0 || i === 3) ? aRedBucket : aWhiteBucket;

    const c0 = [
      new THREE.Vector3(-h0, y0, -h0),
      new THREE.Vector3( h0, y0, -h0),
      new THREE.Vector3( h0, y0,  h0),
      new THREE.Vector3(-h0, y0,  h0),
    ];
    const c1 = [
      new THREE.Vector3(-h1, y1, -h1),
      new THREE.Vector3( h1, y1, -h1),
      new THREE.Vector3( h1, y1,  h1),
      new THREE.Vector3(-h1, y1,  h1),
    ];

    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      // Corner leg
      addMemberBucket(bucket, c0[k], c1[k], 0.24);
      // Horizontal girt
      addMemberBucket(bucket, c1[k], c1[kn], 0.14);
      // X-bracing diagonal pair on every face
      addMemberBucket(bucket, c0[k], c1[kn], 0.11);
      addMemberBucket(bucket, c0[kn], c1[k], 0.11);
    }
  }

  buildInstancedMembers(derrickA, aRedBucket, mats.derrickRed);
  buildInstancedMembers(derrickA, aWhiteBucket, mats.derrickWhite);

  // White enclosed mid-block (windwall) around lower-mid section (per real photo)
  const aBlockY = 16.2; // GUESS
  const aBlockH = 5.4; // GUESS
  const aBlockW = aHalfAt(aBlockY) * 2 + 0.55;
  const aMidBlock = new THREE.Mesh(
    new THREE.BoxGeometry(aBlockW, aBlockH, aBlockW),
    mats.derrickWhite
  );
  aMidBlock.position.set(0, aBlockY, 0);
  derrickA.add(aMidBlock);

  // Subtle horizontal trim seam on mid-block
  const aTrim = new THREE.Mesh(
    new THREE.BoxGeometry(aBlockW + 0.16, 0.28, aBlockW + 0.16),
    mats.trimGrey
  );
  aTrim.position.set(0, aBlockY + aBlockH / 2 - 0.15, 0);
  derrickA.add(aTrim);

  // Monkey board platform partway up (~32.4 m above deck)
  addPlatform(derrickA, 0, 32.4, 0, 8.8, 8.8, mats.deckPlate, mats.safetyYellow);

  // Red crown block platform at the top + lifting frame & traveling block
  addPlatform(derrickA, 0, 51.0, 0, 6.2, 6.2, mats.derrickRed, mats.derrickRed);
  const aCrownBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.6), mats.derrickRed);
  aCrownBox.position.set(0, 52.3, 0);
  derrickA.add(aCrownBox);
  // Short top mast / aviation warning pole
  const aMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.2, 8), mats.derrickWhite);
  aMast.position.set(0, 55.2, 0);
  derrickA.add(aMast);

  // Yellow traveling block visible inside the derrick
  const aTravBlock = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 1.1), mats.jacketYellow);
  aTravBlock.position.set(0, 36.0, 0);
  derrickA.add(aTravBlock);

  // ---------------------------------------------------------------------------
  // 2. DERRICK B: Dark Grey Lattice Derrick (right in reference photos)
  // ---------------------------------------------------------------------------
  const derrickB = new THREE.Group();
  derrickB.name = 'DarkGreyDerrick';
  derrickB.position.set(11.0, 0, -4.5); // East of Derrick A // GUESS
  group.add(derrickB);

  const bLevels = [0.0, 5.8, 11.6, 17.4, 23.2, 29.0, 34.8, 40.6, 46.2]; // 8 bays; top ~48 m above deck (~83 m ASL) // GUESS
  const bHalfBot = 4.4; // Straight shaft up to mid-block (y = 23.2) // GUESS
  const bHalfTop = 2.0; // Tapered above mid-block // GUESS

  const bGreyBucket = [];

  function bHalfAt(y) {
    if (y <= 23.2) return bHalfBot;
    const t = (y - 23.2) / (bLevels[bLevels.length - 1] - 23.2);
    return THREE.MathUtils.lerp(bHalfBot, bHalfTop, t);
  }

  for (let i = 0; i < bLevels.length - 1; i++) {
    const y0 = bLevels[i];
    const y1 = bLevels[i + 1];
    const h0 = bHalfAt(y0);
    const h1 = bHalfAt(y1);

    const c0 = [
      new THREE.Vector3(-h0, y0, -h0),
      new THREE.Vector3( h0, y0, -h0),
      new THREE.Vector3( h0, y0,  h0),
      new THREE.Vector3(-h0, y0,  h0),
    ];
    const c1 = [
      new THREE.Vector3(-h1, y1, -h1),
      new THREE.Vector3( h1, y1, -h1),
      new THREE.Vector3( h1, y1,  h1),
      new THREE.Vector3(-h1, y1,  h1),
    ];

    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      // Corner leg
      addMemberBucket(bGreyBucket, c0[k], c1[k], 0.25);
      // Horizontal girt
      addMemberBucket(bGreyBucket, c1[k], c1[kn], 0.15);
      // X-bracing
      addMemberBucket(bGreyBucket, c0[k], c1[kn], 0.11);
      addMemberBucket(bGreyBucket, c0[kn], c1[k], 0.11);
    }
  }

  buildInstancedMembers(derrickB, bGreyBucket, mats.derrickDark);

  // Prominent WHITE enclosed block (windwall) around mid-section (real photo wins)
  const bBlockY = 23.2; // GUESS
  const bBlockH = 7.4; // GUESS
  const bBlockW = bHalfBot * 2 + 0.65;
  const bMidBlock = new THREE.Mesh(
    new THREE.BoxGeometry(bBlockW, bBlockH, bBlockW),
    mats.derrickWhite
  );
  bMidBlock.position.set(0, bBlockY, 0);
  derrickB.add(bMidBlock);

  // Trim rings around top and bottom of the white enclosed block
  for (const ty of [bBlockY - bBlockH / 2 + 0.15, bBlockY + bBlockH / 2 - 0.15]) {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(bBlockW + 0.18, 0.3, bBlockW + 0.18),
      mats.trimGrey
    );
    trim.position.set(0, ty, 0);
    derrickB.add(trim);
  }

  // Monkey board / intermediate walkway just above the white block
  addPlatform(derrickB, 0, 29.0, 0, 9.0, 9.0, mats.deckPlate, mats.derrickDark);

  // Dark grey crown block platform at top + lifting frame & traveling block
  addPlatform(derrickB, 0, 46.2, 0, 6.0, 6.0, mats.derrickDark, mats.steelDark);
  const bCrownBox = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.0, 2.5), mats.steelDark);
  bCrownBox.position.set(0, 47.4, 0);
  derrickB.add(bCrownBox);
  const bMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.8, 8), mats.steelMid);
  bMast.position.set(0, 50.0, 0);
  derrickB.add(bMast);

  const bTravBlock = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 1.1), mats.jacketYellow);
  bTravBlock.position.set(0, 36.5, 0);
  derrickB.add(bTravBlock);

  // External vertical standpipe / riser bundle running up the East side (+X)
  const pipeBucket = [];
  for (let p = -2; p <= 2; p++) {
    const pz = p * 0.62;
    const px = bHalfBot + 0.55;
    addMemberBucket(
      pipeBucket,
      new THREE.Vector3(px, 0, pz),
      new THREE.Vector3(px, bBlockY - bBlockH / 2 + 0.5, pz),
      0.16
    );
  }
  buildInstancedMembers(derrickB, pipeBucket, mats.pipeGrey);

  return group;
}