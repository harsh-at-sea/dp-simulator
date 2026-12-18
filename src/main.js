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
// Level 9: the DP controller turns (setpoint - estimate) into a demand X, Y, N
// for allocation. DP OFF = keys; AUTO HDG = keys + DP heading; AUTO POS = all DP.
// Level 10: the operator console (right third of the screen, src/ui/console/)
// picks the mode: Manual levers, Joystick, Joystick + auto heading, Auto position.
// Level 11: power plant (buses, generators, bus tie), drills (failures), alarms,
// consequence analysis (the DP-2 check) and the event log.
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
import { createDpController } from './dp/controller.js';
import { createConsole } from './ui/console/console.js';
import { createPower } from './sim/power.js';
import { createFailures } from './dp/failures.js';
import { createConsequence } from './dp/consequence.js';
import { createAlarms } from './dp/alarms.js';
import { createEventLog } from './dp/eventLog.js';
import { createAlarmSound } from './ui/alarmSound.js';
import { createSetpointMarker } from './scene/setpointMarker.js';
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
const setpointMarker = createSetpointMarker(scene);  // DP setpoint ring on the water

const cams = createCameraRig(renderer.domElement);
handleResize(renderer, cams.resize);

const hudBox = document.getElementById('hud');
const hud = createHud(hudBox);
hudBox.hidden = !CONFIG.hudVisible;                  // old debug HUD, key H

// Labels (key L): every named DP part + thruster position, and the Fanbeam target
const labels = createLabels(document.getElementById('labels'), [...findLabelled(vesselMesh), fanbeamTarget]);

// Thruster machines + thrust allocation (Level 6)
const thrusterModel = createThrusterModel();
const allocator = createAllocator(thrusterModel);

// Weather (Level 7): wind, gusts, current, waves + panel (key V)
const env = createEnvironment();
const weatherPanel = createWeatherPanel(document.getElementById('weatherPanel'), env);

// DP sensors + navigation (Level 8)
const tautWire3D = vesselMesh.userData.tautWire;
const sensors = createSensors(tautWire3D.headLever);
const nav = createNavigation(sensors);
const sensorPanel = createSensorPanel(document.getElementById('sensorPanel'), sensors, nav, tautWire3D);

// DP controller + panel (Level 9)
const dp = createDpController();

// Thruster load bars (key P)
const thrusterBars = createThrusterBars(document.getElementById('thrusterBars'), thrusterModel, allocator);

// ---------- Keys (camera keys 0-8 are in cameras.js; W A S D Q E + arrows are the joystick) ----------
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;              // typing in a box or moving a slider
  const k = e.key.toLowerCase();
  if (k === 'l') labels.toggle();                        // labels on/off
  if (k === 'c') vesselMesh.userData.toggleCargo();      // deck cargo on/off
  if (k === 't') vesselMesh.userData.toggleTautWire();   // lower / raise the taut wire weight
  if (k === 'p') thrusterBars.toggle();                  // old thruster load bars on/off
  if (k === 'v') weatherPanel.toggle();                  // weather panel on/off
  if (k === 'k') sensorPanel.toggle();                   // sensor debug panel (true vs estimate) on/off
  if (k === 'h') hudBox.hidden = !hudBox.hidden;         // old debug HUD on/off
  if (k === 'r') resetAll();                             // put the ship back at the start
});
const targetWorld = new THREE.Vector3();
const anchorWorld = new THREE.Vector3();

// ---------- Vessel physics (the "truth": where the ship really is) ----------
const physics = createVesselPhysics({ hullDisplacementTonnes: vesselMesh.userData.hull.displacementTonnes });
const ship = physics.state;            // { north, east, headingDeg, u, v, r }

function resetAll() { events.add('INFO', 'Ship reset to the start position'); physics.reset(); trail.clear(); dp.setMode('OFF'); nav.reset(); if (opConsole) opConsole.clearFootprint(); }
let opConsole = null;                  // made below, once runDpTest exists

// ---------- One physics step ----------
const PHYSICS_DT = 1 / CONFIG.sim.physicsHz;   // 0.02 s
let simTime = 0;                               // s, simulated time since start

const STEPS_PER_DP = Math.round(CONFIG.sim.physicsHz / CONFIG.sim.dpHz);   // 5 physics steps per DP cycle
let stepCount = 0;

// ---------- Level 11: power, drills, consequence analysis, alarms, event log ----------
const events = createEventLog(() => simTime);
const power = createPower(thrusterModel);
const failures = createFailures({ model: thrusterModel, power, sensors, log: events });
const consequence = createConsequence({ model: thrusterModel, power, dp, log: events });
const alarms = createAlarms({
  dp, nav, model: thrusterModel, power, consequence, log: events, getSimTime: () => simTime,
  getRadii: () => (opConsole ? opConsole.radii() : { warn: CONFIG.console.warningRadius, alarm: CONFIG.console.alarmRadius }),
});
const sound = createAlarmSound();
events.add('INFO', 'Simulator started');

function physicsStep(dt) {
  // 10 Hz DP cycle: estimate the ship's state from sensor readings, share the demand out
  if (stepCount % STEPS_PER_DP === 0) {
    const dtDp = PHYSICS_DT * STEPS_PER_DP;
    const est = nav.update(dtDp, simTime);           // sensors -> voting -> references -> Kalman (no truth used)
    const auto = dp.update(dtDp, est, nav.wind(), allocator.result().percent);
    const opMode = opConsole ? opConsole.mode() : 'JOYSTICK';
    if (opMode === 'MANUAL') {
      // MANUAL LEVERS: each lever drives its own thruster; no allocation
      for (const c of opConsole.leverCommands()) { c.t.cmdThrust = c.thrust; c.t.cmdAngle = c.angle; }
    } else {
      // JOYSTICK: stick only. JOYSTICK AUTO HDG: stick ahead/sideways, DP turns. AUTO POSITION: DP does everything.
      const stick = opConsole ? opConsole.joystick.demand() : { X: 0, Y: 0, N: 0 };
      const mode = dp.state.mode;
      const demand = mode === 'OFF' ? stick : mode === 'HEADING' ? { X: stick.X, Y: stick.Y, N: auto.N } : auto;
      allocator.allocate(demand);
    }
    consequence.update(dtDp);                        // DP-2 check (every few seconds, AUTO POSITION only)
    alarms.update(dtDp);                             // raise / clear alarms
  }
  stepCount++;

  // 50 Hz: power plant decides which thrusters have power and how much, then they ramp towards their commands
  power.update();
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
  setpointMarker.update(dp.state, (x, z) => env.elevation(x, z, simTime));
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
  opConsole.update(frameTime, simTime);
  if (!hudBox.hidden) hud.update(frameTime, steps, ship, cams.getViewName(), physics.readout(), env);
}

requestAnimationFrame(frame);

// ---------- Click on the water to place the DP setpoint (AUTO POSITION) ----------
const raycaster = new THREE.Raycaster();
const seaPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CONFIG.environment.seaLevel);
const clickPoint = new THREE.Vector3();
let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;   // it was a drag (orbit), not a click
  if (dp.state.mode !== 'POSITION') return;
  const r = renderer.domElement.getBoundingClientRect();
  const ndc = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 };
  raycaster.setFromCamera(ndc, cams.camera);
  if (!raycaster.ray.intersectPlane(seaPlane, clickPoint)) return;
  const north = -clickPoint.z, east = clickPoint.x;
  if (Math.hypot(north - ship.north, east - ship.east) > 500) return;   // ignore clicks near the horizon
  dp.setSetpoint(north, east);
});

// ---------- Test mode: 5 minutes of Rough weather on DP, run as fast as possible ----------
// Uses the TRUE position only to score the result (like an examiner with a tape measure).
function runDpTest(minutes = 5) {
  resetAll();
  env.applyPreset('Rough');
  weatherPanel.refresh();
  const heading = dp.state.setpoint.headingDeg || 0;
  ship.headingDeg = heading;
  const steps = (s) => { for (let i = 0; i < s * CONFIG.sim.physicsHz; i++) physicsStep(PHYSICS_DT); };
  steps(5);                                            // let the sensors and Kalman filter start
  dp.setMode('POSITION', nav.estimate());
  dp.setHeading(heading);
  const sp = { ...dp.state.setpoint };
  let maxPos = 0, maxHdg = 0, maxPosLate = 0, sumLoad = 0, n = 0;
  const total = minutes * 60 * CONFIG.sim.physicsHz;
  for (let i = 0; i < total; i++) {
    physicsStep(PHYSICS_DT);
    const ep = Math.hypot(ship.north - sp.north, ship.east - sp.east);
    const eh = Math.abs(((ship.headingDeg - sp.headingDeg + 540) % 360) - 180);
    maxPos = Math.max(maxPos, ep); maxHdg = Math.max(maxHdg, eh);
    if (i > 60 * CONFIG.sim.physicsHz) maxPosLate = Math.max(maxPosLate, ep);
    sumLoad += thrusterModel.list.reduce((s, t) => s + Math.abs(t.thrust) / t.maxThrust, 0) / thrusterModel.list.length; n++;
  }
  const text = `5-min Rough test at heading ${Math.round(sp.headingDeg)}° (${dp.gains().name} gains): `
    + `largest position error ${maxPos.toFixed(2)} m (${maxPosLate.toFixed(2)} m after the first minute), `
    + `largest heading error ${maxHdg.toFixed(2)}°, average thruster load ${(100 * sumLoad / n).toFixed(0)} %.`;
  console.log(text);
  return text + (maxPos > 5 ? ' Tip: press Head into weather two or three times, then run the test again.' : '');
}

// ---------- Operator console (Level 10): right third of the screen ----------
opConsole = createConsole(document.getElementById('console'), {
  dp, nav, sensors, env, model: thrusterModel, tautWire: tautWire3D,
  power, failures, consequence, alarms, events, sound, runTest: () => {
    const text = runDpTest();
    opConsole.setMode('AUTO');                         // the test leaves the ship on DP
    return text;
  },
});

// Handy for testing from the Chrome console, e.g.  sim.setSun(5, 270)
window.sim = {
  ship, physics, setSun: skyParts.setSun, setView: cams.setView, scene, vessel: vesselMesh, getSimTime: () => simTime,
  thrusterModel, allocator,                            // e.g. sim.thrusterModel.byName.bowTunnel1.available = false
  env,                                                 // e.g. sim.env.applyPreset('Rough')
  sensors, nav,                                        // e.g. sim.sensors.setFault('gyro2', 'jump')
  dp, runDpTest,                                       // e.g. sim.runDpTest()
  console: opConsole,                                  // e.g. sim.console.setMode('AUTO')
  power, failures, consequence, alarms, events,        // e.g. sim.failures.blackout('B', true)
  fastForward: (seconds) => { for (let i = 0; i < seconds * CONFIG.sim.physicsHz; i++) physicsStep(PHYSICS_DT); },   // e.g. sim.fastForward(60)
};
