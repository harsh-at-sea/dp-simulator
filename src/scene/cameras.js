// =============================================================
// cameras.js — one camera, nine viewpoints.
//   0 Orbit         : drag to rotate, wheel to zoom; follows the ship
//   1 Bridge        : from the wheelhouse, looking over the bow
//   2 Top-down      : straight down, North at the top of the screen
//   3 Stern quarter : behind and to starboard, the classic PSV photo angle
//   4 Platform      : from the platform deck, looking at the ship
//   5 Underwater    : below the surface, looking up at the hull
//   6 Aft DP station: from the aft bridge console, over the cargo deck
//   7 Stern thrusters, 8 Bow thrusters : underwater close-ups (Level 4)
// Positions are given relative to the ship (forward, starboard, up)
// in config.js, so every view follows the ship when it moves.
// =============================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from '../config.js';
import { nedToWorld, shipPointToWorld } from '../utils/coords.js';

export const VIEW_NAMES = ['Orbit', 'Bridge', 'Top-down', 'Stern quarter', 'Platform', 'Underwater', 'Aft DP station',
  'Stern thrusters', 'Bow thrusters'];

export function createCameraRig(domElement) {
  const c = CONFIG.cameras;
  const camera = new THREE.PerspectiveCamera(c.fov, window.innerWidth / window.innerHeight, c.near, c.far);

  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;            // smooth, slightly heavy feel
  controls.dampingFactor = 0.08;
  controls.minDistance = c.orbit.minDistance;
  controls.maxDistance = c.orbit.maxDistance;

  let view = 0;
  let orbitStarted = false;
  const lastShipPos = new THREE.Vector3();
  const savedOrbitOffset = new THREE.Vector3();  // remembers the orbit view while you look elsewhere
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  // Keys 0..8 choose the view (only with CONFIG.ui.debugKeys on; the view buttons do it otherwise)
  window.addEventListener('keydown', (e) => {
    if (!CONFIG.ui.debugKeys || e.target.tagName === 'INPUT') return;
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 0 && n < VIEW_NAMES.length) setView(n);
  });

  function setView(n) {
    if (view === 0 && n !== 0) {
      savedOrbitOffset.subVectors(camera.position, controls.target);  // save orbit position
    }
    if (n === 0 && view !== 0) {
      camera.position.copy(controls.target).add(savedOrbitOffset);    // restore it
    }
    view = n;
    controls.enabled = (view === 0);
    camera.up.set(0, 1, 0);   // top-down changes this, so reset it for the others
  }

  // Call every frame with the ship state { north, east, headingDeg }
  function update(ship) {
    const shipPos = nedToWorld(ship.north, ship.east, 0, tmpA);

    if (view === 0) {
      if (!orbitStarted) {
        // First frame: put the camera at its starting offset
        shipPointToWorld(ship, c.orbit.forward, c.orbit.starboard, c.orbit.up, camera.position);
        controls.target.copy(shipPos);
        orbitStarted = true;
      }
      // Move camera and target together by however far the ship moved
      tmpB.subVectors(shipPos, lastShipPos);
      camera.position.add(tmpB);
      controls.target.add(tmpB);
      controls.update();
    }

    else if (view === 1) {               // Bridge
      const b = c.bridge;
      shipPointToWorld(ship, b.forward, b.starboard, b.up, camera.position);
      camera.lookAt(shipPointToWorld(ship, b.forward + b.lookAhead, 0, b.up - 8, tmpB));
    }

    else if (view === 6) {               // Aft DP station: the DPO looks aft over the cargo deck
      const b = c.bridgeAft;
      shipPointToWorld(ship, b.forward, b.starboard, b.up, camera.position);
      camera.lookAt(shipPointToWorld(ship, b.lookAtForward, 0, b.lookAtUp, tmpB));
    }

    else if (view === 2) {               // Top-down, North up on screen
      camera.position.set(shipPos.x, c.topDown.height, shipPos.z);
      camera.up.set(0, 0, -1);           // -z is North, so North points to screen top
      camera.lookAt(shipPos);
    }

    else if (view === 3) {               // Stern quarter
      const s = c.sternQuarter;
      shipPointToWorld(ship, s.forward, s.starboard, s.up, camera.position);
      camera.lookAt(tmpB.copy(shipPos).setY(3));
    }

    else if (view === 4) {               // From the platform: South edge of the top deck
      const p = CONFIG.platform;
      const southEdge = p.north - p.deckNorthSouth / 2 - c.platform.outsideDeck;
      nedToWorld(southEdge, p.east, c.platform.up, camera.position);
      camera.lookAt(tmpB.copy(shipPos).setY(c.platform.lookAtUp));
    }

    else if (view === 5) {               // Underwater
      const u = c.underwater;
      shipPointToWorld(ship, u.forward, u.starboard, u.up, camera.position);
      camera.lookAt(tmpB.copy(shipPos).setY(u.lookAtUp));
    }

    else if (view === 7 || view === 8) { // Thruster close-ups, both fixed to the ship
      const v = view === 7 ? c.sternThrusters : c.bowThrusters;
      shipPointToWorld(ship, v.forward, v.starboard, v.up, camera.position);
      camera.lookAt(shipPointToWorld(ship, v.lookForward, v.lookStarboard, v.lookUp, tmpB));
    }

    lastShipPos.copy(shipPos);
  }

  function resize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  return { camera, update, resize, setView, getView: () => view, getViewName: () => VIEW_NAMES[view] };
}
