import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createShipMaterials } from './materials.js';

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
  const geom = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false });
  geom.translate(0, 0, -depth * 0.5);
  return geom;
}

function getOrCreateConsoleScreenMat(group) {
  let found = null;
  group.traverse((obj) => {
    if (!found && obj.isMesh && obj.material && obj.material.name === 'consoleScreen') {
      found = obj.material;
    }
  });
  if (found) return found;

  return new THREE.MeshStandardMaterial({
    name: 'consoleScreen',
    color: 0x164e63,
    emissive: 0x0e7490,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.1,
  });
}

/**
 * Window frames (with x = 0 kept clear on forward and aft faces), rain gutter,
 * bracketed sun visor, and pantograph wipers.
 */
function buildFramesVisorAndWipers(mats) {
  const g = new THREE.Group();
  g.name = 'bridgeExteriorFramesAndWipers';

  const deckY = 13.2;
  const zAft = -8.4;
  const zFwd = -29.4;
  const len = Math.abs(zAft - zFwd); // 21.0 m
  const zMid = (zAft + zFwd) * 0.5;
  const width = 15.0; // GUESS
  const winH = 1.72;
  const winY = deckY + 0.85 + winH * 0.5;
  const roofY = deckY + 3.1;

  const frameParts = [];
  const steelParts = [];

  // Forward & aft window perimeter frames (split left/right of x = 0 so centreline stays clear)
  const halfSpan = width * 0.43;
  const segW = halfSpan - 0.35; // leaves ~0.7 m clear corridor around x = 0
  for (const side of [-1, 1]) {
    const cx = side * (0.35 + segW * 0.5);

    const fwdFrame = makeFrameGeometry(segW, winH + 0.08, 0.045, 0.1, 0.05);
    fwdFrame.rotateX(0.16);
    fwdFrame.translate(cx, winY, zFwd - 0.18);
    frameParts.push(prepForMerge(fwdFrame));

    const aftFrame = makeFrameGeometry(segW, winH + 0.08, 0.045, 0.1, 0.05);
    aftFrame.translate(cx, winY, zAft + 0.05);
    frameParts.push(prepForMerge(aftFrame));
  }

  // Side window frames
  for (const side of [-1, 1]) {
    const sideFrame = makeFrameGeometry(len * 0.9, winH + 0.08, 0.045, 0.1, 0.05);
    sideFrame.rotateY(side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    sideFrame.translate(side * (width * 0.5 + 0.04), winY, zMid);
    frameParts.push(prepForMerge(sideFrame));
  }

  // Roof-edge rain gutter around perimeter
  const gutterY = roofY + 0.1;
  const gFwd = new THREE.BoxGeometry(width + 1.05, 0.09, 0.12);
  gFwd.translate(0, gutterY, zFwd - 1.14);
  const gAft = new THREE.BoxGeometry(width + 1.05, 0.09, 0.12);
  gAft.translate(0, gutterY, zAft + 0.34);
  steelParts.push(prepForMerge(gFwd), prepForMerge(gAft));
  for (const side of [-1, 1]) {
    const gSide = new THREE.BoxGeometry(0.12, 0.09, len + 1.5);
    gSide.translate(side * (width * 0.5 + 0.51), gutterY, zMid - 0.4);
    steelParts.push(prepForMerge(gSide));
  }

  // Sun visor with brackets over forward windows (no x = 0 obstruction)
  const visorOverhang = 0.85; // GUESS
  const visor = new THREE.BoxGeometry(width + 0.6, 0.08, visorOverhang);
  visor.rotateX(0.08);
  visor.translate(0, roofY - 0.04, zFwd - 0.65);
  frameParts.push(prepForMerge(visor));

  for (const bx of [-6.4, -3.6, -1.4, 1.4, 3.6, 6.4]) {
    const br = new THREE.BoxGeometry(0.06, 0.24, visorOverhang * 0.85);
    br.translate(bx, roofY - 0.16, zFwd - 0.55);
    steelParts.push(prepForMerge(br));
  }

  // Pantograph wipers on forward windows (arm + blade, InstancedMesh)
  const wiperXs = [-5.4, -3.8, -2.2, 2.2, 3.8, 5.4];
  const armGeom = new THREE.BoxGeometry(0.035, 0.88, 0.035);
  const bladeGeom = new THREE.BoxGeometry(0.62, 0.045, 0.04);
  const arms = new THREE.InstancedMesh(armGeom, mats.darkSteel, wiperXs.length);
  const blades = new THREE.InstancedMesh(bladeGeom, mats.rubber, wiperXs.length);
  const dummy = new THREE.Object3D();

  wiperXs.forEach((wx, i) => {
    dummy.position.set(wx, winY, zFwd - 0.25);
    dummy.rotation.set(0.16, 0, 0.12);
    dummy.updateMatrix();
    arms.setMatrixAt(i, dummy.matrix);

    dummy.position.set(wx, winY + 0.34, zFwd - 0.31);
    dummy.rotation.set(0.16, 0, 0);
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);
  });
  arms.instanceMatrix.needsUpdate = true;
  blades.instanceMatrix.needsUpdate = true;
  g.add(arms, blades);

  g.add(new THREE.Mesh(mergeGeometries(frameParts, false), mats.superstructureWhite));
  g.add(new THREE.Mesh(mergeGeometries(steelParts, false), mats.darkSteel));
  return g;
}

/**
 * Bridge wing details: wing doors, grating floors, cap rails, forward wing consoles
 * (joystick + screen), and searchlights. Preserves 'sidelightPort' / 'sidelightStbd'.
 */
function buildBridgeWingsAndFrontGear(group, mats, screenMat) {
  const g = new THREE.Group();
  g.name = 'bridgeWingsDetails';

  const deckY = 13.2;
  const width = 15.0; // GUESS
  const wingX = 9.3; // GUESS
  const zFwd = -29.4;
  const wingLen = 4.2;
  const wingZ = zFwd + 2.1;

  const steelParts = [];
  const whiteParts = [];
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'Port' : 'Stbd';

    // Grating floor & cap rail along solid wing bulwark
    const grating = new THREE.BoxGeometry(wingX - width * 0.5 + 0.5, 0.04, wingLen - 0.2);
    grating.translate(side * (width * 0.5 + 1.4), deckY + 0.09, wingZ);
    steelParts.push(prepForMerge(grating));

    const capRail = new THREE.BoxGeometry(0.18, 0.07, wingLen + 0.06);
    capRail.translate(side * wingX, deckY + 1.08, wingZ);
    whiteParts.push(prepForMerge(capRail));

    // Wing door into wheelhouse
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 2.02, 0.96),
      mats.superstructureWhite
    );
    door.position.set(side * (width * 0.5 + 0.04), deckY + 1.01, wingZ + 0.85);
    g.add(door);

    // Forward wing console (small console + joystick + screen)
    const conBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.86, 0.52), mats.darkSteel);
    conBase.position.set(side * (wingX - 0.65), deckY + 0.43, zFwd + 0.45);
    const conScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.24), screenMat);
    conScreen.position.set(side * (wingX - 0.65), deckY + 1.0, zFwd + 0.35);
    conScreen.rotation.y = Math.PI;
    const joy = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.18, 8), mats.safetyYellow);
    joy.position.set(side * (wingX - 0.45), deckY + 0.95, zFwd + 0.48);
    g.add(conBase, conScreen, joy);

    // Searchlight on outer wing corner
    const slGroup = new THREE.Group();
    slGroup.name = `searchlight${tag}`;
    slGroup.position.set(side * (wingX - 0.25), deckY + 1.12, zFwd + 0.25);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.38, 10), mats.darkSteel);
    ped.position.y = 0.19;
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.48, 14).rotateX(Math.PI / 2),
      mats.superstructureWhite
    );
    drum.position.set(0, 0.5, -0.08);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), lampMat);
    lens.position.set(0, 0.5, -0.325);
    lens.rotation.y = Math.PI;
    slGroup.add(ped, drum, lens);
    g.add(slGroup);
  }

  // Front vents & air-horn/whistle bracket on bridge front (not on roof)
  for (const sx of [-5.2, 5.2]) {
    const vent = new THREE.BoxGeometry(0.55, 0.42, 0.18);
    vent.translate(sx, deckY + 0.48, zFwd - 0.08);
    whiteParts.push(prepForMerge(vent));
  }

  const hornBracket = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.22), mats.darkSteel);
  hornBracket.position.set(0, deckY + 2.95, zFwd - 0.28);
  const hornBell = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.36, 12).rotateX(-Math.PI / 2),
    mats.safetyYellow
  );
  hornBell.position.set(0, deckY + 3.05, zFwd - 0.48);
  g.add(hornBracket, hornBell);

  g.add(new THREE.Mesh(mergeGeometries(steelParts, false), mats.darkSteel));
  g.add(new THREE.Mesh(mergeGeometries(whiteParts, false), mats.superstructureWhite));

  // Verify sidelight markers remain intact in parent group
  if (!group.getObjectByName('sidelightPort') || !group.getObjectByName('sidelightStbd')) {
    console.warn('[bridgeDetails] Expected sidelightPort/sidelightStbd in superstructure group');
  }

  return g;
}

/**
 * Adds Reply 6 exterior bridge details onto `superstructureGroup`.
 */
export function addBridgeDetails(superstructureGroup) {
  const mats = createShipMaterials();
  const screenMat = getOrCreateConsoleScreenMat(superstructureGroup);

  const details = new THREE.Group();
  details.name = 'bridgeDetails';

  details.add(buildFramesVisorAndWipers(mats));
  details.add(buildBridgeWingsAndFrontGear(superstructureGroup, mats, screenMat));

  superstructureGroup.add(details);
  return details;
}