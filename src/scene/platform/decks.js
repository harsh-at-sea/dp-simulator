import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds the 3-level topsides deck structure:
 *   - Cellar / lowest deck:  y = 15 m
 *   - Main process deck:     y = 25 m
 *   - Top / upper deck:      y = 35 m
 * Footprint: 60 m (East-West, X) x 50 m (North-South, Z).
 * Leaves a clear flat mounting area on the South (+Z) face at y = 20 m
 * for the DP laser reflector target.
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createDecks(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'TopsidesDecks';

  // Main deck dimensions (metres)
  const deckW = 60; // East-West (X: -30 to +30) // GUESS
  const deckD = 50; // North-South (Z: -25 to +25) // GUESS
  const hw = deckW / 2;
  const hd = deckD / 2;

  const yLevels = [15, 25, 35]; // Cellar, main process, top deck
  const plateThickness = 0.55; // GUESS
  const girderHeight = 2.0; // Deep yellow perimeter truss girder // GUESS
  const girderDepth = 0.65; // GUESS

  // Shared geometries for repeated beams and columns
  const columnGeom = new THREE.CylinderGeometry(0.45, 0.45, 1.0, 12); // scaled vertically // GUESS
  const columnMatrices = [];
  const bracePairs = [];
  const dummy = new THREE.Object3D();

  // Helper: adds a yellow perimeter flange beam (top or bottom chord of a deck edge truss)
  function addFlange(w, h, d, x, y, z, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }

  // Helper: builds a Warren-style diagonal truss along one deck edge
  function addEdgeTruss(pStart, pEnd, yTop, height, bays, mat) {
    const dir = new THREE.Vector3().subVectors(pEnd, pStart);
    const len = dir.length();
    const isX = Math.abs(dir.x) > Math.abs(dir.z);
    const mid = new THREE.Vector3().addVectors(pStart, pEnd).multiplyScalar(0.5);

    // Top and bottom horizontal chords
    if (isX) {
      addFlange(len, 0.34, girderDepth, mid.x, yTop - 0.17, mid.z, mat);
      addFlange(len, 0.34, girderDepth, mid.x, yTop - height + 0.17, mid.z, mat);
    } else {
      addFlange(girderDepth, 0.34, len, mid.x, yTop - 0.17, mid.z, mat);
      addFlange(girderDepth, 0.34, len, mid.x, yTop - height + 0.17, mid.z, mat);
    }

    // Diagonal lacing & vertical stiffeners
    for (let i = 0; i < bays; i++) {
      const t0 = i / bays;
      const t1 = (i + 1) / bays;
      const a = new THREE.Vector3().lerpVectors(pStart, pEnd, t0);
      const b = new THREE.Vector3().lerpVectors(pStart, pEnd, t1);

      const topA = new THREE.Vector3(a.x, yTop - 0.25, a.z);
      const botA = new THREE.Vector3(a.x, yTop - height + 0.25, a.z);
      const topB = new THREE.Vector3(b.x, yTop - 0.25, b.z);
      const botB = new THREE.Vector3(b.x, yTop - height + 0.25, b.z);

      // Vertical post at start of each bay
      bracePairs.push([botA, topA]);
      // Alternating diagonal member
      if (i % 2 === 0) {
        bracePairs.push([botA, topB]);
      } else {
        bracePairs.push([topA, botB]);
      }
    }
    // Closing vertical post
    const endTop = new THREE.Vector3(pEnd.x, yTop - 0.25, pEnd.z);
    const endBot = new THREE.Vector3(pEnd.x, yTop - height + 0.25, pEnd.z);
    bracePairs.push([endBot, endTop]);
  }

  // ---------------------------------------------------------------------------
  // 1. Deck Plates, Under-Deck Cross Beams & Perimeter Yellow Trusses
  // ---------------------------------------------------------------------------
  for (let d = 0; d < yLevels.length; d++) {
    const y = yLevels[d];

    // Main steel deck plate
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(deckW, plateThickness, deckD),
      mats.deckPlate
    );
    plate.position.set(0, y - plateThickness / 2, 0);
    group.add(plate);

    // Subtle non-slip grating overlay strips running East-West
    const stripGeom = new THREE.BoxGeometry(deckW - 1.2, 0.06, 2.2); // GUESS
    for (const sz of [-18, -6, 6, 18]) {
      const strip = new THREE.Mesh(stripGeom, mats.steelDark);
      strip.position.set(0, y + 0.03, sz);
      group.add(strip);
    }

    // Deep yellow perimeter truss girders on all four sides
    const nEdge = [new THREE.Vector3(-hw, 0, -hd), new THREE.Vector3( hw, 0, -hd)];
    const sEdge = [new THREE.Vector3(-hw, 0,  hd), new THREE.Vector3( hw, 0,  hd)];
    const eEdge = [new THREE.Vector3( hw, 0, -hd), new THREE.Vector3( hw, 0,  hd)];
    const wEdge = [new THREE.Vector3(-hw, 0, -hd), new THREE.Vector3(-hw, 0,  hd)];

    addEdgeTruss(nEdge[0], nEdge[1], y - 0.55, girderHeight, 12, mats.jacketYellow);
    addEdgeTruss(sEdge[0], sEdge[1], y - 0.55, girderHeight, 12, mats.jacketYellow);
    addEdgeTruss(eEdge[0], eEdge[1], y - 0.55, girderHeight, 10, mats.jacketYellow);
    addEdgeTruss(wEdge[0], wEdge[1], y - 0.55, girderHeight, 10, mats.jacketYellow);

    // Transverse yellow under-deck I-beams spanning North-South
    for (const bx of [-24, -12, 0, 12, 24]) {
      addFlange(0.5, 1.4, deckD - 0.6, bx, y - plateThickness - 0.7, 0, mats.jacketYellow);
    }
    // Longitudinal yellow under-deck I-beams spanning East-West
    for (const bz of [-20, -10, 0, 10, 20]) {
      addFlange(deckW - 0.6, 1.2, 0.48, 0, y - plateThickness - 0.6, bz, mats.jacketYellow);
    }

    // Corner vertical gusset plates wrapping each deck edge
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addFlange(1.1, girderHeight + plateThickness, 1.1, sx * (hw - 0.35), y - (girderHeight + plateThickness) / 2, sz * (hd - 0.35), mats.jacketYellow);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Inter-Deck Structural Columns & Vertical Diagonal Bracing
  // ---------------------------------------------------------------------------
  const colXs = [-28, -18.5, -9, 0, 9, 18.5, 28]; // matches jacket leg line at +/-18.5 // GUESS
  const colZs = [-23, -18.5, -9, 0, 9, 18.5, 23]; // GUESS

  for (let l = 0; l < yLevels.length - 1; l++) {
    const yBot = yLevels[l];
    const yTop = yLevels[l + 1] - plateThickness - 1.4;
    const h = yTop - yBot;

    for (const cx of colXs) {
      for (const cz of colZs) {
        // Place perimeter columns and main interior grid columns
        const isPerim = Math.abs(cx) === 28 || Math.abs(cz) === 23;
        const isMainLegLine = Math.abs(cx) === 18.5 || Math.abs(cz) === 18.5;
        const isCenter = cx === 0 && cz === 0;
        if (!isPerim && !isMainLegLine && !isCenter) continue;

        dummy.position.set(cx, yBot + h / 2, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        columnMatrices.push(dummy.matrix.clone());
      }
    }

    // Prominent diagonal X-braces visible on the East and West faces (as in photos)
    for (const sx of [-1, 1]) {
      const bx = sx * 28;
      for (const [zA, zB] of [[-23, -9], [9, 23]]) {
        bracePairs.push([new THREE.Vector3(bx, yBot, zA), new THREE.Vector3(bx, yTop + 0.8, zB)]);
        bracePairs.push([new THREE.Vector3(bx, yBot, zB), new THREE.Vector3(bx, yTop + 0.8, zA)]);
      }
    }

    // Diagonal bracing on the North face (-Z)
    for (const [xA, xB] of [[-28, -18.5], [18.5, 28]]) {
      bracePairs.push([new THREE.Vector3(xA, yBot, -23), new THREE.Vector3(xB, yTop + 0.8, -23)]);
    }

    // South face (+Z): keep centre clear for DP laser target; brace only outer corners
    for (const [xA, xB] of [[-28, -18.5], [18.5, 28]]) {
      bracePairs.push([new THREE.Vector3(xA, yBot, 23), new THREE.Vector3(xB, yTop + 0.8, 23)]);
      bracePairs.push([new THREE.Vector3(xB, yBot, 23), new THREE.Vector3(xA, yTop + 0.8, 23)]);
    }
  }

  // Build instanced column mesh
  const colInst = new THREE.InstancedMesh(columnGeom, mats.jacketYellow, columnMatrices.length);
  columnMatrices.forEach((m, i) => colInst.setMatrixAt(i, m));
  colInst.instanceMatrix.needsUpdate = true;
  group.add(colInst);

  // Build instanced diagonal braces from bracePairs
  const braceGeom = new THREE.CylinderGeometry(0.18, 0.18, 1.0, 8); // GUESS
  const braceInst = new THREE.InstancedMesh(braceGeom, mats.jacketYellow, bracePairs.length);
  const Y_UP = new THREE.Vector3(0, 1, 0);
  const tmpDir = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();

  for (let i = 0; i < bracePairs.length; i++) {
    const [p1, p2] = bracePairs[i];
    tmpDir.subVectors(p2, p1);
    const len = tmpDir.length();
    tmpMid.addVectors(p1, p2).multiplyScalar(0.5);
    tmpQuat.setFromUnitVectors(Y_UP, tmpDir.normalize());
    dummy.position.copy(tmpMid);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(1, len, 1);
    dummy.updateMatrix();
    braceInst.setMatrixAt(i, dummy.matrix);
  }
  braceInst.instanceMatrix.needsUpdate = true;
  group.add(braceInst);

  // ---------------------------------------------------------------------------
  // 3. Diagonal Under-Deck Overhang Knee Braces (leg capital to outer edges)
  // ---------------------------------------------------------------------------
  const legX = 18.5; // matches jacket leg centre at y = 15 // GUESS
  const legZ = 18.5; // GUESS
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const origin = new THREE.Vector3(sx * legX, 11.2, sz * legZ); // GUESS
      // Brace outward to East/West overhang
      const bEW = makeCylinderBetween(
        origin,
        new THREE.Vector3(sx * (hw - 1.2), 14.2, sz * legZ),
        0.38,
        0.38,
        mats.jacketYellow,
        10
      );
      // Brace outward to North/South overhang
      const bNS = makeCylinderBetween(
        origin,
        new THREE.Vector3(sx * legX, 14.2, sz * (hd - 1.2)),
        0.38,
        0.38,
        mats.jacketYellow,
        10
      );
      if (bEW) group.add(bEW);
      if (bNS) group.add(bNS);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Clear Flat DP Laser Reflector Target Panel on South Face (+Z, y = 20 m)
  // ---------------------------------------------------------------------------
  const targetGroup = new THREE.Group();
  targetGroup.name = 'DPReflectorTargetArea';

  // Flat white/grey steel backing plate centered at x = 0, y = 20, z = +24.85
  const backing = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.2, 0.25), mats.whiteCladding); // GUESS
  backing.position.set(0, 20.0, hd - 0.15);
  targetGroup.add(backing);

  // Subtle dark steel frame border
  const frameH = new THREE.BoxGeometry(5.7, 0.18, 0.34);
  const frameV = new THREE.BoxGeometry(0.18, 4.38, 0.34);
  for (const fy of [17.9, 22.1]) {
    const m = new THREE.Mesh(frameH, mats.steelDark);
    m.position.set(0, fy, hd - 0.12);
    targetGroup.add(m);
  }
  for (const fx of [-2.75, 2.75]) {
    const m = new THREE.Mesh(frameV, mats.steelDark);
    m.position.set(fx, 20.0, hd - 0.12);
    targetGroup.add(m);
  }

  // Small safety-yellow mounting rails behind the panel
  for (const rx of [-2.2, 2.2]) {
    const rail = makeCylinderBetween(
      new THREE.Vector3(rx, 15.0, hd - 0.4),
      new THREE.Vector3(rx, 24.4, hd - 0.4),
      0.14,
      0.14,
      mats.jacketYellow,
      8
    );
    if (rail) targetGroup.add(rail);
  }

  group.add(targetGroup);

  return group;
}