import * as THREE from 'three';
import { createMaterials, makeCylinderBetween } from './materials.js';

/**
 * Builds the cantilevered octagonal offshore helideck sitting on a steel
 * truss support frame above the living quarters roof.
 * Stairs have been removed so access comes exclusively from the two continuous
 * exterior stair routes built in livingQuarters.js, arriving at openings in
 * the perimeter safety net on the North (-Z) and South (+Z) flat edges.
 *
 * Local origin (0, 0, 0): centre of base resting on the accommodation roof.
 * Landing pad surface sits at local y = 3.8 m (~22 m across // GUESS).
 *
 * @param {object} [sharedMats] Optional shared materials object from materials.js
 * @returns {THREE.Group}
 */
export function createHelideck(sharedMats) {
  const mats = sharedMats || createMaterials();
  const group = new THREE.Group();
  group.name = 'Helideck';

  const padY = 3.8; // Height of helideck landing surface above quarters roof // GUESS
  const padRadius = 11.0; // ~22 m diameter across // GUESS
  const padThickness = 0.55; // GUESS
  const netOutRadius = padRadius + 1.85; // GUESS

  function createHelideckTexture() {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;

    // Non-slip weathered grey-green deck surface
    ctx.fillStyle = '#4e5452';
    ctx.fillRect(0, 0, size, size);

    // Outer white rim circle
    ctx.strokeStyle = '#e8ecea';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(c, c, size * 0.45, 0, Math.PI * 2);
    ctx.stroke();

    // Yellow touchdown / positioning circle (TD/PM)
    ctx.strokeStyle = '#f2c200';
    ctx.lineWidth = 42;
    ctx.beginPath();
    ctx.arc(c, c, size * 0.29, 0, Math.PI * 2);
    ctx.stroke();

    // Crisp white 'H'
    ctx.fillStyle = '#f5f7f8';
    ctx.fillRect(c - 120, c - 170, 52, 340);
    ctx.fillRect(c + 68, c - 170, 52, 340);
    ctx.fillRect(c - 120, c - 26, 240, 52);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const heliSurfaceMat = new THREE.MeshStandardMaterial({
    map: createHelideckTexture(),
    roughness: 0.78,
    metalness: 0.18,
  });

  const netMat = new THREE.MeshStandardMaterial({
    color: 0x3b444b,
    roughness: 0.8,
    metalness: 0.4,
    wireframe: true,
    side: THREE.DoubleSide,
  });

  const greenLightMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 1.8,
    roughness: 0.25,
    metalness: 0.1,
  });

  const sockOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xe85a0a,
    roughness: 0.65,
    metalness: 0.05,
  });

  const sockWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf0f2f4,
    roughness: 0.65,
    metalness: 0.05,
  });

  // ---------------------------------------------------------------------------
  // 1. Octagonal Landing Pad (flat edges aligned with N, S, E, W)
  // ---------------------------------------------------------------------------
  const padGeom = new THREE.CylinderGeometry(padRadius, padRadius, padThickness, 8);
  const padMesh = new THREE.Mesh(padGeom, [
    mats.steelMid,
    heliSurfaceMat,
    mats.steelDark,
  ]);
  padMesh.position.set(0, padY - padThickness / 2, 0);
  padMesh.rotation.y = Math.PI / 8;
  group.add(padMesh);

  // ---------------------------------------------------------------------------
  // 2. Underside Steel Support Truss & Cantilevered Angled Struts
  // ---------------------------------------------------------------------------
  // The helideck centre is 8 m WEST of the accommodation centre (it overhangs the
  // west edge). The accommodation roof lies at local x = +3 .. +13 and z = -10 .. +10,
  // so every vertical support leg is placed ON the roof, not in mid-air.
  const roofMinX = 3.0;   // local x of the accommodation west wall (GUESS from the layout)
  const roofMaxX = 12.5;  // local x near the accommodation east wall
  const supportPositions = [
    [4.0, -6.0], [8.0, -6.0], [12.0, -6.0],
    [4.0,  0.0], [8.0,  0.0], [12.0,  0.0],
    [4.0,  6.0], [8.0,  6.0], [12.0,  6.0],
  ]; // GUESS

  for (const [sx, sz] of supportPositions) {
    const col = makeCylinderBetween(
      new THREE.Vector3(sx, 0, sz),
      new THREE.Vector3(sx, padY - padThickness, sz),
      0.26,
      0.26,
      mats.steelMid,
      10
    );
    if (col) group.add(col);
  }

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rx = Math.cos(ang) * (padRadius * 0.88);
    const rz = Math.sin(ang) * (padRadius * 0.88);
    const bz = Math.max(-6.0, Math.min(6.0, rz));
    // Over the roof: strut starts on the roof. Over the west overhang: a knee brace
    // starts on the accommodation west wall, 2 m below the roof (above the walkway rails).
    const overhang = rx < roofMinX;
    const bx = overhang ? roofMinX : Math.min(roofMaxX, rx);
    const by = overhang ? -2.0 : 0.2;
    const strut = makeCylinderBetween(
      new THREE.Vector3(bx, by, bz),
      new THREE.Vector3(rx, padY - padThickness, rz),
      0.2,
      0.2,
      mats.steelMid,
      8
    );
    if (strut) group.add(strut);
  }

  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const p0 = new THREE.Vector3(Math.cos(a0) * (padRadius * 0.88), padY - padThickness - 0.15, Math.sin(a0) * (padRadius * 0.88));
    const p1 = new THREE.Vector3(Math.cos(a1) * (padRadius * 0.88), padY - padThickness - 0.15, Math.sin(a1) * (padRadius * 0.88));
    const beam = makeCylinderBetween(p0, p1, 0.18, 0.18, mats.steelDark, 6);
    if (beam) group.add(beam);
  }

  // ---------------------------------------------------------------------------
  // 3. Tilted-Outward Perimeter Safety Net with Openings on North & South Edges
  //    Stair routes arrive at local x ≈ +3.0 m on the North (-Z) and South (+Z)
  //    flat edges (indices i = 1 for South +Z, i = 5 for North -Z).
  // ---------------------------------------------------------------------------
  function addNetPanel(pIn0, pIn1, pOut0, pOut1) {
    const positions = new Float32Array([
      pIn0.x,  pIn0.y,  pIn0.z,
      pIn1.x,  pIn1.y,  pIn1.z,
      pOut0.x, pOut0.y, pOut0.z,
      pOut1.x, pOut1.y, pOut1.z,
    ]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setIndex([0, 1, 2, 1, 3, 2]);
    geom.computeVertexNormals();
    group.add(new THREE.Mesh(geom, netMat));

    // Outer tubular rim bar along the top edge of this net panel
    const bar = makeCylinderBetween(pOut0, pOut1, 0.05, 0.05, mats.steelMid, 6);
    if (bar) group.add(bar);
  }

  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;

    const pIn0 = new THREE.Vector3(Math.cos(a0) * padRadius, padY - 0.36, Math.sin(a0) * padRadius);
    const pIn1 = new THREE.Vector3(Math.cos(a1) * padRadius, padY - 0.36, Math.sin(a1) * padRadius);
    const pOut0 = new THREE.Vector3(Math.cos(a0) * netOutRadius, padY + 0.14, Math.sin(a0) * netOutRadius);
    const pOut1 = new THREE.Vector3(Math.cos(a1) * netOutRadius, padY + 0.14, Math.sin(a1) * netOutRadius);

    // Flat South edge (i === 1) and flat North edge (i === 5): leave gate open for stairs
    const midZ = (pIn0.z + pIn1.z) * 0.5;
    const isFlatNorthOrSouth = Math.abs(Math.abs(midZ) - padRadius * Math.cos(Math.PI / 8)) < 0.25;

    if (isFlatNorthOrSouth) {
      // Keep the left ~68% of the edge netted, leaving a ~2.7 m opening around x = +3.0 m
      const tGateStart = pIn0.x < pIn1.x ? 0.68 : 0.32;
      const gIn = new THREE.Vector3().lerpVectors(pIn0, pIn1, tGateStart);
      const gOut = new THREE.Vector3().lerpVectors(pOut0, pOut1, tGateStart);
      if (pIn0.x < pIn1.x) {
        addNetPanel(pIn0, gIn, pOut0, gOut);
      } else {
        addNetPanel(gIn, pIn1, gOut, pOut1);
      }
      // Small yellow gate stanchion post on the net opening edge
      const gatePost = makeCylinderBetween(
        new THREE.Vector3(gIn.x, padY, gIn.z),
        new THREE.Vector3(gIn.x, padY + 1.05, gIn.z),
        0.038,
        0.038,
        mats.safetyYellow,
        6
      );
      if (gatePost) group.add(gatePost);
    } else {
      addNetPanel(pIn0, pIn1, pOut0, pOut1);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Green Perimeter Edge Lights (16 evenly spaced)
  // ---------------------------------------------------------------------------
  const lightGeom = new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8);
  const lightInst = new THREE.InstancedMesh(lightGeom, greenLightMat, 16);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const r = padRadius * 0.91;
    dummy.position.set(Math.cos(ang) * r, padY + 0.1, Math.sin(ang) * r);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    lightInst.setMatrixAt(i, dummy.matrix);
  }
  lightInst.instanceMatrix.needsUpdate = true;
  group.add(lightInst);

  // ---------------------------------------------------------------------------
  // 5. Windsock on Tall Corner Pole (North-West outer rim)
  // ---------------------------------------------------------------------------
  const poleX = -padRadius * 0.68;
  const poleZ = -padRadius * 0.68;
  const poleH = 4.6; // GUESS
  const pole = makeCylinderBetween(
    new THREE.Vector3(poleX, padY, poleZ),
    new THREE.Vector3(poleX, padY + poleH, poleZ),
    0.055,
    0.075,
    mats.safetyYellow,
    8
  );
  if (pole) group.add(pole);

  const sockGroup = new THREE.Group();
  sockGroup.position.set(poleX, padY + poleH - 0.15, poleZ);
  sockGroup.rotation.z = -0.22;
  sockGroup.rotation.y = 0.6;
  const segCount = 5;
  for (let s = 0; s < segCount; s++) {
    const r1 = 0.28 - s * 0.032;
    const r2 = 0.28 - (s + 1) * 0.032;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(r2, r1, 0.44, 10, 1, true),
      s % 2 === 0 ? sockOrangeMat : sockWhiteMat
    );
    seg.rotation.z = -Math.PI / 2;
    seg.position.x = 0.22 + s * 0.44;
    sockGroup.add(seg);
  }
  group.add(sockGroup);

  return group;
}