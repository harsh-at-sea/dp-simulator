The hull and superstructure of MV AEMA are finished. Now we bring the two cranes up to the same detail level and build the fast rescue craft (FRC) and its davit. I have attached the CURRENT files: subseaCrane.js, provisionCrane.js, materials.js and accommodation.js. Start from these attached files, not from your earlier replies — they contain fixes made by me and by Claude. Keep all existing code and comments unless a step below says to change it.

Work in the replies below, IN ORDER, one reply at a time, complete files every time. Mark guesses // GUESS.

COMMON RULES
- Three.js 0.160, ES modules, only 'three' and 'three/addons/utils/BufferGeometryUtils.js' imports, MeshStandardMaterial only, materials from createShipMaterials() (add new ones there if needed).
- Axes: Y up, -Z = bow, +X = starboard, metres. Each part's origin is at the foot of the part on the deck (centre of the pedestal / cradle / davit base).
- InstancedMesh for every repeated item (bolts, rungs, stanchions, rollers), mergeGeometries for static parts with the same material.
- Moving parts are named child groups; every rotation must keep attached parts (rams, wires, hoses, hook) correct — do that in crane.userData.update() / davit.userData.update().
- Nothing may pass through another part. Faces point outward. No two surfaces in the same place.
- Tell me the triangle count after each reply.
- Triangle budgets: subsea crane 40,000; provision crane 20,000; rescue boat 20,000; davit 10,000.

WHERE THEY GO ON THE SHIP (so you know what is around them)
- Subsea crane: port side of the cargo deck, pedestal centre x -5.6, z +24, on the deck (y 2.0). The bulwark inner face is at about x -8.7. Folded: main boom points forward along the port side, jib folded under it, resting on the boom rest at about z +3.
- Provision crane: on the deckhouse top (y 7.92) at x 2.6, z -4.2 (marker 'provisionCraneSpot'). The accommodation aft wall is at z -8.0, a balcony at y 10.4 runs across it (z -7.95..-6.4), and stairs arrive at x 0.8..1.9 / z -1.5 and x 5.6..8.2 / z -7.4..-6.4. Parked, the boom must point AFT (default slewAngle = Math.PI) and the whole crane must stay inside x 1.2..4.2, z -5.6..+1.5, y below 13.
- FRC + davit: inside the starboard recess of the deckhouse. Recess: floor y 3.2, ceiling y 6.2 (only 3.0 m high), from z -8.0 to -2.5 (5.5 m long), from the ship's side x 9.0 inboard to x 4.5. Marker 'frcRecess' (cradle centre) at x 6.75, y 3.2, z -5.25; marker 'frcDavitSpot' at x 8.25, y 3.2, z -7.15.

======================================================================
REPLY 1 — SUBSEA CRANE DETAIL (subseaCrane.js)
======================================================================
Keep my fixes: box-boom side cheeks rotateY(+PI/2); 'luffRam' re-aimed in userData.update(); hook on 'hookHang' kept vertical; boom rest placed by computation; jibFoldAngle -2.7; SWL 100 t @ 12 m.
1. WINCH: move the black winch drums off the top of the crane house. On a real offshore AHC crane the main winch sits at the BACK of the crane house, inside a casing with an access door, or on the slewing platform behind the cab. Build a winch casing at the rear of the house with louvred vents, a door and a handrail on top.
2. WIRE ROPE REEVING: a wire from the winch drum, up over a sheave at the main boom heel, along the boom, over sheaves at the knuckle and the jib tip, down to the hook block. Two falls to a proper hook block (sheave block + swivel + hook with safety latch, yellow/black striped). Update the wire in userData.update() when boom/jib move.
3. BOOMS: tapered box sections (deeper at the root), plate seams, lifting lugs, hydraulic HOSE BUNDLES along the boom with clamps every 1 m, walkway with handrail along the top of the main boom, 2 FLOODLIGHTS under the main boom, a camera and lamp at the jib tip.
4. CRANE HOUSE + CAB: cab with framed windows (front + side + roof window), wipers, door, sunshade, operator seat with joystick armrests visible inside; ladder and handrails up to the house roof; machinery hatches; anti-collision light on top; "AEMA" and SWL plates.
5. PEDESTAL + SLEW RING: slewing ring with a ring of bolts (instanced), gear rim, pedestal door, caged ladder from the deck to the platform, platform with grating and handrails, red/yellow hazard bands at the base.
6. BOOM REST: proper A-frame post with a rubber saddle and a lashing.
Send the complete subseaCrane.js (and materials.js if changed).

======================================================================
REPLY 2 — PROVISION CRANE DETAIL (provisionCrane.js)
======================================================================
Keep my fixes: cheeks rotateY(+PI/2); rams with updateBetween(anchorParent, anchor, attachParent, attach); hook parts in 'hookBlock' with hookDrop; mainBoomPitch 0.55.
1. Default slewAngle = Math.PI (parked pointing aft). Keep it inside the box given above.
2. Same level of detail as the subsea crane, scaled down: wire from the winch over the jib tip sheave to the hook block, hose bundles, control stand with levers at the pedestal (no cab — provision cranes are run from a control stand), slewing ring with bolts, foundation plate with bolts, SWL 10 t @ 10 m plate, hazard bands, a small boom rest or hook stowage point on the deckhouse top that the folded jib sits on.
Send the complete provisionCrane.js.

======================================================================
REPLY 3 — FAST RESCUE CRAFT (new file rescueBoat.js, createRescueBoat())
======================================================================
Group 'rescueBoat', origin = centre of the keel bottom (it sits on the recess cradle at 'frcRecess').
- Size: it must fit the 5.5 m recess with clearance, so LENGTH 5.0 m, beam 2.1 m (GUESS, a compact FRC).
- Rigid hull (orange GRP, deep-V bottom with spray rails) + inflatable/foam COLLAR all round (dark grey/orange, round section, slightly raised at the bow), rub strake, grab lines with loops along the collar.
- Console amidships with a small windscreen, steering wheel, throttle lever, compass; 2-3 jockey seats behind it; A-frame/radar arch aft with a navigation light, a flashing light and a radar reflector.
- Outboard engine on the transom (or a waterjet unit), with cowling and propeller.
- SINGLE-POINT LIFTING FRAME (4 slings to a top ring above the centre of gravity) — the davit hook connects here; marker 'liftPoint' at the ring.
- Self-righting bag on the arch, painter line at the bow, boarding ladder, retro-reflective tape, name "AEMA FRC" on both bow sides.
- Also update the recess cradle pads in accommodation.js only if needed so the keel sits on them.
Send rescueBoat.js and the updated shipPartsModel.js export line.

======================================================================
REPLY 4 — FRC DAVIT (new file rescueDavit.js, createRescueDavit())
======================================================================
Group 'rescueDavit', origin = centre of the base on the recess floor at 'frcDavitSpot'.
- Single-arm, luffing (knuckle) hydraulic FRC davit that FITS UNDER THE 3.0 m RECESS CEILING when stowed: base + slewing column, arm folded inboard over the boat's lift point. Child groups: 'slew', 'arm' (and 'outerArm' if knuckle), 'hook'.
- Hydraulic luffing cylinder (re-aimed in userData.update()), winch with wire over the arm-tip sheave to a shock-absorbing hook block, painter boom or bracket, control box with levers and an emergency stop.
- userData.update() and a helper option deploy (0 = stowed over the boat, 1 = arm swung/luffed out through the opening so the hook hangs ~1.5 m outside the ship's side). In the stowed state the hook sits right above the boat's 'liftPoint' when both are placed at their markers.
Send rescueDavit.js and the updated shipPartsModel.js.

Start with REPLY 1 only.
