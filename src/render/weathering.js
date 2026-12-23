// =============================================================
// weathering.js — makes clean computer paint look like a working ship.
//
// A flat colour is what makes a 3D model look like a toy. Real paint has
// roller marks, faint dirt clouds, scratches, rust where it chipped,
// streaks where rain ran down, and it is darker and shinier when wet.
// This file adds all of that to EVERY painted material at once, using
// the textures in assets/textures. The texture is laid on from three
// sides (from above, from the side, from ahead) by position, in real
// metres, so no part needs its own texture layout.
// =============================================================

import * as THREE from 'three';

const load = (f, srgb = false) => {
  const t = new THREE.TextureLoader().load(new URL('../../assets/textures/' + f, import.meta.url).href);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
let tex = null;
export const wearUniforms = { uRainWet: { value: 0 } };      // 0 dry .. 1 pouring

const PARS = /* glsl */`
varying vec3 vWP; varying vec3 vWN; varying vec3 vWorldP;
uniform mat3 normalMatrix;
uniform sampler2D tWear, tWearN, tRuns; uniform float uRust, uDirt, uRuns, uScale, uDish, uRainWet, uSoak, uGloss;
vec4 tri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }
float wearRough = 0.0, wearRust = 0.0, wearWet = 0.0;`;

export function weather(material, o = {}) {
  if (!material.isMeshStandardMaterial || material.userData.worn) return material;
  tex ||= { wear: load('steel_wear.png'), wearN: load('steel_normal.png'), runs: load('streaks.png') };
  const c = material.color, lum = c.r * 0.21 + c.g * 0.72 + c.b * 0.07;
  if (!material.map && lum > 0.62) c.multiplyScalar(0.62 / lum);                       // "white" paint outdoors reflects about 60-70 %, never 95 %
  material.userData.worn = true;
  const u = {
    tWear: { value: tex.wear }, tWearN: { value: tex.wearN }, tRuns: { value: tex.runs }, uRainWet: wearUniforms.uRainWet,
    uRust: { value: o.rust ?? 0.35 }, uDirt: { value: o.dirt ?? 0.5 }, uRuns: { value: o.runs ?? 0.5 }, uScale: { value: o.scale ?? 1 / 5 },
    uDish: { value: o.dish ?? 0 }, uSoak: { value: o.soak ?? 0 }, uGloss: { value: o.gloss ?? 1 },
  };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec3 vWorldP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = position; vWN = normal; vWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec3 wn = normalize(vWN), wt = pow(abs(wn), vec3(4.0)); wt /= wt.x + wt.y + wt.z;
        vec4 w1 = tri(tWear, vWP * uScale, wt), w2 = tri(tWear, vWP * uScale * 0.137 + 0.31, wt);
        float side = 1.0 - smoothstep(0.35, 0.8, abs(wn.y));
        float along = abs(wn.x) > abs(wn.z) ? vWP.z : vWP.x;
        vec3 run = texture2D(tRuns, vec2(along / 5.3, vWP.y / 9.0)).rgb;
        float runs = side * uRuns * smoothstep(0.35, 0.95, run.r * (0.55 + 0.75 * run.g)) * (0.4 + 0.6 * w2.r);
        diffuseColor.rgb *= 0.86 + 0.20 * w2.r + 0.09 * (w1.a - 0.5);                                   // paint is never one flat tone
        float dirt = uDirt * (0.55 * smoothstep(0.45, 0.95, w1.r) * w2.r + 0.35 * max(0.0, -wn.y) + 0.16 * smoothstep(0.7, 1.0, wn.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.47, 0.41), clamp(dirt + runs * 0.55, 0.0, 0.85));
        wearRust = clamp(uRust * (w1.g * smoothstep(0.42, 0.75, w2.r) * 1.5 + runs * run.b * 0.75), 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.115, 0.044, 0.018), vec3(0.23, 0.095, 0.035), w1.a), wearRust);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6 + 0.10, w1.b * 0.35 * uDirt);     // scratches
        // wet: splash zone near the sea, and everything facing up when it rains
        float splash = uSoak * (1.0 - smoothstep(0.2, 2.4 + 1.2 * w2.r, vWorldP.y));
        wearWet = clamp(max(splash, uRainWet * (0.25 + 0.75 * smoothstep(0.3, 0.9, wn.y))), 0.0, 1.0);
        diffuseColor.rgb *= 1.0 - 0.38 * wearWet;`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * uGloss + (w1.r - 0.5) * 0.22 + (w1.a - 0.5) * 0.10 + runs * 0.12 - w1.b * 0.1, 0.08, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.93, wearRust);
        roughnessFactor = mix(roughnessFactor, 0.16 + 0.12 * w1.r, wearWet * 0.85);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - wearRust;')
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        {
          vec3 q = vWP * uScale;
          vec2 a = texture2D(tWearN, q.zy).xy * 2.0 - 1.0, b = texture2D(tWearN, q.xz).xy * 2.0 - 1.0, d = texture2D(tWearN, q.xy).xy * 2.0 - 1.0;
          vec3 bump = vec3(0.0, a.y, a.x) * wt.x + vec3(b.x, 0.0, b.y) * wt.y + vec3(d.x, d.y, 0.0) * wt.z;
          // steel plates sink in a little between the frames behind them ("hungry horse"): you see it in the reflections
          float f = 6.28318 / 0.7; vec2 fr = vec2(sin(vWP.z * f), sin((vWP.y + 0.2) * f * 0.8));
          bump += uDish * (vec3(0.0, fr.y * 0.7, fr.x) * wt.x + vec3(fr.x, fr.y * 0.7, 0.0) * wt.z) * (0.5 + w2.r);
          float fade = 1.0 / (1.0 + length(vViewPosition) * 0.006);
          normal = normalize(normal + normalMatrix * bump * (0.32 * (1.0 - 0.6 * wearWet)) * fade * faceDirection);
        }`);
  };
  material.customProgramCacheKey = () => 'worn';
  return material;
}

// Weather everything under root. rules: (material, mesh) -> options, or null to leave it alone
export function weatherAll(root, rules = () => ({})) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m?.isMeshStandardMaterial || m.userData.worn) continue;
      if (m.transparent && m.opacity < 0.95) { m.roughness = Math.min(m.roughness, 0.06); m.metalness = 0; continue; }      // glass stays clean and mirror-like
      if (m.name === 'accWindowGlass' || m.name === 'shade') continue;                                                          // dark window panes and openings
      if (m.emissiveIntensity > 0.05 && m.emissive.r + m.emissive.g + m.emissive.b > 0.05) continue;                          // lamps
      const r = rules(m, o); if (r) weather(m, r);
    }
  });
}

// The timber cargo deck: photographed-looking planks laid along the ship
export function timberDeck(mesh) {
  const g = mesh.geometry, p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 2; uv[i * 2 + 1] = p.getZ(i) / 3.4; }        // 8 planks of 25 cm = 2 m wide, 3.4 m long
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  mesh.material = new THREE.MeshStandardMaterial({ map: load('deck_color.png', true), normalMap: load('deck_normal.png'), roughnessMap: load('deck_rough.png'), roughness: 1, metalness: 0, normalScale: new THREE.Vector2(0.9, 0.9) });
  mesh.material.name = 'timberDeck'; mesh.material.color.setScalar(1.25);
  weather(mesh.material, { rust: 0.05, dirt: 0.75, runs: 0, scale: 1 / 9, soak: 0 });
}
