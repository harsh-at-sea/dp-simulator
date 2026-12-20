import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createShipMaterials } from './materials.js';
import {
  HULL_DIMS,
  getDeckHalfBeam,
  getDeckY,
} from './hullShape.js';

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

function getOrCreateAccWindowGlassMat(group) {
  let found = null;
  group.traverse((obj) => {
    if (!found && obj.isMesh && obj.material && obj.material.name === 'accWindowGlass') {
      found = obj.material;
    }
  });
  if (found) return found;

  return new THREE.MeshStandardMaterial({
    name: 'accWindowGlass',
    color: 0x1a2630,
    metalness: 0.55,
    roughness: 0.18,
  });
}

function createImoSignTexture(text, bgHex, fgHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = fgHex;
  // Claude fix: shrink the font until the text fits inside the border
  // ("FAST RESCUE CRAFT" was cut off at both ends).
  let fontPx = 28;
  ctx.font = `bold ${fontPx}px sans-serif`;
  while (ctx.measureText(text).width > 228 && fontPx > 10) {
    fontPx -= 1;
    ctx.font = `bold ${fontPx}px sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHazardStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#141619';
  const stripeW = 24;
  for (let i = -64; i < 320; i += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeW, 0);
    ctx.lineTo(i + stripeW - 64, 64);
    ctx.lineTo(i - 64, 64);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createGreenWalkwayTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2d6a4f';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 8, 512, 16);
  ctx.fillRect(0, 232, 512, 16);

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 600; i++) {
    ctx.fillRect((i * 73) % 512, (i * 197) % 256, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

/**
 * Reply 2: Recessed windows, portholes + glass discs, seams, stiffeners, gutters, pipes.
 */
function buildRecessedWindowsAndPortholes(mats, accGlassMat) {
  const group = new THREE.Group();
  group.name = 'accRecessedWindows';

  const rectPlacements = [];
  const portholePlacements = [];

  for (const side of [-1, 1]) {
    const rotY = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (let z = -10.5; z >= -36.5; z -= 2.4) {
      const xAB = side * (getDeckHalfBeam(z) + 0.02);
      const yBase = getDeckY(z) + 1.65;

      rectPlacements.push({ x: xAB, y: yBase, z, rotY, w: 0.86, h: 0.64 });

      if (z >= -34.0) {
        portholePlacements.push({ x: xAB, y: yBase + 1.25, z: z - 0.6, rotY });
        rectPlacements.push({ x: xAB, y: yBase + 2.4, z, rotY, w: 0.82, h: 0.62 });
      }

      if (z >= -27.5) {
        const xC = side * (Math.max(0.4, getDeckHalfBeam(z) - 0.8) + 0.02);
        rectPlacements.push({ x: xC, y: 11.8, z, rotY, w: 1.05, h: 0.66 });
      }
    }
  }

  // Aft bulkhead windows (clear of x = 0 centreline and clear of doors)
  for (const sx of [-3.4, 3.4]) {
    rectPlacements.push({ x: sx, y: 8.85, z: -7.72, rotY: Math.PI, w: 0.84, h: 0.62 });
  }
  for (const sx of [-3.2, 2.8]) {
    rectPlacements.push({ x: sx, y: 11.65, z: -7.72, rotY: Math.PI, w: 0.96, h: 0.62 });
  }

  const frameGeom = makeFrameGeometry(0.92, 0.7, 0.045, 0.08, 0.05);
  const browGeom = new THREE.BoxGeometry(1.02, 0.045, 0.14);
  const recessGeom = new THREE.BoxGeometry(0.84, 0.6, 0.06);
  const dummy = new THREE.Object3D();

  const framesInst = new THREE.InstancedMesh(frameGeom, mats.superstructureWhite, rectPlacements.length);
  const browsInst = new THREE.InstancedMesh(browGeom, mats.darkSteel, rectPlacements.length);
  const glassInst = new THREE.InstancedMesh(recessGeom, accGlassMat, rectPlacements.length);

  rectPlacements.forEach((p, i) => {
    const sx = p.w / 0.92;
    const sy = p.h / 0.7;

    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(sx, sy, 1);
    dummy.updateMatrix();
    framesInst.setMatrixAt(i, dummy.matrix);
    glassInst.setMatrixAt(i, dummy.matrix);

    const browOffset = new THREE.Vector3(0, p.h * 0.5 + 0.05, 0.06).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      p.rotY
    );
    dummy.position.set(p.x + browOffset.x, p.y + browOffset.y, p.z + browOffset.z);
    dummy.scale.set(sx, 1, 1);
    dummy.updateMatrix();
    browsInst.setMatrixAt(i, dummy.matrix);
  });

  framesInst.instanceMatrix.needsUpdate = true;
  browsInst.instanceMatrix.needsUpdate = true;
  glassInst.instanceMatrix.needsUpdate = true;
  group.add(framesInst, browsInst, glassInst);

  if (portholePlacements.length > 0) {
    const rimGeom = new THREE.TorusGeometry(0.22, 0.032, 10, 20);
    const rims = new THREE.InstancedMesh(rimGeom, mats.darkSteel, portholePlacements.length);
    const discGeom = new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18);
    discGeom.rotateX(Math.PI / 2);
    const discs = new THREE.InstancedMesh(discGeom, accGlassMat, portholePlacements.length);

    const boltGeom = new THREE.CylinderGeometry(0.015, 0.015, 0.04, 6);
    boltGeom.rotateX(Math.PI / 2);
    const bolts = new THREE.InstancedMesh(boltGeom, mats.darkSteel, portholePlacements.length * 8);

    let bIdx = 0;
    portholePlacements.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rims.setMatrixAt(i, dummy.matrix);
      discs.setMatrixAt(i, dummy.matrix);

      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const localBolt = new THREE.Vector3(Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0.02);
        localBolt.applyAxisAngle(new THREE.Vector3(0, 1, 0), p.rotY);
        dummy.position.set(p.x + localBolt.x, p.y + localBolt.y, p.z + localBolt.z);
        dummy.updateMatrix();
        bolts.setMatrixAt(bIdx++, dummy.matrix);
      }
    });
    rims.instanceMatrix.needsUpdate = true;
    discs.instanceMatrix.needsUpdate = true;
    bolts.instanceMatrix.needsUpdate = true;
    group.add(rims, discs, bolts);
  }

  return group;
}

function buildSeamsStiffenersCornersAndGutters(mats) {
  const group = new THREE.Group();
  group.name = 'accSeamsAndStiffeners';

  const seamParts = [];
  const darkRedSeamMat = mats.hullRed.clone();
  darkRedSeamMat.color.multiplyScalar(0.62);
  const darkRedParts = [];
  const stiffParts = [];
  const gutterParts = [];
  const cornerR = 0.25; // GUESS

  for (const side of [-1, 1]) {
    for (const ySeam of [7.6, 10.4, 13.2]) {
      const pts = [];
      const gutterPts = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const z = -8.0 + (-29.4 - -8.0) * t;
        const xBase = ySeam > 10.5 ? Math.max(0.4, getDeckHalfBeam(z) - 0.8) : getDeckHalfBeam(z);
        pts.push(new THREE.Vector3(side * (xBase + 0.025), ySeam, z));
        gutterPts.push(new THREE.Vector3(side * (xBase + 0.08), ySeam - 0.06, z));
      }
      seamParts.push(prepForMerge(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.018, 6, false)));
      gutterParts.push(prepForMerge(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gutterPts), 24, 0.032, 6, false)));
    }

    // Vertical seams stop at y = 10.4
    for (let z = -10.4; z >= -36.8; z -= 2.4) {
      const x = side * (getDeckHalfBeam(z) + 0.022);
      const y0 = getDeckY(z) + HULL_DIMS.foreBulwarkH;
      const y1 = Math.min(10.4, getDeckY(z) + 5.6);
      if (y1 > y0) {
        const seam = new THREE.BoxGeometry(0.025, y1 - y0, 0.03);
        seam.translate(x, (y0 + y1) * 0.5, z);
        darkRedParts.push(prepForMerge(seam));
      }
    }

    const cornerFillet = new THREE.CylinderGeometry(cornerR, cornerR, 5.6, 12, 1, true);
    cornerFillet.translate(side * (getDeckHalfBeam(-8.0) - cornerR * 0.4), 10.4, -8.0);
    stiffParts.push(prepForMerge(cornerFillet));

    for (let z = -2.2; z >= -7.6; z -= 1.8) {
      const scupper = new THREE.CylinderGeometry(0.035, 0.035, 0.45, 8);
      scupper.translate(side * (getDeckHalfBeam(z) + 0.14), 7.35, z);
      gutterParts.push(prepForMerge(scupper));
    }
  }

  for (const x of [-5.6, -4.4, 4.4, 5.6]) {
    const st = new THREE.BoxGeometry(0.09, 5.4, 0.12);
    st.translate(x, 10.4, -7.85);
    stiffParts.push(prepForMerge(st));
  }
  for (const x of [-4.5, -2.2, 2.2, 4.5]) {
    const st = new THREE.BoxGeometry(0.08, 4.4, 0.1);
    st.translate(x, 5.3, -1.45);
    stiffParts.push(prepForMerge(st));
  }

  group.add(new THREE.Mesh(mergeGeometries(seamParts, false), mats.darkSteel));
  group.add(new THREE.Mesh(mergeGeometries(darkRedParts, false), darkRedSeamMat));
  group.add(new THREE.Mesh(mergeGeometries(stiffParts, false), mats.darkSteel));
  group.add(new THREE.Mesh(mergeGeometries(gutterParts, false), mats.darkSteel));

  return group;
}

function buildCableTraysAndPipes(mats) {
  const group = new THREE.Group();
  group.name = 'accCableTraysAndPipes';

  const fireMat = mats.hullRed.clone();
  const fireParts = [];
  const svcParts = [];
  const bracketParts = [];

  const zWall = -7.68;
  for (const yPipe of [9.72, 12.52]) {
    const firePipe = new THREE.CylinderGeometry(0.042, 0.042, 10.8, 8);
    firePipe.rotateZ(Math.PI / 2);
    firePipe.translate(0, yPipe, zWall);
    fireParts.push(prepForMerge(firePipe));

    const svcPipe = new THREE.CylinderGeometry(0.035, 0.035, 10.8, 8);
    svcPipe.rotateZ(Math.PI / 2);
    svcPipe.translate(0, yPipe + 0.15, zWall - 0.04);
    svcParts.push(prepForMerge(svcPipe));

    const tray = new THREE.BoxGeometry(10.8, 0.06, 0.24);
    tray.translate(0, yPipe + 0.34, zWall - 0.08);
    svcParts.push(prepForMerge(tray));

    for (let x = -5.0; x <= 5.0; x += 1.04) {
      const br = new THREE.BoxGeometry(0.05, 0.46, 0.3);
      br.translate(x, yPipe + 0.12, zWall - 0.04);
      bracketParts.push(prepForMerge(br));
    }
  }

  // Junction boxes at 9.25 and 12.05 (clear of door leaf tops < 9.55 and < 12.35)
  for (const [x, y] of [
    [-4.8, 9.25],
    [4.8, 9.25],
    [-4.6, 12.05],
    [4.6, 12.05],
  ]) {
    const box = new THREE.BoxGeometry(0.32, 0.34, 0.16);
    box.translate(x, y, zWall - 0.06);
    bracketParts.push(prepForMerge(box));
  }

  group.add(new THREE.Mesh(mergeGeometries(fireParts, false), fireMat));
  group.add(new THREE.Mesh(mergeGeometries(svcParts, false), mats.darkSteel));
  group.add(new THREE.Mesh(mergeGeometries(bracketParts, false), mats.superstructureWhite));

  return group;
}

function buildWatertightDoor(mats, accGlassMat, { x, yBottom, z, height, face = 'aft' }) {
  const g = new THREE.Group();
  const w = 0.94;
  const coamingH = 0.3;
  const leafH = height - coamingH;

  const coaming = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, coamingH, 0.18), mats.darkSteel);
  coaming.position.set(0, coamingH * 0.5, 0.04);
  g.add(coaming);

  const frame = new THREE.Mesh(makeFrameGeometry(w + 0.1, leafH + 0.06, 0.05, 0.12, 0.02), mats.darkSteel);
  frame.position.set(0, coamingH + leafH * 0.5, 0.05);
  g.add(frame);

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(w, leafH, 0.08), mats.superstructureWhite);
  leaf.position.set(0, coamingH + leafH * 0.5, 0.05);
  g.add(leaf);

  const port = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.12), accGlassMat); // Claude: 2 cm proud of the leaf
  port.position.set(0, coamingH + leafH * 0.68, 0.05);
  g.add(port);

  // 3 hinges on left edge + 6 dog handles around perimeter
  for (const hy of [0.22, 0.52, 0.82]) {
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.12), mats.darkSteel);
    hinge.position.set(-w * 0.5 - 0.02, coamingH + leafH * hy, 0.08);
    g.add(hinge);
  }
  for (const [dx, dy] of [
    [0.44, 0.25], [0.44, 0.52], [0.44, 0.78],
    [-0.44, 0.25], [-0.44, 0.52], [-0.44, 0.78],
  ]) {
    const dog = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.13), mats.safetyYellow);
    dog.position.set(dx, coamingH + leafH * dy, 0.09);
    g.add(dog);
  }

  g.position.set(x, yBottom, z);
  // Claude fix (finish pass): the door is modelled facing +Z (= aft). Turning the 'aft' doors by
  // 180 deg pushed the window, dogs and hinges into the wall and left the window glass in the
  // same plane as the door leaf, which flickered (z-fighting). Only forward-facing doors turn.
  if (face === 'fwd') g.rotation.y = Math.PI;
  return g;
}

// Preserved stair tower (do not modify)
// Claude rewrite: Gemini's stair towers ran forward from z -0.9 to -7.7 at x ±6.45,
// i.e. straight THROUGH the deckhouse (which fills z -8.0 to -1.5 up to y 7.6) and
// the rescue-boat recess, and the hand rails were tilted the wrong way so they stuck
// out as loose bars. New layout, all flights run athwartships (along x) against a wall:
//   1) cargo deck (2.07) -> landing (4.8) -> deckhouse top (7.6), on the deckhouse
//      aft face (z -1.4 .. -0.4), climbing from the ship's side towards the centre;
//   2) deckhouse top (7.6) -> B-deck aft balcony (10.4), against the accommodation aft
//      wall (z -7.4 .. -6.4, clear of the pipe runs), climbing inboard;
//   3) the balcony runs across the aft face so the C-deck door can be reached.
// The bridge (13.2) is reached by the inside stair, as on real PSVs: an outside stair
// would stand in front of the aft DP windows.
function buildStairTowerSide(side, mats) {
  const g = new THREE.Group();
  g.name = side < 0 ? 'stairsPort' : 'stairsStbd';
  const W = 1.0;            // flight width
  const treadParts = [];
  const steelParts = [];    // stringers + landings
  const railParts = [];     // hand rails + stanchions
  const kickParts = [];
  const up = new THREE.Vector3(0, 1, 0);

  function tube(a, b, r) {
    const d = new THREE.Vector3().subVectors(b, a);
    const geo = new THREE.CylinderGeometry(r, r, d.length(), 6);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()));
    const m = a.clone().add(b).multiplyScalar(0.5);
    geo.translate(m.x, m.y, m.z);
    return prepForMerge(geo);
  }
  function box(w, h, d, x, y, z) {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(x, y, z);
    return prepForMerge(geo);
  }

  // One straight flight from (x0, y0) to (x1, y1), centred at z = zc, running along x.
  function flight(x0, y0, x1, y1, zc) {
    const dx = x1 - x0, dy = y1 - y0;
    const n = Math.round(dy / 0.22);              // ~0.22 m rise per step
    for (let s = 1; s < n; s++) {
      const t = s / n;
      treadParts.push(box(Math.abs(dx) / n + 0.05, 0.04, W - 0.06, x0 + dx * t, y0 + dy * t, zc));
    }
    for (const sz of [-W / 2, W / 2]) {
      const z = zc + sz;
      // stringer: flat bar along the slope
      steelParts.push(tube(new THREE.Vector3(x0, y0, z), new THREE.Vector3(x1, y1, z), 0.05));
      // top rail 1.0 m and mid rail 0.5 m above the stringer, with 3 stanchions
      for (const h of [0.5, 1.0]) {
        railParts.push(tube(new THREE.Vector3(x0, y0 + h, z), new THREE.Vector3(x1, y1 + h, z), 0.022));
      }
      for (const t of [0.05, 0.5, 0.95]) {
        const x = x0 + dx * t, y = y0 + dy * t;
        railParts.push(tube(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + 1.0, z), 0.022));
      }
    }
  }

  // Landing platform with grating, kick plates and a rail on its open sides.
  function landing(xa, xb, y, za, zb, openSides) {
    const cx = (xa + xb) / 2, cz = (za + zb) / 2, lx = Math.abs(xb - xa), lz = Math.abs(zb - za);
    steelParts.push(box(lx, 0.08, lz, cx, y - 0.04, cz));
    for (const e of openSides) {
      let a, b;
      if (e === 'aft')  { a = new THREE.Vector3(xa, y, Math.max(za, zb)); b = new THREE.Vector3(xb, y, Math.max(za, zb)); }
      if (e === 'fwd')  { a = new THREE.Vector3(xa, y, Math.min(za, zb)); b = new THREE.Vector3(xb, y, Math.min(za, zb)); }
      if (e === 'out')  { const x = side < 0 ? Math.min(xa, xb) : Math.max(xa, xb); a = new THREE.Vector3(x, y, za); b = new THREE.Vector3(x, y, zb); }
      if (e === 'in')   { const x = side < 0 ? Math.max(xa, xb) : Math.min(xa, xb); a = new THREE.Vector3(x, y, za); b = new THREE.Vector3(x, y, zb); }
      for (const h of [0.5, 1.0]) railParts.push(tube(a.clone().setY(y + h), b.clone().setY(y + h), 0.022));
      for (const p of [a, b]) railParts.push(tube(p, p.clone().setY(y + 1.0), 0.022));
      const len = a.distanceTo(b);
      const kick = new THREE.BoxGeometry(e === 'out' ? 0.02 : len, 0.12, e === 'out' ? len : 0.02);
      kick.translate((a.x + b.x) / 2, y + 0.06, (a.z + b.z) / 2);
      kickParts.push(prepForMerge(kick));
    }
  }

  const S = side;
  // 1) cargo deck -> landing -> deckhouse top, on the deckhouse aft face
  const zA = -0.9;
  // Claude fix (20 Dec): moved 1.2 m inboard and made the flights a little steeper (54 deg, normal
  // for ship's stairs). Before, the foot of the stairs was at x 8.2, only 0.5 m from the bulwark
  // and right at the start of the crash rail, so you stepped off into the rail. Now the foot is at
  // x 7.0 with the crash rail starting aft of it. The top landing rail is on the INBOARD end
  // (it was across the end where the flight arrives).
  flight(S * 7.0, 2.07, S * 5.0, 4.8, zA);
  landing(S * 5.0, S * 4.0, 4.8, zA - W / 2, zA + W / 2, ['aft']);
  flight(S * 4.0, 4.8, S * 2.0, 7.6, zA);
  landing(S * 2.0, S * 0.9, 7.6, zA - W / 2, -1.5, ['aft', 'in']);

  // 2) deckhouse top -> B-deck aft balcony, against the accommodation aft wall
  const zB = -6.9;
  flight(S * 8.2, 7.6, S * 5.6, 10.4, zB);

  kickParts.length || kickParts.push(prepForMerge(new THREE.BoxGeometry(0.001, 0.001, 0.001)));
  g.add(new THREE.Mesh(mergeGeometries(steelParts, false), mats.darkSteel));
  g.add(new THREE.Mesh(mergeGeometries(treadParts, false), mats.darkSteel));
  g.add(new THREE.Mesh(mergeGeometries(railParts, false), mats.superstructureWhite));
  g.add(new THREE.Mesh(mergeGeometries(kickParts, false), mats.safetyYellow));
  return g;
}

// Preserved aft balcony (do not modify)
// Claude: B-deck aft balcony at y 10.4 joining both stair tops and the C-deck door.
function buildAftBalcony(mats) {
  const g = new THREE.Group();
  g.name = 'aftBalcony';
  const za = -7.95, zb = -6.4, y = 10.4, xa = -5.6, xb = 5.6;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, 0.1, zb - za), mats.darkSteel);
  deck.position.set(0, y - 0.05, (za + zb) / 2);
  g.add(deck);
  const parts = [];
  const rail = (x0, z0, x1, z1) => {
    for (const h of [0.5, 1.0]) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const geo = new THREE.CylinderGeometry(0.022, 0.022, len, 6);
      geo.rotateZ(Math.PI / 2);
      geo.rotateY(-Math.atan2(z1 - z0, x1 - x0));
      geo.translate((x0 + x1) / 2, y + h, (z0 + z1) / 2);
      parts.push(prepForMerge(geo));
    }
  };
  rail(xa, zb, xb, zb);
  for (let x = xa; x <= xb + 0.01; x += 1.4) {
    const st = new THREE.CylinderGeometry(0.022, 0.022, 1.0, 6);
    st.translate(x, y + 0.5, zb);
    parts.push(prepForMerge(st));
  }
  const kick = new THREE.BoxGeometry(xb - xa, 0.12, 0.02);
  kick.translate(0, y + 0.06, zb);
  g.add(new THREE.Mesh(kick, mats.safetyYellow));
  // light brackets under the balcony so it does not float
  for (const x of [-4.2, -1.4, 1.4, 4.2]) {
    const br = new THREE.BoxGeometry(0.08, 0.5, 1.4);
    br.translate(x, y - 0.35, (za + zb) / 2);
    parts.push(prepForMerge(br));
  }
  g.add(new THREE.Mesh(mergeGeometries(parts, false), mats.superstructureWhite));
  return g;
}

function buildLifebuoysFireAndLights(superstructureGroup, mats) {
  const g = new THREE.Group();
  g.name = 'accAftSafetyAndLights';

  const buoyCoords = [
    [-1.6, 4.6, -1.35, true],
    [1.6, 4.6, -1.35, false],
    [-1.5, 8.6, -7.65, true],
    [1.5, 11.4, -7.65, false],
  ];
  buoyCoords.forEach(([x, y, z, hasCanister]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 10, 18), mats.rescueOrange);
    ring.position.set(x, y, z);
    g.add(ring);
    if (hasCanister) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 8), mats.superstructureWhite);
      cyl.position.set(x + 0.36, y + 0.18, z + 0.06);
      g.add(cyl);
    }
  });

  const fireParts = [];
  for (const [x, y, z] of [
    [-4.8, 3.6, -1.4],
    [4.8, 3.6, -1.4],
    [-5.2, 8.4, -7.65],
    [5.2, 11.2, -7.65],
  ]) {
    const box = new THREE.BoxGeometry(0.55, 0.72, 0.26);
    box.translate(x, y, z);
    fireParts.push(prepForMerge(box));
  }
  g.add(new THREE.Mesh(mergeGeometries(fireParts, false), mats.hullRed));

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd166,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  for (const [x, y, z] of [
    [-1.2, 9.25, -7.62],
    [1.2, 9.25, -7.62],
    [-1.0, 12.05, -7.62],
  ]) {
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 8), lampMat);
    cage.position.set(x, y, z);
    g.add(cage);
  }

  const cctv = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.32), mats.superstructureWhite);
  cctv.position.set(-4.0, 12.9, -7.62);
  const speaker = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 12).rotateX(Math.PI / 2), mats.superstructureWhite);
  speaker.position.set(4.0, 12.9, -7.62);
  g.add(cctv, speaker);

  for (const markerName of ['floodlightPort', 'floodlightStbd']) {
    const marker = superstructureGroup.getObjectByName(markerName);
    if (!marker) continue;
    const fl = new THREE.Group();
    fl.position.copy(marker.position);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.32), mats.superstructureWhite);
    housing.rotation.x = 0.55;
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.05), lampMat);
    lens.position.set(0, -0.1, 0.15);
    lens.rotation.x = 0.55;
    fl.add(housing, lens);
    g.add(fl);
  }

  const musterTex = createImoSignTexture('MUSTER STATION', '#0f766e', '#ffffff');
  const exitTex = createImoSignTexture('EMERGENCY EXIT', '#b91c1c', '#ffffff');
  const musterSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.42),
    new THREE.MeshStandardMaterial({ map: musterTex, roughness: 0.4 })
  );
  musterSign.position.set(-2.3, 9.52, -7.62);
  musterSign.rotation.y = Math.PI;
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.42),
    new THREE.MeshStandardMaterial({ map: exitTex, roughness: 0.4 })
  );
  exitSign.position.set(2.3, 12.32, -7.62);
  exitSign.rotation.y = Math.PI;
  g.add(musterSign, exitSign);

  return g;
}

function buildVentsAndCondensers(mats) {
  const g = new THREE.Group();
  g.name = 'accVentsAndCondensers';

  const parts = [];
  for (const [x, y, z] of [
    [-5.8, 8.9, -7.66],
    [5.8, 8.9, -7.66],
    [-5.5, 11.7, -7.66],
    [5.5, 11.7, -7.66],
  ]) {
    const lv = new THREE.BoxGeometry(0.72, 0.68, 0.16);
    lv.translate(x, y, z);
    parts.push(prepForMerge(lv));
  }

  for (const [x, z] of [
    [-3.2, -4.6],
    [3.2, -4.6],
    [-2.4, -5.6],
  ]) {
    const stem = new THREE.CylinderGeometry(0.11, 0.11, 0.55, 8);
    stem.translate(x, 7.96, z);
    const cap = new THREE.CylinderGeometry(0.32, 0.36, 0.14, 12);
    cap.translate(x, 8.28, z);
    parts.push(prepForMerge(stem), prepForMerge(cap));
  }

  for (const sx of [-3.6, 3.6]) {
    const unit = new THREE.BoxGeometry(1.25, 0.95, 0.92);
    unit.translate(sx, 8.16, -5.2);
    parts.push(prepForMerge(unit));
  }

  g.add(new THREE.Mesh(mergeGeometries(parts, false), mats.superstructureWhite));
  return g;
}

/**
 * Reply 4: Handrails (top + 2 mid rails, stanchions every ~1.5 m, toe boards, stair gates),
 * green non-slip walkway paint with yellow edge lines, liferaft canisters, hatch, mushroom
 * vents, provisionCraneSpot foundation, and forecastle V-deck items.
 */
function buildOpenDecksAndTops(superstructureGroup, mats) {
  const g = new THREE.Group();
  g.name = 'accOpenDecksAndTops';

  const railParts = [];
  const toeParts = [];
  const gateParts = [];
  const up = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();

  function addSegment(a, b, h = 1.02, toe = true) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.08) return;
    const unit = dir.clone().normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(up, unit);
    const mid = a.clone().add(b).multiplyScalar(0.5);

    for (const frac of [0.35, 0.7, 1.0]) {
      const rail = new THREE.CylinderGeometry(0.022, 0.022, len, 6);
      dummy.position.set(mid.x, mid.y + h * frac, mid.z);
      dummy.quaternion.copy(quat);
      dummy.updateMatrix();
      const rg = rail.clone();
      rg.applyMatrix4(dummy.matrix);
      railParts.push(prepForMerge(rg));
    }

    if (toe) {
      const tb = new THREE.BoxGeometry(0.11, 0.12, len);
      tb.rotateY(Math.atan2(dir.x, dir.z));
      tb.translate(mid.x, mid.y + 0.06, mid.z);
      toeParts.push(prepForMerge(tb));
    }

    const posts = Math.max(2, Math.floor(len / 1.5) + 1);
    for (let i = 0; i < posts; i++) {
      const t = posts === 1 ? 0 : i / (posts - 1);
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      const st = new THREE.CylinderGeometry(0.024, 0.024, h, 6);
      st.translate(p.x, p.y + h * 0.5, p.z);
      railParts.push(prepForMerge(st));
    }
  }

  function addGate(x0, x1, y, z) {
    const w = Math.abs(x1 - x0);
    const cx = (x0 + x1) * 0.5;
    const bar = new THREE.BoxGeometry(w, 0.05, 0.05);
    bar.translate(cx, y + 0.85, z);
    gateParts.push(prepForMerge(bar));
  }

  // Deckhouse top (y = 7.78), leaving openings at stair arrivals:
  // x ±0.8..±1.9 at z -1.5, and x ±5.6..±8.2 at z -7.4..-6.4
  const dhY = 7.78;
  for (const side of [-1, 1]) {
    addSegment(
      new THREE.Vector3(side * 6.4, dhY, -1.6),
      new THREE.Vector3(side * 6.4, dhY, -6.3)
    );
    addGate(side * 5.6, side * 8.2, dhY, -6.9);
    if (side < 0) {
      addSegment(new THREE.Vector3(-6.4, dhY, -1.55), new THREE.Vector3(-2.0, dhY, -1.55));
      addGate(-2.0, -0.9, dhY, -1.55); // Claude: matches the moved stair landing
    } else {
      addSegment(new THREE.Vector3(2.0, dhY, -1.55), new THREE.Vector3(6.4, dhY, -1.55));
      addGate(0.9, 2.0, dhY, -1.55);
    }
  }

  // B-deck walkway rails (y = 10.48)
  for (const side of [-1, 1]) {
    const pts = [];
    for (let z = -8.2; z >= -29.8; z -= 2.7) {
      pts.push(new THREE.Vector3(side * (getDeckHalfBeam(z) - 0.12), 10.48, z));
    }
    for (let i = 0; i < pts.length - 1; i++) {
      addSegment(pts[i], pts[i + 1], 1.02, true);
    }
  }

  // Forecastle V-deck rails (rising with sheer)
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const z = -29.4 + (-39.2 - -29.4) * t;
      const y = 10.4 + 0.8 * t + 0.25;
      pts.push(new THREE.Vector3(side * (getDeckHalfBeam(z) * 0.94), y, z));
    }
    for (let i = 0; i < pts.length - 1; i++) {
      addSegment(pts[i], pts[i + 1], 0.96, true);
    }
  }

  // Bridge wing perimeter rails (y = 13.28)
  for (const side of [-1, 1]) {
    const wx = side * 9.3;
    addSegment(new THREE.Vector3(wx, 13.28, -27.3), new THREE.Vector3(wx, 13.28, -25.2), 1.0, true);
  }

  g.add(new THREE.Mesh(mergeGeometries(railParts, false), mats.superstructureWhite));
  g.add(new THREE.Mesh(mergeGeometries(toeParts, false), mats.safetyYellow));
  g.add(new THREE.Mesh(mergeGeometries(gateParts, false), mats.safetyYellow));

  // Green non-slip walkway paint with yellow edge lines
  const greenTex = createGreenWalkwayTexture();
  const greenMat = new THREE.MeshStandardMaterial({
    map: greenTex,
    roughness: 0.72,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 20.0), greenMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(side * 6.5, 10.44, -18.5);
    g.add(strip);
  }

  // Deckhouse top: 2 liferaft canisters per side (white canister, orange top, cradle & straps)
  const canisterParts = [];
  const capParts = [];
  const strapParts = [];
  for (const side of [-1, 1]) {
    for (const z of [-3.4, -5.2]) {
      const x = side * 5.35;
      const y = 7.98;
      const cyl = new THREE.CylinderGeometry(0.36, 0.36, 1.35, 12);
      cyl.rotateX(Math.PI / 2);
      cyl.translate(x, y, z);
      canisterParts.push(prepForMerge(cyl));

      const cap = new THREE.CylinderGeometry(0.37, 0.37, 0.24, 12);
      cap.rotateX(Math.PI / 2);
      cap.translate(x, y, z + 0.62);
      capParts.push(prepForMerge(cap));

      const cradle = new THREE.BoxGeometry(0.84, 0.14, 1.15);
      cradle.translate(x, y - 0.34, z);
      strapParts.push(prepForMerge(cradle));
    }
  }
  g.add(new THREE.Mesh(mergeGeometries(canisterParts, false), mats.superstructureWhite));
  g.add(new THREE.Mesh(mergeGeometries(capParts, false), mats.rescueOrange));
  g.add(new THREE.Mesh(mergeGeometries(strapParts, false), mats.darkSteel));

  // Raised hatch with handwheel + 2 mushroom vents on deckhouse top
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.26, 1.05), mats.darkSteel);
  hatch.position.set(-1.6, 7.91, -4.4);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 14), mats.safetyYellow);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(-1.6, 8.07, -4.4);
  g.add(hatch, wheel);

  const ventParts = [];
  for (const [x, z] of [
    [-3.2, -3.8],
    [3.2, -3.8],
  ]) {
    const stem = new THREE.CylinderGeometry(0.11, 0.11, 0.52, 8);
    stem.translate(x, 8.04, z);
    const cap = new THREE.CylinderGeometry(0.3, 0.34, 0.14, 12);
    cap.translate(x, 8.34, z);
    ventParts.push(prepForMerge(stem), prepForMerge(cap));
  }
  g.add(new THREE.Mesh(mergeGeometries(ventParts, false), mats.superstructureWhite));

  // Claude: provision crane removed (Harsh, 20 Dec 2026), so no foundation plate or
  // 'provisionCraneSpot' marker on the deckhouse top.

  // B-deck walkway lifebuoy & emergency locker
  const locker = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.1, 0.55), mats.hullRed);
  locker.position.set(-6.45, 11.0, -14.0);
  const bBuoy = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 10, 16), mats.rescueOrange);
  bBuoy.position.set(6.55, 11.2, -16.0);
  g.add(locker, bBuoy);

  // Forecastle V-deck hatch, 2 vents & deck light posts
  const vHatch = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.95), mats.darkSteel);
  vHatch.position.set(0, 11.05, -34.5);
  const vVents = [];
  for (const sx of [-2.2, 2.2]) {
    const cap = new THREE.CylinderGeometry(0.28, 0.32, 0.16, 12);
    cap.translate(sx, 11.15, -33.2);
    vVents.push(prepForMerge(cap));
  }
  g.add(vHatch, new THREE.Mesh(mergeGeometries(vVents, false), mats.superstructureWhite));

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd166,
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });
  for (const [x, y, z] of [
    [-5.8, 10.65, -20.0],
    [5.8, 10.65, -20.0],
    [-3.2, 11.35, -36.5],
    [3.2, 11.35, -36.5],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.55, 8), mats.darkSteel);
    post.position.set(x, y + 0.275, z);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), lampMat);
    head.position.set(x, y + 0.58, z);
    g.add(post, head);
  }

  return g;
}

/**
 * Reply 5: Rescue boat recess hazard stripes, rubber D-fenders, ceiling floodlights,
 * back-wall hose reel & cabinet, guard chain, stowed boarding ladder, signage,
 * and 'frcDavitSpot' marker on the recess floor.
 */
function buildRescueBoatRecessDetails(superstructureGroup, mats) {
  const g = new THREE.Group();
  g.name = 'frcRecessDetails';

  const stbdX = getDeckHalfBeam(-4.8); // GUESS matches deckhouse recess outer face
  const recessFloorY = 3.2; // GUESS
  const recessH = 3.0;
  const recessDepth = 4.5; // GUESS
  const zAft = -2.5;
  const zFwd = -8.0;
  const zMid = (zAft + zFwd) * 0.5;

  // Yellow/black hazard stripes around the recess opening edges
  const hazardMat = new THREE.MeshStandardMaterial({
    map: createHazardStripeTexture(),
    roughness: 0.48,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const sillStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 5.55), hazardMat);
  sillStripe.position.set(stbdX + 0.04, recessFloorY + 0.04, zMid);
  const headerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 5.55), hazardMat);
  headerStripe.position.set(stbdX + 0.04, recessFloorY + recessH - 0.06, zMid);
  g.add(sillStripe, headerStripe);

  for (const zPost of [zAft - 0.08, zFwd + 0.08]) {
    const postStripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, recessH, 0.16), hazardMat);
    postStripe.position.set(stbdX + 0.04, recessFloorY + recessH * 0.5, zPost);
    g.add(postStripe);
  }

  // Black rubber D-fenders along opening sides and sill
  const fenderParts = [];
  const sillCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(stbdX + 0.14, recessFloorY + 0.14, zAft),
    new THREE.Vector3(stbdX + 0.14, recessFloorY + 0.14, zMid),
    new THREE.Vector3(stbdX + 0.14, recessFloorY + 0.14, zFwd),
  ]);
  fenderParts.push(prepForMerge(new THREE.TubeGeometry(sillCurve, 16, 0.11, 10, false)));

  for (const zPost of [zAft, zFwd]) {
    const vertCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(stbdX + 0.14, recessFloorY + 0.14, zPost),
      new THREE.Vector3(stbdX + 0.14, recessFloorY + recessH * 0.5, zPost),
      new THREE.Vector3(stbdX + 0.14, recessFloorY + recessH - 0.12, zPost),
    ]);
    fenderParts.push(prepForMerge(new THREE.TubeGeometry(vertCurve, 10, 0.11, 10, false)));
  }
  g.add(new THREE.Mesh(mergeGeometries(fenderParts, false), mats.rubber));

  // 2 floodlights in the recess ceiling
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd166,
    emissiveIntensity: 0.5,
    roughness: 0.3,
  });
  for (const zLight of [-3.8, -6.7]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.34), mats.superstructureWhite);
    housing.position.set(stbdX - 1.5, recessFloorY + recessH - 0.16, zLight);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.26), lampMat);
    lens.position.set(stbdX - 1.5, recessFloorY + recessH - 0.28, zLight);
    g.add(housing, lens);
  }

  // Hose reel and equipment cabinet on the back wall
  const backX = stbdX - recessDepth + 0.28;
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.35, 1.25), mats.hullRed);
  cabinet.position.set(backX, recessFloorY + 0.9, -4.1);
  const reelDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.44, 16).rotateX(Math.PI / 2),
    mats.rescueOrange
  );
  reelDrum.position.set(backX + 0.06, recessFloorY + 1.15, -6.3);
  g.add(cabinet, reelDrum);

  // Removable guard chain across the opening (InstancedMesh links)
  const linkCount = 24;
  const linkGeom = new THREE.TorusGeometry(0.065, 0.02, 6, 10);
  const links = new THREE.InstancedMesh(linkGeom, mats.darkSteel, linkCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < linkCount; i++) {
    const t = i / (linkCount - 1);
    const z = zAft + (zFwd - zAft) * t;
    const sag = Math.sin(t * Math.PI) * 0.22;
    dummy.position.set(stbdX + 0.16, recessFloorY + 0.95 - sag, z);
    dummy.rotation.set(0, Math.PI * 0.5, (i % 2) * (Math.PI * 0.5));
    dummy.updateMatrix();
    links.setMatrixAt(i, dummy.matrix);
  }
  links.instanceMatrix.needsUpdate = true;
  g.add(links);

  // Stowed boarding ladder on the forward side wall
  const ladderParts = [];
  for (const dx of [-0.22, 0.22]) {
    const rail = new THREE.CylinderGeometry(0.022, 0.022, 2.2, 6);
    rail.translate(stbdX - 0.8 + dx, recessFloorY + 1.2, zFwd + 0.26);
    ladderParts.push(prepForMerge(rail));
  }
  for (let r = 0; r < 7; r++) {
    const rung = new THREE.CylinderGeometry(0.016, 0.016, 0.44, 6);
    rung.rotateZ(Math.PI / 2);
    rung.translate(stbdX - 0.8, recessFloorY + 0.35 + r * 0.28, zFwd + 0.26);
    ladderParts.push(prepForMerge(rung));
  }
  g.add(new THREE.Mesh(mergeGeometries(ladderParts, false), mats.safetyYellow));

  // Signage: "FAST RESCUE CRAFT"
  const frcTex = createImoSignTexture('FAST RESCUE CRAFT', '#141619', '#eab308');
  const frcSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.46),
    new THREE.MeshStandardMaterial({ map: frcTex, roughness: 0.4 })
  );
  frcSign.position.set(stbdX + 0.18, recessFloorY + recessH + 0.24, zMid);
  frcSign.rotation.y = Math.PI * 0.5;
  g.add(frcSign);

  // Empty marker 'frcDavitSpot' on the recess floor beside the opening
  const frcDavitSpot = new THREE.Object3D();
  frcDavitSpot.name = 'frcDavitSpot';
  frcDavitSpot.position.set(stbdX - 0.75, recessFloorY, zFwd + 0.85);
  superstructureGroup.add(frcDavitSpot);

  return g;
}

/**
 * Adds Reply 2, Reply 3 (with preserved stair/balcony layout), Reply 4 open-deck details,
 * and Reply 5 rescue-boat recess details.
 */
// -----------------------------------------------------------------------------
// Claude (finish pass, 20 Dec): close the FRONT of the white C deck under the bridge. The C-deck
// side walls stopped at z -29.4 with nothing between them, so from ahead you could look straight
// through to the aft bulkhead. Front bulkhead with 4 framed windows and a watertight door onto the
// forecastle roof. Also a rounded STEM BAR where the two red forecastle walls meet at the stem
// (they left a 0.5 m slit down the centreline), capped by a white knuckle on the coaming.
// -----------------------------------------------------------------------------
function buildFrontClosures(mats, accGlassMat) {
  const g = new THREE.Group();
  g.name = 'accFrontClosures';
  const zF = -29.4;
  const hw = Math.max(0.35, getDeckHalfBeam(zF) - 0.8);
  const yB = 10.48, yT = 13.2;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.1, yT - yB, 0.2), mats.superstructureWhite);
  wall.position.set(0, (yB + yT) / 2, zF + 0.1);
  wall.castShadow = true;
  g.add(wall);
  // windows (same style as the C-deck side windows)
  for (const x of [-4.4, -2.0, 2.0, 4.4]) {
    if (Math.abs(x) + 0.6 > hw) continue;
    const fr = makeFrameGeometry(1.15, 0.76, 0.05, 0.08, 0.05);
    fr.translate(x, 11.8, zF - 0.08);
    g.add(new THREE.Mesh(fr, mats.superstructureWhite));
    const gl = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.66, 0.02), accGlassMat);
    gl.position.set(x, 11.8, zF - 0.02);
    g.add(gl);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.14), mats.darkSteel);
    brow.position.set(x, 11.8 + 0.45, zF - 0.07);
    g.add(brow);
  }
  // watertight door onto the forecastle roof (faces forward)
  g.add(buildWatertightDoor(mats, accGlassMat, { x: 0, yBottom: yB, z: zF - 0.01, height: 2.0, face: 'fwd' }));
  // seam lines
  for (const y of [yB + 0.02, yT - 0.05]) {
    const sm = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.1, 0.04, 0.03), mats.darkSteel);
    sm.position.set(0, y, zF - 0.01);
    g.add(sm);
  }

  // stem bar: rounded red post closing the slit between the forecastle walls
  const zS = HULL_DIMS.stemDeckZ + 0.2;            // about -39.6
  const stemBar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 11.25 - 6.0, 20), mats.hullRed);
  stemBar.position.set(0, (11.25 + 6.0) / 2, zS);
  g.add(stemBar);
  const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12), mats.superstructureWhite);
  knuckle.position.set(0, 11.3, zS + 0.02);
  g.add(knuckle);
  return g;
}

export function addAccommodationDetails(superstructureGroup) {
  const mats = createShipMaterials();
  const accGlassMat = getOrCreateAccWindowGlassMat(superstructureGroup);

  const details = new THREE.Group();
  details.name = 'accommodationDetails';

  details.add(buildRecessedWindowsAndPortholes(mats, accGlassMat));
  details.add(buildFrontClosures(mats, accGlassMat)); // Claude (finish pass)
  details.add(buildSeamsStiffenersCornersAndGutters(mats));
  details.add(buildCableTraysAndPipes(mats));

  details.add(buildWatertightDoor(mats, accGlassMat, { x: 0.0, yBottom: 7.6, z: -7.68, height: 1.92 }));
  details.add(buildWatertightDoor(mats, accGlassMat, { x: -1.4, yBottom: 10.4, z: -7.68, height: 1.92 }));
  details.add(buildWatertightDoor(mats, accGlassMat, { x: 1.4, yBottom: 2.0, z: -1.36, height: 1.98 }));

  details.add(buildStairTowerSide(-1, mats));
  details.add(buildStairTowerSide(1, mats));
  details.add(buildAftBalcony(mats));

  details.add(buildLifebuoysFireAndLights(superstructureGroup, mats));
  details.add(buildVentsAndCondensers(mats));
  details.add(buildOpenDecksAndTops(superstructureGroup, mats));
  details.add(buildRescueBoatRecessDetails(superstructureGroup, mats));

  superstructureGroup.add(details);
  return details;
}