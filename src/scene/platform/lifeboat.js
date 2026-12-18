import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds a totally enclosed motor lifeboat (TEMPSC) hanging in its overhead
 * yellow steel gravity-davit launching structure, matched to Life boat image.webp.
 *
 * Local origin (0, 0, 0): centre of the stowed boat at the hull/canopy joint line.
 * Boat length runs along X (-4.25 m aft/stern to +4.25 m bow).
 * Triangle count: ~15,000–16,500 (under the 25,000 budget).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createLifeboat(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'LifeboatAndDavit';

  // Local materials matched to the photo
  const boatOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xe03b14, // Vivid orange-red from Life boat image.webp
    roughness: 0.36,
    metalness: 0.14,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf2f4f5,
    roughness: 0.36,
    metalness: 0.18,
  });
  const tapeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf7f9fa,
    roughness: 0.22,
    metalness: 0.12,
  });
  const grabRopeMat = new THREE.MeshStandardMaterial({
    color: 0xe8e4dc, // Light natural/white grab rope
    roughness: 0.85,
    metalness: 0.05,
  });
  const bronzePropMat = new THREE.MeshStandardMaterial({
    color: 0xb08a42,
    roughness: 0.35,
    metalness: 0.78,
  });
  // Darker, clearer window glass so panes stand out sharply against orange canopy
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1620,
    roughness: 0.12,
    metalness: 0.45,
  });

  // Main proportions (metres)
  const L = 8.5; // overall length // GUESS
  const halfL = L / 2;
  const maxHalfBeam = 1.52; // 3.04 m wide // GUESS
  const hullDepth = 1.48; // ~1.5 m hull below fender // GUESS
  const canopyHeight = 1.62; // ~1.6 m tall rounded canopy // GUESS
  const canopyArchExp = 0.78; // higher = rounder, less flat on top // GUESS

  // Smooth beam profile: fuller rounded stern, slightly finer rounded bow
  function beamProfile(t) {
    // t in [0, 1]: 0 = stern (-X), 1 = bow (+X)
    if (t <= 0.0) return 0.02;
    if (t >= 1.0) return 0.02;
    if (t < 0.42) {
      return Math.pow(Math.sin((t / 0.42) * Math.PI * 0.5), 0.42);
    }
    return Math.pow(Math.sin(((1 - t) / 0.58) * Math.PI * 0.5), 0.52);
  }

  // Gentle sheer line rising slightly at bow and stern
  function sheerY(t) {
    const u = (t - 0.5) * 2;
    return 0.08 * u * u + (t > 0.5 ? 0.06 * (t - 0.5) : 0); // GUESS
  }

  // Full rounded U-shaped keel profile
  function keelY(t) {
    const base = -hullDepth;
    if (t < 0.16) {
      const k = (0.16 - t) / 0.16;
      return base + 0.45 * k * k; // GUESS
    }
    if (t > 0.78) {
      const k = (t - 0.78) / 0.22;
      return base + 0.78 * k * k; // GUESS
    }
    return base;
  }

  // Tall rounded canopy roof profile height along the boat length
  function canopyTopH(t) {
    const endCurve = Math.pow(Math.sin(t * Math.PI), 0.36);
    const aftBoost = t > 0.10 && t < 0.50
      ? 0.22 * Math.sin(((t - 0.10) / 0.40) * Math.PI)
      : 0;
    return (canopyHeight + aftBoost) * endCurve;
  }

  // Returns exact point on the curved canopy surface for a given (t, side, fracHeight)
  // fracHeight: 0 = gunwale joint, 1 = roof crown
  function canopySurfacePoint(t, side, fracHeight) {
    const x = -halfL + t * L;
    const hb = maxHalfBeam * beamProfile(t) * 0.985;
    const yBase = sheerY(t);
    const h = canopyTopH(t);
    const s = Math.asin(Math.pow(Math.min(1, Math.max(0, fracHeight)), 1 / canopyArchExp));
    const z = side * Math.cos(s) * hb;
    const y = yBase + Math.pow(Math.sin(s), canopyArchExp) * h;
    return new THREE.Vector3(x, y, z);
  }

  // Returns surface point plus orthonormal basis (tangentX, tangentY, outwardNormal)
  function canopySurfaceFrame(t, side, fracHeight) {
    const p = canopySurfacePoint(t, side, fracHeight);
    const pNext = canopySurfacePoint(Math.min(0.99, t + 0.015), side, fracHeight);
    const pUp = canopySurfacePoint(t, side, Math.min(0.98, fracHeight + 0.04));

    const tangentX = pNext.clone().sub(p).normalize();
    const tangentY = pUp.clone().sub(p).normalize();
    const normal = new THREE.Vector3().crossVectors(tangentX, tangentY).normalize();
    if (normal.z * side < 0) normal.negate();
    // Re-orthogonalize tangentY so basis is strictly right-handed
    tangentY.crossVectors(normal, tangentX).normalize();
    return { p, tangentX, tangentY, normal };
  }

  // ---------------------------------------------------------------------------
  // 1. High-Resolution Lofted U-Shaped Hull (outward normals)
  // ---------------------------------------------------------------------------
  function buildLoftedHull() {
    const stations = 44;
    const profilePts = 26;
    const positions = [];
    const indices = [];

    for (let i = 0; i <= stations; i++) {
      const t = i / stations;
      const x = -halfL + t * L;
      const hb = maxHalfBeam * beamProfile(t);
      const yTop = sheerY(t);
      const yBot = keelY(t);

      for (let j = 0; j <= profilePts; j++) {
        // s: 0 = starboard (-Z) -> PI/2 = keel (-Y) -> PI = port (+Z)
        const s = (j / profilePts) * Math.PI;
        const z = -Math.cos(s) * hb;
        const drop = Math.pow(Math.sin(s), 0.50);
        const y = yTop - drop * (yTop - yBot);
        positions.push(x, y, z);
      }
    }

    const row = profilePts + 1;
    for (let i = 0; i < stations; i++) {
      for (let j = 0; j < profilePts; j++) {
        const a = i * row + j;
        const b = a + 1;
        const c = (i + 1) * row + j;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  const hullMesh = new THREE.Mesh(buildLoftedHull(), boatOrangeMat);
  hullMesh.name = 'LifeboatHull';
  group.add(hullMesh);

  // Short keel fin running straight beneath the midship bottom
  const keelFin = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.14, 0.18), boatOrangeMat);
  keelFin.position.set(-0.2, -hullDepth - 0.04, 0);
  group.add(keelFin);

  // ---------------------------------------------------------------------------
  // 2. High-Resolution Closed Lofted Canopy (user-verified outward winding)
  // ---------------------------------------------------------------------------
  function buildLoftedCanopy() {
    const stations = 44;
    const profilePts = 26;
    const positions = [];
    const indices = [];

    for (let i = 0; i <= stations; i++) {
      const t = i / stations;
      const x = -halfL + t * L;
      const hb = maxHalfBeam * beamProfile(t) * 0.985;
      const yBase = sheerY(t);
      const h = canopyTopH(t);

      for (let j = 0; j <= profilePts; j++) {
        // s: 0 = starboard (-Z) -> PI/2 = crown (+Y) -> PI = port (+Z)
        const s = (j / profilePts) * Math.PI;
        const z = -Math.cos(s) * hb;
        const y = yBase + Math.pow(Math.sin(s), canopyArchExp) * h;
        positions.push(x, y, z);
      }
    }

    const row = profilePts + 1;
    for (let i = 0; i < stations; i++) {
      for (let j = 0; j < profilePts; j++) {
        const a = i * row + j;
        const b = a + 1;
        const c = (i + 1) * row + j;
        const d = c + 1;
        // Outward winding verified in viewer
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  const canopyMesh = new THREE.Mesh(buildLoftedCanopy(), boatOrangeMat);
  canopyMesh.name = 'LifeboatCanopy';
  group.add(canopyMesh);

  // Helper: creates a rounded-rectangle shape (for windows, hatch & door frame)
  function roundedRectShape(w, h, r) {
    const hw = w / 2;
    const hh = h / 2;
    const cr = Math.min(r, hw, hh);
    const shape = new THREE.Shape();
    shape.moveTo(-hw + cr, -hh);
    shape.lineTo(hw - cr, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
    shape.lineTo(hw, hh - cr);
    shape.quadraticCurveTo(hw, hh, hw - cr, hh);
    shape.lineTo(-hw + cr, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
    shape.lineTo(-hw, -hh + cr);
    shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
    return shape;
  }

  function makeRoundedWindow(w, h, r, frameColorMat) {
    const winGroup = new THREE.Group();
    const frameGeom = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    const frame = new THREE.Mesh(frameGeom, frameColorMat);
    winGroup.add(frame);

    const glassGeom = new THREE.ExtrudeGeometry(
      roundedRectShape(w - 0.12, h - 0.12, Math.max(0.03, r - 0.04)),
      { depth: 0.068, bevelEnabled: false }
    );
    const glass = new THREE.Mesh(glassGeom, glassMat);
    glass.position.z = 0.008;
    winGroup.add(glass);

    return winGroup;
  }

  // ---------------------------------------------------------------------------
  // 3. Raised Rounded Hatch on Top with ONE Larger Rectangular Window
  //    + Larger, Clearer Front Rectangular Canopy Windows (no round portholes)
  // ---------------------------------------------------------------------------
  const tHatch = 0.34; // Aft-upper steering station // GUESS
  const hatchBaseY = sheerY(tHatch) + canopyTopH(tHatch);
  const hatchX = -halfL + tHatch * L;

  const hatchShape = roundedRectShape(1.18, 1.02, 0.24);
  const hatchGeom = new THREE.ExtrudeGeometry(hatchShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  const hatch = new THREE.Mesh(hatchGeom, boatOrangeMat);
  hatch.rotation.x = -Math.PI / 2;
  hatch.position.set(hatchX, hatchBaseY - 0.18, 0);
  group.add(hatch);

  // One larger rounded-corner rectangular window on top-front face of hatch
  const hatchWin = makeRoundedWindow(0.84, 0.56, 0.10, whiteTrimMat);
  hatchWin.rotation.y = Math.PI / 2;
  hatchWin.rotation.x = -0.22;
  hatchWin.position.set(hatchX + 0.60, hatchBaseY + 0.08, 0);
  group.add(hatchWin);

  // Larger angled rectangular side-front windows positioned cleanly on canopy slope
  for (const s of [-1, 1]) {
    const f = canopySurfaceFrame(0.36, s, 0.72);
    const win = makeRoundedWindow(0.76, 0.50, 0.10, whiteTrimMat);
    const basis = new THREE.Matrix4().makeBasis(f.tangentX, f.tangentY, f.normal);
    win.quaternion.setFromRotationMatrix(basis);
    win.position.copy(f.p).addScaledVector(f.normal, -0.01);
    group.add(win);
  }

  // Larger forward-facing lookout window on aft/steering canopy brow
  const frontT = 0.21;
  const frontWinY = sheerY(frontT) + canopyTopH(frontT) * 0.78;
  const frontWinX = -halfL + frontT * L;
  const frontWin = makeRoundedWindow(0.96, 0.54, 0.10, whiteTrimMat);
  frontWin.rotation.y = -Math.PI / 2;
  frontWin.rotation.x = 0.42;
  frontWin.position.set(frontWinX - 0.06, frontWinY, 0);
  group.add(frontWin);

  // ---------------------------------------------------------------------------
  // 4. Flush Large Rectangular Side Boarding Door (both sides, no bulge)
  // ---------------------------------------------------------------------------
  const doorT = 0.56; // mid-canopy station matching photo // GUESS
  for (const s of [-1, 1]) {
    const f = canopySurfaceFrame(doorT, s, 0.40);
    const doorGroup = new THREE.Group();
    const basis = new THREE.Matrix4().makeBasis(f.tangentX, f.tangentY, f.normal);
    doorGroup.quaternion.setFromRotationMatrix(basis);
    doorGroup.position.copy(f.p).addScaledVector(f.normal, 0.004);

    // Thin white outer door frame sitting flush on canopy surface
    const frameW = 1.16;
    const frameH = 0.96;
    const frame = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedRectShape(frameW, frameH, 0.05), {
        depth: 0.025,
        bevelEnabled: false,
      }),
      whiteTrimMat
    );
    doorGroup.add(frame);

    // Thin flush orange inner door panel
    const panel = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedRectShape(frameW - 0.12, frameH - 0.12, 0.03), {
        depth: 0.03,
        bevelEnabled: false,
      }),
      boatOrangeMat
    );
    doorGroup.add(panel);

    // Horizontal white reflective strip across centre of the door
    const doorTape = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.015), tapeWhiteMat);
    doorTape.position.set(0, 0.04, 0.036);
    doorGroup.add(doorTape);

    // Low-profile silver latch handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.03), mats.steelMid);
    handle.position.set(0.40, 0.02, 0.042);
    doorGroup.add(handle);

    group.add(doorGroup);
  }

  // ---------------------------------------------------------------------------
  // 5. Short HORIZONTAL White Reflective Tape Strips (flat on canopy surface)
  // ---------------------------------------------------------------------------
  const upperTapeTs = [0.24, 0.34, 0.44, 0.65, 0.75, 0.85]; // skip door at ~0.56
  const lowerTapeTs = [0.20, 0.32, 0.44, 0.56, 0.68, 0.80];

  function addFlatTapeRow(ts, fracH) {
    for (const s of [-1, 1]) {
      for (const t of ts) {
        const f = canopySurfaceFrame(t, s, fracH);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.015), tapeWhiteMat);
        strip.position.copy(f.p).addScaledVector(f.normal, 0.012);
        const basis = new THREE.Matrix4().makeBasis(f.tangentX, f.tangentY, f.normal);
        strip.quaternion.setFromRotationMatrix(basis);
        group.add(strip);
      }
    }
  }

  addFlatTapeRow(upperTapeTs, 0.42);
  addFlatTapeRow(lowerTapeTs, 0.11);

  // ---------------------------------------------------------------------------
  // 6. Dark Rubber Fender / Rubbing Strake Along Joint Line (TubeGeometry)
  // ---------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 32; i++) {
      const t = i / 32;
      const x = -halfL + t * L;
      const z = s * (maxHalfBeam * beamProfile(t) + 0.04);
      const y = sheerY(t);
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const fender = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.12, 10, false), mats.rubberBlack);
    group.add(fender);
  }

  // ---------------------------------------------------------------------------
  // 7. Light-Coloured Grab Line Loops Along Both Sides (TubeGeometry)
  // ---------------------------------------------------------------------------
  const grabLoopsPerSide = 8; // GUESS
  for (const s of [-1, 1]) {
    for (let l = 0; l < grabLoopsPerSide; l++) {
      const t0 = 0.14 + (l / grabLoopsPerSide) * 0.72;
      const t1 = 0.14 + ((l + 1) / grabLoopsPerSide) * 0.72;
      const tMid = (t0 + t1) / 2;

      const x0 = -halfL + t0 * L;
      const x1 = -halfL + t1 * L;
      const xm = -halfL + tMid * L;

      const z0 = s * (maxHalfBeam * beamProfile(t0) + 0.09);
      const z1 = s * (maxHalfBeam * beamProfile(t1) + 0.09);
      const zm = s * (maxHalfBeam * beamProfile(tMid) + 0.04);

      const y0 = sheerY(t0) - 0.10;
      const y1 = sheerY(t1) - 0.10;
      const ym = Math.min(y0, y1) - 0.36;

      const loopCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x0, y0, z0),
        new THREE.Vector3(xm, ym, zm),
        new THREE.Vector3(x1, y1, z1),
      ]);
      const loopMesh = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 12, 0.018, 6, false), grabRopeMat);
      group.add(loopMesh);
    }
  }

  // Red/orange tubular roof handrails mounted above the taller canopy crown
  for (const s of [-1, 1]) {
    const tA = 0.42;
    const tB = 0.78;
    const xA = -halfL + tA * L;
    const xB = -halfL + tB * L;
    const yA = sheerY(tA) + canopyTopH(tA);
    const yB = sheerY(tB) + canopyTopH(tB);
    const railPts = [
      new THREE.Vector3(xA, yA - 0.14, s * 0.56),
      new THREE.Vector3(xA + 0.08, yA + 0.16, s * 0.56),
      new THREE.Vector3(xB - 0.08, yB + 0.16, s * 0.52),
      new THREE.Vector3(xB, yB - 0.16, s * 0.52),
    ];
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 24, 0.025, 6, false), boatOrangeMat));
  }

  // ---------------------------------------------------------------------------
  // 8. Propeller Inside Kort Nozzle & Rudder STRICTLY UNDER the Stern
  // ---------------------------------------------------------------------------
  const propX = -halfL + 1.05; // GUESS
  const propY = -hullDepth - 0.16;

  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.10), boatOrangeMat);
  strut.position.set(propX, propY + 0.36, 0);
  group.add(strut);

  const nozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.26, 0.32, 18, 1, true),
    mats.steelDark
  );
  nozzle.rotation.z = Math.PI / 2;
  nozzle.position.set(propX, propY, 0);
  group.add(nozzle);

  const hub = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 10), bronzePropMat);
  hub.rotation.z = Math.PI / 2;
  hub.position.set(propX - 0.04, propY, 0);
  group.add(hub);

  for (let b = 0; b < 3; b++) {
    const ang = (b / 3) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.11), bronzePropMat);
    blade.position.set(propX, propY + Math.cos(ang) * 0.13, Math.sin(ang) * 0.13);
    blade.rotation.x = ang;
    blade.rotation.y = 0.35;
    group.add(blade);
  }

  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.05), boatOrangeMat);
  rudder.position.set(propX - 0.36, propY + 0.02, 0);
  group.add(rudder);

  // ---------------------------------------------------------------------------
  // 9. Fore & Aft Lifting Hooks + Release Gear
  // ---------------------------------------------------------------------------
  const hookXs = [-3.15, 3.15]; // GUESS
  const hookTopY = 1.92; // raised to clear taller canopy // GUESS
  for (const hx of hookXs) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.30, 0.32), mats.steelDark);
    housing.position.set(hx, 1.50, 0);
    group.add(housing);

    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 12), mats.safetyYellow);
    shackle.position.set(hx, hookTopY, 0);
    shackle.rotation.y = Math.PI / 2;
    group.add(shackle);
  }

  // ---------------------------------------------------------------------------
  // 10. Overhead Yellow Steel Gravity-Davit Frame, Winch, Falls & Walkways
  // ---------------------------------------------------------------------------
  const davit = new THREE.Group();
  davit.name = 'GravityDavitFrame';
  const beamY = 4.55; // raised for taller canopy clearance // GUESS
  const walkY = 0.55; // GUESS
  const frameHalfL = 4.95; // GUESS
  const frameHalfW = 2.08; // GUESS

  // Overhead yellow longitudinal girders
  for (const sz of [-1, 1]) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(frameHalfL * 2, 0.42, 0.34), mats.jacketYellow);
    girder.position.set(0, beamY, sz * frameHalfW);
    davit.add(girder);
  }

  // Cross beams
  for (const cx of [-frameHalfL + 0.3, -3.15, 0, 3.15, frameHalfL - 0.3]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, frameHalfW * 2 + 0.3), mats.jacketYellow);
    cross.position.set(cx, beamY, 0);
    davit.add(cross);
  }

  // Vertical corner stanchions
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = makeCylinderBetween(
        new THREE.Vector3(sx * (frameHalfL - 0.35), walkY - 0.2, sz * frameHalfW),
        new THREE.Vector3(sx * (frameHalfL - 0.35), beamY, sz * frameHalfW),
        0.16,
        0.16,
        mats.jacketYellow,
        10
      );
      if (col) davit.add(col);
    }
  }

  // Gravity davit arms, sheaves & falls
  for (const hx of hookXs) {
    const armVert = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.3, 0.46), mats.jacketYellow);
    armVert.position.set(hx, beamY - 1.1, -frameHalfW + 0.2);
    davit.add(armVert);

    const armBoom = makeCylinderBetween(
      new THREE.Vector3(hx, beamY - 0.4, -frameHalfW + 0.2),
      new THREE.Vector3(hx, beamY - 0.75, 0),
      0.16,
      0.19,
      mats.jacketYellow,
      8
    );
    if (armBoom) davit.add(armBoom);

    const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 14), mats.steelDark);
    sheave.rotation.z = Math.PI / 2;
    sheave.position.set(hx, beamY - 0.85, 0);
    davit.add(sheave);

    for (const wOff of [-0.045, 0.045]) {
      const fall = makeCylinderBetween(
        new THREE.Vector3(hx + wOff, beamY - 0.85, 0),
        new THREE.Vector3(hx + wOff, hookTopY + 0.05, 0),
        0.022,
        0.022,
        mats.steelDark,
        6
      );
      if (fall) davit.add(fall);
    }

    const lead = makeCylinderBetween(
      new THREE.Vector3(hx, beamY - 0.75, 0),
      new THREE.Vector3(0, beamY + 0.55, -0.35),
      0.02,
      0.02,
      mats.steelDark,
      6
    );
    if (lead) davit.add(lead);
  }

  // Central winch assembly mounted on top of the frame
  const winchGroup = new THREE.Group();
  winchGroup.position.set(0, beamY + 0.55, -0.35);

  const winchBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 1.3), mats.steelDark);
  winchBase.position.y = -0.35;
  winchGroup.add(winchBase);

  const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.25, 16), mats.steelDark);
  winchDrum.rotation.z = Math.PI / 2;
  winchGroup.add(winchDrum);

  for (const fx of [-0.62, 0.62]) {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.06, 16), mats.steelMid);
    flange.rotation.z = Math.PI / 2;
    flange.position.x = fx;
    winchGroup.add(flange);
  }

  const brakeBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 0.85), mats.jacketYellow);
  brakeBox.position.set(0.95, 0.0, 0);
  winchGroup.add(brakeBox);

  davit.add(winchGroup);

  // End boarding walkways with WHITE handrails and mounted orange lifebuoy rings
  function addEndWalkway(xPos) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, frameHalfW * 2), mats.deckPlate);
    deck.position.set(xPos, walkY, 0);
    davit.add(deck);

    const railX = xPos + (xPos > 0 ? 0.52 : -0.52);
    for (const h of [0.55, 1.05]) {
      const r = makeCylinderBetween(
        new THREE.Vector3(railX, walkY + h, -frameHalfW + 0.05),
        new THREE.Vector3(railX, walkY + h, frameHalfW - 0.05),
        0.032,
        0.032,
        whiteTrimMat,
        6
      );
      if (r) davit.add(r);
    }
    for (const pz of [-frameHalfW + 0.1, -0.7, 0.7, frameHalfW - 0.1]) {
      const post = makeCylinderBetween(
        new THREE.Vector3(railX, walkY + 0.08, pz),
        new THREE.Vector3(railX, walkY + 1.08, pz),
        0.03,
        0.03,
        whiteTrimMat,
        6
      );
      if (post) davit.add(post);
    }

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 10, 18), boatOrangeMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(railX + (xPos > 0 ? 0.11 : -0.11), walkY + 0.68, 0.9);
    davit.add(ring);
  }

  addEndWalkway(-frameHalfL + 0.35);
  addEndWalkway(frameHalfL - 0.35);

  group.add(davit);

  return group;
}