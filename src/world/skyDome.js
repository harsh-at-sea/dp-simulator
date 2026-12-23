// =============================================================
// skyDome.js — sky, sun and clouds, worked out from physics.
//
// Air scatters blue light more than red (Rayleigh); haze and salt
// scatter all colours, mostly forwards (Mie). For every direction we
// step along the line of sight, add the sunlight scattered towards the
// eye, and step through a block of 3D cloud noise between 700 m and
// 2,600 m. That is slow, so the result is painted into a panorama
// picture, a few strips per frame. A finished panorama fades in over
// the old one, so the clouds drift and nobody sees the work.
//
// The SAME panorama lights the ship (environment map) and is mirrored
// in the sea, so sky, ship and water always match.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

const D = Math.PI / 180;

const ATMOS = /* glsl */`
const float PI = 3.14159265359;
const float RP = 6360e3, RA = 6420e3;
const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6);
const vec3 BO = vec3(0.65e-6, 1.88e-6, 0.085e-6);
uniform vec3 uSunDir;      // the light in the sky (sun, or the moon at night)
uniform vec3 uSunPower;
uniform float uHaze;
vec2 sph(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; if (h < 0.0) return vec2(1e9, -1e9); h = sqrt(h); return vec2(-b - h, -b + h); }
vec3 dens(float h) { return vec3(exp(-h / 8000.0), exp(-h / 1200.0) * uHaze, max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
vec3 extinct(vec3 od) { return exp(-(BR * od.x + 4.4e-6 * od.y + BO * od.z)); }
vec3 lightOD(vec3 p, vec3 l) {
  float t = sph(p, l, RA).y, ds = t / 6.0; vec3 od = vec3(0.0);
  for (int i = 0; i < 6; i++) { vec3 q = p + l * (float(i) + 0.5) * ds; od += dens(max(0.0, length(q) - RP)) * ds; }
  vec2 g = sph(p, l, RP - 200.0); if (g.x > 0.0 && g.x < 1e8) od += vec3(1e7, 1e7, 0.0) * 0.05;
  return od;
}
vec3 scatter(vec3 o, vec3 d, out vec3 trans) {
  float t = sph(o, d, RA).y; vec2 g = sph(o, d, RP); if (g.x > 0.0 && g.x < 1e8) t = min(t, g.x);
  t = min(t, 420e3);
  float mu = dot(d, uSunDir), gM = 0.78;
  float pR = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
  float pM = 3.0 / (8.0 * PI) * ((1.0 - gM * gM) * (1.0 + mu * mu)) / ((2.0 + gM * gM) * pow(1.0 + gM * gM - 2.0 * gM * mu, 1.5));
  vec3 od = vec3(0.0), sR = vec3(0.0), sM = vec3(0.0), sMulti = vec3(0.0); float t0 = 0.0;
  for (int i = 0; i < 20; i++) {
    float f = (float(i) + 1.0) / 20.0, t1 = t * f * f, ds = t1 - t0; vec3 p = o + d * (t0 + ds * 0.5); t0 = t1;
    vec3 k = dens(max(0.0, length(p) - RP)) * ds; od += k;
    vec3 a = extinct(od + lightOD(p, uSunDir)), v = extinct(od);
    sR += k.x * a; sM += k.y * a;
    // light that bounced more than once: soft, all round, still blue
    float up = clamp(dot(normalize(p), uSunDir) * 3.0 + 0.45, 0.0, 1.0);
    sMulti += v * (k.x * BR + k.y * 3e-6) * up * 0.036;
  }
  trans = extinct(od);
  return uSunPower * (sR * BR * pR + sM * 4e-6 * pM + sMulti);
}`;

const BAKE = /* glsl */`
precision highp float; precision highp sampler3D;
in vec2 vUv; out vec4 outColor;
uniform sampler3D uNoise;
uniform float uCover, uDark, uCloudType, uCirrus;
uniform vec3 uWindOff, uMoonAmb, uSeaColour;
${ATMOS}
const float C0 = 700.0;
float cTop() { return mix(1900.0, 2700.0, uCloudType); }
float remap(float x, float a, float b) { return clamp((x - a) / (b - a), 0.0, 1.0); }
float cloud(vec3 p, bool fine) {
  float dc = length(p - vec3(0.0, RP, 0.0)), lod = clamp(log2(dc / 9000.0) * 1.1, 0.0, 4.0);   // far clouds: soft picture, no speckle
  float h = (length(p) - RP - C0) / (cTop() - C0);
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = vec3(p.x, p.y - RP, p.z) + uWindOff;
  float field = textureLod(uNoise, vec3(q.xz / 31000.0, 0.31).xzy, 0.0).r * 0.65 + textureLod(uNoise, vec3(q.xz / 11500.0, 0.77).xzy, 0.0).r * 0.35;
  float cov = clamp(uCover * 1.25 - 0.28 + (field - 0.35) * 1.5 * (1.0 - uCover * 0.55), 0.0, 1.0);
  float shape = remap(h, 0.0, 0.12) * remap(1.0 - h, 0.0, mix(0.65, 0.3, uCover));
  float n = textureLod(uNoise, q / vec3(4300.0, 3300.0, 4300.0), lod).r;
  float d = remap(n * 0.85 + 0.15, 1.0 - cov * shape, 1.0);
  if (fine && d > 0.0) { float e = textureLod(uNoise, q / 820.0, lod).g; d = remap(d, e * 0.34 * (1.0 - d) * exp(-dc / 14000.0), 1.0); }
  return max(0.0, d - 0.035) * (0.45 + 0.55 * h);
}
void main() {
  float az = (vUv.x - 0.5) * 2.0 * PI, el = (vUv.y - 0.5) * PI;
  vec3 dir = vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az));        // u = 0.5 is North (-z)
  vec3 o = vec3(0.0, RP + 25.0, 0.0), tr;
  bool below = dir.y < 0.0;
  vec3 d = below ? normalize(vec3(dir.x, 0.0012, dir.z)) : normalize(vec3(dir.x, max(dir.y, 0.0012), dir.z));
  vec3 col = scatter(o, d, tr) + uMoonAmb * (0.4 + 0.6 * tr);
  col *= mix(1.0, 0.33, uDark);
  float grey = dot(col, vec3(0.25, 0.5, 0.25)); col = mix(col, vec3(0.92, 1.0, 1.08) * grey, uDark * 0.72);

  // high thin ice clouds
  float tc = sph(o, d, RP + 8000.0).y; vec3 pc = o + d * tc;
  float ci = textureLod(uNoise, vec3((pc.x + pc.z * 0.6 + uWindOff.x) / 61000.0, 0.13, (pc.z * 0.35 + uWindOff.z) / 17000.0), 0.0).g;
  ci = smoothstep(0.35, 0.85, ci) * uCirrus * exp(-tc / 90000.0);
  vec3 sunTop = uSunPower * extinct(lightOD(vec3(0.0, RP + 3000.0, 0.0), uSunDir));
  col = mix(col, sunTop * 0.045 + col * 0.7, ci * 0.55);

  // the main clouds
  float a0 = sph(o, d, RP + C0).y, a1 = sph(o, d, RP + cTop()).y;
  if (a0 < 70000.0) {
    a1 = min(a1, a0 + 14000.0);
    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    const int N = 56; float ds = (a1 - a0) / float(N), t = a0 + ds * jitter, T = 1.0; vec3 L = vec3(0.0); float dist = 0.0, wsum = 0.0;
    float mu = dot(d, uSunDir);
    float g1 = 0.8, g2 = -0.2;
    float ph = mix((1.0 - g1 * g1) / pow(1.0 + g1 * g1 - 2.0 * g1 * mu, 1.5), (1.0 - g2 * g2) / pow(1.0 + g2 * g2 - 2.0 * g2 * mu, 1.5), 0.45) / (4.0 * PI);
    vec3 amb = (scatter(o, normalize(vec3(-uSunDir.x * 0.3, 1.0, -uSunDir.z * 0.3)), tr) * 1.5 + uMoonAmb + sunTop * 0.012);
    for (int i = 0; i < N && T > 0.01; i++) {
      vec3 p = o + d * t; float c = cloud(p, true);
      if (c > 0.002) {
        float ls = 0.0, st = 60.0; vec3 q = p;
        for (int j = 0; j < 5; j++) { q += uSunDir * st; ls += cloud(q, j < 2) * st; st *= 1.75; }
        float ext = mix(0.028, 0.05, uDark);
        float od = ls * ext;
        // light that goes straight through + light that bounces inside (keeps thick clouds from going black)
        vec3 lit = sunTop * (ph * exp(-od) + 0.045 * exp(-od * 0.22) + 0.018 * exp(-od * 0.06)) * (1.0 - 0.75 * exp(-c * 26.0) * (0.5 - 0.5 * mu));
        float h = (length(p) - RP - C0) / (cTop() - C0);
        vec3 S = lit * mix(1.0, 0.18, uDark) * 3.1 + amb * mix(0.35, 1.0, h) * mix(1.0, 0.42, uDark);
        float x = exp(-c * ext * ds); L += T * (1.0 - x) * S; dist += T * (1.0 - x) * t; wsum += T * (1.0 - x); T *= x;
      }
      t += ds;
    }
    dist = wsum > 0.0 ? dist / wsum : 0.0;
    float vis = exp(-dist / mix(38000.0, 12000.0, uDark));                   // far clouds sink into the haze
    col = mix(col, col * T + L, vis);
  }
  if (below) col = mix(col, uSeaColour * (0.3 + dot(col, vec3(0.33))), smoothstep(0.0, 0.09, -dir.y));   // the sea, seen by the ship's underside
  outColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

const SHOW = /* glsl */`
uniform sampler2D uSkyA, uSkyB; uniform float uSkyMix, uDark, uNight, uTime;
uniform vec3 uSunDir, uDisc; uniform float uCover;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  vec2 uv = vec2(atan(d.x, -d.z) / 6.28318530718 + 0.5, asin(clamp(max(d.y, 0.0005), -1.0, 1.0)) / 3.14159265359 + 0.5);
  vec3 c = mix(textureLod(uSkyA, uv, 0.0).rgb, textureLod(uSkyB, uv, 0.0).rgb, uSkyMix);
  float mu = dot(d, uSunDir);
  float lum = dot(c, vec3(0.33));
  float veil = clamp(1.0 - uCover * 1.15, 0.0, 1.0);
  c += uDisc * smoothstep(0.99996, 0.999985, mu) * veil * step(0.0, d.y);
  if (uNight > 0.01) {                                   // stars, only where the sky is dark
    vec3 g = floor(d * 210.0); float h = hash(g); vec3 f = fract(d * 210.0) - 0.5;
    c += vec3(0.8, 0.9, 1.0) * step(0.9965, h) * smoothstep(0.32, 0.0, length(f)) * uNight * veil * 0.02 * smoothstep(0.02, 0.25, d.y);
  }
  gl_FragColor = vec4(c, 0.0);                           // alpha 0 = no ambient occlusion here (render/post.js)
}`;

export function createSkyDome(scene, renderer) {
  const K = CONFIG.skyLook;
  const W = K.panoramaWidth, H = W / 2;
  const target = () => {
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.wrapS = THREE.RepeatWrapping;
    rt.texture.mapping = THREE.EquirectangularReflectionMapping;
    return rt;
  };
  const rts = [target(), target(), target()];
  let A = 0, B = 1, C = 2;                                      // shown (old), shown (new), being painted
  const noise = new THREE.Data3DTexture(new Uint8Array([128, 128]), 1, 1, 1);
  noise.format = THREE.RGFormat; noise.needsUpdate = true;
  const u = {
    uNoise: { value: noise }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunPower: { value: new THREE.Vector3() }, uHaze: { value: 1 },
    uCover: { value: 0.4 }, uDark: { value: 0 }, uCloudType: { value: 0.3 }, uCirrus: { value: 0.6 },
    uWindOff: { value: new THREE.Vector3() }, uMoonAmb: { value: new THREE.Vector3() }, uSeaColour: { value: new THREE.Vector3(0.05, 0.1, 0.13) },
  };
  const bakeMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'precision highp float; in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: BAKE,
  });
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat); quad.frustumCulled = false; sc.add(quad);

  // what the whole world shares: sky pictures and sun, used by the sea shader too
  const shared = {
    uSkyA: { value: rts[A].texture }, uSkyB: { value: rts[B].texture }, uSkyMix: { value: 1 },
    uSunDir: u.uSunDir, uSunLight: { value: new THREE.Vector3() }, uAmbient: { value: new THREE.Vector3(0.3, 0.35, 0.4) },
    uDark: u.uDark, uCover: u.uCover,
  };
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { ...shared, uDisc: { value: new THREE.Vector3() }, uNight: { value: 0 }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: SHOW,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), domeMat);
  dome.frustumCulled = false; dome.renderOrder = -1000; dome.name = 'sky';
  dome.onBeforeRender = (r, s, c) => { dome.position.copy(c.position); };
  scene.add(dome);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  const probe = new THREE.WebGLRenderTarget(4, 2, { type: THREE.FloatType, depthBuffer: false });
  const probeMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, uniforms: { t: { value: null } },
    vertexShader: 'precision highp float; in vec3 position; in vec2 uv; out vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    // top row = average of the upper sky; bottom row = the horizon in 4 directions
    fragmentShader: 'precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; void main() { o = v.y > 0.5 ? textureLod(t, vec2(v.x, 0.72), 7.0) : textureLod(t, vec2(v.x, 0.508), 4.0); }' });
  const probeData = new Float32Array(4 * 2 * 4);

  const sunLight = new THREE.DirectionalLight(0xffffff, 1);
  sunLight.castShadow = true;
  scene.add(sunLight, sunLight.target);
  const horizon = new THREE.Color(0.6, 0.7, 0.8);

  // ---------- Sun through the air: colour of the direct light ----------
  function sunColour(elevDeg, haze) {
    const e = Math.max(elevDeg, -1), m = 1 / (Math.sin(e * D) + 0.50572 * Math.pow(e + 6.07995, -1.6364));      // air mass (Kasten & Young)
    const od = [5.8e-6 * 8000 + 0.65e-6 * 15000, 13.5e-6 * 8000 + 1.88e-6 * 15000, 33.1e-6 * 8000 + 0.085e-6 * 15000].map((x) => x + 4.4e-6 * 1200 * haze);
    return od.map((x) => Math.exp(-x * m));
  }

  const state = { time: 'Day', elev: 30, az: 200, cover: 0.4, dark: 0, type: 0.3, cirrus: 0.6, haze: 1, night: 0 };
  const goal = { ...state };
  let row = 0, fade = 1, first = 0, dirty = true;
  const STRIPS = K.strips;

  function setTime(name) {
    const t = K.times[name] || K.times.Day;
    Object.assign(goal, { elev: t.elev, az: t.az, night: t.night }); goal.time = name; state.time = name;
    Object.assign(state, { elev: goal.elev, az: goal.az, night: goal.night });
    dirty = true; row = 0;
  }
  // Clouds follow the weather: 0 = fine day, 1 = North Sea storm
  function setWeather(hs, windKn) {
    const x = Math.min(1, Math.max(hs / 6, (windKn - 5) / 45));
    const p = K.weather, lerpAt = (a) => { const i = Math.min(p.length - 2, p.findIndex((q, n) => x <= p[n + 1]?.x)); const q = p[i], r = p[i + 1], f = (x - q.x) / (r.x - q.x); return q[a] + (r[a] - q[a]) * f; };
    for (const a of ['cover', 'dark', 'type', 'cirrus', 'haze']) goal[a] = lerpAt(a);
  }

  function applyLight() {
    const isNight = state.night > 0.5;
    const e = isNight ? K.moon.elev : state.elev, a = (isNight ? K.moon.az : state.az) * D;
    u.uSunDir.value.set(Math.cos(e * D) * Math.sin(a), Math.sin(e * D), -Math.cos(e * D) * Math.cos(a)).normalize();
    const P = isNight ? K.moonPower : K.sunPower, c = sunColour(e, state.haze);
    u.uSunPower.value.set(P, P, P); u.uHaze.value = state.haze;
    u.uCover.value = state.cover; u.uDark.value = state.dark; u.uCloudType.value = state.type; u.uCirrus.value = state.cirrus;
    u.uMoonAmb.value.set(0.0022, 0.0032, 0.006).multiplyScalar(isNight ? 1 : 0);
    const block = Math.max(0.03, 1 - Math.pow(state.cover, 1.6) * 1.05);                    // clouds in front of the sun
    const I = P * K.sunOnSurface * block * (1 - 0.6 * state.dark);
    shared.uSunLight.value.set(c[0] * I, c[1] * I, c[2] * I);
    sunLight.color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace); sunLight.intensity = I;
    domeMat.uniforms.uDisc.value.set(c[0], c[1], c[2]).multiplyScalar(isNight ? 0.9 : P * 9);
    domeMat.uniforms.uNight.value = state.night;
  }

  function finishBake() {
    // rotate: B (new) becomes A (old), C (just painted) becomes B
    [A, B, C] = [B, C, A];
    shared.uSkyA.value = rts[A].texture; shared.uSkyB.value = rts[B].texture; fade = 0; shared.uSkyMix.value = 0;
    const next = pmrem.fromEquirectangular(rts[B].texture);
    scene.environment = next.texture; envRT?.dispose(); envRT = next;
    quad.material = probeMat; probeMat.uniforms.t.value = rts[B].texture;
    renderer.setRenderTarget(probe); renderer.render(sc, cam);
    renderer.readRenderTargetPixels(probe, 0, 0, 4, 2, probeData);
    renderer.setRenderTarget(null);
    let r = 0, g = 0, b = 0; for (let i = 0; i < 4; i++) { r += probeData[i * 4]; g += probeData[i * 4 + 1]; b += probeData[i * 4 + 2]; }
    horizon.setRGB(r / 4, g / 4, b / 4, THREE.LinearSRGBColorSpace);
    r = g = b = 0; for (let i = 4; i < 8; i++) { r += probeData[i * 4]; g += probeData[i * 4 + 1]; b += probeData[i * 4 + 2]; }
    shared.uAmbient.value.set(r, g, b).multiplyScalar(1 / 4);                          // sky light on a flat surface
    first++;
  }

  function strip(n) {
    quad.material = bakeMat;
    const rt = rts[C];
    for (let i = 0; i < n && row < STRIPS; i++, row++) {
      const y0 = Math.floor((row * H) / STRIPS), y1 = Math.floor(((row + 1) * H) / STRIPS);
      rt.scissorTest = true; rt.scissor.set(0, y0, W, y1 - y0); rt.viewport.set(0, 0, W, H);
      const last = row === STRIPS - 1;
      rt.texture.generateMipmaps = last;
      const ac = renderer.autoClear; renderer.autoClear = false;
      renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.autoClear = ac;
    }
    renderer.setRenderTarget(null);
    if (row >= STRIPS) { row = 0; finishBake(); }
  }

  let clock = 0, wait = 0;
  function update(dt, windFromDeg, windMs) {
    clock += dt; domeMat.uniforms.uTime.value = clock;
    const k = 1 - Math.exp(-dt / K.weatherChangeSeconds);
    for (const a of ['cover', 'dark', 'type', 'cirrus', 'haze']) state[a] += (goal[a] - state[a]) * k;
    const to = (windFromDeg + 180) * D, v = (windMs * 1.6 + 5) * dt;                         // clouds run faster than the wind at sea level
    u.uWindOff.value.x -= Math.sin(to) * v; u.uWindOff.value.z += Math.cos(to) * v;
    const fading = fade < 1;
    if (fading) { fade = Math.min(1, fade + dt / (dirty ? 0.4 : K.fadeSeconds)); shared.uSkyMix.value = fade * fade * (3 - 2 * fade); }
    if (first < 2 || dirty) {                                                                   // starting up or a sudden change: paint it all now
      applyLight(); row = 0; strip(STRIPS); fade = 1; shared.uSkyMix.value = 1; dirty = false; return;
    }
    if (row === 0) { if (fading) return; wait += dt; if (wait < K.restSeconds) return; wait = 0; applyLight(); }
    strip(1);
  }

  const ready = fetch(new URL('../../assets/cloud128.bin', import.meta.url)).then((r) => r.arrayBuffer()).then((buf) => {
    const t = new THREE.Data3DTexture(new Uint8Array(buf), 128, 128, 128);
    t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
    u.uNoise.value = t; dirty = true;
  });
  return { update, setTime, setWeather, shared, sunLight, horizon, state, goal, ready, jump: () => { for (const a of ['cover', 'dark', 'type', 'cirrus', 'haze']) state[a] = goal[a]; dirty = true; }, night: () => state.night, dark: () => state.dark };
}
