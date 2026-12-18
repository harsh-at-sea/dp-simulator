// =============================================================
// vessel.js — the 3D ship model, assembled from its parts:
//   hull.js            the lofted hull (Level 2)
//   superstructure.js  accommodation + bridge (Level 3)
//   mast.js            mast, radars, DGPS, anemometers, lights (Level 3)
//   dpEquipment.js     Fanbeam, taut wire, sensor/thruster markers (Level 3)
//   deckEquipment.js   cargo rails, rescue boat, cranes, liferafts, cargo (Level 3)
//   thrusters.js       bow tunnels + stern azimuths, spinning and turning (Level 4)
//
// The model's own axes: bow along -z (North when heading = 0), starboard +x,
// up +y, origin midships at the waterline. Ship parts are built in SHIP axes
// (x fwd, y stbd, z down) inside "ship frame" groups (see utils/coords.js).
//
// Named DP parts (later levels find them with root.getObjectByName):
//   dgps1, dgps2, fanbeam, tautwire, anemo1, anemo2, radar1, radar2,
//   gyro1..3, mru1..2 (markers inside), thr_* (thruster positions),
//   bowTunnel1/2, sternAzimuthPort/Stbd (thruster parts; *Prop, *Pod, *Nozzle inside)
// =============================================================

import * as THREE from 'three';
import { nedToWorld, headingToRotationY, createShipFrame } from '../utils/coords.js';
import { createHull } from './hull.js';
import { createSuperstructure } from './superstructure.js';
import { createMast } from './mast.js';
import { createDpEquipment } from './dpEquipment.js';
import { createDeckEquipment } from './deckEquipment.js';
import { createThrusters } from './thrusters.js';

export function createVessel(scene) {
  const root = new THREE.Group();
  root.name = 'Vessel';

  // Hull (it makes its own ship frame)
  const hull = createHull();
  root.add(hull);

  // Everything above the deck, in one more ship frame
  const topsides = createShipFrame();
  topsides.name = 'Topsides';
  const mast = createMast();
  const dp = createDpEquipment();
  const deck = createDeckEquipment();
  topsides.add(createSuperstructure(), mast.group, dp.group, deck.group);
  root.add(topsides);

  // Thrusters (their own ship frame), fitted to the openings the hull made
  const thrusters = createThrusters(hull.userData.mounts);
  root.add(thrusters.group);

  // Shadows on for every solid part (glass and laser beam stay shadow-free)
  root.traverse((o) => {
    if (o.isMesh && o.castShadow !== false) {
      const noShadow = o.name === 'bridgeGlass' || o.name === 'fanbeamBeam';
      o.castShadow = !noShadow;
      o.receiveShadow = true;
    }
  });

  // Everything other code may need
  root.userData = {
    hull: hull.userData,                          // thruster mounts + calculated displacement
    // Thruster API: setThrusterVisual(name, { rpmPercent, angleDeg }), getThrusterVisual(name), getEmitters()
    thrusters,
    // Animate moving parts (radars, anemometer cups, Fanbeam head, taut wire winch, propellers, pods)
    update(dt, { fanbeamTargetWorld, showBeam = false, windSpeed = 8 } = {}) {
      mast.update(dt, windSpeed);
      thrusters.update(dt);
      dp.tautWire.update(dt);
      if (fanbeamTargetWorld) dp.fanbeam.aim(fanbeamTargetWorld, showBeam);
    },
    toggleCargo: deck.toggleCargo,                // key C
    toggleTautWire: dp.tautWire.toggle,           // key T
    tautWire: dp.tautWire,                        // lower / raise / setAnchorWorld / headLever (Level 8)
    tautWireStatus: dp.tautWire.status,
  };

  scene.add(root);
  return root;
}

// Move and turn the model to match the vessel state { north, east, headingDeg }
// and, from Level 7, the wave motion { heave (m, up), roll (deg, + = stbd down), pitch (deg, + = bow up) }
export function updateVesselMesh(root, state, motion) {
  nedToWorld(state.north, state.east, motion ? motion.heave : 0, root.position);
  root.rotation.order = 'YXZ';                                   // heading first, then pitch, then roll
  root.rotation.y = headingToRotationY(state.headingDeg);
  root.rotation.x = motion ? THREE.MathUtils.degToRad(motion.pitch) : 0;   // model bow is -z: + x-rotation lifts the bow
  root.rotation.z = motion ? -THREE.MathUtils.degToRad(motion.roll) : 0;   // model stbd is +x: roll to stbd = - z-rotation
}
