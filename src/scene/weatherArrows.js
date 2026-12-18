// =============================================================
// weatherArrows.js — two arrows floating on the water near the ship (Level 7).
//   white arrow : the WIND, pointing the way the air moves
//   green arrow : the CURRENT, pointing the way the water sets
// Each sits on the side it comes from (wind 95 m, current 55 m out), so it points
// at the ship like the weather does. Longer arrow = stronger.
// A small label above each arrow gives the speed.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nedToWorld } from '../utils/coords.js';
import { DEG2RAD } from '../utils/units.js';

function arrowShape() {
  // Arrow 1 m long along +y (tip at y = 0.5), built flat, laid on the water later
  const s = new THREE.Shape();
  s.moveTo(-0.08, -0.5); s.lineTo(0.08, -0.5); s.lineTo(0.08, 0.15);
  s.lineTo(0.22, 0.15); s.lineTo(0, 0.5); s.lineTo(-0.22, 0.15); s.lineTo(-0.08, 0.15); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);                     // lie flat: +y (tip) becomes -z (North)
  return g;
}

function labelSprite() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sprite.scale.set(16, 4, 1);
  sprite.renderOrder = 10;
  let last = '';
  sprite.userData.setText = (text, colour) => {
    if (text === last) return;
    last = text;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 256, 64);
    g.fillStyle = 'rgba(5,15,25,0.7)';
    g.fillRect(0, 8, 256, 48);
    g.font = 'bold 28px Consolas, monospace';
    g.fillStyle = colour;
    g.textAlign = 'center';
    g.fillText(text, 128, 42);
    tex.needsUpdate = true;
  };
  return sprite;
}

export function createWeatherArrows(scene) {
  const geo = arrowShape();
  const make = (colour) => {
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    mesh.renderOrder = 3;
    const label = labelSprite();
    scene.add(mesh, label);
    return { mesh, label, colour: '#' + new THREE.Color(colour).getHexString() };
  };
  const wind = make(0xffffff);
  const current = make(0x5cf2a0);
  const p = new THREE.Vector3();

  // towardDeg = direction it moves towards; speedKn; elevation(x, z) = sea height there
  function place(a, ship, towardDeg, speedKn, text, elevation, dist) {
    const show = speedKn > 0.05;
    a.mesh.visible = a.label.visible = show;
    if (!show) return;
    const len = 12 + speedKn * (a === wind ? 0.9 : 14);             // m
    const t = towardDeg * DEG2RAD;
    // centre 'dist' m from the ship on the side it comes FROM
    nedToWorld(ship.north - dist * Math.cos(t), ship.east - dist * Math.sin(t), 0, p);
    p.y = elevation(p.x, p.z) + 0.6;
    a.mesh.position.copy(p);
    a.mesh.rotation.set(0, -t, 0);                                   // arrow tip points to towardDeg
    a.mesh.scale.set(len * 0.6, 1, len);
    a.label.position.set(p.x, p.y + 6, p.z);
    a.label.userData.setText(text, a.colour);
  }

  function update(ship, env) {
    const s = env.settings, r = env.readout();
    const elev = (x, z) => env.elevation(x, z, env.time);
    place(wind, ship, s.windFromDeg + 180, s.windKn, `WIND ${r.windNowKn.toFixed(0)} kn`, elev, 95);
    place(current, ship, s.currentToDeg, s.currentKn, `CURRENT ${s.currentKn.toFixed(1)} kn`, elev, 55);
  }

  return { update };
}
