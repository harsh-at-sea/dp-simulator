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
 * Builds the wheelhouse / bridge ('bridge') at deck y = 13.2, aft wall at z = -8.4,
 * forward front at z = -29.4, with a closed header band so the roof never floats.
 */
export function createBridge() {
  const mats = createShipMaterials();

  const windowGlass = mats.cabGlass.clone();
  windowGlass.name = 'windowGlass';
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
  const zAft = -8.4;
  const zFwd = -29.4;
  const len = Math.abs(zAft - zFwd); // 21.0 m
  const zMid = (zAft + zFwd) * 0.5;
  const width = 15.0; // GUESS
  const wallH = 3.1;
  const roofY = deckY + wallH; // 16.3

  // Deck slab & closed lower perimeter walls
  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, len), mats.darkSteel);
  deckSlab.position.set(0, deckY - 0.09, zMid);
  bridge.add(deckSlab);

  const lowerBandH = 0.85;
  for (const side of [-1, 1]) {
    const sideLower = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, lowerBandH, len),
      mats.superstructureWhite
    );
    sideLower.position.set(side * width * 0.5, deckY + lowerBandH * 0.5, zMid);
    bridge.add(sideLower);
  }
  const aftLower = new THREE.Mesh(
    new THREE.BoxGeometry(width, lowerBandH, 0.24),
    mats.superstructureWhite
  );
  aftLower.position.set(0, deckY + lowerBandH * 0.5, zAft);
  bridge.add(aftLower);

  // Claude fix: full width (was 0.88 x width, leaving the front corners open)
  const fwdLower = new THREE.Mesh(
    new THREE.BoxGeometry(width, lowerBandH, 0.24),
    mats.superstructureWhite
  );
  fwdLower.position.set(0, deckY + lowerBandH * 0.5, zFwd);
  bridge.add(fwdLower);

  // Full-height wrap-around glazing (sill 0.85 m, forward raked outward at top)
  const winH = 1.72;
  const winY = deckY + lowerBandH + winH * 0.5;

  // Claude fix (finish pass): front and aft glass now run to the corner posts (were 0.86 x width,
  // leaving ~1 m open at every corner of the wheelhouse)
  const fwdGlass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.24, winH), windowGlass);
  fwdGlass.position.set(0, winY, zFwd - 0.18);
  fwdGlass.rotation.x = 0.16;
  bridge.add(fwdGlass);

  const aftGlass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.24, winH), windowGlass);
  aftGlass.position.set(0, winY, zAft + 0.05);
  bridge.add(aftGlass);

  // Claude rewrite (finish pass): side windows as separate framed panes like the front, running
  // the FULL length from the raked front corner to the aft corner, with a gap for the wing door,
  // plus corner posts at all four corners so the wheelhouse is closed.
  const RAKE = 0.16;                                         // same rake as the front glass
  const zFrontBot = zFwd - 0.18 - Math.sin(RAKE) * winH * 0.5;
  const zFrontTop = zFwd - 0.18 + Math.sin(RAKE) * winH * 0.5;
  const yBot = winY - winH * 0.5, yTop = winY + winH * 0.5;
  const zAftEdge = zAft - 0.1;
  const doorZ0 = zFwd + 2.1 + 0.85 - 0.55, doorZ1 = zFwd + 2.1 + 0.85 + 0.55;   // wing door (bridgeDetails)
  // pane edges along the side (z), from front to aft: first pane has the raked front edge
  const cuts = [doorZ0, doorZ1];
  for (let z = doorZ1 + 2.0; z < zAftEdge - 1.0; z += 2.0) cuts.push(z);
  const mullionMat = mats.superstructureWhite;
  for (const side of [-1, 1]) {
    const x = side * (width * 0.5 + 0.04);
    // pane 1: raked front edge -> door
    const sh = new THREE.Shape();
    sh.moveTo(zFrontBot, yBot); sh.lineTo(doorZ0, yBot); sh.lineTo(doorZ0, yTop); sh.lineTo(zFrontTop, yTop); sh.closePath();
    const g1 = new THREE.ShapeGeometry(sh);
    // shape is in (z, y); turn it so shape-x runs along world z
    g1.rotateY(-Math.PI / 2);
    g1.translate(x, 0, 0);
    // after rotateY(-90deg) shape x -> world +z? (x,y,0) -> (0,y,x): yes
    const p1 = new THREE.Mesh(g1, windowGlass);
    bridge.add(p1);
    // panes aft of the door
    const zs = [doorZ1, ...cuts.slice(2), zAftEdge];
    for (let i = 0; i < zs.length - 1; i++) {
      const a = zs[i], b = zs[i + 1];
      const pg = new THREE.PlaneGeometry(b - a, winH);
      pg.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
      const pane = new THREE.Mesh(pg, windowGlass);
      pane.position.set(x, winY, (a + b) / 2);
      bridge.add(pane);
    }
    // wall panel above/below the door is the door itself (bridgeDetails); fill the glass band
    // beside the door with a white panel so there is no hole between door and panes
    const doorFill = new THREE.Mesh(new THREE.BoxGeometry(0.2, winH, doorZ1 - doorZ0), mullionMat);
    doorFill.position.set(side * (width * 0.5 - 0.06), winY, (doorZ0 + doorZ1) / 2);
    bridge.add(doorFill);
    // mullions at every pane edge
    for (const z of [...cuts, ...(zs.slice(1, -1))]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, winH, 0.08), mullionMat);
      m.position.set(x, winY, z);
      bridge.add(m);
    }
    // corner posts: front (raked like the glass) and aft (vertical)
    const fp = new THREE.Mesh(new THREE.BoxGeometry(0.22, winH + 0.06, 0.22), mullionMat);
    fp.position.set(side * (width * 0.5 - 0.06), winY, zFwd - 0.18);
    fp.rotation.x = RAKE;
    bridge.add(fp);
    const ap = new THREE.Mesh(new THREE.BoxGeometry(0.22, winH + 0.06, 0.22), mullionMat);
    ap.position.set(side * (width * 0.5 - 0.06), winY, zAft + 0.02);
    bridge.add(ap);
  }

  // Claude (finish pass): white soffit under the whole bridge deck and the wings, so the
  // underside seen from the front/below is painted, not a dark slab edge.
  const soffit = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, len), mats.superstructureWhite);
  soffit.position.set(0, deckY - 0.2, zMid);
  bridge.add(soffit);

  // White header band between window tops and roof on all sides (no floating roof)
  const headerH = roofY - (deckY + lowerBandH + winH);
  const headerY = deckY + lowerBandH + winH + headerH * 0.5;
  for (const side of [-1, 1]) {
    const sideHdr = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, headerH, len + 0.2),
      mats.superstructureWhite
    );
    sideHdr.position.set(side * width * 0.5, headerY, zMid);
    bridge.add(sideHdr);
  }
  const aftHdr = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.28, headerH, 0.28),
    mats.superstructureWhite
  );
  aftHdr.position.set(0, headerY, zAft);
  bridge.add(aftHdr);
  const fwdHdr = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.28, headerH, 0.28),
    mats.superstructureWhite
  );
  fwdHdr.position.set(0, headerY, zFwd - 0.22);
  bridge.add(fwdHdr);

  // Thin mullions along forward & aft windows
  // Claude fix: even count, so no mullion sits on the centreline right in front of
  // the bridge camera (bridgeEye) and the aft DP camera (aftDpEye).
  const mullionCount = 10;
  for (let i = 0; i < mullionCount; i++) {
    const t = mullionCount === 1 ? 0 : i / (mullionCount - 1) - 0.5;
    const mFwd = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH, 0.12), mats.superstructureWhite);
    mFwd.position.set(t * width * 0.84, winY, zFwd - 0.18);
    mFwd.rotation.x = 0.16;
    bridge.add(mFwd);

    const mAft = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH, 0.12), mats.superstructureWhite);
    mAft.position.set(t * width * 0.84, winY, zAft + 0.05);
    bridge.add(mAft);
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
    // Claude (finish pass): white soffit under the wing + two triangular knee brackets from the
    // white C-deck wall below up to the wing's outer edge, so the wing does not float
    const wingW = wingX - width * 0.5 + 0.6;
    const wSoffit = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.04, wingLen), mats.superstructureWhite);
    wSoffit.position.set(side * (width * 0.5 + 1.4), deckY - 0.1, wingZ);
    bridge.add(wSoffit);
    for (const kz of [wingZ - 1.4, wingZ + 1.4]) {
      const xIn = side * 6.6, xOut = side * (wingX - 0.15);   // C-deck wall is at about x ±6.8 here
      const tri = new THREE.Shape();
      tri.moveTo(0, 0); tri.lineTo(xOut - xIn, 0); tri.lineTo(0, -1.6); tri.closePath();
      const kg = new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false });
      kg.translate(xIn, deckY - 0.12, kz - 0.06);
      bridge.add(new THREE.Mesh(kg, mats.superstructureWhite));
    }

    const wingBulwark = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.05, wingLen),
      mats.superstructureWhite
    );
    wingBulwark.position.set(side * wingX, deckY + 0.525, wingZ);
    bridge.add(wingBulwark);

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

  const monkeyIsland = new THREE.Object3D();
  monkeyIsland.name = 'monkeyIsland';
  monkeyIsland.position.set(0, roofY + 0.24, zMid - 0.4);
  bridge.add(monkeyIsland);

  // Forward conning console (3 screens, 2 chairs)
  const fwdConsole = createConsoleUnit(mats, consoleScreen, { width: 3.4, screens: 3, flip: false });
  fwdConsole.position.set(0, deckY, zFwd + 1.35);
  bridge.add(fwdConsole);

  for (const sx of [-0.9, 0.9]) {
    const ch = createChair(mats);
    ch.position.set(sx, deckY, zFwd + 2.35);
    bridge.add(ch);
  }

  // Aft DP station along aft windows (3 screens facing forward, joystick box, 2 chairs)
  const aftDp = createConsoleUnit(mats, consoleScreen, { width: 3.2, screens: 3, flip: true });
  aftDp.position.set(0, deckY, zAft - 0.95);
  bridge.add(aftDp);

  const joystick = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.35), mats.safetyYellow);
  joystick.position.set(0.65, deckY + 0.88, zAft - 1.35);
  bridge.add(joystick);

  for (const sx of [-0.85, 0.85]) {
    const ch = createChair(mats);
    ch.position.set(sx, deckY, zAft - 2.05);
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
  aftDpEye.position.set(0, 15.3, -9.8);
  bridge.add(aftDpEye);

  return bridge;
}