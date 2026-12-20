// =============================================================
// oceanShader.js — GLSL vertex and fragment shaders for MV AEMA's ocean.
//
// In simple English:
// 1. Vertex shader: shifts every water vertex using the 5 physics Gerstner
//    waves (exact match to environment.js) plus optional short wind-chop
//    waves, and computes the surface slope + Jacobian "folding" factor.
// 2. Fragment shader: blends 3 drifting ripple normal maps, adds Fresnel
//    sky/planar reflection, sharp sun glitter sparkles, turquoise subsurface
//    glow through thin crests, whitecaps (kept working from sea.js until
//    Reply 2), scene fog, night darkening, lightning flash, and underwater
//    back-side colour when viewed from below.
// =============================================================

import { CONFIG } from '../../config.js';

const MAX_PHYS = CONFIG.ocean.maxPhysicsWaves;
const MAX_CHOP = CONFIG.ocean.maxChopWaves;

export const oceanVertexShader = /* glsl */ `
  uniform float uPhysA[${MAX_PHYS}];
  uniform float uPhysK[${MAX_PHYS}];
  uniform float uPhysW[${MAX_PHYS}];
  uniform float uPhysP[${MAX_PHYS}];
  uniform float uPhysQ[${MAX_PHYS}];
  uniform float uPhysDx[${MAX_PHYS}];
  uniform float uPhysDz[${MAX_PHYS}];

  uniform float uChopA[${MAX_CHOP}];
  uniform float uChopK[${MAX_CHOP}];
  uniform float uChopW[${MAX_CHOP}];
  uniform float uChopP[${MAX_CHOP}];
  uniform float uChopDx[${MAX_CHOP}];
  uniform float uChopDz[${MAX_CHOP}];
  uniform int   uChopCount;

  uniform float uTime;
  uniform vec2  uWaveCentre;
  uniform float uWaveFade;
  uniform mat4  uTextureMatrix;

  varying vec3  vWorldPos;
  varying vec3  vNormal;
  varying float vWaveHeight;
  varying float vJacobian;
  varying vec4  vReflectCoord;
  varying float vFogDepth;

  void main() {
    vec4 wp0 = modelMatrix * vec4(position, 1.0);
    vec2 p = wp0.xz;

    float dist = distance(p, uWaveCentre);
    float fade = 1.0 - smoothstep(uWaveFade * 0.6, uWaveFade, dist);

    // Displaced position and partial derivatives for exact normal & Jacobian
    vec3 disp = vec3(0.0);
    vec3 dPdx = vec3(1.0, 0.0, 0.0);
    vec3 dPdz = vec3(0.0, 0.0, 1.0);

    if (fade > 0.0001) {
      for (int i = 0; i < ${MAX_PHYS}; i++) {
        float a = uPhysA[i];
        if (a <= 0.0) continue;
        float k = uPhysK[i];
        vec2 d = vec2(uPhysDx[i], uPhysDz[i]);
        float ph = k * dot(d, p) - uPhysW[i] * uTime + uPhysP[i];
        float c = cos(ph);
        float s = sin(ph);
        float qa = uPhysQ[i] * a;
        float ka = k * a;
        float qka = uPhysQ[i] * ka;

        disp.x -= d.x * qa * s;
        disp.z -= d.y * qa * s;
        disp.y += a * c;

        dPdx += vec3(-d.x * d.x * qka * c, -d.x * ka * s, -d.x * d.y * qka * c);
        dPdz += vec3(-d.x * d.y * qka * c, -d.y * ka * s, -d.y * d.y * qka * c);
      }

      for (int i = 0; i < ${MAX_CHOP}; i++) {
        if (i >= uChopCount) break;
        float a = uChopA[i];
        if (a <= 0.0) continue;
        float k = uChopK[i];
        vec2 d = vec2(uChopDx[i], uChopDz[i]);
        float ph = k * dot(d, p) - uChopW[i] * uTime + uChopP[i];
        float c = cos(ph);
        float s = sin(ph);
        disp.y += a * c;
        dPdx.y -= d.x * k * a * s;
        dPdz.y -= d.y * k * a * s;
      }

      disp *= fade;
      dPdx = mix(vec3(1.0, 0.0, 0.0), dPdx, fade);
      dPdz = mix(vec3(0.0, 0.0, 1.0), dPdz, fade);
    }

    vec3 worldP = wp0.xyz + disp;
    vWorldPos = worldP;
    vWaveHeight = disp.y;

    // Cross product of tangents gives exact outward-upward wave normal
    vNormal = normalize(cross(dPdz, dPdx));
    // Jacobian determinant < 1 where crests pinch/fold (used for whitecaps in Reply 2)
    vJacobian = dPdx.x * dPdz.z - dPdx.z * dPdz.x;

    vReflectCoord = uTextureMatrix * vec4(worldP, 1.0);

    vec4 mvPos = viewMatrix * vec4(worldP, 1.0);
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const oceanFragmentShader = /* glsl */ `
  uniform sampler2D uNormalMap;
  uniform sampler2D uReflectMap;
  uniform float     uUseReflection;
  uniform float     uReflectionMix;
  uniform float     uReflectionDistort;
  uniform int       uDetailLayers;

  uniform vec3  uSunDir;
  uniform vec3  sunColor;
  uniform vec3  uWaterColor;
  uniform vec3  uSkyHorizon;
  uniform vec3  uSkyZenith;
  uniform vec3  uUnderwaterColor;
  uniform float uUnderwaterOpacity;

  uniform vec2  uWindDir;       // direction wind blows TOWARDS (x, z)
  uniform float uWindSpeed;     // m/s
  uniform vec2  uCurrentVel;    // m/s (x, z)
  uniform float uTime;

  uniform float uDetailScaleA;
  uniform float uDetailScaleB;
  uniform float uDetailScaleC;
  uniform float uDetailFadeDist;
  uniform float uSubsurfaceStrength;
  uniform float uSunSpecPower;
  uniform float uSunSpecIntensity;
  uniform float uFresnelBias;
  uniform float uFresnelPower;

  // Kept for compatibility with sea.js whitecaps until Reply 2 replaces them
  uniform float uWaveAmp;
  uniform float uFoam;
  uniform float uFoamLight;
  uniform float uDarkness;

  uniform vec3  fogColor;
  uniform float fogNear;
  uniform float fogFar;

  varying vec3  vWorldPos;
  varying vec3  vNormal;
  varying float vWaveHeight;
  varying float vJacobian;
  varying vec4  vReflectCoord;
  varying float vFogDepth;

  vec3 sampleRippleNormal(vec2 xz, float scale, vec2 drift, float rot) {
    float c = cos(rot), s = sin(rot);
    vec2 uv = mat2(c, -s, s, c) * xz * scale + drift;
    return texture2D(uNormalMap, uv).xyz * 2.0 - 1.0;
  }

  void main() {
    // Viewed from underwater (back side of the ocean plane)
    if (!gl_FrontFacing) {
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
      vec3 underCol = mix(uUnderwaterColor, fogColor, fogFactor);
      gl_FragColor = vec4(underCol, uUnderwaterOpacity);
      return;
    }

    vec3 V = normalize(cameraPosition - vWorldPos);
    float dist = length(cameraPosition - vWorldPos);

    // 2–3 drifting detail normal map layers moving with wind + current
    float detailFade = 1.0 - smoothstep(uDetailFadeDist * 0.35, uDetailFadeDist, dist);
    vec2 flow = (uWindDir * (0.12 + 0.03 * uWindSpeed) + uCurrentVel * 0.25) * uTime;
    vec3 nA = sampleRippleNormal(vWorldPos.xz, uDetailScaleA, flow * 0.06, 0.2);
    vec3 nB = sampleRippleNormal(vWorldPos.xz, uDetailScaleB, flow * 0.11 + vec2(0.31, -0.17), 1.05);
    vec3 nSum = nA + nB * 0.7;
    if (uDetailLayers >= 3) {
      vec3 nC = sampleRippleNormal(vWorldPos.xz, uDetailScaleC, flow * 0.18 + vec2(-0.22, 0.43), 2.15);
      nSum += nC * 0.45;
    }
    vec3 ripple = normalize(vec3(nSum.x * 0.65 * detailFade, 1.0, nSum.y * 0.65 * detailFade));
    vec3 N = normalize(vNormal + vec3(ripple.x, 0.0, ripple.z) * 0.55);

    // Fresnel (Schlick)
    float NdotV = max(dot(N, V), 0.0);
    float fresnel = uFresnelBias + (1.0 - uFresnelBias) * pow(1.0 - NdotV, uFresnelPower);
    fresnel = clamp(fresnel, 0.02, 0.96);

    // Sky reflection gradient
    vec3 R = reflect(-V, N);
    float skyT = clamp(pow(max(R.y, 0.0), 0.6), 0.0, 1.0);
    vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, skyT);

    // Optional planar reflection (High quality)
    if (uUseReflection > 0.5 && vReflectCoord.w > 0.0) {
      vec2 reflUv = vReflectCoord.xy / vReflectCoord.w;
      reflUv += N.xz * uReflectionDistort;
      reflUv = clamp(reflUv, 0.002, 0.998);
      vec3 planar = texture2D(uReflectMap, reflUv).rgb;
      skyRefl = mix(skyRefl, planar, uReflectionMix);
    }

    // Deep water colour + turquoise subsurface glow through thin wave crests
    vec3 L = normalize(uSunDir);
    float sunBack = pow(clamp(dot(V, -L), 0.0, 1.0), 3.0);
    float crestMask = smoothstep(0.05, 1.4, vWaveHeight / max(0.3, uWaveAmp * 2.0));
    vec3 sssColor = vec3(0.04, 0.42, 0.46) * (1.0 - 0.85 * uDarkness);
    vec3 deepCol = uWaterColor * (0.65 + 0.35 * max(dot(N, L), 0.0));
    deepCol += sssColor * uSubsurfaceStrength * crestMask * (0.35 + 0.65 * sunBack);

    vec3 col = mix(deepCol, skyRefl, fresnel);

    // Sun glitter (sharp highlight broken by small ripples)
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), uSunSpecPower);
    col += sunColor * spec * uSunSpecIntensity * (0.4 + 0.6 * fresnel);

    // Legacy whitecaps from sea.js (Reply 2 replaces this with Beaufort + cellular foam)
    float crest = smoothstep(0.9, 2.2, vWaveHeight / max(0.001, uWaveAmp));
    float steep = smoothstep(0.08, 0.2, length(vNormal.xz));
    float streaks = smoothstep(-0.3, 0.6, nA.x + nB.y);
    float foam = uFoam * max(crest, steep * 0.6) * streaks;
    col *= 1.0 - 0.3 * uFoam;
    col = mix(col, vec3(0.86, 0.9, 0.92) * uFoamLight, clamp(foam, 0.0, 0.92));

    // Scene linear fog matching the rest of the simulator
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    col = mix(col, fogColor, fogFactor);

    gl_FragColor = vec4(col, 1.0);
  }
`;

