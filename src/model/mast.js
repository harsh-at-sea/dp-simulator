// =============================================================
// mast.js — the mast on the bridge roof and everything on it:
//   radar1 (X-band) and radar2 (S-band) scanners that rotate,
//   dgps1 / dgps2 GNSS antennas (white domes) on the yard arms,
//   satellite communication domes, anemo1 / anemo2 cup anemometers
//   that spin, navigation lights (incl. the red-white-red "restricted
//   in ability to manoeuvre" lights shown on DP), and the horn.
//
// Built in SHIP AXES (x forward, y starboard, z DOWN).
// Sensor positions come from CONFIG.sensors so Level 8 can use the same numbers.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { materials, Batch, unitBar, V, boxMesh, vCylinder, addRailing } from './parts.js';
import { BRIDGE_ROOF_H } from './superstructure.js';

const MA = CONFIG.mast;
const SEN = CONFIG.sensors;
const ROOF_TOP = BRIDGE_ROOF_H + 0.28;   // m above WL, top of the bridge roof plate

// ---------- A GNSS antenna: short pole + white dome ----------
function dgpsAntenna(name, p, yardZ, M) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(p.x, p.y, p.z);
  g.userData = { label: p.label, isLabelled: true };
  const poleLen = yardZ - p.z;                      // from the yard up to the antenna
  g.add(vCylinder(0.035, 0.035, poleLen, 0, 0, 0, M.grey, 10));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.white);
  dome.rotation.x = -Math.PI / 2;                   // hemisphere top -> up (ship -z)
  dome.position.z = -0.06;
  g.add(dome);
  g.add(vCylinder(0.17, 0.17, 0.08, 0, 0, -0.06, M.white, 24));   // base ring
  return g;
}

// ---------- A cup anemometer: shaft + 3 cups on arms (the cups spin) ----------
function anemometer(name, p, M) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(p.x, p.y, p.z);
  g.userData = { label: p.label, isLabelled: true };
  g.add(vCylinder(0.03, 0.03, 0.35, 0, 0, -0.02, M.grey, 8));    // shaft down to the cross bar
  const rotor = new THREE.Group();
  rotor.name = name + 'Cups';
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6), M.grey);
    arm.rotation.z = Math.PI / 2 + a;              // arm lies flat, pointing out at angle a
    arm.position.set(0.1 * Math.cos(a), 0.1 * Math.sin(a), 0);
    rotor.add(arm);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8, 0, Math.PI), M.black);
    cup.position.set(0.2 * Math.cos(a), 0.2 * Math.sin(a), 0);
    cup.rotation.z = a;
    rotor.add(cup);
  }
  rotor.position.z = -0.05;
  g.add(rotor);
  return { group: g, rotor };
}

// ---------- An open-array radar scanner on a pedestal (the array rotates) ----------
function radar(name, p, arrayLength, pedestalH, M) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(p.x, p.y, p.z);
  g.userData = { label: p.label, isLabelled: true };
  g.add(boxMesh(0.55, 0.55, pedestalH, 0, 0, pedestalH / 2 + 0.12, M.white));   // gearbox pedestal below
  const rotor = new THREE.Group();
  rotor.name = name + 'Array';
  rotor.add(boxMesh(0.22, arrayLength, 0.32, 0, 0, 0, M.white));          // antenna array
  rotor.add(boxMesh(0.24, arrayLength - 0.1, 0.06, 0.02, 0, 0.16, M.darkGrey)); // dark radiating face edge
  rotor.add(vCylinder(0.12, 0.12, 0.15, 0, 0, 0.16, M.darkGrey, 12));     // turning shaft
  g.add(rotor);
  return { group: g, rotor };
}

// =============================================================
export function createMast() {
  const M = materials();
  const group = new THREE.Group();
  group.name = 'Mast';
  const bars = new Batch(unitBar(), M.white, 'mastStruts');
  const rails = new Batch(unitBar(), M.rail, 'mastRails');
  const posts = new Batch(unitBar(), M.rail, 'mastRailPosts');

  const mx = MA.x;
  const zRoof = -ROOF_TOP, zYard = -(ROOF_TOP + MA.yardHeight), zTop = -(ROOF_TOP + MA.height);

  // ---- Main pole (tapered) and two raked back-stays ----
  const pole = vCylinder(0.13, 0.2, MA.height, mx, 0, zTop, M.white, 20);
  pole.name = 'mastPole';
  group.add(pole);
  for (const s of [1, -1]) bars.bar(V(mx - 2.4, s * 1.4, zRoof), V(mx, s * 0.1, zRoof - 3.4), 0.07);

  // ---- Yard (cross-arm) carrying the DGPS antennas ----
  bars.bar(V(mx, -MA.yardHalfSpan, zYard), V(mx, MA.yardHalfSpan, zYard), 0.07);
  for (const s of [1, -1]) bars.bar(V(mx, s * MA.yardHalfSpan * 0.6, zYard), V(mx, 0, zYard + 1.2), 0.04);   // yard braces
  group.add(dgpsAntenna('dgps1', SEN.dgps1, zYard, M));
  group.add(dgpsAntenna('dgps2', SEN.dgps2, zYard, M));

  // ---- Mast-top cross bar with the two anemometers ----
  bars.bar(V(mx, -1.3, zTop), V(mx, 1.3, zTop), 0.05);
  const a1 = anemometer('anemo1', SEN.anemo1, M);
  const a2 = anemometer('anemo2', SEN.anemo2, M);
  group.add(a1.group, a2.group);

  // ---- Radar platform in front of the mast (radar1, X-band) ----
  const platZ = -(ROOF_TOP + 2.2);
  group.add(boxMesh(1.8, 2.8, 0.1, SEN.radar1.x, 0, platZ + 0.05, M.grey));
  for (const s of [1, -1]) bars.bar(V(SEN.radar1.x + 0.8, s * 1.2, platZ), V(mx + 0.2, s * 0.2, zRoof - 0.4), 0.05);
  addRailing(rails, posts, [V(SEN.radar1.x - 0.85, -1.35, platZ), V(SEN.radar1.x + 0.85, -1.35, platZ), V(SEN.radar1.x + 0.85, 1.35, platZ), V(SEN.radar1.x - 0.85, 1.35, platZ)], { height: 0.9 });
  const r1 = radar('radar1', SEN.radar1, 2.5, -(SEN.radar1.z - platZ) - 0.2, M);
  group.add(r1.group);

  // ---- radar2 (S-band, longer array) on its own pedestal aft of the mast ----
  const r2 = radar('radar2', SEN.radar2, 3.7, -(SEN.radar2.z - zRoof) - 0.2, M);
  group.add(r2.group);

  // ---- Satellite communication domes (VSAT) on the roof's aft corners ----
  for (const s of [1, -1]) {
    group.add(vCylinder(0.25, 0.3, 0.6, 18.2, s * 5.2, zRoof - 0.6, M.white, 16));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 16), M.white);
    dome.position.set(18.2, s * 5.2, zRoof - 1.15);
    dome.name = s > 0 ? 'vsatStbd' : 'vsatPort';
    group.add(dome);
  }
  // Small satellite-phone dome on the mast platform
  const fbb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), M.white);
  fbb.position.set(SEN.radar1.x - 0.6, 1.1, platZ - 0.35);
  group.add(fbb);

  // ---- Navigation lights on the mast front ----
  const lightOnMast = (name, h, mat) => {
    const l = boxMesh(0.2, 0.2, 0.28, mx + 0.25, 0, -(ROOF_TOP + h), mat);
    l.name = name;
    group.add(l);
  };
  lightOnMast('mastheadLight', 6.4, M.navWhite);
  // Red-white-red all-round lights: "restricted in ability to manoeuvre" (shown on DP operations)
  lightOnMast('ramRedTop', 5.6, M.navRed);
  lightOnMast('ramWhite', 5.0, M.navWhite);
  lightOnMast('ramRedBottom', 4.0, M.navRed);

  // ---- Horn (pointing forward) ----
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 16, 1, true), M.grey);
  horn.rotation.z = -Math.PI / 2;                    // cone axis -> forward (+x)
  horn.position.set(mx + 0.45, -0.35, zYard + 0.6);
  horn.name = 'horn';
  group.add(horn);

  group.add(bars.build(), rails.build(), posts.build());

  // ---- Animation: radars turn, anemometer cups spin ----
  const rpm = MA.radarRpm;
  function update(dt, windSpeed = 8) {
    r1.rotor.rotation.z += (rpm[0] / 60) * Math.PI * 2 * dt;
    r2.rotor.rotation.z += (rpm[1] / 60) * Math.PI * 2 * dt;
    const cupSpin = windSpeed * 2.5 * dt;          // cups turn faster in stronger wind (Level 7 sets the wind)
    a1.rotor.rotation.z += cupSpin;
    a2.rotor.rotation.z += cupSpin * 0.97;
  }
  return { group, update };
}
