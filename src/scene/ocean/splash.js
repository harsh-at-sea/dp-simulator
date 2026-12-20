// =============================================================
// splash.js — bow slam, hull-side splash, stern wash and spindrift.
//
// In simple English:
// Replaces the old bow-only spray.js with four soft-droplet
// THREE.Points pools driven by the drawn sea height (surfaceHeight)
// and the ship's pose. Droplets burst upward and outward where waves
// slam the bow, rise along the hull sides, wash over the low stern,
// or blow off crests as spindrift in Bft 8+ storms.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { DEG2RAD } from '../../utils/units.js';

function createDropletTexture(size = 32) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const h = size * 0.5;
  const grad = ctx.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.45, 'rgba(235,244,250,0.55)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPool(scene, name, maxCount, tex, pointSize, opacity) {
  const count = Math.max(1, maxCount);
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const ages = new Float32Array(count);
  const lives = new Float32Array(count);
  const baseSizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 1] = -1000;
    ages[i] = 1;
    lives[i] = 0;
    baseSizes[i] = pointSize;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));

  const material = new THREE.PointsMaterial({
    map: tex,
    size: pointSize,
    color: 0xeef6fa,
    transparent: true,
    opacity,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  points.name = name;
  points.frustumCulled = false;
  scene.add(points);

  return {
    count,
    positions,
    velocities,
    ages,
    lives,
    baseSizes,
    geometry,
    material,
    points,
    cursor: 0,
    cooldown: 0,
    prevValues: null,
  };
}

function disposePool(pool, scene) {
  scene.remove(pool.points);
  pool.geometry.dispose();
  pool.material.dispose();
}

function spawnParticle(pool, x, y, z, vx, vy, vz, life) {
  const i = pool.cursor;
  pool.cursor = (pool.cursor + 1) % pool.count;
  pool.positions[i * 3] = x;
  pool.positions[i * 3 + 1] = y;
  pool.positions[i * 3 + 2] = z;
  pool.velocities[i * 3] = vx;
  pool.velocities[i * 3 + 1] = vy;
  pool.velocities[i * 3 + 2] = vz;
  pool.ages[i] = 0;
  pool.lives[i] = life;
}

function stepPool(pool, dt, windVx, windVz, gravity, drag, minY = -20) {
  if (!pool.points.visible) return;
  let dirty = false;
  for (let i = 0; i < pool.count; i++) {
    if (pool.lives[i] <= 0) continue;
    pool.ages[i] += dt;
    if (pool.ages[i] >= pool.lives[i]) {
      pool.lives[i] = 0;
      pool.positions[i * 3 + 1] = -1000;
      dirty = true;
      continue;
    }
    const idx = i * 3;
    pool.velocities[idx + 1] -= gravity * dt;
    // Claude: droplets are pulled TOWARDS the wind speed (relative drag), in world axes (x East, z = -North)
    pool.velocities[idx] += (windVx - pool.velocities[idx]) * drag * dt;
    pool.velocities[idx + 2] += (windVz - pool.velocities[idx + 2]) * drag * dt;

    pool.positions[idx] += pool.velocities[idx] * dt;
    pool.positions[idx + 1] += pool.velocities[idx + 1] * dt;
    pool.positions[idx + 2] += pool.velocities[idx + 2] * dt;
    if (pool.positions[idx + 1] < minY) {
      pool.lives[i] = 0;
      pool.positions[idx + 1] = -1000;
    }
    dirty = true;
  }
  if (dirty) pool.geometry.attributes.position.needsUpdate = true;
}

export function createSplash(scene, sea) {
  const S = CONFIG.ocean.splash ?? {};
  const tex = createDropletTexture(32);

  const enabled = {
    bowSpray: CONFIG.graphics.effects.bowSpray ?? true,
    sideSplash: true,
    sternSplash: true,
    spindrift: true,
  };

  let qualityName = CONFIG.graphics.quality in (S.bowSlamPool ?? {}) ? CONFIG.graphics.quality : 'High';
  let darkness = 0;
  let spinCarry = 0;

  const dayColor = new THREE.Color(S.dayColor ?? 0xeef6fa);
  const nightColor = new THREE.Color(S.nightColor ?? 0x3b4854);
  const workingColor = new THREE.Color();

  let pools = buildPools(qualityName);

  function buildPools(qName) {
    const q = qName in (S.bowSlamPool ?? {}) ? qName : 'Medium';
    return {
      bow: createPool(scene, 'splashBowSlam', S.bowSlamPool?.[q] ?? 520, tex, 1.05, 0.78),
      side: createPool(scene, 'splashHullSide', S.sideSplashPool?.[q] ?? 340, tex, 0.82, 0.68),
      stern: createPool(scene, 'splashStern', S.sternSplashPool?.[q] ?? 200, tex, 0.92, 0.72),
      spin: createPool(scene, 'splashSpindrift', S.spindriftPool?.[q] ?? 450, tex, 0.62, 0.48),
    };
  }

  function applyTint() {
    workingColor.copy(dayColor).lerp(nightColor, Math.min(1, Math.max(0, darkness)));
    for (const p of Object.values(pools)) {
      p.material.color.copy(workingColor);
      p.material.opacity = (p.points.name === 'splashSpindrift' ? 0.48 : 0.74) * (1 - 0.55 * darkness);
    }
  }

  function setQuality(name) {
    qualityName = name;
    for (const p of Object.values(pools)) disposePool(p, scene);
    pools = buildPools(name);
    applyTint();
    syncVisibility();
  }

  function setEnabled(key, on) {
    if (key === 'spray') {
      enabled.bowSpray = !!on;
      enabled.sideSplash = !!on;
      enabled.sternSplash = !!on;
    } else if (key in enabled) {
      enabled[key] = !!on;
    }
    syncVisibility();
  }

  function syncVisibility() {
    pools.bow.points.visible = enabled.bowSpray;
    pools.side.points.visible = enabled.sideSplash;
    pools.stern.points.visible = enabled.sternSplash;
    pools.spin.points.visible = enabled.spindrift;
  }

  function setDarkness(d) {
    darkness = d;
    applyTint();
  }

  // Ship-local point (xl starboard, yl up, zl aft; model axes) -> world, with heading, pitch and roll
  // turned exactly like the 3D ship (model/vessel.js: order YXZ, y = -heading, x = pitch, z = -roll).
  // Claude: the first version mixed up the up and fore-aft axes.
  const _v = new THREE.Vector3();
  const _e = new THREE.Euler(0, 0, 0, 'YXZ');
  function localToWorld(pose, xl, yl, zl) {
    _e.set((pose.pitchDeg || 0) * DEG2RAD, -(pose.headingDeg || 0) * DEG2RAD, -(pose.rollDeg || 0) * DEG2RAD, 'YXZ');
    _v.set(xl, yl, zl).applyEuler(_e);
    return { x: (pose.x || 0) + _v.x, y: (pose.heave || 0) + _v.y, z: (pose.z || 0) + _v.z };
  }

  function update(dt, pose, wind, context = {}) {
    if (!pose || !sea || typeof sea.surfaceHeight !== 'function') return;
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    const simTime = context.simTime ?? 0;
    const Hs = context.Hs ?? 0;
    const cameraPos = context.cameraPos ?? null;

    const windFromDeg = wind?.fromDeg ?? 50;
    const windSpeedMs = wind?.speedMs ?? 0;
    const towardRad = (windFromDeg + 180) * DEG2RAD;
    // Claude: wind velocity in WORLD axes. x = East, z = -North (the old code had the North sign the wrong way)
    const windE = Math.sin(towardRad) * windSpeedMs;
    const windZ = -Math.cos(towardRad) * windSpeedMs;

    const h = (pose.headingDeg || 0) * DEG2RAD;
    const outX = Math.cos(h);
    const outZ = Math.sin(h);
    const aftX = -Math.sin(h);
    const aftZ = Math.cos(h);

    const gravity = S.gravity ?? 9.81;
    const drag = S.windDrag ?? 0.45;

    // 1. BOW SLAM (both bow flares + mist blown back over forecastle)
    pools.bow.cooldown = Math.max(0, pools.bow.cooldown - safeDt);
    if (!pools.bow.prevValues) pools.bow.prevValues = [null, null];
    if (enabled.bowSpray) {
      const bowSides = [-1, 1];
      for (let idx = 0; idx < 2; idx++) {
        const side = bowSides[idx];
        const wp = localToWorld(pose, side * 5.2, 4.8, -34.0);
        const hSea = sea.surfaceHeight(wp.x, wp.z, simTime);
        const gap = wp.y - hSea;
        const prev = pools.bow.prevValues[idx];
        const rise = prev === null ? 0 : (prev - gap) / Math.max(safeDt, 1e-3);
        pools.bow.prevValues[idx] = gap;

        if (rise > (S.bowRiseThresholdMs ?? 1.6) && gap < (S.bowMaxGapToDeck ?? 3.5) && pools.bow.cooldown <= 0) {
          pools.bow.cooldown = 0.65;
          const burst = Math.min(pools.bow.count * 0.22, Math.floor(24 + rise * 14));
          for (let k = 0; k < burst; k++) {
            const isMist = k > burst * 0.6;
            const sOut = (isMist ? 1.2 : 3.2) + Math.random() * 5.5;
            const up = (isMist ? 5.2 : 3.6) + Math.random() * (4.5 + rise * 1.4);
            spawnParticle(
              pools.bow,
              wp.x + (Math.random() - 0.5) * 2.2,
              hSea + 0.35,
              wp.z + (Math.random() - 0.5) * 2.2,
              side * outX * sOut + aftX * (isMist ? 4.5 : 1.0) + windE * 0.35 + (Math.random() - 0.5) * 2.0,
              up,
              side * outZ * sOut + aftZ * (isMist ? 4.5 : 1.0) + windZ * 0.35 + (Math.random() - 0.5) * 2.0,
              (isMist ? 1.9 : 1.25) * (0.65 + 0.45 * Math.random())
            );
          }
        }
      }
    }

    // 2. HULL SIDE SPLASH (12 waterline points per side)
    const stations = S.sideStations ?? 12;
    if (!pools.side.prevValues) pools.side.prevValues = new Float32Array(stations * 2).fill(NaN);   // Claude: NaN = no reading yet
    if (enabled.sideSplash && Hs > 0.4) {
      const thresh = S.sideRiseThresholdMs ?? 1.1;
      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const side = sideIdx === 0 ? -1 : 1;
        for (let s = 0; s < stations; s++) {
          const zl = -32.0 + (s / Math.max(1, stations - 1)) * 66.0;
          const wp = localToWorld(pose, side * 8.9, 0.0, zl);
          const hSea = sea.surfaceHeight(wp.x, wp.z, simTime);
          const slot = sideIdx * stations + s;
          const prev = pools.side.prevValues[slot];
          const rise = safeDt > 1e-4 && !Number.isNaN(prev) ? (hSea - prev) / safeDt : 0;
          pools.side.prevValues[slot] = hSea;

          if (rise > thresh && Math.random() < Math.min(0.75, 0.2 + Hs * 0.1)) {
            const up = 2.0 + Math.min(6.0, rise * 1.15) * (0.6 + 0.5 * Math.random());
            spawnParticle(
              pools.side,
              wp.x + side * outX * 0.35,
              hSea + 0.2,
              wp.z + side * outZ * 0.35,
              side * outX * (1.8 + Math.random() * 2.4) + windE * 0.25,
              up,
              side * outZ * (1.8 + Math.random() * 2.4) + windZ * 0.25,
              0.8 + Math.random() * 0.65
            );
          }
        }
      }
    }

    // 3. STERN / TRANSOM SPLASH (low 2.0 m cargo deck in rough/storm seas)
    pools.stern.cooldown = Math.max(0, pools.stern.cooldown - safeDt);
    if (enabled.sternSplash && Hs >= (S.sternTriggerHs ?? 2.4) && pools.stern.cooldown <= 0) {
      const sternWp = localToWorld(pose, 0.0, S.sternDeckHeight ?? 2.0, 39.8);   // Claude: the deck edge moves with heave + pitch
      const hStern = sea.surfaceHeight(sternWp.x, sternWp.z, simTime);
      if (hStern > sternWp.y - 0.55) {
        pools.stern.cooldown = 0.85;
        const n = Math.min(pools.stern.count * 0.25, Math.floor(14 + Hs * 4));
        for (let k = 0; k < n; k++) {
          const sx = (Math.random() - 0.5) * 9.0;
          const p = localToWorld(pose, sx, 0.0, 39.8);
          spawnParticle(
            pools.stern,
            p.x,
            Math.max(hStern, sternWp.y),
            p.z,
            aftX * (2.0 + Math.random() * 3.0) + windE * 0.3,
            2.6 + Math.random() * 3.8,
            aftZ * (2.0 + Math.random() * 3.0) + windZ * 0.3,
            0.9 + Math.random() * 0.6
          );
        }
      }
    }

    // 4. SPINDRIFT (wind > 17 m/s Bft 8+, within 300 m of camera)
    if (enabled.spindrift && windSpeedMs > (S.spindriftMinWindMs ?? 17.0) && cameraPos) {
      const maxDist = S.spindriftMaxCameraDist ?? 300.0;
      const intensity = Math.min(1, (windSpeedMs - 17.0) / 14.0);
      spinCarry += intensity * 260 * safeDt;
      const emitCount = Math.min(45, Math.floor(spinCarry));
      spinCarry -= emitCount;

      for (let k = 0; k < emitCount; k++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 12 + Math.random() * (maxDist - 12);
        const sx = cameraPos.x + Math.cos(ang) * rad;
        const sz = cameraPos.z + Math.sin(ang) * rad;
        const sy = sea.surfaceHeight(sx, sz, simTime);
        spawnParticle(
          pools.spin,
          sx,
          sy + 0.35 + Math.random() * 0.9,
          sz,
          windE * (0.85 + Math.random() * 0.45),
          1.1 + Math.random() * 2.2,
          windZ * (0.85 + Math.random() * 0.45),
          0.75 + Math.random() * 0.65
        );
      }
    }

    stepPool(pools.bow, safeDt, windE, windZ, gravity, drag);
    stepPool(pools.side, safeDt, windE, windZ, gravity, drag);
    stepPool(pools.stern, safeDt, windE, windZ, gravity, drag);
    stepPool(pools.spin, safeDt, windE, windZ, gravity * 0.45, drag * 1.4);
  }

  applyTint();
  syncVisibility();

  return {
    update,
    setEnabled,
    setQuality,
    setDarkness,
    dispose() {
      for (const p of Object.values(pools)) disposePool(p, scene);
      tex.dispose();
    },
  };
}

