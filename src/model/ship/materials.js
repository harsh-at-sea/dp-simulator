import * as THREE from 'three';

/**
 * Creates a crisp CanvasTexture for an SWL (Safe Working Load) rating plate.
 */
export function createSwlPlateTexture({
  title = 'OFFSHORE CRANE',
  swl = 'SWL 100 t @ 12 m',
  subtitle = 'AHC SUBSEA',
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // Cream/white industrial plate with dark border
  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.lineWidth = 10;
  ctx.strokeStyle = '#1b1e23';
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  // Hazard header strip
  ctx.fillStyle = '#e5a910';
  ctx.fillRect(18, 18, canvas.width - 36, 38);

  ctx.fillStyle = '#111315';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, canvas.width / 2, 37);

  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(swl, canvas.width / 2, 112);

  ctx.fillStyle = '#3b4048';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(subtitle, canvas.width / 2, 162);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Creates a yellow/black diagonal hazard stripe texture for boom tips and rests.
 */
export function createHazardStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#181a1d';
  const stripeW = 32;
  for (let i = -256; i < 512; i += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeW, 0);
    ctx.lineTo(i + stripeW - 256, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Shared MeshStandardMaterial palette for PSV deck equipment.
 */
export function createShipMaterials() {
  const swlTex = createSwlPlateTexture();
  const hazardTex = createHazardStripeTexture();

  return {
    hullRed: new THREE.MeshStandardMaterial({
      color: 0x9c2a1e,
      roughness: 0.52,
      metalness: 0.15,
    }),
    pedestalRed: new THREE.MeshStandardMaterial({
      color: 0x9e2c1f,
      roughness: 0.45,
      metalness: 0.2,
    }),
    craneCream: new THREE.MeshStandardMaterial({
      color: 0xe6e0d2,
      roughness: 0.42,
      metalness: 0.18,
    }),
    superstructureWhite: new THREE.MeshStandardMaterial({
      color: 0xf2f4f7,
      roughness: 0.45,
      metalness: 0.1,
    }),
    radarBlue: new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.36,
      metalness: 0.28,
    }),
    rescueOrange: new THREE.MeshStandardMaterial({
      color: 0xe85310,
      roughness: 0.4,
      metalness: 0.12,
    }),
    safetyYellow: new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.45,
      metalness: 0.15,
    }),
    hazardStripe: new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.48,
      metalness: 0.15,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x3b414a,
      roughness: 0.55,
      metalness: 0.72,
    }),
    chromeRod: new THREE.MeshStandardMaterial({
      color: 0xd5dce3,
      roughness: 0.16,
      metalness: 0.94,
    }),
    wireRope: new THREE.MeshStandardMaterial({
      color: 0x1d2024,
      roughness: 0.68,
      metalness: 0.65,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: 0x22252a,
      roughness: 0.85,
      metalness: 0.05,
    }),
    cabGlass: new THREE.MeshStandardMaterial({
      color: 0x263845,
      roughness: 0.08,
      metalness: 0.35,
      transparent: true,
      opacity: 0.72,
    }),
    swlPlate: new THREE.MeshStandardMaterial({
      map: swlTex,
      roughness: 0.4,
      metalness: 0.2,
    }),
  };
}