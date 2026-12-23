// =============================================================
// propWash.js — what the water does behind a running thruster (Level 4).
// Visual only: it does not push anything (thrust is Level 6).
//
// 1. BUBBLES under water: each running thruster sends out small bubbles
//    along its wash direction. More rpm = more bubbles, moving faster.
//    Each bubble slows down (water drag), drifts upwards, grows and fades.
//    They live in WORLD coordinates, so the ship can move away from them.
// 2. SURFACE WAKE: a white, moving foam patch on the sea behind each stern
//    azimuth. It points the way the wash goes and gets longer, wider and
//    whiter with rpm. The foam texture scrolls along the patch so it flows.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

const W = CONFIG.propWash;

// ---------- Soft round bubble shader (one draw call for every bubble) ----------
function bubbleMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { scale: { value: 400 } }]),
    vertexShader: /* glsl */`
      attribute float size;
      attribute float alpha;
      varying float vAlpha;
      uniform float scale;
      #include <fog_pars_vertex>
      void main() {
        vAlpha = alpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * scale / -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p) * 2.0;
        if (d > 1.0) discard;
        float ring = 0.6 * smoothstep(0.6, 0.9, d) * (1.0 - smoothstep(0.9, 1.0, d));   // faint bright rim
        float fill = 0.5 * (1.0 - d * d);                                               // soft milky centre
        gl_FragColor = vec4(vec3(0.92, 0.97, 1.0), vAlpha * (ring + fill));
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
}

// ---------- Foam texture (drawn once in code) ----------
export function createPropWash(scene) {
  // ---------- Bubbles ----------
  const N = W.maxBubbles;
  const pos = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const alpha = new Float32Array(N);
  const vel = new Float32Array(N * 3);
  const age = new Float32Array(N).fill(1e9);     // "dead" until used
  const life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const bubbles = new THREE.Points(geo, bubbleMaterial());
  bubbles.frustumCulled = false;
  bubbles.name = 'propWashBubbles';
  scene.add(bubbles);

  let next = 0;                                   // ring buffer: the oldest bubble is reused
  const carry = {};                               // fractions of a bubble left over between frames
  const side1 = new THREE.Vector3(), side2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function emit(e, n) {
    // Two directions across the jet, to spread bubbles over the propeller disc
    side1.crossVectors(e.dir, up);
    if (side1.lengthSq() < 1e-6) side1.set(1, 0, 0);
    side1.normalize();
    side2.crossVectors(e.dir, side1).normalize();
    const radius = e.type === 'azimuth' ? 1.0 : 0.75;
    for (let k = 0; k < n; k++) {
      const i = next; next = (next + 1) % N;
      const a = Math.random() * Math.PI * 2, r = radius * Math.sqrt(Math.random());
      const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      pos[i * 3]     = e.pos.x + side1.x * ca + side2.x * sa;
      pos[i * 3 + 1] = e.pos.y + side1.y * ca + side2.y * sa;
      pos[i * 3 + 2] = e.pos.z + side1.z * ca + side2.z * sa;
      const speed = W.jetSpeed * Math.sqrt(e.strength) * (0.6 + 0.5 * Math.random());
      const spread = 0.12 * speed;                               // the jet widens a little
      vel[i * 3]     = e.dir.x * speed + (Math.random() - 0.5) * spread;
      vel[i * 3 + 1] = e.dir.y * speed + (Math.random() - 0.5) * spread;
      vel[i * 3 + 2] = e.dir.z * speed + (Math.random() - 0.5) * spread;
      age[i] = 0;
      life[i] = W.bubbleLife * (0.6 + 0.6 * Math.random());
    }
  }

  // ---------- Every frame ----------
  // seaHeight(x, z) = wave height there (Level 7), so the wake rides on the waves
  let enabled = CONFIG.graphics.effects.propWash;   // Level 12 switch
  function update(dt, emitters, seaHeight) {
    bubbles.visible = enabled;
    if (!enabled) return;
    dt = Math.min(dt, 0.1);
    for (const e of emitters) {
      // Bubbles
      if (e.strength >= 0.01) {
        const rate = (e.type === 'azimuth' ? W.bubblesPerSecAzimuth : W.bubblesPerSecTunnel) * e.strength;
        carry[e.key] = (carry[e.key] || 0) + rate * dt;
        const n = Math.floor(carry[e.key]);
        carry[e.key] -= n;
        if (n > 0) emit(e, n);
      }
    }

    // Move every live bubble
    const drag = Math.exp(-1.4 * dt);
    const sea = CONFIG.environment.seaLevel - 0.15;   // (bubbles stop just under the calm-water level)
    for (let i = 0; i < N; i++) {
      if (age[i] > life[i]) { alpha[i] = 0; continue; }
      age[i] += dt;
      vel[i * 3] *= drag; vel[i * 3 + 2] *= drag;
      vel[i * 3 + 1] = vel[i * 3 + 1] * drag + (1 - drag) * W.riseSpeed;  // slows to the rise speed
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] = Math.min(sea, pos[i * 3 + 1] + vel[i * 3 + 1] * dt);
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const f = age[i] / life[i];
      size[i] = 0.05 + 0.16 * f;                              // m, the bubble cloud spreads out
      alpha[i] = Math.min(1, f * 10) * (1 - f) * 0.7;          // fade in, fade out
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.size.needsUpdate = true;
    geo.attributes.alpha.needsUpdate = true;
  }

  // Point size scales with the screen height so bubbles look the same size at any window size
  function resize(heightPx) {
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(CONFIG.cameras.fov / 2));
    bubbles.material.uniforms.scale.value = heightPx / (2 * tanHalf);
  }
  resize(window.innerHeight);
  window.addEventListener('resize', () => resize(window.innerHeight));

  return { update, setEnabled: (on) => { enabled = on; } };
}
