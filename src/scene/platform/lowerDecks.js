import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMaterials } from './materials.js';

/**
 * Builds dense lower-deck equipment and pipework on the Main Deck (y = 25 m)
 * and Cellar Deck (y = 15 m):
 *   - Wellbay with 2 x 6 Christmas trees under the derricks + production manifold
 *   - Two dense E-W pipe racks (14 parallel pipes each) on portal frames every 5 m
 *   - Pig launcher & pig receiver barrels on the cellar deck near the riser bay
 *   - Pump & compressor skids on the main deck connected to the pipe rack
 *   - Vertical pipe bundles (5-6 pipes each) clamped to deck columns
 *   - Ladder-style cable trays beneath both decks
 *   - InstancedMesh valves, flanges, clamps, rack frames, tray rungs, tree parts
 *   - Straight pipes and bends merged per material via mergeGeometries
 *
 * Uses platform world origin (0, 0, 0) at sea level (y = 0).
 * Triangle count estimate: ~28,000-35,000 (well under the 80,000 budget).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createLowerDecks(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'LowerDecksEquipmentAndPipework';

  // Local colour-coded materials (MeshStandardMaterial only)
  const pipeMats = {
    silver: new THREE.MeshStandardMaterial({
      color: 0xaab2ba,
      roughness: 0.42,
      metalness: 0.72,
    }),
    gasYellow: new THREE.MeshStandardMaterial({
      color: 0xe6b800,
      roughness: 0.44,
      metalness: 0.38,
    }),
    waterGreen: new THREE.MeshStandardMaterial({
      color: 0x2e8540,
      roughness: 0.48,
      metalness: 0.32,
    }),
    fireRed: new THREE.MeshStandardMaterial({
      color: 0xc92a2a,
      roughness: 0.44,
      metalness: 0.35,
    }),
    vesselWhite: new THREE.MeshStandardMaterial({
      color: 0xe0e3e6,
      roughness: 0.46,
      metalness: 0.28,
    }),
    treeGrey: new THREE.MeshStandardMaterial({
      color: 0x626b73,
      roughness: 0.52,
      metalness: 0.65,
    }),
    traySteel: new THREE.MeshStandardMaterial({
      color: 0x768088,
      roughness: 0.62,
      metalness: 0.58,
    }),
  };

  // Merge buckets for straight pipes & bends per material
  const pipeBuckets = {
    silver: [],
    gasYellow: [],
    waterGreen: [],
    fireRed: [],
  };

  // InstancedMesh transform arrays
  const flangeMats = [];
  const clampMats = [];
  const valveWheelMats = [];
  const valveBodyMats = [];
  const rackLegMats = [];
  const rackBeamMats = [];
  const trayRungMats = [];

  // Christmas tree instanced sub-parts
  const treeSpoolMats = [];
  const treeBlockMats = [];
  const treeFlangeMats = [];
  const treeWheelMats = [];

  const Y_UP = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();
  const tmpQuat = new THREE.Quaternion();

  function prepForMerge(geom) {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return g;
  }

  function pushPipe(p1, p2, radius, bucketName, radialSegs = 8) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.04) return;
    const geom = new THREE.CylinderGeometry(radius, radius, len, radialSegs, 1);
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    tmpQuat.setFromUnitVectors(Y_UP, dir.clone().normalize());
    geom.applyMatrix4(new THREE.Matrix4().compose(mid, tmpQuat, new THREE.Vector3(1, 1, 1)));
    pipeBuckets[bucketName].push(prepForMerge(geom));
  }

  function pushBend(pIn, pCorner, pOut, radius, bucketName) {
    const curve = new THREE.QuadraticBezierCurve3(pIn, pCorner, pOut);
    const geom = new THREE.TubeGeometry(curve, 6, radius, 8, false);
    pipeBuckets[bucketName].push(prepForMerge(geom));
  }

  function recordFlange(pos, dir, radius) {
    tmpQuat.setFromUnitVectors(Y_UP, dir.clone().normalize());
    dummy.position.copy(pos);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(radius * 1.48, 0.12, radius * 1.48);
    dummy.updateMatrix();
    flangeMats.push(dummy.matrix.clone());
  }

  function recordClamp(pos, dir, radius) {
    tmpQuat.setFromUnitVectors(Y_UP, dir.clone().normalize());
    dummy.position.copy(pos);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(radius * 1.28, 0.2, radius * 1.28);
    dummy.updateMatrix();
    clampMats.push(dummy.matrix.clone());
  }

  function recordValve(pos, dir, radius, axis = Y_UP) {
    tmpQuat.setFromUnitVectors(Y_UP, dir.clone().normalize());
    dummy.position.copy(pos);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(radius * 1.4, radius * 2.2, radius * 1.4);
    dummy.updateMatrix();
    valveBodyMats.push(dummy.matrix.clone());

    tmpQuat.setFromUnitVectors(Y_UP, axis.clone().normalize());
    dummy.position.copy(pos).addScaledVector(axis, radius + 0.22);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    valveWheelMats.push(dummy.matrix.clone());
  }

  function addPipeRoute(waypoints, radius, bucketName, opts = {}) {
    const bendR = opts.bendR ?? Math.min(0.75, Math.max(0.35, radius * 2.5));
    const flangeStep = opts.flangeStep ?? 10.0;
    const pts = waypoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    if (pts.length < 2) return;

    const segS = [];
    const segE = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = a.distanceTo(b);
      const dir = new THREE.Vector3().subVectors(b, a).normalize();
      segS.push(a.clone().addScaledVector(dir, i === 0 ? 0 : Math.min(bendR, len * 0.4)));
      segE.push(b.clone().addScaledVector(dir, i === pts.length - 2 ? 0 : Math.min(bendR, len * 0.4)));
    }

    for (let i = 0; i < segS.length; i++) {
      const s = segS[i];
      const e = segE[i];
      const len = s.distanceTo(e);
      if (len > 0.05) {
        const dir = new THREE.Vector3().subVectors(e, s).normalize();
        pushPipe(s, e, radius, bucketName);

        if (len > 2.5) {
          recordFlange(s, dir, radius);
          recordFlange(e, dir, radius);
          const count = Math.floor(len / flangeStep);
          for (let k = 1; k < count; k++) {
            recordFlange(new THREE.Vector3().lerpVectors(s, e, k / count), dir, radius);
          }
        }
      }
      if (i < segS.length - 1) {
        pushBend(segE[i], pts[i + 1], segS[i + 1], radius, bucketName);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 1. WELLBAY (Main Deck, y = 25 m) — 2 Rows of 6 Christmas Trees + Manifold
  //    Straddles column x = 18.5 so no tree overlaps any structural column.
  // ---------------------------------------------------------------------------
  const yMain = 25.0;
  const treeXs = [10.5, 13.0, 15.5, 20.5, 23.0, 25.5]; // GUESS
  const treeZs = [-12.2, -15.0]; // GUESS
  const manifoldZ = -10.4; // GUESS
  const manifoldY = yMain + 1.85;

  // Long horizontal production manifold header (0.50 m diameter / r = 0.25)
  pushPipe(
    new THREE.Vector3(9.5, manifoldY, manifoldZ),
    new THREE.Vector3(26.5, manifoldY, manifoldZ),
    0.25,
    'silver',
    12
  );
  // Manifold end caps / flanges & support legs
  for (const fx of [9.6, 14.5, 19.5, 26.4]) {
    recordFlange(new THREE.Vector3(fx, manifoldY, manifoldZ), new THREE.Vector3(1, 0, 0), 0.25);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, manifoldY - yMain, 0.34), mats.steelDark);
    leg.position.set(fx, yMain + (manifoldY - yMain) / 2, manifoldZ);
    group.add(leg);
  }
  // Connect manifold east end down into the main-deck pipe rack (z = 11.8)
  addPipeRoute([
    [26.5, manifoldY, manifoldZ],
    [26.5, manifoldY + 1.8, manifoldZ],
    [26.5, manifoldY + 1.8, 12.2],
    [25.5, yMain + 3.25, 12.2],
  ], 0.22, 'silver', { bendR: 0.65 });

  // Place 12 Christmas trees (~3.0 m tall) and flowlines into the manifold
  for (const tz of treeZs) {
    for (const tx of treeXs) {
      // Main vertical wellhead spool (y = 25.0..28.0)
      dummy.position.set(tx, yMain + 1.5, tz);
      dummy.quaternion.identity();
      dummy.scale.set(0.28, 3.0, 0.28);
      dummy.updateMatrix();
      treeSpoolMats.push(dummy.matrix.clone());

      // Stacked master & wing valve blocks (3 per tree)
      for (const vy of [0.85, 1.65, 2.35]) {
        dummy.position.set(tx, yMain + vy, tz);
        dummy.quaternion.identity();
        dummy.scale.set(0.56, 0.42, 0.56);
        dummy.updateMatrix();
        treeBlockMats.push(dummy.matrix.clone());

        // Flanges framing each valve block
        dummy.position.set(tx, yMain + vy + 0.26, tz);
        dummy.scale.set(0.36, 0.08, 0.36);
        dummy.updateMatrix();
        treeFlangeMats.push(dummy.matrix.clone());
      }

      // Side handwheels on lower master & upper wing valves
      for (const [wy, wxOff] of [[1.65, 0.48], [2.35, -0.48]]) {
        dummy.position.set(tx + wxOff, yMain + wy, tz);
        dummy.quaternion.setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        treeWheelMats.push(dummy.matrix.clone());
      }

      // Side outlet flowline connecting each Christmas tree to the manifold
      const outY = tz === treeZs[0] ? manifoldY : manifoldY + 0.55;
      addPipeRoute([
        [tx, yMain + 1.85, tz + 0.26],
        [tx, outY, tz + 0.9],
        [tx, outY, manifoldZ],
        [tx, manifoldY, manifoldZ],
      ], 0.10, 'silver', { bendR: 0.3 });
      recordValve(new THREE.Vector3(tx, outY, manifoldZ - 0.85), new THREE.Vector3(0, 0, 1), 0.10);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. DENSE EAST-WEST PIPE RACKS (Main Deck y = 25 & Cellar Deck y = 15)
  //    14 parallel pipes of mixed sizes (0.15-0.50 m dia) on steel frames / 5 m
  // ---------------------------------------------------------------------------
  function buildDensePipeRack(yDeck, zCenter, xMin, xMax) {
    const rackHalfW = 2.05; // 4.1 m wide rack
    const yTier1 = yDeck + 3.05; // lower tier
    const yTier2 = yDeck + 4.05; // upper tier

    // Steel portal rack frames spaced every 5 m
    for (let rx = xMin; rx <= xMax; rx += 5.0) {
      for (const sz of [-1, 1]) {
        dummy.position.set(rx, yDeck + 2.15, zCenter + sz * rackHalfW);
        dummy.quaternion.identity();
        dummy.scale.set(0.22, 4.3, 0.22);
        dummy.updateMatrix();
        rackLegMats.push(dummy.matrix.clone());
      }
      for (const ty of [yTier1 - 0.14, yTier2 - 0.14]) {
        dummy.position.set(rx, ty, zCenter);
        dummy.quaternion.identity();
        dummy.scale.set(0.24, 0.22, rackHalfW * 2 + 0.36);
        dummy.updateMatrix();
        rackBeamMats.push(dummy.matrix.clone());
      }
    }

    // 14 parallel pipes (7 lower tier, 7 upper tier)
    const lowerSpecs = [
      { r: 0.25, m: 'silver' },     // 0.50 m oil export
      { r: 0.22, m: 'silver' },     // 0.44 m production
      { r: 0.18, m: 'gasYellow' },  // 0.36 m gas header
      { r: 0.16, m: 'waterGreen' }, // 0.32 m cooling water
      { r: 0.20, m: 'silver' },     // 0.40 m test header
      { r: 0.14, m: 'fireRed' },    // 0.28 m firewater
      { r: 0.15, m: 'silver' },     // 0.30 m drain / utility
    ];
    const upperSpecs = [
      { r: 0.16, m: 'gasYellow' },  // 0.32 m fuel gas
      { r: 0.12, m: 'silver' },     // 0.24 m chemical
      { r: 0.14, m: 'waterGreen' }, // 0.28 m injection water
      { r: 0.09, m: 'silver' },     // 0.18 m instrument
      { r: 0.18, m: 'silver' },     // 0.36 m condensate
      { r: 0.08, m: 'gasYellow' },  // 0.16 m vent line
      { r: 0.11, m: 'fireRed' },    // 0.22 m deluge branch
    ];

    const zOffsets = [-1.62, -1.08, -0.54, 0.0, 0.54, 1.08, 1.62];
    const len = xMax - xMin;
    const midX = (xMin + xMax) / 2;

    for (let i = 0; i < 7; i++) {
      const pz = zCenter + zOffsets[i];
      for (const [tierY, spec] of [[yTier1, lowerSpecs[i]], [yTier2, upperSpecs[i]]]) {
        const py = tierY + spec.r;
        pushPipe(new THREE.Vector3(xMin - 0.5, py, pz), new THREE.Vector3(xMax + 0.5, py, pz), spec.r, spec.m, 8);

        // Pipe clamps at every second frame (10 m spacing) + flanges
        for (let cx = xMin + 5; cx < xMax; cx += 10) {
          recordClamp(new THREE.Vector3(cx, py, pz), new THREE.Vector3(1, 0, 0), spec.r);
        }
        recordFlange(new THREE.Vector3(midX - len * 0.25, py, pz), new THREE.Vector3(1, 0, 0), spec.r);
        recordFlange(new THREE.Vector3(midX + len * 0.25, py, pz), new THREE.Vector3(1, 0, 0), spec.r);
      }
    }
  }

  buildDensePipeRack(yMain, 13.8, -26.0, 26.0);  // Main deck rack (z = 11.75..15.85) // GUESS
  buildDensePipeRack(15.0, 13.2, -26.0, 26.0);   // Cellar deck rack (z = 11.15..15.25) // GUESS

  // ---------------------------------------------------------------------------
  // 3. PIG LAUNCHER & PIG RECEIVER (Cellar Deck, y = 15 m, near riser bay)
  //    Horizontal barrels ~8 m long, 0.80 m dia (r = 0.40) with closure door
  // ---------------------------------------------------------------------------
  const yCellar = 15.0;
  function addPigTrap(cx, cz, label) {
    const trap = new THREE.Group();
    trap.name = label;
    const r = 0.40; // 0.80 m dia // GUESS
    const len = 8.0; // GUESS
    const cy = yCellar + 1.35;

    // Horizontal pressure barrel
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, len, 16),
      pipeMats.vesselWhite
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(cx, cy, cz);
    trap.add(barrel);

    // Round hinged closure door on the west end
    const door = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.18, r * 1.18, 0.22, 16),
      mats.steelDark
    );
    door.rotation.z = Math.PI / 2;
    door.position.set(cx - len / 2 - 0.11, cy, cz);
    trap.add(door);

    // Hinge bracket on closure door
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.22), mats.safetyYellow);
    hinge.position.set(cx - len / 2 - 0.08, cy, cz + r * 1.12);
    trap.add(hinge);

    // Twin saddle supports anchored to cellar deck
    for (const sx of [-2.4, 2.4]) {
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.45, cy - yCellar - r * 0.65, r * 1.65), mats.steelDark);
      saddle.position.set(cx + sx, yCellar + (cy - yCellar - r * 0.65) / 2, cz);
      trap.add(saddle);
    }

    // End pipe flange & valve running east toward the jacket risers
    const outletX = cx + len / 2;
    recordFlange(new THREE.Vector3(outletX, cy, cz), new THREE.Vector3(1, 0, 0), 0.22);
    recordValve(new THREE.Vector3(outletX + 1.4, cy, cz), new THREE.Vector3(1, 0, 0), 0.20);
    group.add(trap);

    return new THREE.Vector3(outletX, cy, cz);
  }

  const pigL = addPigTrap(-16.0, -12.2, 'PigLauncher'); // GUESS
  const pigR = addPigTrap(-16.0, -16.0, 'PigReceiver'); // GUESS

  // Smooth pipework routing from pig traps toward the jacket riser cluster (-6.0, -3.0)
  addPipeRoute([
    [pigL.x, pigL.y, pigL.z],
    [-6.0, pigL.y, pigL.z],
    [-6.0, pigL.y, -3.0],
    [-6.0, yCellar, -3.0],
  ], 0.20, 'silver', { bendR: 0.65 });

  addPipeRoute([
    [pigR.x, pigR.y, pigR.z],
    [-4.2, pigR.y, pigR.z],
    [-4.2, pigR.y, -3.0],
    [-4.2, yCellar, -3.0],
  ], 0.20, 'gasYellow', { bendR: 0.65 });

  // ---------------------------------------------------------------------------
  // 4. PUMPS & COMPRESSORS (Main Deck, y = 25 m) + Connections to Rack
  // ---------------------------------------------------------------------------
  function addMachinerySkid(cx, cz, w, d, connectZ, bucketName) {
    const skid = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), mats.steelDark);
    base.position.set(cx, yMain + 0.14, cz);
    skid.add(base);

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, w * 0.36, 12), pipeMats.treeGrey);
    motor.rotation.z = Math.PI / 2;
    motor.position.set(cx - w * 0.2, yMain + 0.85, cz);
    skid.add(motor);

    const pump = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 1.15, d * 0.54), pipeMats.vesselWhite);
    pump.position.set(cx + w * 0.22, yMain + 0.85, cz);
    skid.add(pump);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, 0.45, 0.48), mats.safetyYellow);
    guard.position.set(cx + w * 0.01, yMain + 0.82, cz);
    skid.add(guard);

    group.add(skid);

    // Connect pump discharge up to the main-deck pipe rack
    addPipeRoute([
      [cx + w * 0.22, yMain + 1.42, cz],
      [cx + w * 0.22, yMain + 3.25, cz],
      [cx + w * 0.22, yMain + 3.25, connectZ],
    ], 0.14, bucketName, { bendR: 0.45 });
  }

  addMachinerySkid(-19.5,  4.5, 4.6, 2.8, 12.18, 'silver');     // GUESS
  addMachinerySkid(-19.5, -4.5, 4.6, 2.8, 12.72, 'waterGreen'); // GUESS
  addMachinerySkid( 14.5,  4.0, 4.6, 2.8, 13.26, 'silver');     // GUESS
  addMachinerySkid( 21.5,  4.0, 4.6, 2.8, 13.80, 'gasYellow');  // GUESS

  // ---------------------------------------------------------------------------
  // 5. VERTICAL PIPE BUNDLES (5-6 pipes each, y = 15 -> 35 m, clamped to columns)
  // ---------------------------------------------------------------------------
  const bundleConfigs = [
    { x:  27.2, z: -16.0, alongZ: true,  count: 6 },
    { x:  27.2, z:  16.0, alongZ: true,  count: 6 },
    { x: -27.2, z:  16.0, alongZ: true,  count: 6 },
    { x: -27.2, z: -16.0, alongZ: true,  count: 6 },
    { x:   9.0, z: -22.2, alongZ: false, count: 5 },
    { x:  -9.0, z: -22.2, alongZ: false, count: 5 },
  ]; // GUESS

  const bundlePalette = ['silver', 'silver', 'gasYellow', 'waterGreen', 'fireRed', 'silver'];

  for (const cfg of bundleConfigs) {
    for (let i = 0; i < cfg.count; i++) {
      const off = (i - (cfg.count - 1) / 2) * 0.48;
      const px = cfg.alongZ ? cfg.x : cfg.x + off;
      const pz = cfg.alongZ ? cfg.z + off : cfg.z;
      const r = i === 0 ? 0.16 : 0.12;
      const matKey = bundlePalette[i % bundlePalette.length];

      pushPipe(new THREE.Vector3(px, yCellar, pz), new THREE.Vector3(px, 35.0, pz), r, matKey, 8);
      for (const cy of [18.5, 22.0, 28.5, 32.0]) {
        recordClamp(new THREE.Vector3(px, cy, pz), Y_UP, r);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 6. LADDER-STYLE CABLE TRAYS UNDER BOTH DECKS (y = 22.9 & y = 12.9)
  // ---------------------------------------------------------------------------
  function buildCableTray(yPos, zPos, xMin, xMax, width = 0.72) {
    const len = xMax - xMin;
    const midX = (xMin + xMax) / 2;

    // Twin side rail channels
    for (const sz of [-width / 2, width / 2]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.14, 0.05),
        pipeMats.traySteel
      );
      rail.position.set(midX, yPos, zPos + sz);
      group.add(rail);
    }

    // Ladder rungs every 0.85 m (InstancedMesh)
    for (let rx = xMin + 0.4; rx < xMax; rx += 0.85) {
      dummy.position.set(rx, yPos - 0.04, zPos);
      dummy.quaternion.identity();
      dummy.scale.set(0.08, 0.04, width);
      dummy.updateMatrix();
      trayRungMats.push(dummy.matrix.clone());
    }
  }

  buildCableTray(22.9,  16.8, -26.0, 26.0, 0.75); // Main deck underside cable tray // GUESS
  buildCableTray(22.9, -18.0, -24.0, 24.0, 0.65); // Main deck north tray // GUESS
  buildCableTray(12.9,  16.2, -26.0, 26.0, 0.75); // Cellar deck underside cable tray // GUESS

  // ---------------------------------------------------------------------------
  // 7. Merge Static Pipes & Build InstancedMeshes
  // ---------------------------------------------------------------------------
  for (const key of Object.keys(pipeBuckets)) {
    const list = pipeBuckets[key];
    if (!list.length) continue;
    const merged = mergeGeometries(list, false);
    if (merged) {
      const mesh = new THREE.Mesh(merged, pipeMats[key]);
      mesh.name = `LowerDeckPipes_${key}`;
      group.add(mesh);
    }
  }

  function addInstanced(geom, mat, matrices, name) {
    if (!matrices.length) return;
    const inst = new THREE.InstancedMesh(geom, mat, matrices.length);
    inst.name = name;
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  addInstanced(new THREE.CylinderGeometry(1, 1, 1, 10), mats.steelDark, flangeMats, 'LowerFlanges');
  addInstanced(new THREE.CylinderGeometry(1, 1, 1, 8), mats.steelDark, clampMats, 'LowerClamps');
  addInstanced(new THREE.BoxGeometry(1, 1, 1), mats.steelMid, valveBodyMats, 'LowerValveBodies');
  addInstanced(new THREE.TorusGeometry(0.20, 0.038, 6, 10), pipeMats.fireRed, valveWheelMats, 'LowerValveWheels');
  addInstanced(new THREE.BoxGeometry(1, 1, 1), mats.steelDark, rackLegMats, 'RackLegs');
  addInstanced(new THREE.BoxGeometry(1, 1, 1), mats.steelDark, rackBeamMats, 'RackBeams');
  addInstanced(new THREE.BoxGeometry(1, 1, 1), pipeMats.traySteel, trayRungMats, 'CableTrayRungs');

  // Christmas tree instanced sub-parts
  addInstanced(new THREE.CylinderGeometry(1, 1, 1, 10), pipeMats.treeGrey, treeSpoolMats, 'TreeSpools');
  addInstanced(new THREE.BoxGeometry(1, 1, 1), mats.steelDark, treeBlockMats, 'TreeValveBlocks');
  addInstanced(new THREE.CylinderGeometry(1, 1, 1, 10), mats.steelMid, treeFlangeMats, 'TreeFlanges');
  addInstanced(new THREE.TorusGeometry(0.18, 0.035, 6, 10), pipeMats.fireRed, treeWheelMats, 'TreeHandwheels');

  return group;
}