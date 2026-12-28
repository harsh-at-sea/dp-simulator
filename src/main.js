// =============================================================
// main.js — the 3D view (index.html).
//
// This file does no DP and no physics. It starts the simulator thread
// (sim/worker.js), receives its snapshots, and draws the world:
//
//   snapshot (30/s) -> smooth ship pose -> sea, sky, ship, rig -> post -> screen
//
// The control panel beside the picture is built by panel/deck.js.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createLink } from './wire/link.js';
import { createWaveField } from './sim/seaState.js';
import { createPost } from './render/post.js';
import { wearUniforms } from './render/weathering.js';
import { createSkyDome } from './world/skyDome.js';
import { createOcean } from './world/ocean.js';
import { createSpray } from './world/spray.js';
import { createVessel, updateVesselMesh } from './model/vessel.js';
import { createPlatform } from './scene/platform.js';
import { createPlatformLights } from './scene/platformLights.js';
import { createShipLights } from './scene/shipLights.js';
import { createFlareFlame } from './scene/flareFlame.js';
import { createFanbeamTarget } from './scene/fanbeamTarget.js';
import { createCyscanTarget, createHprTransponder } from './scene/refTargets.js';
import { createSeabed } from './scene/seabed.js';
import { createPropWash } from './scene/propWash.js';
import { createRain } from './scene/rain.js';
import { createLightning } from './scene/lightning.js';
import { createExplain } from './scene/explain.js';
import { createCameraRig } from './scene/cameras.js';
import { createBridgeFeed } from './view/bridgeFeed.js';
import { createScreen } from './view/screen.js';
import { createDeck } from './panel/deck.js';
import { createCctv } from './view/cctv.js';
import { createAmbience } from './view/ambience.js';
import { mergeStatic } from './utils/mergeStatic.js';
import { knotsToMs } from './utils/units.js';

const holder = document.getElementById('view'), Q = CONFIG.quality;
let quality = Q.start; try { quality = localStorage.getItem('dpsim2.quality') || quality; } catch { /* private window */ }

// ---------- World ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
holder.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xaebfcc, 0.00012);
const sky = createSkyDome(scene, renderer), sea = createOcean(scene, renderer, sky.shared), post = createPost(renderer);
const field = createWaveField();
const platform = createPlatform(scene), fanbeamTarget = createFanbeamTarget(scene);
createCyscanTarget(scene); createHprTransponder(scene); const seabed = createSeabed(scene);
const ship = createVessel(scene), thrusters = ship.userData.thrusters;
const shipLights = createShipLights(ship), rigLights = createPlatformLights(platform);
mergeStatic(platform, { name: 'platformStatic', isDynamic: (o) => o.isPoints || o.isLight });
// Small things are not drawn a second time in the sea's mirror (layer 1 = seen by the real camera only)
for (const root of [ship, platform]) root.traverse((o) => { if (o.isMesh && /insideBridge|railYellow|^steel$|lampLens|wire|rubber|brass|^frame$|fireRed|orange/.test(o.material?.name || '')) o.layers.set(1); });
const flare = createFlareFlame(scene, platform.getObjectByName('flareTip')), wash = createPropWash(scene), rain = createRain(scene), spray = createSpray(scene, sky, sea.uniforms.uFoamTex.value);
let flash = 0; const lightning = createLightning(scene, (f) => { flash = f; });
const cams = createCameraRig(renderer.domElement); cams.attachShip(ship); cams.camera.layers.enable(1);
const explain = createExplain(scene, ship);

// Sun shadows: one big sharp shadow picture over ship and rig
const sun = sky.sunLight, SH = CONFIG.shadow; sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.06;
Object.assign(sun.shadow.camera, { left: -SH.half, right: SH.half, top: SH.half, bottom: -SH.half, near: 10, far: 900 });

function setQuality(name) {
  quality = Q[name] ? name : 'High'; const q = Q[quality];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio * q.pixelRatio, 2)); post.setQuality(q); sea.setMirror(q.mirror > 0, q.mirror || 0.25);
  sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; rain.build(q.rain);
  resize();
}
function resize() {
  const w = holder.clientWidth || 2, h = holder.clientHeight || 2, r = renderer.getPixelRatio();
  renderer.setSize(w, h); cams.resize(w, h); post.resize(Math.round(w * r), Math.round(h * r)); sea.resize(Math.round(w * r), Math.round(h * r));
}
// Changing the size wipes the picture. So wait, and do it just before the next one is drawn: no black flash
let newSize = false; new ResizeObserver(() => { newSize = true; }).observe(holder);

// ---------- Simulator link ----------
const link = createLink({ owner: true }), buffer = [];
link.onState((s) => { if (buffer.length && s.t < buffer.at(-1).t) buffer.length = 0; buffer.push(s); if (buffer.length > 12) buffer.shift(); });
const choose = (n) => { chosen = true; setQuality(n); try { localStorage.setItem('dpsim2.quality', n); } catch { /* fine */ } };
const ui = createScreen({ link, cams, sky, setQuality: choose, quality: () => quality, canvas: renderer.domElement, guides: explain, ship });
const cctv = createCctv({ ship, renderer, scene, sea }), ambience = createAmbience(); ui.sound(ambience);
const deck = createDeck({ link, panel: document.getElementById('panel'), strip: document.getElementById('strip') });

// Snapshots arrive in steps; draw a moment behind and slide between two of them
let clock = null; const pose = {}, motion = {};
const angle = (a, b, f) => a + (((b - a + 540) % 360) - 180) * f;
function interpolate(dt) {
  const last = buffer.at(-1); if (!last) return null;
  const want = last.t - (last.paused ? 0 : 0.05 * Math.max(1, last.speed)); clock = clock === null || Math.abs(clock - want) > 0.5 * Math.max(1, last.speed) ? want : clock + (last.paused ? 0 : dt * last.speed) + (want - clock) * 0.05;
  let b = last, a = last; for (let i = buffer.length - 1; i > 0; i--) if (buffer[i - 1].t <= clock) { a = buffer[i - 1]; b = buffer[i]; break; }
  const f = b.t > a.t ? Math.min(1, Math.max(0, (clock - a.t) / (b.t - a.t))) : 1;
  for (const k of ['north', 'east', 'u', 'v', 'r']) pose[k] = a.true[k] + (b.true[k] - a.true[k]) * f;
  pose.headingDeg = angle(a.true.headingDeg, b.true.headingDeg, f);
  for (const k of ['heave', 'roll', 'pitch']) motion[k] = a.motion[k] + (b.motion[k] - a.motion[k]) * f;
  return last;
}

// ---------- Every frame ----------
const elevation = (x, z) => field.elevation(x, z, clock), feed = createBridgeFeed(), target = new THREE.Vector3(), water = new THREE.Color(0x0a3a42), above = new THREE.Color();
let slow = 0, chosen = false; try { chosen = !!localStorage.getItem('dpsim2.quality'); } catch { /* fine */ }
let prev = performance.now(), screenTimer = 0, frames = 0, fps = 60, seaKey = '', under = false, wet = 0;
const INSIDE = new Set([1, 6, 9]), screenMats = new Set(); ship.traverse((o) => { if (o.isMesh && o.name.startsWith('scr')) screenMats.add(o.material); });

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now; if (dt <= 0) return;
  const s = interpolate(dt); if (!s) return;
  if (newSize) { newSize = false; resize(); }
  const E = s.env, w = E.settings, hs = E.now.waveHs, windMs = knotsToMs(E.windKn), to = ((E.windFromDeg + 180) * Math.PI) / 180, wx = Math.sin(to) * windMs, wz = -Math.cos(to) * windMs;
  // the sea is rebuilt only when the weather setting changes; physics and picture use the same numbers
  const key = JSON.stringify(E.sea); if (key !== seaKey) { const first = seaKey === '' || E.sea.instant; seaKey = key; field.set(E.sea, E.sea.t0, first); sea.setSea(E.sea, E.sea.t0, first); sky.setWeather(w.waveHs, w.windKn); if (first) sky.jump(); }

  const X = CONFIG.exposure, light = sky.shared.uAmbient.value.y + 0.12 * sky.shared.uSunLight.value.y, exposure = X.key / Math.pow(Math.max(light, X.floor), X.adapt) * (1 + flash * 0.8) * (under ? 1.5 : INSIDE.has(cams.getView()) ? 1.35 : 1);
  const gain = 0.55 / exposure;                            // lamps, screens and flame are set relative to the camera
  for (const m of screenMats) m.color.setScalar(gain * 1.5);

  updateVesselMesh(ship, pose, motion);
  for (const t of s.thrusters) thrusters.setThrusterVisual(t.name, { rpmPercent: t.rpm, angleDeg: t.angle });
  ship.updateMatrixWorld();
  ship.userData.update(dt, { fanbeamTargetWorld: fanbeamTarget.getWorldPosition(target), showBeam: false });
  cams.update(pose, dt);
  const cam = cams.camera; cam.updateMatrixWorld();

  sky.update(dt, E.windFromDeg, windMs);
  const night = sky.night(), dark = Math.max(night, sky.state.time === 'Dusk' ? 0.55 : 0, 0.35 * sky.dark());
  sun.target.position.set((ship.position.x + platform.position.x) / 2, 8, (ship.position.z + platform.position.z) / 2); sun.position.copy(sun.target.position).addScaledVector(sky.shared.uSunDir.value, 450);
  const emitters = thrusters.getEmitters(), cd = (w.currentToDeg * Math.PI) / 180, cv = knotsToMs(E.currentKn), cur = { x: Math.sin(cd) * cv, z: -Math.cos(cd) * cv };
  if (INSIDE.has(cams.getView()) && !under) cctv.update(dt);
  sea.update(clock, cam); sea.setShip(ship, (pose.headingDeg * Math.PI) / 180); sea.setConditions(hs, windMs, CONFIG.seaLook.hazeMetres / sky.state.haze); sea.uniforms.uFlash.value.setScalar(flash * 2);
  sea.interaction.update(dt, emitters, ship, cur, elevation, hs, clock);
  wash.update(dt, emitters); spray.update(dt, ship, elevation, hs, wx, wz, cam, renderer.domElement.height, clock);
  flare.update(dt, cam, { windFromDeg: E.windFromDeg, windMs, darkness: dark, rendererHeight: renderer.domElement.height, gain });

  const R = CONFIG.graphics.rain, pour = Math.min(1, Math.max(0, (hs - R.startHs) / (R.fullHs - R.startHs)));
  wet += (pour - wet) * Math.min(1, dt / (pour > wet ? 12 : 60)); wearUniforms.uRainWet.value = Math.min(1, wet * 1.6);
  rain.update(dt, cam, hs, -wz, wx, under, sky.shared.uAmbient.value.y * 1.1, INSIDE.has(cams.getView()) ? 13 : 0); lightning.update(dt, cam, hs, under);
  const h = (pose.headingDeg * Math.PI) / 180, through = Math.hypot(pose.u - cur.x * Math.sin(h) + cur.z * Math.cos(h), pose.v - cur.x * Math.cos(h) - cur.z * Math.sin(h)) / 0.5144;
  const red = s.alarms.some((a) => a.active && ['posAlarm', 'hdgAlarm', 'posLost', 'deadReck'].includes(a.id)), degraded = ['FAILED', 'REFERENCES'].includes(s.ca.status) || s.thrusters.some((t) => t.status !== 'OK');
  shipLights.update(cam, pose, dark, through, s.mode === 'STANDBY' ? 'off' : red ? 'red' : degraded ? 'yellow' : 'green', gain); rigLights.update(dark, gain);

  // screens inside the wheelhouse: only while the camera is there
  screenTimer += dt; if (screenTimer > 0.25) { const d = feed(s); if (INSIDE.has(cams.getView())) ship.userData.screens.update(screenTimer, d); screenTimer = 0; }

  ambience.update(s, { inside: INSIDE.has(cams.getView()), under, quiet: document.body.classList.contains('starting') });
  explain.update(s, emitters, elevation, gain, INSIDE.has(cams.getView()) || document.body.classList.contains('starting'));
  under = cam.position.y < elevation(cam.position.x, cam.position.z) - 0.05;
  scene.getObjectByName('sky').visible = !under; seabed.visible = under;
  if (under) { above.copy(water).multiplyScalar(0.15 + sky.shared.uAmbient.value.y); scene.fog.color.copy(above); sea.uniforms.uDeep.value.set(above.r, above.g, above.b); scene.fog.density = 0.022; scene.background = above; } else { scene.fog.color.copy(sky.horizon); scene.fog.density = 0.00011 * sky.state.haze; scene.background = null; }

  sea.uniforms.uBelow.value = under ? 1 : 0;
  renderer.info.reset(); renderer.shadowMap.autoUpdate = true;
  if (!under) { sea.renderMirror(cam, [seabed, rainMesh()]); renderer.shadowMap.autoUpdate = frames % 2 === 0; }
  window.sim.dbg = { exposure, clock, amb: sky.shared.uAmbient.value.toArray(), sun: sky.shared.uSunLight.value.toArray(), under, cam: cam.position.toArray() };
  post.render(scene, cam, { exposure, time: clock });
  fps += (1 / dt - fps) * 0.05; frames++;
  // Too slow for this graphics card? Step the quality down by itself (never up, and not after the user chose one)
  slow = fps < 24 && !document.hidden ? slow + dt : 0;
  if (slow > 6 && !chosen && frames > 60 && quality !== 'Low') { slow = 0; setQuality(quality === 'High' ? 'Medium' : 'Low'); }
  if (frames === 3) ui.ready(); ui.update(s, fps, pose);
}
const rainMesh = () => scene.children.find((o) => o.isLineSegments);

setQuality(quality);
sky.setTime('Day');
sky.ready.then(() => requestAnimationFrame(frame));

// For tests from the Chrome console: sim.link.send('preset', 'Rough'), sim.renderer.info.render
window.sim = { link, scene, cams, sky, sea, renderer, ship, field, setQuality, pose, deck, explain, frames: () => frames };
