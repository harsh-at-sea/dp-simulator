// =============================================================
// post.js — the camera and the darkroom.
//
//  1. The world is drawn into a high-range picture (real light can be
//     100 x brighter than white paper), with smoothed edges (MSAA).
//  2. Contact shadows: corners and gaps get less sky light, so parts
//     look bolted together, not floating (ambient occlusion).
//  3. Glare: very bright spots (sun glitter, lamps, flare) bleed a
//     little, as they do in a lens.
//  4. "Developing": the high-range picture is squeezed into what a
//     screen can show, like film does (tone mapping).
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

const VS = 'precision highp float; in vec3 position; in vec2 uv; out vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const AO = `precision highp float; in vec2 v; out vec4 o; uniform sampler2D uDepth; uniform mat4 uP, uPI; uniform vec2 uPx; uniform float uRadius;
vec3 at(vec2 u) { u = (floor(u / uPx + 0.25) + 0.5) * uPx;       // exact pixel centre: without it the darkening came out in stripes
  float d = texture(uDepth, u).r; vec4 q = uPI * vec4(vec3(u, d) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
void main() {
  vec2 v = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * uPx; vec3 p = at(v); float far = -p.z; if (far > 900.0) { o = vec4(1.0, far, 0.0, 1.0); return; }
  vec3 r = at(v + vec2(uPx.x, 0.0)) - p, l = p - at(v - vec2(uPx.x, 0.0)), u = at(v + vec2(0.0, uPx.y)) - p, d = p - at(v - vec2(0.0, uPx.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float occ = 0.0;
  for (int k = 0; k < 2; k++) {                       // two sizes: bolts and rails, then whole decks
    float R = k == 0 ? uRadius : uRadius * 5.0; float px = min(R * uP[1][1] * 0.5 / far, 0.16);
    float sum = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = (float(i) + ign) * 2.39996 + float(k), s = sqrt((float(i) + 0.5) / 8.0) * px;
      vec3 q = at(v + vec2(cos(a) * uP[0][0] / uP[1][1], sin(a)) * s) - p; float dd = dot(q, q);
      float f = max(0.0, R * R - dd); sum += f * f * f / (R * R * R * R * R * R) * max(0.0, (dot(q, n) - 0.012 * far * 0.12 - 0.02) / (dd + 0.02)) * R;
    }
    occ += sum * (k == 0 ? 0.40 : 0.30);
  }
  o = vec4(1.0 / (1.0 + occ), far, 0.0, 1.0);
}`;
const BLUR = `precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 uDir;
void main() { vec2 c = texture(t, v).rg; float s = c.r, w = 1.0; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture(t, v + uDir * float(i) * 1.3).rg; float k = exp(-float(i * i) / 8.0) * exp(-abs(q.g - c.g) / (0.04 * c.g + 0.1) * 3.0); s += q.r * k; w += k; } o = vec4(s / w, c.g, 0.0, 1.0); }`;
const DOWN = `precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 uPx; uniform float uFirst;
vec3 g(vec2 d) { vec3 c = min(texture(t, v + d * uPx).rgb, vec3(80.0)); if (!(c.r + c.g + c.b >= 0.0)) c = vec3(0.0); if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= max(0.0, l - 1.6) / max(l, 1e-4); c /= 1.0 + l * 0.06; } return c; }
void main() { vec3 c = g(vec2(0.0)) * 0.25 + (g(vec2(-1.0, -1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0, 1.0))) * 0.125 + (g(vec2(-2.0, 0.0)) + g(vec2(2.0, 0.0)) + g(vec2(0.0, 2.0)) + g(vec2(0.0, -2.0))) * 0.0625; o = vec4(c, 1.0); }`;
const UP = `precision highp float; in vec2 v; out vec4 o; uniform sampler2D t, uBase; uniform vec2 uPx;
void main() { vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(t, v + vec2(x, y) * uPx).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0; o = vec4(texture(uBase, v).rgb + c, 1.0); }`;
const FINAL = `precision highp float; in vec2 v; out vec4 o; uniform sampler2D uCol, uAO, uGlare; uniform float uExp, uAOon, uGlareK, uTime, uAspect;
// AgX film curve (Troy Sobotka), the one Blender uses: bright colours fade to white softly instead of turning neon
vec3 agx(vec3 c) {
  c = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = pow(max(c, 0.0), vec3(1.32)); l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = l + (c - l) * 1.38;
  return clamp(mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405) * c, 0.0, 1.0);
}
void main() {
  vec4 c = texture(uCol, v); float ao = texture(uAO, v).r;
  if (!(c.r + c.g + c.b >= 0.0)) c.rgb = vec3(0.0);                 // a broken pixel must not spoil the picture
  if (!(ao >= 0.0)) ao = 1.0;
  c.rgb *= mix(1.0, ao, uAOon * clamp(c.a, 0.0, 1.0));
  c.rgb += texture(uGlare, v).rgb * uGlareK;
  vec2 q = (v - 0.5) * vec2(uAspect, 1.0); c.rgb *= 1.0 - 0.16 * smoothstep(0.35, 1.15, length(q));
  vec3 e = agx(c.rgb * uExp);
  float n = fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  o = vec4(e + n * 0.008, 1.0);
}`;

export function createPost(renderer) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  const mat = (fs, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
  const u = (v) => ({ value: v }), v2 = () => u(new THREE.Vector2());
  const mAO = mat(AO, { uDepth: u(null), uP: u(new THREE.Matrix4()), uPI: u(new THREE.Matrix4()), uPx: v2(), uRadius: u(0.8) });
  const mBlur = mat(BLUR, { t: u(null), uDir: v2() }), mDown = mat(DOWN, { t: u(null), uPx: v2(), uFirst: u(0) }), mUp = mat(UP, { t: u(null), uBase: u(null), uPx: v2() });
  const mFinal = mat(FINAL, { uCol: u(null), uAO: u(null), uGlare: u(null), uExp: u(1), uAOon: u(1), uGlareK: u(0.12), uTime: u(0), uAspect: u(1.6) });
  const half = (f = THREE.LinearFilter) => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: f, magFilter: f });
  let main = null, samples = 4;
  function makeMain(w, h) {
    main?.dispose(); main?.depthTexture?.dispose();
    main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
  }
  const ao = [half(), half()], down = Array.from({ length: 6 }, () => half()), up = Array.from({ length: 5 }, () => half());
  let W = 2, H = 2, aoOn = true;
  function resize(w, h) {
    W = w; H = h; makeMain(w, h); ao.forEach((r) => r.setSize(Math.ceil(w / 2), Math.ceil(h / 2)));
    down.forEach((r, i) => r.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); up.forEach((r, i) => r.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }
  const pass = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(sc, cam); };
  function render(scene, camera, { exposure = 1, time = 0 } = {}) {
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
    if (aoOn) {
      mAO.uniforms.uDepth.value = main.depthTexture; mAO.uniforms.uP.value.copy(camera.projectionMatrix); mAO.uniforms.uPI.value.copy(camera.projectionMatrixInverse); mAO.uniforms.uPx.value.set(1 / W, 1 / H);
      pass(mAO, ao[0]);
      mBlur.uniforms.t.value = ao[0].texture; mBlur.uniforms.uDir.value.set(2 / W, 0); pass(mBlur, ao[1]);
      mBlur.uniforms.t.value = ao[1].texture; mBlur.uniforms.uDir.value.set(0, 2 / H); pass(mBlur, ao[0]);
    }
    let src = main.texture;
    down.forEach((r, i) => { mDown.uniforms.t.value = src; mDown.uniforms.uPx.value.set(1 / (W >> i || 1), 1 / (H >> i || 1)); mDown.uniforms.uFirst.value = i === 0 ? 1 : 0; pass(mDown, r); src = r.texture; });
    for (let i = 4; i >= 0; i--) { mUp.uniforms.t.value = src; mUp.uniforms.uBase.value = down[i].texture; mUp.uniforms.uPx.value.set(1 / down[i + 1].width, 1 / down[i + 1].height); pass(mUp, up[i]); src = up[i].texture; }
    const f = mFinal.uniforms; f.uCol.value = main.texture; f.uAO.value = ao[0].texture; f.uGlare.value = src; f.uExp.value = exposure; f.uAOon.value = aoOn ? 1 : 0; f.uTime.value = (time * 60) % 1000; f.uAspect.value = W / H;
    pass(mFinal, null);
  }
  return { resize, render, setQuality({ msaa, ao: a }) { samples = msaa; aoOn = a; resize(W, H); } };
}
