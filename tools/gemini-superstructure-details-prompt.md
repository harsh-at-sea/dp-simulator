The accommodation and bridge SHAPE is close, but the model looks plain and has a few shape errors. Now we fix the shape and then add DETAIL — the details are what make the ship look real. Work through the replies below IN ORDER, one reply at a time, complete files every time. Keep everything that already works (layout, markers, flush red walls, rescue-boat recess, materials 'windowGlass' and 'consoleScreen').

IMPORTANT — keep my changes: in bridge.js the window glass has opacity 0.22, side THREE.DoubleSide, depthWrite false (the cameras look out through it). Do not undo that.
Still do NOT build the mast or the monkey island (nothing on top of the bridge roof except a plain roof surface and the 'monkeyIsland' marker).

Detail files (to keep files short):
  tools/ship/accommodationDetails.js  <- addAccommodationDetails(group)
  tools/ship/bridgeDetails.js         <- addBridgeDetails(group)
called from superstructure.js. Use InstancedMesh for every repeated item (stanchions, treads,
windows, bolts, brackets, vents, lamps) and mergeGeometries for static parts that share a material.
Triangle budget for the whole superstructure: up to 120,000. Mark guesses // GUESS.

======================================================================
REPLY 1 — SHAPE FIXES (accommodation.js, bridge.js, superstructure.js)
======================================================================
1. BOW TOP: remove the flat inclined plate that runs from the bridge front down to the
   stem — it looks like a ramp and is not what the photo shows. In the photo the bow is an
   ENCLOSED FORECASTLE: the red flush walls continue all the way forward to the stem at
   full height, and their top is a WHITE ROOF DECK seen from above as a "V" (bird's-eye
   photo). Build it like that:
   - Red flush side walls (getDeckHalfBeam(z), from the bulwark top up) continue from
     z -31 forward to the stem, their top edge at y = 10.4 at z -29.4 rising gently with
     sheer to about y = 11.2 at the stem (GUESS).
   - The roof of this forward part is a white deck, nearly flat (slight camber, slight
     rise forward), following the V-shaped bow outline in plan, with a rounded white
     edge (bull-nose / coaming, radius ~0.3 m) where it meets the red walls, and
     handrails or a low bulwark along its edge.
   - Two rows of square portholes continue along the red bow walls; the name AEMA stays
     on the hull below them.
   - The front of the bridge (z -29.4) stands on this white deck.
2. ROOF GAP: add a white header band from the window tops up to the roof on all sides of
   the wheelhouse, so the roof does not float.
3. BRIDGE FURTHER AFT: aft wall at z = -8.4 (right above the aft bulkhead at z = -8.0) so
   the DPO looks straight down onto the cargo deck. No open deck behind the bridge. Aft
   windows full height (sill 0.85 m). Aft DP console along the aft windows (screens facing
   forward, joystick box, 2 chairs). Markers: 'aftDpEye' x 0, y 15.3, z -9.8;
   'floodlightPort' / 'floodlightStbd' at x -5.8 / +5.8, y 13.0, z -8.2.

======================================================================
REPLY 2 — WALLS AND WINDOWS (accommodationDetails.js)
======================================================================
- Windows are NOT flat dark rectangles: each window is set INTO the wall (recess
  5-8 cm deep) with a frame (rounded corners, 4 cm profile), the glass inside, and a
  small RAIN EYEBROW / drip strip above it. Rectangular windows on the white C deck,
  square windows and round PORTHOLES (rim + bolt ring) on the red decks, like the photo.
- Plate SEAMS (weld lines) on all walls: horizontal at each deck level, vertical every
  ~2.4 m, as thin raised lines.
- Vertical STIFFENERS (flat bars) on exposed flat bulkheads (aft faces, deckhouse).
- Rounded vertical corners where two walls meet (radius ~0.25 m), not sharp box edges.
- Deck-edge DRIP RAILS / gutters at every deck edge, and small scupper pipes.
- CABLE TRAYS and a few PIPES (fire main red, other services grey) running along the
  aft walls with brackets every ~1 m, JUNCTION BOXES.

======================================================================
REPLY 3 — AFT FACES OF THE DECKHOUSE AND ACCOMMODATION (accommodationDetails.js)
======================================================================
- WATERTIGHT DOORS on every deck level of the aft faces: door leaf with a small window,
  6 dog handles (clips) on the edge, 3 hinges, raised frame and a COAMING (sill 0.3 m).
- EXTERNAL STAIR TOWERS on both sides of the aft face, zig-zagging between every deck
  (cargo deck -> deckhouse top -> B deck -> C deck -> bridge deck): stringers (channel
  section), open grating treads, handrails on BOTH sides, landings with grating floors,
  kick plates.
- LIFEBUOYS in holders on each deck (orange ring with white bands and grab line), two
  of them with a light and smoke signal canister.
- FIRE EQUIPMENT: red FIRE HOSE BOXES with door handles, FIRE HYDRANTS with valve
  wheels on the deck, red extinguisher boxes.
- LIGHTS: caged BULKHEAD LAMPS by every door, FLOODLIGHTS on brackets on the aft face
  of the bridge pointing down at the cargo deck (at the floodlight markers), a CCTV
  camera and a LOUDSPEAKER.
- SIGNS: small rectangular panels (MUSTER STATION, LIFEJACKETS, NO SMOKING, emergency
  exit arrows) as CanvasTexture plates, IMO-style green/white and red/white.
- VENTILATION: louvred vent boxes on the walls, MUSHROOM VENTS and GOOSENECK air pipes
  on the decks, two air-conditioning condenser units with fan grilles.

======================================================================
REPLY 4 — OPEN DECKS AND TOPS (accommodationDetails.js)
======================================================================
- HANDRAILS on EVERY open deck edge (deckhouse top, B-deck walkway, forecastle roof, bridge
  wings): top rail and two mid rails (tube), stanchions every 1.5 m, TOE BOARD at the
  bottom, gates at stair openings.
- DECK SURFACES: green non-slip paint on walkways with YELLOW edge lines and walkway
  markings (CanvasTexture), grey steel elsewhere, small drain holes.
- DECKHOUSE TOP: 2 LIFERAFT CANISTERS on each side in cradles with hydrostatic release
  and lashing straps (white canisters, orange top); a raised HATCH with handwheel; 2
  mushroom vents; a foundation plate + bolt ring on the STARBOARD side for the provision
  crane, with an empty marker 'provisionCraneSpot' at its centre (I place the crane there).
- B-DECK WALKWAY: lifebuoy, emergency locker, a few vents, deck lights on short posts.
- FORECASTLE ROOF (white V deck): low coaming, handrails, 2 vents, a small hatch, deck
  light posts.

======================================================================
REPLY 5 — RESCUE BOAT RECESS (accommodationDetails.js)
======================================================================
- Yellow/black HAZARD STRIPES around the opening edges, black rubber D-FENDERS on the
  opening sides and sill, 2 floodlights in the recess ceiling, a hose reel and a cabinet
  on the back wall, a removable GUARD CHAIN across the opening, a boarding ladder
  stowed on the side wall, signage "FAST RESCUE CRAFT".
- Empty marker 'frcDavitSpot' on the recess floor next to the opening (the davit stands
  there later); keep 'frcRecess' at the cradle.

======================================================================
REPLY 6 — BRIDGE OUTSIDE (bridgeDetails.js)
======================================================================
- Window FRAMES with rounded corners and thin mullions; PANTOGRAPH WIPERS on the front
  windows (arm + blade); a SUN VISOR with brackets; rain gutter at the roof edge.
- BRIDGE WINGS: wing DOORS into the wheelhouse (sliding or hinged, with windows), wing
  CONSOLE (small console with a joystick and screen at the front of each wing), grating
  floor, solid bulwark with a cap rail, SEARCHLIGHT on each wing, the sidelights with
  their screens (keep 'sidelightPort' / 'sidelightStbd').
- A few vents and a whistle/air horn bracket on the bridge FRONT (not on the roof).

======================================================================
REPLY 7 — BRIDGE INSIDE (bridgeDetails.js) — the cameras look at this, so it matters
======================================================================
- FORWARD CONNING CONSOLE: sloped console top, 3 screens in bezels (consoleScreen),
  rows of small buttons/knobs (instanced), a STEERING STAND with a small wheel / tiller
  in the centre, engine/thruster LEVERS, a phone handset, 2 high chairs with armrests.
- AFT DP STATION: DP console with 3 screens (consoleScreen) facing forward, JOYSTICK
  with a round knob on a base, a keyboard and trackball, an alarm panel with small
  coloured lamps, 2 chairs.
- OVERHEAD CONSOLE above the front windows with small instrument displays (wind, speed,
  rudder/thruster angle) and a clock.
- CHART TABLE with drawers and a lamp, a radar display stand, a small sofa/bench,
  a coffee table at the back, a door to the stairs.
- CEILING PANELS and recessed lights, floor with a dark rubber mat.

======================================================================
CHECK BEFORE EVERY REPLY
======================================================================
- Complete files, only 'three' and BufferGeometryUtils imports, MeshStandardMaterial only.
- Everything sits ON a surface (no floating parts), nothing sticks through the hull,
  no double surfaces in the same place (they flicker), faces point outward.
- All markers still present: frcRecess, frcDavitSpot, provisionCraneSpot, bridgeEye,
  aftDpEye, sidelightPort, sidelightStbd, floodlightPort, floodlightStbd, monkeyIsland.
- Tell me the triangle count after each reply.

Start with REPLY 1 only.
