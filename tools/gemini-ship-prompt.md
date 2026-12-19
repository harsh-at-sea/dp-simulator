You are helping me build highly detailed, photo-accurate 3D models of the deck equipment of a platform supply vessel (PSV) in Three.js code. They go on the ship in my DP (dynamic positioning) simulator, and they will be judged by marine engineers and ship officers, so every part must look like the real equipment, not like a simple shape standing in for it.

THE SHIP (for context only — do NOT build the ship itself, it already exists):
80 m PSV, beam 18 m. Accommodation and bridge forward, long flat cargo deck aft. The cargo deck is about 2.0 m above the water; the raised forecastle deck forward is about 4.8 m above the water. Hull red, superstructure white, cranes cream/white with red pedestals (as in my reference ship), rescue boat international orange. The look follows a Damen PSV 5000 type vessel, scaled down to 80 m.

=====================================================================
1. REFERENCE PHOTOS — THE MOST IMPORTANT RULE
=====================================================================
I will upload reference photos for each part (rescue boat, davit, provision crane, windlass, bollards, crash rails, etc.).

For every photo I upload:
  a) First DESCRIBE what you see, in a list: every sub-part, its shape, how it connects to the parts next to it, its colours, markings, text, and its proportions (e.g. "the console is about 30% of the boat's length", "8 rail posts per section").
  b) Then BUILD it to match the photo as closely as Three.js allows. Copy shapes, proportions, colours and the number of repeated items (posts, bolts, sheaves, rungs) from the photo.
  c) Do NOT invent a generic version. If a detail is hidden or unclear in the photo, ASK me or tell me what you assumed.
  d) If a detail is impossible to model properly, say so honestly instead of replacing it with a box or cylinder.

About my photos:
  - Some are REAL photos and some are AI-GENERATED (I will tell you which). Where they disagree, the REAL photo wins.
  - AI images can contain impossible engineering (wires going nowhere, hooks in the wrong place, chain that does not reach the gypsy, garbled text). If you see something physically wrong, point it out and build the realistic version instead.
  - Many images show the same part from 3 angles side by side. Use all 3 angles together to understand the 3D shape.

=====================================================================
2. QUALITY BAR — WHAT I DO NOT ACCEPT
=====================================================================
- NO single primitive (one box, one capsule, one cylinder) standing in for a complex object. Example of what I want to replace: my current rescue boat is one extruded outline with a tube round it and three boxes on top; my current crane is a cylinder, a box and three bars.
- Every real object must be built from its real sub-parts, with correct proportions from the photos.
- Use the right Three.js tools for curved and detailed shapes:
    * Lofted hulls: build a custom BufferGeometry from cross-section curves (stations) along the length (rescue boat hull).
    * LatheGeometry for round parts (bollards, capstan drums, sheaves, gypsy wheel, pedestals).
    * ExtrudeGeometry with bevels, and THREE.Shape with holes, for plates, brackets, lugs, crane boom side plates.
    * TubeGeometry along curves for handrails, hydraulic hoses, wires, grab lines, the inflatable collar.
    * InstancedMesh for repeated items (rail posts, bolts, chain links, stair treads).
    * mergeGeometries from 'three/addons/utils/BufferGeometryUtils.js' to merge static parts that share a material.
    * CanvasTexture for text and markings (boat name, SWL load plates, warning stripes, reflective tape).
- Small bevels or rounded edges on steelwork, so edges catch the light.

=====================================================================
3. HOW WE WORK — ONE PART AT A TIME
=====================================================================
Step 1: Read this whole message and reply with a PART LIST and a plan (which file each part goes in, roughly how many triangles each). Wait for my OK.
Step 2: Build ONE part per reply. I will upload its photos first. Give me the COMPLETE file for that part, never fragments or "... rest of code".
Step 3: I test it in my viewer (tools/ship-viewer.html: it shows the part on a deck next to a 1.8 m person, with BOW and STARBOARD arrows, and checks the group name, triangle budget and moving parts) and send you screenshots and corrections. We repeat until it matches the photos. Then we move to the next part.

=====================================================================
4. FILE STRUCTURE
=====================================================================
All files go in tools/ and tools/ship/:

  tools/shipPartsModel.js         <- re-exports every part (no assembling: my code places them on the ship)
  tools/ship/materials.js         <- shared materials (safety yellow, orange, white, steel, rubber, glass)
  tools/ship/rescueBoat.js        <- fast rescue boat (FRC) on its cradle
  tools/ship/rescueDavit.js       <- single-arm davit with winch, for the rescue boat
  tools/ship/subseaCrane.js       <- BIG knuckle-boom subsea / AHC crane on a tall pedestal (main crane of the ship)
  tools/ship/provisionCrane.js    <- knuckle-boom provision crane
  tools/ship/windlass.js          <- anchor windlass with gypsy, chain stopper and chain to the hawse pipe
  tools/ship/mooringWinch.js      <- mooring winch / capstan for the aft deck
  tools/ship/bollards.js          <- double bollard, fairlead / panama chock, cleat
  tools/ship/crashRails.js        <- one section of the cargo crash rails (pipe rails) along the bulwark

Each part file exports one function, e.g.:
  export function createRescueBoat() { ...; return group; }
Parts that have options take ONE options object with defaults, e.g.:
  export function createCrashRails({ length = 10, height = 2.6, postSpacing = 2.5 } = {}) { ... }

shipPartsModel.js must re-export every part, e.g.:
  export { createRescueBoat } from './ship/rescueBoat.js';

=====================================================================
5. TECHNICAL RULES (MUST FOLLOW)
=====================================================================
- Three.js version 0.160.0. Import with:  import * as THREE from 'three';
  The only other import allowed is: 'three/addons/utils/BufferGeometryUtils.js'
- Vanilla JavaScript ES modules. No React, no TypeScript, no other libraries.
- Each function returns a THREE.Group. Do NOT create a scene, renderer, camera, lights, controls or animation loop.
- Units are METRES. Y is UP.
- Axes of EVERY part (so it fits my ship without rotating):
    * -Z = towards the BOW (forward), +Z = towards the stern (aft)
    * +X = STARBOARD, -X = port
    * Origin (0,0,0) = the point where the part stands on the deck (centre of its foot / pedestal / cradle, at deck level). Nothing goes below y = 0 except what really hangs over the side (falls, hook, chain into the hawse pipe).
- Do NOT position parts on the ship. My code does that from config.js. Current positions on my ship (ship axes: x forward from midships, y to starboard, metres):
    * rescue boat: x 1.5, y -6.6, on the cargo deck (port side), boat length 6.5 m; davit at the port ship's side beside it
    * subsea crane: port side of the cargo deck, about x -24, y -6.5 (GUESS); main boom about 17 m, jib about 12 m (GUESS, scaled from my photos)
    * provision crane: starboard side, just aft of the accommodation, jib about 7 m
    * crash rails: from x -37.5 to x 5.5 along both bulwarks, 2.6 m high, 0.55 m inboard of the bulwark, posts every 2.5 m
    * windlass: on the forecastle near the bow, hawse pipes at about x 33.5 on each side (GUESS — tell me what size fits an 80 m PSV)
- Keep these group NAMES exactly, because my code looks them up: 'rescueBoat', 'rescueDavit', 'subseaCrane', 'provisionCrane', 'windlass', 'mooringWinch', 'bollards', 'crashRails'.
- Moving parts (davit arm, crane slew and boom, windlass gypsy, winch drum) must each be a separate named child Group with its pivot at its real hinge point, so I can animate them later. Example: crane → children 'slew' (turns about Y) → 'mainBoom' (hinged) → 'jib' (hinged).
- Materials: MeshStandardMaterial only.
- Triangle budget (whole ship parts set under 115,000 triangles):
    * rescue boat under 12,000; rescue davit under 6,000
    * subsea crane under 25,000 (boom rest included)
    * provision crane under 15,000
    * windlass (both gypsies, stoppers, chain) under 15,000
    * mooring winch under 6,000; bollard set under 3,000 each
    * crash rails under 2,000 per 10 m (InstancedMesh for posts)
- Short comments in simple English explaining each part, because I must explain the code to judges.
- Mark any size you guessed with the comment  // GUESS

=====================================================================
6. MINIMUM DETAIL PER PART (match my photos; this is the minimum)
=====================================================================
FAST RESCUE BOAT (rigid inflatable, about 6.5 m x 2.5 m):
  - Rigid GRP hull lofted from stations: deep-V bottom, spray rails/strakes, chine, transom. Not an extruded outline.
  - Inflatable collar (tube) round the gunwale, in segments with the joint lines, a rubbing strake and grab lines with D-rings.
  - Steering console with windscreen, wheel, small instruments; jockey seats; lifting frame (4-point or single-point lifting hook above the boat's centre of gravity).
  - Outboard or inboard waterjet engine as in the photo; towing post; light mast with navigation light.
  - Orange hull, grey collar, black rubbing strake, retro-reflective tape, name on the collar.
  - Sits on a stowage cradle with rubber pads.
RESCUE DAVIT (single-arm, slewing or luffing as in the photo):
  - Pedestal, slew ring, arm built from plate (not a bar), sheave at the arm tip, winch with drum and brake, the fall wire down to the boat's hook, painter line, hydraulic power pack box, control stand.
SUBSEA CRANE (big knuckle-boom offshore crane with active heave compensation, the ship's main crane):
  - Tall red cylindrical pedestal (about 4 m above deck, GUESS) with flange, bolts and an access ladder with cage to a platform with handrails.
  - Slewing house on the slew bearing: operator CAB with windows on one side, machinery house, hoist WINCH DRUM with wire at the back, walkways and handrails.
  - Main boom (box section from plates, not a box primitive) running forward from a pin on the slewing house, lifted by one or two luffing rams (cylinder + polished rod).
  - Knuckle JIB on a pin at the main boom tip, its own folding ram, sheaves at the jib tip, hook block with a big hook.
  - PARKED (sea) position by default: main boom roughly level pointing forward (-Z), jib folded back under/alongside it, resting on a separate BOOM REST post (put the boom rest in the same file as its own child group 'boomRest', placed where the folded jib touches it).
  - Child groups: 'slew' (turns about Y) -> 'mainBoom' (pin) -> 'jib' (pin); marker 'hookPoint' at the bottom of the hook.
  - Colours: red pedestal, cream/white house, booms and jib; black wire; yellow/black hazard bands; SWL plate (CanvasTexture).
PROVISION CRANE (knuckle-boom, about 7 m outreach):
  - Pedestal with flange and bolts, slew bearing, slewing column, main boom and knuckle jib built from plate box sections, hydraulic rams with cylinder + polished rod (two parts), hydraulic hoses, hoist winch, wire over the jib-tip sheave, hook block with hook and safety latch, SWL plate.
WINDLASS (anchor windlass for an 80 m PSV):
  - Two gypsy wheels (cable lifters) with the real pocket shape for stud-link chain, band brakes with handwheels, clutch, gear case, hydraulic motor, chain stoppers (bow stopper / guillotine) between gypsy and hawse pipe, chain running from the hawse pipe over the gypsy down into the spurling pipe (chain locker). Chain links as InstancedMesh.
MOORING WINCH / CAPSTAN:
  - Drum with flanges and wire/rope on it, warping head, brake band, motor, base frame with bolts.
BOLLARDS / FAIRLEADS:
  - Double bollard with two posts and caps (Lathe), base plate with weld fillet; panama chock / closed fairlead; cleat.
CRASH RAILS (cargo rails along the bulwark, they protect the bulwark from cargo):
  - Heavy vertical posts with gusset brackets at the foot, 3-4 horizontal pipe rails, end posts sloped, yellow and black hazard paint at the ends.

=====================================================================
7. SELF-CHECK BEFORE EVERY REPLY
=====================================================================
Before sending code, check and tell me:
  [ ] Matches the uploaded photos (list which details you copied)
  [ ] No single primitive standing in for a complex object
  [ ] Complete file, no missing code
  [ ] Only allowed imports, no scene/renderer/camera/lights/loop
  [ ] Metres, Y up, -Z forward, +X starboard, origin at the foot on deck
  [ ] Group names and moving-part children as asked
  [ ] Triangle count estimate within budget
  [ ] Guessed sizes marked // GUESS

Start with Step 1: reply with the part list and plan only. Do not write code yet.
