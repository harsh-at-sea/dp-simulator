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
    // Claude (20 Dec): the wings are now ENCLOSED (see the wing loop below), so the wheelhouse
    // side is open into the wing from the front corner back to the wing's aft wall (z -25.2):
    // no pane / wing door there. Panes start at the wing aft wall.
    const WINGS_ENCLOSED = true;
    if (!WINGS_ENCLOSED) {
    const sh = new THREE.Shape();
    sh.moveTo(zFrontBot, yBot); sh.lineTo(doorZ0, yBot); sh.lineTo(doorZ0, yTop); sh.lineTo(zFrontTop, yTop); sh.closePath();
    const g1 = new THREE.ShapeGeometry(sh);
    // shape is in (z, y); turn it so shape-x runs along world z
    g1.rotateY(-Math.PI / 2);
    g1.translate(x, 0, 0);
    // after rotateY(-90deg) shape x -> world +z? (x,y,0) -> (0,y,x): yes
    const p1 = new THREE.Mesh(g1, windowGlass);
    bridge.add(p1);
    }
    // panes aft of the wing
    const zWingAft = zFwd + 4.2;                 // -25.2
    const zs = [zWingAft, ...cuts.slice(2).filter((z) => z > zWingAft + 0.5), zAftEdge];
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
    // mullions at every pane edge
    for (const z of zs.slice(0, -1)) {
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

  // Claude (20 Dec): white fascia over the dark deck-slab edge on the front and both sides — the
  // dark 0.18 m slab edge showed as a black line between the bridge and the C deck below.
  {
    const fy = deckY - 0.1, fh = 0.26;
    const front = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, fh, 0.04), mats.superstructureWhite);
    front.position.set(0, fy, zFwd - 0.14);
    bridge.add(front);
    for (const sd of [-1, 1]) {
      const sideF = new THREE.Mesh(new THREE.BoxGeometry(0.04, fh, len), mats.superstructureWhite);
      sideF.position.set(sd * (width * 0.5 + 0.14), fy, zMid);
      bridge.add(sideF);
    }
    const aftF = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, fh, 0.04), mats.superstructureWhite);
    aftF.position.set(0, fy, zAft + 0.14);
    bridge.add(aftF);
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
      mats.superstructureWhite   // Claude: white, its edge showed as a black slab under the wing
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

    // ---- Claude (20 Dec): ENCLOSED wing — lower bands, raked front glass, outer and aft glass,
    // header band and a roof extension, so the wing is part of the wheelhouse (like the
    // reference ship). Corner posts at the outer corners.
    {
      const xIn = side * (width * 0.5), xOut = side * wingX;
      const wW = Math.abs(xOut - xIn);
      const cx = (xIn + xOut) / 2;
      const zF = zFwd, zA = wingZ + wingLen / 2;           // -29.4 .. -25.2
      const yHdr = deckY + lowerBandH + winH;               // top of the glass
      const hH = roofY - yHdr;
      // lower bands front and aft (the outer side is the existing wing bulwark)
      const lf = new THREE.Mesh(new THREE.BoxGeometry(wW, lowerBandH, 0.24), mats.superstructureWhite);
      lf.position.set(cx, deckY + lowerBandH / 2, zF);
      bridge.add(lf);
      const la = new THREE.Mesh(new THREE.BoxGeometry(wW, lowerBandH, 0.24), mats.superstructureWhite);
      la.position.set(cx, deckY + lowerBandH / 2, zA);
      bridge.add(la);
      // glass: front (raked like the wheelhouse front), outer side, aft
      const gf = new THREE.Mesh(new THREE.PlaneGeometry(wW - 0.2, winH), windowGlass);
      gf.position.set(cx, winY, zF - 0.18);
      gf.rotation.x = 0.16;
      bridge.add(gf);
      const so = new THREE.Shape();
      const zfb = zF - 0.18 - Math.sin(0.16) * winH / 2, zft = zF - 0.18 + Math.sin(0.16) * winH / 2;
      so.moveTo(zfb, winY - winH / 2); so.lineTo(zA, winY - winH / 2); so.lineTo(zA, winY + winH / 2); so.lineTo(zft, winY + winH / 2); so.closePath();
      const sg = new THREE.ShapeGeometry(so);
      sg.rotateY(-Math.PI / 2);
      sg.translate(xOut + side * 0.02, 0, 0);
      bridge.add(new THREE.Mesh(sg, windowGlass));
      const ga = new THREE.Mesh(new THREE.PlaneGeometry(wW - 0.2, winH), windowGlass);
      ga.position.set(cx, winY, zA);
      bridge.add(ga);
      // mullions: middle of the outer side, middle of front and aft
      for (const z of [(zF + zA) / 2]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, winH, 0.08), mats.superstructureWhite);
        m.position.set(xOut + side * 0.02, winY, z);
        bridge.add(m);
      }
      // corner posts (front raked, aft vertical)
      const fp = new THREE.Mesh(new THREE.BoxGeometry(0.22, winH + 0.06, 0.22), mats.superstructureWhite);
      fp.position.set(xOut, winY, zF - 0.18);
      fp.rotation.x = 0.16;
      bridge.add(fp);
      const ap = new THREE.Mesh(new THREE.BoxGeometry(0.22, winH + 0.06, 0.22), mats.superstructureWhite);
      ap.position.set(xOut, winY, zA);
      bridge.add(ap);
      // header bands
      const hf = new THREE.Mesh(new THREE.BoxGeometry(wW + 0.28, hH, 0.28), mats.superstructureWhite);
      hf.position.set(cx, yHdr + hH / 2, zF - 0.22);
      bridge.add(hf);
      const hs = new THREE.Mesh(new THREE.BoxGeometry(0.28, hH, wingLen + 0.3), mats.superstructureWhite);
      hs.position.set(xOut, yHdr + hH / 2, wingZ - 0.1);
      bridge.add(hs);
      const ha = new THREE.Mesh(new THREE.BoxGeometry(wW + 0.28, hH, 0.28), mats.superstructureWhite);
      ha.position.set(cx, yHdr + hH / 2, zA);
      bridge.add(ha);
      // roof extension over the wing (same thickness and height as the main roof)
      const re = new THREE.Mesh(new THREE.BoxGeometry(wingX - (width + 0.9) / 2 + 0.25, 0.24, wingLen + 1.25), mats.superstructureWhite);
      re.position.set(side * ((width + 0.9) / 2 + (wingX - (width + 0.9) / 2 + 0.25) / 2 - 0.001), roofY + 0.12, wingZ - 0.5);
      re.castShadow = true;
      bridge.add(re);
    }

    // ---- Claude (20 Dec): sidelights rebuilt — a black lamp housing with a coloured lens on a
    // shelf OUTSIDE the wing's outer wall, just above the bulwark, with the black inboard screen
    // board between lamp and glass (COLREG: shows from ahead to 22.5 deg abaft the beam on its own
    // side only). The lens mesh keeps the marker name 'sidelightPort' / 'sidelightStbd'.
    const isPort = side < 0;
    const lightMat = new THREE.MeshStandardMaterial({
      color: isPort ? 0xd92626 : 0x16a34a,
      emissive: isPort ? 0xd92626 : 0x16a34a,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    const sly = deckY + 1.3, slz = zFwd + 0.75, slx = side * (wingX + 0.34);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.5), mats.darkSteel);
    shelf.position.set(side * (wingX + 0.24), sly - 0.17, slz);
    bridge.add(shelf);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 1.0), mats.darkSteel);
    screen.position.set(side * (wingX + 0.12), sly + 0.05, slz - 0.25);
    bridge.add(screen);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 14), mats.darkSteel);
    housing.position.set(slx, sly, slz);
    bridge.add(housing);
    const sidelight = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.18, 14, 1, false, 0, Math.PI), lightMat);
    sidelight.name = isPort ? 'sidelightPort' : 'sidelightStbd';
    sidelight.position.set(slx, sly, slz);
    sidelight.rotation.y = isPort ? 0 : Math.PI;          // lens half faces forward + outboard
    bridge.add(sidelight);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14), mats.darkSteel);
    cap.position.set(slx, sly + 0.17, slz);
    bridge.add(cap);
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