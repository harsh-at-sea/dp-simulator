// =============================================================
// config.js — every number in the simulator lives here.
// SI units: metres, seconds, kilograms, newtons, degrees for angles
// that a human reads (heading, sun), radians only inside maths.
// "GUESS" = a model value I estimated, not real vessel data.
// =============================================================

export const CONFIG = {

  // ---------- Timing ----------
  sim: {
    physicsHz: 50,        // fixed physics step rate (Hz) -> dt = 0.02 s
    dpHz: 10,             // DP controller rate (Hz) — used from Level 9
    snapshotHz: 30,       // how often the simulator sends its state to the 3D view and the console
    maxFrameTime: 0.25,   // s, cap one frame's time so a paused tab does not cause thousands of steps
  },

  // ---------- Own vessel (PSV) ----------
  vessel: {
    name: 'MV AEMA',           // ship name (Dec 2026 redesign, Damen PSV 5000 look)
    homePort: 'MUMBAI',       // port of registry, painted on the transom under the name
    loadLineLetters: 'IR',    // classification society letters beside the Plimsoll mark (IR = Indian Register)
    length: 80,               // m, length overall (transom to bulb tip)
    beam: 18,                 // m, moulded breadth
    draught: 6,               // m, keel to waterline
    depthToMainDeck: 8.0,     // m, keel to cargo deck aft (gives 2.0 m freeboard aft)
    displacementTonnes: 6540, // t. Calculated from the 3D hull lines (volume under water x 1.025). The first brief guessed 5,000 t.
    start: {
      north: 0,               // m, start position North of origin
      east: 0,                // m, start position East of origin
      headingDeg: 0,          // deg, start heading, clockwise from North
    },
  },

  // ---------- Hull shape (Level 2) ----------
  // Ship axes: x forward, y starboard, z DOWN, origin midships on the waterline.
  // All x values are metres forward (+) or aft (-) of midships. All GUESSES for a typical 80 m PSV.
  hull: {
    transomX: -40.0,          // m, transom (stern end)
    stemDeckX: 39.8,          // m, stem at deck level (most forward point of the hull above water)
    stemWaterlineX: 38.6,     // m, stem at the waterline (the stem leans forward = "raked stem")
    midbodyAftX: -14,         // m, aft end of the parallel midbody (straight-sided middle part)
    midbodyFwdX: 12,          // m, forward end of the parallel midbody
    forefootStartX: 32,       // m, where the keel starts to rise towards the stem
    flareStartX: 20,          // m, where the bow starts to flare (deck wider than waterline)
    transomBottomZ: 2.2,      // m below waterline, hull bottom at the stern (flat area for the azimuth pods)
    transomWLNarrowing: 0.4,  // m, how much narrower the waterline is at the transom than midships
    stemHalfWidth: 0.08,      // m, half thickness of the stem bar
    entranceShape: 2.4,       // shape power of the bow waterline (bigger = fuller bow)
    sectionPowerMid: 12,      // section shape power midships (big = box with small bilge radius, about 1.2 m)
    sectionPowerBow: 2.5,     // section shape power at the bow (small = V/U-shaped)
    sectionPowerStern: 5,     // section shape power at the transom
    flarePower: 1.3,          // how the bow flare curves above the waterline
    bowDeckShape: 2.0,        // shape power of the deck outline at the bow (smaller = finer, more pointed bow)
    bowDeckFullness: 0.6,     // fullness of the deck outline at the bow (smaller = rounder shoulders)
    mainDeckAboveWL: 2.0,     // m, cargo deck height above the waterline (aft working deck)
    forecastleStartX: 8,      // m, where the raised forecastle begins (deck step)
    forecastleDeckAboveWL: 4.8, // m, forecastle deck height above waterline at its aft end
    stemDeckAboveWL: 6.3,     // m, forecastle deck height at the stem (deck rises forward = "sheer")
    bulwarkHeight: 1.1,       // m, bulwark height around the cargo deck
    forecastleBulwarkHeight: 1.0, // m, bulwark height around the forecastle
    bulwarkThickness: 0.12,   // m
    bulb: { backX: 31, tipX: 40.0, centreZ: 4.0, halfWidth: 1.6, halfHeight: 1.9 }, // bulbous bow, m
    skeg: { thickness: 0.6 }, // m, centre skeg plate thickness (its outline is in hull.js)
    bilgeKeel: { fromX: -12, toX: 12, width: 0.45 }, // m, bilge keels along the midbody
    fender: { fromX: -39.6, toX: 30, heightAboveWL: 1.0, radius: 0.28 }, // m, rubber belting along both sides
    anchor: { x: 35.2, heightAboveWL: 3.4 }, // m, centre of the anchor pockets (both sides)
    sternRoller: { enabled: true, length: 6.0, radius: 0.5 }, // m. Common on AHTS, rare on pure PSVs: set false to remove
  },

  // ---------- Superstructure (Level 3) ----------
  // Ship axes (x forward, y starboard, z DOWN). Heights are given as metres ABOVE the waterline
  // here (positive) to make them easy to read; the code turns them into z = -height.
  // All GUESSES for a typical 80 m PSV.
  superstructure: {
    baseAboveWL: 4.8,          // m, accommodation sits on the forecastle deck
    tierHeight: 2.8,           // m, height of one accommodation deck
    walkway: 0.7,              // m, clear walkway left between the accommodation and the bulwark
    tiers: [                   // accommodation decks, bottom to top (aftX/fwdX = m from midships)
      { name: 'A deck', aftX: 10.0, fwdX: 31.0, halfWidth: 8.2 },
      { name: 'B deck', aftX: 10.0, fwdX: 30.4, halfWidth: 8.2 },
      { name: 'C deck', aftX: 11.0, fwdX: 29.8, halfWidth: 7.9 },
    ],
    bridge: {
      aftX: 12.0, fwdX: 29.4,  // m, wheelhouse length (reaches aft so the DPO can see down onto the cargo deck)
      halfWidth: 7.6,          // m
      height: 3.0,             // m, deck to roof
      sillHeight: 0.85,        // m, wall below the windows (low, so the DPO can look down onto the deck)
      consoleHeight: 0.8,      // m, top of the bridge consoles
      windowTop: 2.75,         // m, top of the window band above the bridge deck
      frontRake: 0.35,         // m, front windows lean out at the top (stops reflections)
      wingHalfWidth: 9.3,      // m, bridge wings reach out to here (past the hull side)
      wingAftX: 24.5,          // m, wings run from here to the bridge front
      eyeHeight: 1.75,         // m, officer's eye above the bridge deck
    },
    funnels: { x: 14.1, y: 6.0, width: 1.6, length: 2.6, topAboveWL: 19.8 }, // twin exhaust casings on the bridge roof (port/stbd)
  },

  // ---------- Mast (on the bridge roof) ----------
  mast: {
    x: 23.6,                   // m, mast foot on the bridge roof
    height: 7.0,               // m above the bridge roof
    yardHeight: 4.4,           // m above the roof, the cross-arm (yard)
    yardHalfSpan: 3.1,         // m
    radarRpm: [24, 22],        // rev/min of radar1 (X-band) and radar2 (S-band), typical
  },

  // ---------- DP sensors and their positions (Level 3 draws them, Level 8 uses the positions) ----------
  // Ship axes: x fwd of midships, y to starboard, z DOWN from the waterline (so above water z < 0).
  sensors: {
    // The mast and the bridge roof (src/model/ship/mast.js) are built from these positions
    dgps1:  { x: 21.6, y: -1.45, z: -31.0, label: 'DGPS 1' },    // GNSS antenna in the mast's top cage, port
    dgps2:  { x: 21.6, y:  1.45, z: -31.0, label: 'DGPS 2' },    // GNSS antenna in the top cage, starboard
    anemo1: { x: 21.0, y: -2.9, z: -30.9, label: 'Wind sensor 1' }, // on an arm outside the top cage, port
    anemo2: { x: 21.0, y:  2.9, z: -30.9, label: 'Wind sensor 2' }, // the same, starboard
    anemo3: { x: 22.7, y:  0.9, z: -30.5, label: 'Wind sensor 3' }, // on a pole at the front of the top cage
    fanbeam: { x: 28.5, y: 0.0, z: -18.7, label: 'Fanbeam laser' }, // on its pedestal at the front of the bridge roof
    cyscan: { x: 27.6, y: 2.0, z: -18.5, label: 'CyScan laser' },     // spinning laser head, bridge roof front, starboard of the Fanbeam
    hpr: { x: 10.0, y: 0.0, z: 7.5, label: 'HPR transducer' },        // on its pole lowered 1.5 m below the keel, forward of midships
    gyro1:  { x: 18.5, y: -1.5, z: -11.5, label: 'Gyro 1' },     // in the gyro room under the bridge
    gyro2:  { x: 18.5, y:  0.0, z: -11.5, label: 'Gyro 2' },
    gyro3:  { x: 18.5, y:  1.5, z: -11.5, label: 'Gyro 3' },
    mru1:   { x: 0.0, y: -1.0, z: 1.0, label: 'MRU 1' },         // near the centre of motion, inside the hull
    mru2:   { x: 0.0, y:  1.0, z: 1.0, label: 'MRU 2' },
    mru3:   { x: 1.5, y:  0.0, z: 1.0, label: 'MRU 3' },
    radar1: { x: 23.25, y: 0.0, z: -26.35, label: 'Radar 1 (X-band)' },   // middle mast platform
    radar2: { x: 23.9, y: 0.0, z: -23.75, label: 'Radar 2 (S-band)' },  // lower mast platform
  },

  // ---------- DP controller (Level 9) ----------
  // Gains come from the ship's mass and a chosen "loop period" (how fast the DP pulls back):
  //   Kp = mass x w^2,  Kd = 2 x 0.9 x mass x w - hull damping,  w = 2 pi / period
  // The steady part (current, wave drift) is not an integral here: the Kalman filter estimates it as a force.
  dpController: {
    startGains: 'Normal',
    gainSets: {                // loop periods in seconds (longer = softer, less thruster work)
      Relaxed: { posPeriod: 150, yawPeriod: 100 },
      Normal:  { posPeriod: 100, yawPeriod: 70 },
      Tight:   { posPeriod: 65,  yawPeriod: 45 },
    },
    damping: 0.9,              // damping ratio of the position / heading loop (0.9 = no overshoot to speak of)
    biasLimit: { X: 450, Y: 420, N: 15000 },       // kN, kN, kN·m: most of the estimated unknown force the DP answers
    demandLimit: { X: 650, Y: 520, N: 18000 },     // kN, kN, kN·m: most the controller may ask for
    windFeedForward: 0.9,      // share of the estimated wind force answered at once (1 = all of it)
    windFilterSeconds: 2,      // s, smooth the measured wind a little before using it
    setpointSpeed: 0.3,        // m/s, the setpoint walks to a new position at this speed
    setpointTurnRate: 0.3,     // deg/s (18 deg/min), and turns at this rate. Real DP: 10-30 deg/min; this ship turns 30 deg/min at most
    maxPullMetres: 10,         // m, an error bigger than this does not pull any harder
    vaneRate: 0.12,            // deg/s, auto weathervane: how fast the bow is allowed to look for the weather
    returnSettleSeconds: 6,    // s, position back after POSITION LOST: let the filter settle, then hold the spot she is on
    accelTime: 25,             // s, a planned move starts softly over this time
    stopTime: 60,              // s, ... and slows down more gently: to brake, the stern pods must first swing half a turn (18 s)
    stepMetres: 10,            // m, size of the N/S/E/W setpoint buttons
    stepDeg: 10,               // deg, size of the heading buttons
    weatherFilterSeconds: 60,  // s, "head into weather" uses the average DP force over about a minute
  },

  // ---------- Graphics (Level 12) ----------
  // Every effect has its own switch (Settings pop-up, or change it here). Quality presets
  // turn the heavy parts down for slower laptops; the choice is remembered in the browser.
  graphics: {
    quality: 'Medium',         // 'Low', 'Medium' or 'High' when the page first opens
    qualityPresets: {
      Low:    { pixelRatio: 1,    shadows: false, shadowMapSize: 1024, rainDrops: 1500, sprayParticles: 300,  deckSpotlights: false, clouds: false },
      Medium: { pixelRatio: 1.25, shadows: true,  shadowMapSize: 1024, rainDrops: 3500, sprayParticles: 700,  deckSpotlights: true,  clouds: true },
      High:   { pixelRatio: 2,    shadows: true,  shadowMapSize: 2048, rainDrops: 7000, sprayParticles: 1400, deckSpotlights: true,  clouds: true },
    },
    effects: {                 // starting state of each on/off switch
      stormSky: true,          // darker sky, haze and clouds as the weather gets worse
      rain: true,              // rain streaks from Rough weather up (heavier in a storm)
      bowSpray: true,          // spray when the bow meets a wave, waves hitting the hull sides and the stern
      spindrift: true,         // spray torn off the crests by the wind in a gale (Bft 8+)
      navLights: true,         // navigation + RAM lights glow (and the sector rules apply)
      deckLights: true,        // deck floodlights, lit windows, platform lights (at dusk / night)
      dpAlertLights: true,     // green / yellow / red DP alert lamps on the bridge roof
      smoothCamera: true,      // views glide into each other instead of jumping
      idleOrbit: true,         // Visitor mode: after a minute without input the camera circles the ship
      propWash: true,          // bubbles and wake behind running thrusters (Level 4)
      greenWater: true,        // big waves wash over the low aft deck, then drain away
      cameraRoll: true,        // Bridge, Aft DP and thruster views roll and pitch with the ship
      lightning: true,         // lightning flashes in a storm
    },
    timeOfDay: 'Day',          // 'Day', 'Dusk' or 'Night'
    times: {                   // sun (and moon) for each time of day: elevation, bearing in degrees
      Day:   { sunElev: 14, sunAz: 200 },
      Dusk:  { sunElev: 1.5, sunAz: 250 },
      Night: { sunElev: -12, sunAz: 250, moonElev: 35, moonAz: 120 },
    },
    cameraMoveSeconds: 1.2,    // s, length of a smooth camera move between views
    idleSeconds: 60,           // s without mouse / keys before the idle orbit starts (Visitor mode)
    idleOrbitSpeed: 0.35,      // OrbitControls autoRotate speed (about 3 min per turn)
    rain: {
      startHs: 2.5,            // m, rain begins at this wave height (Rough) ...
      fullHs: 6,               // m, ... and is heaviest here (storm)
      fallSpeed: 9,            // m/s, raindrop speed
      boxSize: 70,             // m, rain is drawn in a box this wide around the camera
      boxHeight: 45,           // m
      streakLength: 1.1,       // m, length of one drawn streak
    },
    lightning: {
      startHs: 5,              // m, lightning only in storm seas ("North Sea storm" has Hs 6 m)
      minGapSeconds: 6,        // s, shortest time between strikes ...
      maxGapSeconds: 20,       // s, ... and longest
      minDistance: 2500,       // m, strikes land this far from the camera ...
      maxDistance: 6000,       // m, ... up to this far
      cloudHeight: 900,        // m, bolt starts at the cloud layer
      boltWidth: 7,            // m, drawn width of the main bolt (thicker than real so it shows at 4 km)
      flashFill: 2.5,          // added to the soft sky light during a flash
      flashExposure: 0.5,      // added to the camera exposure during a flash
    },
    spray: {
      minRelativeSpeed: 1.6,   // m/s, the bow must be meeting the water at least this fast ...
      maxGapToDeck: 3.5,       // m, ... with the wave crest this close to the forecastle deck
      particleLife: 1.6,       // s
      burstSize: 0.25,         // share of the particle pool thrown up by one slam
    },
  },

  // ---------- Screen and controls (redesign, 19 Dec 2026) ----------
  ui: {
    startMode: 'VISITOR',      // 'VISITOR' (big buttons, full-screen 3D) or 'OPERATOR' (full DP console)
    debugKeys: false,          // true = old test keys work too: 0-8 cameras, L T K V R
    visitorViews: [0, 1, 9, 2, 7],   // camera views offered in Visitor mode (Orbit, Bridge, DP console, Top-down, Stern thrusters)
    visitorStormSteps: ['Calm', 'Moderate', 'Rough', 'North Sea storm'],   // "Make it stormy" steps through these
    visitorHeadIntoWeatherEvery: 45,   // s, Visitor mode re-points the bow into the wind this often (like a DPO would)
    visitorFailOrder: ['bowTunnel1', 'sternAzimuthStbd', 'bowTunnel2', 'sternAzimuthPort'],   // "Fail a thruster" order
  },

  // "Push the ship" button: a sideways shove, like a big wave or a bump from another vessel (Visitor mode)
  disturbance: {
    pushKn: 1500,              // kN, peak sideways force (GUESS: chosen so the ship moves about 10 m on DP)
    pushSeconds: 8,            // s, how long the shove lasts (it rises and falls smoothly)
  },

  // ---------- DP operator console (Level 10) ----------
  console: {
    widthPercent: 38,          // % of the screen width used by the console (right side, Operator mode)
    warningRadius: 3,          // m, yellow circle on the position plot (adjustable on the page)
    alarmRadius: 5,            // m, red circle
    plotRanges: [10, 25, 50, 100, 250],   // m, radius of the outer ring for each zoom step
    startRange: 50,            // m
    footprintMinutes: 10,      // trail of estimated positions on the plot
    footprintEvery: 1,         // s, one dot per second
  },
  joystick: {
    maxSurge: 600,             // kN at full stick ahead / astern
    maxSway: 450,              // kN at full stick to port / starboard
    maxYaw: 12000,             // kN·m at full twist
    deadzone: 0.08,            // stick movement below this counts as zero (gamepads drift a little)
    keyRate: 1.5,              // per second: how fast W A S D Q E move the stick to full (and back)
  },
  // Electrical power each thruster draws at 100 % thrust (GUESSES). Power grows with thrust^1.5
  // (propeller law), so 50 % thrust needs about 35 % power. Used by power.js and the Thrusters page.
  thrusterPowerKw: { bowTunnel1: 900, bowTunnel2: 900, sternAzimuthPort: 2200, sternAzimuthStbd: 2200 },

  // ---------- Power plant (Level 11) ----------
  // 4 diesel generators, 2 on each switchboard (bus A, bus B), joined by a bus tie breaker.
  // Bus A feeds bow tunnel 1 + port azimuth, bus B feeds bow tunnel 2 + starboard azimuth.
  power: {
    generators: {              // kW rating of each generator and its bus (GUESSES for this size of PSV)
      G1: { bus: 'A', ratingKw: 1800 },
      G2: { bus: 'A', ratingKw: 1800 },
      G3: { bus: 'B', ratingKw: 1800 },
      G4: { bus: 'B', ratingKw: 1800 },
    },
    hotelLoadKw: { A: 250, B: 250 },   // kW, lights, pumps, galley, air-con, DP computers on each bus (GUESS)
    busTieClosedAtStart: false, // false = OPEN (split buses): the usual DP-2 set-up, so a fault on one bus
                                // cannot reach the other. Closed = one shared plant, but a bus fault then
                                // blacks out the whole switchboard (this model has no fast-acting protection).
    warnLoadPercent: 80,       // % of online generator power: alarm above this
    startSeconds: 12,          // s, a stopped diesel starts, warms up a little and connects in this time (GUESS)
    standbyStartAtStart: true, // automatic start of a stopped generator when the load is high, another one trips, or the bus is dead
    standbyAfterSeconds: 5,    // s, high load must last this long before the automatic start
  },

  // ---------- Failures and drills (Level 11) ----------
  failures: {
    tripStopPercentPerS: 50,   // %/s, a tripped or unpowered thruster spins down this fast (normal ramp is 20 %/s)
    followErrorThrust: 30,     // %, actual thrust this far from the command ...
    followErrorAngleDeg: 30,   // deg, ... or the pod angle this far off ...
    followErrorSeconds: 15,    // s, ... for this long = "thruster not following command" alarm (catches a drive-off)
  },

  // ---------- Alarms (Level 11) ----------
  alarms: {
    headingWarnDeg: 3,         // deg off the heading setpoint: warning
    headingAlarmDeg: 5,        // deg: alarm
    delaySeconds: 2,           // s, a condition must last this long before its alarm sounds (stops flicker)
    clearFraction: 0.9,        // position / heading alarms clear below 90 % of their limit (hysteresis)
    manoeuvreFactor: 3,        // while the DP deliberately turns / moves the setpoint, heading and position limits are 3 x wider
    manoeuvreSettleSeconds: 40, // ... and stay wider this long after the move ends (the ship catches up). Real DP
                                //     systems relax these limits during a planned heading change for the same reason.
    beepEverySeconds: { alarm: 2, warning: 5 },   // s between beeps while an alarm is not acknowledged
  },

  // ---------- Consequence analysis, the DP-2 check (Level 11) ----------
  // "If the worst single failure happened NOW, could the ship still hold position?"
  consequence: {
    everySeconds: 3,           // s between checks
    forceFilterSeconds: 30,    // s, the DP's average push = its best estimate of the steady weather force
    minReferences: 3,          // position references that must be in use for DP-2 (usual industry practice)
    marginPercent: 10,         // %, the thrusters left must manage the force + this margin (GUESS, for gusts)
    passPercent: 98,           // %, each axis (ahead, sideways, turn) must reach this share of what is needed ...
    toleranceKn: 10,           // kN, ... but a shortfall smaller than this is ignored (tiny forces: allocation
    toleranceKnm: 400,         // kN·m  rounds them off), and this for turning (= 20 kN at a 20 m lever)
  },

  // ---------- Status light (src/dp/status.js) ----------
  // One table of limits for each kind of work. The operator can change them on the Status page. All GUESSES:
  // on a real ship the limits come from the vessel's own ASOG.
  //   warn / alarm: m off position. hdgWarn / hdgAlarm: deg. refs: references that must be in use.
  //   windShare: BLUE when the wind is above this share of the limit after the worst failure.
  //   tieOpen: true = a closed bus tie makes the light YELLOW (one fault could black out the whole ship)
  status: {
    start: 'Normal work',
    activities: {
      'Normal work':     { warn: 3, alarm: 5,  hdgWarn: 3, hdgAlarm: 5,  refs: 3, windShare: 0.8, tieOpen: false },
      'Close to the rig': { warn: 2, alarm: 3,  hdgWarn: 2, hdgAlarm: 3,  refs: 3, windShare: 0.7, tieOpen: true },
      'Standing by':     { warn: 6, alarm: 10, hdgWarn: 6, hdgAlarm: 10, refs: 2, windShare: 0.9, tieOpen: false },
    },
    steps: { warn: 0.5, alarm: 0.5, hdgWarn: 0.5, hdgAlarm: 0.5, refs: 1 },      // one press of + or -
    range: { warn: [1, 20], alarm: [1.5, 30], hdgWarn: [1, 20], hdgAlarm: [1.5, 30], refs: [1, 5] },
  },

  // ---------- Follow target: a small underwater robot, ROV (src/sim/rov.js), all GUESSES ----------
  follow: {
    rovSpeed: 0.12,            // m/s, it works slowly along the seabed equipment
    rovDepth: 18,              // m below the surface
    route: [[-5, 26], [-60, 26], [-60, -26], [-5, -26]],   // m north, east of the ship when it is launched: it swims round this rectangle
    watchRadius: 6,            // m, the ship only moves when the ROV leaves this circle
    fixNoise: 0.6,             // m, noise of the HPR on the ROV beacon
    rigLimit: 25,              // m, hull to the rig's deck edge: the DP refuses any order that brings her nearer (GUESS)
  },
  // Choices on the panel for planned moves
  moveChoices: { steps: [1, 5, 10, 25], speeds: [0.15, 0.3, 0.5], turns: [0.15, 0.3, 0.5], steadySpeeds: [0.257, 0.514, 1.03], steadyTurns: [0.167, 0.333, 0.5] },   // steady: 0.5, 1, 2 kn; 10, 20, 30 deg/min. steps in m; m/s (0.3, 0.6, 1.0 kn); deg/s (9, 18, 30 deg/min)

  // ---------- DP capability plot (src/dp/capability.js) ----------
  capability: {
    maxWindKn: 100,            // kn, the search stops here
    gustMarginPercent: 10,     // %, share of the force kept for gusts (GUESS)
    waveGroupFactor: 1.5,      // x, groups of big waves push harder than the average wave (set by testing the plot against the simulated ship)
    asternWaveFactor: 4.5,     // x, the same for waves from the stern quarter: she surges more with following seas (set by the same test)
    headingSwingDeg: 5,        // deg, wind and bow never stay exactly in line: the worst angle within this swing counts (GUESS)
    tunnelWaveLoss: 0.08,      // share of tunnel thrust lost in big waves (measured in this simulator) ...
    tunnelWaveLossHs: 6,       // m, ... reached at this wave height, growing evenly from 2 m
  },

  // ---------- Sensor models and reference checks (Level 8) ----------
  // All noise values are 1-sigma (about 2/3 of readings fall inside). GUESSES based on typical equipment.
  sensorModel: {
    dgps: { rateHz: 1, noise: 0.5, wander: 0.8, wanderTime: 60 },      // m white noise + slow wander (m, s)
    fanbeam: { rateHz: 2, rangeNoise: 0.2, bearingNoiseDeg: 0.05, maxRange: 500 },   // laser to the platform reflector
    cyscan: { rateHz: 2, rangeNoise: 0.1, bearingNoiseDeg: 0.03, maxRange: 1500 },  // spinning laser to prism targets (GUESS)
    // Lasers (Fanbeam, CyScan) see worse in rain, spray and fog: from Hs 3.5 m some readings are lost
    laserWeather: { noisePerHs: 0.25, dropoutFromHs: 3.5, dropoutPerHs: 0.06, maxDropout: 0.4 },
    // HPR (hydro-acoustic): sound pulse from a transducer under the hull to a transponder on the seabed.
    // Accuracy about 0.3 % of the slant range (GUESS, typical SSBL); thruster noise and air bubbles in big waves make it worse.
    hpr: { rateHz: 1, noiseFraction: 0.003, minNoise: 0.15, thrustNoise: 1.0, seaNoise: 0.1,
           dropoutAtFullThrust: 0.15, dropoutPerHsAbove3: 0.03 },
    gyro: { rateHz: 10, noiseDeg: 0.1, offsetsDeg: [0.05, -0.08, 0.12] },   // three gyros, small different errors
    wind: { rateHz: 2, speedNoiseKn: 0.4, dirNoiseDeg: 3, offsetsDeg: [1.5, -2.0, 0.8] },
    mru: { rateHz: 10, noiseDeg: 0.05, offsetsDeg: [0.03, -0.04, 0.02] },
    faultJumpM: 10,           // m, size of a test "jump" fault on a position reference
    faultJumpDeg: 5,          // deg, size of a test "jump" fault on a gyro / MRU / wind sensor
    faultDriftPerS: 0.15,     // m/s (or deg/s), how fast a test "drift" fault grows
  },
  references: {
    useMruCorrection: true,   // correct antenna positions for roll and pitch (switch in the sensor panel)
    frozenSeconds: 4,         // s, same reading this long = FROZEN
    jumpLimit: 4,             // m, a reading moving this much more than the ship could = JUMP
    jumpHoldSeconds: 10,      // s, a jumped reference stays out at least this long
    medianLimit: 4,           // m, further than this from the median of the others = REJECTED
    innovationLimit: 6,       // m, further than this from the estimate (when fewer than 3 refs) = REJECTED
    gyroLimitDeg: 1.0,        // deg, gyros further apart than this disagree
    mruLimitDeg: 1.0,         // deg
    windLimitKn: 5,           // kn, anemometers further apart than this disagree
    windLimitDeg: 20,         // deg
  },
  estimator: {                // 15-state Kalman filter, src/dp/estimator.js. Noise values are tuned GUESSES
    speedNoise: 0.012,        // m/s per sqrt(s), how much the model may be wrong about the speed
    yawNoiseDeg: 0.008,       // deg/s per sqrt(s)
    biasNoise: [3.0, 3.6, 60],// kN, kN, kN·m per sqrt(s): how fast the unknown force (current, waves, model error) may change
    waveDamping: 0.12,        // width of the wave filter around the measured wave period
    gyroNoiseDeg: 0.08,       // deg
    deadReckoningSeconds: 60, // s, the ship model carries on alone this long, then POSITION LOST
  },

  // ---------- CyScan prism target and HPR seabed transponder (21 Dec 2026, taut wire removed) ----------
  cyscanTarget: { northOffset: -25.6, eastOffset: -14.0, up: 16.5 },  // m from the platform centre, south face, west end
  hprTransponder: { north: -20, east: 30, label: 'HPR transponder' }, // m, on the seabed near the working area (position known
                                                                       // to the DP after calibration, like a real "box-in")

  // ---------- Fanbeam reflector target on the platform ----------
  fanbeamTarget: { northOffset: -25.6, eastOffset: 4.0, up: 16.5 }, // m from the platform centre (on its south face)

  // ---------- Deck equipment ----------
  deck: {
    cargoRails: { fromX: -37.5, toX: 5.5, height: 2.6, inset: 0.55, postSpacing: 2.5 }, // tall rails protecting the bulwarks
    rescueBoat: { x: 1.5, y: -6.6, length: 6.5 },   // fast rescue boat on the port side
    provisionCrane: { x: 9.0, y: -8.0, boomLength: 7.0 }, // small crane on the forecastle, port
    liferafts: { x: 21.5, count: 2 },               // liferaft canisters on each side of B deck
    cargoVisibleAtStart: true,                      // key C shows/hides the deck cargo
  },

  // ---------- Thruster positions (Level 2 makes the openings, Level 4 fits the thrusters) ----------
  // 4 thrusters: 2 bow tunnels + 2 stern azimuths (the retractable bow azimuth was removed, 18 Dec 2026).
  // Power: bus A = bow tunnel 1 + port azimuth, bus B = bow tunnel 2 + starboard azimuth.
  // Ship axes: x forward of midships, y to starboard, z below the waterline (all metres, GUESSES).
  // maxRpm = propeller speed at 100 % (GUESSES, typical for these sizes).
  thrusters: {
    bowTunnel1: { x: 30.0, z: 2.9, diameter: 1.9, maxRpm: 300, label: 'Bow tunnel 1',
                  type: 'tunnel', y: 0, maxThrust: 110, bus: 'A' },   // forward bow tunnel, 110 kN, bus A
    bowTunnel2: { x: 27.0, z: 2.9, diameter: 1.9, maxRpm: 300, label: 'Bow tunnel 2',
                  type: 'tunnel', y: 0, maxThrust: 110, bus: 'B' },   // aft bow tunnel, 110 kN, bus B
    sternAzimuthPort: { x: -36.0, y: -5.0, z: 4.4, maxRpm: 220, label: 'Azimuth port',
                  type: 'azimuth', maxThrust: 300, bus: 'A' },        // port stern azimuth pod, 300 kN, bus A
    sternAzimuthStbd: { x: -36.0, y: 5.0, z: 4.4, maxRpm: 220, label: 'Azimuth stbd',
                  type: 'azimuth', maxThrust: 300, bus: 'B' },        // starboard stern azimuth pod, 300 kN, bus B
  },

  // ---------- Thruster model and thrust allocation (Level 6) ----------
  thrusterModel: {
    thrustRampPercentPerS: 20, // %/s, thrust changes 0 -> 100 % in about 5 s
    slewRateDegPerS: 10,       // deg/s, azimuth turning speed
    // Losses: a propeller never gives its catalogue thrust at sea (all GUESS, shapes from DP handbooks)
    tunnelSpeedLoss: 0.35,     // tunnel thrust falls when water streams past the openings: 1 / (1 + 0.35 v^2)
    inflowLoss: 0.05,          // azimuth thrust falls 5 % for each m/s of water already running with the jet
    wakeHalfAngleDeg: 14,      // width of the jet: a pod standing in the other pod's jet loses up to 55 %
    ventilationDepth: 1.5,     // propeller closer to the surface than 1.5 radii sucks air and loses grip
    reduceThrustWhileTurning: true, // azimuth thrust x cos(angle error): no pushing the wrong way while turning
  },
  allocation: {
    forbiddenZoneHalfDeg: 20,  // deg either side of the line between the two stern pods (no blowing into each other)
    minAzimuthThrust: 0.02,    // fraction of max; below this an azimuth keeps its last angle (stops it hunting)
    sweeps: 25,                // share-out rounds: each thruster in turn makes up what is still missing
    headingPriority: 4,        // a missed turn counts 4 x more than a missed push (heading first, like real DP)
    headingLever: 20,          // m, turns kN·m into "equivalent kN" when comparing misses
    effortPenalty: 0.002,      // small cost on thrust, so the 300 kN pods do more than the 110 kN tunnels
  },

  // ---------- The sea (V2): a real wave spectrum, see src/sim/seaState.js ----------
  sea: {
    seed: 20270,               // any number; the same number always gives the same sea
    periodFactor: 4.2,         // peak period Tp = 4.2 x sqrt(Hs): Hs 3 m -> 7.3 s (typical wind sea)
    jonswapGamma: 2.6,         // how peaked the spectrum is (3.3 = JONSWAP average, 1 = fully grown sea)
    spreading: 9,              // how well the main waves line up with the wind (bigger = longer crests)
    spreadingMin: 1.2,         // the short waves run in many directions
    changeSeconds: 25,         // s, the sea builds up or dies down over this time after a weather change
    physicsGrid: 256,          // grid of the big patch (drawing and physics must use the same)
    physicsWaves: 220,         // the ship's motion uses the 220 strongest waves (over 95 % of the energy)
    // Three square patches of water, repeated side by side. kMin / kMax = which wavenumbers each one draws
    // (wavelength = 2 pi / k), so no wave is drawn twice. The sizes do not divide each other, which hides repetition.
    cascades: [
      { size: 620,  kMin: 0,    kMax: 0.42, choppiness: 1.25 },   // 15 m to 600 m long: swell and wind sea
      { size: 97,   kMin: 0.42, kMax: 2.8,  choppiness: 1.15 },    // 2.2 m to 15 m: chop
      { size: 14.7, kMin: 2.8,  kMax: 54,   choppiness: 0.85 },   // down to 12 cm: ripples
    ],
  },

  // ---------- Sky and light (V2, src/world/skyDome.js). All look values are GUESSES tuned by eye ----------
  skyLook: {
    panoramaWidth: 2048,       // px, size of the painted sky picture (height is half of it)
    strips: 48,                // the sky is painted in this many strips, one per frame
    fadeSeconds: 6,            // s, a new sky fades over the old one
    restSeconds: 0.5,          // s, pause before painting the next one
    weatherChangeSeconds: 9,   // s, how quickly the clouds follow a weather change
    sunPower: 22,              // brightness of the sun above the air (model units)
    sunOnSurface: 0.85,        // share of it used for the direct light on ship and sea
    moonPower: 0.10,
    moon: { elev: 34, az: 130 },
    times: {                   // sun elevation and bearing (deg), night 0..1
      Day:   { elev: 32, az: 215, night: 0 },
      Dusk:  { elev: 4.5, az: 262, night: 0 },
      Night: { elev: -14, az: 280, night: 1 },
    },
    // x = how bad the weather is (0 calm .. 1 North Sea storm)
    weather: [
      { x: 0,    cover: 0.30, dark: 0.00, type: 0.25, cirrus: 0.7, haze: 0.8 },
      { x: 0.25, cover: 0.46, dark: 0.05, type: 0.45, cirrus: 0.6, haze: 1.1 },
      { x: 0.56, cover: 0.74, dark: 0.45, type: 0.70, cirrus: 0.3, haze: 1.9 },
      { x: 1,    cover: 0.98, dark: 0.95, type: 0.90, cirrus: 0.0, haze: 3.2 },
    ],
  },

  exposure: { key: 1.15, floor: 0.055, adapt: 0.72 },   // like a camera: opens up in the dark, but dark stays darker than day
  shadow: { half: 135 },       // m, half-width of the square around ship and rig that gets sun shadows
  // ---------- Picture quality. Each step down is cheaper for the graphics card ----------
  quality: {
    start: 'High',            // steps down by itself if the picture runs below 24 per second for a while
    Low:    { pixelRatio: 0.7, msaa: 0, ao: false, mirror: 0,   shadow: 1024, rain: 1500 },
    Medium: { pixelRatio: 1,   msaa: 2, ao: true,  mirror: 0.4, shadow: 2048, rain: 4000 },
    High:   { pixelRatio: 1,   msaa: 4, ao: true,  mirror: 0.6, shadow: 4096, rain: 8000 },
  },

  // ---------- Look of the water (V2, src/world/ocean.js) ----------
  seaLook: {
    tileCells: 32,             // each water tile is 32 x 32 squares
    levels: 9,                 // tile sizes double 9 times, small near the eye, big at the horizon
    smallestTile: 24,          // m -> 0.75 m between points close to the camera
    detailRange: 2.6,          // a tile splits when the camera is closer than 2.6 x its size
    body: [0.0042, 0.0180, 0.0250],     // colour of light coming back out of deep North Sea water
    scatter: [0.020, 0.105, 0.098],     // green glow of sunlight through thin crests
    foam: {                    // per patch (big, medium, ripples)
maxCover: 0.20,         // at most this share of the sea is white (storm)
      freshShare: 0.45,       // share of that cover which is breaking right now; the rest is older foam fading away
      breakAt: [1.0, 1.0, 3], // per patch (big, medium, ripples): 1 = breaks when the wind says so, 3 = practically never
      gain:  [1.6, 1.1, 1.0], // how quickly it turns fully white
      decay: [0.22, 0.45, 2.0],         // 1/s, how fast it dissolves
    },
    hazeMetres: 11000,         // m, how far you can see on a clear day (haze makes it shorter)
    foamTile: 7.5,             // m, size of the foam texture on the water
    interactionSize: 240,      // m, square around the ship where wash, wake and hull foam are kept
    interactionPixels: 1024,
  },

  // ---------- Vessel physics (Level 5): 3 degrees of freedom (surge, sway, yaw) ----------
  // All GUESSES / model values, for an 80 m PSV of 6,540 t.
  physics: {
    addedMassSurge: 0.10,     // extra water dragged along going ahead/astern = 10 % of the ship's mass
    addedMassSway: 0.80,      // going sideways drags much more water = 80 % of the mass
    radiusOfGyration: 20,     // m, yaw inertia Iz = mass x 20^2 (about 25 % of the 80 m length)
    addedInertiaYaw: 0.60,    // extra yaw inertia from the water = 60 % of Iz (GUESS)
    // Damping (water resistance) = linear x speed + quadratic x speed x |speed|
    // The same formula is the push of a current on a stopped ship, and there the quadratic part must
    // do nearly all the work (force = 0.5 x density x C x area x speed^2). So the linear part is kept small:
    // 1 knot of current on the beam pushes about 85 kN, on the bow about 18 kN.
    // (Before 28 Dec 2026 the linear parts were 4 to 5 x bigger: a current pushed far too hard.) GUESSES
    surgeLinear: 3.0e4,       // N per (m/s)
    surgeQuadratic: 1.0e4,    // N per (m/s)^2
    swayLinear: 4.0e4,        // N per (m/s)
    swayQuadratic: 2.45e5,    // N per (m/s)^2
    yawLinear: 8.0e7,         // N·m per (rad/s)
    yawQuadratic: 1.3e11,     // N·m per (rad/s)^2  -> 10,800 kN·m gives about 0.5 deg/s
  },

  // ---------- Track trail on the water (Level 5) ----------
  trail: {
    seconds: 120,             // s, length of the trail (last 2 minutes)
    sampleEvery: 1.0,         // s, one point per second
    heightAboveSea: 0.2,      // m, drawn just above the water so it is not hidden
    colour: 0xffd34d,         // yellow
  },

  // ---------- Thruster 3D parts (Level 4) ----------
  // Angle convention for azimuths: direction of THRUST, degrees clockwise from the bow
  //   (0 = pushes the ship ahead, 90 = pushes the stern to starboard, 180 = astern).
  // Tunnel rpm sign: + pushes the bow to STARBOARD (water jets out of the port opening).
  thrusterVisual: {
    slewRateDegPerS: 30,      // deg/s, the 3D pod only FOLLOWS the simulated angle (the real limit, 10 deg/s, is in thrusterModel)
    maxSpinRadPerFrame: 0.6,  // rad, cap on propeller turn per drawn frame (stops the "wagon wheel" effect)
    blades: 4,                // blades per propeller
    tunnel: {
      propDiameter: 1.82,     // m, propeller inside the 1.9 m tunnel (40 mm tip gap)
      hubRatio: 0.34,         // hub diameter / propeller diameter
      pitchRatio: 1.0,        // pitch / diameter (blade twist comes from this)
      skewDeg: 8,             // deg, how far the blade tips sweep back
      bladeAreaRatio: 0.6,    // blade area / disc area
      propOffset: 0.55,       // m, propeller centre to starboard of the gearbox centre
      grilleBarSpacing: 0.3,  // m, distance between grille bars over the tunnel openings
      grilleBarRadius: 0.035, // m
    },
    azimuth: {
      propDiameter: 2.4,      // m (GUESS for 300 kN)
      propCentreBelowWL: 4.4, // m, propeller shaft depth (nozzle bottom stays at the keel line, 6 m)
      hubRatio: 0.3,
      pitchRatio: 1.0,
      skewDeg: 10,
      bladeAreaRatio: 0.65,
      propAftOfColumn: 1.55,  // m, propeller behind the steering column (pusher type)
      nozzleLength: 1.2,      // m, duct length (0.5 x diameter, "19A" style)
      nozzleThickness: 0.34,  // m, thickest part of the duct wall
      podLength: 3.0,         // m, gearbox housing length
      podRadius: 0.55,        // m
      strutChord: 1.9,        // m, steering column fore-aft length (streamlined)
      strutThickness: 0.7,    // m
    },
  },

  // ---------- Prop wash (Level 4, visual only) ----------
  propWash: {
    maxBubbles: 4000,         // total bubbles alive at once (all thrusters)
    bubblesPerSecAzimuth: 450, // emitted per second at 100 % rpm
    bubblesPerSecTunnel: 250,
    jetSpeed: 9,              // m/s, bubble speed leaving a propeller at 100 %
    bubbleLife: 2.8,          // s
    riseSpeed: 0.35,          // m/s, how fast bubbles drift up
    foamLengthAt100: 45,      // m, surface wake patch length behind a stern azimuth at 100 %
    foamWidthAt100: 12,       // m
  },
  sensorPanelVisible: false,  // true-vs-estimate panel (Sensors tab, Instructor box)

  // ---------- Sea area ----------
  environment: {
    seaLevel: 0,              // m, height of the calm water surface in the 3D world
    waterDepth: 100,          // m, depth at the site (GUESS; the HPR transponder sits on the seabed)
  },

  // ---------- Weather (Level 7) ----------
  // Directions: wind and waves = where they COME FROM; current = where it SETS TOWARDS
  // (the normal way mariners state them). All degrees true, clockwise from North.
  weather: {
    start: 'Moderate',        // preset used when the page opens
    presets: {
      Calm:            { windKn: 4,  windFromDeg: 25, currentKn: 0.2, currentToDeg: 205, waveHs: 0.3, waveFromDeg: 25, gusts: false },
      Moderate:        { windKn: 15, windFromDeg: 25, currentKn: 0.7, currentToDeg: 205, waveHs: 1.5, waveFromDeg: 20, gusts: true },
      Rough:           { windKn: 30, windFromDeg: 25, currentKn: 1.5, currentToDeg: 205, waveHs: 3.0, waveFromDeg: 20, gusts: true },
      'North Sea storm': { windKn: 50, windFromDeg: 25, currentKn: 2.0, currentToDeg: 205, waveHs: 6.0, waveFromDeg: 15, gusts: true },
    },
    airDensity: 1.225,        // kg/m3
    waterDensity: 1025,       // kg/m3, sea water
    gravity: 9.81,            // m/s2
  },

  // Wind force: F = 0.5 x air density x C x area x (relative wind speed)^2
  // Coefficient shapes from Fossen (2011) "Handbook of Marine Craft Hydrodynamics":
  //   Cx = -cx cos(g), Cy = -cy sin(g), Cn = -cn sin(2g), g = angle the wind comes from, off the bow.
  wind: {
    frontalArea: 250,         // m2, above-water area seen from ahead (GUESS for an 80 m PSV)
    sideArea: 900,            // m2, above-water area seen from the side
    cx: 0.7,                  // head-on drag coefficient (Fossen: 0.5 - 0.9)
    cy: 0.9,                  // beam drag coefficient   (Fossen: 0.7 - 0.95)
    cn: 0.08,                 // yaw coefficient          (Fossen: 0.05 - 0.2)
    accommodationLever: 6,    // m, centre of the side area is this far FORWARD of midships
                              //    (tall accommodation forward), so a side wind also turns the bow
    turbulence: 0.13,         // gusts: spread of the wind speed around its mean (13 % is typical over open sea)
    slowGustSeconds: 45,      // s, memory of the slow swings
    quickGustSeconds: 5,      // s, memory of the quick gusts
    directionWander: 4,       // deg, the wind direction wanders by about this much
  },

  // Current: the hull's water resistance (config.physics damping) acts on the speed
  // THROUGH THE WATER, so a current pushes the ship by the same formula.
  //   quadratic part = 0.5 x water density x C x area:
  //   sway  0.5 x 1025 x 1.00 x 480 m2 = 2.46e5  (physics.swayQuadratic)
  //   surge 0.5 x 1025 x 0.18 x 110 m2 = 1.01e4  (physics.surgeQuadratic)
  current: {
    sideArea: 480,            // m2, underwater side area (80 m x 6 m)
    frontalArea: 110,         // m2, underwater frontal area (18 m x 6 m)
    yawCoefficient: -0.03,    // current meeting the hull at an angle tries to turn it side-on (GUESS, small for a full PSV)
  },

  // Second-order wave drift: F = (1/16) x rho x g x Hs^2 x length x coefficient (GUESS coefficients)
  waves: {
    driftSurge: 0.15,         // x beam, head and following seas
    driftSway: 0.15,          // x length, beam seas
    driftYaw: 0.02,           // x length^2
    groupSeconds: 14,         // s, the push swells and fades with groups of big waves over about this time
  },

  // How the hull moves in waves: each motion is a spring-mass system driven by the waves
  shipMotion: {
    heavePeriod: 6.0, heaveDamping: 0.35,  // s, natural period; damping ratio
    pitchPeriod: 6.0, pitchDamping: 0.30,
    rollPeriod: 9.0,  rollDamping: 0.18,   // roll: long period, lightly damped (ships roll the most)
    rollSlope: 0.55,                       // the hull feels about half of the wave slope (bilge keels, draught)
    horizontalShare: 0.85,                 // share of the water's to-and-fro movement the hull follows
    maxRollDeg: 25, maxPitchDeg: 10,       // safety limits for the picture
  },

  // ---------- Gas flare flame on the platform (src/scene/flareFlame.js), visual only ----------
  flare: {
    brightness: 9,            // the flame is far brighter than its surroundings (sky is about 2)
    flameParticles: 700,      // glowing puffs alive at once
    flameRate: 420,           // puffs per second out of the burner (at normal flow)
    flameLife: 1.1,           // s, how long a puff burns (x 0.6 .. 1.2)
    exitSpeed: 11,            // m/s, gas speed out of the burner tip // GUESS
    burnerRadius: 0.5,        // m, burner tip radius
    buoyancy: 4,              // m/s2, hot gas rising
    drag: 1.4,                // 1/s, the jet slows down in the air
    windGrip: 3.5,            // 1/s, how fast the wind bends the flame over
    turbulence: 9,            // m/s2, random sideways shake (flicker)
    flameStartSize: 1.2,      // m, puff size at the burner
    flameEndSize: 4.2,        // m, puff size when it dies
    flameHeight: 10,          // m, rough flame length (used for the glow and smoke start) // GUESS
    smokeParticles: 260,
    smokeChance: 0.035,       // share of dying puffs that leave smoke (clean gas flare = little smoke)
    smokeLife: 6,             // s
    smokeStartSize: 3,        // m
    smokeEndSize: 14,         // m
    smokeOpacity: 0.14,
    glowSize: 30,             // m, glow round the flame (x 1.8 at night)
  },

  // ---------- Offshore platform (drilling + production, fixed steel jacket) ----------
  // The detailed sizes of each part live in src/scene/platform/*.js, marked "GUESS".
  // These are the main numbers the rest of the simulator needs.
  platform: {
    north: 150,               // m, position of the platform centre North of origin
    east: 0,                  // m, position East of origin
    headingDeg: 0,            // deg, 0 = model's North side faces North (helideck at the West end)
    deckEastWest: 60,         // m, topsides deck length East-West (model value)
    deckNorthSouth: 50,       // m, topsides deck width North-South (model value)
    deckLevels: [15, 25, 35], // m above sea level: cellar deck, main deck, top deck
    topDeck: 35,              // m above sea level, top deck
    craneReachSouth: 45,      // m, crane boom tip reaches this far South of the platform centre
    derrickTop: 92,           // m above sea level, top of the derricks
  },

  // ---------- Reference buoy ----------
  buoy: {
    north: 0,                 // m, at the origin so drift from the start point is easy to see
    east: 0,
    diameter: 1.6,            // m
    heightAboveWater: 1.2,    // m (kept below the 1.5 m freeboard so it does not poke through the ship)
  },

  // ---------- Cameras ----------
  // Ship-relative offsets: forward (+ towards bow), starboard (+ to the right), up (+ above sea level).
  cctv: { width: 384, height: 224, picturesPerSecond: 5 },   // the two camera pictures on the bridge (src/view/cctv.js)
  cameras: {
    fov: 55,                  // deg, vertical field of view
    near: 0.4,                // m, nearest visible distance
    far: 45000,               // m, farthest visible distance
    orbit: { forward: -78, starboard: 82, up: 24, minDistance: 14, maxDistance: 1200 },
    bridge: { forward: 27.4, starboard: 0, up: 15.0, lookAhead: 300 }, // eye behind the forward bridge console
    bridgeAft: { forward: 9.8, starboard: 0, up: 15.3, lookAtForward: -12, lookAtUp: 0 }, // DPO at the aft DP console, looking down over the cargo deck
    dpConsole: { forward: 10.25, starboard: 0, up: 14.72, lookForward: 8.7, lookStarboard: 0, lookUp: 14.62 }, // behind the DP chair, looking at the live DP screens
    topDown: { height: 280 },
    wing: { forward: 21.5, starboard: 9.3, up: 15.4, lookForward: -34, lookStarboard: 9.0, lookUp: 0 },   // outside on the bridge wing: along the ship's side to the stern (port = mirrored)
    sternQuarter: { forward: -75, starboard: 45, up: 22 },
    platform: { up: 39, outsideDeck: 1, lookAtUp: 3 },  // camera at the South edge of the top deck, looking at the ship
    underwater: { forward: -55, starboard: 28, up: -12, lookAtUp: -5 },
    // Level 4 close-ups (underwater). look* = the ship point the camera looks at.
    sternThrusters: { forward: -52, starboard: 12, up: -5.5, lookForward: -36, lookStarboard: 0, lookUp: -4.2 },
    // The two cameras of the "How she holds" page (they do not roll with the ship)
    howMast: { forward: -14, starboard: 32, up: 38, lookForward: 17, lookStarboard: 0, lookUp: 19 },   // bridge roof and mast, where the sensors are
    howAbove: { forward: -48, starboard: 44, up: 52, lookForward: 2, lookStarboard: 0, lookUp: 0 },   // the whole ship from above
    bowThrusters: { forward: 34, starboard: 16, up: -2.5, lookForward: 28.5, lookStarboard: 7, lookUp: -3.8 },
  },

};
