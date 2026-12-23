// =============================================================
// vessel.js — the 3D ship MV AEMA, assembled from its parts (Dec 2026 redesign,
// Damen PSV 5000 look at 80 m x 18 m). The parts live in src/model/ship/:
//   hull.js            lofted hull, fittings, paint and marks
//   superstructure.js  bow cap, houses, eight-sided bridge (with the DP consoles
//                      and live screens) and the mast; built with utils/kit.js
//   thrusters.js       2 bow tunnels + 2 stern azimuth pods
//   deckOutfit.js      crash rails, deck sockets and deck cargo
//   subseaCrane.js     100 t knuckle-boom crane (port, aft)
//   rescueBoat.js / rescueDavit.js   fast rescue craft in the starboard recess
//   bridgeScreens.js   draws the DP / radar / ECDIS pages on the bridge screens
// The gyro / MRU / thruster markers still come from the Level 3 dpEquipment.js
// (its own Fanbeam is not used: the new mast has one). The taut wire was
// removed on 21 Dec 2026; the CyScan laser (bridge roof) and the HPR
// transducer pole (under the hull) are built here instead.
//
// The model's own axes: bow along -z (North when heading = 0), starboard +x,
// up +y, origin midships at the waterline. The same API as before, so the
// rest of the simulator did not have to change:
//   userData.thrusters  setThrusterVisual / getThrusterVisual / getEmitters
//   userData.update(dt, { fanbeamTargetWorld, showBeam, windSpeed })
//   userData.toggleCargo
//   userData.hull.displacementTonnes / deckMaterial
//   userData.screens    live bridge screens: update(dt, state)
//   userData.markers    named points (light positions, cameras) in SHIP axes
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { nedToWorld, headingToRotationY } from '../utils/coords.js';
import { createDpEquipment } from './dpEquipment.js';
import { createHull } from './ship/hull.js';
import { getHalfBreadthAt } from './ship/hullShape.js';
import { createSuperstructure } from './ship/superstructure.js';
import { createThrusters } from './ship/thrusters.js';
import { createDeckOutfit } from './ship/deckOutfit.js';
import { createSubseaCrane } from './ship/subseaCrane.js';
import { createRescueBoat } from './ship/rescueBoat.js';
import { createRescueDavit } from './ship/rescueDavit.js';
import { createBridgeScreens } from './ship/bridgeScreens.js';
import { mergeStatic } from '../utils/mergeStatic.js';
import { weatherAll, timberDeck } from '../render/weathering.js';

// Model point (x stbd, y up, z aft) -> ship axes (x fwd, y stbd, z down)
const toShip = (v) => ({ x: -v.z, y: v.x, z: -v.y });

// ---------- Thruster API on top of ship/thrusters.js (same calls as Level 4) ----------
function thrusterApi(thr) {
  const U = thr.userData.units;
  const list = Object.values(U);
  function setThrusterVisual(name, { rpmPercent, angleDeg } = {}) {
    const u = U[name];
    if (!u) { console.warn(`setThrusterVisual: no thruster called "${name}"`); return; }
    if (rpmPercent !== undefined) {
      const min = u.type === 'tunnel' ? -100 : 0;           // tunnels run both ways; azimuths turn instead
      u.rpmPercent = THREE.MathUtils.clamp(rpmPercent, min, 100);
    }
    if (angleDeg !== undefined && u.type === 'azimuth') u.targetAngleDeg = ((angleDeg % 360) + 360) % 360;
  }
  function getThrusterVisual(name) {
    const u = U[name];
    return u ? { rpmPercent: u.rpmPercent, angleDeg: u.angleDeg, targetAngleDeg: u.targetAngleDeg } : null;
  }
  // Where the wash comes out, in WORLD coordinates (for propWash.js)
  const emitters = list.map((u) => ({ key: u.key, type: u.type, pos: new THREE.Vector3(), dir: new THREE.Vector3(), strength: 0 }));
  const tip = new THREE.Vector3();
  function getEmitters() {
    list.forEach((u, i) => {
      const e = emitters[i];
      e.strength = Math.abs(u.rpmPercent) / 100;
      if (e.strength < 0.01) return;
      if (u.type === 'azimuth') {
        // pod axes = ship axes (x fwd): wash leaves behind the propeller, towards -x
        e.pos.set(u.prop.position.x - 0.6, 0, u.prop.position.z);
        tip.copy(e.pos).x -= 1;
        u.pivot.localToWorld(e.pos);
        u.pivot.localToWorld(tip);
      } else {
        // tunnel group: model axes, tunnel along x. + rpm pushes the bow to starboard,
        // so the water leaves through the PORT opening (-x)
        const s = Math.sign(u.rpmPercent);
        const half = getHalfBreadthAt(u.group.position.z, u.group.position.y);
        e.pos.set(-s * half, 0, 0);
        tip.set(-s * (half + 1), 0, 0);
        u.group.localToWorld(e.pos);
        u.group.localToWorld(tip);
      }
      e.dir.subVectors(tip, e.pos).normalize();
    });
    return emitters;
  }
  return { group: thr, names: Object.keys(U), setThrusterVisual, getThrusterVisual, update: thr.userData.update, getEmitters };
}

// ---------- Fanbeam on the new mast: point its head at the reflector ----------
function fanbeamApi(root) {
  const marker = root.getObjectByName('fanbeam');
  let head = null;
  marker?.parent?.traverse((o) => { if (o.name === 'head' && !head) head = o; });
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 1, 6).rotateX(Math.PI / 2).translate(0, 0, -0.5),   // along -z, 1 m
    new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.55, depthWrite: false }));
  beam.name = 'fanbeamBeam';
  beam.visible = false;
  beam.castShadow = false;
  head?.add(beam);
  const local = new THREE.Vector3();
  return {
    aim(targetWorld, showBeam) {
      if (!head) return 0;
      local.copy(targetWorld);
      head.parent.worldToLocal(local);
      local.sub(head.position);
      head.rotation.y = Math.atan2(-local.x, -local.z);            // laser window faces -z
      const range = local.length();
      beam.visible = !!showBeam;
      beam.scale.set(1, 1, range);
      return range;
    },
  };
}

// ---------- CyScan: a second laser, its head spins all the time ----------
function createCyscan() {
  const p = CONFIG.sensors.cyscan;
  const g = new THREE.Group();
  g.name = 'cyscan';
  g.position.set(p.y, -p.z, -p.x);                      // ship axes -> model axes
  g.userData = { label: p.label, isLabelled: true };
  const grey = new THREE.MeshStandardMaterial({ color: 0x9aa3a9, metalness: 0.6, roughness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf0f0ec, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f23, roughness: 0.25, metalness: 0.3 });
  const roofY = 17.0 - g.position.y;                     // bridge roof top, in this group's frame
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, -roofY - 0.45, 12), grey);
  pipe.position.y = (roofY - 0.45) / 2;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.06, 16), grey);
  foot.position.y = roofY + 0.03;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 20), white);
  base.position.y = -0.34;
  const head = new THREE.Group();
  head.name = 'cyscanHead';
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 24), white);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.04), dark);   // laser window (turns with the head)
  win.position.set(0, 0.02, -0.165);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.05, 24), grey);
  cap.position.y = 0.235;
  head.add(drum, win, cap);
  g.add(pipe, foot, base, head);
  return { group: g, head };
}

// ---------- HPR: transducer on a pole lowered through the hull ----------
function createHprPole() {
  const p = CONFIG.sensors.hpr;
  const g = new THREE.Group();
  g.name = 'hpr';
  g.position.set(p.y, -p.z, -p.x);                      // transducer head position (model axes)
  g.userData = { label: p.label, isLabelled: true };
  const steel = new THREE.MeshStandardMaterial({ color: 0x5d646a, metalness: 0.7, roughness: 0.45 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xe5b81c, roughness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.0, 16), steel);
  pole.position.y = 1.6;                                // up into the hull (keel 6 m, head 7.5 m below the waterline)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), yellow);
  head.rotation.x = Math.PI;                            // dome pointing down
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.16, 16), steel);
  collar.position.y = 0.1;
  g.add(pole, head, collar);
  return g;
}

// Labels for the "Labels" button (ui/labels.js looks for userData.isLabelled)
const LABELS = {
  dgps1: 'DGPS 1', dgps2: 'DGPS 2', anemo1: 'Wind sensor 1', anemo2: 'Wind sensor 2', anemo3: 'Wind sensor 3', fanbeam: 'Fanbeam laser',
  radar1: 'Radar 1 (X-band)', radar2: 'Radar 2 (S-band)',
};

export function createVessel(scene) {
  const root = new THREE.Group();
  root.name = 'Vessel';

  const hull = createHull();
  root.add(hull);
  const plank = hull.getObjectByName('cargoDeck');
  if (plank) timberDeck(plank);
  for (const [name, dish] of [['hullShellAbove', 0.10], ['hullBootTop', 0.05], ['hullShellBelow', 0.05]]) {
    const m = hull.getObjectByName(name)?.material;
    if (m) weatherAll(hull.getObjectByName(name), () => ({ rust: 0.5, dirt: 0.55, runs: 0.75, dish, soak: 1, gloss: 0.8, scale: 1 / 7 }));
  }

  const sup = createSuperstructure();
  root.add(sup);
  sup.updateMatrixWorld(true);
  const at = (name) => { const v = new THREE.Vector3(); sup.getObjectByName(name).getWorldPosition(v); return v; };

  const crane = createSubseaCrane();
  crane.position.set(-5.6, 2.0, 24);                       // port side, aft (cargo deck at y 2.0)
  root.add(crane);
  crane.userData.update?.();

  const boat = createRescueBoat();
  boat.position.copy(at('frcRecess'));
  root.add(boat);
  const davit = createRescueDavit({ deploy: 0 });
  davit.position.copy(at('frcDavitSpot'));
  root.add(davit);

  const thr = createThrusters();
  root.add(thr);
  const thrusters = thrusterApi(thr);

  const deck = createDeckOutfit({ cargo: true });
  root.add(deck);
  const cargo = deck.getObjectByName('deckCargo');
  if (cargo) cargo.visible = CONFIG.deck.cargoVisibleAtStart;

  // Gyro / MRU / thruster markers from Level 3 (built in ship axes)
  const dp = createDpEquipment();
  dp.group.remove(dp.fanbeam.group);                        // the new mast has its own Fanbeam
  root.add(dp.group);
  // Position references added on 21 Dec 2026 (taut wire removed)
  const cyscan = createCyscan();
  root.add(cyscan.group);
  root.add(createHprPole());
  const fanbeam = fanbeamApi(sup);

  // Labels on the new mast's sensors
  for (const [name, label] of Object.entries(LABELS)) {
    const o = sup.getObjectByName(name);
    if (o) o.userData = { ...o.userData, label, isLabelled: true };
  }

  // Named points other code uses (ship axes: x fwd, y stbd, z down)
  const markers = {};
  for (const n of ['bridgeEye', 'aftDpEye', 'floodlightPort', 'floodlightStbd', 'dpAlertLamps', 'mastheadFwd', 'mastheadAft']) {
    if (sup.getObjectByName(n)) markers[n] = toShip(at(n));
  }
  // Stern light: white, on the transom centreline above the roller (COLREG 21(c))
  const stern = new THREE.Object3D();
  stern.name = 'sternLight';
  stern.position.set(0, 3.6, 40.1);
  root.add(stern);

  const monkey = sup.getObjectByName('monkeyIslandAssembly');
  const screens = createBridgeScreens(sup);

  // Shadows on for every solid part (glass and see-through parts stay shadow-free)
  root.traverse((o) => {
    if (!o.isMesh) return;
    const see = [].concat(o.material).some((m) => m && m.transparent);
    o.castShadow = !see && o.name !== 'fanbeamBeam';
    o.receiveShadow = true;
  });

  // Speed-up: join every part that never moves into one mesh per material
  // (about 1,000 meshes -> about 100; it looks exactly the same). Moving parts,
  // the screens, the lamps and the cargo (it can be hidden) are left as they are.
  // Paint wear, dirt and rust on everything else (render/weathering.js)
  const indoors = (o) => { for (let p = o; p; p = p.parent) if (/interior|console|chair|screen/i.test(p.name)) return true; return false; };
  weatherAll(root, (m, o) => {
    if (indoors(o) || /rubber|lampLens|Lens$|brass|insideBridge|sign/.test(m.name)) return null;
    if (m.metalness > 0.8 && m.roughness < 0.4) return { rust: 0.08, dirt: 0.35, runs: 0.2 };          // bare bright steel, bronze
    const L = m.color.r * 0.21 + m.color.g * 0.72 + m.color.b * 0.07;
    return L > 0.45 ? { rust: 0.16, dirt: 0.42, runs: 0.6, dish: 0.045 } : { rust: 0.34, dirt: 0.55, runs: 0.45, dish: 0.03 };
  });

  const KEEP = new Set(['antenna', 'cups', 'vane', 'head', 'sidelightPort', 'sidelightStbd', 'deckCargo']);
  const deckMesh = hull.getObjectByName('cargoDeck');
  const deckMaterial = deckMesh ? deckMesh.material : null;
  if (cargo) mergeStatic(cargo, { name: 'deckCargoMerged' });
  const merged = mergeStatic(root, {
    name: 'vesselStatic',
    isDynamic: (o) => o === thr || o === dp.group || o === cyscan.head || KEEP.has(o.name) || o.name.startsWith('scr'),
  });
  const windowMaterials = new Set();
  root.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'accWindowGlass') windowMaterials.add(o.material); });

  root.userData = {
    hull: { displacementTonnes: hull.userData.displacementTonnes, deckMaterial },
    thrusters,
    screens,
    markers,
    windowMaterials: [...windowMaterials],
    mergeReport: merged,
    update(dt, { fanbeamTargetWorld, showBeam = false } = {}) {
      monkey?.userData.update?.(dt);                        // radars, anemometer cups and vanes
      thrusters.update(dt);
      cyscan.head.rotation.y -= dt * Math.PI * 2;            // CyScan head spins about once a second
      if (fanbeamTargetWorld) fanbeam.aim(fanbeamTargetWorld, showBeam);   // after the mast update (it scans the head)
    },
    toggleCargo: () => { if (cargo) cargo.visible = !cargo.visible; },
    setDavit: (d) => davit.userData.setDeploy?.(d),
  };

  scene.add(root);
  return root;
}

// Move and turn the model to match the vessel state { north, east, headingDeg }
// and the wave motion { heave (m, up), roll (deg, + = stbd down), pitch (deg, + = bow up) }
export function updateVesselMesh(root, state, motion) {
  nedToWorld(state.north, state.east, motion ? motion.heave : 0, root.position);
  root.rotation.order = 'YXZ';                                   // heading first, then pitch, then roll
  root.rotation.y = headingToRotationY(state.headingDeg);
  root.rotation.x = motion ? THREE.MathUtils.degToRad(motion.pitch) : 0;   // model bow is -z: + x-rotation lifts the bow
  root.rotation.z = motion ? -THREE.MathUtils.degToRad(motion.roll) : 0;   // model stbd is +x: roll to stbd = - z-rotation
}
