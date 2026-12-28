// =============================================================
// ocean.js — draws the sea.
//
// The surface is made of square tiles, small ones near the eye and
// big ones towards the horizon. The graphics card lifts every corner
// with the wave pictures from oceanFFT.js. For every pixel we then
// work out what a photographer would see:
//   reflection : the sky (and the ship and rig) mirrored in the slope
//   Fresnel    : steep view = we see into the water, flat view = mirror
//   sun glitter: millions of tiny facets too small to draw, handled by
//                their average roughness
//   body colour: the blue-green light that comes back out of deep water
//   glow       : sunlight shining through a thin crest
//   foam       : where crests broke, plus propeller wash and hull foam
// =============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createOceanFFT } from './oceanFFT.js';
import { createInteraction } from './interaction.js';
import { HULL_DIMS, getWaterlineHalfBeam } from '../model/ship/hullShape.js';

const VERT = /* glsl */`
#include <common>
#include <shadowmap_pars_vertex>
attribute vec4 aTile;                      // corner x, corner z, size, level
uniform sampler2D uD0, uD1; uniform vec3 uSizes; uniform float uCells, uRange, uTexel0;
varying vec2 vXZ; varying vec3 vW; varying float vCrest, vDist;
void main() {
  float size = aTile.z, cell = size / uCells;
  vec2 g = position.xz * uCells;
  vec2 xz = aTile.xy + g * cell;
  float d = distance(cameraPosition, vec3(xz.x, 0.0, xz.y));
  float end = uRange * 2.0 * size, m = smoothstep(end * 0.72, end * 0.97, d);
  g -= fract(g * 0.5) * 2.0 * m;           // slide on to the coarser neighbour's grid: no cracks, no jumps
  xz = aTile.xy + g * cell;
  d = distance(cameraPosition, vec3(xz.x, 0.0, xz.y));
  float lod = max(0.0, log2(max(cell, d / 90.0) / uTexel0));
  vec3 disp = textureLod(uD0, xz / uSizes.x + 0.5 / 256.0, lod).xyz;
  float w1 = 1.0 - smoothstep(120.0, 420.0, d);
  if (w1 > 0.0) disp += textureLod(uD1, xz / uSizes.y + 0.5 / 256.0, max(0.0, log2(cell / 0.38))).xyz * w1;
  vec3 p = vec3(xz.x, 0.0, xz.y) + disp;
  p.y -= d * d / 12742000.0;               // the Earth is round: this makes the horizon sit where it should
  vXZ = xz; vW = p; vCrest = disp.y; vDist = d;
  vec4 worldPosition = vec4(p, 1.0);
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * worldPosition;
  #endif
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}`;

const FRAG = /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform sampler2D uS0, uS1, uS2, uSkyA, uSkyB, uFoamTex, uWash, uMirror, uOutline;
uniform vec3 uSizes, uSunDir, uSunLight, uAmbient, uBody, uScatter, uFlash;
uniform vec3 uDeep; uniform float uBelow; uniform float uSkyMix, uTime, uFoamTile, uWashSize, uHs, uWind, uMirrorOn, uHaze, uDark;
uniform vec2 uWashCentre, uRes; uniform vec4 uShip;      // x, z, cos, sin of heading
varying vec2 vXZ; varying vec3 vW; varying float vCrest, vDist;
vec3 sky(vec3 d, float lod) {
  vec2 uv = vec2(atan(d.x, -d.z) / 6.28318530718 + 0.5, asin(clamp(d.y, 0.012, 1.0)) / 3.14159265359 + 0.5);
  return mix(textureLod(uSkyA, uv, lod).rgb, textureLod(uSkyB, uv, lod).rgb, uSkyMix);
}
void main() {
  // no water inside the hull
  vec2 rel = vW.xz - uShip.xy; vec2 loc = vec2(rel.x * uShip.z + rel.y * uShip.w, -rel.x * uShip.w + rel.y * uShip.z);
  if (abs(loc.y) < 39.8 && abs(loc.x) < 9.0) {
    float hb = texture2D(uOutline, vec2((loc.y + 40.0) / 80.0, 0.5)).r * 9.0;
    if (abs(loc.x) < hb - 0.22) discard;
  }
  vec3 V = normalize(cameraPosition - vW);
  vec4 a = texture2D(uS0, vXZ / uSizes.x), b = texture2D(uS1, vXZ / uSizes.y), c = texture2D(uS2, vXZ / uSizes.z, 0.8);
  vec4 c2 = texture2D(uS2, vec2(vXZ.y, -vXZ.x) / (uSizes.z * 2.63) + 0.37, 0.8);              // ripples again, bigger and turned: hides the repeat

  vec2 wuv = (vW.xz - uWashCentre) / uWashSize + 0.5;
  vec4 wash = all(greaterThan(wuv, vec2(0.0))) && all(lessThan(wuv, vec2(1.0))) ? texture2D(uWash, wuv) : vec4(0.0);
  float calm = 1.0 - 0.65 * clamp(wash.g * 1.4, 0.0, 1.0);                                // churned water has no ripples

  vec2 patchy = texture2D(uFoamTex, vXZ / 460.0 + uTime * 0.0006).bb;                    // wind patches: some areas rougher than others
  float gust = mix(0.72, 1.25, patchy.x);
  vec2 s = a.xy + (b.xy + c.xy * 0.95 * gust + vec2(-c2.y, c2.x) * 0.4) * calm;
  float var = max(0.0, a.w - dot(a.xy, a.xy)) + (max(0.0, b.w - dot(b.xy, b.xy)) + max(0.0, c.w - dot(c.xy, c.xy)) * gust * gust) * calm + 0.0009 + 0.00012 * uWind;
  // waves much smaller than a pixel turn into roughness, not into noise
  vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
  if (uBelow > 0.5) {                                                                  // seen from below
    vec3 T = refract(-V, -N, 1.33);
    vec3 up = dot(T, T) > 0.0 ? sky(normalize(vec3(T.x, abs(T.y), T.z)), 2.0) * vec3(0.55, 0.85, 0.85) : uBody * uAmbient * 7.0;
    gl_FragColor = vec4(mix(mix(uBody * uAmbient * 9.0, up, 0.6), uDeep, 1.0 - exp(-vDist * vDist * 0.0004)), 0.0); return;
  }
  float nv = dot(N, V);
  if (nv < 0.04) { N = normalize(N + V * (0.04 - nv)); nv = 0.04; }                       // facets turned away cannot be seen
  float sigma = sqrt(var);

  // ---- foam cover first (it changes everything else)
  float cov = clamp(a.z * 0.80 + b.z * 0.5 * smoothstep(0.8, 3.0, uHs), 0.0, 0.88) * smoothstep(0.5, 1.6, uHs);
  cov = pow(cov, 1.3) * mix(0.62, 0.74, patchy.y);                                          // even a big whitecap is lace with holes, never a sheet
  vec4 f1 = texture2D(uFoamTex, vXZ / uFoamTile), f2 = texture2D(uFoamTex, vXZ.yx / (uFoamTile * 4.7) + 0.21);
  float far = smoothstep(60.0, 420.0, vDist);
  float lace = mix(f1.r * 0.6 + f2.r * 0.4, 0.5, far * 0.5);
  float seaFoam = smoothstep(1.0 - cov, 1.0 - cov + mix(0.20, 0.5, far), lace) * smoothstep(0.02, 0.2, cov);
  float wc = 0.66 * (1.0 - exp(-wash.r * 1.6));                                          // propeller foam too: lace with holes, never a sheet
  float washFoam = smoothstep(1.0 - wc, 1.0 - wc + 0.34, f1.r * 0.7 + f2.r * 0.3) * smoothstep(0.03, 0.3, wc);
  float foam = clamp(max(seaFoam, washFoam), 0.0, 1.0);
  float under = clamp(cov * 0.32 + wash.g * 0.62, 0.0, 0.85);                             // bubbles just below the surface

  float shadow = 1.0;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    DirectionalLightShadow sh = directionalLightShadows[0];
    shadow = getShadow(directionalShadowMap[0], sh.shadowMapSize, sh.shadowBias, sh.shadowRadius, vDirectionalShadowCoord[0]);
  #endif
  float cloudShade = mix(1.0, smoothstep(0.25, 0.7, texture2D(uFoamTex, (vW.xz + uTime * 6.0) / 3900.0).b), 0.45 * (1.0 - uDark));
  vec3 sun = uSunLight * shadow * cloudShade;

  // ---- mirror
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sigma)) / (1.0 + 22.7 * pow(sigma, 1.5));
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02 * sigma; 
  vec3 refl = sky(normalize(R + vec3(0.0, sigma * 0.55, 0.0)), clamp(1.5 + sigma * 11.0, 0.0, 6.5));
  if (uMirrorOn > 0.5) {
    vec2 suv = gl_FragCoord.xy / uRes;
    vec2 off = (viewMatrix * vec4(N - vec3(0.0, 1.0, 0.0), 0.0)).xy * clamp(16.0 / (vDist * 0.07 + 12.0), 0.03, 0.9);
    float ml = clamp(sigma * 15.0, 0.0, 4.0);
    vec4 mir = textureLod(uMirror, vec2(suv.x + off.x * 0.30, 1.0 - suv.y - off.y * 0.42), ml);
    refl = mix(refl, mir.rgb / max(mir.a, 0.001), clamp(mir.a, 0.0, 1.0) * 0.92);
  }
  // ---- sun glitter (Beckmann facets)
  vec3 H = normalize(uSunDir + V); float nh = max(dot(N, H), 0.001), t2 = (1.0 - nh * nh) / (nh * nh), al = var * 2.0 + 0.0006;
  float D = exp(-t2 / al) / (3.14159 * al * nh * nh * nh * nh);
  float Fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
  vec3 spec = sun * Fh * D / (4.0 * max(nv, 0.12)) * smoothstep(0.0, 0.08, uSunDir.y);
  spec = min(spec, vec3(60.0));

  // ---- light from inside the water
  vec3 body = uBody * (uAmbient * 1.35 + sun * max(uSunDir.y, 0.0) * 1.1);
  float crest = clamp(vCrest / max(uHs * 0.75, 0.4), 0.0, 1.0);
  float through = pow(clamp(dot(V, -normalize(vec3(uSunDir.x, -0.25, uSunDir.z))), 0.0, 1.0), 3.0);
  float steep = clamp(length(s) * 1.7, 0.0, 1.0);
  body += uScatter * (sun * 0.16 * through * crest * steep + (uAmbient * 0.16 + sun * 0.022) * crest * steep * (0.35 + 0.65 * nv));
  body = mix(body, vec3(0.075, 0.17, 0.165) * (uAmbient + sun * max(uSunDir.y, 0.0)) * 0.62, under);

  vec3 col = mix(body, refl, F * (1.0 - 0.35 * under)) + spec * (1.0 - foam);
  vec3 foamCol = vec3(0.80, 0.83, 0.84) * (uAmbient * 0.72 + sun * max(dot(N, uSunDir) * 0.8 + 0.2, 0.0) * 0.34) * mix(0.55, 1.12, f1.g * (0.55 + 0.45 * f2.r));
  col = mix(col, foamCol, foam * (0.72 + 0.24 * f1.g));
  col += uFlash * (0.03 + 0.4 * foam);

  // ---- haze towards the horizon: the sea melts into the very sky it meets
  float h = 1.0 - exp(-pow(vDist / uHaze, 1.35));
  col = mix(col, sky(normalize(vec3(-V.x, 0.012, -V.z)), 3.0), h);
  if (!(col.r < 1e4)) col = vec3(0.3);
  gl_FragColor = vec4(max(col, vec3(0.0)), 0.0);
}`;

export function createOcean(scene, renderer, skyShared) {
  const L = CONFIG.seaLook, S = CONFIG.sea;
  const fft = createOceanFFT(renderer);
  const loader = new THREE.TextureLoader();
  const foamTex = loader.load(new URL('../../assets/textures/foam.png', import.meta.url).href);
  foamTex.wrapS = foamTex.wrapT = THREE.RepeatWrapping; foamTex.anisotropy = 8;

  // Waterline shape: 64 half-breadths as a small picture, and a list of points round the hull
  const od = new Uint8Array(256), outline = [];
  for (let i = 0; i < 64; i++) { od[i * 4] = Math.round((255 * getWaterlineHalfBeam(-40 + (i / 63) * 80)) / HULL_DIMS.halfBeam); od[i * 4 + 3] = 255; }
  const outTex = new THREE.DataTexture(od, 64, 1); outTex.minFilter = outTex.magFilter = THREE.LinearFilter; outTex.needsUpdate = true;
  const zs = []; for (let z = -38.6; z <= 39.9; z += 1.96) zs.push(z);
  for (const side of [1, -1]) for (const z of side > 0 ? zs : [...zs].reverse()) {
    const hb = getWaterlineHalfBeam(z), e = 0.5, slope = (getWaterlineHalfBeam(Math.min(40, z + e)) - getWaterlineHalfBeam(Math.max(-38.6, z - e))) / (2 * e), q = Math.hypot(1, slope);
    outline.push({ x: side * hb, z, nx: side / q, nz: -slope / q });
  }
  const interaction = createInteraction(renderer, foamTex, outline);

  // ---------- Mirror picture of ship and rig ----------
  let mirrorScale = 0.5;
  const mirror = new THREE.WebGLRenderTarget(960, 540, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const mcam = new THREE.PerspectiveCamera(); const plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4();
  let mirrorOn = true;

  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.lights]);
  Object.assign(uniforms, skyShared, interaction.uniforms, {
    uD0: { value: null }, uD1: { value: null }, uS0: { value: null }, uS1: { value: null }, uS2: { value: null },
    uSizes: { value: new THREE.Vector3(...fft.sizes) }, uCells: { value: L.tileCells }, uRange: { value: L.detailRange }, uTexel0: { value: fft.sizes[0] / S.physicsGrid },
    uFoamTex: { value: foamTex }, uFoamTile: { value: L.foamTile }, uOutline: { value: outTex }, uMirror: { value: mirror.texture }, uMirrorOn: { value: 0 },
    uBody: { value: new THREE.Vector3(...L.body) }, uScatter: { value: new THREE.Vector3(...L.scatter) }, uFlash: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Vector3() }, uBelow: { value: 0 },
    uTime: { value: 0 }, uHs: { value: 1 }, uWind: { value: 5 }, uHaze: { value: 9000 }, uRes: { value: new THREE.Vector2(1, 1) }, uShip: { value: new THREE.Vector4(0, 0, 1, 0) },
  });
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, lights: true, side: THREE.DoubleSide });

  // ---------- Tiles ----------
  const n = L.tileCells, base = new THREE.PlaneGeometry(1, 1, n, n).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.setAttribute('position', base.attributes.position);
  const MAXT = 700, tiles = new THREE.InstancedBufferAttribute(new Float32Array(MAXT * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aTile', tiles);
  const mesh = new THREE.Mesh(geo, material); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'sea';
  scene.add(mesh);
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), box = new THREE.Box3();
  function selectTiles(camera) {
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
    const C = camera.position, top = L.smallestTile * 2 ** (L.levels - 1); let count = 0;
    const visit = (x, z, size) => {
      const dx = Math.max(x - C.x, 0, C.x - x - size), dz = Math.max(z - C.z, 0, C.z - z - size), d = Math.hypot(dx, dz, C.y);
      box.min.set(x - 8, -14 - (d * d) / 12742000 * 1.5, z - 8); box.max.set(x + size + 8, 14, z + size + 8);
      if (!frustum.intersectsBox(box)) return;
      if (size > L.smallestTile + 0.1 && d < L.detailRange * size) { const h = size / 2; visit(x, z, h); visit(x + h, z, h); visit(x, z + h, h); visit(x + h, z + h, h); return; }
      if (count < MAXT) tiles.setXYZW(count++, x, z, size, 0);
    };
    const cx = Math.floor(C.x / top), cz = Math.floor(C.z / top);
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) visit((cx + i) * top, (cz + j) * top, top);
    geo.instanceCount = count; tiles.needsUpdate = true;
  }

  // for the small bridge cameras: the right pieces of sea for that camera, no mirror picture
  const lookFrom = (camera) => { selectTiles(camera); uniforms.uMirrorOn.value = 0; };

  // ---------- Mirror pass: the same objects seen by a camera under the sea looking up ----------
  function renderMirror(camera, hide) {
    uniforms.uMirrorOn.value = 0;
    if (!mirrorOn || camera.position.y < 0.5) return;
    const p = camera.position; mcam.copy(camera, false); mcam.layers.set(0);        // layer 1 = small details, left out of the mirror
    // reflect the camera in the plane y = 0
    const M = new THREE.Matrix4().makeScale(1, -1, 1);
    mcam.matrixAutoUpdate = false; mcam.matrixWorld.copy(M).multiply(camera.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
    mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert(); mcam.position.set(p.x, -p.y, p.z);
    mcam.projectionMatrix.copy(camera.projectionMatrix);
    // cut away everything below the surface (Lengyel's oblique near plane)
    plane.set(new THREE.Vector3(0, 1, 0), 0.25).applyMatrix4(mcam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const P = mcam.projectionMatrix.elements;
    qv.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    clip.multiplyScalar(2 / clip.dot(qv)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w;
    mcam.projectionMatrixInverse.copy(mcam.projectionMatrix).invert();
    const off = [mesh, ...hide].filter((o) => o && o.visible); off.forEach((o) => { o.visible = false; });
    const old = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate, ca = renderer.getClearAlpha(), cc = renderer.getClearColor(new THREE.Color()); 
    renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(mirror); renderer.clear(); renderer.render(scene, mcam);
    renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = sh; renderer.setClearColor(cc, ca);
    off.forEach((o) => { o.visible = true; });
    uniforms.uMirrorOn.value = 1;
  }

  function resize(w, h) { mirror.setSize(Math.max(2, Math.round(w * mirrorScale)), Math.max(2, Math.round(h * mirrorScale))); uniforms.uRes.value.set(w, h); }
  function setShip(m, headingRad) { uniforms.uShip.value.set(m.position.x, m.position.z, Math.cos(headingRad), Math.sin(headingRad)); }

  function update(t, camera) {
    fft.update(t);
    uniforms.uD0.value = fft.displacement(0); uniforms.uD1.value = fft.displacement(1);
    uniforms.uS0.value = fft.slopes(0); uniforms.uS1.value = fft.slopes(1); uniforms.uS2.value = fft.slopes(2);
    uniforms.uTime.value = t;
    selectTiles(camera);
  }
  return { fft, mesh, material, uniforms, setSea: fft.setSea, update, interaction, lookFrom, renderMirror, resize, setShip,
    setMirror(on, scale) { mirrorOn = on; mirrorScale = scale; }, setConditions(hs, wind, haze) { uniforms.uHs.value = hs; uniforms.uWind.value = wind; uniforms.uHaze.value = haze; } };
}
