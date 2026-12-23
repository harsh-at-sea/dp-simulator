// =============================================================
// oceanFFT.js — adds up about 130,000 waves, 60 times a second,
// on the graphics card.
//
// Adding waves one by one would be far too slow. The Fast Fourier
// Transform (FFT) adds a whole grid of 256 x 256 waves in 16 quick
// passes. This is the method used in film and ship-simulator water
// (J. Tessendorf, "Simulating Ocean Water", 2001).
//
// For each of the 3 water patches this makes, every frame:
//   displacement : how far each point of water moves (x, up, z)
//   slopes       : how steep it is (for light and reflections)
//   foam         : where the crests fold over = white water. Foam is
//                  remembered from frame to frame and fades slowly.
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { buildSpectrum, omegaOf } from '../sim/seaState.js';

const VERT = /* glsl */`
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Step 1: the spectrum at time t. Two real fields are packed in one complex number to save work.
const SPECTRUM = /* glsl */`
precision highp float; precision highp sampler2D;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
uniform sampler2D uA, uB;            // h0 before and after a weather change
uniform float uMix, uTime, uDk, uDepth;
uniform int uN;
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 h0(ivec2 p) { return mix(texelFetch(uA, p, 0).xy, texelFetch(uB, p, 0).xy, uMix); }
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);            // storage order: 0..N/2-1 = positive, N/2..N-1 = negative
  ivec2 c = (q + uN / 2) % uN;                 // centred index
  vec2 k = vec2(c - uN / 2) * uDk;
  float kl = max(length(k), 1e-6);
  ivec2 m = (uN - c) % uN;                     // the wave running the opposite way
  float w = sqrt(9.81 * kl * tanh(min(20.0, kl * uDepth)));
  float ph = w * uTime;
  vec2 e = vec2(cos(ph), -sin(ph));
  vec2 a = h0(c), b = h0(m);
  vec2 h = cmul(a, e) + cmul(vec2(b.x, -b.y), vec2(e.x, -e.y));
  if (c.x == 0 || c.y == 0) h = vec2(0.0);
  vec2 ih = vec2(-h.y, h.x);
  vec2 kn = k / kl;
  vec2 Dx = ih * kn.x, Dz = ih * kn.y;         // sideways movement (makes the crests sharp)
  vec2 Sx = ih * k.x,  Sz = ih * k.y;          // slopes
  vec2 Dxx = -h * k.x * kn.x, Dzz = -h * k.y * kn.y, Dxz = -h * k.x * kn.y;
  o0 = vec4(h + vec2(-Dx.y, Dx.x), Dz + vec2(-Dxz.y, Dxz.x));     // (height + i Dx, Dz + i Dxz)
  o1 = vec4(Sx + vec2(-Sz.y, Sz.x), Dxx + vec2(-Dzz.y, Dzz.x));   // (slope x + i slope z, Dxx + i Dzz)
}`;

// Step 2: one butterfly pass of the inverse FFT (Stockham), along x or y
const FFT = /* glsl */`
precision highp float; precision highp sampler2D;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
uniform sampler2D u0, u1;
uniform int uN, uHalf, uVertical;
vec4 cmul2(vec2 w, vec4 b) { return vec4(w.x * b.x - w.y * b.y, w.x * b.y + w.y * b.x, w.x * b.z - w.y * b.w, w.x * b.w + w.y * b.z); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int i = uVertical == 1 ? p.y : p.x;
  int kk = i % uHalf;
  int j = (i / (uHalf * 2)) * uHalf + kk;
  bool odd = (i / uHalf) % 2 == 1;
  ivec2 pa = uVertical == 1 ? ivec2(p.x, j) : ivec2(j, p.y);
  ivec2 pb = uVertical == 1 ? ivec2(p.x, j + uN / 2) : ivec2(j + uN / 2, p.y);
  float ang = 3.14159265359 * float(kk) / float(uHalf);
  vec2 w = vec2(cos(ang), sin(ang)) * (odd ? -1.0 : 1.0);
  o0 = texelFetch(u0, pa, 0) + cmul2(w, texelFetch(u0, pb, 0));
  o1 = texelFetch(u1, pa, 0) + cmul2(w, texelFetch(u1, pb, 0));
}`;

// Step 3: unpack, and work out where the surface folds (Jacobian) -> foam
const RESOLVE = /* glsl */`
precision highp float; precision highp sampler2D;
layout(location = 0) out vec4 o0;     // displacement x, y, z + foam
layout(location = 1) out vec4 o1;     // slope x, slope z, foam, slope^2 (roughness of what is too small to see)
uniform sampler2D u0, u1, uPrev;
uniform float uChop, uDt, uFoamBias, uFoamGain, uFoamDecay;
in vec2 vUv;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(u0, p, 0), b = texelFetch(u1, p, 0);
  float h = a.x, Dx = a.y, Dz = a.z, Dxz = a.w;
  float Dxx = b.z, Dzz = b.w;
  float jxx = 1.0 + uChop * Dxx, jzz = 1.0 + uChop * Dzz, jxz = uChop * Dxz;
  float J = jxx * jzz - jxz * jxz;                       // < 1 squeezed, < 0 folded over
  vec2 s = b.xy / max(vec2(0.35), vec2(jxx, jzz));
  float born = clamp((uFoamBias - J) * uFoamGain, 0.0, 1.0);
  float old = textureLod(uPrev, vUv, 0.0).z;
  float foam = max(born, old * exp(-uDt * uFoamDecay * (1.0 + 1.2 * (1.0 - old))));
  o0 = vec4(uChop * Dx, h, uChop * Dz, foam);
  o1 = vec4(s, foam, dot(s, s));
}`;

function floatTex(data, n) {
  const rgba = new Float32Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { rgba[i * 4] = data[i * 2]; rgba[i * 4 + 1] = data[i * 2 + 1]; }
  const t = new THREE.DataTexture(rgba, n, n, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

export function createOceanFFT(renderer) {
  const S = CONFIG.sea, N = S.physicsGrid;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  const mk = (frag, uniforms) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms,
    vertexShader: 'precision highp float; in vec3 position; in vec2 uv;' + VERT, fragmentShader: frag,
  });
  const mSpec = mk(SPECTRUM, { uA: { value: null }, uB: { value: null }, uMix: { value: 1 }, uTime: { value: 0 }, uDk: { value: 1 }, uN: { value: N }, uDepth: { value: CONFIG.environment.waterDepth } });
  const mFft = mk(FFT, { u0: { value: null }, u1: { value: null }, uN: { value: N }, uHalf: { value: 1 }, uVertical: { value: 0 } });
  const mRes = mk(RESOLVE, { u0: { value: null }, u1: { value: null }, uPrev: { value: null }, uChop: { value: 1 }, uDt: { value: 0 }, uFoamBias: { value: 0.4 }, uFoamGain: { value: 2 }, uFoamDecay: { value: 0.3 } });

  const work = () => new THREE.WebGLMultipleRenderTargets(N, N, 2, {
    type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false,
  });
  const ping = work(), pong = work();
  const result = () => {
    const rt = new THREE.WebGLMultipleRenderTargets(N, N, 2, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true });
    for (const t of rt.texture) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true; t.anisotropy = 8;
    }
    return rt;
  };
  const cascades = S.cascades.map((c, i) => ({ c, i, a: null, b: null, rt: [result(), result()], cur: 0, raw: null }));

  function pass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
  }

  // Same weather rules as the physics (seaState.js createWaveField): from -> to over changeSeconds
  let from = null, key = '', t0 = 0;
  const mixAt = (t) => { const x = Math.min(1, Math.max(0, (t - t0) / S.changeSeconds)); return x * x * (3 - 2 * x); };
  function setSea(sea, startTime, instant) {
    const k = `${sea.hs.toFixed(2)}|${sea.fromDeg.toFixed(1)}|${sea.windMs.toFixed(1)}`;
    if (k === key) return;
    const m = mixAt(startTime);
    key = k; t0 = startTime;
    for (const q of cascades) {
      const next = buildSpectrum(q.i, N, sea);
      let start = next;
      if (q.raw && !instant) {
        start = new Float32Array(next.length);
        for (let i = 0; i < start.length; i++) start[i] = q.raw.from[i] + (q.raw.to[i] - q.raw.from[i]) * m;
      }
      q.a?.dispose(); q.b?.dispose();
      q.a = floatTex(start, N); q.b = floatTex(next, N);
      q.raw = { from: start, to: next };
      // How much the surface squeezes and stretches on average (needed to decide which crests break)
      const dk = (Math.PI * 2) / q.c.size; let ms = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 2; ms += 2 * (next[o] ** 2 + next[o + 1] ** 2) * ((i - N / 2) ** 2 + (j - N / 2) ** 2) * dk * dk; }
      q.sigma = q.c.choppiness * Math.sqrt(ms);
    }
    from = sea;
    // Whitecap cover from wind speed (Monahan 1980: W = 3.84e-6 U^3.41), capped. 8 m/s: 0.5 %, 15 m/s: 4 %, 25 m/s: 22 %
    const W = Math.min(CONFIG.seaLook.foam.maxCover, 3.84e-6 * Math.pow(Math.max(sea.windMs, 0.1), 3.41));
    const p = Math.max(1e-5, W * CONFIG.seaLook.foam.freshShare), y = Math.sqrt(-2 * Math.log(p));
    zBreak = y - (2.30753 + 0.27061 * y) / (1 + 0.99229 * y + 0.04481 * y * y);      // how many "sigmas" a crest must be squeezed to break
  }
  let zBreak = 3;

  let lastT = null;
  function update(t) {
    if (!from) return;
    const dt = lastT === null ? 0 : Math.min(0.5, Math.max(0, t - lastT));
    lastT = t;
    const oldTarget = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    const m = mixAt(t), F = CONFIG.seaLook.foam;
    for (const q of cascades) {
      const u = mSpec.uniforms;
      u.uA.value = q.a; u.uB.value = q.b; u.uMix.value = m; u.uTime.value = t; u.uDk.value = (Math.PI * 2) / q.c.size;
      pass(mSpec, ping);
      let src = ping, dst = pong;
      for (const vertical of [0, 1]) {
        for (let half = 1; half < N; half *= 2) {
          const f = mFft.uniforms;
          f.u0.value = src.texture[0]; f.u1.value = src.texture[1]; f.uHalf.value = half; f.uVertical.value = vertical;
          pass(mFft, dst);
          [src, dst] = [dst, src];
        }
      }
      const r = mRes.uniforms, next = 1 - q.cur;
      r.u0.value = src.texture[0]; r.u1.value = src.texture[1];
      r.uPrev.value = q.rt[q.cur].texture[1];
      r.uChop.value = q.c.choppiness; r.uDt.value = dt;
      r.uFoamBias.value = 1 - q.sigma * zBreak * F.breakAt[q.i]; r.uFoamGain.value = F.gain[q.i] / Math.max(q.sigma, 0.02); r.uFoamDecay.value = F.decay[q.i];
      pass(mRes, q.rt[next]);
      q.cur = next;
    }
    renderer.setRenderTarget(oldTarget);
    renderer.autoClear = autoClear;
  }

  return {
    setSea, update, sizes: S.cascades.map((c) => c.size),
    rt: (i) => cascades[i].rt[cascades[i].cur],
    displacement: (i) => cascades[i].rt[cascades[i].cur].texture[0],
    slopes: (i) => cascades[i].rt[cascades[i].cur].texture[1],
  };
}
