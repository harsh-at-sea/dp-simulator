// =============================================================
// spray.js — white water in the air.
//
// Where a wave runs up the hull faster than a set speed, it throws up
// drops and mist. We watch 50 points round the waterline; each knows how
// high the sea stands there now and a moment ago. In a gale the wind also
// tears mist off the breaking crests. The wind carries it all away.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { HULL_DIMS, getWaterlineHalfBeam } from '../model/ship/hullShape.js';

export function createSpray(scene, sky, foamTex) {
  const MAX = 2600, pos = new Float32Array(MAX * 3).fill(-999), dat = new Float32Array(MAX * 4);
  const vel = new Float32Array(MAX * 3), age = new Float32Array(MAX).fill(9), life = new Float32Array(MAX).fill(1), kind = new Uint8Array(MAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aD', new THREE.BufferAttribute(dat, 4).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...sky.shared, uTex: { value: foamTex }, uH: { value: 800 } },
    vertexShader: 'attribute vec4 aD; varying vec4 vD; uniform float uH; void main() { vD = aD; vec4 m = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(260.0, aD.x * uH / max(0.6, -m.z)); }',
    fragmentShader: `varying vec4 vD; uniform sampler2D uTex; uniform vec3 uAmbient, uSunLight;
      void main() { vec2 p = gl_PointCoord - 0.5; float r = length(p) * 2.0; if (r > 1.0) discard; float a = vD.z; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
        vec4 f = texture2D(uTex, q * mix(0.22, 0.10, vD.w) + a);
        float lumps = smoothstep(0.35, 0.95, f.r * 0.6 + f.b * 0.55);
        float s = pow(1.0 - r, 1.3) * mix(lumps, 0.5 + 0.5 * f.b, vD.w);
        gl_FragColor = vec4((uAmbient * 0.75 + uSunLight * 0.22) * 0.86, vD.y * s); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 6; scene.add(pts);
  let head = 0;
  function drop(x, y, z, vx, vy, vz, lf, mist) { const i = head; head = (head + 1) % MAX; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; age[i] = 0; life[i] = lf; kind[i] = mist; dat[i * 4 + 2] = Math.random() * 6.28; }

  const ring = []; for (const s of [1, -1]) for (let z = -39; z <= 40; z += 3.3) ring.push({ x: s * Math.max(0.2, getWaterlineHalfBeam(Math.max(-38.5, Math.min(40, z)))), z, s, prev: NaN, rest: 0, bow: z < -24 });
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  let on = true;

  let lastT = 0;
  function update(dt, mesh, elevation, hs, windX, windZ, camera, height, time) {
    const passed = Math.max(dt, time - lastT); lastT = time;
    dt = Math.min(dt, 0.05); mat.uniforms.uH.value = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    if (on && dt > 0 && hs > 0.9) for (const q of ring) {
      q.rest -= dt;
      v.set(q.x, 0, q.z).applyMatrix4(mesh.matrixWorld);
      const el = elevation(v.x, v.z), rel = el - v.y, rate = Number.isNaN(q.prev) ? 0 : (rel - q.prev) / passed; q.prev = rel;
      const hit = rate * (q.bow ? 1.25 : 0.8);
      if (hit < 1.15 || q.rest > 0 || rel < -1.2) continue;
      q.rest = 0.5 + Math.random() * 0.7;
      n.set(q.s, 0, q.bow ? -0.55 : 0).transformDirection(mesh.matrixWorld);
      const power = Math.min(3.2, hit - 0.6), count = Math.round(16 * power * (q.bow ? 1.7 : 1));
      for (let k = 0; k < count; k++) {
        const up = (2.2 + Math.random() * 4.2) * Math.sqrt(power), out = (0.7 + Math.random() * 2.6) * Math.sqrt(power), w = (Math.random() - 0.5) * 3.2, mist = Math.random() < 0.4 ? 1 : 0;
        drop(v.x + n.x * 0.4 - n.z * w, el + 0.2, v.z + n.z * 0.4 + n.x * w, n.x * out + (Math.random() - 0.5), up * (mist ? 0.75 : 1), n.z * out + (Math.random() - 0.5), mist ? 1.6 + Math.random() * 1.8 : 0.9 + Math.random() * 0.9, mist);
      }
    }
    // spindrift torn off the crests in a gale
    const wind = Math.hypot(windX, windZ);
    if (on && wind > 14) for (let k = 0; k < Math.min(5, (wind - 13) * 0.4); k++) {
      const a = Math.random() * 6.28, d = 12 + Math.random() * 130, x = camera.position.x + Math.cos(a) * d, z = camera.position.z + Math.sin(a) * d, el = elevation(x, z);
      if (el > hs * 0.34) drop(x, el + 0.2, z, windX * 0.45, 0.7 + Math.random(), windZ * 0.45, 0.8 + Math.random() * 0.9, 1);
    }
    for (let i = 0; i < MAX; i++) {
      if (age[i] >= life[i]) { if (dat[i * 4 + 1] !== 0) { dat[i * 4 + 1] = 0; pos[i * 3 + 1] = -999; } continue; }
      age[i] += dt; const m = kind[i], f = Math.min(1, age[i] / life[i]), drag = 1 - Math.exp(-dt * (m ? 1.9 : 0.55));
      vel[i * 3] += (windX - vel[i * 3]) * drag; vel[i * 3 + 2] += (windZ - vel[i * 3 + 2]) * drag; vel[i * 3 + 1] -= (m ? 3.0 : 9.81) * dt; if (m) vel[i * 3 + 1] *= 1 - drag * 0.6;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      dat[i * 4] = m ? 1.1 + 3.4 * f : 0.5 + 1.1 * f; dat[i * 4 + 1] = (m ? 0.16 : 0.55) * Math.min(1, f * 9) * (1 - f) * (1 + (1 - m) * 0.4); dat[i * 4 + 3] = m;
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aD.needsUpdate = true;
  }
  return { update, setEnabled: (b) => { on = b; } };
}
