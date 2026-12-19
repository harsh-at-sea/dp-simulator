Next part: the SHIP'S HULL. This is the biggest part, so read all of this first.

Photos: my reference ship (a Damen PSV 5000 type platform supply vessel), real photos enhanced by AI — ignore any garbled text. Build the HULL ONLY: the shell from the keel up to the top of the bulwarks, the decks, and the fittings on the hull. NOT the accommodation, bridge, mast, cranes or rescue boat (those are other parts). First describe what you see on the hull, then give me a part list and plan for the hull files (no code yet). Wait for my OK.

My hull is SMALLER than the photo ship: scale the look to MY sizes below. Keep every size below exactly, because my physics, thrusters, cameras and sensors depend on them.

=====================================================================
FILES
=====================================================================
  tools/ship/hull.js        <- createHull(options), group 'hull' (assembles the hull)
  tools/ship/hullShape.js   <- the maths of the shape (stations, half-breadths), no 3D
  tools/ship/hullPaint.js   <- CanvasTextures: paint bands, name, marks, wooden deck
Add createHull to tools/shipPartsModel.js. Use materials from ./materials.js where they fit.
You may split further (e.g. hullFittings.js) if a file gets long.

=====================================================================
AXES AND ORIGIN (different from the deck parts!)
=====================================================================
- Y up, -Z = BOW (forward), +Z = stern, +X = STARBOARD. Metres.
- Origin (0,0,0) = MIDSHIPS, ON THE CENTRELINE, AT THE WATERLINE. So y = 0 is the
  water surface, the keel is at y = -6, the decks are at y > 0.

=====================================================================
MAIN SIZES (fixed — do not change)
=====================================================================
- Length overall 80 m: transom (stern) at z = +40, stem at deck level z = -39.8,
  stem at the waterline z = -38.6 (raked stem), bulbous bow tip z = -40.
- Beam 18 m (half-breadth 9 m), parallel midbody from z = -12 to z = +14.
- Draught 6 m: flat bottom at y = -6 midships.
- CARGO DECK (aft): y = +2.0, from the transom to z = -8.
- FORECASTLE DECK (forward): starts at z = -8 with a vertical step up to y = +4.8,
  rising with sheer to y = +6.3 at the stem.
- Bulwarks: 1.1 m high round the cargo deck, 1.0 m round the forecastle,
  0.12 m thick, with stays (brackets) every 2.5 m inside and freeing ports.
- Flat stern bottom at about y = -2.2 near the transom, wide enough for two
  azimuth pods (my thruster code adds the pods).

=====================================================================
OPENINGS AND MARKERS (my code finds these by NAME)
=====================================================================
- Two BOW TUNNEL THRUSTER openings right through the hull (open both sides,
  dark tube inside, round steel rim at each end):
    tunnel 1 centre z = -30, y = -3.8, diameter 1.9 m
    tunnel 2 centre z = -27, y = -3.8, diameter 1.9 m
  Empty THREE.Object3D markers 'tunnel1' and 'tunnel2' at the centres (x = 0).
- Two round steel POD SEATS on the flat stern bottom (diameter 3.0 m):
    at z = +36, x = -5 and x = +5. Markers 'podPort' (x -5) and 'podStbd' (x +5)
    on the underside of each seat (where the pod hangs).
- The cargo deck surface must be its own mesh named 'cargoDeck' with its own
  material (my rain/wet-deck code changes that material).
- Put on group.userData.displacementTonnes the underwater volume x 1.025
  (calculate it from your stations; log it with console.log).

=====================================================================
SHAPE (lofted from stations — not boxes)
=====================================================================
- Build the shell from many stations (cross-sections) along the length, each a
  smooth curve from the keel to the bulwark top, joined into one skin
  (custom BufferGeometry). About 150+ stations, 40+ points per station.
- Midships: box-like section with a small bilge radius (~1.2 m).
- Bow: fine V/U entrance, strong FLARE above the waterline (deck wider than the
  waterline), raked stem, BULBOUS BOW (round nose, tip at z = -40, centre
  y = -4, about 3.2 m wide, 3.8 m tall).
- Stern: wide and flat for the pods, transom flat and vertical, a centre SKEG
  under the aft body.
- BILGE KEELS along the midbody (z -12 to +12), 0.45 m wide.
- Smooth normals, no cracks or holes except the tunnel openings.

=====================================================================
PAINT AND MARKINGS (CanvasTexture, follow the photos)
=====================================================================
- Hull red above water, dark red-brown below the waterline, a dark boot-top band
  at the waterline. Inside of the bulwarks red.
- Ship's name "AEMA" in white: on both sides of the bow and on the transom, with
  port of registry "MUMBAI" under it on the transom; also name + port on both
  sides aft, like the photo. (Do NOT copy the photo's name or company logo.)
- Draught marks (metric) at bow and stern, Plimsoll / load line mark midships
  with letters "IR".
- RESCUE ZONE boards on both sides (black/white hatched frame, white plate,
  black text) from z = -3.5 to z = +4, from 0.3 m to 2.6 m above the waterline.
- Bow thruster warning sign (red/white stripes) above the tunnels.
- CARGO DECK: wooden sheathing (planks running fore and aft) with RED GRID LINES
  like the bird's-eye photo. Forecastle deck: grey steel non-slip.
- Leave room in the paint for dirt and rust later (I will add weathering).

=====================================================================
FITTINGS ON THE HULL (minimum)
=====================================================================
- Horizontal rubber fender belt along each side about 1 m above the waterline
  (stopping either side of the rescue zone).
- Black VERTICAL fender pairs up the side, like the photo (GUESS positions
  z = +34, +22.5, +6.5, -16.5, pairs 0.7 m apart).
- Anchor pockets on both bows (centre z = -35.2, y = +3.4) with stockless
  anchors, hawse pipes leading up to the forecastle deck.
- STERN ROLLER across the transom (6 m long, 1 m diameter, yellow).
- Freeing ports along the cargo deck bulwark; bulwark stays inside.

=====================================================================
RULES
=====================================================================
- Three.js 0.160.0, only 'three' and 'three/addons/utils/BufferGeometryUtils.js'.
- Returns a THREE.Group named 'hull'. No scene, renderer, camera, lights or loop.
- MeshStandardMaterial only. Triangle budget: whole hull under 90,000.
- Mark every guessed size with // GUESS.
- Complete files only. One file per reply if they are long.
- Check before sending: faces point OUTWARD (not inside-out), the decks face UP,
  the hull is closed, sizes match the list above.
