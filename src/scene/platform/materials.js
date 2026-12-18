import * as THREE from 'three';

/**
 * Shared material library and small geometry helpers for the offshore platform.
 * Uses MeshStandardMaterial everywhere except the flare flame (MeshBasicMaterial).
 */

function createSplashZoneTexture() {
  // Subtle vertical weathering band for the waterline splash zone (y = -2 m to +3 m)
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#d9a422'); // weathered yellow paint above
  grad.addColorStop(0.28, '#b5a888'); // faded chalky band seen in real photo
  grad.addColorStop(0.55, '#6e4526'); // rust / splash zone
  grad.addColorStop(0.78, '#363b22'); // wet dark algae line
  grad.addColorStop(1.0, '#1e2b1d'); // dark marine growth below
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Add subtle vertical streaks for salt and rust staining
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * w;
    const sw = 1 + Math.random() * 3;
    const yStart = Math.random() * (h * 0.5);
    const yLen = 40 + Math.random() * 140;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(65, 35, 18, 0.22)' : 'rgba(28, 42, 24, 0.25)';
    ctx.fillRect(x, yStart, sw, yLen);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createMaterials() {
  return {
    // Jacket & primary yellow steelwork
    jacketYellow: new THREE.MeshStandardMaterial({
      color: 0xe6ab1c,
      roughness: 0.48,
      metalness: 0.42,
    }),
    // Weathered yellow/rust/algae transition right at the waterline
    splashZone: new THREE.MeshStandardMaterial({
      map: createSplashZoneTexture(),
      roughness: 0.82,
      metalness: 0.22,
    }),
    // Submerged steel covered in dark marine growth
    marineGrowth: new THREE.MeshStandardMaterial({
      color: 0x222d22,
      roughness: 0.94,
      metalness: 0.12,
    }),
    // Slightly lighter fouled steel for submerged anodes
    anodeGrey: new THREE.MeshStandardMaterial({
      color: 0x7c857f,
      roughness: 0.72,
      metalness: 0.55,
    }),
    // Red-orange marker band seen on horizontal tie-beam
    markerOrange: new THREE.MeshStandardMaterial({
      color: 0xc84b24,
      roughness: 0.55,
      metalness: 0.3,
    }),
    // Structural & secondary steels
    steelDark: new THREE.MeshStandardMaterial({
      color: 0x394046,
      roughness: 0.58,
      metalness: 0.68,
    }),
    steelMid: new THREE.MeshStandardMaterial({
      color: 0x677179,
      roughness: 0.52,
      metalness: 0.62,
    }),
    deckPlate: new THREE.MeshStandardMaterial({
      color: 0x4b5359,
      roughness: 0.78,
      metalness: 0.42,
    }),
    safetyYellow: new THREE.MeshStandardMaterial({
      color: 0xf2c200,
      roughness: 0.42,
      metalness: 0.35,
    }),
    // Cladding, trim & glazing
    whiteCladding: new THREE.MeshStandardMaterial({
      color: 0xe1e4e6,
      roughness: 0.54,
      metalness: 0.18,
    }),
    trimGrey: new THREE.MeshStandardMaterial({
      color: 0x52606d,
      roughness: 0.5,
      metalness: 0.45,
    }),
    windowGlass: new THREE.MeshStandardMaterial({
      color: 0x162a38,
      roughness: 0.15,
      metalness: 0.85,
    }),
    // Derricks
    derrickRed: new THREE.MeshStandardMaterial({
      color: 0xa82824,
      roughness: 0.5,
      metalness: 0.45,
    }),
    derrickWhite: new THREE.MeshStandardMaterial({
      color: 0xe6e8ea,
      roughness: 0.5,
      metalness: 0.25,
    }),
    derrickDark: new THREE.MeshStandardMaterial({
      color: 0x463a36,
      roughness: 0.62,
      metalness: 0.58,
    }),
    // Lifeboat, pipework & rubber
    lifeboatOrange: new THREE.MeshStandardMaterial({
      color: 0xe85a0a,
      roughness: 0.34,
      metalness: 0.18,
    }),
    pipeGrey: new THREE.MeshStandardMaterial({
      color: 0x8d97a0,
      roughness: 0.44,
      metalness: 0.72,
    }),
    rubberBlack: new THREE.MeshStandardMaterial({
      color: 0x1c1e20,
      roughness: 0.9,
      metalness: 0.05,
    }),
    // Flare flame (MeshBasicMaterial allowed only for flare flame)
    flameOuter: new THREE.MeshBasicMaterial({
      color: 0xff5a00,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
    flameInner: new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    }),
  };
}

const Y_UP = new THREE.Vector3(0, 1, 0);

/**
 * Helper: builds a cylinder mesh spanning cleanly from p1 to p2.
 */
export function makeCylinderBetween(p1, p2, radiusTop, radiusBot, material, radialSegs = 12) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  if (len < 0.001) return null;

  const geom = new THREE.CylinderGeometry(radiusTop, radiusBot, len, radialSegs, 1);
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(Y_UP, dir.normalize());
  return mesh;
}