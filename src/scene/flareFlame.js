// =============================================================
// flareFlame.js — the burning gas flare on the platform's flare boom (21 Dec 2026).
//
// In simple English:
// A real gas flare is never a fixed shape: hot gas jets up out of the burner,
// it rises because hot gas is light (buoyancy), the wind bends it over, and it
// flickers because the burning is turbulent. So the flame here is made of
// hundreds of small glowing "puffs" (particles):
//   - each puff starts small and white-yellow at the burner tip,
//   - it shoots up, slows down, drifts with the wind, grows bigger,
//   - and cools from yellow to orange to deep red before it fades out;
//   - puffs that reach the top turn into thin grey smoke that blows away.
// A soft glow around the tip flickers with the flame and gets much stronger
// at night, when a flare lights up the sky.
// Visual only: nothing here changes the physics or the DP.
//
//   const flare = createFlareFlame(scene, tipObject);
//   flare.update(dt, camera, { windFromDeg, windMs, darkness, rendererHeight });
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

const F = CONFIG.flare;

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,220,150,1)');
  r.addColorStop(0.25, 'rgba(255,150,60,0.55)');
  r.addColorStop(0.6, 'rgba(255,90,20,0.15)');
  r.addColorStop(1, 'rgba(255,60,10,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// One pool of puffs drawn as round, soft points. Size is in metres.
function makePool(count, blending, isSmoke) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3).fill(0);
  for (let i = 0; i < count; i++) pos[i * 3 + 1] = -9999;          // parked out of sight
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(count), 1));
  geo.setAttribute('aColour', new THREE.BufferAttribute(new Float32Array(count * 4), 4));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: count }, () => Math.random()), 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute vec4 aColour; attribute float aSeed;
      uniform float uScale;
      varying vec4 vColour; varying float vSeed;
      void main() {
        vColour = aColour; vSeed = aSeed;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uScale / max(0.5, -mv.z);   // metres -> pixels, smaller far away
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec4 vColour; varying float vSeed;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        // wobbly edge so the puffs do not look like perfect discs
        float a = atan(p.y, p.x);
        float wob = 0.12 * sin(a * 3.0 + vSeed * 40.0 + uTime * 6.0) + 0.08 * sin(a * 5.0 - vSeed * 23.0);
        float d = length(p) * (1.0 + wob);
        float soft = 1.0 - smoothstep(${isSmoke ? '0.2, 1.0' : '0.05, 1.0'}, d);
        if (soft <= 0.0) discard;
        gl_FragColor = vec4(vColour.rgb, vColour.a * soft);
      }`,
    transparent: true, depthWrite: false, blending, toneMapped: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return {
    pts, count, pos, size: geo.attributes.aSize.array, col: geo.attributes.aColour.array,
    vel: new Float32Array(count * 3), age: new Float32Array(count).fill(1), life: new Float32Array(count).fill(1),
    next: 0, carry: 0,
  };
}

// Colour of a flame puff at age t (0 = just out of the burner, 1 = dying)
const FLAME_STOPS = [
  [0.00, [1.00, 0.97, 0.80], 0.95],
  [0.18, [1.00, 0.80, 0.35], 0.95],
  [0.45, [1.00, 0.52, 0.12], 0.85],
  [0.75, [0.85, 0.25, 0.05], 0.55],
  [1.00, [0.35, 0.08, 0.02], 0.00],
];
function flameColour(t, out) {
  let i = 0;
  while (i < FLAME_STOPS.length - 2 && t > FLAME_STOPS[i + 1][0]) i++;
  const [t0, c0, a0] = FLAME_STOPS[i], [t1, c1, a1] = FLAME_STOPS[i + 1];
  const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  out[0] = c0[0] + (c1[0] - c0[0]) * k; out[1] = c0[1] + (c1[1] - c0[1]) * k; out[2] = c0[2] + (c1[2] - c0[2]) * k;
  out[3] = a0 + (a1 - a0) * k;
}

export function createFlareFlame(scene, tipObject) {
  const group = new THREE.Group();
  group.name = 'flareFlame';
  scene.add(group);

  const tip = new THREE.Vector3();
  tipObject.updateWorldMatrix(true, false);
  tipObject.getWorldPosition(tip);

  const fire = makePool(F.flameParticles, THREE.NormalBlending, false);
  const smoke = makePool(F.smokeParticles, THREE.NormalBlending, true);
  smoke.pts.renderOrder = 1;          // smoke behind the fire
  fire.pts.renderOrder = 2;
  group.add(smoke.pts, fire.pts);

  // glow round the burner (bright at night)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffffff, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  glow.position.copy(tip).y += F.flameHeight * 0.35;
  group.add(glow);

  let time = 0, flicker = 0, gust = 0;
  const c = [0, 0, 0, 0];

  function spawn(pool, n, setup) {
    for (let k = 0; k < n; k++) {
      const i = pool.next;
      pool.next = (pool.next + 1) % pool.count;
      setup(i);
    }
  }

  function update(dt, camera, { windFromDeg = 0, windMs = 5, darkness = 0, rendererHeight = 800, gain = 1 } = {}) {
    dt = Math.min(dt, 0.05);
    time += dt;
    // wind blowing TOWARDS: world x = East, z = -North
    const to = (windFromDeg + 180) * Math.PI / 180;
    const wx = Math.sin(to) * windMs, wz = -Math.cos(to) * windMs;

    // flicker: slow surging of the gas flow plus fast turbulence
    gust += (Math.random() - 0.5) * dt * 3;
    gust *= Math.exp(-dt * 0.8);
    flicker = 0.8 + 0.12 * Math.sin(time * 2.1) + 0.08 * Math.sin(time * 7.3 + 1.3) + 0.6 * gust + 0.06 * (Math.random() - 0.5);

    // pixels per metre at 1 m distance
    const scale = rendererHeight * 0.5 / Math.tan((camera.fov * Math.PI / 180) / 2);
    fire.pts.material.uniforms.uScale.value = scale;
    smoke.pts.material.uniforms.uScale.value = scale;
    fire.pts.material.uniforms.uTime.value = time;
    smoke.pts.material.uniforms.uTime.value = time;

    // --- emit new flame puffs at the burner ---
    fire.carry += F.flameRate * flicker * dt;
    const nFire = Math.floor(fire.carry); fire.carry -= nFire;
    spawn(fire, nFire, (i) => {
      const r = Math.random() * F.burnerRadius, a = Math.random() * Math.PI * 2;
      fire.pos[i * 3] = tip.x + Math.cos(a) * r;
      fire.pos[i * 3 + 1] = tip.y + Math.random() * 0.4;
      fire.pos[i * 3 + 2] = tip.z + Math.sin(a) * r;
      const up = F.exitSpeed * (0.75 + 0.5 * Math.random()) * flicker;
      fire.vel[i * 3] = (Math.random() - 0.5) * 1.6;
      fire.vel[i * 3 + 1] = up;
      fire.vel[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
      fire.age[i] = 0;
      fire.life[i] = F.flameLife * (0.6 + 0.6 * Math.random());
    });

    // --- move flame puffs ---
    for (let i = 0; i < fire.count; i++) {
      if (fire.age[i] >= 1) continue;
      fire.age[i] += dt / fire.life[i];
      const t = fire.age[i];
      if (t >= 1) {
        fire.pos[i * 3 + 1] = -9999;
        // a dying puff high in the flame leaves a little smoke
        if (Math.random() < F.smokeChance) {
          const px = fire.pos[i * 3], pz = fire.pos[i * 3 + 2];
          spawn(smoke, 1, (j) => {
            smoke.pos[j * 3] = px; smoke.pos[j * 3 + 1] = tip.y + F.flameHeight * 0.9; smoke.pos[j * 3 + 2] = pz;
            smoke.vel[j * 3] = wx * 0.6; smoke.vel[j * 3 + 1] = 2.0; smoke.vel[j * 3 + 2] = wz * 0.6;
            smoke.age[j] = 0; smoke.life[j] = F.smokeLife * (0.7 + 0.6 * Math.random());
          });
        }
        continue;
      }
      // buoyancy, and the wind takes hold more as the puff slows down
      const k = F.windGrip * (0.3 + t) * dt;
      fire.vel[i * 3] += (wx - fire.vel[i * 3]) * k;
      fire.vel[i * 3 + 2] += (wz - fire.vel[i * 3 + 2]) * k;
      fire.vel[i * 3 + 1] += (F.buoyancy - fire.vel[i * 3 + 1] * F.drag) * dt;
      // turbulence
      fire.vel[i * 3] += (Math.random() - 0.5) * F.turbulence * dt;
      fire.vel[i * 3 + 2] += (Math.random() - 0.5) * F.turbulence * dt;
      fire.pos[i * 3] += fire.vel[i * 3] * dt;
      fire.pos[i * 3 + 1] += fire.vel[i * 3 + 1] * dt;
      fire.pos[i * 3 + 2] += fire.vel[i * 3 + 2] * dt;
      fire.size[i] = F.flameStartSize + (F.flameEndSize - F.flameStartSize) * Math.sqrt(t);
      flameColour(t, c);
      const hot = F.brightness * Math.max(0.03, Math.min(1, gain * 0.8)) * (1 - 0.75 * t);
      fire.col[i * 4] = c[0] * hot; fire.col[i * 4 + 1] = c[1] * c[1] * hot; fire.col[i * 4 + 2] = c[2] * c[2] * hot;
      fire.col[i * 4 + 3] = c[3] * (0.85 + 0.15 * flicker);
    }

    // --- move smoke ---
    const grey = Math.min(1.3, 0.5 * gain);           // light grey haze, not black soot
    for (let i = 0; i < smoke.count; i++) {
      if (smoke.age[i] >= 1) continue;
      smoke.age[i] += dt / smoke.life[i];
      const t = smoke.age[i];
      if (t >= 1) { smoke.pos[i * 3 + 1] = -9999; continue; }
      const k = 0.8 * dt;
      smoke.vel[i * 3] += (wx - smoke.vel[i * 3]) * k;
      smoke.vel[i * 3 + 2] += (wz - smoke.vel[i * 3 + 2]) * k;
      smoke.vel[i * 3 + 1] += (1.2 - smoke.vel[i * 3 + 1]) * 0.5 * dt;
      smoke.pos[i * 3] += smoke.vel[i * 3] * dt;
      smoke.pos[i * 3 + 1] += smoke.vel[i * 3 + 1] * dt;
      smoke.pos[i * 3 + 2] += smoke.vel[i * 3 + 2] * dt;
      smoke.size[i] = F.smokeStartSize + (F.smokeEndSize - F.smokeStartSize) * t;
      smoke.col[i * 4] = grey; smoke.col[i * 4 + 1] = grey; smoke.col[i * 4 + 2] = grey * 1.05;
      smoke.col[i * 4 + 3] = F.smokeOpacity * Math.sin(Math.PI * Math.min(1, t * 1.6 + 0.05)) * (1 - t);
    }

    for (const p of [fire, smoke]) {
      const a = p.pts.geometry.attributes;
      a.position.needsUpdate = true; a.aSize.needsUpdate = true; a.aColour.needsUpdate = true;
    }

    // glow: follows the wind lean a little, flickers, much stronger at night
    glow.position.set(tip.x + wx * 0.35, tip.y + F.flameHeight * 0.35, tip.z + wz * 0.35);
    const g = F.glowSize * (0.9 + 0.2 * flicker) * (1 + 0.8 * darkness);
    glow.scale.set(g, g, 1);
    glow.material.opacity = (0.25 + 0.65 * darkness) * flicker; glow.material.color.setScalar(Math.min(1, gain));
  }

  return { group, update };
}
