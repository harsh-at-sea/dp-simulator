import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createShipMaterials } from './materials.js';

/**
 * Helper to normalize a BufferGeometry to non-indexed with position, normal, and uv
 * so mergeGeometries never fails on mismatched attributes.
 */
function prepForMerge(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const posCount = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  // Strip extra attributes like tangent/color if present
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

/**
 * Builds a tapered box-section boom plate assembly along -Z from z=0 to z=-length.
 */
function createBoxBoomGeometry({
  length,
  rootW,
  tipW,
  rootH,
  tipH,
  wallT = 0.08,
}) {
  const parts = [];
  const halfRootW = rootW * 0.5;

  // Side cheeks (extruded trapezoid in YZ plane, extruded along X)
  const sideShape = new THREE.Shape();
  sideShape.moveTo(0, -rootH * 0.5);
  sideShape.lineTo(length, -tipH * 0.5);
  sideShape.lineTo(length, tipH * 0.5);
  sideShape.lineTo(0, rootH * 0.5);
  sideShape.closePath();

  const sideGeom = new THREE.ExtrudeGeometry(sideShape, {
    depth: wallT,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  // Rotate so shape X (0..length) maps to -Z (forward) and the plate thickness to +X
  // (Claude fix: the original turned the cheeks the other way, so they pointed aft)
  sideGeom.rotateY(Math.PI / 2);

  const leftSide = sideGeom.clone();
  leftSide.translate(-halfRootW, 0, 0);
  parts.push(prepForMerge(leftSide));

  const rightSide = sideGeom.clone();
  rightSide.translate(halfRootW - wallT, 0, 0);
  parts.push(prepForMerge(rightSide));

  // Top & bottom flange plates: tilt first (about their own centre), then move into place
  const topAngle = Math.atan2((tipH - rootH) * 0.5, length);   // negative: the boom gets thinner towards the tip
  const topGeom = new THREE.BoxGeometry(rootW, wallT, length);
  topGeom.rotateX(-topAngle);
  topGeom.translate(0, (rootH + tipH) * 0.25, -length * 0.5);
  parts.push(prepForMerge(topGeom));

  const botGeom = new THREE.BoxGeometry(rootW, wallT, length);
  botGeom.rotateX(topAngle);
  botGeom.translate(0, -(rootH + tipH) * 0.25, -length * 0.5);
  parts.push(prepForMerge(botGeom));

  return mergeGeometries(parts, false);
}

/**
 * Builds a grooved hoist winch drum using LatheGeometry.
 */
function createWinchDrumGeometry(radius = 0.72, width = 1.65, flangeR = 1.02) {
  const hw = width * 0.5;
  const pts = [
    new THREE.Vector2(0.01, -hw),
    new THREE.Vector2(flangeR, -hw),
    new THREE.Vector2(flangeR, -hw + 0.08),
    new THREE.Vector2(radius, -hw + 0.08),
    new THREE.Vector2(radius, hw - 0.08),
    new THREE.Vector2(flangeR, hw - 0.08),
    new THREE.Vector2(flangeR, hw),
    new THREE.Vector2(0.01, hw),
  ];
  const geom = new THREE.LatheGeometry(pts, 28);
  geom.rotateZ(Math.PI / 2); // Drum axis along X
  return geom;
}

/**
 * Builds a hydraulic cylinder + rod pair oriented along +Z from origin to `length`.
 */
function createHydraulicRam(length, cylRadius, rodRadius, mats) {
  const ram = new THREE.Group();
  const cylLen = length * 0.62;
  const rodLen = length * 0.45;

  const cylGeom = new THREE.CylinderGeometry(cylRadius, cylRadius, cylLen, 16);
  cylGeom.rotateX(Math.PI / 2);
  const cyl = new THREE.Mesh(cylGeom, mats.craneCream);
  cyl.position.z = cylLen * 0.5;
  cyl.castShadow = true;
  ram.add(cyl);

  const collarGeom = new THREE.CylinderGeometry(cylRadius * 1.18, cylRadius * 1.18, 0.14, 16);
  collarGeom.rotateX(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeom, mats.darkSteel);
  collar.position.z = cylLen;
  ram.add(collar);

  const rodGeom = new THREE.CylinderGeometry(rodRadius, rodRadius, rodLen, 14);
  rodGeom.rotateX(Math.PI / 2);
  const rod = new THREE.Mesh(rodGeom, mats.chromeRod);
  rod.position.z = cylLen + rodLen * 0.45;
  ram.add(rod);

  return ram;
}

/**
 * Creates a handrail fence segment along X from x0 to x1 at height `h`.
 */
function createHandrailSegment(length, h, mats, postsCount = 4) {
  const g = new THREE.Group();
  const postGeoms = [];
  for (let i = 0; i < postsCount; i++) {
    const t = postsCount === 1 ? 0 : i / (postsCount - 1);
    const x = -length * 0.5 + t * length;
    const p = new THREE.CylinderGeometry(0.025, 0.025, h, 6);
    p.translate(x, h * 0.5, 0);
    postGeoms.push(prepForMerge(p));
  }
  const postsMesh = new THREE.Mesh(mergeGeometries(postGeoms, false), mats.craneCream);
  g.add(postsMesh);

  for (const y of [h * 0.52, h]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, length, 8), mats.craneCream);
    rail.rotation.z = Math.PI / 2;
    rail.position.y = y;
    g.add(rail);
  }
  return g;
}

/**
 * Builds the offshore AHC knuckle-boom subsea crane ('subseaCrane').
 * Default pose is sea-parked with the jib folded under the main boom onto 'boomRest'.
 */
export function createSubseaCrane({
  pedestalHeight = 4.0, // GUESS
  mainBoomLength = 17.0, // GUESS
  jibLength = 12.0, // GUESS
  slewAngle = 0,
  mainBoomPitch = 0.06, // Slight upward tilt to clear boom rest
  jibFoldAngle = -2.7, // Folded back underneath main boom (Claude: -2.55 put the jib tip below the deck)
  hookDrop = 0.3, // m of wire between jib tip and hook block (short: the hook is secured at sea) GUESS
} = {}) {
  const mats = createShipMaterials();
  const crane = new THREE.Group();
  crane.name = 'subseaCrane';

  // ---------------------------------------------------------------------------
  // 1. RED CYLINDRICAL PEDESTAL + PLATFORM + LADDER
  // ---------------------------------------------------------------------------
  const pedR = 1.35; // GUESS
  const pedParts = [];

  // Base flange
  const baseFlange = new THREE.CylinderGeometry(pedR * 1.18, pedR * 1.24, 0.24, 32);
  baseFlange.translate(0, 0.12, 0);
  pedParts.push(prepForMerge(baseFlange));

  // Main column
  const pedCol = new THREE.CylinderGeometry(pedR * 0.96, pedR, pedestalHeight - 0.24, 32);
  pedCol.translate(0, 0.24 + (pedestalHeight - 0.24) * 0.5, 0);
  pedParts.push(prepForMerge(pedCol));

  // Top slew flange
  const topFlange = new THREE.CylinderGeometry(pedR * 1.12, pedR * 1.04, 0.22, 32);
  topFlange.translate(0, pedestalHeight - 0.11, 0);
  pedParts.push(prepForMerge(topFlange));

  const pedestalMesh = new THREE.Mesh(mergeGeometries(pedParts, false), mats.pedestalRed);
  pedestalMesh.castShadow = true;
  pedestalMesh.receiveShadow = true;
  crane.add(pedestalMesh);

  // Bolt ring around base flange (InstancedMesh)
  const boltCount = 36;
  const boltGeom = new THREE.CylinderGeometry(0.035, 0.035, 0.08, 6);
  const bolts = new THREE.InstancedMesh(boltGeom, mats.darkSteel, boltCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < boltCount; i++) {
    const a = (i / boltCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * pedR * 1.16, 0.26, Math.sin(a) * pedR * 1.16);
    dummy.rotation.set(0, -a, 0);
    dummy.updateMatrix();
    bolts.setMatrixAt(i, dummy.matrix);
  }
  bolts.instanceMatrix.needsUpdate = true;
  crane.add(bolts);

  // Circular inspection platform around pedestal
  const platY = pedestalHeight - 0.75;
  const platOuterR = pedR + 1.15;
  const ringShape = new THREE.Shape();
  ringShape.absarc(0, 0, platOuterR, 0, Math.PI * 2, false);
  const holePath = new THREE.Path();
  holePath.absarc(0, 0, pedR * 0.98, 0, Math.PI * 2, true);
  ringShape.holes.push(holePath);

  const platGeom = new THREE.ExtrudeGeometry(ringShape, {
    depth: 0.12,
    bevelEnabled: false,
    curveSegments: 28,
  });
  platGeom.rotateX(Math.PI / 2);
  platGeom.translate(0, platY + 0.12, 0);
  const platform = new THREE.Mesh(platGeom, mats.craneCream);
  platform.castShadow = true;
  crane.add(platform);

  // Platform handrails (segmented arc)
  const railSegs = 12;
  for (let i = 0; i < railSegs; i++) {
    const a0 = (i / railSegs) * Math.PI * 2;
    const a1 = ((i + 1) / railSegs) * Math.PI * 2;
    const midA = (a0 + a1) * 0.5;
    const segLen = 2 * platOuterR * Math.sin(Math.PI / railSegs);
    const rail = createHandrailSegment(segLen, 1.05, mats, 2);
    rail.position.set(Math.cos(midA) * platOuterR, platY + 0.12, Math.sin(midA) * platOuterR);
    rail.rotation.y = -midA + Math.PI / 2;
    crane.add(rail);
  }

  // Vertical access ladder + circular hatch on inboard/aft side
  const ladderGroup = new THREE.Group();
  const rungCount = 12;
  const rungGeom = new THREE.CylinderGeometry(0.018, 0.018, 0.45, 6);
  rungGeom.rotateZ(Math.PI / 2);
  const rungs = new THREE.InstancedMesh(rungGeom, mats.darkSteel, rungCount);
  for (let i = 0; i < rungCount; i++) {
    dummy.position.set(0, 0.35 + i * 0.3, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    rungs.setMatrixAt(i, dummy.matrix);
  }
  rungs.instanceMatrix.needsUpdate = true;
  ladderGroup.add(rungs);
  for (const sx of [-0.22, 0.22]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, pedestalHeight - 0.5, 6), mats.darkSteel);
    st.position.set(sx, (pedestalHeight - 0.5) * 0.5, 0.08);
    ladderGroup.add(st);
  }
  ladderGroup.position.set(0, 0, pedR + 0.12);
  crane.add(ladderGroup);

  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 20), mats.darkSteel);
  hatch.rotation.x = Math.PI / 2;
  hatch.position.set(pedR + 0.02, 1.5, 0);
  crane.add(hatch);

  // ---------------------------------------------------------------------------
  // 2. SLEWING HOUSE ('slew') — pivot at slew bearing centre
  // ---------------------------------------------------------------------------
  const slew = new THREE.Group();
  slew.name = 'slew';
  slew.position.set(0, pedestalHeight, 0);
  slew.rotation.y = slewAngle;
  crane.add(slew);

  // Slew bearing ring
  const slewRing = new THREE.Mesh(
    new THREE.CylinderGeometry(pedR * 1.14, pedR * 1.14, 0.45, 32),
    mats.darkSteel
  );
  slewRing.position.y = 0.225;
  slew.add(slewRing);

  // Machinery housing
  const houseW = 2.7;
  const houseH = 2.5;
  const houseL = 3.6;
  const house = new THREE.Mesh(new THREE.BoxGeometry(houseW, houseH, houseL), mats.craneCream);
  house.position.set(0, 0.45 + houseH * 0.5, 0.35);
  house.castShadow = true;
  slew.add(house);

  // Operator cab (angled forward-starboard side, matching reference photos)
  const cab = new THREE.Group();
  cab.position.set(houseW * 0.5 + 0.65, 1.55, -0.85);
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.85, 1.65), mats.craneCream);
  cabBody.castShadow = true;
  cab.add(cabBody);

  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 1.45), mats.cabGlass);
  cabGlass.position.set(0.02, 0.15, 0);
  cab.add(cabGlass);

  // Cab lower catwalk & rail
  const cabDeck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 2.1), mats.craneCream);
  cabDeck.position.set(0.1, -0.95, 0);
  cab.add(cabDeck);
  const cabRail = createHandrailSegment(2.0, 0.95, mats, 3);
  cabRail.rotation.y = Math.PI / 2;
  cabRail.position.set(1.0, -0.9, 0);
  cab.add(cabRail);
  slew.add(cab);

  // Rear winch platform + knee braces
  const winchDeckY = 3.35;
  const winchDeck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 3.4), mats.craneCream);
  winchDeck.position.set(0, winchDeckY, 2.35);
  winchDeck.castShadow = true;
  slew.add(winchDeck);

  for (const sx of [-1.45, 1.45]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 3.2), mats.craneCream);
    strut.position.set(sx, winchDeckY - 1.1, 2.0);
    strut.rotation.x = 0.65;
    slew.add(strut);
  }

  // Winch deck perimeter rails
  const rearRail = createHandrailSegment(3.7, 1.05, mats, 5);
  rearRail.position.set(0, winchDeckY + 0.09, 4.02);
  slew.add(rearRail);
  for (const sx of [-1.85, 1.85]) {
    const sideRail = createHandrailSegment(3.3, 1.05, mats, 4);
    sideRail.rotation.y = Math.PI / 2;
    sideRail.position.set(sx, winchDeckY + 0.09, 2.35);
    slew.add(sideRail);
  }

  // Main hoist drum + auxiliary drum
  const mainDrum = new THREE.Mesh(createWinchDrumGeometry(0.72, 1.6, 1.02), mats.darkSteel);
  mainDrum.position.set(0, winchDeckY + 1.15, 2.45);
  mainDrum.castShadow = true;
  slew.add(mainDrum);

  const wireCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 1.38, 24), mats.wireRope);
  wireCoil.rotation.z = Math.PI / 2;
  wireCoil.position.copy(mainDrum.position);
  slew.add(wireCoil);

  const auxDrum = new THREE.Mesh(createWinchDrumGeometry(0.42, 1.0, 0.65), mats.darkSteel);
  auxDrum.position.set(0, winchDeckY + 0.72, 0.95);
  slew.add(auxDrum);

  // SWL plate mounted on slew house side
  const swlPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), mats.swlPlate);
  swlPlate.position.set(-houseW * 0.5 - 0.02, 2.3, 0.2);
  swlPlate.rotation.y = -Math.PI / 2;
  slew.add(swlPlate);

  // ---------------------------------------------------------------------------
  // 3. MAIN BOOM ('mainBoom') — pivot at boom foot pin
  // ---------------------------------------------------------------------------
  const boomFootPos = new THREE.Vector3(0, 3.35, -1.25);
  const mainBoom = new THREE.Group();
  mainBoom.name = 'mainBoom';
  mainBoom.position.copy(boomFootPos);
  mainBoom.rotation.x = mainBoomPitch;
  slew.add(mainBoom);

  const boomGeom = createBoxBoomGeometry({
    length: mainBoomLength,
    rootW: 1.45,
    tipW: 0.92,
    rootH: 1.85,
    tipH: 1.05,
    wallT: 0.08,
  });
  const boomMesh = new THREE.Mesh(boomGeom, mats.craneCream);
  boomMesh.castShadow = true;
  boomMesh.receiveShadow = true;
  mainBoom.add(boomMesh);

  // Top walkway handrail along main boom
  const boomWalkRail = createHandrailSegment(mainBoomLength * 0.86, 0.95, mats, 10);
  boomWalkRail.rotation.y = Math.PI / 2;
  boomWalkRail.position.set(0, 1.45, -mainBoomLength * 0.45);
  mainBoom.add(boomWalkRail);

  // Yellow/black hazard band near boom tip
  const boomBand = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.15, 0.55), mats.hazardStripe);
  boomBand.position.set(0, 0, -mainBoomLength + 0.65);
  mainBoom.add(boomBand);

  // Boom tip sheave
  const tipSheave = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.24, 20), mats.darkSteel);
  tipSheave.rotation.z = Math.PI / 2;
  tipSheave.position.set(0, 0.15, -mainBoomLength);
  mainBoom.add(tipSheave);

  // Luffing hydraulic ram: cylinder pinned to a lug on the house front, rod pinned under the boom.
  // (Claude fix: the original rod ended inside the house.) aimLuffRam() keeps it joined when the boom moves.
  const luffAnchor = new THREE.Vector3(0, 1.0, -1.6);          // lug on the house front, slew coordinates
  const luffAttachLocal = new THREE.Vector3(0, -0.85, -5.5);   // pin under the main boom, boom coordinates (GUESS)
  const luffLen0 = 5.6;                                         // m, ram length in the parked pose (about)
  const luffGroup = new THREE.Group();
  luffGroup.name = 'luffRam';
  luffGroup.position.copy(luffAnchor);
  const luffCylLen = luffLen0 * 0.62, luffRodLen = luffLen0 * 0.62;
  const luffCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, luffCylLen, 14), mats.craneCream);
  luffCyl.position.y = luffCylLen * 0.5;
  const luffRod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, luffRodLen, 12), mats.chromeRod);
  luffGroup.add(luffCyl, luffRod);
  slew.add(luffGroup);
  const upY = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3();
  function aimLuffRam() {
    tmpV.copy(luffAttachLocal).applyQuaternion(mainBoom.quaternion).add(mainBoom.position).sub(luffAnchor);
    const len = tmpV.length();
    luffGroup.quaternion.setFromUnitVectors(upY, tmpV.normalize());
    luffRod.position.y = len - luffRodLen * 0.5;                 // the rod slides out of the cylinder
  }

  // ---------------------------------------------------------------------------
  // 4. KNUCKLE JIB ('jib') — pivot at knuckle pin on boom tip
  // ---------------------------------------------------------------------------
  const jib = new THREE.Group();
  jib.name = 'jib';
  jib.position.set(0, 0, -mainBoomLength);
  jib.rotation.x = jibFoldAngle;
  mainBoom.add(jib);

  const jibGeom = createBoxBoomGeometry({
    length: jibLength,
    rootW: 0.96,
    tipW: 0.62,
    rootH: 1.18,
    tipH: 0.68,
    wallT: 0.065,
  });
  const jibMesh = new THREE.Mesh(jibGeom, mats.craneCream);
  jibMesh.castShadow = true;
  jib.add(jibMesh);

  // Knuckle hydraulic ram (mounted along upper face of jib)
  const jibRam = createHydraulicRam(3.6, 0.18, 0.11, mats);
  jibRam.position.set(0, 0.72, -0.4);
  jibRam.rotation.x = 0.08;
  jib.add(jibRam);

  // ---------------------------------------------------------------------------
  // 5. HOOK BLOCK + WIRE + 'hookPoint' MARKER
  // ---------------------------------------------------------------------------
  // 'hookHang' sits at the jib tip sheave and is turned every frame so the block hangs straight down
  // (Claude fix: the original block was fixed to the jib, so with the jib folded the hook pointed up)
  const hookHang = new THREE.Group();
  hookHang.name = 'hookHang';
  hookHang.position.set(0, 0, -jibLength + 0.3);
  jib.add(hookHang);
  const hookBlock = new THREE.Group();
  hookBlock.name = 'hookBlock';
  hookBlock.position.set(0, -(hookDrop + 0.5), 0);
  hookHang.add(hookBlock);

  const cheekGeom = new THREE.BoxGeometry(0.55, 0.95, 0.14);
  const cheekL = new THREE.Mesh(cheekGeom, mats.craneCream);
  cheekL.position.x = -0.22;
  const cheekR = new THREE.Mesh(cheekGeom, mats.craneCream);
  cheekR.position.x = 0.22;
  hookBlock.add(cheekL, cheekR);

  const blockSheave = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 16), mats.darkSteel);
  blockSheave.rotation.z = Math.PI / 2;
  hookBlock.add(blockSheave);

  // Curved hook (Lathe-like arc via TubeGeometry)
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.45, 0),
    new THREE.Vector3(0, -0.82, 0.08),
    new THREE.Vector3(0, -1.08, -0.18),
    new THREE.Vector3(0, -0.92, -0.42),
    new THREE.Vector3(0, -0.74, -0.28),
  ]);
  const hookMesh = new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 18, 0.11, 10, false), mats.darkSteel);
  hookBlock.add(hookMesh);

  // Hoist wire drop from jib tip to hook block
  const hoistWire = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, hookDrop + 0.5, 8), mats.wireRope);
  hoistWire.position.set(0, (hookDrop + 0.5) * 0.5, 0);
  hookBlock.add(hoistWire);

  // Exact marker point at bottom of hook
  const hookPoint = new THREE.Object3D();
  hookPoint.name = 'hookPoint';
  hookPoint.position.set(0, -1.12, -0.18);
  hookBlock.add(hookPoint);

  // ---------------------------------------------------------------------------
  // 6. BOOM REST ('boomRest') — child group on deck supporting parked boom/jib
  // ---------------------------------------------------------------------------
  const boomRest = new THREE.Group();
  boomRest.name = 'boomRest';
  // Claude fix: find where the folded jib's underside really is (70 % along the jib) and stand the rest there.
  // Folded by about 146 deg, the jib's local +Y side faces down.
  crane.updateMatrixWorld(true);
  const jibH70 = 1.18 + (0.68 - 1.18) * 0.7;                  // jib depth at 70 % (from the jib sizes below)
  const restTop = jib.localToWorld(new THREE.Vector3(0, jibH70 * 0.5, -jibLength * 0.7));
  boomRest.position.set(restTop.x, 0, restTop.z);
  crane.add(boomRest);

  const restH = Math.max(1, restTop.y - 0.36);               // leg height so the saddle top meets the jib
  const legGeoms = [];
  for (const sx of [-0.62, 0.62]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, restH, 0.34), mats.craneCream);
    leg.position.set(sx, restH * 0.5, 0);
    leg.castShadow = true;
    boomRest.add(leg);

    const gusset = new THREE.BoxGeometry(0.14, 1.2, 0.7);
    gusset.translate(sx, 0.6, 0);
    legGeoms.push(prepForMerge(gusset));
  }
  const gussetMesh = new THREE.Mesh(mergeGeometries(legGeoms, false), mats.darkSteel);
  boomRest.add(gussetMesh);

  // Saddle cradle with hazard stripe
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 0.65), mats.hazardStripe);
  saddle.position.set(0, restH + 0.08, 0);
  boomRest.add(saddle);

  // Call every frame after changing slew / mainBoom / jib angles: keeps the ram joined and the hook hanging
  const qTmp = new THREE.Quaternion();
  crane.userData.update = () => {
    aimLuffRam();
    qTmp.copy(mainBoom.quaternion).multiply(jib.quaternion).invert();
    hookHang.quaternion.copy(qTmp);
  };
  crane.userData.update();

  return crane;
}