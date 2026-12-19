// =============================================================
// sea.js — the sea surface (Three.js Water addon + real waves, Level 7).
// Water = a mirror that reflects the sky and objects, with a ripple
// "normal map" scrolling over it to make it look alive.
//
// Level 7 adds wave HEIGHT. The sea mesh is a grid that is fine near
// the ship (4 m squares) and coarse far away, and it moves with the ship.
// Inside the water shader every corner of the grid is lifted by the same
// sum of wave trains that environment.js uses for the ship's motion:
//     height = sum of  a x cos(k (d . position) - w t + phase)
// The wave slope also tilts the lighting, and wave crests get white foam
// when the sea is rough.
// =============================================================

import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { CONFIG } from '../config.js';

const MAX_WAVES = 8;

// Grid lines: every 4 m out to 500 m, then each gap 12 % bigger out to the edge
function gridLines(half) {
  const pos = [0];
  let x = 0, step = 4;
  while (x < half) {
    if (x >= 500) step *= 1.12;
    x = Math.min(half, x + step);
    pos.push(x);
  }
  return [...pos.slice(1).reverse().map((v) => -v), ...pos];
}

function seaGeometry(size) {
  const lines = gridLines(size / 2);
  const n = lines.length;
  const position = new Float32Array(n * n * 3);
  const uv = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    position[k * 3] = lines[i]; position[k * 3 + 1] = lines[j]; position[k * 3 + 2] = 0;
    uv[k * 2] = i / (n - 1); uv[k * 2 + 1] = j / (n - 1);
  }
  const index = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * n * 3).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export function createSea(scene) {
  const c = CONFIG.sea;

  const water = new Water(seaGeometry(c.size), {
    textureWidth: c.reflectionTextureSize,
    textureHeight: c.reflectionTextureSize,
    waterNormals: makeRippleNormalMap(c.normalMapSize, c.normalMapWaves),
    sunDirection: new THREE.Vector3(0, 1, 0),
    sunColor: c.sunColour,
    waterColor: c.waterColour,
    distortionScale: c.distortionScale,
    fog: true,          // let the distant sea fade into the fog
  });

  water.rotation.x = -Math.PI / 2;            // plane lies flat (it is built standing up)
  water.position.y = CONFIG.environment.seaLevel;
  water.material.uniforms.size.value = c.rippleScale;
  water.frustumCulled = false;                // the waves lift it above its flat bounding box
  scene.add(water);

  // ---------- Wave uniforms, shared with the shader ----------
  const U = {
    uWaveA: { value: new Float32Array(MAX_WAVES) },          // amplitude, m
    uWaveK: { value: new Float32Array(MAX_WAVES) },          // wave number, rad/m
    uWaveW: { value: new Float32Array(MAX_WAVES) },          // frequency, rad/s
    uWaveP: { value: new Float32Array(MAX_WAVES) },          // phase, rad
    uWaveD: { value: Array.from({ length: MAX_WAVES }, () => new THREE.Vector2()) }, // travel direction (x, z)
    uWaveT: { value: 0 },                                    // s, simulation time
    uWaveCentre: { value: new THREE.Vector2() },             // world x, z of the ship
    uWaveFade: { value: CONFIG.waves.fadeRadius },           // m
    uWaveAmp: { value: 0.001 },                              // m, standard deviation of the sea height (Hs / 4), for foam
    uFoam: { value: 0 },                                     // 0..1, whitecaps
    uFoamLight: { value: 1 },                                // brightness of the foam: 1 by day, dim at night, bright in a lightning flash
  };
  Object.assign(water.material.uniforms, U);

  const waveFn = /* glsl */`
    uniform float uWaveA[${MAX_WAVES}];
    uniform float uWaveK[${MAX_WAVES}];
    uniform float uWaveW[${MAX_WAVES}];
    uniform float uWaveP[${MAX_WAVES}];
    uniform vec2  uWaveD[${MAX_WAVES}];
    uniform float uWaveT;
    uniform vec2  uWaveCentre;
    uniform float uWaveFade;
    // height and slope of the sea at world point p (x, z)
    vec3 seaWaves(vec2 p) {
      float h = 0.0; vec2 grad = vec2(0.0);
      for (int i = 0; i < ${MAX_WAVES}; i++) {
        float ph = uWaveK[i] * dot(uWaveD[i], p) - uWaveW[i] * uWaveT + uWaveP[i];
        h += uWaveA[i] * cos(ph);
        grad -= uWaveA[i] * uWaveK[i] * uWaveD[i] * sin(ph);
      }
      float fade = 1.0 - smoothstep(uWaveFade * 0.6, uWaveFade, distance(p, uWaveCentre));
      return vec3(h, grad) * fade;
    }`;

  water.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('varying vec4 worldPosition;', `varying vec4 worldPosition;\nvarying vec3 vWave;\n${waveFn}`)
      .replace('mirrorCoord = modelMatrix * vec4( position, 1.0 );',
        'vec4 wp = modelMatrix * vec4( position, 1.0 ); vWave = seaWaves( wp.xz ); wp.y += vWave.x; mirrorCoord = wp;')
      .replace('vec4 mvPosition =  modelViewMatrix * vec4( position, 1.0 );', 'vec4 mvPosition = viewMatrix * wp;');
    shader.fragmentShader = shader.fragmentShader
      .replace('varying vec4 worldPosition;', 'varying vec4 worldPosition;\nvarying vec3 vWave;\nuniform float uWaveAmp;\nuniform float uFoam;\nuniform float uFoamLight;')
      .replace('vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );',
        `vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );
					surfaceNormal = normalize( surfaceNormal * 0.7 + vec3( -vWave.y, 0.0, -vWave.z ) * 2.5 + vec3( 0.0, 0.3, 0.0 ) );   // wave slope tilts the light`)
      .replace('gl_FragColor = vec4( outgoingLight, alpha );',
        `float crest = smoothstep( 0.9, 2.2, vWave.x / uWaveAmp );                         // top of the higher waves
					float steep = smoothstep( 0.08, 0.2, length( vWave.yz ) );                       // steep wave faces break
					float streaks = smoothstep( -0.3, 0.6, noise.x + noise.z );                      // break the foam into patches
					float foam = uFoam * max( crest, steep * 0.6 ) * streaks;
					outgoingLight *= 1.0 - 0.3 * uFoam;                                              // heavy weather: darker, greyer sea
					outgoingLight = mix( outgoingLight, vec3( 0.86, 0.9, 0.92 ) * uFoamLight, clamp( foam, 0.0, 0.92 ) );
					gl_FragColor = vec4( outgoingLight, alpha );`);
    if (!shader.vertexShader.includes('seaWaves( wp.xz )')) console.warn('sea.js: wave code could not be added to the Water shader');
  };

  // Called by the sky whenever the sun moves
  function setSunDirection(dir) {
    water.material.uniforms.sunDirection.value.copy(dir).normalize();
  }

  // Sea state: more ripple distortion, greyer water and whitecaps as the waves grow
  const calmColour = new THREE.Color(c.waterColour);
  const stormColour = new THREE.Color(0x1b3238);
  let lastHs = -1;
  let darkness = 0;        // Level 12: 0 = day, 1 = night (atmosphere.js darkens the water)
  function setSeaState(Hs) {
    if (Math.abs(Hs - lastHs) < 0.01) return;
    lastHs = Hs;
    const k = Math.min(1, Hs / 6);
    water.material.uniforms.distortionScale.value = c.distortionScale + 4 * k;
    water.material.uniforms.waterColor.value.copy(calmColour).lerp(stormColour, k).multiplyScalar(1 - 0.85 * darkness);
    U.uFoam.value = Math.max(0, Math.min(1, (Hs - 1.8) / 4));          // whitecaps start at about 2 m, full in a storm
  }

  // Called every frame: wave trains from environment.js, ship world position (x, z), sim time
  function update(dt, waveTrains, centreX, centreZ, simTime, Hs) {
    water.material.uniforms.time.value += dt * c.rippleSpeed;
    for (let i = 0; i < MAX_WAVES; i++) {
      const w = waveTrains[i];
      U.uWaveA.value[i] = w ? w.a : 0;
      U.uWaveK.value[i] = w ? w.k : 0;
      U.uWaveW.value[i] = w ? w.w : 0;
      U.uWaveP.value[i] = w ? w.phase : 0;
      U.uWaveD.value[i].set(w ? w.dx : 1, w ? w.dz : 0);
    }
    U.uWaveAmp.value = Math.max(0.001, Hs / 4);
    U.uWaveT.value = simTime;
    U.uWaveCentre.value.set(centreX, centreZ);
    // Keep the fine part of the grid under the ship (snap to the 4 m grid so the waves do not "swim")
    water.position.x = Math.round(centreX / 4) * 4;
    water.position.z = Math.round(centreZ / 4) * 4;
    setSeaState(Hs);
  }

  // Foam is white paint-like colour, so it must be dimmed by hand at night (otherwise it glows)
  const foamBase = () => 1 - 0.92 * darkness;
  function setDarkness(d) { darkness = d; lastHs = -1; U.uFoamLight.value = foamBase(); }   // forces the colour to be recomputed
  function setFlash(f) { U.uFoamLight.value = foamBase() + 0.9 * f; }   // lightning lights up the foam

  return { water, setSunDirection, update, setDarkness, setFlash };
}

// -------------------------------------------------------------
// Makes the ripple texture in code instead of loading an image.
// 1. Build a height map by adding many small sine waves.
//    Each wave fits a whole number of times across the texture,
//    so the texture tiles with no visible seam.
// 2. Turn the slope of the height map into a normal (which way the surface faces).
// 3. Store the normal as a colour: x -> red, y -> green, up -> blue.
// -------------------------------------------------------------
function makeRippleNormalMap(size, waveCount) {
  const heights = new Float32Array(size * size);

  // Fixed random seed, so the sea looks the same every time
  let seed = 12345;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  for (let w = 0; w < waveCount; w++) {
    let kx = Math.round((rand() * 2 - 1) * 28);   // whole-number wave counts across the texture
    let ky = Math.round((rand() * 2 - 1) * 28);
    if (kx === 0 && ky === 0) kx = 1;
    const k = Math.hypot(kx, ky);
    const amp = 1 / k;                            // long waves taller, short waves smaller
    const phase = rand() * Math.PI * 2;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const a = (2 * Math.PI * (kx * x + ky * y)) / size + phase;
        heights[y * size + x] += amp * Math.sin(a);
      }
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 3;  // how steep the ripples look
  const h = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const n = new THREE.Vector3(-dx, -dy, 1).normalize();
      const i = (y * size + x) * 4;
      data[i]     = (n.x * 0.5 + 0.5) * 255;
      data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
