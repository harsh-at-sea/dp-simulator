import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds a clean, simplified offshore process module covering the open
 * middle / south-west zone of the top deck (y = 35 m), plus secondary skids
 * on the main process deck (y = 25 m) and cellar deck (y = 15 m).
 *
 * Local origin (0, 0, 0) corresponds to platform origin at sea level (y = 0)
 * so each deck layer sits directly on y = 15, 25 and 35 m.
 * Keeps the SOUTH edge (+Z, z = +20..+25) clear for crane cargo laydown.
 *
 * Triangle count estimate: ~12,000–15,000 (well under the 60,000 budget).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createProcess(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'ProcessModule';

  // Local equipment materials (grey & white equipment, subtle valve accents)
  const vesselWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe2e5e8,
    roughness: 0.42,
    metalness: 0.32,
  });
  const vesselGreyMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3ab,
    roughness: 0.48,
    metalness: 0.55,
  });
  const valveRedMat = new THREE.MeshStandardMaterial({
    color: 0xb83227,
    roughness: 0.45,
    metalness: 0.35,
  });
  const trayMat = new THREE.MeshStandardMaterial({
    color: 0x6f7880,
    roughness: 0.62,
    metalness: 0.58,
  });

  const dummy = new THREE.Object3D();
  const flangeMatrices = [];
  const valveMatrices = [];

  // Helper: horizontal separator vessel (cylinder + hemispherical ends + saddles)
  function addHorizontalSeparator(cx, yDeck, cz, bodyLen, radius, mat) {
    const vesselGroup = new THREE.Group();
    const cy = yDeck + radius + 1.05; // clearance for saddle supports // GUESS

    // Main cylindrical shell running along X
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, bodyLen, 20),
      mat
    );
    shell.rotation.z = Math.PI / 2;
    shell.position.set(cx, cy, cz);
    vesselGroup.add(shell);

    // Rounded hemispherical end caps
    const capGeom = new THREE.SphereGeometry(radius, 18, 12);
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(capGeom, mat);
      cap.position.set(cx + sx * (bodyLen / 2), cy, cz);
      cap.scale.set(0.62, 1.0, 1.0); // slight elliptical dished end
      vesselGroup.add(cap);
    }

    // Two steel saddle supports seated on the deck
    const saddleH = cy - yDeck - radius * 0.65;
    for (const sx of [-1, 1]) {
      const ox = cx + sx * (bodyLen * 0.32);
      const saddle = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, saddleH, radius * 1.65),
        mats.steelDark
      );
      saddle.position.set(ox, yDeck + saddleH / 2, cz);
      vesselGroup.add(saddle);

      // Base plate on deck
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.14, radius * 1.9),
        mats.steelMid
      );
      base.position.set(ox, yDeck + 0.07, cz);
      vesselGroup.add(base);
    }

    // Top inlet/outlet nozzle stub
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.65, 10),
      mats.pipeGrey
    );
    nozzle.position.set(cx - bodyLen * 0.22, cy + radius + 0.22, cz);
    vesselGroup.add(nozzle);

    group.add(vesselGroup);
    return new THREE.Vector3(cx - bodyLen * 0.22, cy + radius + 0.54, cz);
  }

  // Helper: vertical tank / scrubber with domed top & skirt base
  function addVerticalScrubber(cx, yDeck, cz, height, radius, mat) {
    const scrubGroup = new THREE.Group();

    // Steel support skirt ring
    const skirtH = 0.85; // GUESS
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.94, radius * 1.02, skirtH, 18),
      mats.steelDark
    );
    skirt.position.set(cx, yDeck + skirtH / 2, cz);
    scrubGroup.add(skirt);

    // Main vertical vessel body
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 20),
      mat
    );
    body.position.set(cx, yDeck + skirtH + height / 2, cz);
    scrubGroup.add(body);

    // Rounded top dome
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      mat
    );
    dome.position.set(cx, yDeck + skirtH + height, cz);
    dome.scale.set(1.0, 0.55, 1.0);
    scrubGroup.add(dome);

    // Top vent / relief nozzle
    const vent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.7, 10),
      mats.pipeGrey
    );
    vent.position.set(cx, yDeck + skirtH + height + radius * 0.5 + 0.25, cz);
    scrubGroup.add(vent);

    group.add(scrubGroup);
    return new THREE.Vector3(cx, yDeck + skirtH + height + radius * 0.5 + 0.6, cz);
  }

  // Helper: compact machinery skid (pump/compressor block with motor & stub)
  function addEquipmentSkid(cx, yDeck, cz, w, d) {
    const skid = new THREE.Group();
    // Steel skid base frame
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), mats.steelDark);
    base.position.set(cx, yDeck + 0.14, cz);
    skid.add(base);

    // Electric drive motor housing
    const motor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, w * 0.36, 14),
      vesselGreyMat
    );
    motor.rotation.z = Math.PI / 2;
    motor.position.set(cx - w * 0.2, yDeck + 0.85, cz);
    skid.add(motor);

    // Pump / compressor casing
    const casing = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.32, 1.15, d * 0.56),
      vesselWhiteMat
    );
    casing.position.set(cx + w * 0.22, yDeck + 0.85, cz);
    skid.add(casing);

    // Coupling guard joining motor and casing
    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.16, 0.48, 0.5),
      mats.safetyYellow
    );
    guard.position.set(cx + w * 0.01, yDeck + 0.82, cz);
    skid.add(guard);

    // Local control box on corner of skid
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 1.1, 0.35),
      vesselGreyMat
    );
    panel.position.set(cx - w * 0.38, yDeck + 0.85, cz + d * 0.35);
    skid.add(panel);

    group.add(skid);
  }

  // Helper: smooth curved pipe bend using TubeGeometry
  function addPipeBend(points, radius, mat) {
    const curve = new THREE.CatmullRomCurve3(points);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, radius, 8, false), mat);
    group.add(tube);
  }

  // Helper: straight yellow handrail run with posts
  function addHandrailRun(p1, p2, height = 1.1) {
    const len = p1.distanceTo(p2);
    if (len < 0.2) return;
    for (const hf of [1.0, 0.52]) {
      const r = makeCylinderBetween(
        p1.clone().add(new THREE.Vector3(0, height * hf, 0)),
        p2.clone().add(new THREE.Vector3(0, height * hf, 0)),
        0.032,
        0.032,
        mats.safetyYellow,
        6
      );
      if (r) group.add(r);
    }
    const posts = Math.max(2, Math.round(len / 2.6) + 1);
    for (let i = 0; i < posts; i++) {
      const bp = new THREE.Vector3().lerpVectors(p1, p2, i / (posts - 1));
      const post = makeCylinderBetween(bp, bp.clone().add(new THREE.Vector3(0, height, 0)), 0.03, 0.03, mats.safetyYellow, 6);
      if (post) group.add(post);
    }
  }

  // ---------------------------------------------------------------------------
  // 1. TOP DECK (y = 35 m) — Main Process Area (middle & south-west zone)
  //    Keeps z = +20..+25 completely clear for crane cargo landing.
  // ---------------------------------------------------------------------------
  const yTop = 35.0;

  // Two horizontal separator vessels (south-west open bay)
  const sep1Noz = addHorizontalSeparator(-8.0, yTop, 10.2, 7.6, 1.25, vesselWhiteMat); // GUESS
  const sep2Noz = addHorizontalSeparator(-8.0, yTop, 15.2, 7.2, 1.15, vesselWhiteMat); // GUESS

  // Three vertical tanks / scrubbers (central bay)
  const scr1Noz = addVerticalScrubber(2.0, yTop, 10.2, 6.2, 1.05, vesselWhiteMat); // GUESS
  const scr2Noz = addVerticalScrubber(5.6, yTop, 10.2, 5.4, 0.95, vesselGreyMat);  // GUESS
  const scr3Noz = addVerticalScrubber(3.8, yTop, 15.0, 5.0, 1.1, vesselWhiteMat);  // GUESS

  // Two small pump/compressor equipment skids (east of scrubbers, clear of crane at x=+25, z=+20)
  addEquipmentSkid(11.8, yTop, 10.5, 4.6, 2.8); // GUESS
  addEquipmentSkid(11.8, yTop, 15.0, 4.2, 2.6); // GUESS

  // Pipe rack steel portal frame (x = -14..+14, z = 5.6, two tiers up to y = 38.8)
  const rackXStart = -14.0;
  const rackXEnd = 14.0;
  const rackZ = 5.6; // GUESS
  const rackHalfW = 1.45; // z: 4.15..7.05
  const rackY1 = yTop + 3.2; // lower pipe tier
  const rackY2 = yTop + 4.4; // upper pipe tier

  for (let rx = rackXStart; rx <= rackXEnd; rx += 7.0) {
    // Two vertical portal legs
    for (const sz of [-1, 1]) {
      const leg = makeCylinderBetween(
        new THREE.Vector3(rx, yTop, rackZ + sz * rackHalfW),
        new THREE.Vector3(rx, rackY2 + 0.3, rackZ + sz * rackHalfW),
        0.16,
        0.16,
        mats.steelDark,
        8
      );
      if (leg) group.add(leg);
    }
    // Cross beams supporting both pipe tiers
    for (const ry of [rackY1 - 0.16, rackY2 - 0.16]) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.24, rackHalfW * 2 + 0.4),
        mats.steelDark
      );
      beam.position.set(rx, ry, rackZ);
      group.add(beam);
    }
  }

  // 8 straight pipes running along the rack (4 on lower tier, 4 on upper tier)
  const pipeZOffsets = [-1.05, -0.35, 0.35, 1.05];
  const pipeLen = rackXEnd - rackXStart;
  for (let t = 0; t < 2; t++) {
    const py = t === 0 ? rackY1 + 0.18 : rackY2 + 0.18;
    for (let i = 0; i < pipeZOffsets.length; i++) {
      const pz = rackZ + pipeZOffsets[i];
      const pr = t === 0 ? 0.19 : 0.15;
      const pMat = (i + t) % 2 === 0 ? mats.pipeGrey : vesselWhiteMat;
      const pipe = makeCylinderBetween(
        new THREE.Vector3(rackXStart - 0.6, py, pz),
        new THREE.Vector3(rackXEnd + 0.6, py, pz),
        pr,
        pr,
        pMat,
        10
      );
      if (pipe) group.add(pipe);

      // Flanges spaced along each pipe (InstancedMesh)
      for (const fx of [-9.5, -2.5, 4.5, 10.5]) {
        dummy.position.set(fx, py, pz);
        dummy.rotation.set(0, 0, Math.PI / 2);
        dummy.scale.set(pr * 1.45, 1, pr * 1.45);
        dummy.updateMatrix();
        flangeMatrices.push(dummy.matrix.clone());
      }

      // Scattered valve wheels on select lines (InstancedMesh)
      if ((i === 0 && t === 0) || (i === 2 && t === 1)) {
        dummy.position.set(-4.5 + i * 3.0, py + pr + 0.25, pz);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        valveMatrices.push(dummy.matrix.clone());
      }
    }
  }

  // Cable tray running along the north face of the pipe rack (z = 4.15)
  const trayZ = rackZ - rackHalfW - 0.25;
  const trayBottom = new THREE.Mesh(
    new THREE.BoxGeometry(pipeLen + 1.0, 0.08, 0.65),
    trayMat
  );
  trayBottom.position.set(0, rackY1 - 0.05, trayZ);
  group.add(trayBottom);
  for (const sz of [-0.32, 0.32]) {
    const lip = new THREE.Mesh(
      new THREE.BoxGeometry(pipeLen + 1.0, 0.2, 0.05),
      trayMat
    );
    lip.position.set(0, rackY1 + 0.05, trayZ + sz);
    group.add(lip);
  }

  // Pipe bends connecting vessels cleanly up into the pipe rack (TubeGeometry)
  addPipeBend([
    sep1Noz,
    new THREE.Vector3(sep1Noz.x, rackY1 + 0.18, sep1Noz.z),
    new THREE.Vector3(sep1Noz.x, rackY1 + 0.18, rackZ + pipeZOffsets[3]),
  ], 0.15, mats.pipeGrey);

  addPipeBend([
    sep2Noz,
    new THREE.Vector3(sep2Noz.x, rackY2 + 0.18, sep2Noz.z - 1.5),
    new THREE.Vector3(sep2Noz.x, rackY2 + 0.18, rackZ + pipeZOffsets[2]),
  ], 0.14, vesselWhiteMat);

  addPipeBend([
    scr1Noz,
    new THREE.Vector3(scr1Noz.x, rackY2 + 0.6, scr1Noz.z),
    new THREE.Vector3(scr1Noz.x, rackY1 + 0.18, rackZ + pipeZOffsets[1]),
  ], 0.14, mats.pipeGrey);

  addPipeBend([
    scr2Noz,
    new THREE.Vector3(scr2Noz.x, rackY2 + 0.4, scr2Noz.z),
    new THREE.Vector3(scr2Noz.x, rackY2 + 0.18, rackZ + pipeZOffsets[0]),
  ], 0.13, vesselWhiteMat);

  // Narrow walkway with yellow handrails along south side of vessels (z = +18.2, clears z=+20..+25)
  const walkDeck = new THREE.Mesh(
    new THREE.BoxGeometry(27.0, 0.14, 1.35), // GUESS
    mats.deckPlate
  );
  walkDeck.position.set(0.5, yTop + 0.07, 18.2);
  group.add(walkDeck);
  addHandrailRun(
    new THREE.Vector3(-13.0, yTop + 0.14, 18.85),
    new THREE.Vector3( 14.0, yTop + 0.14, 18.85)
  );

  // ---------------------------------------------------------------------------
  // 2. MAIN PROCESS DECK (y = 25 m) — Secondary Equipment Bays
  // ---------------------------------------------------------------------------
  const yMain = 25.0;
  addHorizontalSeparator(-6.0, yMain, -2.0, 6.8, 1.05, vesselGreyMat); // GUESS
  addVerticalScrubber(6.5, yMain, -3.5, 4.8, 0.9, vesselWhiteMat);    // GUESS
  addEquipmentSkid(0.5, yMain, 5.0, 5.0, 3.0);                        // GUESS
  addEquipmentSkid(-11.0, yMain, 6.0, 4.0, 2.6);                      // GUESS

  // ---------------------------------------------------------------------------
  // 3. CELLAR DECK (y = 15 m) — Utility Skids & Manifold
  //    Keeps boat landing ladder at x = -10.8, z = 20.8..25 clear.
  // ---------------------------------------------------------------------------
  const yCellar = 15.0;
  addVerticalScrubber(-5.0, yCellar, -2.0, 4.2, 0.95, vesselGreyMat); // GUESS
  addEquipmentSkid(5.0, yCellar, 2.0, 4.6, 2.8);                      // GUESS
  const manifold = makeCylinderBetween(
    new THREE.Vector3(-9.0, yCellar + 1.2, 6.0),
    new THREE.Vector3(9.0, yCellar + 1.2, 6.0),
    0.22,
    0.22,
    mats.pipeGrey,
    10
  );
  if (manifold) group.add(manifold);

  // ---------------------------------------------------------------------------
  // 4. Build InstancedMeshes for Repeated Flanges & Valve Handwheels
  // ---------------------------------------------------------------------------
  if (flangeMatrices.length) {
    const flangeInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1.0, 1.0, 0.14, 12),
      mats.steelDark,
      flangeMatrices.length
    );
    flangeMatrices.forEach((m, i) => flangeInst.setMatrixAt(i, m));
    flangeInst.instanceMatrix.needsUpdate = true;
    group.add(flangeInst);
  }

  if (valveMatrices.length) {
    const valveInst = new THREE.InstancedMesh(
      new THREE.TorusGeometry(0.24, 0.045, 6, 12),
      valveRedMat,
      valveMatrices.length
    );
    valveMatrices.forEach((m, i) => valveInst.setMatrixAt(i, m));
    valveInst.instanceMatrix.needsUpdate = true;
    group.add(valveInst);
  }

  return group;
}