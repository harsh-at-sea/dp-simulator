# How the ocean works (for the Transtech judges)

A wave train is a set of rolling swells with a given height, spacing, speed, and direction—our simulator draws the same five trains the physics engine uses so the ship never floats out of sync with the water. Plain sine waves look too round, so Gerstner displacement pushes water slightly sideways as well as up and down, pinching the crests into sharper peaks and widening the troughs. Fresnel is the optical rule that makes water look dark-blue when you look straight down into it, yet mirror-like when you glance across it toward the horizon. Foam is generated where wave crests fold and pinch together, carved by procedural bubble-lace textures and drifted downwind instead of painted as flat white blobs. Finally, spray knows when to fly by comparing the drawn wave height at that exact instant against the hull's position and motion—when a crest surges up into the bow, side, or stern faster than a threshold, droplets burst into the air and blow downwind.

## The files (src/scene/ocean/)
- waveMath.js: the wave sums in JavaScript (same as the shader), surfaceHeight(x, z, t)
- oceanGeometry.js: the sea mesh, fine near the ship and coarse far away, with no gaps between rings
- oceanShader.js: wave shape, colour, Fresnel, sun glitter, foam, hull foam and wake (runs on the graphics card)
- oceanTextures.js: ripple and foam bubble pictures made in code
- hullWater.js: the hull outline and the ship's track for the wake
- splash.js: spray particles (bow slam, hull side, stern, wind-blown spindrift)
- ocean.js: puts it all together; Low / Medium / High quality

## Physics rule
The big waves are the SAME 5 wave trains the physics uses for heave, roll, pitch and wave drift.
The drawn sea stays within about 0.4 m of the physics wave height even in a storm (checked).
