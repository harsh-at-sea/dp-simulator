# Gemini prompt — realistic ocean for the DP simulator (MV AEMA)

HOW TO USE THIS (for Harsh, not for Gemini)
- Paste everything below the line into Gemini, and ATTACH these current files from the laptop:
  src/scene/sea.js, src/scene/spray.js, src/scene/propWash.js, src/scene/underwater.js,
  src/scene/deckWater.js, src/scene/graphics.js, src/scene/atmosphere.js,
  src/sim/environment.js, src/config.js, tools/ship/hullShape.js
- Gemini works in 5 replies. After EACH reply: save the files, then tell Claude "check". Claude tests it, fixes it, connects it to main.js and pushes it.
- Ask for the next reply with "Reply 2", "Reply 3", and so on. Attach the CURRENT files every time (Gemini forgets what it wrote before).

------------------------------------------------------------------------------------------

I am building a browser DP (dynamic positioning) simulator of an 80 m platform supply vessel, MV AEMA, for a student event. It uses vanilla JavaScript ES modules and Three.js 0.160.0, with no bundler, no React and no TypeScript. It runs in Chrome on a Windows laptop with an RTX 4050 Laptop GPU, but it must also run on a weaker laptop in "Low" quality.

I want the SEA to look as real as possible: deep ocean colour, real wave shapes, choppy crests, white horses (whitecaps), foam streaks, foam and splashing where the waves hit the hull, a bow wave and wake when the ship moves, spray thrown up from the hull, and wind-blown spray in a storm. Calm sea, Moderate, Rough and a North Sea storm (Hs up to about 8 m) must each look right.

I have attached the CURRENT files. Today the sea is src/scene/sea.js, built on Three.js `Water` (planar reflection) with the big waves added in onBeforeCompile. The bow spray is src/scene/spray.js. Read them first. You will REPLACE sea.js and spray.js with a new folder src/scene/ocean/. Do NOT change environment.js, propWash.js, deckWater.js or main.js. I (Claude, who checks your work) will connect the new files to main.js.

## RULE 1 — THE BIG WAVES ARE PHYSICS. DO NOT CHANGE THEM.
The ship's heave, roll and pitch, the wave forces and the green water on deck all come from environment.js:

    elevation(x, z, t) = Σ a · cos( k·(dx·x + dz·z) − w·t + phase )     over env.waveTrains()

World axes: x = East, z = −North, y = up, metres. Each wave train is { a, k, w, dx, dz, phase }. There are 5 trains, and they are rebuilt when Hs or the wave direction changes.

- The drawn sea MUST follow these same trains, with the same a, k, w, direction and phase, using the time `simTime` passed to update(). Otherwise the ship floats in the wrong place and the hull cuts through the water.
- You MAY make the crests sharper with Gerstner (horizontal) displacement of these same trains. Steepness Q per train is limited so the surface never loops over itself: Σ Q·k·a ≤ 0.8. Then you MUST also export `surfaceHeight(x, z, t)` in JavaScript. It returns the height of the DRAWN surface at world point (x, z), using 3 fixed-point iterations to undo the horizontal shift. Spray, the hull foam and my other effects will use it.
- You MAY add extra visual-only "chop" waves (short wind waves, wavelength 1–12 m) on top. Their combined height must stay ≤ min(0.1 · Hs, 0.4 m), so the hull never visibly cuts through them. Include them in surfaceHeight().
- Waves fade out beyond CONFIG.waves.fadeRadius from the ship, as now. Keep that.

## RULE 2 — KEEP THE API
src/scene/ocean/ocean.js exports `createSea(scene)`, returning AT LEAST everything the old sea.js returned, plus the new calls:

    {
      water,                                        // the main sea Mesh
      setSunDirection(dirVector3),
      update(dt, waveTrains, centreX, centreZ, simTime, Hs),   // same arguments as now
      setDarkness(d),        // 0 = day, 1 = night: darken water, foam and spray (foam must not glow at night)
      setFlash(f),           // 0..1 lightning flash: briefly brighten foam/spray
      // NEW:
      setShip(pose),         // every frame, see below
      setWind(fromDeg, speedMs),      // true wind; fromDeg clockwise from North, where it comes FROM
      setCurrent(toDeg, speedMs),     // current; toDeg = where it flows TO
      setQuality(name),      // 'Low' | 'Medium' | 'High'
      setEnabled(key, on),   // switch an effect on/off: 'chop', 'foam', 'hullFoam', 'wake', 'spray', 'spindrift', 'reflection'
      surfaceHeight(x, z, t),
    }

`pose = { x, z, headingDeg, heave, rollDeg, pitchDeg, vx, vz }`
- x, z: ship position in world metres.
- headingDeg: clockwise from North.
- heave in metres; roll and pitch in degrees.
- vx, vz: ship velocity over ground in world m/s.

Ship-local to world conversion. The hull model has −Z = bow, +X = starboard, origin at midships on the waterline, and h = headingDeg in radians:

    xw = x + xl·cos h − zl·sin h
    zw = z + xl·sin h + zl·cos h

The water speed past the hull = ship velocity − current velocity.

The hull waterline shape: `getWaterlineHalfBeam(zl)` from the attached hullShape.js. The hull runs from zl = −40 (stem) to +40 (transom), with a maximum half beam of 9 m and a flat transom at +40. Pass it to the shader as a lookup: a 1-D DataTexture or a uniform array of 64 half-beam samples.

## RULE 3 — CODE STYLE
- Three.js 0.160 only. Imports: 'three' and 'three/addons/...' only. No other libraries, and no files loaded from the internet. All textures are generated in code (canvas or DataTexture), as sea.js already does with makeRippleNormalMap.
- Every number goes in ONE config block that I will paste into src/config.js as `ocean: { ... }`. Give it to me as a separate code block, with a short comment on every line saying what it is, and mark guesses `// GUESS`. Read it in your files as CONFIG.ocean, and also read the existing CONFIG.sea, CONFIG.fog, CONFIG.waves and CONFIG.graphics where useful.
- Split the work into small files that each do one job, and put a header comment at the top of each file explaining in SIMPLE English what it does and the maths behind it. I must explain every file to judges.
- Complete files, not fragments. Keep your earlier comments when you resend a file.
- GLSL goes in its own .js file as template strings (oceanShader.js), with comments in the GLSL.
- No new Three.js lights. No post-processing passes (no EffectComposer). Particles use THREE.Points with one geometry each and a texture made in code.
- Performance budget: 60 fps at "High" on the RTX 4050 for the whole simulator. The sea itself should take no more than about 4 ms per frame on High and 2 ms on Low. Tell me the vertex count of the sea mesh and the particle counts for each quality level.

## FILES
- src/scene/ocean/ocean.js — createSea(), the API, quality levels, wires the parts together
- src/scene/ocean/oceanGeometry.js — sea mesh with level of detail
- src/scene/ocean/oceanShader.js — vertex + fragment GLSL (ShaderMaterial)
- src/scene/ocean/oceanTextures.js — detail normal maps and foam textures made in code
- src/scene/ocean/waveMath.js — the JS version of the surface: surfaceHeight(), with the same Gerstner and chop maths as the shader
- src/scene/ocean/hullWater.js — hull foam, bow wave and wake data passed to the shader (Reply 3)
- src/scene/ocean/splash.js — spray and splash particles (Reply 4; replaces spray.js)

## REPLY 1 — THE SEA SURFACE
1. GEOMETRY. Replace the single plane with rings of detail around the CAMERA:
   - about 0.5 m spacing within 60 m;
   - 1 m spacing to 200 m;
   - 4 m spacing to 1,500 m;
   - a coarse flat ring out to the fog distance.

   No cracks or gaps between rings (stitch them, or use skirts). Snap ring positions to their own grid spacing so waves do not "swim". Keep the wave fade around the SHIP as in Rule 1. Low quality may use bigger spacings.
2. VERTEX SHADER. Draw the 5 physics trains (Rule 1) with Gerstner sharpening, plus visual-only chop with 6–10 short trains spread around the wind direction. Their height grows with wind speed, and they are zero in flat calm. Compute the exact normal from the derivatives, and also pass the "folding" value (Jacobian) to the fragment shader for foam in Reply 2.
3. FRAGMENT SHADER. Real ocean lighting:
   - deep water colour (dark blue-green, from CONFIG.sea.waterColour), greyer and darker in storms as now;
   - Fresnel: water looks dark when you look straight down and mirror-like at low angles;
   - sky reflection: a sky gradient from uniforms (horizon colour, zenith colour) that atmosphere.js can set. Add setSky(horizonColour, zenithColour) to the API;
   - sun glitter: a sharp sun highlight that breaks into many sparkles on the small ripples;
   - subsurface light: sunlight shining through thin wave crests, turquoise-green, strongest on crests between you and the sun;
   - 2–3 layers of detail normal maps at different sizes, moving with the wind direction (+ the current), so the surface never looks like a repeating tile. Hide tiling at a distance.
   - Use the scene fog exactly like the other materials (CONFIG.fog), so the horizon blends into the sky. Night darkening and the lightning flash, as in the current sea.js.
4. REFLECTIONS:
   - High: planar reflection of the ship and the platform, as Three.js Water does now (512 px render target, distorted by the waves);
   - Medium and Low: sky only, with no extra render.

   setEnabled('reflection', on).
5. Keep the sea visible from UNDER the water (the camera can go below the surface; see underwater.js). The back side of the surface is drawn with the underwater colour from CONFIG.underwater.
6. surfaceHeight() in waveMath.js, matching the shader.
7. KEEP the whitecaps of the current sea.js working for now (Reply 2 replaces them).

## REPLY 2 — WHITE HORSES AND FOAM
1. WHITECAPS (white horses) follow the Beaufort scale from the wind speed:
   - none below about 3.5 m/s;
   - scattered from Bft 4;
   - many from Bft 5–6;
   - large crests breaking everywhere at Bft 7+.

   Foam appears where crests fold (the Jacobian from Reply 1 drops) and on the highest crests. It must look like real foam: bright white at the centre, broken lacy edges and bubbles, NOT a flat white blob.
2. FOAM THAT LIVES: after a crest breaks, its foam fades over about 5–10 s and drifts with the wind and the current. Build this from the wave phase plus a slowly moving noise, so no extra render pass is needed. If you think an extra render target is worth the cost, explain why, keep it High-only, and keep a cheaper Low version.
3. FOAM STREAKS: at Bft 7+, long white streaks lie along the wind direction (as in real storm photos), getting denser with the wind.
4. The foam texture is made in code: cellular / Voronoi bubbles plus noise, in 2 sizes.
5. Foam is dimmed at night (setDarkness) and lit by lightning (setFlash).

## REPLY 3 — WATER AROUND THE HULL
Use setShip(pose) and the hull waterline lookup (Rule 2). Work out each sea pixel's position in ship-local coordinates and its distance from the hull waterline outline.
1. CONTACT FOAM: a band of churned white water 0.5–2 m wide hugging the hull at the waterline, all round the ship. It is broken up and moving, never a clean outline. It gets stronger as the sea gets bigger, and where a wave is rising against the hull (the surface rising fast next to the side).
2. HULL SLAP: where a wave hits the hull, a short-lived patch of foam spreads outward, about 4–8 m, then fades.
3. BOW WAVE: when the water speed past the hull is > 0.5 m/s, a white V of broken water from the stem, growing with speed. At DP speeds (under 1 knot) it must be very small.
4. WAKE: when the ship moves, a Kelvin wake (arms at 19.5° each side) behind the transom, plus a turbulent flat streak of foam directly behind the stern that fades over about 150 m. Store the last ~60 s of stern positions in a small ring buffer passed to the shader as a uniform array, so the wake follows the real track even when the ship turns. The thruster prop wash (propWash.js) stays as it is: just make sure your wake does not double it up.
5. Make sure the sea surface never shows INSIDE the hull, for example on the low cargo deck between the bulwarks, when the camera is above the deck. Do this by testing the hull outline in the fragment shader, but ONLY where the sea is below the deck height. Green water on deck is handled by deckWater.js; don't touch that.

## REPLY 4 — SPRAY AND SPLASH (splash.js replaces spray.js)
All particles are soft round droplets (texture made in code), lit white-grey by day and darkened at night.

They are thrown up with a velocity, blown downwind by the wind, pulled down by gravity, and they fade and shrink. Use one Points pool per type; budgets come from CONFIG.ocean per quality level.

Use surfaceHeight() and the ship pose (heave, roll, pitch) to find where the water meets the hull.
1. BOW SLAM: keep the logic of the old spray.js (the bow meets a rising wave fast with the crest near the deck), but make it bigger and more real: a white sheet that bursts up and outward from both bow flares, then a cloud of mist blown back over the forecastle by the wind.
2. HULL SIDE SPLASH: check about 12 points along each side at the waterline, plus the transom. When the water rises against the hull faster than CONFIG.ocean threshold, a splash goes UP the hull side and falls back. It is bigger in bigger seas.
3. STERN: the cargo deck is only 2 m above the waterline, so in Rough seas waves splash up over the transom and the stern roller (only the splash: the water on deck is deckWater.js).
4. SPINDRIFT: at wind > 17 m/s (Bft 8+), spray is torn off breaking crests and blown downwind in low streaks. Only within about 300 m of the camera, to save particles.
5. Keep the old config switch CONFIG.graphics.effects.bowSpray working, and add new switches for the new parts. Tell me the new effect keys so I can add them to the Settings pop-up.
6. API: createSplash(scene, sea) returning { update(dt, pose, wind), setEnabled(key, on), setQuality(name), setDarkness(d) }.

## REPLY 5 — QUALITY, CHECKS AND EXPLANATION
1. Fill in the Low / Medium / High settings in the config block:
   - mesh spacing and ring sizes;
   - chop train count;
   - reflection on/off and size;
   - particle budgets;
   - foam detail.

   setQuality() must change them live, without reloading the page.
2. Check the look in 4 sea states with the existing presets: Calm (Hs ~0.3 m, light wind), Moderate, Rough, North Sea storm. Tell me what to expect in each.
3. List anything you could NOT do, and anything that could break the physics rule (Rule 1).
4. Give me a short plain-English explanation (10–15 lines) of how the ocean works that I can say to the judges: what a wave train is, why Gerstner waves have sharp crests, what Fresnel is, where foam comes from, and how the spray knows when to fly.
