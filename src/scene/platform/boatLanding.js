import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds the boat landing frame at the waterline on the South side (+Z),
 * with vertical steel piles, rubber fender bumpers, grating access platform,
 * and a VERTICAL caged safety ladder solidly connected to a landing bracket
 * at the cellar deck edge (y = 15 m).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createBoatLanding(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'BoatLanding';

  const centerX = -10.8; // Offset West of centre to keep DP target clear // GUESS
  const blZ = 22.8; // Outside South jacket leg line at waterline // GUESS
  const width = 9.2; // GUESS
  const deckY = 2.8; // Waterline landing grating height // GUESS

  // ---------------------------------------------------------------------------
  // 1. Vertical Fender Piles & Rubber Bumper Sleeves
  // ---------------------------------------------------------------------------
  const numPiles = 5;
  for (let i = 0; i < numPiles; i++) {
    const px = centerX - width / 2 + (i / (numPiles - 1)) * width;

    const lowPile = makeCylinderBetween(
      new THREE.Vector3(px, -7.5, blZ),
      new THREE.Vector3(px, -1.5, blZ),
      0.34,
      0.34,
      mats.marineGrowth,
      12
    );
    const splashPile = makeCylinderBetween(
      new THREE.Vector3(px, -1.5, blZ),
      new THREE.Vector3(px, 2.2, blZ),
      0.35,
      0.35,
      mats.splashZone,
      12
    );
    const topPile = makeCylinderBetween(
      new THREE.Vector3(px, 2.2, blZ),
      new THREE.Vector3(px, 4.4, blZ),
      0.34,
      0.34,
      mats.jacketYellow,
      12
    );
    if (lowPile) group.add(lowPile);
    if (splashPile) group.add(splashPile);
    if (topPile) group.add(topPile);

    const fender = makeCylinderBetween(
      new THREE.Vector3(px, -1.8, blZ + 0.42),
      new THREE.Vector3(px, 2.8, blZ + 0.42),
      0.26,
      0.26,
      mats.rubberBlack,
      10
    );
    if (fender) group.add(fender);

    const upperBrace = makeCylinderBetween(
      new THREE.Vector3(px, 4.0, blZ),
      new THREE.Vector3(px, 5.2, 19.6),
      0.22,
      0.22,
      mats.jacketYellow,
      8
    );
    const lowerBrace = makeCylinderBetween(
      new THREE.Vector3(px, -6.0, blZ),
      new THREE.Vector3(px, -6.0, 20.6),
      0.22,
      0.22,
      mats.marineGrowth,
      8
    );
    if (upperBrace) group.add(upperBrace);
    if (lowerBrace) group.add(lowerBrace);
  }

  for (const ry of [-0.4, 1.4]) {
    const bar = makeCylinderBetween(
      new THREE.Vector3(centerX - width / 2 - 0.2, ry, blZ + 0.42),
      new THREE.Vector3(centerX + width / 2 + 0.2, ry, blZ + 0.42),
      0.16,
      0.16,
      mats.rubberBlack,
      8
    );
    if (bar) group.add(bar);
  }

  // ---------------------------------------------------------------------------
  // 2. Waterline Grating Landing Platform & Safety Rails
  // ---------------------------------------------------------------------------
  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.8, 0.24, 2.4), // GUESS
    mats.deckPlate
  );
  platform.position.set(centerX, deckY, blZ - 1.1);
  group.add(platform);

  const edgeBeam = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.9, 0.36, 0.2),
    mats.jacketYellow
  );
  edgeBeam.position.set(centerX, deckY - 0.08, blZ + 0.1);
  group.add(edgeBeam);

  for (const sx of [-1, 1]) {
    const rx = centerX + sx * (width / 2 + 0.25);
    const p1 = new THREE.Vector3(rx, deckY + 0.12, blZ - 2.2);
    const p2 = new THREE.Vector3(rx, deckY + 0.12, blZ + 0.05);
    const topRail = makeCylinderBetween(
      p1.clone().add(new THREE.Vector3(0, 1.1, 0)),
      p2.clone().add(new THREE.Vector3(0, 1.1, 0)),
      0.035,
      0.035,
      mats.safetyYellow,
      6
    );
    const midRail = makeCylinderBetween(
      p1.clone().add(new THREE.Vector3(0, 0.55, 0)),
      p2.clone().add(new THREE.Vector3(0, 0.55, 0)),
      0.028,
      0.028,
      mats.safetyYellow,
      6
    );
    if (topRail) group.add(topRail);
    if (midRail) group.add(midRail);
    for (const pp of [p1, p2]) {
      const post = makeCylinderBetween(pp, pp.clone().add(new THREE.Vector3(0, 1.1, 0)), 0.032, 0.032, mats.safetyYellow, 6);
      if (post) group.add(post);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. VERTICAL Caged Access Ladder + Supported Top Landing at Cellar Deck
  // ---------------------------------------------------------------------------
  const ladderX = centerX;
  const ladderZ = blZ - 1.95; // GUESS
  const ladderWidth = 0.56; // GUESS
  const yTop = 15.0;
  const deckEdgeZ = 25.0; // South edge of cellar deck
  const height = yTop - deckY;

  for (const s of [-1, 1]) {
    const rail = makeCylinderBetween(
      new THREE.Vector3(ladderX + s * (ladderWidth / 2), deckY, ladderZ),
      new THREE.Vector3(ladderX + s * (ladderWidth / 2), yTop + 1.1, ladderZ),
      0.04,
      0.04,
      mats.safetyYellow,
      6
    );
    if (rail) group.add(rail);
  }

  const numRungs = Math.floor(height / 0.34);
  const rungGeom = new THREE.BoxGeometry(ladderWidth, 0.035, 0.035);
  const rungInst = new THREE.InstancedMesh(rungGeom, mats.steelDark, numRungs);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < numRungs; i++) {
    dummy.position.set(ladderX, deckY + 0.34 * (i + 1), ladderZ);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    rungInst.setMatrixAt(i, dummy.matrix);
  }
  rungInst.instanceMatrix.needsUpdate = true;
  group.add(rungInst);

  const hoopGeom = new THREE.TorusGeometry(0.46, 0.026, 6, 14, Math.PI * 1.45);
  const cageStart = deckY + 2.2;
  for (let hy = cageStart; hy <= yTop - 0.3; hy += 1.25) {
    const hoop = new THREE.Mesh(hoopGeom, mats.safetyYellow);
    hoop.position.set(ladderX, hy, ladderZ - 0.38);
    hoop.rotation.x = Math.PI / 2;
    hoop.rotation.z = -Math.PI * 0.22;
    group.add(hoop);
  }

  for (const ang of [Math.PI * 0.72, Math.PI, Math.PI * 1.28]) {
    const sx = ladderX + Math.cos(ang) * 0.46;
    const sz = ladderZ - 0.38 + Math.sin(ang) * 0.46;
    const strap = makeCylinderBetween(
      new THREE.Vector3(sx, cageStart, sz),
      new THREE.Vector3(sx, yTop - 0.3, sz),
      0.02,
      0.02,
      mats.safetyYellow,
      6
    );
    if (strap) group.add(strap);
  }

  // Supported steel landing platform connecting ladder top directly to cellar deck edge
  const landingLen = deckEdgeZ - ladderZ; // spans cleanly from ladderZ to z = 25.0
  const landingZ = ladderZ + landingLen / 2;
  const landingPlate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, landingLen + 0.1), mats.deckPlate);
  landingPlate.position.set(ladderX, yTop - 0.08, landingZ);
  group.add(landingPlate);

  // Under-landing steel side beams and diagonal knee struts back to deck truss
  for (const s of [-1, 1]) {
    const beamX = ladderX + s * 0.58;
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, landingLen + 0.1), mats.jacketYellow);
    sideBeam.position.set(beamX, yTop - 0.24, landingZ);
    group.add(sideBeam);

    // Diagonal brace anchoring outer end of landing down to vertical ladder rail
    const brace = makeCylinderBetween(
      new THREE.Vector3(beamX, yTop - 1.35, ladderZ),
      new THREE.Vector3(beamX, yTop - 0.24, deckEdgeZ - 0.15),
      0.06,
      0.06,
      mats.jacketYellow,
      6
    );
    if (brace) group.add(brace);

    // Side safety handrails on top landing
    const topRail = makeCylinderBetween(
      new THREE.Vector3(beamX, yTop + 1.05, ladderZ),
      new THREE.Vector3(beamX, yTop + 1.05, deckEdgeZ),
      0.032,
      0.032,
      mats.safetyYellow,
      6
    );
    const midRail = makeCylinderBetween(
      new THREE.Vector3(beamX, yTop + 0.52, ladderZ),
      new THREE.Vector3(beamX, yTop + 0.52, deckEdgeZ),
      0.026,
      0.026,
      mats.safetyYellow,
      6
    );
    if (topRail) group.add(topRail);
    if (midRail) group.add(midRail);

    // Vertical end post meeting deck edge
    const post = makeCylinderBetween(
      new THREE.Vector3(beamX, yTop, deckEdgeZ),
      new THREE.Vector3(beamX, yTop + 1.05, deckEdgeZ),
      0.032,
      0.032,
      mats.safetyYellow,
      6
    );
    if (post) group.add(post);
  }

  // Tie-in bracket strut bracing ladder mid-height back to the jacket framing
  const midBracket = makeCylinderBetween(
    new THREE.Vector3(ladderX, 9.0, ladderZ),
    new THREE.Vector3(ladderX, 9.0, 19.3),
    0.09,
    0.09,
    mats.jacketYellow,
    6
  );
  if (midBracket) group.add(midBracket);

  return group;
}