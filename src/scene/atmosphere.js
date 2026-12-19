// =============================================================
// atmosphere.js — time of day and storm look (Level 12). Visual only.
//
// TIME OF DAY (Day / Dusk / Night): moves the sun. At night the sun is below
// the horizon, so the sky goes dark; a dim blue "moonlight" from another
// direction keeps the ship visible, the haze turns dark and the sea darkens.
//
// STORM LOOK (switch: stormSky): follows the wave height chosen in the weather.
//   storminess 0 (Hs 1 m or less) ... 1 (Hs 5.5 m or more), changed slowly so
//   it fades in. More storm = hazier, greyer sky, less sunshine, fog closer,
//   and a grey cloud layer overhead.
// The sky lighting texture (for reflections on metal) is re-captured only when
// the look has changed a fair amount, because that capture is slow.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { bearingElevationToDir } from '../utils/coords.js';

export function createAtmosphere({ scene, renderer, skyParts, sea, underwater, env }) {
  const G = CONFIG.graphics, F = CONFIG.fog, SK = CONFIG.sky;
  const u = skyParts.sky.material.uniforms;
  let time = G.timeOfDay;
  let storm = 0, stormOn = G.effects.stormSky;
  let envTimer = 0, envStorm = -1, envDirty = true;

  // ---------- Cloud layer: one big plane high overhead, made in code ----------
  const clouds = new THREE.Mesh(
    new THREE.PlaneGeometry(16000, 16000),
    new THREE.MeshBasicMaterial({ map: cloudTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide }),
  );
  clouds.material.map.repeat.set(5, 5);
  clouds.rotation.x = Math.PI / 2;            // face down
  clouds.position.y = 900;
  clouds.renderOrder = -1;
  scene.add(clouds);
  let cloudsAllowed = true;

  // ---------- Time of day ----------
  const moonDir = new THREE.Vector3();
  function setTime(t) {
    time = t;
    const T = G.times[t];
    skyParts.setSun(T.sunElev, T.sunAz);                    // sky colour + sun on the water
    if (t === 'Night') {
      bearingElevationToDir(T.moonAz, T.moonElev, moonDir);
      skyParts.setLightDirection(moonDir);                  // light from the moon, not from below
    } else skyParts.setLightDirection(null);
    sea.setDarkness(t === 'Night' ? 1 : t === 'Dusk' ? 0.35 : 0);
    envDirty = true;
  }
  const darkness = () => (time === 'Night' ? 1 : time === 'Dusk' ? 0.4 : 0);

  // ---------- Colours we blend between ----------
  const C = {
    fogDay: new THREE.Color(F.colour), fogStorm: new THREE.Color(0x6c767d),
    fogDusk: new THREE.Color(0x8d7f80), fogNight: new THREE.Color(0x070c12),
    sunDay: new THREE.Color(0xfff1dc), sunDusk: new THREE.Color(0xffb27a), moon: new THREE.Color(0x9fb4d8),
    seaSun: new THREE.Color(0xfff2dd), seaSunNight: new THREE.Color(0x1a2633),
    cloudDay: new THREE.Color(0x9aa3aa), cloudNight: new THREE.Color(0x0c1117),
  };
  const fogC = new THREE.Color(), tmp = new THREE.Color();
  let lastFog = '';

  // Called every frame
  function update(dt) {
    // 1. How stormy should it look? (slowly follows the wave height)
    const target = stormOn ? Math.min(1, Math.max(0, (env.settings.waveHs - 1) / 4.5)) : 0;
    storm += (target - storm) * Math.min(1, dt / 4);
    const n = darkness(), k = storm;

    // 2. Sky haze (cheap: just shader numbers)
    u.turbidity.value = SK.turbidity + 12 * k;
    u.rayleigh.value = SK.rayleigh * (1 - 0.6 * k);
    u.mieCoefficient.value = SK.mieCoefficient + 0.02 * k;

    // 3. Sun / moon light and the soft sky fill
    const sl = skyParts.sunLight;
    if (time === 'Night') { sl.color.copy(C.moon); sl.intensity = 0.18 * (1 - 0.5 * k); }
    else if (time === 'Dusk') { sl.color.copy(C.sunDusk); sl.intensity = 1.2 * (1 - 0.75 * k); }
    else { sl.color.copy(C.sunDay); sl.intensity = CONFIG.sun.lightIntensity * (1 - 0.7 * k); }
    skyParts.fill.intensity = (0.35 + 0.25 * k) * (1 - 0.8 * n);
    renderer.toneMappingExposure = 0.55 + 0.25 * n - 0.05 * k;

    // 4. Haze / fog above water: closer and greyer in a storm, dark at night
    fogC.copy(C.fogDay).lerp(time === 'Dusk' ? C.fogDusk : C.fogDay, time === 'Dusk' ? 1 : 0).lerp(C.fogStorm, k * (1 - n));
    if (time === 'Night') fogC.copy(C.fogNight).lerp(tmp.set(0x10171e), k);
    const near = F.near * (1 - 0.7 * k) * (1 - 0.4 * n), far = F.far * (1 - 0.65 * k) * (1 - 0.35 * n);
    const key = `${fogC.getHexString()}${near.toFixed(0)}${far.toFixed(0)}`;
    if (key !== lastFog) { lastFog = key; underwater.setAboveFog(fogC, near, far); }

    // 5. Sun glitter on the water, and the cloud layer
    sea.water.material.uniforms.sunColor.value.copy(C.seaSun).lerp(C.seaSunNight, Math.max(n, 0.8 * k));
    clouds.visible = cloudsAllowed && stormOn && k > 0.02;
    clouds.material.opacity = 0.85 * k;
    clouds.material.color.copy(C.cloudDay).lerp(C.cloudNight, Math.max(n, 0.5 * k));
    clouds.material.map.offset.x += dt * 0.002 * (1 + 2 * k);        // clouds drift

    // 6. Re-capture the sky lighting when the look changed (slow, so not too often)
    envTimer -= dt;
    if ((envDirty || Math.abs(k - envStorm) > 0.12) && envTimer <= 0) {
      skyParts.refreshEnvironment();
      envStorm = k; envDirty = false; envTimer = 1.5;
    }
  }

  setTime(time);
  return {
    update, setTime, getTime: () => time,
    setStormSky: (on) => { stormOn = on; },
    setClouds: (on) => { cloudsAllowed = on; },
    darkness, storminess: () => storm,
  };
}

// Soft grey cloud texture from layered random blobs (no image file needed)
function cloudTexture() {
  const size = 256, cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * size, y = Math.random() * size, r = 10 + Math.random() * 45;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${0.15 + Math.random() * 0.25})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {   // wrap at the edges so it tiles
      g.save(); g.translate(dx, dy); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
