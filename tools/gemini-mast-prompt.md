MV AEMA's hull, superstructure, crane and rescue boat are finished. Now build the MAST and the MONKEY ISLAND (the bridge roof deck and everything on it). This part matters most for the simulator: the DP sensors (DGPS, wind sensors, Fanbeam) and the navigation lights are read from the markers you place here. I have attached the CURRENT files: bridge.js, bridgeDetails.js, superstructure.js and materials.js. Start from them and keep all existing code and comments.

Work in the replies below, IN ORDER, one reply at a time, complete files every time. Mark guesses // GUESS.

COMMON RULES
- Three.js 0.160, ES modules, only 'three' and 'three/addons/utils/BufferGeometryUtils.js' imports, MeshStandardMaterial only, materials from createShipMaterials() (add new ones there if needed). No lights or cameras in the model — only marker Object3Ds; the simulator adds the real lamps at the markers.
- New file tools/ship/monkeyIsland.js exporting addMonkeyIsland(superstructureGroup). Call it from superstructure.js after addBridgeDetails(group). SAME origin as the hull and superstructure: midships, centreline, waterline. Axes Y up, -Z = bow, +X = starboard, metres.
- InstancedMesh for every repeated item (stanchions, rungs, bolts, grating bars), mergeGeometries for static parts with the same material.
- Moving parts are named child groups (radar antennas turn, anemometer cups spin, Fanbeam head pans); add davit-style userData.update(dt) on the monkey island group that spins radar 'antenna' children (radar1 24 rpm, radar2 22 rpm) and anemometer 'cups' (any speed).
- Nothing may pass through another part. Faces point outward. No two surfaces in the same place.
- Triangle budget 40,000 for the whole monkey island. Tell me the count after each reply.

THE ROOF YOU BUILD ON (from bridge.js)
- Bridge roof top surface at y 16.54, from z -30.5 (front edge, over the sun visor) to z -8.1 (aft edge), x -7.95 to +7.95. Existing marker 'monkeyIsland' at (0, 16.54, -19.3).
- Bridge wings below the roof edges reach x ±9.3 at the front (z about -29.4 .. -25).
- The bridge cameras sit INSIDE the wheelhouse (y 14.95 and 15.3); nothing you build is in their view, but nothing may hang down in front of the windows either.
- No provision crane any more. The subsea crane is far aft (z +24); keep the area above the bridge clear of anything taller than the mast.

WHERE THINGS GO (positions are GUESSES based on real PSVs — keep the marker positions exactly unless a rule below makes it impossible, then tell me)
Mast (black, like the reference photo):
- One main mast on the centreline at z -21.0, standing on the roof: a tapered tubular or lattice pole (or tripod), top of the mast pole at y 26.8.
- Cross trees / yard arm at y 21.2 reaching x ±3.4 with a small grating platform and rail at each end.
- Radar platform on the FRONT of the mast at y 19.4 (grating, rail, ladder rungs on the mast).
- Top cross bar at y 26.2, reaching x ±1.3.
DP sensors (markers exactly at these points, the visible part built around them):
- 'dgps1' (x -3.1, y 21.75, z -21.0) and 'dgps2' (x +3.1, y 21.75, z -21.0): GNSS antennas (white mushroom domes on short poles) on the yard-arm ends, at least 6 m apart.
- 'anemo1' (x -1.1, y 26.75, z -21.0) and 'anemo2' (x +1.1, y 26.75, z -21.0): ultrasonic or cup anemometers on the top cross bar; each has a child group 'cups' (3 cups on arms) that spins. These must be the HIGHEST things on the ship apart from the mast pole tip, so the wind is not shadowed.
- 'fanbeam' (x 0, y 17.15, z -29.9): Fanbeam laser at the FRONT edge of the roof on a short pedestal, clear view forward and to both sides (nothing in front of it), child group 'head' (the scanning head that pans).
- 'radar1' (x 0, y 19.75, z -21.9): X-band scanner, 2.4 m open array on its turning unit on the mast radar platform; child group 'antenna' turns about Y.
- 'radar2' (x 0, y 17.75, z -13.5): S-band scanner, 3.6 m open array on a pedestal on the aft part of the roof; child 'antenna'. Its sweep circle must not hit the mast or anything else.
Navigation lights (COLREG; lamp housings visible, markers at the lamp centres):
- 'mastheadFwd' (x 0, y 23.0, z -21.25) on the mast front, white, 225° arc ahead.
- 'mastheadAft' (x 0, y 25.6, z -9.0): a second, higher masthead light aft (the ship is longer than 50 m, so two are needed and the aft one is at least 4.5 m higher — GUESS position); build a small light post or short aft mast for it.
- RAM all-round lights (restricted in ability to manoeuvre, shown on DP) on the mast's AFT face, 2 m apart vertically: 'ramTop' red (x 0, y 25.4, z -20.7), 'ramMid' white (x 0, y 23.4, z -20.7), 'ramBottom' red (x 0, y 21.4, z -20.7).
- 'dpAlertLamps' (x -6.8, y 17.0, z -29.0): the green / yellow / red DP status lamp column on the front port corner of the roof, visible from the cargo deck and from outside.
- Existing 'sidelightPort' / 'sidelightStbd' stay where they are (bridge wings).
Other items on the roof:
- 'standardCompass' (x 0, y 16.54, z -27.0): magnetic compass binnacle with its hood, on the centreline above the conning position.
- 'whistle' (x 0, y 24.4, z -20.6): air whistle/horn bracket on the mast, pointing forward.
- 2 satcom RADOMES (white spheres on pedestals with a ladder or platform), e.g. at x ±5.5, z -11.0, top at about y 19.5.
- VHF/AIS/NAVTEX whip antennas (thin white rods 2-4 m tall) on the mast cross trees and the roof aft corners.
- 2 EXHAUST/FUNNEL casings at the aft roof corners (x ±6.3, z -9.6), black tops, about 3.5 m above the roof, with exhaust pipes and rain caps — keep them out of radar2's sweep.
- Handrails round the whole roof edge (two rails, stanchions 1.5 m, toe board), a ladder from each bridge wing up to the roof, grating walkways from the ladders to the mast and the radar pedestal, cable trays up the mast.
- Searchlight on the roof front at x ±5 (two), floodlights on the mast pointing aft at the cargo deck.

======================================================================
REPLY 1 — MAST + DP SENSORS (monkeyIsland.js, superstructure.js)
======================================================================
Mast, yard arm and platforms, top cross bar, dgps1/2, anemo1/2 with 'cups', radar1 on its platform with 'antenna', fanbeam with 'head', userData.update(dt), handrails and ladders needed to reach them.

======================================================================
REPLY 2 — LIGHTS + REST OF THE ROOF (monkeyIsland.js)
======================================================================
mastheadFwd, aft light post with mastheadAft, ramTop/Mid/Bottom, dpAlertLamps column, whistle, standardCompass, radar2 pedestal with 'antenna', radomes, whip antennas, exhaust casings, roof handrails and walkways, searchlights, floodlights, cable trays.

Start with REPLY 1 only.
