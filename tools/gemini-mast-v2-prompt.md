The mast you built is too simple. I have attached a reference picture of the mast I want (3 views: front, starboard three-quarter, port three-quarter). Rebuild the mast and the monkey island to look like that picture, as closely as possible, scaled to MV AEMA. The picture is an AI-enhanced image: do NOT copy any text or the logo on the funnel; use "AEMA" only where a name is needed.

I have also attached the CURRENT files: monkeyIsland.js, superstructure.js, bridge.js and materials.js. Start from them. REPLACE the Reply-1 mast (buildMastStructure and its sensors) with the new design; keep everything else in the files, and keep the comments.

COMMON RULES (same as before)
- Three.js 0.160, ES modules, only 'three' and 'three/addons/utils/BufferGeometryUtils.js' imports, MeshStandardMaterial only, materials from createShipMaterials() (add new ones there if needed, e.g. a blue radar-array material). No lights or cameras — only marker Object3Ds.
- Same origin as the hull: midships, centreline, waterline. Y up, -Z = bow, +X = starboard, metres. Mark guesses // GUESS.
- To place a GEOMETRY use geometry.applyQuaternion / rotateX/Y/Z / translate. Only meshes and groups have .position / .quaternion / .rotation.
- InstancedMesh for repeated items (rail stanchions, ladder rungs, grating bars, bolts), mergeGeometries for static parts with the same material.
- monkeyIsland group keeps userData.update(dt): spins every child named 'antenna' (radar1 24 rpm, radar2 22 rpm), every 'cups' (anemometer), turns every 'vane' slowly, pans 'head' (Fanbeam).
- Nothing passes through anything else (check the radar sweep circles against the mast and the stays). Faces point outward.
- Triangle budget for the whole monkey island: 60,000. Tell me the count after each reply.

THE ROOF (from bridge.js): top surface y 16.54, z -30.5 (front) to -8.1 (aft), x -7.95 to +7.95. Mast centre x 0, z -21.0.

WHAT THE PICTURE SHOWS, BOTTOM TO TOP (use these sizes)
1. MAST HOUSE: a white box-shaped mast house on the roof, about 4.6 m wide (x) x 3.6 m long (z) x 3.0 m high (top at y 19.54), with chamfered top edges, a watertight door with a small window on the front and on each side, a red fire box, a small hatch, grab rails, a vertical ladder up one side to its roof, and handrails round its roof. Two searchlights on short posts on the front corners of its roof.
2. MAST COLUMN: a black plated column, NOT a thin pole: square section with chamfered corners, about 1.3 m x 1.1 m at the bottom tapering to about 0.8 m x 0.7 m at the top, from the mast-house roof (y 19.54) up to the top platform (y 28.0). A caged-less vertical LADDER runs up the FRONT face the whole height, passing through hatches in each platform. Small brackets, cable trays and lamp brackets on its faces.
3. LOWER PLATFORM (S-band radar), y 21.0: black steel platform about 5.4 m wide (x) x 2.4 m deep, standing out to the FRONT of the column on triangular knee brackets underneath, grating floor, handrails (2 rails) round its edge, small red/white lamp housings on the outer corners.
   - 'radar2' marker (x 0, y 21.35, z -23.7): S-band open-array scanner, BLUE array 3.6 m long on a white turning unit (gearbox) standing on the platform front; child 'antenna' (the array) turns about Y. Its 1.8 m sweep circle must clear the column front (column front face at about z -21.6 at this height).
4. MIDDLE PLATFORM (X-band radar), y 24.0: smaller black platform about 4.2 m wide x 2.0 m deep out to the front, knee brackets, grating, handrails, lamp housings on the corners.
   - 'radar1' marker (x 0, y 24.3, z -23.2): X-band open-array scanner, WHITE array 2.4 m long on a white turning unit; child 'antenna'. Its 1.2 m sweep circle must clear the column.
   - A loudspeaker/horn on a bracket under this platform's front: 'whistle' marker (x 0.5, y 23.4, z -21.7).
5. LIGHT CROSS-BAR, y 25.8: a black cross-bar on the column reaching x ±2.4 with diagonal braces down to the column, carrying lamp housings: red all-round lamps at the bar ends and white lamps inboard (as in the picture).
   - 'mastheadFwd' marker (x 0, y 26.4, z -21.55): white masthead lamp on a bracket on the column FRONT, above the cross-bar.
   - RAM all-round lights on the column's AFT face, in one vertical line, 2 m apart: 'ramTop' red (x 0, y 27.4, z -20.45), 'ramMid' white (x 0, y 25.4, z -20.45), 'ramBottom' red (x 0, y 23.4, z -20.45).
6. TOP PLATFORM ("crow's nest"), y 28.0: square black platform about 2.8 m x 2.8 m on knee brackets, grating, a tall railing cage round it (top rail 1.1 m), hatch for the ladder.
   - YARD ARM across the top platform at y 28.4 reaching x ±3.6, with diagonal braces, and STAYS: thin wire stays from each yard-arm end and from the top-platform corners down to the roof edges / mast-house corners (about 8 wires in total, like the picture).
   - 'dgps1' (x -3.3, y 28.85, z -21.0) and 'dgps2' (x +3.3, y 28.85, z -21.0): white GNSS mushroom domes on short poles on the yard-arm ends.
   - 'anemo1' (x -1.7, y 29.9, z -21.0) and 'anemo2' (x +1.7, y 29.9, z -21.0): wind sensors on L-shaped arms reaching out past the railing, each a combined VANE + CUP type as in the picture: child 'cups' (3 cups on arms, spins) and child 'vane' (tail vane, turns). They must be higher than everything except the topmast and whips.
   - TOPMAST: a thin black pole from the top platform up to y 32.0 with a small platform/cross at y 30.8, small white lamps and a lightning rod at the tip.
   - Small white AIS/GPS/compass domes and short antennas on the top-platform railing posts, and 2-3 thin whip antennas (2-3 m) on the platform.
7. ON THE ROOF AROUND THE MAST (like the picture):
   - 2 satcom RADOMES: white spheres about 1.6 m diameter on tall white tapered pedestals, at x ±5.6, z -26.5, sphere top at about y 20.3, with a small step/ladder at the base.
   - 3 SEARCHLIGHTS on white tripods at the roof front: x 0 and x ±6.8 at z -29.7, lamp at about y 17.9.
   - 'fanbeam' (x 0, y 17.15, z -30.1) stays at the roof front, on a pedestal in front of the centre searchlight (move that searchlight to x 1.2 if they clash), child 'head'.
   - EXHAUST CASING aft on the starboard side (x 5.2, z -11.5): white box casing about 3.0 x 3.0 m, 2.8 m high, with 2-3 black exhaust pipes coming out of its top and bending aft (as in the picture), rain caps. A matching smaller one on the port side is fine.
   - 2 tall whip antennas (6-8 m, thin white) at the roof's aft corners, and 1-2 on the mast-house roof.
   - 'standardCompass' (x 0, y 16.54, z -27.6): magnetic compass binnacle with hood, between the mast house and the Fanbeam.
   - 'dpAlertLamps' (x -6.8, y 17.0, z -28.6): green / yellow / red DP status lamp column.
   - Handrails (2 rails, stanchions 1.5 m, toe board) round the whole roof edge with gaps where ladders arrive; grey non-slip deck paint on the roof.

WORK IN 3 REPLIES, one at a time, complete files every time:
- REPLY 1: mast house + mast column + ladder + all four platforms + yard arm + topmast + stays (structure only, no sensors yet). Send monkeyIsland.js (and superstructure.js if changed).
- REPLY 2: everything on the mast: radar1, radar2 (with 'antenna'), dgps1/2, anemo1/2 (with 'cups' and 'vane'), all lamps and markers (mastheadFwd, RAM, whistle), domes and small antennas, userData.update(dt). Send monkeyIsland.js.
- REPLY 3: everything on the roof: radomes, searchlights, fanbeam, exhaust casing(s), whips, standardCompass, dpAlertLamps, roof handrails and deck paint. Send monkeyIsland.js (and materials.js if changed).

Start with REPLY 1 only.
