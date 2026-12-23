// =============================================================
// shipLights.js — the ship's lights (Level 12). Visual only.
//
// NAVIGATION LIGHTS (switch: navLights), following COLREG Rule 27(b) for a
// vessel restricted in her ability to manoeuvre (a ship on DP is one):
//   RAM lights (red-white-red, all round): always on.
//   Masthead, sidelights and sternlight: only when MAKING WAY THROUGH THE WATER
//   (speed through the water above 0.3 kn — on DP against a current the ship
//   is still, but water flows past her, so they are usually on).
// Each light is seen only inside its sector, like the real lamp screens:
//   masthead  225°  (from right ahead to 22.5° abaft the beam, both sides)
//   sidelight 112.5° each side (green starboard, red port)
//   sternlight 135° (67.5° either side of right astern)
// The glow is faint by day and bright at dusk and night.
//
// DECK LIGHTS (switch: deckLights): two floodlights on the aft face of the
//   accommodation light the cargo deck, and the windows glow, at dusk / night.
// DP ALERT LIGHTS (switch: dpAlertLights): green / yellow / red lamps on the
//   bridge roof: green = DP normal, yellow = degraded (consequence analysis
//   failed, a thruster or switchboard lost), red = position / heading alarm or
//   position lost, off = DP not in control. Real DP ships have these on the
//   bridge and on deck so the crew can see the DP status at a glance.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createShipFrame } from '../utils/coords.js';
import { materials } from '../model/parts.js';

const SECTORS = {           // [from, to] in degrees relative to the bow (+ = starboard)
  masthead: [-112.5, 112.5], stbd: [0, 112.5], port: [-112.5, 0], stern: [112.5, 247.5], ram: null,
};

export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.15, 'rgba(255,255,255,0.8)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.15)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createShipLights(vesselRoot) {
  const E = CONFIG.graphics.effects;
  const M = materials();
  const tex = glowTexture();
  const sw = { nav: E.navLights, deck: E.deckLights, dp: E.dpAlertLights, spots: true };

  const glows = [];
  const sprite = (colour) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: colour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    s.renderOrder = 5; glows.push({ material: s.material, base: new THREE.Color(colour) });
    return s;
  };

  // ---------- Navigation lights: find the lamps on the ship ----------
  // MV AEMA (Dec 2026): markers mastheadFwd, ramTop / ramMid / ramBottom (red-white-red),
  // sidelightPort / sidelightStbd (lens meshes) and sternLight. Level 3 names still work.
  const BY_NAME = {
    mastheadFwd: ['masthead', 0xfff4d6], mastheadAft: ['masthead', 0xfff4d6], ramTop: ['ram', 0xff2a1a], ramMid: ['ram', 0xfff4d6], ramBottom: ['ram', 0xff2a1a],
    sidelightStbd: ['stbd', 0x30ff60], sidelightPort: ['port', 0xff2a1a], sternLight: ['stern', 0xfff4d6],
  };
  const nav = [];
  vesselRoot.traverse((o) => {
    if (BY_NAME[o.name]) {
      const [kind, colour] = BY_NAME[o.name];
      const s = sprite(colour);
      o.add(s);
      nav.push({ kind, s });
      return;
    }
    if (!o.isMesh) return;
    let kind = null, colour = null;
    if (o.name === 'mastheadLight') { kind = 'masthead'; colour = 0xfff4d6; }
    else if (o.name === 'sternLight') { kind = 'stern'; colour = 0xfff4d6; }
    else if (o.name.startsWith('ram')) { kind = 'ram'; colour = o.material === M.navRed ? 0xff2a1a : 0xfff4d6; }
    else if (o.material === M.navGreen) { kind = 'stbd'; colour = 0x30ff60; }
    else if (o.material === M.navRed) { kind = 'port'; colour = 0xff2a1a; }
    if (!kind) return;
    const s = sprite(colour);
    o.add(s);                                   // sits on the lamp and moves with the ship
    nav.push({ kind, s });
  });

  // ---------- Deck floodlights + lit windows ----------
  const frame = createShipFrame();
  vesselRoot.add(frame);
  const MK = vesselRoot.userData.markers || {};
  const spots = [-1, 1].map((side) => {
    const l = new THREE.SpotLight(0xffe2b0, 0, 0, 0.85, 0.6, 2);
    const fl = MK[side < 0 ? 'floodlightPort' : 'floodlightStbd'];
    if (fl) l.position.set(fl.x, fl.y, fl.z);   // MV AEMA: floodlight markers on the aft face of the bridge deck
    else l.position.set(10.1, side * 6.5, -12.6);    // aft face of the accommodation, C deck height (ship axes)
    l.target.position.set(-18, side * 3, 0);    // aims aft and down onto the cargo deck
    frame.add(l, l.target);
    const s = sprite(0xffe2b0);
    s.position.copy(l.position);
    frame.add(s);
    return { l, s };
  });

  // ---------- DP alert lamps on the bridge roof (aft, port side) ----------
  const lampColours = { green: 0x22ff55, yellow: 0xffc21a, red: 0xff2a1a };
  const lamps = {};
  ['red', 'yellow', 'green'].forEach((name, i) => {
    const mat = new THREE.MeshStandardMaterial({ color: lampColours[name], emissive: lampColours[name], emissiveIntensity: 0, transparent: true, opacity: 0.9 });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 12), mat);
    m.rotation.x = Math.PI / 2;                 // cylinder along ship z (up/down)
    const dl = MK.dpAlertLamps;                   // MV AEMA: marker on the bridge roof, port side
    if (dl) m.position.set(dl.x, dl.y, dl.z - 0.2 - i * 0.3);
    else m.position.set(12.6, -6.6, -(16.75 + i * 0.3));
    frame.add(m);
    const s = sprite(lampColours[name]);
    s.position.copy(m.position);
    frame.add(s);
    lamps[name] = { mat, s };
  });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8), M.grey);
  post.rotation.x = Math.PI / 2;
  if (MK.dpAlertLamps) post.position.set(MK.dpAlertLamps.x, MK.dpAlertLamps.y, MK.dpAlertLamps.z);
  else post.position.set(12.6, -6.6, -16.55);
  frame.add(post);

  const camLocal = new THREE.Vector3();

  // Every frame. dark: 0 day ... 1 night. throughWaterKn: speed through the water.
  // dpStatus: 'off' | 'green' | 'yellow' | 'red'
  // gain: how bright a lamp must be to look right at the present camera exposure (main.js)
  function update(camera, ship, dark, throughWaterKn, dpStatus, gain = 1) {
    for (const q of glows) q.material.color.copy(q.base).multiplyScalar(gain);
    // Where is the camera, seen from the ship? (bearing relative to the bow)
    const dN = -camera.position.z - ship.north, dE = camera.position.x - ship.east;
    const rel = ((Math.atan2(dE, dN) * 180 / Math.PI - ship.headingDeg) % 360 + 540) % 360 - 180;   // -180..180
    const makingWay = throughWaterKn > 0.3;
    const glow = 0.25 + 0.75 * dark;            // faint by day
    for (const n of nav) {
      let on = sw.nav && (n.kind === 'ram' || makingWay);
      const sec = SECTORS[n.kind];
      if (on && sec) {
        const a = n.kind === 'stern' ? (rel + 360) % 360 : rel;
        on = a >= sec[0] && a <= sec[1];
      }
      n.s.visible = on;
      n.s.material.opacity = glow;
      n.s.scale.setScalar(1.2 + 2.3 * dark);
    }
    // Deck lights only at dusk / night
    const deckOn = sw.deck && dark > 0.2;
    for (const sp of spots) {
      sp.l.visible = sw.spots;                  // stays in the scene (no shader recompile); only dims to 0
      sp.l.intensity = deckOn ? 1500 * dark * gain : 0;
      sp.s.visible = deckOn;
      sp.s.scale.setScalar(2.5);
    }
    for (const g of [M.portGlass, ...(vesselRoot.userData.windowMaterials || [])]) {   // lit cabin windows
      g.emissive.setHex(0xffc98a);
      g.emissiveIntensity = deckOn ? 0.9 * dark * gain : 0;
    }
    // DP alert lamps
    for (const [name, l] of Object.entries(lamps)) {
      const on = sw.dp && dpStatus === name;
      l.mat.emissiveIntensity = on ? 3 * gain : 0;
      l.s.visible = on;
      l.s.material.opacity = 0.35 + 0.65 * dark;
      l.s.scale.setScalar(1 + 1.5 * dark);
    }
  }

  return {
    update,
    setNav: (on) => { sw.nav = on; }, setDeck: (on) => { sw.deck = on; }, setDp: (on) => { sw.dp = on; },
    setSpotlights: (on) => { sw.spots = on; },   // quality: Low has no real spotlights (glow only)
  };
}
