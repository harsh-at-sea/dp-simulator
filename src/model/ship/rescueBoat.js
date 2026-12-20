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

function createBowNameTexture(text = 'AEMA FRC') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createReflectiveTapeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1e293b';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 12, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

/**
 * Half-breadth of the 5.0 m x 2.1 m FRC hull at station z (bow at -2.5, stern at +2.5).
 */
function getFrcHalfBeam(z, y = 0.45) {
  const halfLen = 2.5;
  const u = Math.max(0, Math.min(1, (halfLen - z) / (halfLen * 2))); // 0 stern -> 1 bow
  const plan = Math.pow(1 - Math.pow(u, 2.2), 0.55);
  const flare = y > 0.35 ? 1 + 0.12 * u : 1.0; // GUESS
  return Math.max(0.06, 1.05 * plan * flare);
}

/**
 * Builds the lofted deep-V GRP hull (origin y = 0 at keel bottom centre).
 */
function buildLoftedHull(mat) {
  const zStern = 2.5;
  const zBow = -2.5;
  const zSegs = 24;
  const stations = [];

  for (let i = 0; i <= zSegs; i++) {
    const t = i / zSegs;
    const z = zStern + (zBow - zStern) * t;
    const keelY = 0.0 + 0.55 * Math.pow(t, 2.6); // rises smoothly into bow
    const sheerY = 0.88 + 0.34 * Math.pow(t, 2.2); // GUESS slightly raised bow
    const hb = getFrcHalfBeam(z, 0.65);

    // 7 points per half-section: keel, chine, mid-side, gunwale
    stations.push([
      { x: 0, y: keelY, z },
      { x: hb * 0.58, y: keelY + 0.28, z },
      { x: hb * 0.96, y: keelY + 0.56, z },
      { x: hb, y: sheerY, z },
    ]);
  }

  const positions = [];
  const indices = [];
  const ptsPerSide = 4;
  const ringLen = ptsPerSide * 2 - 1;

  for (const st of stations) {
    for (let i = ptsPerSide - 1; i >= 0; i--) {
      positions.push(-st[i].x, st[i].y, st[i].z);
    }
    for (let i = 1; i < ptsPerSide; i++) {
      positions.push(st[i].x, st[i].y, st[i].z);
    }
  }

  for (let s = 0; s < zSegs; s++) {
    const r0 = s * ringLen;
    const r1 = (s + 1) * ringLen;
    for (let i = 0; i < ringLen - 1; i++) {
      const a = r0 + i;
      const b = r0 + i + 1;
      const c = r1 + i + 1;
      const d = r1 + i;
      indices.push(a, b, c, a, c, d);
    }
  }

  // Transom closing face
  const sternBase = 0;
  const sternCenter = positions.length / 3;
  positions.push(0, 0.55, zStern);
  for (let i = 0; i < ringLen - 1; i++) {
    indices.push(sternCenter, sternBase + i + 1, sternBase + i);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const hullMesh = new THREE.Mesh(geom, mat);
  hullMesh.name = 'frcHull';
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  return hullMesh;
}

/**
 * Builds the rigid inflatable/foam collar, rub strake, grab lines, and spray rails.
 */
function buildCollarAndStrakes(mats) {
  const g = new THREE.Group();
  g.name = 'frcCollarAndStrakes';

  const collarPts = [];
  const rubPts = [];
  const grabPts = [];
  const steps = 36;

  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const z = Math.cos(a) * 2.42;
    const bowFactor = Math.max(0, -z / 2.42);
    const hb = getFrcHalfBeam(z, 0.72) * (z > 2.2 ? 0.85 : 1.0);
    const x = Math.sin(a) * hb;
    const yCollar = 0.96 + 0.24 * Math.pow(bowFactor, 1.5);

    collarPts.push(new THREE.Vector3(x, yCollar, z));
    rubPts.push(new THREE.Vector3(x * 1.03, yCollar - 0.04, z));
    grabPts.push(new THREE.Vector3(x * 1.05, yCollar + 0.09, z));
  }

  const collarCurve = new THREE.CatmullRomCurve3(collarPts, true);
  const collar = new THREE.Mesh(
    new THREE.TubeGeometry(collarCurve, 48, 0.22, 12, true),
    mats.rubber
  );
  collar.castShadow = true;
  g.add(collar);

  const rubStrake = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rubPts, true), 48, 0.045, 8, true),
    mats.rescueOrange
  );
  const grabLine = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(grabPts, true), 48, 0.02, 6, true),
    mats.superstructureWhite
  );
  g.add(rubStrake, grabLine);

  // Grab loops along both sides (InstancedMesh)
  const loopCount = 16;
  const loops = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.06, 0.015, 6, 10),
    mats.superstructureWhite,
    loopCount
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < loopCount; i++) {
    const side = i < loopCount / 2 ? -1 : 1;
    const k = i % (loopCount / 2);
    const z = -1.7 + k * 0.5; // Claude fix: k * 0.85 put the last loops up to 1.8 m behind the stern
    const x = side * (getFrcHalfBeam(z, 0.72) + 0.19);
    dummy.position.set(x, 1.05, z);
    dummy.rotation.set(0, Math.PI * 0.5, 0);
    dummy.updateMatrix();
    loops.setMatrixAt(i, dummy.matrix);
  }
  loops.instanceMatrix.needsUpdate = true;
  g.add(loops);

  // Spray rails along hull flanks
  const railParts = [];
  for (const side of [-1, 1]) {
    const pts = [];
    for (let z = 1.9; z >= -2.1; z -= 0.5) {
      pts.push(new THREE.Vector3(side * (getFrcHalfBeam(z, 0.45) + 0.03), 0.52, z));
    }
    railParts.push(prepForMerge(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.035, 6, false)));
  }
  g.add(new THREE.Mesh(mergeGeometries(railParts, false), mats.rescueOrange));

  return g;
}

/**
 * Creates the Fast Rescue Craft ('rescueBoat'), origin at centre of keel bottom (y = 0),
 * overall height <= 2.6 m above keel, with 'liftPoint' at the single-point lifting ring.
 */
export function createRescueBoat() {
  const mats = createShipMaterials();
  const boat = new THREE.Group();
  boat.name = 'rescueBoat';

  // 1. Rigid deep-V orange hull & collar
  boat.add(buildLoftedHull(mats.rescueOrange));
  boat.add(buildCollarAndStrakes(mats));

  // Inner deck floor
  const deckFloor = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 4.1), mats.darkSteel);
  deckFloor.position.set(0, 0.76, 0.05);
  boat.add(deckFloor);

  // 2. Steering console amidships (windscreen, wheel, throttle, compass)
  const consoleGroup = new THREE.Group();
  consoleGroup.name = 'frcConsole';
  consoleGroup.position.set(0, 0.82, -0.35);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.58), mats.superstructureWhite);
  body.position.y = 0.36;
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.38, 0.05), mats.cabGlass);
  screen.position.set(0, 0.9, -0.24);
  screen.rotation.x = -0.22;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 14), mats.darkSteel);
  wheel.position.set(0, 0.76, 0.12);
  wheel.rotation.x = 0.45;
  const throttle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.08), mats.safetyYellow);
  throttle.position.set(0.26, 0.78, 0.06);
  const compass = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), mats.safetyYellow);
  compass.position.set(-0.22, 0.75, 0.06);
  consoleGroup.add(body, screen, wheel, throttle, compass);
  boat.add(consoleGroup);

  // 3. Three jockey seats behind console
  const seatParts = [];
  for (const z of [0.35, 0.95, 1.55]) {
    const ped = new THREE.CylinderGeometry(0.08, 0.11, 0.36, 8);
    ped.translate(0, 1.0, z);
    const pad = new THREE.BoxGeometry(0.46, 0.14, 0.42);
    pad.translate(0, 1.24, z);
    const bolster = new THREE.BoxGeometry(0.42, 0.18, 0.12);
    bolster.translate(0, 1.38, z + 0.15);
    seatParts.push(prepForMerge(ped), prepForMerge(pad), prepForMerge(bolster));
  }
  boat.add(new THREE.Mesh(mergeGeometries(seatParts, false), mats.rubber));

  // 4. Compact radar arch (kept <= 2.55 m above keel so davit hook fits under 3.0 m ceiling)
  const archGroup = new THREE.Group();
  archGroup.name = 'frcRadarArch';
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.92, 1.02, 1.88),
    new THREE.Vector3(-0.78, 2.05, 1.62),
    new THREE.Vector3(0.0, 2.26, 1.52),
    new THREE.Vector3(0.78, 2.05, 1.62),
    new THREE.Vector3(0.92, 1.02, 1.88),
  ]);
  const archTube = new THREE.Mesh(
    new THREE.TubeGeometry(archCurve, 24, 0.065, 8, false),
    mats.superstructureWhite
  );
  archGroup.add(archTube);

  // Self-righting bag on arch + radar reflector + nav/flashing lights
  const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.85, 6, 12).rotateZ(Math.PI / 2), mats.rescueOrange);
  bag.position.set(0, 2.38, 1.52);
  const reflector = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.chromeRod);
  reflector.position.set(0.42, 2.42, 1.52);
  const navLight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd166, emissiveIntensity: 0.7 })
  );
  navLight.position.set(-0.42, 2.4, 1.52);
  archGroup.add(bag, reflector, navLight);
  boat.add(archGroup);

  // 5. Outboard engine on transom (cowling, leg, propeller)
  const obGroup = new THREE.Group();
  obGroup.name = 'frcOutboard';
  // Claude fix: the boat must fit the 5.06 m between the recess cheek walls, so the outboard is
  // shown TILTED UP (as it is stowed on a davit), which shortens the boat by about 0.3 m.
  obGroup.position.set(0, 1.05, 2.3);
  obGroup.rotation.x = 1.1;
  const cowling = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.62), mats.rubber);
  cowling.position.set(0, 0.25, 0);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.24), mats.darkSteel);
  leg.position.set(0, -0.28, 0.06);
  const prop = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 6).rotateX(Math.PI / 2), mats.chromeRod);
  prop.position.set(0, -0.52, 0.22);
  obGroup.add(cowling, leg, prop);
  boat.add(obGroup);

  // 6. Single-point lifting frame (4 slings to top ring above CG) + 'liftPoint' marker
  const liftFrame = new THREE.Group();
  liftFrame.name = 'frcLiftingFrame';
  const ringPos = new THREE.Vector3(0, 2.45, 0.05);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 16), mats.safetyYellow);
  ring.rotation.x = Math.PI / 2;
  ring.position.copy(ringPos);
  liftFrame.add(ring);

  const slingCorners = [
    new THREE.Vector3(-0.62, 1.15, -1.15),
    new THREE.Vector3(0.62, 1.15, -1.15),
    new THREE.Vector3(-0.62, 1.15, 1.25),
    new THREE.Vector3(0.62, 1.15, 1.25),
  ];
  const upY = new THREE.Vector3(0, 1, 0);
  for (const c of slingCorners) {
    const dir = new THREE.Vector3().subVectors(ringPos, c);
    const len = dir.length();
    const sling = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 6), mats.wireRope);
    sling.position.copy(c).addScaledVector(dir, 0.5);
    sling.quaternion.setFromUnitVectors(upY, dir.normalize());
    liftFrame.add(sling);
  }
  boat.add(liftFrame);

  const liftPoint = new THREE.Object3D();
  liftPoint.name = 'liftPoint';
  liftPoint.position.copy(ringPos);
  boat.add(liftPoint);

  // 7. Boarding ladder (port aft) + bow painter line
  const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.42), mats.safetyYellow);
  ladder.position.set(-1.08, 0.86, 1.75);
  boat.add(ladder);

  const painterCurve = new THREE.CatmullRomCurve3([
    // Claude fix: the painter ran 0.7 m past the bow into the recess wall; now coiled on the bow
    new THREE.Vector3(0, 1.22, -2.3),
    new THREE.Vector3(0.18, 1.12, -2.1),
    new THREE.Vector3(0.3, 1.02, -1.85),
  ]);
  boat.add(new THREE.Mesh(new THREE.TubeGeometry(painterCurve, 10, 0.018, 6, false), mats.superstructureWhite));

  // 8. Retro-reflective tape & "AEMA FRC" decals on both bow sides
  const tapeTex = createReflectiveTapeTexture();
  const tapeMat = new THREE.MeshStandardMaterial({
    map: tapeTex,
    roughness: 0.25,
    metalness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const nameTex = createBowNameTexture('AEMA FRC');
  const nameMat = new THREE.MeshStandardMaterial({
    map: nameTex,
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  for (const side of [-1, 1]) {
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 2.2), tapeMat);
    tape.position.set(side * 0.92, 1.08, -0.45);
    tape.rotation.y = side * -0.14;
    boat.add(tape);

    const badge = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.28), nameMat);
    badge.position.set(side * 0.76, 1.25, -1.25);
    badge.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    boat.add(badge);
  }

  // Claude fix (fit): with its collar the boat measured 5.3 m and could not fit between the
  // recess cheek walls (5.06 m inside) together with the outboard. Scale the whole craft to
  // 88 % (about 4.6 m over the collar, a typical compact FRC size, GUESS) and move it 0.08 m
  // forward so the tilted outboard clears the aft wall. 'liftPoint' moves with it.
  const FIT_SCALE = 0.88;
  const FIT_DZ = -0.08;
  for (const c of boat.children) {
    c.position.multiplyScalar(FIT_SCALE);
    c.position.z += FIT_DZ;
    c.scale.multiplyScalar(FIT_SCALE);
  }

  return boat;
}