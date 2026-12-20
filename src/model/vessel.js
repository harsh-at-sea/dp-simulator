// =============================================================
// vessel.js — the 3D ship MV AEMA, assembled from its parts (Dec 2026 redesign,
// Damen PSV 5000 look at 80 m x 18 m). The parts live in src/model/ship/:
//   hull.js            lofted hull, fittings, paint and marks
//   superstructure.js  deckhouse, accommodation, bridge (with the DP consoles
//                      and live screens) and the mast / monkey island
//   thrusters.js       2 bow tunnels + 2 stern azimuth pods
//   deckOutfit.js      crash rails, deck sockets and deck cargo
//   subseaCrane.js     100 t knuckle-boom crane (port, aft)
//   rescueBoat.js / rescueDavit.js   fast rescue craft in the starboard recess
//   bridgeScreens.js   draws the DP / radar / ECDIS pages on the bridge screens
// The taut wire and the gyro / MRU / thruster markers still come from the
// Level 3 dpEquipment.js (its own Fanbeam is not used: the new mast has one).
//
// The model's own axes: bow along -z (North when heading = 0), starboard +x,
// up +y, origin midships at the waterline. The same API as before, so the
// rest of the simulator did not have to change:
//   userData.thrusters  setThrusterVisual / getThrusterVisual / getEmitters
//   userData.update(dt, { fanbeamTargetWorld, showBeam, windSpeed })
//   userData.toggleCargo / toggleTautWire / tautWire / tautWireStatus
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

// Labels for the "Labels" button (ui/labels.js looks for userData.isLabelled)
const LABELS = {
  dgps1: 'DGPS 1', dgps2: 'DGPS 2', anemo1: 'Wind sensor 1', anemo2: 'Wind sensor 2', fanbeam: 'Fanbeam laser',
  radar1: 'Radar 1 (X-band)', radar2: 'Radar 2 (S-band)',
};

export function createVessel(scene) {
  const root = new THREE.Group();
  root.name = 'Vessel';

  const hull = createHull();
  root.add(hull);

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

  // Taut wire + gyro / MRU / thruster markers from Level 3 (built in ship axes)
  const dp = createDpEquipment();
  dp.group.remove(dp.fanbeam.group);                        // the new mast has its own Fanbeam
  root.add(dp.group);
  const fanbeam = fanbeamApi(sup);

  // Labels on the new mast's sensors
  for (const [name, label] of Object.entries(LABELS)) {
    const o = sup.getObjectByName(name);
    if (o) o.userData = { ...o.userData, label, isLabelled: true };
  }

  // Named points other code uses (ship axes: x fwd, y stbd, z down)
  const markers = {};
  for (const n of ['bridgeEye', 'aftDpEye', 'floodlightPort', 'floodlightStbd', 'dpAlertLamps', 'mastheadFwd']) {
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
  const KEEP = new Set(['antenna', 'cups', 'vane', 'head', 'sidelightPort', 'sidelightStbd', 'deckCargo']);
  const deckMesh = hull.getObjectByName('cargoDeck');
  const deckMaterial = deckMesh ? deckMesh.material : null;
  if (cargo) mergeStatic(cargo, { name: 'deckCargoMerged' });
  const merged = mergeStatic(root, {
    name: 'vesselStatic',
    isDynamic: (o) => o === thr || o === dp.group || KEEP.has(o.name) || o.name.startsWith('scr'),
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
      dp.tautWire.update(dt);
      if (fanbeamTargetWorld) fanbeam.aim(fanbeamTargetWorld, showBeam);   // after the mast update (it scans the head)
    },
    toggleCargo: () => { if (cargo) cargo.visible = !cargo.visible; },
    toggleTautWire: dp.tautWire.toggle,
    tautWire: dp.tautWire,
    tautWireStatus: dp.tautWire.status,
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
