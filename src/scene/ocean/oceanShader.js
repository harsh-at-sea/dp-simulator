// =============================================================
// oceanShader.js — GLSL vertex and fragment shaders for MV AEMA's ocean.
//
// In simple English:
// 1. Vertex shader: shifts every water vertex using the 5 physics Gerstner
//    waves (exact match to environment.js) plus optional short wind-chop
//    waves, and computes the surface slope + Jacobian "folding" factor.
// 2. Fragment shader: blends 3 drifting ripple normal maps, adds Fresnel
//    sky/planar reflection, sharp sun glitter sparkles, turquoise subsurface
//    glow through thin crests, Beaufort-scaled Voronoi/cellular whitecaps,
//    advected trailing foam, Bft 7+ wind streaks, hull-water contact foam,
//    hull slap, bow V-wave, Kelvin/stern wake ring buffer, below-deck
//    hull clipping, scene fog, night darkening, lightning flash, and
//    underwater back-side colour when viewed from below.
// =============================================================

import { CONFIG } from '../../config.js';

const MAX_PHYS = CONFIG.ocean.maxPhysicsWaves;
const MAX_CHOP = CONFIG.ocean.maxChopWaves;
const WAKE_SAMPLES = CONFIG.ocean.wakeHistoryCount ?? 64;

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
  uniform vec4  uRingHalf;     // Claude: half-size of each LOD ring (m) ...
  uniform vec4  uRingStep;     // ... and its grid spacing (m), from oceanGeometry.js
  uniform vec2  uRingCentre;   // where the rings are centred (snapped)

  // Grid spacing at this point, blended smoothly between rings so nothing jumps at a ring edge
  float gridStep(vec2 p) {
    vec2 r = abs(p - uRingCentre);
    float h = max(r.x, r.y);                    // rings are squares
    float s = uRingStep.x;
    s = mix(s, uRingStep.y, smoothstep(uRingHalf.x * 0.6, uRingHalf.x, h));
    s = mix(s, uRingStep.z, smoothstep(uRingHalf.y * 0.6, uRingHalf.y, h));
    s = mix(s, uRingStep.w, smoothstep(uRingHalf.z * 0.6, uRingHalf.z, h));
    return s;
  }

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

      float gStep = gridStep(p);
      for (int i = 0; i < ${MAX_CHOP}; i++) {
        if (i >= uChopCount) break;
        float k = uChopK[i];
        // Claude: a wave shorter than ~4 grid steps cannot be drawn by the mesh (it only makes
        // random dark/light shading, which showed as a dark square round the ship). Fade it out
        // smoothly; the ripple normal maps carry that fine detail instead.
        float lambda = 6.2831853 / max(k, 1e-4);
        float a = uChopA[i] * smoothstep(2.5 * gStep, 5.0 * gStep, lambda);
        if (a <= 0.0) continue;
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
    // Jacobian determinant < 1 where crests pinch/fold (driving Beaufort whitecaps)
    vJacobian = dPdx.x * dPdz.z - dPdx.z * dPdz.x;

    vReflectCoord = uTextureMatrix * vec4(worldP, 1.0);

    vec4 mvPos = viewMatrix * vec4(worldP, 1.0);
    vFogDepth = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const oceanFragmentShader = /* glsl */ `
  uniform sampler2D uNormalMap;
  uniform sampler2D uFoamMap;
  uniform sampler2D uReflectMap;
  uniform sampler2D uHullWaterlineMap;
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

  uniform float uWaveAmp;
  uniform float uFoam;
  uniform float uFoamLight;
  uniform float uDarkness;
  uniform float uWaveFade;     // Claude: was missing here (foam fade with distance uses it)

  uniform float uFoamBeaufortMinMs;
  uniform float uFoamBeaufortFullMs;
  uniform float uFoamJacobianThresh;
  uniform float uFoamCrestRatio;
  uniform float uFoamDecayRate;
  uniform float uFoamAdvectScale;
  uniform float uFoamStreakMinMs;
  uniform float uFoamStreakStrength;
  uniform float uFoamCellScaleA;
  uniform float uFoamCellScaleB;
  uniform float uFoamDetailScale;
  uniform float uFoamLaceEdgeLow;
  uniform float uFoamLaceEdgeHigh;
  uniform float uFoamStreakEdgeLow;
  uniform float uFoamStreakEdgeHigh;
  uniform float uFoamBrightnessScale;

  // Hull-water interaction uniforms (Reply 3)
  uniform float uHullHalfLen;
  uniform float uHullMaxBeam;
  uniform float uHullCargoDeckY;
  uniform vec2  uShipPos;
  uniform float uShipHeadingRad;
  uniform float uShipSpeed;
  uniform float uRelWaterSpeed;
  uniform vec2  uRelWaterDir;
  uniform float uHullFoamEnable;
  uniform float uWakeEnable;
  uniform float uHullFoamWidth;
  uniform float uHullFoamStrength;
  uniform float uHullSlapRadius;
  uniform float uHullSlapStrength;
  uniform float uHullSlapPulse;
  uniform float uBowWaveMinSpeedMs;
  uniform float uBowWaveStrength;
  uniform float uWakeTrailLength;
  uniform float uWakeKelvinStrength;
  uniform float uWakeTrailStrength;
  uniform int   uWakeCount;
  uniform vec4  uWakeHistory[${WAKE_SAMPLES}];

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

  float hullHalfBeamAtZ(float zl) {
    float u = clamp((zl + uHullHalfLen) / (uHullHalfLen * 2.0), 0.0, 1.0);
    return texture2D(uHullWaterlineMap, vec2(u, 0.5)).r * uHullMaxBeam;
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

    // Beaufort-scaled whitecaps + advected trailing foam + Bft 7+ streaks
    float bftFactor = smoothstep(uFoamBeaufortMinMs, uFoamBeaufortFullMs, uWindSpeed);
    float foamFadeDist = 1.0 - smoothstep(450.0, uWaveFade, dist);

    // Advected coordinates drifting downwind + with current
    vec2 driftOffset = (uWindDir * uFoamAdvectScale * max(1.0, uWindSpeed * 0.25) + uCurrentVel) * uTime;
    vec2 foamUvA = (vWorldPos.xz - driftOffset) * (uFoamCellScaleA * uFoamDetailScale);
    vec2 foamUvB = (vWorldPos.xz - driftOffset * 1.35) * (uFoamCellScaleB * uFoamDetailScale);

    vec4 cellA = texture2D(uFoamMap, foamUvA);
    vec4 cellB = texture2D(uFoamMap, foamUvB);

    // Crest folding (Jacobian pinching) + peak elevation
    float foldFoam = smoothstep(1.0, uFoamJacobianThresh, vJacobian);
    float crestFoam = smoothstep(uFoamCrestRatio, uFoamCrestRatio + 1.15, vWaveHeight / max(0.08, uWaveAmp));
    float steepFoam = smoothstep(0.12, 0.32, length(vNormal.xz)) * 0.45;
    float breakingMask = clamp(max(foldFoam, max(crestFoam, steepFoam)), 0.0, 1.0);

    float trailWave = 0.5 + 0.5 * sin(dot(vWorldPos.xz - driftOffset * 0.6, uWindDir) * 0.14 - uTime * uFoamDecayRate);
    // Sharper lacier bubble-lace carving (avoids soft white smudges)
    float bubbleWeb = smoothstep(0.35, 0.86, cellB.g * 0.72 + cellB.a * 0.48);
    float trailingFoam = breakingMask * mix(0.15, 0.85, trailWave) * bubbleWeb;

    float laceSignal = cellA.r * 0.42 + cellB.g * 0.46 + cellB.a * 0.28;
    float laceMask = smoothstep(uFoamLaceEdgeLow, uFoamLaceEdgeHigh, laceSignal);
    float whitecap = uFoam * bftFactor * foamFadeDist * clamp(breakingMask * laceMask * 1.25 + trailingFoam * 0.52, 0.0, 1.0);

    vec2 windPerp = vec2(-uWindDir.y, uWindDir.x);
    float alongCoord = dot(vWorldPos.xz - driftOffset * 1.5, uWindDir) * 0.028;
    float acrossCoord = dot(vWorldPos.xz - driftOffset * 1.5, windPerp) * (0.42 * uFoamDetailScale);
    vec4 streakSample = texture2D(uFoamMap, vec2(alongCoord, acrossCoord));
    float bft7Factor = smoothstep(uFoamStreakMinMs, uFoamStreakMinMs + 10.0, uWindSpeed);
    float streaks = bft7Factor * uFoamStreakStrength * foamFadeDist * smoothstep(uFoamStreakEdgeLow, uFoamStreakEdgeHigh, streakSample.b * bubbleWeb);

    float totalFoam = clamp(max(whitecap, streaks), 0.0, 0.92);

    // Ship-local coordinates: -Z bow, +X starboard
    vec2 relWorld = vWorldPos.xz - uShipPos;
    float cH = cos(uShipHeadingRad);
    float sH = sin(uShipHeadingRad);
    float xl = relWorld.x * cH + relWorld.y * sH;
    float zl = -relWorld.x * sH + relWorld.y * cH;

    float insideZ = 1.0 - smoothstep(uHullHalfLen - 1.5, uHullHalfLen + 1.0, abs(zl));
    float hb = hullHalfBeamAtZ(clamp(zl, -uHullHalfLen, uHullHalfLen));
    float edgeDist = abs(xl) - hb;
    float insideHull = insideZ * (1.0 - smoothstep(-0.35, 0.25, edgeDist));

    // Hull-water foam (contact foam, hull slap, bow wave)
    float hullFoamVal = 0.0;
    if (uHullFoamEnable > 0.5) {
      float seaScale = clamp(uWaveAmp * 2.2, 0.25, 1.6);
      float bandW = clamp(uHullFoamWidth * (0.7 + 0.5 * seaScale), 0.8, 4.0);   // Claude: wider, a 2 m band hid under the hull flare
      float contactBand = (1.0 - smoothstep(-0.2, bandW, abs(edgeDist))) * insideZ;
      float risingWave = smoothstep(0.0, 0.65, vWaveHeight) * 0.45;
      float contactFoam = (contactBand * (0.68 + risingWave)) * smoothstep(0.28, 0.84, cellA.r * 0.45 + cellB.g * 0.65);

      float slapBand = (1.0 - smoothstep(0.0, uHullSlapRadius, max(0.0, edgeDist))) * insideZ;
      float slapFoam = slapBand * uHullSlapPulse * uHullSlapStrength * bubbleWeb;

      float speedGate = smoothstep(uBowWaveMinSpeedMs, 5.5, uRelWaterSpeed);
      float bowDist = max(0.0, -zl - 34.0);
      float bowV = exp(-pow((abs(xl) - (0.35 + bowDist * 0.36)) / max(0.7, 1.4 + bowDist * 0.05), 2.0));
      float bowMask = step(zl, -22.0) * smoothstep(-48.0, -35.0, zl) * bowV;
      float bowFoam = speedGate * uBowWaveStrength * bowMask * smoothstep(0.32, 0.86, cellA.r * 0.45 + cellB.g * 0.65);

      hullFoamVal = clamp((contactFoam * uHullFoamStrength + slapFoam + bowFoam) * foamFadeDist, 0.0, 0.94);
    }

    // Kelvin wake + ring-buffered stern foam trail (subtle so propWash.js stays dominant)
    float wakeFoamVal = 0.0;
    if (uWakeEnable > 0.5 && uShipSpeed > 0.35) {   // Claude: gate on ship speed, not current past a stopped ship
      float aftDist = zl - uHullHalfLen;
      float speedK = smoothstep(0.35, 5.0, uShipSpeed);
      float kelvinAngle = tan(radians(19.5));
      float armX = kelvinAngle * max(0.0, aftDist);
      float kelvinArm = exp(-pow((abs(xl) - armX) / 2.2, 2.0))
        * step(0.0, aftDist)
        * (1.0 - smoothstep(0.0, uWakeTrailLength * 0.75, aftDist));

      float trailAcc = 0.0;
      for (int i = 0; i < ${WAKE_SAMPLES}; i++) {
        if (i >= uWakeCount) break;
        vec4 wEntry = uWakeHistory[i];
        float age = wEntry.z;
        float fadeAge = 1.0 - smoothstep(0.0, 62.0, age);
        float d2 = length(vWorldPos.xz - wEntry.xy);
        float width = 5.5 + age * 0.25;
        trailAcc = max(trailAcc, (1.0 - smoothstep(0.0, width, d2)) * fadeAge);
      }

      wakeFoamVal = clamp(
        (kelvinArm * uWakeKelvinStrength + trailAcc * uWakeTrailStrength * bubbleWeb) * speedK * foamFadeDist,
        0.0,
        0.72
      );
    }

    totalFoam = clamp(max(totalFoam, max(hullFoamVal, wakeFoamVal)), 0.0, 0.94);

    // Darken water slightly in heavy foam/storm and apply night/flash foam lighting
    col *= 1.0 - 0.28 * uFoam;
    vec3 foamCol = vec3(0.84, 0.89, 0.93) * uFoamLight * uFoamBrightnessScale * mix(0.68, 1.0, laceMask);
    col = mix(col, foamCol, totalFoam);

    // Scene linear fog matching the rest of the simulator
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    col = mix(col, fogColor, fogFactor);

    // Clip sea surface only where it is below cargo deck inside the hull outline
    float clipMask = (insideHull > 0.65 && vWorldPos.y < uHullCargoDeckY) ? 0.0 : 1.0;
    if (clipMask < 0.5) discard;            // Claude: material is opaque, so alpha alone would not hide it
    gl_FragColor = vec4(col, 1.0);
  }
`;

