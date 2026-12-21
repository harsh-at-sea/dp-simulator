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
// Screen redesign (19 Dec 2026): top bar, Visitor / Operator modes, Weather pop-up,
// Help overlay; old test keys only with CONFIG.ui.debugKeys. "Push the ship" adds a
// short sideways force (sim/disturbance.js). No DP logic changed.
// Level 12: offline Three.js (vendor/), start screen, demo mode, graphics (storm sky,
// rain, bow spray, night and ship lights, smooth camera, idle orbit) with a quality
// setting and one switch per effect. Visual only: the simulation is unchanged.
//   Render   : as fast as the screen refreshes (often 60 Hz).
//
// The "accumulator" collects real time from each frame and pays it
// out in fixed 0.02 s physics steps.
// =============================================================

import { CONFIG } from './config.js';
import { createRenderer, createScene, handleResize } from './scene/renderer.js';
import { createSky } from './scene/sky.js';
import { createSea } from './scene/ocean/ocean.js';   // realistic ocean (Gemini, Dec 2026); old sea.js kept on disk
import { createUnderwater } from './scene/underwater.js';
import { createPlatform } from './scene/platform.js';
import { createBuoy } from './scene/buoy.js';
import { createCameraRig } from './scene/cameras.js';
import { createVessel, updateVesselMesh } from './model/vessel.js';
import { createFanbeamTarget } from './scene/fanbeamTarget.js';
import { createCyscanTarget, createHprTransponder } from './scene/refTargets.js';
import { createSeabed } from './scene/seabed.js';
import { createPropWash } from './scene/propWash.js';
import { createTrail } from './scene/trail.js';
import { createVesselPhysics } from './sim/physics.js';
import { createLabels, findLabelled } from './ui/labels.js';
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
import { createTopBar } from './ui/topBar.js';
import { createWeatherPopup } from './ui/weatherPopup.js';
import { createHelpOverlay } from './ui/helpOverlay.js';
import { createVisitorScreen } from './ui/visitor/visitorScreen.js';
import { createDisturbance } from './sim/disturbance.js';
import { createAtmosphere } from './scene/atmosphere.js';
import { createRain } from './scene/rain.js';
import { createSplash } from './scene/ocean/splash.js';
import { createBridgeScreenFeed } from './ui/bridgeScreenFeed.js';   // live data for the 3D bridge screens   // ocean Reply 4: replaces scene/spray.js (kept on disk)
import { createDeckWater } from './scene/deckWater.js';
import { createLightning } from './scene/lightning.js';
import { createShipLights } from './scene/shipLights.js';
import { createPlatformLights } from './scene/platformLights.js';
import { mergeStatic } from './utils/mergeStatic.js';
import { createFlareFlame } from './scene/flareFlame.js';   // living gas flare flame
import { createGraphics } from './scene/graphics.js';
import { createSettingsPopup } from './ui/settingsPopup.js';
import { createStartScreen } from './ui/startScreen.js';
import { createIdle } from './ui/idle.js';
import { createDemo } from './ui/demo.js';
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

const platform = createPlatform(scene);
const buoy = createBuoy(scene);
createSeabed(scene);                                  // at the water depth (the HPR transponder stands on it)
const fanbeamTarget = createFanbeamTarget(scene);   // reflector on the platform
const cyscanTarget = createCyscanTarget(scene);     // prism target for the CyScan laser
const hprTransponder = createHprTransponder(scene); // acoustic beacon on the seabed
const vesselMesh = createVessel(scene);
const thrusters = vesselMesh.userData.thrusters;    // setThrusterVisual / getThrusterVisual
const propWash = createPropWash(scene);              // bubbles + surface wake behind running thrusters
const trail = createTrail(scene);                    // yellow track of the last 2 minutes
const weatherArrows = createWeatherArrows(scene);    // wind and current arrows on the water
const setpointMarker = createSetpointMarker(scene);  // DP setpoint ring on the water

const cams = createCameraRig(renderer.domElement);
handleResize(renderer, cams.resize);


// Labels (key L): every named DP part + thruster position, and the Fanbeam target
const labels = createLabels(document.getElementById('labels'), [...findLabelled(vesselMesh), fanbeamTarget, cyscanTarget, hprTransponder]);

// Thruster machines + thrust allocation (Level 6)
const thrusterModel = createThrusterModel();
const allocator = createAllocator(thrusterModel);

// Weather (Level 7): wind, gusts, current, waves + panel (key V)
const env = createEnvironment();
const weatherPanel = createWeatherPanel(document.getElementById('weatherPanel'), env);

// DP sensors + navigation (Level 8)
const sensors = createSensors();
const nav = createNavigation(sensors);
const sensorPanel = createSensorPanel(document.getElementById('sensorPanel'), sensors, nav);

// DP controller + panel (Level 9)
const dp = createDpController();


// ---------- Keys ----------
// Normal keys: W A S D / arrows + Q E (joystick, in joystick.js), C next view, ? help, Esc close.
// Old test keys only with CONFIG.ui.debugKeys = true (camera keys 0-8 are in cameras.js).
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.ctrlKey || e.altKey || e.metaKey) return;   // typing, sliders, browser shortcuts
  const k = e.key.toLowerCase();
  if (e.key === '?') help.toggle();                      // help overlay
  if (e.key === 'Escape') { help.close(); weatherPopup.close(); settings.close(); }
  if (k === 'c') topBar.nextView();                      // next camera view
  if (!CONFIG.ui.debugKeys) return;
  if (k === 'l') labels.toggle();                        // labels on/off
  if (k === 'v') weatherPopup.toggle();                  // weather pop-up
  if (k === 'k') sensorPanel.toggle();                   // sensor debug panel (true vs estimate) on/off
  if (k === 'r') resetAll();                             // put the ship back at the start
});
const targetWorld = new THREE.Vector3();


// ---------- Vessel physics (the "truth": where the ship really is) ----------
const physics = createVesselPhysics({ hullDisplacementTonnes: vesselMesh.userData.hull.displacementTonnes });
const ship = physics.state;            // { north, east, headingDeg, u, v, r }

function resetAll() { events.add('INFO', 'Ship reset to the start position'); physics.reset(); trail.clear(); dp.setMode('OFF'); sensors.clearReadings(); nav.reset(); if (opConsole) opConsole.clearFootprint(); }
let opConsole = null;                  // made below, once runDpTest exists

// ---------- One physics step ----------
const PHYSICS_DT = 1 / CONFIG.sim.physicsHz;   // 0.02 s
let simTime = 0;                               // s, simulated time since start

const disturbance = createDisturbance();       // "Push the ship" (Visitor mode)

const STEPS_PER_DP = Math.round(CONFIG.sim.physicsHz / CONFIG.sim.dpHz);   // 5 physics steps per DP cycle
let stepCount = 0;

// ---------- Level 11: power, drills, consequence analysis, alarms, event log ----------
const events = createEventLog(() => simTime);
const power = createPower(thrusterModel);
const failures = createFailures({ model: thrusterModel, power, sensors, log: events });
const consequence = createConsequence({ model: thrusterModel, power, dp, log: events });
let screenTimer = 0, screenFeed = null;
const BRIDGE_VIEWS = new Set([1, 6, 9]);   // camera views inside the bridge   // live bridge screens (made after the alarms, below)
const alarms = createAlarms({
  dp, nav, model: thrusterModel, power, consequence, log: events, getSimTime: () => simTime,
  getRadii: () => (opConsole ? opConsole.radii() : { warn: CONFIG.console.warningRadius, alarm: CONFIG.console.alarmRadius }),
});
const sound = createAlarmSound();
screenFeed = createBridgeScreenFeed({ nav, dp, thrusterModel, env, alarms, consequence, sensors,
  platformNE: { north: CONFIG.platform.north, east: CONFIG.platform.east } });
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

  // Total force on the hull moves the ship (+ a "Push the ship" shove, if one is running)
  const p = disturbance.update(dt);
  physics.applyForces(f.X + e.X + p.X, f.Y + e.Y + p.Y, f.N + e.N + p.N);
  physics.step(dt);

  // Sensors take their readings from the new true state
  const r = env.readout();
  sensors.update(dt, {
    ship, motion: env.motion,
    relWindKn: r.relWindKn, relWindFromDeg: r.relWindFromDeg,
    hs: env.settings.waveHs,                                // lasers and HPR get worse in big seas
    thrustLoad: thrusterLoad(),                             // thruster noise disturbs the HPR
  }, simTime);
  simTime += dt;
}

// Share of the total thrust in use (0..1): thruster noise is what spoils the HPR's sound pings
function thrusterLoad() {
  let used = 0, max = 0;
  for (const t of thrusterModel.list) { used += Math.abs(t.thrust); max += t.maxThrust; }
  return max > 0 ? used / max : 0;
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
  accumulator += frameTime * timeScale;               // timeScale 4 = the demo's time-lapse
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
  vesselMesh.userData.update(frameTime, {           // radars, anemometers, Fanbeam aim, CyScan spin
    fanbeamTargetWorld: fanbeamTarget.getWorldPosition(targetWorld),
    showBeam: labels.isVisible(),
    windSpeed: env.readout().relWindKn * 0.5144,     // m/s, spins the anemometer cups
  });
  propWash.update(frameTime, thrusters.getEmitters(), (x, z) => env.elevation(x, z, simTime));   // bubbles and wake follow the propellers
  trail.update(frameTime, ship, (x, z) => env.elevation(x, z, simTime));
  weatherArrows.update(ship, env);
  setpointMarker.update(dp.state, (x, z) => env.elevation(x, z, simTime));
  buoy.position.y = env.elevation(buoy.position.x, buoy.position.z, simTime);   // buoy rides the waves
  skyParts.setShadowCentre(vesselMesh.position);   // shadows follow the ship
  // Live bridge screens: refresh 4 times a second, only in the views from inside the bridge
  // (Bridge, Aft DP, DP screens): from outside they cannot be read, and each refresh
  // sends 9 pictures to the graphics card, which showed as a small stutter.
  screenTimer += frameTime;
  if (screenFeed && screenTimer >= 0.25) {
    const state = screenFeed.refresh(screenTimer);            // keeps the footprint history going
    if (BRIDGE_VIEWS.has(cams.getView())) vesselMesh.userData.screens.update(screenTimer, state);
    screenTimer = 0;
  }
  cams.update(ship, frameTime);
  underwater.update(cams.camera);
  updateGraphics(frameTime);
  { // ship pose for the hull foam, bow wave and wake (ocean Reply 3)
    const hRad = ship.headingDeg * Math.PI / 180;
    sea.setShip({
      x: vesselMesh.position.x, z: vesselMesh.position.z, headingDeg: ship.headingDeg,
      heave: env.motion.heave, rollDeg: env.motion.roll, pitchDeg: env.motion.pitch,
      vx: ship.u * Math.sin(hRad) + ship.v * Math.cos(hRad),        // East speed, m/s
      vz: -(ship.u * Math.cos(hRad) - ship.v * Math.sin(hRad)),     // world z = -North
    });
  }
  sea.update(frameTime, env.waveTrains(), vesselMesh.position.x, vesselMesh.position.z, simTime, env.settings.waveHs);
  sea.setWind(env.settings.windFromDeg, env.settings.windKn * 0.5144);       // true wind drives the chop and ripples
  sea.setCurrent(env.settings.currentToDeg, env.settings.currentKn * 0.5144);
  sea.renderReflection(renderer, cams.camera);                               // High quality only
  renderer.render(scene, cams.camera);

  labels.update(cams.camera);
  weatherPanel.update();
  if (sensorPanelBox.offsetParent) sensorPanel.update(ship);   // true vs estimated, only while it is on screen
  opConsole.update(frameTime, simTime);
  if (screenMode === 'VISITOR') visitor.update(frameTime);
  topBar.update();
  fps += (1 / Math.max(frameTime, 1e-3) - fps) * 0.05;
  help.setFps(fps);
  settings.update(frameTime);
  demo.update(frameTime);
  idle.update(frameTime);
  if (++framesDrawn === 20) startScreen.ready();      // the world is on screen: the start buttons can be used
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
  if (dp.state.mode !== 'POSITION' || screenMode !== 'OPERATOR') return;   // Operator mode only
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
  dp, nav, sensors, env, model: thrusterModel,
  power, failures, consequence, alarms, events, sound, resetShip: () => resetAll(), runTest: () => {
    const text = runDpTest();
    opConsole.setMode('AUTO');                         // the test leaves the ship on DP
    return text;
  },
});

// ---------- Screen redesign: Weather pop-up, Help, top bar, Visitor / Operator ----------
const weatherPopup = createWeatherPopup(document.getElementById('weatherPanel'), events, env);
const help = createHelpOverlay();
// The "true vs estimate" debug panel lives at the bottom of the console's Sensors tab now
const sensorPanelBox = document.getElementById('sensorPanel');
opConsole.instructorSlot.appendChild(sensorPanelBox);
sensorPanelBox.hidden = false;
let fps = 60;

// ---------- Level 12: graphics effects, quality, settings ----------
const atmosphere = createAtmosphere({ scene, renderer, skyParts, sea, underwater, env });
const rain = createRain(scene);
const spray = createSplash(scene, sea);              // bow slam, hull side and stern splash, spindrift
const shipLights = createShipLights(vesselMesh);
const platformLights = createPlatformLights(platform);
// Speed-up: the platform never moves, so its ~1,000 parts are joined into one mesh per material
// (after the platform lights, which look at the separate parts to place the red obstruction lights)
mergeStatic(platform, { name: 'platformStatic', isDynamic: (o) => o.isPoints || o.isLight });
const flareFlame = createFlareFlame(scene, platform.getObjectByName('flareTip'));
const deckWater = createDeckWater(vesselMesh);      // wet deck, rain splashes, green water
const lightning = createLightning(scene, skyParts, renderer, sea);
cams.attachShip(vesselMesh);                         // so on-board views can roll with the ship
const graphics = createGraphics({ renderer, scene, skyParts, atmosphere, rain, spray, shipLights, platformLights, propWash, cams, deckWater, lightning, sea });
const settings = createSettingsPopup(graphics, () => fps);
let timeScale = 1, framesDrawn = 0;

// DP alert lamp colour from what the DP knows (green normal, yellow degraded, red position at risk)
function dpAlertStatus() {
  if (dp.state.mode === 'OFF') return 'off';
  const red = ['posAlarm', 'hdgAlarm', 'posLost', 'deadReck'];
  if (alarms.list.some((a) => a.active && red.includes(a.id))) return 'red';
  const degraded = consequence.result.status === 'FAILED' || thrusterModel.list.some((t) => !t.available)
    || Object.values(power.state.buses).some((b) => !b.alive);
  return degraded ? 'yellow' : 'green';
}

let lastSprayDark = -1;
function updateGraphics(dt) {
  const ws = env.settings;
  const toward = (ws.windFromDeg + 180) * Math.PI / 180, wv = ws.windKn * 0.5144;
  const windN = wv * Math.cos(toward), windE = wv * Math.sin(toward);
  atmosphere.update(dt);
  flareFlame.update(dt, cams.camera, { windFromDeg: ws.windFromDeg, windMs: wv, darkness: atmosphere.darkness(), rendererHeight: renderer.domElement.height });
  lightning.update(dt, cams.camera, ws.waveHs, underwater.isUnderwater());   // after atmosphere: adds the flash on top
  rain.update(dt, cams.camera, ws.waveHs, windN, windE, underwater.isUnderwater());
  {
    const hRad = ship.headingDeg * Math.PI / 180;
    spray.update(dt, {
      x: vesselMesh.position.x, z: vesselMesh.position.z, headingDeg: ship.headingDeg,
      heave: env.motion.heave, rollDeg: env.motion.roll, pitchDeg: env.motion.pitch,
      vx: ship.u * Math.sin(hRad) + ship.v * Math.cos(hRad),
      vz: -(ship.u * Math.cos(hRad) - ship.v * Math.sin(hRad)),
    }, { fromDeg: ws.windFromDeg, speedMs: wv }, { simTime, Hs: ws.waveHs, cameraPos: cams.camera.position });
    const dk = atmosphere.darkness();
    if (dk !== lastSprayDark) { lastSprayDark = dk; spray.setDarkness(dk); }   // grey droplets at night, no glow
  }
  const R = CONFIG.graphics.rain, rainAmount = Math.min(1, Math.max(0, (ws.waveHs - R.startHs) / (R.fullHs - R.startHs)));
  deckWater.update(dt, rainAmount, (x, z) => env.elevation(x, z, simTime));
  // speed through the water (for the navigation lights): ship velocity minus the current
  const h = ship.headingDeg * Math.PI / 180, w = env.waterVelocity();
  const vN = ship.u * Math.cos(h) - ship.v * Math.sin(h) - w.north, vE = ship.u * Math.sin(h) + ship.v * Math.cos(h) - w.east;
  const dark = atmosphere.darkness();
  shipLights.update(cams.camera, ship, dark, Math.hypot(vN, vE) / 0.5144, dpAlertStatus());
  platformLights.update(dark);
}

const visitor = createVisitorScreen(document.getElementById('visitor'), {
  dp, nav, env, model: thrusterModel, failures, disturbance, consequence, events, weatherPanel,
  resetShip: () => resetAll(),
  setAuto: () => opConsole.setMode('AUTO'),
  paused: () => demo.running(),
});
const demo = createDemo({
  env, dp, nav, failures, consequence, cams, events, opConsole,
  getMode: () => screenMode,
  resetShip: () => resetAll(),
  setAuto: () => opConsole.setMode('AUTO'),
  setTimeScale: (k) => { timeScale = k; },
});
const idle = createIdle({ cams, isAllowed: () => screenMode === 'VISITOR' && !demo.running() && graphics.state.effects.idleOrbit && !startScreen.isOpen() });
const topBar = createTopBar(document.getElementById('topBar'), {
  cams, weather: weatherPopup, help, labels,
  toggleCargo: () => vesselMesh.userData.toggleCargo(),
  onMode: (m) => setScreenMode(m),
  settings, demo,
});

let screenMode = null;
function setScreenMode(m) {
  if (m === screenMode) return;
  screenMode = m;
  document.body.classList.toggle('mode-visitor', m === 'VISITOR');
  document.body.classList.toggle('mode-operator', m === 'OPERATOR');
  document.documentElement.style.setProperty('--console-w', m === 'VISITOR' ? '0px' : `${CONFIG.console.widthPercent}vw`);
  opConsole.setQuiet(m === 'VISITOR');               // no alarm beeps for visitors
  topBar.setMode(m);
  if (m === 'VISITOR') { help.close(); if (labels.isVisible()) labels.toggle(); }
  events.add('MODE', `Screen: ${m === 'VISITOR' ? 'Visitor' : 'Operator'} mode`);
  window.dispatchEvent(new Event('resize'));         // the 3D view changes size
}
setScreenMode(CONFIG.ui.startMode);

// Title screen over everything until the first click (which also unlocks the alarm sound)
const startScreen = createStartScreen({
  onVisitor: () => setScreenMode('VISITOR'),
  onDemo: () => { setScreenMode('VISITOR'); demo.start(); },
  onOperator: () => setScreenMode('OPERATOR'),
});

// Handy for testing from the Chrome console, e.g.  sim.setSun(5, 270)
window.sim = {
  sea, renderer, cams,                                    // renderer.info shows draw calls and triangles
  ship, physics, setSun: skyParts.setSun, setView: cams.setView, scene, vessel: vesselMesh, getSimTime: () => simTime,
  thrusterModel, allocator,                            // e.g. sim.thrusterModel.byName.bowTunnel1.available = false
  env,                                                 // e.g. sim.env.applyPreset('Rough')
  sensors, nav,                                        // e.g. sim.sensors.setFault('gyro2', 'jump')
  dp, runDpTest,                                       // e.g. sim.runDpTest()
  console: opConsole,                                  // e.g. sim.console.setMode('AUTO')
  power, failures, consequence, alarms, events,        // e.g. sim.failures.blackout('B', true)
  setScreenMode, disturbance, visitor,                 // e.g. sim.setScreenMode('OPERATOR')
  graphics, atmosphere, demo, spray, deckWater, lightning,                   // e.g. sim.graphics.setTime('Night'), sim.demo.start()
  getTimeScale: () => timeScale,
  fastForward: (seconds) => { for (let i = 0; i < seconds * CONFIG.sim.physicsHz; i++) physicsStep(PHYSICS_DT); },   // e.g. sim.fastForward(60)
};
