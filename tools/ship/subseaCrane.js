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

function createLabelTexture(text, bgHex = '#f3efe6', fgHex = '#14171c') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 68px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 84);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  // Claude fix (20 Dec): the tilt was the wrong way round — the top plate sloped UP towards the
  // tip while the cheeks slope down, so it sank into the boom at the root and stood proud of it at
  // the tip (the "loose outer plate"). Root end is local +z here, so tilt by +topAngle.
  topGeom.rotateX(topAngle);
  topGeom.translate(0, (rootH + tipH) * 0.25, -length * 0.5);
  parts.push(prepForMerge(topGeom));

  const botGeom = new THREE.BoxGeometry(rootW, wallT, length);
  botGeom.rotateX(-topAngle);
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
  // Claude (20 Dec, Harsh): booms and pedestal about 15 % shorter, the crane looked too big
  // on the 80 m ship. House, cab and ladders keep their size (they are sized for people).
  pedestalHeight = 3.0, // GUESS (was 4.0, then 3.5)
  mainBoomLength = 12.5, // GUESS (was 17.0, then 14.5) — Harsh 20 Dec: smaller again
  jibLength = 8.5, // GUESS (was 12.0, then 10.0)
  slewAngle = 0,
  mainBoomPitch = 0.06, // Slight upward tilt to clear boom rest
  jibFoldAngle = -2.7, // Folded back underneath main boom (Claude: -2.55 put the jib tip below the deck)
  hookDrop = 0.3, // m of wire between jib tip and hook block (short: the hook is secured at sea) GUESS
} = {}) {
  const mats = createShipMaterials();
  const crane = new THREE.Group();
  crane.name = 'subseaCrane';

  // ---------------------------------------------------------------------------
  // 1. RED CYLINDRICAL PEDESTAL + PLATFORM + CAGED LADDER
  // ---------------------------------------------------------------------------
  const pedR = 1.35; // GUESS
  const pedParts = [];

  const baseFlange = new THREE.CylinderGeometry(pedR * 1.18, pedR * 1.24, 0.24, 32);
  baseFlange.translate(0, 0.12, 0);
  pedParts.push(prepForMerge(baseFlange));

  const pedCol = new THREE.CylinderGeometry(pedR * 0.96, pedR, pedestalHeight - 0.24, 32);
  pedCol.translate(0, 0.24 + (pedestalHeight - 0.24) * 0.5, 0);
  pedParts.push(prepForMerge(pedCol));

  const topFlange = new THREE.CylinderGeometry(pedR * 1.12, pedR * 1.04, 0.22, 32);
  topFlange.translate(0, pedestalHeight - 0.11, 0);
  pedParts.push(prepForMerge(topFlange));

  const pedestalMesh = new THREE.Mesh(mergeGeometries(pedParts, false), mats.pedestalRed);
  pedestalMesh.castShadow = true;
  pedestalMesh.receiveShadow = true;
  crane.add(pedestalMesh);

  // Red/yellow hazard bands at the pedestal base
  for (const yBand of [0.36, 0.62]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(pedR * 1.02, pedR * 1.03, 0.14, 32, 1, true),
      mats.safetyYellow
    );
    band.position.y = yBand;
    crane.add(band);
  }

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

  // Circular inspection platform around pedestal with grating & handrails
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
  const platform = new THREE.Mesh(platGeom, mats.darkSteel);
  platform.castShadow = true;
  crane.add(platform);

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

  // Caged access ladder from deck to platform + pedestal access door
  const ladderGroup = new THREE.Group();
  const ladderH = platY + 0.12;
  const rungCount = 11;
  const rungGeom = new THREE.CylinderGeometry(0.018, 0.018, 0.45, 6);
  rungGeom.rotateZ(Math.PI / 2);
  const rungs = new THREE.InstancedMesh(rungGeom, mats.darkSteel, rungCount);
  for (let i = 0; i < rungCount; i++) {
    dummy.position.set(0, 0.3 + i * ((ladderH - 0.4) / rungCount), 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    rungs.setMatrixAt(i, dummy.matrix);
  }
  rungs.instanceMatrix.needsUpdate = true;
  ladderGroup.add(rungs);
  for (const sx of [-0.22, 0.22]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, ladderH, 6), mats.darkSteel);
    st.position.set(sx, ladderH * 0.5, 0.08);
    ladderGroup.add(st);
  }
  // Safety cage hoops
  const hoopParts = [];
  for (let h = 1.2; h <= ladderH - 0.2; h += 0.55) {
    const hoop = new THREE.TorusGeometry(0.32, 0.018, 6, 14, Math.PI);
    hoop.translate(0, h, 0.08);
    hoopParts.push(prepForMerge(hoop));
  }
  ladderGroup.add(new THREE.Mesh(mergeGeometries(hoopParts, false), mats.darkSteel));
  ladderGroup.position.set(0, 0, pedR + 0.12);
  crane.add(ladderGroup);

  const pedDoor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.55, 0.1), mats.darkSteel);
  pedDoor.position.set(pedR + 0.02, 1.15, 0);
  pedDoor.rotation.y = Math.PI / 2;
  crane.add(pedDoor);

  // ---------------------------------------------------------------------------
  // 2. SLEWING HOUSE ('slew') + REAR WINCH CASING + CAB
  // ---------------------------------------------------------------------------
  const slew = new THREE.Group();
  slew.name = 'slew';
  slew.position.set(0, pedestalHeight, 0);
  slew.rotation.y = slewAngle;
  crane.add(slew);

  // Slew ring + gear rim + bolted ring (InstancedMesh)
  const slewRing = new THREE.Mesh(
    new THREE.CylinderGeometry(pedR * 1.14, pedR * 1.14, 0.45, 32),
    mats.darkSteel
  );
  slewRing.position.y = 0.225;
  slew.add(slewRing);

  const slewBolts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.07, 6),
    mats.craneCream,
    32
  );
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * pedR * 1.15, 0.47, Math.sin(a) * pedR * 1.15);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    slewBolts.setMatrixAt(i, dummy.matrix);
  }
  slewBolts.instanceMatrix.needsUpdate = true;
  slew.add(slewBolts);

  // Machinery housing + roof hatches + anti-collision light
  const houseW = 2.7;
  const houseH = 2.5;
  const houseL = 3.6;
  const house = new THREE.Mesh(new THREE.BoxGeometry(houseW, houseH, houseL), mats.craneCream);
  house.position.set(0, 0.45 + houseH * 0.5, 0.35);
  house.castShadow = true;
  slew.add(house);

  const roofHatch = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.95), mats.darkSteel);
  roofHatch.position.set(-0.6, 0.45 + houseH + 0.07, 0.25);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2d20,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.26, 12), beaconMat);
  beacon.position.set(0.65, 0.45 + houseH + 0.13, 0.45);
  slew.add(roofHatch, beacon);

  // Operator cab (framed windows, wipers, door, sunshade, operator seat + joystick armrests)
  const cab = new THREE.Group();
  cab.position.set(houseW * 0.5 + 0.65, 1.55, -0.85);
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.85, 1.65), mats.craneCream);
  cabBody.castShadow = true;
  cab.add(cabBody);

  const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 1.45), mats.cabGlass);
  cabGlass.position.set(0.02, 0.15, 0);
  cab.add(cabGlass);

  const sunshade = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.07, 0.52), mats.darkSteel);
  sunshade.position.set(0.04, 0.82, -0.82);
  cab.add(sunshade);

  const cabWiper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.04), mats.darkSteel);
  cabWiper.position.set(0.04, 0.14, -0.85);
  cabWiper.rotation.z = 0.18;
  cab.add(cabWiper);

  // Operator seat & joystick armrests visible inside cab
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.52, 0.5), mats.rubber);
  seat.position.set(0.02, -0.15, 0.1);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.34), mats.darkSteel);
  armL.position.set(-0.26, 0.08, -0.04);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.34), mats.darkSteel);
  armR.position.set(0.3, 0.08, -0.04);
  cab.add(seat, armL, armR);

  const cabDoor = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.45, 0.72), mats.darkSteel);
  cabDoor.position.set(-0.74, -0.12, 0.25);
  cab.add(cabDoor);

  const cabDeck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 2.1), mats.craneCream);
  cabDeck.position.set(0.1, -0.95, 0);
  cab.add(cabDeck);
  const cabRail = createHandrailSegment(2.0, 0.95, mats, 3);
  cabRail.rotation.y = Math.PI / 2;
  cabRail.position.set(1.0, -0.9, 0);
  cab.add(cabRail);
  slew.add(cab);

  // Rear winch casing (moved off the top of the crane house, with louvred vents, door & rail)
  const winchDeckY = 2.75; // GUESS lower rear deck behind the house
  const winchCasing = new THREE.Group();
  winchCasing.name = 'rearWinchCasing';
  winchCasing.position.set(0, winchDeckY, 3.05);

  const casingBody = new THREE.Mesh(new THREE.BoxGeometry(3.75, 2.35, 2.75), mats.craneCream);
  casingBody.position.set(0, 1.18, 0);
  casingBody.castShadow = true;
  winchCasing.add(casingBody);

  // Louvred vents & access door on rear casing
  for (const sx of [-1.25, 1.25]) {
    const louvre = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 0.12), mats.darkSteel);
    louvre.position.set(sx, 1.45, 1.38);
    winchCasing.add(louvre);
  }
  const casingDoor = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.65, 0.12), mats.darkSteel);
  casingDoor.position.set(0, 0.88, 1.38);
  winchCasing.add(casingDoor);

  const casingRail = createHandrailSegment(3.65, 1.0, mats, 5);
  casingRail.position.set(0, 2.36, 1.32);
  winchCasing.add(casingRail);
  slew.add(winchCasing);

  // Claude fix: the knee braces stood outside the house sides (x ±1.45, house is ±1.35) and
  // their lower ends hung in the air behind the house. Now each brace runs from the house rear
  // wall (z 2.15, y 1.0) up to the underside of the casing's overhang (z 4.2).
  for (const sx of [-1.15, 1.15]) {
    const a = new THREE.Vector3(sx, 1.0, 2.15);
    const b = new THREE.Vector3(sx, winchDeckY, 4.2);
    const d = new THREE.Vector3().subVectors(b, a);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, d.length(), 0.16), mats.craneCream);
    strut.position.addVectors(a, b).multiplyScalar(0.5);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    slew.add(strut);
  }

  // Main hoist drum (wire follows mainDrum.position automatically) + fleeting/spooling guide
  const mainDrum = new THREE.Mesh(createWinchDrumGeometry(0.72, 1.6, 1.02), mats.darkSteel);
  // Claude fix: z 2.45 left the drum half outside the casing's front face (casing z 1.68..4.43);
  // at 2.75 it is fully inside and the wire leaves through the casing front.
  mainDrum.position.set(0, winchDeckY + 1.15, 2.75);
  mainDrum.castShadow = true;
  slew.add(mainDrum);

  const wireCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 1.38, 24), mats.wireRope);
  wireCoil.rotation.z = Math.PI / 2;
  wireCoil.position.copy(mainDrum.position);
  slew.add(wireCoil);

  const spoolGuide = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.24), mats.safetyYellow);
  spoolGuide.position.set(0, winchDeckY + 1.78, 1.85);
  slew.add(spoolGuide);

  const auxDrum = new THREE.Mesh(createWinchDrumGeometry(0.42, 1.0, 0.65), mats.darkSteel);
  auxDrum.position.set(1.32, winchDeckY + 0.72, 3.6); // Claude fix: was outside the casing, on the house roof
  slew.add(auxDrum);

  // "AEMA" & SWL plates on slewing house
  const aemaTex = createLabelTexture('AEMA', '#f2f4f7', '#b8291e');
  const aemaPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.42),
    new THREE.MeshStandardMaterial({ map: aemaTex, roughness: 0.4 })
  );
  aemaPlate.position.set(houseW * 0.5 + 0.02, 2.35, 0.55);
  aemaPlate.rotation.y = Math.PI / 2;
  slew.add(aemaPlate);

  const swlPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.52), mats.swlPlate);
  swlPlate.position.set(-houseW * 0.5 - 0.02, 2.3, 0.2);
  swlPlate.rotation.y = -Math.PI / 2;
  slew.add(swlPlate);

  // ---------------------------------------------------------------------------
  // 3. MAIN BOOM ('mainBoom') — seams, lugs, hose bundles, walkway, floodlights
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

  // Plate seams & lifting lugs along main boom
  const boomDetailParts = [];
  const clampParts = [];
  // Claude fix (20 Dec): the seam bands were a fixed 1.55 m tall although the boom tapers from
  // 1.85 m to 1.05 m, so towards the tip they stuck out above and below the boom like loose
  // plates, and the lugs floated above the top flange. Both now follow the boom's taper.
  const boomH = (z) => 1.85 + (1.05 - 1.85) * (-z / mainBoomLength);     // outer depth at z
  for (let z = -2.4; z > -mainBoomLength + 1.0; z -= 2.4) {
    const seam = new THREE.BoxGeometry(1.45 + 0.05, boomH(z) + 0.06, 0.05);
    seam.translate(0, 0, z);
    boomDetailParts.push(prepForMerge(seam));
  }
  for (const zLug of [-3.5, -mainBoomLength * 0.72]) {
    for (const sx of [-0.5, 0.5]) {
      const lug = new THREE.BoxGeometry(0.1, 0.36, 0.32);
      lug.translate(sx, boomH(zLug) * 0.5 + 0.18, zLug);
      boomDetailParts.push(prepForMerge(lug));
    }
  }
  // Hydraulic hose bundle + clamps every ~1 m
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, -0.35, -0.4),
    new THREE.Vector3(-0.62, -0.25, -mainBoomLength * 0.5),
    new THREE.Vector3(-0.5, -0.15, -mainBoomLength + 0.5),
  ]);
  const hoseBundle = new THREE.Mesh(
    new THREE.TubeGeometry(hoseCurve, 28, 0.075, 8, false),
    mats.rubber
  );
  mainBoom.add(hoseBundle);
  for (let z = -1.2; z > -mainBoomLength + 0.8; z -= 1.05) {
    const cl = new THREE.BoxGeometry(0.24, 0.24, 0.07);
    cl.translate(-0.62, -0.25, z);
    clampParts.push(prepForMerge(cl));
  }
  mainBoom.add(new THREE.Mesh(mergeGeometries(boomDetailParts, false), mats.darkSteel));
  mainBoom.add(new THREE.Mesh(mergeGeometries(clampParts, false), mats.safetyYellow));

  // Top walkway along the main boom (Claude fix): grating on the top flange and handrails on both
  // edges that FOLLOW the sloping top (the old rail was level at y 1.45 and floated 0.5 m above
  // the boom near the tip).
  {
    const z0 = -0.6, z1 = -mainBoomLength + 1.2;
    const topY = (z) => boomH(z) * 0.5 + 0.04;
    const parts = [];
    const n = 9;
    for (const sx of [-0.62, 0.62]) {
      for (let i = 0; i <= n; i++) {
        const z = z0 + (z1 - z0) * (i / n);
        const post = new THREE.CylinderGeometry(0.022, 0.022, 0.95, 6);
        post.translate(sx, topY(z) + 0.475, z);
        parts.push(prepForMerge(post));
      }
      for (const h of [0.5, 0.95]) {
        const a = new THREE.Vector3(sx, topY(z0) + h, z0), b = new THREE.Vector3(sx, topY(z1) + h, z1);
        const d = new THREE.Vector3().subVectors(b, a);
        const rail = new THREE.CylinderGeometry(0.025, 0.025, d.length(), 6);
        rail.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
        const m = a.clone().add(b).multiplyScalar(0.5);
        rail.translate(m.x, m.y, m.z);
        parts.push(prepForMerge(rail));
      }
    }
    mainBoom.add(new THREE.Mesh(mergeGeometries(parts, false), mats.craneCream));
    // grating strip on the top flange (follows the slope)
    const len = Math.hypot(z1 - z0, topY(z1) - topY(z0));
    const grating = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, len), mats.darkSteel);
    grating.position.set(0, (topY(z0) + topY(z1)) / 2 + 0.005, (z0 + z1) / 2);
    grating.rotation.x = Math.atan2(topY(z0) - topY(z1), z0 - z1) * -1;
    mainBoom.add(grating);
  }

  // 2 floodlights under main boom
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd166,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  for (const zFl of [-5.2, -10.4]) {
    const fl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.28), lampMat);
    fl.position.set(0, -0.78, zFl);
    mainBoom.add(fl);
  }

  // Yellow/black hazard band near boom tip
  const boomBand = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.15, 0.55), mats.hazardStripe);
  boomBand.position.set(0, 0, -mainBoomLength + 0.65);
  mainBoom.add(boomBand);

  // Boom tip sheave
  const tipSheave = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.24, 20), mats.darkSteel);
  tipSheave.rotation.z = Math.PI / 2;
  tipSheave.position.set(0, 0.15, -mainBoomLength);
  mainBoom.add(tipSheave);

  // Luffing hydraulic ram (kept as-is, re-aimed in update())
  const luffAnchor = new THREE.Vector3(0, 1.0, -1.6);
  const luffAttachLocal = new THREE.Vector3(0, -0.85, -5.5); // GUESS
  const luffLen0 = 5.6;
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
    luffRod.position.y = len - luffRodLen * 0.5;
  }

  // ---------------------------------------------------------------------------
  // 4. KNUCKLE JIB ('jib') + CAMERA & LAMP AT TIP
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

  const jibRam = createHydraulicRam(3.6, 0.18, 0.11, mats);
  jibRam.position.set(0, 0.72, -0.4);
  jibRam.rotation.x = 0.08;
  jib.add(jibRam);

  const tipCam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.34), mats.darkSteel);
  tipCam.position.set(-0.36, 0.28, -jibLength + 0.35);
  const tipLamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.14), lampMat);
  tipLamp.position.set(0.36, 0.28, -jibLength + 0.35);
  jib.add(tipCam, tipLamp);

  // ---------------------------------------------------------------------------
  // 5. HOOK BLOCK + SWIVEL + SAFETY LATCH + 'hookPoint' MARKER
  // ---------------------------------------------------------------------------
  const hookHang = new THREE.Group();
  hookHang.name = 'hookHang';
  hookHang.position.set(0, 0, -jibLength + 0.3);
  jib.add(hookHang);
  const hookBlock = new THREE.Group();
  hookBlock.name = 'hookBlock';
  hookBlock.position.set(0, -(hookDrop + 0.5), 0);
  hookHang.add(hookBlock);

  // Yellow/black striped sheave block cheeks + swivel eye
  const cheekGeom = new THREE.BoxGeometry(0.58, 0.86, 0.16);
  const cheekL = new THREE.Mesh(cheekGeom, mats.hazardStripe);
  cheekL.position.x = -0.22;
  const cheekR = new THREE.Mesh(cheekGeom, mats.hazardStripe);
  cheekR.position.x = 0.22;
  const swivel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.22, 12), mats.darkSteel);
  swivel.position.y = 0.52;
  hookBlock.add(cheekL, cheekR, swivel);

  const blockSheave = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 16), mats.darkSteel);
  blockSheave.rotation.z = Math.PI / 2;
  hookBlock.add(blockSheave);

  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.45, 0),
    new THREE.Vector3(0, -0.82, 0.08),
    new THREE.Vector3(0, -1.08, -0.18),
    new THREE.Vector3(0, -0.92, -0.42),
    new THREE.Vector3(0, -0.74, -0.28),
  ]);
  const hookMesh = new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 18, 0.11, 10, false), mats.darkSteel);
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.04), mats.safetyYellow);
  latch.position.set(0, -0.78, -0.12);
  latch.rotation.x = 0.52;
  hookBlock.add(hookMesh, latch);

  const hookPoint = new THREE.Object3D();
  hookPoint.name = 'hookPoint';
  hookPoint.position.set(0, -1.12, -0.18);
  hookBlock.add(hookPoint);

  // ---------------------------------------------------------------------------
  // 6. BOOM REST ('boomRest') — A-frame post + rubber saddle + lashing
  // ---------------------------------------------------------------------------
  const boomRest = new THREE.Group();
  boomRest.name = 'boomRest';
  crane.updateMatrixWorld(true);
  const jibH70 = 1.18 + (0.68 - 1.18) * 0.7;
  const restTop = jib.localToWorld(new THREE.Vector3(0, jibH70 * 0.5, -jibLength * 0.7));
  boomRest.position.set(restTop.x, 0, restTop.z);
  crane.add(boomRest);

  const restH = Math.max(1, restTop.y - 0.36);
  const legGeoms = [];
  for (const sx of [-0.62, 0.62]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, restH, 0.34), mats.craneCream);
    leg.position.set(sx, restH * 0.5, 0);
    leg.castShadow = true;
    boomRest.add(leg);

    const aBrace = new THREE.BoxGeometry(0.14, restH * 0.75, 0.14);
    aBrace.rotateZ(sx > 0 ? 0.24 : -0.24);
    aBrace.translate(sx * 0.65, restH * 0.42, 0.32);
    legGeoms.push(prepForMerge(aBrace));

    const gusset = new THREE.BoxGeometry(0.14, 1.2, 0.7);
    gusset.translate(sx, 0.6, 0);
    legGeoms.push(prepForMerge(gusset));
  }
  const gussetMesh = new THREE.Mesh(mergeGeometries(legGeoms, false), mats.darkSteel);
  boomRest.add(gussetMesh);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.28, 0.68), mats.hazardStripe);
  saddle.position.set(0, restH + 0.08, 0);
  const rubberPad = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 0.72), mats.rubber);
  rubberPad.position.set(0, restH + 0.24, 0);
  const lashing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 8, 20), mats.safetyYellow);
  lashing.rotation.y = Math.PI / 2;
  lashing.position.set(0, restH + 0.55, 0);
  boomRest.add(saddle, rubberPad, lashing);

  // ---------------------------------------------------------------------------
  // 7. RUNNING WIRE (preserved — follows mainDrum.position automatically)
  // ---------------------------------------------------------------------------
  const WIRE_X = 0.3;
  const WIRE_R = 0.03; // GUESS
  const sheaveGeo = new THREE.CylinderGeometry(1, 1, 0.16, 18);
  sheaveGeo.rotateZ(Math.PI / 2);
  function addSheave(parent, x, y, z, r) {
    const m = new THREE.Mesh(sheaveGeo, mats.darkSteel);
    m.scale.set(1, r, r);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  addSheave(mainBoom, WIRE_X, 1.25, -0.7, 0.3);
  const heelBracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.5), mats.craneCream);
  heelBracket.position.set(WIRE_X - 0.13, 1.03, -0.7);
  mainBoom.add(heelBracket);
  addSheave(mainBoom, WIRE_X, 0.15, -mainBoomLength, 0.55);
  addSheave(jib, WIRE_X, 0, -jibLength + 0.3, 0.3);

  const wireGeo = new THREE.CylinderGeometry(WIRE_R, WIRE_R, 1, 6);
  const wireMeshes = [];
  function wirePiece() {
    const m = new THREE.Mesh(wireGeo, mats.wireRope);
    slew.add(m);
    wireMeshes.push(m);
    return m;
  }
  const wireRun = [wirePiece(), wirePiece(), wirePiece(), wirePiece(), wirePiece()];
  const fallA = wirePiece();
  const fallB = wirePiece();
  const segDir = new THREE.Vector3(), segMid = new THREE.Vector3();
  function stretch(mesh, a, b) {
    segDir.subVectors(b, a);
    const len = Math.max(0.01, segDir.length());
    segMid.addVectors(a, b).multiplyScalar(0.5);
    mesh.position.copy(segMid);
    mesh.quaternion.setFromUnitVectors(upY, segDir.divideScalar(len));
    mesh.scale.set(1, len, 1);
  }
  const drumTopSlew = mainDrum.position.clone().add(new THREE.Vector3(WIRE_X, 0.75, 0));
  const pHeel = new THREE.Vector3(WIRE_X, 1.25 + 0.3, -0.7);
  const pBoomTipTop = new THREE.Vector3(WIRE_X, 0.15 + 0.55, -mainBoomLength);
  const pBoomTipFront = new THREE.Vector3(WIRE_X, 0.15, -mainBoomLength - 0.55);
  const jibRootH = 1.18, jibTipH = 0.68;
  const pJibRoot = new THREE.Vector3(WIRE_X, jibRootH * 0.5 + 0.12, -0.9);
  const pJibTip = new THREE.Vector3(WIRE_X, 0.3, -jibLength + 0.3);
  const pFallTopA = new THREE.Vector3(WIRE_X - 0.08, 0, -jibLength + 0.3);
  const pFallTopB = new THREE.Vector3(-0.1, 0, -jibLength + 0.3);
  const pBlockA = new THREE.Vector3(0.11, 0.36, 0);
  const pBlockB = new THREE.Vector3(-0.11, 0.36, 0);
  const ptmp = [];
  for (let i = 0; i < 8; i++) ptmp.push(new THREE.Vector3());
  const toSlewFromBoom = (v, out) => out.copy(v).applyMatrix4(mainBoom.matrix);
  const toSlewFromJib = (v, out) => out.copy(v).applyMatrix4(jib.matrix).applyMatrix4(mainBoom.matrix);
  const toSlewFromBlock = (v, out) => out.copy(v)
    .applyMatrix4(hookBlock.matrix).applyMatrix4(hookHang.matrix)
    .applyMatrix4(jib.matrix).applyMatrix4(mainBoom.matrix);
  function updateWire() {
    mainBoom.updateMatrix(); jib.updateMatrix(); hookHang.updateMatrix(); hookBlock.updateMatrix();
    const [a, b, c, d, e, f, g, h] = ptmp;
    toSlewFromBoom(pHeel, a);
    toSlewFromBoom(pBoomTipTop, b);
    toSlewFromBoom(pBoomTipFront, c);
    toSlewFromJib(pJibRoot, d);
    toSlewFromJib(pJibTip, e);
    stretch(wireRun[0], drumTopSlew, a);
    stretch(wireRun[1], a, b);
    stretch(wireRun[2], b, c);
    stretch(wireRun[3], c, d);
    stretch(wireRun[4], d, e);
    toSlewFromJib(pFallTopA, f); toSlewFromBlock(pBlockA, g);
    stretch(fallA, f, g);
    toSlewFromJib(pFallTopB, f); toSlewFromBlock(pBlockB, h);
    stretch(fallB, f, h);
  }

  const qTmp = new THREE.Quaternion();
  crane.userData.update = () => {
    aimLuffRam();
    qTmp.copy(mainBoom.quaternion).multiply(jib.quaternion).invert();
    hookHang.quaternion.copy(qTmp);
    updateWire();
  };
  crane.userData.update();

  return crane;
}