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
  const halfSpan = width * 0.49; // Claude: frames reach the new corner posts (was 0.43)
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
    const sideFrame = makeFrameGeometry(len - 0.4, winH + 0.08, 0.045, 0.1, 0.05); // Claude: full length (was 0.9 x len)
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

    const grating = new THREE.BoxGeometry(wingX - width * 0.5 + 0.5, 0.04, wingLen - 0.2);
    grating.translate(side * (width * 0.5 + 1.4), deckY + 0.09, wingZ);
    steelParts.push(prepForMerge(grating));

    const capRail = new THREE.BoxGeometry(0.18, 0.07, wingLen + 0.06);
    capRail.translate(side * wingX, deckY + 1.08, wingZ);
    whiteParts.push(prepForMerge(capRail));

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 2.02, 0.96),
      mats.superstructureWhite
    );
    door.position.set(side * (width * 0.5 + 0.04), deckY + 1.01, wingZ + 0.85);
    // Claude (20 Dec): wings are enclosed now — no door between wheelhouse and wing
    // g.add(door);

    const conBase = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.86, 0.52), mats.darkSteel);
    conBase.position.set(side * (wingX - 0.65), deckY + 0.43, zFwd + 0.45);
    const conScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.24), screenMat);
    conScreen.position.set(side * (wingX - 0.65), deckY + 1.0, zFwd + 0.35);
    conScreen.rotation.y = Math.PI;
    const joy = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.18, 8), mats.safetyYellow);
    joy.position.set(side * (wingX - 0.45), deckY + 0.95, zFwd + 0.48);
    g.add(conBase, conScreen, joy);

    const slGroup = new THREE.Group();
    slGroup.name = `searchlight${tag}`;
    // Claude (20 Dec): moved from the (now enclosed) wing floor onto the wing ROOF, front corner
    slGroup.position.set(side * (wingX - 0.45), deckY + 3.1 + 0.24, zFwd + 0.25);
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

  if (!group.getObjectByName('sidelightPort') || !group.getObjectByName('sidelightStbd')) {
    console.warn('[bridgeDetails] Expected sidelightPort/sidelightStbd in superstructure group');
  }

  return g;
}

/**
 * Reply 7: Interior bridge details with camera sightlines preserved:
 * - Nothing > y 13.87 within 1.2 m forward of bridgeEye (0, 14.95, -27.4)
 * - Nothing > y 13.87 between aftDpEye (0, 15.3, -9.8) and aft windows
 * - Screens avoid blocking x = 0 centreline.
 */
function buildBridgeInteriorDetails(mats, screenMat) {
  const g = new THREE.Group();
  g.name = 'bridgeInteriorDetails';

  const deckY = 13.2;
  const sillY = 13.87;
  const roofY = 16.3;
  const zAft = -8.4;
  const zFwd = -29.4;
  const zMid = (zAft + zFwd) * 0.5;
  const width = 15.0; // GUESS
  const len = Math.abs(zAft - zFwd);

  const steelParts = [];
  const creamParts = [];
  const rubberParts = [];
  const buttonMatrices = [];
  const dummy = new THREE.Object3D();

  // Floor dark rubber mat
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width - 1.2, 0.02, len - 1.8),
    mats.rubber
  );
  matMesh.position.set(0, deckY + 0.01, zMid);
  g.add(matMesh);

  // Forward conning console (sloped top below sillY, split around x = 0 for clear bridgeEye view)
  for (const side of [-1, 1]) {
    const segW = 2.6;
    const cx = side * 2.15;
    const cz = zFwd + 0.85;

    const desk = new THREE.BoxGeometry(segW, 0.62, 0.75);
    desk.translate(cx, deckY + 0.31, cz);
    steelParts.push(prepForMerge(desk));

    const sloped = new THREE.BoxGeometry(segW + 0.08, 0.08, 0.84);
    sloped.rotateX(0.18);
    sloped.translate(cx, sillY - 0.05, cz);
    creamParts.push(prepForMerge(sloped));

    // 3 screens per wing side of console (clear of x = 0)
    for (const dx of [-0.85, 0, 0.85]) {
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.05), mats.darkSteel);
      bezel.position.set(cx + dx, sillY + 0.16, cz + 0.18);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.3), screenMat);
      scr.position.set(cx + dx, sillY + 0.16, cz + 0.21);
      scr.rotation.y = Math.PI;
      g.add(bezel, scr);
    }

    // Engine/thruster levers & handset
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.26, 8), mats.safetyYellow);
    lever.position.set(cx + side * 0.6, sillY + 0.08, cz + 0.02);
    g.add(lever);

    // Instanced buttons/knobs
    for (let b = 0; b < 10; b++) {
      dummy.position.set(cx - 0.9 + b * 0.2, sillY - 0.01, cz - 0.12);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      buttonMatrices.push(dummy.matrix.clone());
    }

    // Helm chairs with armrests (offset off x = 0)
    const chairX = side * 1.35;
    const chairZ = zFwd + 2.25;
    const seat = new THREE.BoxGeometry(0.56, 0.1, 0.52);
    seat.translate(chairX, deckY + 0.56, chairZ);
    rubberParts.push(prepForMerge(seat));
    for (const armDx of [-0.28, 0.28]) {
      const arm = new THREE.BoxGeometry(0.06, 0.05, 0.42);
      arm.translate(chairX + armDx, deckY + 0.78, chairZ);
      steelParts.push(prepForMerge(arm));
    }
  }

  // Low steering stand / tiller strictly below sillY (y <= 13.78)
  const helmPed = new THREE.BoxGeometry(0.42, 0.52, 0.42);
  helmPed.translate(0, deckY + 0.26, zFwd + 1.05);
  steelParts.push(prepForMerge(helmPed));
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 16), mats.darkSteel);
  wheel.rotation.x = Math.PI * 0.35;
  wheel.position.set(0, deckY + 0.56, zFwd + 1.05);
  g.add(wheel);

  // Aft DP station along aft windows (screens facing forward, clear of x = 0 line of sight)
  const aftConsoleZ = zAft - 0.75;
  const aftDesk = new THREE.BoxGeometry(7.2, 0.62, 0.72);
  aftDesk.translate(0, deckY + 0.31, aftConsoleZ);
  steelParts.push(prepForMerge(aftDesk));

  for (const sx of [-2.4, -1.15, 1.15, 2.4]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.05), mats.darkSteel);
    bezel.position.set(sx, sillY + 0.14, aftConsoleZ - 0.18);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.3), screenMat);
    scr.position.set(sx, sillY + 0.14, aftConsoleZ - 0.21);
    g.add(bezel, scr);
  }

  // Joystick with base, keyboard & trackball, alarm lamps
  const joyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.12, 12), mats.darkSteel);
  joyBase.position.set(0.95, sillY - 0.02, aftConsoleZ - 0.05);
  const joyKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), mats.safetyYellow);
  joyKnob.position.set(0.95, sillY + 0.14, aftConsoleZ - 0.05);
  g.add(joyBase, joyKnob);

  const kb = new THREE.BoxGeometry(0.48, 0.03, 0.18);
  kb.translate(-0.95, sillY + 0.01, aftConsoleZ - 0.05);
  rubberParts.push(prepForMerge(kb));

  const alarmMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xd97706,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });
  for (let i = 0; i < 6; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), alarmMat);
    lamp.position.set(-2.8 + i * 0.22, sillY + 0.04, aftConsoleZ + 0.22);
    g.add(lamp);
  }

  // Overhead console strip above forward windows (instruments + clock)
  const ohBar = new THREE.BoxGeometry(5.6, 0.16, 0.55);
  ohBar.translate(0, roofY - 0.12, zFwd + 1.15);
  creamParts.push(prepForMerge(ohBar));
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16).rotateX(Math.PI / 2), mats.superstructureWhite);
  clock.position.set(0, roofY - 0.24, zFwd + 1.42);
  g.add(clock);

  // Chart table with drawers & lamp, radar stand, sofa, coffee table, stair door
  const chartTable = new THREE.BoxGeometry(2.1, 0.86, 1.05);
  chartTable.translate(-5.4, deckY + 0.43, -15.5);
  creamParts.push(prepForMerge(chartTable));

  const radarStand = new THREE.BoxGeometry(0.75, 1.05, 0.75);
  radarStand.translate(5.2, deckY + 0.525, -16.2);
  steelParts.push(prepForMerge(radarStand));
  const radarScr = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.42), screenMat);
  radarScr.position.set(5.2, deckY + 1.12, -15.81);
  radarScr.rotation.y = Math.PI;
  g.add(radarScr);

  const sofa = new THREE.BoxGeometry(2.6, 0.65, 0.78);
  sofa.translate(-5.6, deckY + 0.325, -21.0);
  rubberParts.push(prepForMerge(sofa));
  const coffeeTable = new THREE.BoxGeometry(1.3, 0.44, 0.72);
  coffeeTable.translate(-4.3, deckY + 0.22, -21.0);
  creamParts.push(prepForMerge(coffeeTable));

  const stairDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.02, 0.12), mats.superstructureWhite);
  stairDoor.position.set(4.8, deckY + 1.01, zAft - 0.16);
  g.add(stairDoor);

  // Ceiling panels & recessed lights (InstancedMesh)
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.6,
    roughness: 0.25,
  });
  const lightPositions = [];
  for (let z = -11.5; z >= -26.5; z -= 3.75) {
    for (const x of [-3.6, 0, 3.6]) {
      lightPositions.push([x, roofY - 0.02, z]);
    }
  }
  const ceilLights = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.75, 0.04, 0.35),
    lightMat,
    lightPositions.length
  );
  lightPositions.forEach(([x, y, z], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    ceilLights.setMatrixAt(i, dummy.matrix);
  });
  ceilLights.instanceMatrix.needsUpdate = true;
  g.add(ceilLights);

  // Instanced buttons
  if (buttonMatrices.length > 0) {
    const btns = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.035, 8),
      mats.safetyYellow,
      buttonMatrices.length
    );
    buttonMatrices.forEach((m, i) => btns.setMatrixAt(i, m));
    btns.instanceMatrix.needsUpdate = true;
    g.add(btns);
  }

  g.add(new THREE.Mesh(mergeGeometries(steelParts, false), mats.darkSteel));
  g.add(new THREE.Mesh(mergeGeometries(creamParts, false), mats.craneCream));
  g.add(new THREE.Mesh(mergeGeometries(rubberParts, false), mats.rubber));
  return g;
}

/**
 * Adds Reply 6 exterior and Reply 7 interior bridge details onto `superstructureGroup`.
 */
export function addBridgeDetails(superstructureGroup) {
  const mats = createShipMaterials();
  const screenMat = getOrCreateConsoleScreenMat(superstructureGroup);

  const details = new THREE.Group();
  details.name = 'bridgeDetails';

  details.add(buildFramesVisorAndWipers(mats));
  details.add(buildBridgeWingsAndFrontGear(superstructureGroup, mats, screenMat));
  details.add(buildBridgeInteriorDetails(mats, screenMat));

  superstructureGroup.add(details);
  return details;
}