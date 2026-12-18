// =============================================================
// main.js — starts everything and runs the main loop.
//
// Three clocks run in this simulator:
//   Physics  : fixed 50 Hz (every 0.02 s), always the same step size,
//              so the ship behaves the same on a fast or slow laptop.
//   DP       : 10 Hz (added in Level 9).
// Level 5: the ship moves. physics.js holds the equations of motion.
// Level 6: only the thrusters push it. Keys make a DEMAND (X, Y, N);
// allocation (10 Hz) shares it out; the thruster model (50 Hz) ramps each
// thruster to its command; their summed force goes into the physics.
// Level 7: wind, gusts and wave drift add their forces; the current moves
// the water the hull pushes against; waves lift, roll and pitch the hull.
// Level 8: sensors read the truth (with noise, offsets, limits); from then on
// the DP side (navigation: voting, references, Kalman filter) sees only readings.
//   Render   : as fast as the screen refreshes (often 60 Hz).
//
// The "accumulator" collects real time from each frame and pays it
// out in fixed 0.02 s physics steps.
// =============================================================

import { CONFIG } from './config.js';
import { createRenderer, createScene, handleResize } from './scene/renderer.js';
import { createSky } from './scene/sky.js';
import { createSea } from './scene/sea.js';
import { createUnderwater } from './scene/underwater.js';
import { createPlatform } from './scene/platform.js';
import { createBuoy } from './scene/buoy.js';
import { createCameraRig } from './scene/cameras.js';
import { createVessel, updateVesselMesh } from './model/vessel.js';
import { createFanbeamTarget } from './scene/fanbeamTarget.js';
import { createSeabed } from './scene/seabed.js';
import { createPropWash } from './scene/propWash.js';
import { createTrail } from './scene/trail.js';
import { createVesselPhysics } from './sim/physics.js';
import { createDebugPush } from './ui/debugPush.js';
import { createHud } from './ui/hud.js';
import { createLabels, findLabelled } from './ui/labels.js';
import { createThrusterBars } from './ui/thrusterBars.js';
import { createThrusterModel } from './sim/thrusterModel.js';
import { createAllocator } from './sim/allocation.js';
import { createEnvironment } from './sim/environment.js';
import { createWeatherArrows } from './scene/weatherArrows.js';
import { createWeatherPanel } from './ui/weatherPanel.js';
import { createSensors } from './dp/sensors.js';
import { createNavigation } from './dp/navigation.js';
import { createSensorPanel } from './ui/sensorPanel.js';
import * as THREE from 'three';

// ---------- Build the world ----------
const renderer = createRenderer(document.getElementById('viewport'));
const scene = createScene();

const skyParts = createSky(scene, renderer);
const underwater = createUnderwater(scene, skyParts);   // sets scene.fog — before the sea is made
const sea = createSea(scene);
skyParts.onSunChange(sea.setSunDirection);

createPlatform(scene);
const buoy = createBuoy(scene);
createSeabed(scene);                                  // at the water depth (taut wire weight lands here)
const fanbeamTarget = createFanbeamTarget(scene);   // reflector on the platform
const vesselMesh = createVessel(scene);
const thrusters = vesselMesh.userData.thrusters;    // setThrusterVisual / getThrusterVisual
const propWash = createPropWash(scene);              // bubbles + surface wake behind running thrusters
const trail = createTrail(scene);                    // yellow track of the last 2 minutes
const weatherArrows = createWeatherArrows(scene);    // wind and current arrows on the water

const cams = createCameraRig(renderer.domElement);
handleResize(renderer, cams.resize);

const hud = createHud(document.getElementById('hud'));

// Labels (key L): every named DP part + thruster position, and the Fanbeam target
const labels = createLabels(document.getElementById('labels'), [...findLabelled(vesselMesh), fanbeamTarget]);

// Thruster machines + thrust allocation (Level 6)
const thrusterModel = createThrusterModel();
const allocator = createAllocator(thrusterModel);

// Weather (Level 7): wind, gusts, current, waves + panel (key W)
const env = createEnvironment();
const weatherPanel = createWeatherPanel(document.getElementById('weatherPanel'), env);

// DP sensors + navigation (Level 8)
const tautWire3D = vesselMesh.userData.tautWire;
const sensors = createSensors(tautWire3D.headLever);
const nav = createNavigation(sensors);
const sensorPanel = createSensorPanel(document.getElementById('sensorPanel'), sensors, nav, tautWire3D);

// Thruster load bars (key P)
const thrusterBars = createThrusterBars(document.getElementById('thrusterBars'), thrusterModel, allocator);

// ---------- Keys for Levels 3-7 (camera keys 0-8 are in cameras.js) ----------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'l') labels.toggle();                        // labels on/off
  if (k === 'c') vesselMesh.userData.toggleCargo();      // deck cargo on/off
  if (k === 't') vesselMesh.userData.toggleTautWire();   // lower / raise the taut wire weight
  if (k === 'p') thrusterBars.toggle();                  // thruster load bars on/off
  if (k === 'w') weatherPanel.toggle();                  // weather panel on/off
  if (k === 's') sensorPanel.toggle();                   // DP sensor panel on/off
});
const targetWorld = new THREE.Vector3();
const anchorWorld = new THREE.Vector3();

// ---------- Vessel physics (the "truth": where the ship really is) ----------
const physics = createVesselPhysics({ hullDisplacementTonnes: vesselMesh.userData.hull.displacementTonnes });
const ship = physics.state;            // { north, east, headingDeg, u, v, r }

// Keyboard demand: arrows, Q / E, R (reset)
const push = createDebugPush(() => { physics.reset(); trail.clear(); });

// ---------- One physics step ----------
const PHYSICS_DT = 1 / CONFIG.sim.physicsHz;   // 0.02 s
let simTime = 0;                               // s, simulated time since start

const STEPS_PER_DP = Math.round(CONFIG.sim.physicsHz / CONFIG.sim.dpHz);   // 5 physics steps per DP cycle
let stepCount = 0;

function physicsStep(dt) {
  // 10 Hz DP cycle: estimate the ship's state from sensor readings, share the demand out
  if (stepCount % STEPS_PER_DP === 0) {
    nav.update(PHYSICS_DT * STEPS_PER_DP, simTime);   // sensors -> voting -> references -> Kalman (no truth used)
    allocator.allocate(push.demand());               // Level 9 replaces the keys with the DP controller
  }
  stepCount++;

  // 50 Hz: thrusters ramp towards their commands
  thrusterModel.update(dt);
  const f = thrusterModel.forces();

  // Weather: wind + wave drift forces, and the current (moves the water itself)
  const e = env.update(dt, ship, simTime);
  const w = env.waterVelocity();
  physics.setWaterVelocity(w.north, w.east);

  // Total force on the hull moves the ship
  physics.applyForces(f.X + e.X, f.Y + e.Y, f.N + e.N);
  physics.step(dt);

  // Sensors take their readings from the new true state
  const r = env.readout();
  sensors.update(dt, {
    ship, motion: env.motion,
    relWindKn: r.relWindKn, relWindFromDeg: r.relWindFromDeg,
    tautWire: { deployed: tautWire3D.status().deployed },
  }, simTime);
  simTime += dt;
}

// ---------- Main loop ----------
let accumulator = 0;
let lastTime = performance.now();

function frame(now) {
  requestAnimationFrame(frame);

  // Real time since last frame, capped (e.g. after switching browser tabs)
  const frameTime = Math.min((now - lastTime) / 1000, CONFIG.sim.maxFrameTime);
  lastTime = now;

  // Pay out the collected time in fixed physics steps
  accumulator += frameTime;
  let steps = 0;
  while (accumulator >= PHYSICS_DT) {
    physicsStep(PHYSICS_DT);
    accumulator -= PHYSICS_DT;
    steps++;
  }

  // Draw
  updateVesselMesh(vesselMesh, ship, env.motion);   // position, heading + heave / roll / pitch
  for (const t of thrusterModel.list) thrusters.setThrusterVisual(t.name, thrusterModel.visualFor(t));   // 3D follows ACTUAL thrust/angle
  vesselMesh.updateMatrixWorld();
  vesselMesh.userData.update(frameTime, {           // radars, anemometers, Fanbeam aim, taut wire
    fanbeamTargetWorld: fanbeamTarget.getWorldPosition(targetWorld),
    showBeam: labels.isVisible(),
    windSpeed: env.readout().relWindKn * 0.5144,     // m/s, spins the anemometer cups
  });
  // Taut wire weight stays where it landed on the seabed
  const anchor = sensors.tautWire.anchor;
  tautWire3D.setAnchorWorld(anchor ? anchorWorld.set(anchor.east, -CONFIG.environment.waterDepth + 0.65, -anchor.north) : null);
  propWash.update(frameTime, thrusters.getEmitters(), (x, z) => env.elevation(x, z, simTime));   // bubbles and wake follow the propellers
  trail.update(frameTime, ship, (x, z) => env.elevation(x, z, simTime));
  weatherArrows.update(ship, env);
  buoy.position.y = env.elevation(buoy.position.x, buoy.position.z, simTime);   // buoy rides the waves
  skyParts.setShadowCentre(vesselMesh.position);   // shadows follow the ship
  cams.update(ship);
  underwater.update(cams.camera);
  sea.update(frameTime, env.waveTrains(), vesselMesh.position.x, vesselMesh.position.z, simTime, env.settings.waveHs);
  renderer.render(scene, cams.camera);

  labels.update(cams.camera);
  thrusterBars.update();
  weatherPanel.update();
  sensorPanel.update(ship);                           // true vs estimated (the panel is the only place they meet)
  hud.update(frameTime, steps, ship, cams.getViewName(), physics.readout(), env);
}

requestAnimationFrame(frame);

// Handy for testing from the Chrome console, e.g.  sim.setSun(5, 270)
window.sim = {
  ship, physics, setSun: skyParts.setSun, setView: cams.setView, scene, vessel: vesselMesh, getSimTime: () => simTime,
  thrusterModel, allocator,                            // e.g. sim.thrusterModel.byName.bowTunnel1.available = false
  env,                                                 // e.g. sim.env.applyPreset('Rough')
  sensors, nav,                                        // e.g. sim.sensors.setFault('gyro2', 'jump')
};
