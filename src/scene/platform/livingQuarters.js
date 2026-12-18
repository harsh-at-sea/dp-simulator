import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds the 4-storey white offshore accommodation / living quarters block
 * with wrap-around walkways, yellow two-rail handrails, instanced windows,
 * doors, fire boxes, life rings, roof HVAC units, and TWO continuous exterior
 * stair routes (South and North sides) running from the top deck (local y = 0,
 * world y = 35 m) up to the roof (local y = 14 m, world y = 49 m) and then
 * directly up to the helideck flat edges (local y = 17.8 m, world y = 52.8 m).
 *
 * Vertical stair-tower support columns are tied into the landings and building
 * wall at every floor with short horizontal beams and bolted base plates.
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createLivingQuarters(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'LivingQuarters';

  const fireRedMat = new THREE.MeshStandardMaterial({
    color: 0xc92a2a,
    roughness: 0.42,
    metalness: 0.28,
  });
  const acGreyMat = new THREE.MeshStandardMaterial({
    color: 0x7e878f,
    roughness: 0.55,
    metalness: 0.5,
  });

  // Main block dimensions (metres)
  const blockW = 24.0; // local X // GUESS
  const blockD = 12.0; // local Z // GUESS
  const numFloors = 4; // 4 storeys // GUESS
  const floorH = 3.5; // GUESS
  const totalH = numFloors * floorH; // 14.0 m (world y = 49.0 m)
  const walkW = 1.45; // exterior walkway width // GUESS
  const helideckLocalY = totalH + 3.8; // 17.8 m (world y = 52.8 m)
  const helideckEdgeLocalX = 10.16; // flat N/S edge apothem of 22 m octagon // GUESS
  const helideckGateLocalZ = -5.0; // aligns with world X = -32.0 m // GUESS

  const hw = blockW / 2;
  const hd = blockD / 2;

  // ---------------------------------------------------------------------------
  // 1. Main White Modular Block + Vertical Ribs & Floor Seam Bands
  // ---------------------------------------------------------------------------
  const mainBody = new THREE.Mesh(
    new THREE.BoxGeometry(blockW, totalH, blockD),
    mats.whiteCladding
  );
  mainBody.position.set(0, totalH / 2, 0);
  group.add(mainBody);

  const ribGeom = new THREE.BoxGeometry(0.16, totalH, 0.14);
  const ribMatrices = [];
  const dummy = new THREE.Object3D();
  for (let x = -hw + 2.0; x <= hw - 2.0; x += 4.0) {
    for (const sz of [-1, 1]) {
      dummy.position.set(x, totalH / 2, sz * (hd + 0.04));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ribMatrices.push(dummy.matrix.clone());
    }
  }
  const ribInst = new THREE.InstancedMesh(ribGeom, mats.whiteCladding, ribMatrices.length);
  ribMatrices.forEach((m, i) => ribInst.setMatrixAt(i, m));
  ribInst.instanceMatrix.needsUpdate = true;
  group.add(ribInst);

  for (let f = 1; f <= numFloors; f++) {
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(blockW + 0.25, 0.28, blockD + 0.25),
      mats.trimGrey
    );
    trim.position.set(0, f * floorH, 0);
    group.add(trim);
  }

  // ---------------------------------------------------------------------------
  // 2. Instanced Windows (6 per long face, 3 per short face, per storey)
  // ---------------------------------------------------------------------------
  const winFrameGeom = new THREE.BoxGeometry(1.15, 0.92, 0.12); // GUESS
  const winGlassGeom = new THREE.BoxGeometry(0.95, 0.72, 0.15); // GUESS
  const winMatrices = [];

  for (let f = 0; f < numFloors; f++) {
    const wy = f * floorH + 1.9;

    for (let i = 0; i < 6; i++) {
      const wx = -9.5 + i * 3.8;
      for (const sz of [-1, 1]) {
        dummy.position.set(wx, wy, sz * (hd + 0.05));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        winMatrices.push(dummy.matrix.clone());
      }
    }

    for (let i = 0; i < 3; i++) {
      const wz = -3.6 + i * 3.6;
      for (const sx of [-1, 1]) {
        dummy.position.set(sx * (hw + 0.05), wy, wz);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        winMatrices.push(dummy.matrix.clone());
      }
    }
  }

  const winFrameInst = new THREE.InstancedMesh(winFrameGeom, mats.whiteCladding, winMatrices.length);
  const winGlassInst = new THREE.InstancedMesh(winGlassGeom, mats.windowGlass, winMatrices.length);
  winMatrices.forEach((m, i) => {
    winFrameInst.setMatrixAt(i, m);
    winGlassInst.setMatrixAt(i, m);
  });
  winFrameInst.instanceMatrix.needsUpdate = true;
  winGlassInst.instanceMatrix.needsUpdate = true;
  group.add(winFrameInst, winGlassInst);

  // ---------------------------------------------------------------------------
  // 3. Exterior Doors with Small Portholes
  // ---------------------------------------------------------------------------
  const doorGeom = new THREE.BoxGeometry(1.05, 2.15, 0.12);
  const doorPortGeom = new THREE.BoxGeometry(0.32, 0.32, 0.15);
  const doorMatrices = [];
  const portMatrices = [];

  for (let f = 0; f < numFloors; f++) {
    const dy = f * floorH + 1.08;
    for (const dx of [-7.6, 7.6]) {
      for (const sz of [-1, 1]) {
        dummy.position.set(dx, dy, sz * (hd + 0.06));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        doorMatrices.push(dummy.matrix.clone());

        dummy.position.set(dx, dy + 0.45, sz * (hd + 0.07));
        dummy.updateMatrix();
        portMatrices.push(dummy.matrix.clone());
      }
    }
  }

  const doorInst = new THREE.InstancedMesh(doorGeom, mats.trimGrey, doorMatrices.length);
  const portInst = new THREE.InstancedMesh(doorPortGeom, mats.windowGlass, portMatrices.length);
  doorMatrices.forEach((m, i) => doorInst.setMatrixAt(i, m));
  portMatrices.forEach((m, i) => portInst.setMatrixAt(i, m));
  doorInst.instanceMatrix.needsUpdate = true;
  portInst.instanceMatrix.needsUpdate = true;
  group.add(doorInst, portInst);

  // ---------------------------------------------------------------------------
  // 4. External Walkways + Yellow Two-Rail Handrails on Every Level
  // ---------------------------------------------------------------------------
  const Y_UP = new THREE.Vector3(0, 1, 0);
  const postMatrices = [];
  const railMatrices = [];
  const kickMatrices = [];

  function addRailingRun(p1, p2, height = 1.1) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.2) return;
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const yaw = Math.atan2(dir.x, dir.z);
    const quat = new THREE.Quaternion().setFromUnitVectors(Y_UP, dir.clone().normalize());

    for (const hf of [1.0, 0.52]) {
      dummy.position.set(mid.x, mid.y + height * hf, mid.z);
      dummy.quaternion.copy(quat);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      railMatrices.push(dummy.matrix.clone());
    }

    dummy.position.set(mid.x, mid.y + 0.08, mid.z);
    dummy.quaternion.setFromEuler(new THREE.Euler(0, yaw, 0));
    dummy.scale.set(1, 1, len);
    dummy.updateMatrix();
    kickMatrices.push(dummy.matrix.clone());

    const posts = Math.max(2, Math.round(len / 2.2) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      dummy.position.set(
        THREE.MathUtils.lerp(p1.x, p2.x, t),
        THREE.MathUtils.lerp(p1.y, p2.y, t) + height / 2,
        THREE.MathUtils.lerp(p1.z, p2.z, t)
      );
      dummy.quaternion.identity();
      dummy.scale.set(1, height, 1);
      dummy.updateMatrix();
      postMatrices.push(dummy.matrix.clone());
    }
  }

  for (let f = 0; f < numFloors; f++) {
    const wy = f * floorH + 0.12;
    const outX = hw + walkW;
    const outZ = hd + walkW;

    const nPlate = new THREE.Mesh(new THREE.BoxGeometry(blockW + walkW * 2, 0.18, walkW), mats.deckPlate);
    nPlate.position.set(0, wy, -(hd + walkW / 2));
    const sPlate = nPlate.clone();
    sPlate.position.z = hd + walkW / 2;
    const ePlate = new THREE.Mesh(new THREE.BoxGeometry(walkW, 0.18, blockD), mats.deckPlate);
    ePlate.position.set(hw + walkW / 2, wy, 0);
    const wPlate = ePlate.clone();
    wPlate.position.x = -(hw + walkW / 2);
    group.add(nPlate, sPlate, ePlate, wPlate);

    const ry = wy + 0.09;
    addRailingRun(new THREE.Vector3(-outX, ry, -outZ), new THREE.Vector3( outX, ry, -outZ));
    addRailingRun(new THREE.Vector3( outX, ry, -outZ), new THREE.Vector3( outX, ry,  outZ));
    addRailingRun(new THREE.Vector3( outX, ry,  outZ), new THREE.Vector3(-outX, ry,  outZ));
    addRailingRun(new THREE.Vector3(-outX, ry,  outZ), new THREE.Vector3(-outX, ry, -outZ));
  }

  // Roof perimeter handrail (leave short openings at the roof stair landings)
  addRailingRun(new THREE.Vector3(-hw, totalH + 0.14, -hd), new THREE.Vector3( hw, totalH + 0.14, -hd));
  addRailingRun(new THREE.Vector3( hw, totalH + 0.14,  hd), new THREE.Vector3(-hw, totalH + 0.14,  hd));
  addRailingRun(new THREE.Vector3( hw, totalH + 0.14, -hd), new THREE.Vector3( hw, totalH + 0.14, -6.0));
  addRailingRun(new THREE.Vector3( hw, totalH + 0.14, -3.8), new THREE.Vector3( hw, totalH + 0.14,  hd));
  addRailingRun(new THREE.Vector3(-hw, totalH + 0.14, -hd), new THREE.Vector3(-hw, totalH + 0.14, -6.0));
  addRailingRun(new THREE.Vector3(-hw, totalH + 0.14, -3.8), new THREE.Vector3(-hw, totalH + 0.14,  hd));

  // ---------------------------------------------------------------------------
  // 5. TWO Continuous Exterior Stair Routes: Top Deck -> Roof -> Helideck Edge
  // ---------------------------------------------------------------------------
  const stairW = 1.25; // GUESS
  const landingD = 1.9; // GUESS
  const treadGeom = new THREE.BoxGeometry(stairW, 0.05, 0.28);
  const treadMatrices = [];

  function addFlightWithRails(pStart, pEnd, width, runAlongX = false) {
    const dir = new THREE.Vector3().subVectors(pEnd, pStart);
    const len = dir.length();
    const right = runAlongX
      ? new THREE.Vector3(0, 0, width / 2)
      : new THREE.Vector3(width / 2, 0, 0);

    for (const s of [-1, 1]) {
      const s1 = pStart.clone().addScaledVector(right, s);
      const s2 = pEnd.clone().addScaledVector(right, s);
      const str = makeCylinderBetween(s1, s2, 0.06, 0.06, mats.jacketYellow, 6);
      const hr = makeCylinderBetween(
        s1.clone().add(new THREE.Vector3(0, 1.0, 0)),
        s2.clone().add(new THREE.Vector3(0, 1.0, 0)),
        0.032,
        0.032,
        mats.safetyYellow,
        6
      );
      if (str) group.add(str);
      if (hr) group.add(hr);

      for (const t of [0.25, 0.5, 0.75]) {
        const bp = new THREE.Vector3().lerpVectors(s1, s2, t);
        const post = makeCylinderBetween(bp, bp.clone().add(new THREE.Vector3(0, 1.0, 0)), 0.025, 0.025, mats.safetyYellow, 6);
        if (post) group.add(post);
      }
    }

    const steps = Math.max(8, Math.round(len * 1.9));
    for (let i = 1; i < steps; i++) {
      dummy.position.lerpVectors(pStart, pEnd, i / steps);
      dummy.rotation.set(0, runAlongX ? Math.PI / 2 : 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      treadMatrices.push(dummy.matrix.clone());
    }
  }

  function addContinuousAccessTower(sideSign) {
    const towerX = sideSign * (hw + walkW + 0.85); // ±14.3 m
    const outX = towerX + sideSign * (stairW / 2 + 0.14); // ±15.065 m
    const inX = towerX - sideSign * (stairW / 2 + 0.14);  // ±13.535 m
    const wallX = sideSign * hw; // ±12.0 m
    const zLow = -5.0;
    const zHigh = 2.6;

    // Two vertical steel support columns tied solidly into every landing and wall
    const colZs = [zLow - landingD / 2, zHigh + landingD / 2];
    for (const lz of colZs) {
      const col = makeCylinderBetween(
        new THREE.Vector3(outX, 0, lz),
        new THREE.Vector3(outX, totalH + 1.1, lz),
        0.09,
        0.09,
        mats.jacketYellow,
        8
      );
      if (col) group.add(col);

      const basePlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.08, 0.36),
        mats.steelDark
      );
      basePlate.position.set(outX, 0.04, lz);
      group.add(basePlate);

      // Short horizontal tie-back beams connecting each column to the wall at every floor
      for (let f = 1; f <= numFloors; f++) {
        const beamY = f * floorH - 0.16;
        const beamLen = Math.abs(outX - wallX);
        const tieBeam = new THREE.Mesh(
          new THREE.BoxGeometry(beamLen, 0.16, 0.14),
          mats.jacketYellow
        );
        tieBeam.position.set((outX + wallX) * 0.5, beamY, lz);
        group.add(tieBeam);
      }
    }

    // Horizontal longitudinal edge beams connecting the two columns at every floor
    for (let f = 1; f <= numFloors; f++) {
      const beamY = f * floorH - 0.16;
      const edgeSpan = colZs[1] - colZs[0];
      const edgeBeam = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.16, edgeSpan),
        mats.jacketYellow
      );
      edgeBeam.position.set(outX, beamY, (colZs[0] + colZs[1]) * 0.5);
      group.add(edgeBeam);
    }

    // Flights 1–4: Zig-zag up exterior (local y: 0 -> 3.5 -> 7.0 -> 10.5 -> 14.0)
    for (let f = 0; f < numFloors; f++) {
      const y0 = f * floorH;
      const y1 = (f + 1) * floorH;
      const zStart = f % 2 === 0 ? zLow : zHigh;
      const zEnd = f % 2 === 0 ? zHigh : zLow;

      if (f === 0) {
        const startPad = new THREE.Mesh(
          new THREE.BoxGeometry(stairW + 0.35, 0.16, landingD),
          mats.deckPlate
        );
        startPad.position.set(towerX, 0.08, zStart);
        group.add(startPad);
      }

      addFlightWithRails(
        new THREE.Vector3(towerX, y0, zStart),
        new THREE.Vector3(towerX, y1, zEnd),
        stairW,
        false
      );

      const landing = new THREE.Mesh(
        new THREE.BoxGeometry(stairW + 0.35, 0.16, landingD),
        mats.deckPlate
      );
      landing.position.set(towerX, y1 - 0.08, zEnd);
      group.add(landing);

      const innerEdgeZ = zEnd + (zEnd > 0 ? -landingD / 2 : landingD / 2);
      const innerBeam = new THREE.Mesh(
        new THREE.BoxGeometry(Math.abs(outX - inX), 0.14, 0.12),
        mats.jacketYellow
      );
      innerBeam.position.set((outX + inX) * 0.5, y1 - 0.16, innerEdgeZ);
      group.add(innerBeam);

      const lzOut = zEnd + (zEnd > 0 ? landingD / 2 : -landingD / 2);
      addRailingRun(new THREE.Vector3(outX, y1, zEnd - landingD / 2), new THREE.Vector3(outX, y1, zEnd + landingD / 2));
      addRailingRun(new THREE.Vector3(outX, y1, lzOut), new THREE.Vector3(inX, y1, lzOut));
    }

    // Flight 5 (Upper): Roof Landing -> Helideck Edge Gate
    const upperStart = new THREE.Vector3(towerX, totalH, helideckGateLocalZ);
    const upperEnd = new THREE.Vector3(sideSign * helideckEdgeLocalX, helideckLocalY, helideckGateLocalZ);
    addFlightWithRails(upperStart, upperEnd, stairW, true);
  }

  addContinuousAccessTower(-1); // Route 1: South side (+Z in world)
  addContinuousAccessTower( 1); // Route 2: North side (-Z in world)

  // ---------------------------------------------------------------------------
  // 6. Red Fire Equipment Boxes & Orange Life Rings
  // ---------------------------------------------------------------------------
  const fireBoxGeom = new THREE.BoxGeometry(0.75, 0.85, 0.35);
  const ringGeom = new THREE.TorusGeometry(0.32, 0.08, 8, 16);

  for (let f = 0; f < numFloors; f++) {
    const fy = f * floorH + 1.15;
    for (const sz of [-1, 1]) {
      const box = new THREE.Mesh(fireBoxGeom, fireRedMat);
      box.position.set(3.2, fy, sz * (hd + 0.18));
      group.add(box);

      const ring = new THREE.Mesh(ringGeom, mats.lifeboatOrange);
      ring.position.set(-4.0, f * floorH + 0.82, sz * (hd + walkW + 0.08));
      group.add(ring);
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Roof HVAC / Air-Conditioning Units & Exhaust Vents
  // ---------------------------------------------------------------------------
  const ac1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.8, 2.8), acGreyMat);
  ac1.position.set(-6.8, totalH + 0.9, 1.8);
  const ac2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, 2.4), acGreyMat);
  ac2.position.set(6.5, totalH + 0.75, 2.2);
  group.add(ac1, ac2);

  for (const vx of [-9.2, -4.4, 4.2]) {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.9, 10), mats.steelDark);
    vent.position.set(vx, totalH + 0.45, -3.5);
    group.add(vent);
  }

  function addInstanced(geom, mat, matrices) {
    if (!matrices.length) return;
    const inst = new THREE.InstancedMesh(geom, mat, matrices.length);
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  addInstanced(new THREE.CylinderGeometry(0.032, 0.032, 1.0, 6), mats.safetyYellow, postMatrices);
  addInstanced(new THREE.CylinderGeometry(0.038, 0.038, 1.0, 6), mats.safetyYellow, railMatrices);
  addInstanced(new THREE.BoxGeometry(0.05, 0.14, 1.0), mats.safetyYellow, kickMatrices);
  addInstanced(treadGeom, mats.deckPlate, treadMatrices);

  return group;
}