// =============================================================
// interaction.js — what the ship does to the water.
//
// A picture of the 240 m of sea around the ship, seen from above:
//   red   = white foam lying on the surface
//   green = churned water full of tiny bubbles (pale green, no ripples)
// Every frame the old picture drifts with the current and fades a
// little, and new foam is painted in: propeller wash behind every
// running thruster, and the line where waves slap the hull.
// That is why the wash trails away down-current, as it does at sea.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

const MAX = 700;

export function createInteraction(renderer, foamTex, outline) {
  const L = CONFIG.seaLook, SIZE = L.interactionSize, PX = L.interactionPixels;
  const mk = () => { const t = new THREE.WebGLRenderTarget(PX, PX, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); return t; };
  const rt = [mk(), mk()]; let cur = 0;
  const cam = new THREE.OrthographicCamera(-SIZE / 2, SIZE / 2, SIZE / 2, -SIZE / 2, -10, 10);
  // look straight down: picture x = East, picture y = South (world z)
  cam.up.set(0, 0, 1); cam.position.set(0, 1, 0); cam.lookAt(0, 0, 0);
  const uniforms = { uWash: { value: rt[0].texture }, uWashCentre: { value: new THREE.Vector2() }, uWashSize: { value: SIZE } };

  // fade + drift
  const fadeMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    uniforms: { t: { value: null }, uShift: { value: new THREE.Vector2() }, uDt: { value: 0 }, uFoam: { value: foamTex } },
    vertexShader: 'precision highp float; in vec3 position; in vec2 uv; out vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 uShift; uniform float uDt;
      void main() { vec2 p = v + uShift; vec2 e = vec2(1.0 / ${PX}.0, 0.0);
        vec4 c = texture(t, p);
        vec4 b = (texture(t, p + e) + texture(t, p - e) + texture(t, p + e.yx) + texture(t, p - e.yx)) * 0.25;
        c = mix(c, b, 0.10);                                           // slow spreading
        if (any(lessThan(p, vec2(0.004))) || any(greaterThan(p, vec2(0.996)))) c = vec4(0.0);
        c.r *= exp(-uDt * 0.16); c.g *= exp(-uDt * 0.055); c.r = max(0.0, c.r - uDt * 0.006); c.g = max(0.0, c.g - uDt * 0.004);
        o = min(c, vec4(1.6)); }`,
  });
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fadeMat); quad.frustumCulled = false; quadScene.add(quad);

  // puffs of churned water
  const pos = new Float32Array(MAX * 3), dat = new Float32Array(MAX * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aData', new THREE.BufferAttribute(dat, 4).setUsage(THREE.DynamicDrawUsage));     // size m, foam, bubbles, turn
  const puffMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    uniforms: { uFoam: { value: foamTex }, uPx: { value: PX / SIZE } },
    vertexShader: 'attribute vec4 aData; varying vec4 vD; uniform float uPx; void main() { vD = aData; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_PointSize = aData.x * uPx; }',
    fragmentShader: `varying vec4 vD; uniform sampler2D uFoam;
      void main() { vec2 p = gl_PointCoord - 0.5; float r = length(p) * 2.0; if (r > 1.0) discard;
        float a = vD.w; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
        vec4 f = texture2D(uFoam, q * 0.35 + a * 0.37);
        float s = (1.0 - r * r); s *= s * (0.35 + 1.3 * f.b * f.r);
        gl_FragColor = vec4(vD.y * s, vD.z * (1.0 - r * r), 0.0, 1.0); }`,
  });
  const puffScene = new THREE.Scene();
  const puffs = new THREE.Points(geo, puffMat); puffs.frustumCulled = false; puffScene.add(puffs);
  const list = Array.from({ length: MAX }, () => ({ life: 0 }));
  let head = 0;
  function puff(o) { Object.assign(list[head], o); list[head].age = 0; list[head].turn = Math.random() * 6.28; head = (head + 1) % MAX; }

  // foam along the hull: a ribbon that follows the waterline
  const nO = outline.length, hp = new Float32Array(nO * 2 * 3), foamAt = new Float32Array(nO * 2 * 2), idx = [];
  for (let i = 0; i < nO; i++) { const a = i * 2, b = ((i + 1) % nO) * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); foamAt[i * 4 + 1] = 0; foamAt[i * 4 + 3] = 1; }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(hp, 3).setUsage(THREE.DynamicDrawUsage));
  hg.setAttribute('aS', new THREE.BufferAttribute(foamAt, 2).setUsage(THREE.DynamicDrawUsage)); hg.setIndex(idx);
  const ribbon = new THREE.Mesh(hg, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    uniforms: { uFoam: { value: foamTex }, uJit: { value: 0 } },
    vertexShader: 'attribute vec2 aS; varying vec2 vS; varying vec3 vP; void main() { vS = aS; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vS; varying vec3 vP; uniform sampler2D uFoam; uniform float uJit; void main() { float f = texture2D(uFoam, vP.xz / 9.0 + uJit).b; float e = 1.0 - vS.y; float a = vS.x * e * e * smoothstep(0.25, 0.9, f); gl_FragColor = vec4(a, a * 0.5, 0.0, 1.0); }',
  }));
  ribbon.frustumCulled = false; puffScene.add(ribbon);

  const centre = new THREE.Vector2(), last = new THREE.Vector2(NaN, 0), v = new THREE.Vector3();
  const acc = {};
  const prevEl = new Float32Array(nO).fill(NaN);
  const texel = SIZE / PX;

  // emitters: [{ key, type, pos, dir, strength }], pose = vessel mesh matrix, water = current m/s {x, z}, elevation(x, z)
  let lastT = 0;
  function update(dt, emitters, mesh, water, elevation, hs, time) {
    const passed = Math.max(dt, time - lastT); lastT = time;
    if (dt <= 0) return;
    centre.set(Math.round(mesh.position.x / texel) * texel, Math.round(mesh.position.z / texel) * texel);
    if (Number.isNaN(last.x)) last.copy(centre);
    fadeMat.uniforms.uShift.value.set((centre.x - last.x - water.x * dt) / SIZE, (centre.y - last.y - water.z * dt) / SIZE);
    last.copy(centre);

    for (const e of emitters) {
      if (e.strength < 0.12) continue;
      const jet = e.type === 'azimuth';
      acc[e.key] = (acc[e.key] || 0) + dt * (jet ? 26 : 13) * e.strength;
      while (acc[e.key] > 1) {
        acc[e.key] -= 1;
        const sp = (jet ? 5.2 : 3.4) * (0.35 + 0.65 * e.strength), a = (Math.random() - 0.5) * (jet ? 0.5 : 0.7), c = Math.cos(a), s = Math.sin(a);
        const hx = Math.hypot(e.dir.x, e.dir.z) || 1, dx = e.dir.x / hx, dz = e.dir.z / hx;
        puff({ x: e.pos.x + dx * 2.5 + (Math.random() - 0.5) * 2, z: e.pos.z + dz * 2.5 + (Math.random() - 0.5) * 2,
          vx: (dx * c - dz * s) * sp + water.x, vz: (dx * s + dz * c) * sp + water.z,
          life: 5 + Math.random() * 4, s0: jet ? 3.2 : 2.0, s1: jet ? 11 : 6.5, k: e.strength * e.strength * (jet ? 1 : 0.8), rise: jet ? 0.9 : 0.35 });
      }
    }
    let n = 0;
    for (const p of list) {
      if (!(p.life > 0)) continue;
      p.age += dt; if (p.age > p.life) { p.life = 0; continue; }
      const drag = Math.exp(-dt * 0.42), f = p.age / p.life;
      p.vx = water.x + (p.vx - water.x) * drag; p.vz = water.z + (p.vz - water.z) * drag;
      p.x += p.vx * dt; p.z += p.vz * dt;
      const show = Math.min(1, Math.max(0, (p.age - p.rise * 0.6) / 0.6)) * (1 - f);            // bubbles need a moment to reach the surface
      pos[n * 3] = p.x; pos[n * 3 + 1] = 0; pos[n * 3 + 2] = p.z;
      dat[n * 4] = p.s0 + (p.s1 - p.s0) * Math.sqrt(f); dat[n * 4 + 1] = show * p.k * dt * 1.15; dat[n * 4 + 2] = show * p.k * dt * 0.5; dat[n * 4 + 3] = p.turn;
      n++;
    }
    geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = true; geo.attributes.aData.needsUpdate = true;

    // hull ribbon: strong where the sea is rising up the side fast
    for (let i = 0; i < nO; i++) {
      const o = outline[i];
      v.set(o.x, 0, o.z).applyMatrix4(mesh.matrixWorld);
      const el = elevation(v.x, v.z) - v.y, rate = Number.isNaN(prevEl[i]) ? 0 : (el - prevEl[i]) / passed; prevEl[i] = el;
      const hit = Math.min(1, Math.max(0, Math.abs(rate) * 0.55 - 0.12)) * Math.min(1, hs / 2) + 0.05;
      const w = 0.9 + 1.5 * hit;
      for (let k = 0; k < 2; k++) {
        const q = (i * 2 + k) * 3, off = k === 0 ? -0.4 : w;
        v.set(o.x + o.nx * off, 0, o.z + o.nz * off).applyMatrix4(mesh.matrixWorld);
        hp[q] = v.x; hp[q + 1] = 0; hp[q + 2] = v.z; foamAt[(i * 2 + k) * 2] = hit * dt * 2.4;
      }
    }
    hg.attributes.position.needsUpdate = true; hg.attributes.aS.needsUpdate = true;
    ribbon.material.uniforms.uJit.value = Math.random();

    cam.position.set(centre.x, 1, centre.y); cam.updateMatrixWorld();
    const old = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false;
    const next = 1 - cur;
    fadeMat.uniforms.t.value = rt[cur].texture; fadeMat.uniforms.uDt.value = dt;
    renderer.setRenderTarget(rt[next]); renderer.render(quadScene, quadCam); renderer.render(puffScene, cam);
    renderer.setRenderTarget(old); renderer.autoClear = ac;
    cur = next; uniforms.uWash.value = rt[cur].texture; uniforms.uWashCentre.value.copy(centre);
  }
  return { uniforms, update };
}
