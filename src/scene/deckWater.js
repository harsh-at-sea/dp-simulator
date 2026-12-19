// =============================================================
// deckWater.js — water ON the ship (visual only).
//
// WET DECK (switch: rain): while it rains the cargo deck gets darker and
//   shinier (wet steel reflects more), and dries slowly afterwards.
// RAIN SPLASHES (switch: rain): tiny white splashes pop up all over the
//   cargo deck, more of them in heavier rain.
// GREEN WATER (switch: greenWater): a PSV's aft deck is only about 2 m above
//   the water. The cargo deck is split into 8 lengths x 2 sides = 16 patches.
//   At the outer edge of each patch we check the wave height. When a crest
//   rises above the deck edge there, sea water pours on board onto THAT
//   patch, spreads to the patches next to it, then drains away through the
//   freeing ports in a few seconds. This happens in Rough
//   weather and storms, as it does on real supply ships.
//   (The water's weight is NOT added to the ship physics.)
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createShipFrame } from '../utils/coords.js';

export function createDeckWater(vesselRoot) {
  const H = CONFIG.hull, R = CONFIG.graphics.rain;
  const deckZ = -H.mainDeckAboveWL;                       // ship axes: z down, deck 2 m above water
  const x0 = H.transomX + 1.5, x1 = H.forecastleStartX - 1.5;   // cargo deck, aft end to the forecastle step
  const half = CONFIG.vessel.beam / 2 - 0.8;
  const frame = createShipFrame();
  vesselRoot.add(frame);
  let rainOn = CONFIG.graphics.effects.rain, greenOn = CONFIG.graphics.effects.greenWater;

  // ---------- Wet deck: blend the deck material between dry and wet ----------
  const deckMat = vesselRoot.userData.hull.deckMaterial;
  const dry = { rough: deckMat.roughness, metal: deckMat.metalness, colour: deckMat.color.clone() };
  let wetness = 0, water = 0;

  // ---------- Rain splashes: a small pool of points on the deck ----------
  const SPLASH = 260;
  const sp = new Float32Array(SPLASH * 3), spLife = new Float32Array(SPLASH);
  for (let i = 0; i < SPLASH; i++) sp[i * 3 + 2] = 1000;  // parked far away (ship z = down)
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const splashes = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: 0xe8f2f7, size: 0.12, transparent: true, opacity: 0.7, depthWrite: false }));
  splashes.frustumCulled = false;
  frame.add(splashes);
  let spNext = 0, spCarry = 0;

  // ---------- Green water: 16 patches over the cargo deck ----------
  const foam = foamTexture();
  foam.repeat.set(1.2, 1);
  const NX = 8, len = (x1 - x0) / NX;
  const patchGeo = new THREE.PlaneGeometry(len, half);  // lies flat in ship x-y (forward, starboard)
  const patches = [];
  for (let i = 0; i < NX; i++) for (const side of [-1, 1]) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6f8f96, map: foam, transparent: true, opacity: 0, roughness: 0.1, metalness: 0.1, depthWrite: false,
    });
    const mesh = new THREE.Mesh(patchGeo, mat);
    mesh.position.set(x0 + (i + 0.5) * len, side * half / 2, deckZ - 0.05);
    mesh.renderOrder = 3;
    mesh.visible = false;
    frame.add(mesh);
    const check = new THREE.Object3D();                 // just outside the bulwark, at deck height
    check.position.set(x0 + (i + 0.5) * len, side * (half + 0.8), deckZ);
    frame.add(check);
    patches.push({ i, side, mesh, check, water: 0 });
  }
  let shipped = 0;                                         // count of seas shipped (for testing)
  const level = new Float32Array(patches.length);
  const p = new THREE.Vector3();

  // Every frame. rainAmount 0..1, elevation(x, z) = sea height there.
  function update(dt, rainAmount, elevation) {
    // Wet deck: wets in about 20 s of rain, dries in about 2 minutes
    const wetTarget = rainOn ? Math.min(1, rainAmount * 1.5) : 0;
    wetness += (wetTarget - wetness) * Math.min(1, dt / (wetTarget > wetness ? 20 : 120));
    const wetAll = Math.max(wetness, Math.min(1, water * 3));
    deckMat.roughness = dry.rough * (1 - 0.65 * wetAll);
    deckMat.metalness = dry.metal + 0.25 * wetAll;
    deckMat.color.copy(dry.colour).multiplyScalar(1 - 0.35 * wetAll);

    // Rain splashes
    splashes.visible = rainOn && rainAmount > 0;
    if (splashes.visible) {
      spCarry += rainAmount * 400 * dt;
      while (spCarry >= 1) {
        spCarry -= 1;
        const k = spNext; spNext = (spNext + 1) % SPLASH;
        sp[k * 3] = x0 + Math.random() * (x1 - x0);
        sp[k * 3 + 1] = (Math.random() * 2 - 1) * half;
        sp[k * 3 + 2] = deckZ - 0.08;
        spLife[k] = 0.12 + Math.random() * 0.1;
      }
    }
    for (let k = 0; k < SPLASH; k++) {
      if (spLife[k] <= 0) continue;
      spLife[k] -= dt;
      sp[k * 3 + 2] -= 0.6 * dt;                          // the droplet jumps up a little (z is down)
      if (spLife[k] <= 0) sp[k * 3 + 2] = 1000;
    }
    spGeo.attributes.position.needsUpdate = true;

    // Green water: at each patch, how far does the sea come above the deck edge?
    let deepest = 0;
    patches.forEach((P, k) => {
      let over = 0;
      if (greenOn) { P.check.getWorldPosition(p); over = elevation(p.x, p.z) - p.y; }
      if (over > 0.05) {                                  // a sea comes on board here: water rises quickly
        if (P.water < 0.05) shipped++;
        P.water = Math.min(0.8, P.water + over * dt * 3);
      } else {
        P.water = Math.max(0, P.water - dt * 0.18);       // drains through the freeing ports (about 4 s)
      }
      deepest = Math.max(deepest, P.water);
    });
    // Water spreads: each patch is pulled towards the average of its neighbours
    patches.forEach((P, k) => {
      let sum = 0, n = 0;
      for (const Q of patches) if (Q !== P && Math.abs(Q.i - P.i) + (Q.side !== P.side ? 1 : 0) === 1) { sum += Q.water; n++; }
      level[k] = P.water + (sum / n - P.water) * Math.min(1, dt * 1.5);
    });
    patches.forEach((P, k) => {
      P.water = level[k];
      P.mesh.visible = P.water > 0.01;
      P.mesh.material.opacity = Math.min(0.75, P.water * 2);
      P.mesh.position.z = deckZ - 0.05 - P.water * 0.5;
    });
    foam.offset.x += dt * 0.35;                           // the water sloshes along the deck
    foam.offset.y += dt * 0.08 * Math.sin(performance.now() / 700);
    water = deepest;
  }

  return {
    update,
    setRain: (on) => { rainOn = on; },
    setGreenWater: (on) => { greenOn = on; },
    seasShipped: () => shipped,
  };
}

function foamTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(150,175,185)';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 300; i++) {
    const x = Math.random() * 128, y = Math.random() * 128, r = 1 + Math.random() * 5;
    g.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.6})`;
    for (const dx of [-128, 0, 128]) for (const dy of [-128, 0, 128]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
