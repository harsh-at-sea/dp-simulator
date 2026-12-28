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
//   9 DP console    : behind the DP operator's chair, looking at the live DP screens
// Positions are given relative to the ship (forward, starboard, up)
// in config.js, so every view follows the ship when it moves.
// Level 12: SMOOTH MOVES — when the view changes, the camera glides from where
// it was to the new view over 1.2 s (eased), instead of jumping. And an IDLE
// ORBIT: setAutoRotate(true) makes the Orbit view circle the ship slowly.
// ROLL WITH SHIP: the views fixed to the ship (Bridge, Aft DP station and the
// thruster close-ups) can roll and pitch with the hull, like standing on board.
// They then use the 3D ship's own frame (which already has the wave roll,
// pitch and heave) instead of the flat position + heading.
// =============================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from '../config.js';
import { nedToWorld, shipPointToWorld, createShipFrame } from '../utils/coords.js';

export const VIEW_NAMES = ['Orbit', 'Bridge', 'Top-down', 'Stern quarter', 'Platform', 'Underwater', 'Aft DP station',
  'Stern thrusters', 'Bow thrusters', 'DP console', 'Sensors', 'Whole ship', 'Port wing', 'Starboard wing'];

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

  // Smooth move between views: start pose, the view's real pose, and progress 0..1
  let smooth = CONFIG.graphics.effects.smoothCamera;
  let move = 1;
  const startPos = new THREE.Vector3(), startQuat = new THREE.Quaternion();
  const finalPos = new THREE.Vector3(), finalQuat = new THREE.Quaternion();

  function setView(n) {
    if (n === view) return;
    if (smooth && orbitStarted) {            // remember where we are, to glide from here
      startPos.copy(camera.position); startQuat.copy(camera.quaternion);   // (mid-move: from where it is drawn now)
      move = 0;
    }
    if (view === 0 && n !== 0) {
      savedOrbitOffset.subVectors(camera.position, controls.target);  // save orbit position
    }
    if (n === 0 && view !== 0) {
      camera.position.copy(controls.target).add(savedOrbitOffset);    // restore it
    }
    view = n;
    controls.enabled = (view === 0);
    camera.up.set(0, 1, 0);   // top-down changes this, so reset it for the others
    finalPos.copy(camera.position); finalQuat.copy(camera.quaternion);   // the new view starts from here
  }

  // ---------- Roll with the ship ----------
  let shipFrame = null, rollWithShip = CONFIG.graphics.effects.cameraRoll;
  const upDir = new THREE.Vector3();
  function attachShip(vesselRoot) {                   // vesselRoot = the 3D ship (moves with heave / roll / pitch)
    shipFrame = createShipFrame();
    vesselRoot.add(shipFrame);
  }
  const rolling = () => rollWithShip && shipFrame !== null;
  // Ship point (forward, starboard, up in metres) -> world, with or without the wave motion
  function P(ship, f, s, up, out) {
    if (!rolling()) return shipPointToWorld(ship, f, s, up, out);
    return shipFrame.localToWorld(out.set(f, s, -up));   // ship frame: z is DOWN
  }
  // Point the camera; on board it uses the ship's "up", so the horizon tilts as she rolls
  function look(target) {
    if (rolling()) camera.up.copy(upDir.set(0, 0, -1).transformDirection(shipFrame.matrixWorld));
    else camera.up.set(0, 1, 0);
    camera.lookAt(target);
  }

  // Call every frame with the ship state { north, east, headingDeg } and the frame time (s)
  function update(ship, dt = 1 / 60) {
    // During a smooth move the camera was drawn part-way: put it back on the real view first
    if (move < 1) { camera.position.copy(finalPos); camera.quaternion.copy(finalQuat); }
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
      P(ship, b.forward, b.starboard, b.up, camera.position);
      look(P(ship, b.forward + b.lookAhead, 0, b.up - 8, tmpB));
    }

    else if (view === 6) {               // Aft DP station: the DPO looks aft over the cargo deck
      const b = c.bridgeAft;
      P(ship, b.forward, b.starboard, b.up, camera.position);
      look(P(ship, b.lookAtForward, 0, b.lookAtUp, tmpB));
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

    else if (view === 7 || view === 8 || view === 9) { // Thruster close-ups and the DP console, fixed to the ship
      const v = view === 7 ? c.sternThrusters : view === 8 ? c.bowThrusters : c.dpConsole;
      P(ship, v.forward, v.starboard, v.up, camera.position);
      look(P(ship, v.lookForward, v.lookStarboard, v.lookUp, tmpB));
    }

    else if (view === 10 || view === 11) {   // "How she holds": the sensors, and the whole ship from above
      const v = view === 10 ? c.howMast : c.howAbove;
      shipPointToWorld(ship, v.forward, v.starboard, v.up, camera.position);
      camera.lookAt(shipPointToWorld(ship, v.lookForward, v.lookStarboard, v.lookUp, tmpB));
    }

    else if (view === 12 || view === 13) {   // bridge wings, port and starboard
      const v = c.wing, side = view === 12 ? -1 : 1;
      P(ship, v.forward, side * v.starboard, v.up, camera.position); look(P(ship, v.lookForward, side * v.lookStarboard, v.lookUp, tmpB));
    }

    lastShipPos.copy(shipPos);

    // Smooth move: draw the camera part-way between the old pose and the new view (ease in and out)
    if (move < 1) {
      move = Math.min(1, move + dt / CONFIG.graphics.cameraMoveSeconds);
      finalPos.copy(camera.position); finalQuat.copy(camera.quaternion);
      if (move < 1) {
        const e = move * move * (3 - 2 * move);
        camera.position.lerpVectors(startPos, finalPos, e);
        camera.quaternion.slerpQuaternions(startQuat, finalQuat, e);
      }
    }
  }

  function resize(w, h) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function setAutoRotate(on) {
    controls.autoRotate = on;
    controls.autoRotateSpeed = CONFIG.graphics.idleOrbitSpeed;
  }

  return {
    camera, controls, update, resize, setView, getView: () => view, getViewName: () => VIEW_NAMES[view],
    setSmooth: (on) => { smooth = on; if (!on && move < 1) { move = 1; camera.position.copy(finalPos); camera.quaternion.copy(finalQuat); } },
    setAutoRotate, attachShip,
    setRollWithShip: (on) => { rollWithShip = on; if (!on) camera.up.set(0, 1, 0); },
  };
}
