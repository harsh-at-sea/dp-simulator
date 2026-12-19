import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createShipMaterials } from './materials.js';
import {
  HULL_DIMS,
  getDeckHalfBeam,
  getDeckY,
} from './hullShape.js';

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

function makeRoundedRectShape(width, height, radius) {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function makeFrameGeometry(outerW, outerH, wallT, depth, radius = 0.04) {
  const outer = makeRoundedRectShape(outerW, outerH, radius);
  const hole = makeRoundedRectShape(
    Math.max(0.08, outerW - wallT * 2),
    Math.max(0.08, outerH - wallT * 2),
    Math.max(0.01, radius - wallT * 0.5)
  );
  outer.holes.push(hole);
  const geom = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: false,
  });
  geom.translate(0, 0, -depth * 0.5);
  return geom;
}

function getOrCreateWindowGlassMat(group, mats) {
  let found = null;
  group.traverse((obj) => {
    if (!found && obj.isMesh && obj.material && obj.material.name === 'windowGlass') {
      found = obj.material;
    }
  });
  if (found) return found;

  const mat = mats.cabGlass.clone();
  mat.name = 'windowGlass';
  mat.opacity = 0.22;
  mat.side = THREE.DoubleSide;
  mat.depthWrite = false;
  return mat;
}

/**
 * Recessed rectangular/square windows with frames and rain eyebrows (InstancedMesh),
 * plus bolted round portholes on the red accommodation tiers.
 */
function buildRecessedWindowsAndPortholes(mats, windowGlassMat) {
  const group = new THREE.Group();
  group.name = 'accRecessedWindows';

  const rectPlacements = []; // { x, y, z, rotY, w, h }
  const portholePlacements = []; // { x, y, z, rotY }

  for (const side of [-1, 1]) {
    const rotY = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (let z = -10.5; z >= -36.5; z -= 2.4) {
      const xAB = side * (getDeckHalfBeam(z) + 0.02);
      const yBase = getDeckY(z) + 1.65;

      // Square window on A/B red wall
      rectPlacements.push({ x: xAB, y: yBase, z, rotY, w: 0.86, h: 0.64 });

      // Round porthole between A/B tiers & upper row forward
      if (z >= -34.0) {
        portholePlacements.push({ x: xAB, y: yBase + 1.25, z: z - 0.6, rotY });
        rectPlacements.push({ x: xAB, y: yBase + 2.4, z, rotY, w: 0.82, h: 0.62 });
      }

      // Rectangular window on C white tier
      if (z >= -27.5) {
        const xC = side * (Math.max(0.4, getDeckHalfBeam(z) - 0.8) + 0.02);
        rectPlacements.push({ x: xC, y: 11.8, z, rotY, w: 1.05, h: 0.66 });
      }
    }
  }

  // Aft bulkhead windows (skipping x = 0 centreline)
  for (const sx of [-2.8, 2.8]) {
    rectPlacements.push({ x: sx, y: 9.0, z: -7.72, rotY: Math.PI, w: 0.88, h: 0.64 });
  }
  for (const sx of [-2.6, 1.2, 3.0]) {
    rectPlacements.push({ x: sx, y: 11.8, z: -7.72, rotY: Math.PI, w: 1.02, h: 0.66 });
  }

  const frameGeom = makeFrameGeometry(0.92, 0.7, 0.045, 0.08, 0.05);
  const browGeom = new THREE.BoxGeometry(1.02, 0.045, 0.14);
  const recessGeom = new THREE.BoxGeometry(0.84, 0.6, 0.06);

  const dummy = new THREE.Object3D();

  const framesInst = new THREE.InstancedMesh(frameGeom, mats.superstructureWhite, rectPlacements.length);
  const browsInst = new THREE.InstancedMesh(browGeom, mats.darkSteel, rectPlacements.length);
  const glassInst = new THREE.InstancedMesh(recessGeom, windowGlassMat, rectPlacements.length);

  rectPlacements.forEach((p, i) => {
    const sx = p.w / 0.92;
    const sy = p.h / 0.7;

    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(sx, sy, 1);
    dummy.updateMatrix();
    framesInst.setMatrixAt(i, dummy.matrix);
    glassInst.setMatrixAt(i, dummy.matrix);

    const browOffset = new THREE.Vector3(0, p.h * 0.5 + 0.05, 0.06).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      p.rotY
    );
    dummy.position.set(p.x + browOffset.x, p.y + browOffset.y, p.z + browOffset.z);
    dummy.scale.set(sx, 1, 1);
    dummy.updateMatrix();
    browsInst.setMatrixAt(i, dummy.matrix);
  });

  framesInst.instanceMatrix.needsUpdate = true;
  browsInst.instanceMatrix.needsUpdate = true;
  glassInst.instanceMatrix.needsUpdate = true;
  group.add(framesInst, browsInst, glassInst);

  // Round portholes (rim + 8 bolt heads via InstancedMesh)
  if (portholePlacements.length > 0) {
    const rimGeom = new THREE.TorusGeometry(0.22, 0.032, 10, 20);
    const rims = new THREE.InstancedMesh(rimGeom, mats.darkSteel, portholePlacements.length);
    const boltGeom = new THREE.CylinderGeometry(0.015, 0.015, 0.04, 6);
    boltGeom.rotateX(Math.PI / 2);
    const bolts = new THREE.InstancedMesh(boltGeom, mats.darkSteel, portholePlacements.length * 8);

    let bIdx = 0;
    portholePlacements.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rims.setMatrixAt(i, dummy.matrix);

      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const localBolt = new THREE.Vector3(Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.02);
        localBolt.applyAxisAngle(new THREE.Vector3(0, 1, 0), p.rotY);
        dummy.position.set(p.x + localBolt.x, p.y + localBolt.y, p.z + localBolt.z);
        dummy.updateMatrix();
        bolts.setMatrixAt(bIdx++, dummy.matrix);
      }
    });
    // Claude fix: portholes had no glass (only a rim)
    const discGeom = new THREE.CircleGeometry(0.205, 20);
    discGeom.translate(0, 0, 0.01);
    const discs = new THREE.InstancedMesh(discGeom, windowGlassMat, portholePlacements.length);
    portholePlacements.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      discs.setMatrixAt(i, dummy.matrix);
    });
    discs.instanceMatrix.needsUpdate = true;
    group.add(discs);
    rims.instanceMatrix.needsUpdate = true;
    bolts.instanceMatrix.needsUpdate = true;
    group.add(rims, bolts);
  }

  return group;
}

/**
 * Horizontal deck-level weld seams, vertical seams (~2.4 m), vertical stiffeners,
 * rounded corner fillets (~0.25 m GUESS), deck-edge drip rails, and scupper pipes.
 */
function buildSeamsStiffenersCornersAndGutters(mats) {
  const group = new THREE.Group();
  group.name = 'accSeamsAndStiffeners';

  const seamParts = [];
  const vSeamParts = []; // Claude: vertical seams on the red walls, own material
  const stiffParts = [];
  const gutterParts = [];
  const cornerR = 0.25; // GUESS

  // Horizontal seams & drip rails on A/B & C tiers
  for (const side of [-1, 1]) {
    for (const ySeam of [7.6, 10.4, 13.2]) {
      const pts = [];
      const gutterPts = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const z = -8.0 + (-29.4 - -8.0) * t;
        const xBase = ySeam > 10.5 ? Math.max(0.4, getDeckHalfBeam(z) - 0.8) : getDeckHalfBeam(z);
        pts.push(new THREE.Vector3(side * (xBase + 0.025), ySeam, z));
        gutterPts.push(new THREE.Vector3(side * (xBase + 0.08), ySeam - 0.06, z));
      }
      seamParts.push(prepForMerge(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.018, 6, false)));
      gutterParts.push(prepForMerge(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gutterPts), 24, 0.032, 6, false)));
    }

    // Vertical seams (~2.4 m) & rounded corner fillets at z = -8.0
    for (let z = -10.4; z >= -36.8; z -= 2.4) {
      const x = side * (getDeckHalfBeam(z) + 0.022);
      const y0 = getDeckY(z) + HULL_DIMS.foreBulwarkH;
      // Claude fix: stop at the top of the red wall (10.4). Above it the white C tier is
      // set in by 0.8 m, so a seam up to 13.2 stood in the air outside it.
      const y1 = Math.min(10.4, z >= -29.4 ? 13.2 : getDeckY(z) + 5.6);
      const seam = new THREE.BoxGeometry(0.025, Math.max(1.0, y1 - y0), 0.03);
      seam.translate(x, (y0 + y1) * 0.5, z);
      vSeamParts.push(prepForMerge(seam));
    }

    const cornerFillet = new THREE.CylinderGeometry(cornerR, cornerR, 5.6, 12, 1, true);
    cornerFillet.translate(side * (getDeckHalfBeam(-8.0) - cornerR * 0.4), 10.4, -8.0);
    stiffParts.push(prepForMerge(cornerFillet));

    // Small scupper pipes along cargo deckhouse & B-deck edge
    for (let z = -2.2; z >= -7.6; z -= 1.8) {
      const scupper = new THREE.CylinderGeometry(0.035, 0.035, 0.45, 8);
      scupper.translate(side * (getDeckHalfBeam(z) + 0.14), 7.35, z);
      gutterParts.push(prepForMerge(scupper));
    }
  }

  // Vertical stiffeners on aft bulkheads (z = -7.85 & deckhouse z = -1.45)
  for (const x of [-5.6, -3.8, -1.6, 1.6, 3.8, 5.6]) {
    const st = new THREE.BoxGeometry(0.09, 5.4, 0.12);
    st.translate(x, 10.4, -7.85);
    stiffParts.push(prepForMerge(st));
  }
  for (const x of [-4.5, -2.2, 0.0, 2.2, 4.5]) {
    const st = new THREE.BoxGeometry(0.08, 4.4, 0.1);
    st.translate(x, 5.3, -1.45);
    stiffParts.push(prepForMerge(st));
  }

  // Claude fix: white seam lines on red walls looked like drawing lines. Real weld
  // seams are painted over: deck-level seams dark, vertical seams slightly darker red.
  group.add(new THREE.Mesh(mergeGeometries(seamParts, false), mats.darkSteel));
  const seamRed = mats.hullRed.clone();
  seamRed.color.multiplyScalar(0.8);
  group.add(new THREE.Mesh(mergeGeometries(vSeamParts, false), seamRed));
  group.add(new THREE.Mesh(mergeGeometries(stiffParts, false), mats.darkSteel));
  group.add(new THREE.Mesh(mergeGeometries(gutterParts, false), mats.darkSteel));

  return group;
}

/**
 * Cable trays with ~1 m brackets, red fire main, grey service pipes, and junction boxes
 * routed along the aft walls.
 */
function buildCableTraysAndPipes(mats) {
  const group = new THREE.Group();
  group.name = 'accCableTraysAndPipes';

  const fireMat = mats.hullRed.clone();
  const serviceMat = mats.darkSteel;

  const fireParts = [];
  const svcParts = [];
  const bracketParts = [];

  const zWall = -7.68;
  // Claude fix: at 8.2 / 11.0 the pipes ran at waist height straight across the doors
  // and looked like hand rails. Real service runs go high, just under the deck above.
  for (const yPipe of [9.72, 12.52]) {
    const firePipe = new THREE.CylinderGeometry(0.045, 0.045, 11.2, 8);
    firePipe.rotateZ(Math.PI / 2);
    firePipe.translate(0, yPipe, zWall);
    fireParts.push(prepForMerge(firePipe));

    const svcPipe = new THREE.CylinderGeometry(0.038, 0.038, 11.2, 8);
    svcPipe.rotateZ(Math.PI / 2);
    svcPipe.translate(0, yPipe + 0.18, zWall - 0.04);
    svcParts.push(prepForMerge(svcPipe));

    // Cable tray
    const tray = new THREE.BoxGeometry(11.2, 0.07, 0.28);
    tray.translate(0, yPipe + 0.44, zWall - 0.08);
    svcParts.push(prepForMerge(tray));

    // Brackets every ~1.0 m
    for (let x = -5.2; x <= 5.2; x += 1.04) {
      const br = new THREE.BoxGeometry(0.05, 0.62, 0.34);
      br.translate(x, yPipe + 0.18, zWall - 0.04);
      bracketParts.push(prepForMerge(br));
    }
  }

  // Junction boxes
  for (const [x, y] of [
    [-3.4, 9.25],
    [3.4, 9.25],
    [-2.1, 12.05],
    [2.1, 12.05],
  ]) {
    const box = new THREE.BoxGeometry(0.36, 0.42, 0.18);
    box.translate(x, y, zWall - 0.06);
    bracketParts.push(prepForMerge(box));
  }

  group.add(new THREE.Mesh(mergeGeometries(fireParts, false), fireMat));
  group.add(new THREE.Mesh(mergeGeometries(svcParts, false), serviceMat));
  group.add(new THREE.Mesh(mergeGeometries(bracketParts, false), mats.superstructureWhite));

  return group;
}

/**
 * Adds Reply 2 wall, window, seam, stiffener, gutter, and pipe details onto `superstructureGroup`.
 */
export function addAccommodationDetails(superstructureGroup) {
  const mats = createShipMaterials();
  // Claude fix: the bridge glass is almost clear (so cameras see out), but on the
  // accommodation that made every window show the red wall behind it. Cabins get
  // their own dark, opaque, slightly glossy glass.
  const windowGlassMat = new THREE.MeshStandardMaterial({
    name: 'accWindowGlass', color: 0x1a2630, metalness: 0.55, roughness: 0.18,
  });

  const details = new THREE.Group();
  details.name = 'accommodationDetailsReply2';

  details.add(buildRecessedWindowsAndPortholes(mats, windowGlassMat));
  details.add(buildSeamsStiffenersCornersAndGutters(mats));
  details.add(buildCableTraysAndPipes(mats));

  superstructureGroup.add(details);
  return details;
}