// =============================================================
// graphics.js — quality setting and the effect switches (Level 12).
// One place that knows every visual effect and turns it on or off.
//
// QUALITY (Low / Medium / High) changes the heavy parts:
//   pixel ratio (how many pixels are drawn), sun shadows and their detail,
//   number of raindrops and spray droplets, real floodlights, cloud layer.
// SWITCHES: one per effect (see config.graphics.effects).
// The choice is remembered in this browser (localStorage), so the stand
// laptop keeps its setting after a reload.
// =============================================================

import { CONFIG } from '../config.js';

const STORE = 'dpsim.graphics.v1';

export function createGraphics({ renderer, scene, skyParts, atmosphere, rain, spray, shipLights, platformLights, propWash, cams, deckWater, lightning, sea }) {
  const G = CONFIG.graphics;
  const state = { quality: G.quality, time: G.timeOfDay, effects: { ...G.effects } };
  try {                                                 // remembered settings, if any
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && G.qualityPresets[saved.quality]) state.quality = saved.quality;
    if (saved && G.times[saved.time]) state.time = saved.time;
    if (saved && saved.effects) for (const k of Object.keys(state.effects)) if (k in saved.effects) state.effects[k] = !!saved.effects[k];
  } catch (e) { /* storage blocked: use the defaults */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* ignore */ } };

  function setQuality(name) {
    const q = G.qualityPresets[name];
    if (!q) return;
    state.quality = name;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    // Shadows: switching them needs every material rebuilt once
    const sun = skyParts.sunLight;
    if (renderer.shadowMap.enabled !== q.shadows || sun.shadow.mapSize.x !== q.shadowMapSize) {
      renderer.shadowMap.enabled = q.shadows;
      sun.castShadow = q.shadows;
      sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    }
    rain.build(q.rainDrops);
    spray.setQuality(name);                            // ocean spray and splash pools (ocean/splash.js)
    shipLights.setSpotlights(q.deckSpotlights);
    platformLights.setLamps(q.deckSpotlights);
    atmosphere.setClouds(q.clouds);
    sea?.setQuality?.(name);                           // ocean mesh detail, chop and reflection
    window.dispatchEvent(new Event('resize'));          // renderer size follows the new pixel ratio
    save();
  }

  function setEffect(key, on) {
    state.effects[key] = on;
    const apply = {
      stormSky: () => atmosphere.setStormSky(on),
      rain: () => { rain.setEnabled(on); deckWater.setRain(on); },   // also deck splashes and the wet deck
      bowSpray: () => spray.setEnabled('spray', on),   // bow slam + hull side + stern splash
      spindrift: () => spray.setEnabled('spindrift', on),
      navLights: () => shipLights.setNav(on),
      deckLights: () => { shipLights.setDeck(on); platformLights.setEnabled(on); },
      dpAlertLights: () => shipLights.setDp(on),
      smoothCamera: () => cams.setSmooth(on),
      idleOrbit: () => { if (!on) cams.setAutoRotate(false); },
      propWash: () => propWash.setEnabled(on),
      greenWater: () => deckWater.setGreenWater(on),
      cameraRoll: () => cams.setRollWithShip(on),
      lightning: () => lightning.setEnabled(on),
    }[key];
    if (apply) apply();
    save();
  }

  function setTime(t) { state.time = t; atmosphere.setTime(t); save(); }

  // Apply everything once at start
  setQuality(state.quality);
  for (const [k, v] of Object.entries(state.effects)) setEffect(k, v);
  setTime(state.time);

  return { state, setQuality, setEffect, setTime };
}
