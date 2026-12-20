import * as THREE from 'three';
import { HULL_DIMS, getHalfBreadthAt } from './hullShape.js';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, { repeatX = 1, repeatY = 1, wrap = THREE.ClampToEdgeWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Subtle plate seams + light speckle texture for shell bands (leaves room for weathering).
 */
// -----------------------------------------------------------------------------
// Claude (finish pass, 20 Dec): steel PLATING texture for the hull shell. One tile = 12 m along
// the ship x 6 m high (repeated with the shell UVs u = z/288, v = y/32): 2 plates of 6 m in each
// strake, strakes 2 m high, weld seams (dark line + light edge), a little tone change from plate
// to plate, short rust runs below some seams and a few paint chips. Returns { map, bump }.
// -----------------------------------------------------------------------------
function createHullPlatingTexture(baseHex, seed = 7, rustiness = 1) {
  const W = 1024, H = 512;                    // 12 m x 6 m  ->  85 px per metre
  const [canvas, ctx] = makeCanvas(W, H);
  const [bcanvas, bctx] = makeCanvas(W, H);   // bump: weld beads raised
  const rand = seededRand(seed);
  const base = new THREE.Color(baseHex);
  bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, W, H);
  // plates: 2 x 3 per tile, each a slightly different tone
  const pw = W / 2, ph = H / 3;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
    const c = base.clone().offsetHSL(0, (rand() - 0.5) * 0.04, (rand() - 0.5) * 0.035);
    ctx.fillStyle = '#' + c.getHexString();
    ctx.fillRect(i * pw, j * ph, pw, ph);
    // soft gradient inside the plate (plates are never perfectly flat)
    const gr = ctx.createLinearGradient(i * pw, j * ph, i * pw, (j + 1) * ph);
    gr.addColorStop(0, 'rgba(255,255,255,0.035)');
    gr.addColorStop(1, 'rgba(0,0,0,0.05)');
    ctx.fillStyle = gr;
    ctx.fillRect(i * pw, j * ph, pw, ph);
  }
  // fine speckle / paint texture
  for (let k = 0; k < 9000; k++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 2, 1 + rand() * 2);
  }
  // weld seams: horizontal (strake butts) and vertical (plate butts, staggered per strake)
  const seam = (x0, y0, x1, y1) => {
    ctx.strokeStyle = 'rgba(0,0,0,0.38)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0 + 1.5, y0 - 1.5); ctx.lineTo(x1 + 1.5, y1 - 1.5); ctx.stroke();
    bctx.strokeStyle = '#d0d0d0'; bctx.lineWidth = 4;
    bctx.beginPath(); bctx.moveTo(x0, y0); bctx.lineTo(x1, y1); bctx.stroke();
  };
  for (let j = 0; j <= 3; j++) seam(0, j * ph, W, j * ph);
  for (let j = 0; j < 3; j++) for (let i = 0; i <= 2; i++) {
    const x = (i * pw + (j % 2) * pw * 0.5) % W;
    seam(x, j * ph, x, (j + 1) * ph);
  }
  // rust runs below a few seams and chips
  ctx.globalAlpha = 0.55 * rustiness;
  for (let k = 0; k < 10; k++) {
    const x = rand() * W, y = Math.floor(rand() * 3) * ph + 2;
    const len = 25 + rand() * 90, w = 2 + rand() * 4;
    const gr = ctx.createLinearGradient(x, y, x, y + len);
    gr.addColorStop(0, 'rgba(110,55,25,0.85)');
    gr.addColorStop(1, 'rgba(110,55,25,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x, y, w, len);
  }
  for (let k = 0; k < 40; k++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(70,40,30,0.7)' : 'rgba(200,190,180,0.35)';
    const x = rand() * W, y = rand() * H, r = 1 + rand() * 3.5;
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(bcanvas);
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(288 / 12, 32 / 6);           // shell UVs: u = z/288, v = y/32
    t.anisotropy = 8;
  }
  return { map, bump };
}

function createShellSpeckleTexture(baseHex, seamHex, seed = 42) {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRand(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Faint plate seams
  ctx.strokeStyle = seamHex;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 1.5;
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Light speckle
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.6 + rand() * 1.4;
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#140c0a';
    ctx.fillRect(x, y, r, r);
  }
  ctx.globalAlpha = 1;

  return toTexture(canvas, { repeatX: 12, repeatY: 2, wrap: THREE.RepeatWrapping });
}

/**
 * Wooden deck planks running fore-and-aft (tiled every ~2 m).
 */
export function createCargoDeckTexture() {
  // Claude (20 Dec): richer timber deck sheathing — 1024 px tile (about 4.5 m across x 2 m),
  // 16 planks with their own tone, wood grain, staggered butt joints with bolt plugs, dark caulked
  // seams, grey weathered patches, rust drips, oil stains and drag scuffs from cargo.
  const [canvas, ctx] = makeCanvas(1024, 1024);
  const rand = seededRand(108);
  ctx.fillStyle = '#6c4931';
  ctx.fillRect(0, 0, 1024, 1024);
  const plankCount = 16;
  const plankW = 1024 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const x = i * plankW;
    const shade = (rand() - 0.5) * 30;
    ctx.fillStyle = `rgb(${110 + shade}, ${75 + shade * 0.7}, ${50 + shade * 0.5})`;
    ctx.fillRect(x, 0, plankW, 1024);
    // grain: long wavy streaks
    for (let k = 0; k < 14; k++) {
      ctx.strokeStyle = `rgba(${rand() > 0.5 ? '40,25,15' : '160,120,85'},${0.08 + rand() * 0.12})`;
      ctx.lineWidth = 0.8 + rand() * 1.6;
      const gx = x + 4 + rand() * (plankW - 8);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      for (let y = 0; y <= 1024; y += 64) ctx.lineTo(gx + Math.sin(y * 0.01 + k) * (1 + rand() * 2), y);
      ctx.stroke();
    }
    // knots
    if (rand() > 0.5) {
      ctx.fillStyle = 'rgba(45,28,16,0.45)';
      ctx.beginPath(); ctx.ellipse(x + plankW / 2, rand() * 1024, 4, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
    // caulked seam
    ctx.fillStyle = '#21160e';
    ctx.fillRect(x + plankW - 2, 0, 2, 1024);
  }
  // butt joints with two bolt plugs each
  for (let i = 0; i < plankCount; i++) {
    const x = i * plankW;
    for (const yJoint of [((i * 271 + 128) % 880) + 64, ((i * 271 + 640) % 880) + 64]) {
      ctx.fillStyle = 'rgba(30,18,10,0.6)';
      ctx.fillRect(x, yJoint, plankW, 2);
      ctx.fillStyle = 'rgba(40,26,16,0.7)';
      for (const dy of [-10, 12]) { ctx.beginPath(); ctx.arc(x + plankW / 2, yJoint + dy, 3, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // weathered grey patches (sun + salt)
  for (let k = 0; k < 10; k++) {
    const gx = rand() * 1024, gy = rand() * 1024, r = 60 + rand() * 140;
    const gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
    gr.addColorStop(0, 'rgba(150,140,125,0.22)');
    gr.addColorStop(1, 'rgba(150,140,125,0)');
    ctx.fillStyle = gr; ctx.fillRect(gx - r, gy - r, 2 * r, 2 * r);
  }
  // oil stains
  for (let k = 0; k < 6; k++) {
    const gx = rand() * 1024, gy = rand() * 1024, r = 20 + rand() * 45;
    const gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
    gr.addColorStop(0, 'rgba(15,10,8,0.45)');
    gr.addColorStop(1, 'rgba(15,10,8,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(gx, gy, r, r * 0.6, rand() * 3, 0, Math.PI * 2); ctx.fill();
  }
  // drag scuffs (cargo dragged fore-aft)
  ctx.strokeStyle = 'rgba(200,170,130,0.12)';
  for (let k = 0; k < 25; k++) {
    ctx.lineWidth = 1 + rand() * 3;
    const gx = rand() * 1024, gy = rand() * 1024;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + (rand() - 0.5) * 20, gy + 80 + rand() * 200); ctx.stroke();
  }
  // fine speckle
  for (let i = 0; i < 4000; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(20,14,10,0.12)' : 'rgba(255,230,200,0.05)';
    ctx.fillRect(rand() * 1024, rand() * 1024, 2, 2);
  }

  const repeatZ = (HULL_DIMS.sternZ - HULL_DIMS.forecastleStepZ) / 2.0; // 2 m tile
  return toTexture(canvas, { repeatX: 4, repeatY: repeatZ, wrap: THREE.RepeatWrapping });
}

/**
 * Grey non-slip steel texture for the forecastle deck.
 */
export function createForecastleDeckTexture() {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRand(303);

  ctx.fillStyle = '#6c737c';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = 'rgba(235, 240, 245, 0.18)';
  for (let y = 8; y < 512; y += 16) {
    for (let x = 8; x < 512; x += 16) {
      ctx.fillRect(x, y, 4, 2);
      ctx.fillRect(x + 6, y + 6, 2, 4);
    }
  }

  ctx.fillStyle = 'rgba(18, 22, 28, 0.12)';
  for (let i = 0; i < 800; i++) {
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }

  return toTexture(canvas, { repeatX: 6, repeatY: 10, wrap: THREE.RepeatWrapping });
}

function createTextDecalTexture(lines, { bg = null, fg = '#ffffff', border = null, font = 'bold 92px sans-serif', w = 1024 } = {}) {
  // Claude fix: canvas width w is an option, so the canvas has the same shape as the patch (letters not stretched)
  const [canvas, ctx] = makeCanvas(w, 256);
  ctx.clearRect(0, 0, w, 256);

  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, 256);
  }
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, w - 20, 236);
  }

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font;

  if (lines.length === 1) {
    ctx.fillText(lines[0], w / 2, 128);
  } else {
    ctx.fillText(lines[0], w / 2, 86);
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText(lines[1], w / 2, 178);
  }

  return toTexture(canvas);
}

function createRescueZoneTexture() {
  const [canvas, ctx] = makeCanvas(1024, 320);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1024, 320);

  // Black/white hatched border
  const hatchW = 28;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1024, 320);
  ctx.rect(36, 36, 952, 248);
  ctx.clip('evenodd');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1024, 320);
  ctx.fillStyle = '#141619';
  for (let i = -320; i < 1344; i += hatchW * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + hatchW, 0);
    ctx.lineTo(i + hatchW - 320, 320);
    ctx.lineTo(i - 320, 320);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = '#141619';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 952, 248);

  ctx.fillStyle = '#111316';
  ctx.font = 'bold 118px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RESCUE ZONE', 512, 164);

  return toTexture(canvas);
}

// Claude fix: real metric draught marks. They count from the KEEL (6 m below the waterline), so the
// waterline reads 6M. The patch covers y = -2 .. +2 (draught 8 m down to 4 m): 256 px per metre.
// Numbers are 10 cm tall every 20 cm, the bottom of each number is at its draught; whole metres read "5M".
function createDraughtTexture() {
  const [canvas, ctx] = makeCanvas(128, 1024);
  ctx.clearRect(0, 0, 128, 1024);
  ctx.fillStyle = '#f3f5f8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  const pxPerM = 256;
  for (let d10 = 40; d10 <= 80; d10 += 2) {
    const y = 6 - d10 / 10;                       // height of this draught above the waterline
    const row = (2 - y) * pxPerM;                 // canvas row (top of the canvas = y +2)
    const whole = d10 % 10 === 0;
    ctx.font = `bold ${Math.round(0.1 * pxPerM * 1.3)}px sans-serif`;
    ctx.fillText(whole ? `${d10 / 10}M` : `${d10 % 10}`, whole ? 10 : 46, row);
  }
  return toTexture(canvas);
}

function createPlimsollTexture() {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = '#f5f7fa';
  ctx.fillStyle = '#f5f7fa';
  ctx.lineWidth = 8;

  // Load-line disc + IR markings
  ctx.beginPath();
  ctx.arc(128, 128, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(58, 128);
  ctx.lineTo(198, 128);
  ctx.stroke();

  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('I', 72, 114);
  ctx.fillText('R', 184, 114);

  return toTexture(canvas);
}

function createThrusterSignTexture() {
  const [canvas, ctx] = makeCanvas(512, 160);
  const stripeW = 32;
  for (let x = 0; x < 512; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#d62828' : '#f7f9fb';
    ctx.fillRect(x, 0, stripeW, 160);
  }
  ctx.strokeStyle = '#181a1f';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 152);

  ctx.fillStyle = '#111315';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillRect(54, 44, 404, 72);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('BOW THRUSTER', 256, 82);

  return toTexture(canvas);
}

/**
 * Builds a curved decal patch 2.5 cm off the hull shell following getHalfBreadthAt(z, y).
 * For port side (-X), U is flipped so text reads left-to-right from outside.
 */
function buildCurvedSideDecal({
  name,
  side, // -1 port, +1 starboard
  zStart,
  zEnd,
  yBot,
  yTop,
  texture,
  offset = 0.025,
  zSegs = 16,
  ySegs = 4,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= ySegs; iy++) {
    const ty = iy / ySegs;
    const y = yBot + (yTop - yBot) * ty;
    for (let iz = 0; iz <= zSegs; iz++) {
      const tz = iz / zSegs;
      const z = zStart + (zEnd - zStart) * tz;
      const x = side * (getHalfBreadthAt(z, y) + offset);
      positions.push(x, y, z);

      // Keep text readable (not mirrored) from outside on both port and starboard
      const u = side > 0 ? 1 - tz : tz;
      uvs.push(u, ty);
    }
  }

  const stride = zSegs + 1;
  for (let iy = 0; iy < ySegs; iy++) {
    for (let iz = 0; iz < zSegs; iz++) {
      const a = iy * stride + iz;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (side > 0) {
        indices.push(a, c, d, a, d, b);
      } else {
        indices.push(a, d, c, a, b, d);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.48,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = name;
  return mesh;
}

/**
 * Applies CanvasTexture shell paint, deck textures, red cargo grid strips, and decals to 'hull'.
 */
export function applyHullPaint(hull, mats) {
  // 1. Height-mapped shell textures (kept on existing hullShellAbove / hullBootTop / hullShellBelow)
  const aboveMesh = hull.getObjectByName('hullShellAbove');
  const bootMesh = hull.getObjectByName('hullBootTop');
  const belowMesh = hull.getObjectByName('hullShellBelow');

  if (aboveMesh) {
    const t = createHullPlatingTexture('#b8281d', 11, 1);   // Claude: plated steel texture
    aboveMesh.material = new THREE.MeshStandardMaterial({
      map: t.map, bumpMap: t.bump, bumpScale: 0.6,
      roughness: 0.5,
      metalness: 0.16,
    });
  }
  if (bootMesh) {
    const tb = createHullPlatingTexture('#231414', 22, 0.4);
    bootMesh.material = new THREE.MeshStandardMaterial({
      map: tb.map, bumpMap: tb.bump, bumpScale: 0.6,
      roughness: 0.62,
      metalness: 0.25,
    });
  }
  if (belowMesh) {
    const tl = createHullPlatingTexture('#4a1915', 33, 0.6);
    belowMesh.material = new THREE.MeshStandardMaterial({
      map: tl.map, bumpMap: tl.bump, bumpScale: 0.6,
      roughness: 0.72,
      metalness: 0.15,
    });
  }

  // 2. Cargo deck & forecastle deck textures
  const cargoDeck = hull.getObjectByName('cargoDeck');
  if (cargoDeck) {
    cargoDeck.material = new THREE.MeshStandardMaterial({
      map: createCargoDeckTexture(),
      roughness: 0.8,
      metalness: 0.08,
    });
  }

  const foreDeck = hull.getObjectByName('forecastleDeck');
  if (foreDeck) {
    foreDeck.material = new THREE.MeshStandardMaterial({
      map: createForecastleDeckTexture(),
      roughness: 0.68,
      metalness: 0.35,
    });
  }

  // 3. Red grid strips on cargo deck (every 3.6 m across, along at x = -4.5, 0, +4.5)
  const gridGroup = new THREE.Group();
  gridGroup.name = 'cargoDeckGrid';
  const gridMat = new THREE.MeshStandardMaterial({
    color: 0xb8291e,
    roughness: 0.55,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  const deckY = HULL_DIMS.cargoDeckY + 0.032;
  const cargoLen = HULL_DIMS.sternZ - HULL_DIMS.forecastleStepZ;
  const cargoCenterZ = HULL_DIMS.forecastleStepZ + cargoLen * 0.5;

  for (const x of [-4.5, 0, 4.5]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.14, cargoLen - 1.5), gridMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(x, deckY, cargoCenterZ);
    gridGroup.add(strip);
  }
  for (let z = HULL_DIMS.sternZ - 3.6; z > HULL_DIMS.forecastleStepZ + 1.0; z -= 3.6) {
    const span = Math.max(2.0, getHalfBreadthAt(z, HULL_DIMS.cargoDeckY) * 1.82);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(span, 0.14), gridMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, deckY, z);
    gridGroup.add(strip);
  }
  hull.add(gridGroup);

  // 4. Curved decals (2.5 cm off shell, polygonOffset, non-mirrored text)
  const bowNameTex = createTextDecalTexture(['AEMA'], { font: 'bold 170px sans-serif' });
  const sternNameTex = createTextDecalTexture(['AEMA', 'MUMBAI'], { font: 'bold 88px sans-serif' });
  const sideAftNameTex = createTextDecalTexture(['AEMA  ·  MUMBAI'], { font: 'bold 150px sans-serif', w: 2048 });
  const draughtTex = createDraughtTexture();
  const plimsollTex = createPlimsollTexture();
  const rescueTex = createRescueZoneTexture();
  const thrusterTex = createThrusterSignTexture();

  const decals = new THREE.Group();
  decals.name = 'hullDecals';

  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'Port' : 'Stbd';

    decals.add(
      buildCurvedSideDecal({
        name: `bowName${tag}`,
        side,
        zStart: -30.5,   // Claude: 6.5 m x 1.4 m (was 10 m x 1.2 m: small, stretched letters)
        zEnd: -24.0,
        yBot: 3.9,
        yTop: 5.3,
        texture: bowNameTex,
      })
    );

    decals.add(
      buildCurvedSideDecal({
        name: `aftName${tag}`,
        side,
        zStart: 26.4,    // Claude: between the fender pairs and below the freeing ports (they hid the old one)
        zEnd: 31.6,
        yBot: 1.32,
        yTop: 1.97,
        texture: sideAftNameTex,
      })
    );

    decals.add(
      buildCurvedSideDecal({
        name: `draughtBow${tag}`,
        side,
        zStart: -34.0,
        zEnd: -33.5,
        yBot: -2.0,
        yTop: 2.0,
        texture: draughtTex,
        zSegs: 4,
        ySegs: 8,
      })
    );

    decals.add(
      buildCurvedSideDecal({
        name: `draughtStern${tag}`,
        side,
        zStart: 36.8,
        zEnd: 37.3,
        yBot: -2.0,
        yTop: 2.0,
        texture: draughtTex,
        zSegs: 4,
        ySegs: 6,
      })
    );

    decals.add(
      buildCurvedSideDecal({
        name: `plimsoll${tag}`,
        side,
        zStart: 8.6,     // Claude: moved out from behind the RESCUE ZONE board (GUESS, just aft of it);
        zEnd: 10.0,      // centred on the summer load line y = 0 and below the fender belt
        yBot: -0.7,
        yTop: 0.7,
        texture: plimsollTex,
        zSegs: 4,
        ySegs: 4,
      })
    );

    decals.add(
      buildCurvedSideDecal({
        name: `rescueZone${tag}`,
        side,
        zStart: -3.5,
        zEnd: 4.0,
        yBot: 0.3,
        yTop: 2.6,
        texture: rescueTex,
        zSegs: 16,
        ySegs: 4,
      })
    );

    decals.add(
      buildCurvedSideDecal({
        name: `thrusterSign${tag}`,
        side,
        zStart: -29.3,   // Claude: smaller and below the fender belt (the belt hid it), over the tunnels
        zEnd: -27.7,
        yBot: 0.28,
        yTop: 0.68,
        texture: thrusterTex,
        zSegs: 10,
        ySegs: 2,
      })
    );
  }

  // Transom decal ("AEMA" / "MUMBAI") at z = +40.03
  const transomDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.0),
    new THREE.MeshStandardMaterial({
      map: sternNameTex,
      transparent: true,
      alphaTest: 0.08,
      roughness: 0.48,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  transomDecal.name = 'transomNameDecal';
  transomDecal.position.set(0, 0.62, HULL_DIMS.sternZ + 0.03);   // Claude: below the stern roller (was in the roller gap)
  decals.add(transomDecal);

  // Keep reference to mats available if callers inspect it
  decals.userData.sharedMaterials = mats;
  hull.add(decals);
}