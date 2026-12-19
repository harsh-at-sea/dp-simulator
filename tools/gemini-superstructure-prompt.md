Hull is finished (shape, fittings and paint). Next part: the ACCOMMODATION and BRIDGE (the "superstructure"). This is the most important visual part, so read all of this first.

Photos: my reference ship again (real photos enhanced by AI — ignore any garbled text). Build the deckhouse, the accommodation block and the bridge (wheelhouse) ONLY.
Do NOT build:
- the MAST and anything on it (DGPS antennas, wind sensors, radars, radomes, whip antennas, horn, masthead light, red-white-red all-round lights),
- the MONKEY ISLAND (the deck on top of the bridge roof) and anything on it (Fanbeam, DP alert lamps, compass, handrails, exhaust uptakes),
- the cranes, rescue boat, davit or cargo.
Those are separate parts later.
First describe what you see on the accommodation and bridge, then give me a part list and plan (no code yet). Wait for my OK.

=====================================================================
FILES
=====================================================================
  tools/ship/superstructure.js  <- createSuperstructure(options), group 'superstructure' (assembles)
  tools/ship/accommodation.js   <- deckhouse with the rescue-boat recess, accommodation tiers
  tools/ship/bridge.js          <- wheelhouse, windows, wings, consoles inside, plain roof
Add createSuperstructure to tools/shipPartsModel.js by pasting ONE line — do not replace the file.
Import from ./hullShape.js: getHalfBreadthAt(z, y), getDeckHalfBeam(z), getDeckY(z), HULL_DIMS —
so every outer wall fits the hull exactly.

=====================================================================
AXES AND ORIGIN — SAME AS THE HULL
=====================================================================
- Y up, -Z = BOW, +Z = stern, +X = STARBOARD, metres.
- Origin = MIDSHIPS, CENTRELINE, WATERLINE (exactly like createHull), so the
  superstructure sits on the hull with no moving. Cargo deck y = 2.0 (aft of
  z = -8), forecastle deck y = 4.8 at z = -8 rising to 6.3 at the stem.
- My viewer shows your superstructure ON my hull (key H hides the hull).

=====================================================================
LAYOUT (scaled from the photos to my 80 m ship — keep these numbers)
=====================================================================
Deck heights above the waterline: A deck 4.8 (forecastle), B deck 7.6, C deck 10.4,
BRIDGE DECK 13.2, bridge roof about 16.3. Each deck 2.8 m.

1. DECKHOUSE aft of the forecastle step, on the cargo deck, z = -1.5 to z = -8:
   two decks high (y 2.0 to 7.6), its top an open deck (green/grey non-slip
   with handrails) like the photo.
   - RESCUE BOAT RECESS in its STARBOARD side, like the photo: an opening in
     the side wall from z -2.5 to z -8.0, floor y 3.2, 3.0 m high, 4.5 m deep
     inboard, open to the sea (no wall), steel floor with a cradle spot.
     Empty marker 'frcRecess' at the centre of the recess floor.
   - Leave the cargo deck aft of z -1.5 completely clear.
2. ACCOMMODATION BLOCK from z -8 forward to about z -31:
   - The lower two decks (y 4.8 to 10.4) have their outer walls FLUSH with the
     hull side (the shell continues straight up), painted RED like the hull,
     with rows of square portholes/windows and doors, like the red front of
     the photo ship. Follow getDeckHalfBeam(z) so the walls follow the hull
     curve into the bow.
   - C deck (y 10.4 to 13.2) WHITE, set in about 0.8 m from the side, with
     windows and an open deck around it.
   - The front of the block slopes down to the bow with a WHITE sloping top
     (the white "bow top" in the photo), from the bridge front down to the
     forecastle near the stem.
3. BRIDGE (wheelhouse) on top: bridge deck y 13.2, from z -12 to z -29.4,
   about 15 m wide, WRAP-AROUND windows (front raked outwards at the top,
   sides, and AFT windows looking down onto the cargo deck), thin mullions,
   BRIDGE WINGS reaching out to about x ±9.3 at the front with solid bulwarks.
   - ROOF: a plain, closed, flat white roof with a sun-visor overhang, and
     NOTHING on top of it. Empty marker 'monkeyIsland' at the centre of the
     roof top surface (where the mast part will stand later).
   - Sidelights on the bridge wings: meshes 'sidelightPort' (red) and
     'sidelightStbd' (green), with screens so they show the right sector.
   INSIDE (the simulator has cameras in here, so it must look right):
   - Forward conning console along the front windows (top at 0.8 m above the
     bridge deck) with 3 screens, and 2 chairs.
   - AFT DP STATION: a console along the aft windows with 3 screens facing
     FORWARD (the DPO sits facing aft) and a joystick box, 2 chairs.
   - Every screen surface uses ONE shared material with material.name =
     'consoleScreen' (I put the live DP display on it).
   - Camera markers (empty Object3D, I put my cameras here):
     'bridgeEye'  at x 0, y 13.2 + 1.75, z -27.4 (officer at the forward console)
     'aftDpEye'   at x 0, y 13.2 + 2.1, z -13.6 (DPO at the aft DP station)
4. Deck FLOODLIGHT positions on the aft face of the bridge looking down at the
   cargo deck: markers 'floodlightPort', 'floodlightStbd'.
5. Stairs and ladders between decks on the aft face, handrails on every open
   deck edge, doors, lifebuoys, a few vents.

Markers needed (exact names): frcRecess, bridgeEye, aftDpEye, sidelightPort,
sidelightStbd, floodlightPort, floodlightStbd, monkeyIsland.

=====================================================================
RULES
=====================================================================
- Three.js 0.160.0, only 'three' and 'three/addons/utils/BufferGeometryUtils.js'.
- Returns a THREE.Group named 'superstructure'. No scene, renderer, camera, lights or loop.
- MeshStandardMaterial only. All window glass uses ONE material with
  material.name = 'windowGlass' (I light the windows at night).
- Triangle budget: under 70,000. Use InstancedMesh for repeated windows,
  portholes, handrail posts, stair treads.
- Nothing may stick out through the hull or below the decks. Lowest point = the decks.
- Mark every guessed size // GUESS. Complete files only, one per reply if long.
- Build the SHAPE first with plain colours (red, white, grey, glass); detail
  and weathering come later. Faces must point outward (check from all sides
  and from inside the bridge).
