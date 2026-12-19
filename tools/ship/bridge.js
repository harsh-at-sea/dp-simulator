import * as THREE from 'three';
import { createShipMaterials } from './materials.js';

function createConsoleUnit(mats, screenMat, { width = 3.2, screens = 3, flip = false } = {}) {
  const g = new THREE.Group();

  const desk = new THREE.Mesh(new THREE.BoxGeometry(width, 0.8, 0.72), mats.darkSteel);
  desk.position.y = 0.4;
  g.add(desk);

  const top = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.08, 0.84), mats.craneCream);
  top.position.y = 0.8;
  g.add(top);

  const spacing = width / (screens + 0.4);
  for (let i = 0; i < screens; i++) {
    const sx = -((screens - 1) * 0.5) + i;
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.06), mats.darkSteel);
    bezel.position.set(sx * spacing, 1.08, flip ? 0.18 : -0.18);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.36), screenMat);
    screen.position.set(sx * spacing, 1.08, flip ? 0.215 : -0.215);
    if (!flip) screen.rotation.y = Math.PI;
    g.add(bezel, screen);
  }

  return g;
}

function createChair(mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.24, 0.48, 10), mats.darkSteel);
  base.position.y = 0.24;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 0.5), mats.rubber);
  seat.position.y = 0.52;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.1), mats.rubber);
  back.position.set(0, 0.82, 0.22);
  g.add(base, seat, back);
  return g;
}

/**
 * Builds the wheelhouse / bridge ('bridge') at deck y = 13.2, z = -12.0 to -29.4.
 */
export function createBridge() {
  const mats = createShipMaterials();

  const windowGlass = mats.cabGlass.clone();
  windowGlass.name = 'windowGlass';
  // Claude fix: bridge windows must be see-through from inside (the cameras sit here).
  // The crane-cab glass (0.72 opaque, one-sided) blocked the view out of the bridge.
  windowGlass.opacity = 0.22;
  windowGlass.side = THREE.DoubleSide;
  windowGlass.depthWrite = false;

  const consoleScreen = new THREE.MeshStandardMaterial({
    name: 'consoleScreen',
    color: 0x164e63,
    emissive: 0x0e7490,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.1,
  });

  const bridge = new THREE.Group();
  bridge.name = 'bridge';

  const deckY = 13.2;
  const zAft = -12.0;
  const zFwd = -29.4;
  const len = Math.abs(zAft - zFwd); // 17.4 m
  const zMid = (zAft + zFwd) * 0.5;
  const width = 15.0; // GUESS
  const wallH = 2.95;
  const roofY = deckY + wallH; // ~16.15

  // Deck slab & closed lower perimeter walls
  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, len), mats.darkSteel);
  deckSlab.position.set(0, deckY - 0.09, zMid);
  bridge.add(deckSlab);

  const lowerBandH = 0.82;
  for (const side of [-1, 1]) {
    const sideLower = new THREE.Mesh(new THREE.BoxGeometry(0.24, lowerBandH, len), mats.superstructureWhite);
    sideLower.position.set(side * width * 0.5, deckY + lowerBandH * 0.5, zMid);
    bridge.add(sideLower);
  }
  const aftLower = new THREE.Mesh(new THREE.BoxGeometry(width, lowerBandH, 0.24), mats.superstructureWhite);
  aftLower.position.set(0, deckY + lowerBandH * 0.5, zAft);
  bridge.add(aftLower);

  const fwdLower = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, lowerBandH, 0.24), mats.superstructureWhite);
  fwdLower.position.set(0, deckY + lowerBandH * 0.5, zFwd);
  bridge.add(fwdLower);

  // Wrap-around glazing (forward raked outward at top, sides, aft)
  const winH = 1.75;
  const winY = deckY + lowerBandH + winH * 0.5;

  const fwdGlass = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.86, winH), windowGlass);
  fwdGlass.position.set(0, winY, zFwd - 0.18);
  fwdGlass.rotation.x = 0.16; // raked outward at top
  bridge.add(fwdGlass);

  const aftGlass = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.72, winH * 0.75), windowGlass);
  aftGlass.position.set(0, winY + 0.12, zAft + 0.05);
  bridge.add(aftGlass);

  for (const side of [-1, 1]) {
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.86, winH), windowGlass);
    sideGlass.position.set(side * (width * 0.5 + 0.04), winY, zMid);
    sideGlass.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    bridge.add(sideGlass);
  }

  // Thin mullions along forward windows
  const mullionCount = 9;
  for (let i = 0; i < mullionCount; i++) {
    const t = mullionCount === 1 ? 0 : i / (mullionCount - 1) - 0.5;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH, 0.12), mats.superstructureWhite);
    m.position.set(t * width * 0.84, winY, zFwd - 0.18);
    m.rotation.x = 0.16;
    bridge.add(m);
  }

  // Bridge wings extending to x ≈ ±9.3 with solid bulwarks
  const wingX = 9.3; // GUESS
  for (const side of [-1, 1]) {
    const wingLen = 4.2;
    const wingZ = zFwd + 2.1;
    const wingDeck = new THREE.Mesh(
      new THREE.BoxGeometry(wingX - width * 0.5 + 0.6, 0.16, wingLen),
      mats.darkSteel
    );
    wingDeck.position.set(side * (width * 0.5 + 1.4), deckY, wingZ);
    bridge.add(wingDeck);

    const wingBulwark = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.05, wingLen),
      mats.superstructureWhite
    );
    wingBulwark.position.set(side * wingX, deckY + 0.525, wingZ);
    bridge.add(wingBulwark);

    // Navigation sidelight meshes with sector screens
    const isPort = side < 0;
    const lightMat = new THREE.MeshStandardMaterial({
      color: isPort ? 0xd92626 : 0x16a34a,
      emissive: isPort ? 0xd92626 : 0x16a34a,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.26), mats.darkSteel);
    screen.position.set(side * (wingX + 0.08), deckY + 1.15, wingZ - 0.6);
    bridge.add(screen);

    const sidelight = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 12), lightMat);
    sidelight.name = isPort ? 'sidelightPort' : 'sidelightStbd';
    sidelight.position.set(side * (wingX + 0.12), deckY + 1.15, wingZ - 0.6);
    bridge.add(sidelight);
  }

  // Plain closed flat white roof + sun-visor overhang (nothing on top)
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.9, 0.24, len + 1.4),
    mats.superstructureWhite
  );
  roof.position.set(0, roofY + 0.12, zMid - 0.4);
  roof.castShadow = true;
  roof.receiveShadow = true;
  bridge.add(roof);

  // Empty marker 'monkeyIsland' at centre of roof top surface
  const monkeyIsland = new THREE.Object3D();
  monkeyIsland.name = 'monkeyIsland';
  monkeyIsland.position.set(0, roofY + 0.24, zMid - 0.4);
  bridge.add(monkeyIsland);

  // Interior forward conning console (3 screens, 2 chairs)
  const fwdConsole = createConsoleUnit(mats, consoleScreen, { width: 3.4, screens: 3, flip: false });
  fwdConsole.position.set(0, deckY, zFwd + 1.35);
  bridge.add(fwdConsole);

  for (const sx of [-0.9, 0.9]) {
    const ch = createChair(mats);
    ch.position.set(sx, deckY, zFwd + 2.35);
    bridge.add(ch);
  }

  // Interior aft DP station (3 screens facing forward, joystick box, 2 chairs)
  const aftDp = createConsoleUnit(mats, consoleScreen, { width: 3.2, screens: 3, flip: true });
  aftDp.position.set(0, deckY, zAft - 1.15);
  bridge.add(aftDp);

  const joystick = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.35), mats.safetyYellow);
  joystick.position.set(0.65, deckY + 0.88, zAft - 1.55);
  bridge.add(joystick);

  for (const sx of [-0.85, 0.85]) {
    const ch = createChair(mats);
    ch.position.set(sx, deckY, zAft - 2.25);
    ch.rotation.y = Math.PI;
    bridge.add(ch);
  }

  // Camera markers
  const bridgeEye = new THREE.Object3D();
  bridgeEye.name = 'bridgeEye';
  bridgeEye.position.set(0, deckY + 1.75, -27.4);
  bridge.add(bridgeEye);

  const aftDpEye = new THREE.Object3D();
  aftDpEye.name = 'aftDpEye';
  aftDpEye.position.set(0, deckY + 2.1, -13.6);
  bridge.add(aftDpEye);

  return bridge;
}