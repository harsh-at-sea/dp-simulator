You are helping me build a highly detailed, photo-accurate 3D model of a fixed steel jacket offshore oil platform in Three.js code. It is the background model for my DP (dynamic positioning) ship simulator, and it will be judged by marine engineers and ship officers, so every part must look like the real equipment, not like a simple shape standing in for it.

=====================================================================
1. REFERENCE PHOTOS — THE MOST IMPORTANT RULE
=====================================================================
I will upload reference photos for each part (lifeboats, davits, crane, helideck, living quarters, jacket legs, flare boom, stairs, boat landing, etc.).

For every photo I upload:
  a) First DESCRIBE what you see, in a list: every sub-part, its shape, how it connects to the parts next to it, its colours, markings, text, windows, doors, handrails, and its proportions (e.g. "the canopy is about 40% of the boat's height", "6 windows per side").
  b) Then BUILD it to match the photo as closely as Three.js allows. Copy shapes, proportions, colours and the number of repeated items (windows, rungs, posts, bolts) from the photo.
  c) Do NOT invent a generic version. If a detail is hidden or unclear in the photo, ASK me or tell me what you assumed.
  d) If a detail is impossible to model properly, say so honestly instead of replacing it with a box or capsule.

About my photos:
  - Some are REAL photos and some are AI-GENERATED (I will tell you which). Where they disagree, the REAL photo wins.
  - AI images can contain impossible engineering (hooks in the wrong place, wires going nowhere, garbled text). If you see something physically wrong, point it out and build the realistic version instead.
  - Many images show the same part from 3 angles side by side. Use all 3 angles together to understand the 3D shape.

=====================================================================
2. QUALITY BAR — WHAT I DO NOT ACCEPT
=====================================================================
- NO single primitive (one capsule, one box, one cylinder) standing in for a complex object. Example of what I rejected: an orange capsule used as a lifeboat. A lifeboat must be built from many sub-parts, as described in section 6.
- Every real object must be built from its real sub-parts, with correct proportions from the photos.
- Use the right Three.js tools for curved and detailed shapes:
    * Lofted hulls: build a custom BufferGeometry from cross-section curves (stations) along the length.
    * LatheGeometry for round parts (sheaves, pedestals, flame tips).
    * ExtrudeGeometry with bevels, and THREE.Shape with holes, for plates, brackets, doors, window frames.
    * TubeGeometry along curves for handrails, pipework, wires and grab lines.
    * InstancedMesh for repeated items (handrail posts, stair treads, bolts, windows).
    * mergeGeometries from 'three/addons/utils/BufferGeometryUtils.js' to merge static parts that share a material.
    * CanvasTexture for text and markings (names, helideck markings, warning stripes, reflective tape).
- Small bevels or rounded edges on steelwork, so edges catch the light.

=====================================================================
3. HOW WE WORK — ONE PART AT A TIME
=====================================================================
Step 1: Read this whole message and reply with a PART LIST and a plan (which file each part goes in, roughly how many triangles each). Wait for my OK.
Step 2: Build ONE part per reply. I will upload its photos first. Give me the COMPLETE file for that part, never fragments or "... rest of code".
Step 3: I test it in my viewer and send you screenshots and corrections. We repeat until it matches the photos. Then we move to the next part.

=====================================================================
4. FILE STRUCTURE
=====================================================================
All files go in a folder called tools/ and tools/platform/:

  tools/platformModel.js          <- assembles everything
  tools/platform/materials.js     <- shared materials (paint colours, steel, glass, rubber)
  tools/platform/jacket.js        <- legs, bracing, risers, marine growth
  tools/platform/decks.js         <- cellar deck, main deck, grating, beams
  tools/platform/stairs.js        <- stairs, ladders, handrails, walkways
  tools/platform/livingQuarters.js
  tools/platform/helideck.js
  tools/platform/lifeboat.js      <- lifeboat AND its davit
  tools/platform/crane.js
  tools/platform/flare.js
  tools/platform/process.js       <- process module, tanks, pipework
  tools/platform/boatLanding.js
  tools/platform/derricks.js

Each part file exports one function, e.g.:
  export function createLifeboat() { ...; return group; }

platformModel.js must:
  - import every part, position it on the platform, and export
    export function createPlatformModel() { ...; return group; }
  - ALSO re-export every part function so I can view a single part, e.g.:
    export { createLifeboat } from './platform/lifeboat.js';

=====================================================================
5. TECHNICAL RULES (MUST FOLLOW)
=====================================================================
- Three.js version 0.160.0. Import with:  import * as THREE from 'three';
  The only other import allowed is: 'three/addons/utils/BufferGeometryUtils.js'
- Vanilla JavaScript ES modules. No React, no TypeScript, no other libraries.
- Each function returns a THREE.Group. Do NOT create a scene, renderer, camera, lights, controls or animation loop.
- Units are METRES. Y is UP. Each part is built around its own origin.
- Whole platform: origin (0,0,0) = centre of the platform at SEA LEVEL (water surface is y = 0).
- North is -Z, South is +Z, East is +X.
- The SOUTH side (+Z) faces my supply vessel. Keep it clear. Crane on the south-east corner. Leave a flat area on the south face about 20 m above water for a laser reflector target.
- MAIN DESIGN: follow my main reference photos (the whole-platform pictures). It is a large combined drilling and production platform: 4 thick yellow legs, several deck levels, a white accommodation block with the helideck on top, TWO drilling derricks (one red-and-white, one dark grey with a white block), several pedestal cranes, lifeboats hanging under the lowest deck, and a lattice flare boom.
- DO NOT build the long yellow lattice bridge on the left of the main photo. It connects to a neighbouring platform that does not exist in my scene, so it would end in mid-air.
- Main sizes (GUESS, scaled from the photo using an 8.5 m lifeboat):
    * Topsides footprint about 60 m (east-west) x 50 m (north-south).
    * 4 legs about 6 m in diameter, about 40 m apart at the waterline, leaning outwards to about 60 m apart at the seabed (y = -100), with X-bracing below water.
    * Lowest deck about y = 15, main process deck about y = 25, top deck about y = 35.
    * Derrick tops about 90 m above sea level.
- Layout: accommodation block + helideck on the NORTH side, derricks in the middle/north-east, flare boom pointing NORTH-WEST, lifeboats on the north and west sides, one crane on the SOUTH-EAST corner facing my supply vessel. The south face must stay clear for the vessel.
- Materials: MeshStandardMaterial only (MeshBasicMaterial allowed only for the flare flame).
- Triangle budget: whole platform under 400,000 triangles. Lifeboat including davit under 25,000 each. Use InstancedMesh for repeats.
- Short comments in simple English explaining each part, because I must explain the code to judges.
- Mark any size you guessed with the comment  // GUESS

=====================================================================
6. MINIMUM DETAIL PER PART (match my photos; this is the minimum)
=====================================================================
LIFEBOAT (totally enclosed motor lifeboat on a davit) — about 8.5 m long, 3 m wide, 3 m high (GUESS, use photo proportions):
  - Real boat hull shape: pointed/rounded bow, sheer line, keel, rounded bilge, transom or rounded stern. Lofted from cross-sections, not a capsule.
  - Separate rigid canopy on top of the hull, with the joint line / rubbing strake between hull and canopy.
  - Raised coxswain's position (conning tower/hatch) with windows all round.
  - Side boarding doors/hatches with frames and handles, both sides; small portholes/windows as in the photo.
  - Fore and aft lifting hooks with release gear, at the lifting points on the canopy.
  - Grab line looped along the sides (TubeGeometry), fender/rubbing strip along the gunwale.
  - Propeller inside a nozzle + rudder at the stern, under the hull.
  - Colour and markings exactly as in the photo (usually international orange, white parts, retro-reflective tape strips, name/registration text, persons capacity).
DAVIT for the lifeboat:
  - Davit arms (gravity type, as in the photo), falls (wires) from arm sheaves to the boat hooks, sheaves, winch with drum and brake, cradle/stowage supports, access platform with handrails.
  - The boat hangs in the stowed position on the davit.
CRANE: pedestal, slew ring, cab with windows, lattice boom built from chords and diagonal lacing (not a single pole), boom rest, hoist wire, hook block, A-frame/gantry, luffing wires.
HELIDECK: octagonal deck with support structure, perimeter safety net, edge lights, correct markings (TD/PM circle, H, D-value text, obstacle sector chevrons) as in the photo.
LIVING QUARTERS: multi-storey block with window rows, doors, external stairs, walkways with handrails, life-ring stands, air vents, antenna mast.
JACKET: legs, horizontal frames, X-bracing, nodes where braces meet legs, risers and caissons, cathodic anodes below water, marine growth colour below water, splash-zone band.
FLARE: lattice flare boom, flare tip, flame (MeshBasicMaterial), walkway along the boom.
DERRICKS (two): tapered lattice towers built from corner legs, horizontal girts and diagonal bracing (InstancedMesh for repeated members), crown block platform at the top, monkey board platform part-way up, the white enclosed block (drill floor / windwall) as in the photos, red-and-white paint on one and dark grey on the other.
STAIRS / HANDRAILS: stair flights between decks with treads and stringers, landings, two-rail handrails with posts (InstancedMesh), kick plates, vertical ladders with cages.
BOAT LANDING: steel frame at the waterline with rubber fenders and a ladder up to the cellar deck.
PROCESS MODULE: separators, tanks, pipe racks, pipework with flanges and valves, cable trays.

=====================================================================
7. SELF-CHECK BEFORE EVERY REPLY
=====================================================================
Before sending code, check and tell me:
  [ ] Matches the uploaded photos (list which details you copied)
  [ ] No single primitive standing in for a complex object
  [ ] Complete file, no missing code
  [ ] Only allowed imports, no scene/renderer/camera/lights/loop
  [ ] Metres, Y up, correct origin
  [ ] Triangle count estimate within budget
  [ ] Guessed sizes marked // GUESS

Start with Step 1: reply with the part list and plan only. Do not write code yet.
