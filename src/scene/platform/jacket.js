import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds the 4-leg battered steel jacket substructure.
 * Origin: platform centre at sea level (y = 0).
 * Waterline is at y = 0, seabed at y = -100 m, lowest deck soffit at y = +15 m.
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createJacket(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'SteelJacket';

  // Core geometry dimensions (in metres)
  const ySeabed = -100;
  const yWater = 0;
  const yDeckBase = 15; // Lowest deck underside

  const halfSpacingWater = 20; // ~40 m apart at waterline // GUESS
  const halfSpacingSeabed = 30; // ~60 m apart at seabed // GUESS
  const legRadius = 3.0; // ~6 m diameter main legs // GUESS

  const corners = [
    [-1, -1], // NW
    [ 1, -1], // NE
    [ 1,  1], // SE
    [-1,  1], // SW
  ];

  // Computes leg centre at any elevation y using constant batter slope
  function legPos(ix, iz, y) {
    const t = (y - ySeabed) / (yWater - ySeabed); // 0 at seabed, 1 at waterline
    const half = THREE.MathUtils.lerp(halfSpacingSeabed, halfSpacingWater, t);
    return new THREE.Vector3(ix * half, y, iz * half);
  }

  // Splits a tubular member across splash zone (-2.5..+3.5), yellow above, marine growth below
  function addZoneMember(p1, p2, r, segs = 12, includeSplash = false) {
    const yMin = Math.min(p1.y, p2.y);
    const yMax = Math.max(p1.y, p2.y);

    if (yMin >= 3.5) {
      const m = makeCylinderBetween(p1, p2, r, r, mats.jacketYellow, segs);
      if (m) group.add(m);
      return;
    }
    if (yMax <= -2.5) {
      const m = makeCylinderBetween(p1, p2, r, r, mats.marineGrowth, segs);
      if (m) group.add(m);
      return;
    }

    // Order endpoints bottom-to-top for clean splitting
    const low = p1.y <= p2.y ? p1 : p2;
    const high = p1.y <= p2.y ? p2 : p1;
    const dy = high.y - low.y;
    const pointAtY = (targetY) => new THREE.Vector3().lerpVectors(low, high, (targetY - low.y) / dy);

    if (low.y < -2.5) {
      const mid = pointAtY(-2.5);
      const m = makeCylinderBetween(low, mid, r, r, mats.marineGrowth, segs);
      if (m) group.add(m);
    }

    const sLowY = Math.max(low.y, -2.5);
    const sHighY = Math.min(high.y, 3.5);
    if (sHighY > sLowY && includeSplash) {
      const m = makeCylinderBetween(pointAtY(sLowY), pointAtY(sHighY), r * 1.015, r * 1.015, mats.splashZone, segs);
      if (m) group.add(m);
    } else if (sHighY > sLowY) {
      // Claude (21 Dec): braces were dark marine growth all the way up to +3.5 m, so the part
      // ABOVE the water looked like black shadows between the legs. Marine growth only grows
      // under water: dark below the wave troughs (-0.6 m), yellow paint above.
      const cut = Math.min(Math.max(-0.6, sLowY), sHighY);
      if (cut > sLowY) {
        const m = makeCylinderBetween(pointAtY(sLowY), pointAtY(cut), r, r, mats.marineGrowth, segs);
        if (m) group.add(m);
      }
      if (sHighY > cut) {
        const m = makeCylinderBetween(pointAtY(cut), pointAtY(sHighY), r, r, mats.jacketYellow, segs);
        if (m) group.add(m);
      }
    }

    if (high.y > 3.5) {
      const mid = pointAtY(3.5);
      const m = makeCylinderBetween(mid, high, r, r, mats.jacketYellow, segs);
      if (m) group.add(m);
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Four thick battered legs + seabed mudmats + flared deck capitals
  // ---------------------------------------------------------------------------
  const mudmatGeom = new THREE.BoxGeometry(14, 1.4, 14); // GUESS
  const sleeveGeom = new THREE.CylinderGeometry(0.68, 0.68, 12.0, 12); // skirt pile sleeve // GUESS
  const sleeveCapGeom = new THREE.CylinderGeometry(0.78, 0.68, 0.45, 12); // GUESS

  const sleeveCountPerLeg = 8; // GUESS
  const sleeveMatrices = [];
  const sleeveCapMatrices = [];
  const dummy = new THREE.Object3D();

  for (const [ix, iz] of corners) {
    const pBot = legPos(ix, iz, ySeabed);
    const pTop = legPos(ix, iz, yDeckBase);
    addZoneMember(pBot, pTop, legRadius, 24, true);

    // Flared capital collar where each main leg meets the lowest deck
    const collar = makeCylinderBetween(
      legPos(ix, iz, yDeckBase - 2.6), // GUESS
      legPos(ix, iz, yDeckBase),
      legRadius * 1.28,
      legRadius * 1.02,
      mats.jacketYellow,
      24
    );
    if (collar) group.add(collar);

    // Mudmat footplate at seabed
    const mudmat = new THREE.Mesh(mudmatGeom, mats.marineGrowth);
    mudmat.position.set(pBot.x, ySeabed + 0.7, pBot.z);
    group.add(mudmat);

    // Skirt pile guide sleeves clustered around each leg at waterline (visible in real photo)
    const pWater = legPos(ix, iz, ySeabed);
    for (let s = 0; s < sleeveCountPerLeg; s++) {
      const ang = (s / sleeveCountPerLeg) * Math.PI * 2;
      const dist = legRadius + 0.95; // GUESS
      const sx = pWater.x + Math.cos(ang) * dist;
      const sz = pWater.z + Math.sin(ang) * dist;

      dummy.position.set(sx, -93.0, sz); // the piles that pin the legs to the seabed // GUESS
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      sleeveMatrices.push(dummy.matrix.clone());

      dummy.position.set(sx, -86.8, sz);
      dummy.updateMatrix();
      sleeveCapMatrices.push(dummy.matrix.clone());
    }
  }

  const sleeveInst = new THREE.InstancedMesh(sleeveGeom, mats.splashZone, sleeveMatrices.length);
  const capInst = new THREE.InstancedMesh(sleeveCapGeom, mats.steelDark, sleeveCapMatrices.length);
  sleeveMatrices.forEach((m, i) => sleeveInst.setMatrixAt(i, m));
  sleeveCapMatrices.forEach((m, i) => capInst.setMatrixAt(i, m));
  sleeveInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  group.add(sleeveInst, capInst);

  // ---------------------------------------------------------------------------
  // 2. Horizontal framing levels, X-bracing & tubular joint nodes
  // ---------------------------------------------------------------------------
  const levels = [-100, -76, -52, -28, -6, 5.2]; // y = 5.2 m tie-beam above water // GUESS
  const nodeGeom = new THREE.CylinderGeometry(legRadius * 1.07, legRadius * 1.07, 3.2, 20); // thickened node can // GUESS
  const nodeMatrices = [];

  for (let l = 0; l < levels.length; l++) {
    const y = levels[l];

    // Thickened joint cans at each leg node
    for (const [ix, iz] of corners) {
      const p = legPos(ix, iz, y);
      dummy.position.copy(p);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      nodeMatrices.push(dummy.matrix.clone());
    }

    // Horizontal perimeter tie-beams
    for (let c = 0; c < 4; c++) {
      const [ax, az] = corners[c];
      const [bx, bz] = corners[(c + 1) % 4];
      const pA = legPos(ax, az, y);
      const pB = legPos(bx, bz, y);
      const tieR = y > 0 ? 0.95 : 0.78; // slightly heavier above-water tie beams // GUESS
      addZoneMember(pA, pB, tieR, 14, false);

      // Red-orange painted marker band on the south (+Z) above-water tie-beam (as in photo)
      if (y === 5.2 && c === 2) {
        const bandP1 = new THREE.Vector3().lerpVectors(pA, pB, 0.35);
        const bandP2 = new THREE.Vector3().lerpVectors(pA, pB, 0.65);
        const band = makeCylinderBetween(bandP1, bandP2, tieR * 1.02, tieR * 1.02, mats.markerOrange, 14);
        if (band) group.add(band);
      }
    }

    // Horizontal plan X-bracing at submerged frames
    if (y < 0) {
      addZoneMember(legPos(-1, -1, y), legPos(1, 1, y), 0.56, 10, false);
      addZoneMember(legPos(1, -1, y), legPos(-1, 1, y), 0.56, 10, false);
    }

    // Elevation X-bracing between adjacent horizontal levels
    if (l < levels.length - 1) {
      const yNext = levels[l + 1];
      for (let c = 0; c < 4; c++) {
        const [ax, az] = corners[c];
        const [bx, bz] = corners[(c + 1) % 4];
        addZoneMember(legPos(ax, az, y), legPos(bx, bz, yNext), 0.62, 10, false);
        addZoneMember(legPos(bx, bz, y), legPos(ax, az, yNext), 0.62, 10, false);
      }
    }
  }

  // Apply thickened joint cans (yellow above water, marine growth below)
  const nodeMat = mats.steelDark;
  const nodesAbove = [];
  const nodesBelow = [];
  for (let i = 0; i < nodeMatrices.length; i++) {
    const pos = new THREE.Vector3().setFromMatrixPosition(nodeMatrices[i]);
    if (pos.y > 2) nodesAbove.push(nodeMatrices[i]);
    else nodesBelow.push(nodeMatrices[i]);
  }
  if (nodesAbove.length) {
    const inst = new THREE.InstancedMesh(nodeGeom, mats.jacketYellow, nodesAbove.length);
    nodesAbove.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }
  if (nodesBelow.length) {
    const inst = new THREE.InstancedMesh(nodeGeom, mats.marineGrowth, nodesBelow.length);
    nodesBelow.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  // ---------------------------------------------------------------------------
  // 3. Above-water diagonal knee braces supporting lowest deck at y = 15 m
  // ---------------------------------------------------------------------------
  for (let c = 0; c < 4; c++) {
    const [ax, az] = corners[c];
    const [bx, bz] = corners[(c + 1) % 4];
    const pA = legPos(ax, az, 5.2);
    const pB = legPos(bx, bz, 5.2);
    const midTop = new THREE.Vector3().addVectors(legPos(ax, az, yDeckBase), legPos(bx, bz, yDeckBase)).multiplyScalar(0.5);

    const b1 = makeCylinderBetween(pA, midTop, 0.72, 0.72, mats.jacketYellow, 12);
    const b2 = makeCylinderBetween(pB, midTop, 0.72, 0.72, mats.jacketYellow, 12);
    if (b1) group.add(b1);
    if (b2) group.add(b2);
  }

  // ---------------------------------------------------------------------------
  // 4. Vertical risers, caissons & pipe clamps inside the leg bay
  // ---------------------------------------------------------------------------
  const riserPositions = [   // the wells' steel conductors stand here in rows, under the derricks
    [3.2, -12.5], [3.2, -10], [3.2, -7.5], [3.2, -5], [5.6, -12.5], [5.6, -10], [5.6, -7.5], [5.6, -5], [8.0, -12.5], [8.0, -10], [8.0, -7.5], [8.0, -5], [10.4, -12.5], [10.4, -10], [10.4, -7.5], [10.4, -5],
    [-8, 6], [-6, 6], [14, 6],
  ]; // GUESS

  const clampGeom = new THREE.BoxGeometry(0.95, 0.35, 0.95); // GUESS
  const clampMatrices = [];

  for (const [rx, rz] of riserPositions) {
    addZoneMember(new THREE.Vector3(rx, ySeabed, rz), new THREE.Vector3(rx, yDeckBase, rz), 0.4, 10, true);
    for (const cy of [-76, -52, -28, -6, 5.2]) {
      dummy.position.set(rx, cy, rz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      clampMatrices.push(dummy.matrix.clone());
    }
  }

  const clampInst = new THREE.InstancedMesh(clampGeom, mats.steelDark, clampMatrices.length);
  clampMatrices.forEach((m, i) => clampInst.setMatrixAt(i, m));
  clampInst.instanceMatrix.needsUpdate = true;
  group.add(clampInst);

  // ---------------------------------------------------------------------------
  // 5. Sacrificial cathodic anodes clamped to submerged members (InstancedMesh)
  // ---------------------------------------------------------------------------
  const anodeGeom = new THREE.BoxGeometry(0.32, 0.28, 1.8); // GUESS
  const anodeMatrices = [];

  for (const [ix, iz] of corners) {
    for (const ay of [-88, -64, -40, -16]) {
      const p = legPos(ix, iz, ay);
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + 0.4;
        dummy.position.set(
          p.x + Math.cos(ang) * (legRadius + 0.22),
          ay,
          p.z + Math.sin(ang) * (legRadius + 0.22)
        );
        dummy.rotation.set(0, -ang + Math.PI / 2, 0);
        dummy.updateMatrix();
        anodeMatrices.push(dummy.matrix.clone());
      }
    }
  }

  const anodeInst = new THREE.InstancedMesh(anodeGeom, mats.anodeGrey, anodeMatrices.length);
  anodeMatrices.forEach((m, i) => anodeInst.setMatrixAt(i, m));
  anodeInst.instanceMatrix.needsUpdate = true;
  group.add(anodeInst);

  return group;
}