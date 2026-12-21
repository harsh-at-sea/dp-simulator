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
    displacementTonnes: 5000, // t, model value from the brief. The hull shape below actually displaces more:
                              //   the real value is calculated from the hull and printed in the Chrome console.
                              //   Level 5 physics should use the calculated value.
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
    // Positions = the markers on the MV AEMA mast (src/model/ship/mastTower.js, monkeyIsland.js), 20 Dec 2026
    dgps1:  { x: 21.0, y: -3.3, z: -28.85, label: 'DGPS 1' },    // GNSS antenna on the port end of the top platform
    dgps2:  { x: 21.0, y:  3.3, z: -28.85, label: 'DGPS 2' },    // GNSS antenna on the starboard end
    anemo1: { x: 21.0, y: -1.7, z: -29.9, label: 'Wind sensor 1' }, // on the mast top, port
    anemo2: { x: 21.0, y:  1.7, z: -29.9, label: 'Wind sensor 2' }, // on the mast top, starboard
    fanbeam: { x: 30.0, y: 0.0, z: -18.25, label: 'Fanbeam laser' }, // on its pedestal at the front of the bridge roof
    cyscan: { x: 29.6, y: 2.6, z: -17.9, label: 'CyScan laser' },     // spinning laser head, bridge roof front, starboard of the Fanbeam
    hpr: { x: 10.0, y: 0.0, z: 7.5, label: 'HPR transducer' },        // on its pole lowered 1.5 m below the keel, forward of midships
    gyro1:  { x: 18.5, y: -1.5, z: -11.5, label: 'Gyro 1' },     // in the gyro room under the bridge
    gyro2:  { x: 18.5, y:  0.0, z: -11.5, label: 'Gyro 2' },
    gyro3:  { x: 18.5, y:  1.5, z: -11.5, label: 'Gyro 3' },
    mru1:   { x: 0.0, y: -1.0, z: 1.0, label: 'MRU 1' },         // near the centre of motion, inside the hull
    mru2:   { x: 0.0, y:  1.0, z: 1.0, label: 'MRU 2' },
    radar1: { x: 23.2, y: 0.0, z: -25.2, label: 'Radar 1 (X-band)' },   // middle mast platform
    radar2: { x: 23.7, y: 0.0, z: -22.25, label: 'Radar 2 (S-band)' },  // lower mast platform
  },

  // ---------- DP controller (Level 9) ----------
  // Gains come from the ship's mass and a chosen "loop period" (how fast the DP pulls back):
  //   Kp = mass x w^2,  Kd = 2 x 0.9 x mass x w - hull damping,  Ki = Kp / integral time,  w = 2 pi / period
  // Masses: surge 5.5e6 kg, sway 9.0e6 kg, yaw 3.2e9 kg m2 (from config.physics).
  dpController: {
    startGains: 'Normal',
    gainSets: {                // loop periods in seconds (longer = softer, less thruster work)
      Relaxed: { posPeriod: 150, yawPeriod: 100, integralTime: 90 },
      Normal:  { posPeriod: 100, yawPeriod: 70,  integralTime: 50 },
      Tight:   { posPeriod: 65,  yawPeriod: 45,  integralTime: 35 },
    },
    damping: 0.9,              // damping ratio of the position / heading loop (0.9 = no overshoot to speak of)
    integralLimit: { X: 450, Y: 400, N: 15000 },   // kN, kN, kN·m: most the integral may ask for
    demandLimit: { X: 650, Y: 520, N: 18000 },     // kN, kN, kN·m: most the controller may ask for
    windFeedForward: 0.9,      // share of the estimated wind force answered at once (1 = all of it)
    windFilterSeconds: 2,      // s, smooth the measured wind a little before using it
    setpointSpeed: 0.3,        // m/s, the setpoint walks to a new position at this speed
    setpointTurnRate: 0.3,     // deg/s (18 deg/min), and turns at this rate. Real DP: 10-30 deg/min; this ship turns 30 deg/min at most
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
    marginPercent: 10,         // %, the thrusters left must manage the force + this margin (GUESS, for gusts)
    passPercent: 98,           // %, each axis (ahead, sideways, turn) must reach this share of what is needed ...
    toleranceKn: 10,           // kN, ... but a shortfall smaller than this is ignored (tiny forces: allocation
    toleranceKnm: 400,         // kN·m  rounds them off), and this for turning (= 20 kN at a 20 m lever)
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
    wind: { rateHz: 2, speedNoiseKn: 0.4, dirNoiseDeg: 3, offsetsDeg: [1.5, -2.0] },
    mru: { rateHz: 10, noiseDeg: 0.05, offsetsDeg: [0.03, -0.04] },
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
  estimator: {
    accelNoise: 0.03,         // m/s^2, how much the ship's speed may change unseen (Kalman process noise)
    yawAccelNoiseDeg: 0.05,   // deg/s^2
    deadReckoningSeconds: 30, // s, keep estimating without any position reference this long, then POSITION LOST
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
    bowTunnel1: { x: 30.0, z: 3.8, diameter: 1.9, maxRpm: 300, label: 'Bow tunnel 1',
                  type: 'tunnel', y: 0, maxThrust: 110, bus: 'A' },   // forward bow tunnel, 110 kN, bus A
    bowTunnel2: { x: 27.0, z: 3.8, diameter: 1.9, maxRpm: 300, label: 'Bow tunnel 2',
                  type: 'tunnel', y: 0, maxThrust: 110, bus: 'B' },   // aft bow tunnel, 110 kN, bus B
    sternAzimuthPort: { x: -36.0, y: -5.0, maxRpm: 220, label: 'Azimuth port',
                  type: 'azimuth', maxThrust: 300, bus: 'A' },        // port stern azimuth pod, 300 kN, bus A
    sternAzimuthStbd: { x: -36.0, y: 5.0, maxRpm: 220, label: 'Azimuth stbd',
                  type: 'azimuth', maxThrust: 300, bus: 'B' },        // starboard stern azimuth pod, 300 kN, bus B
  },

  // ---------- Thruster model and thrust allocation (Level 6) ----------
  thrusterModel: {
    thrustRampPercentPerS: 20, // %/s, thrust changes 0 -> 100 % in about 5 s
    slewRateDegPerS: 10,       // deg/s, azimuth turning speed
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

  // ---------- Vessel physics (Level 5): 3 degrees of freedom (surge, sway, yaw) ----------
  // All GUESSES / model values, tuned so the ship "feels" like a 5,000 t PSV.
  physics: {
    useHullDisplacement: false, // false = use vessel.displacementTonnes (5,000 t, the brief);
                                // true  = use the 6,725 t that the 3D hull actually floats at
    addedMassSurge: 0.10,     // extra water dragged along going ahead/astern = 10 % of the ship's mass
    addedMassSway: 0.80,      // going sideways drags much more water = 80 % of the mass
    radiusOfGyration: 20,     // m, yaw inertia Iz = mass x 20^2 (about 25 % of the 80 m length)
    addedInertiaYaw: 0.60,    // extra yaw inertia from the water = 60 % of Iz (GUESS)
    // Damping (water resistance) = linear x speed + quadratic x speed x |speed|
    // Tuned: 300 kN sideways -> 1.50 kn drift; 300 kN ahead -> 3.9 kn;
    //        coasting stops (below 0.05 kn) in about 2 min (sway) to 2.5-3 min (surge).
    surgeLinear: 1.3e5,       // N per (m/s)
    surgeQuadratic: 1.0e4,    // N per (m/s)^2
    swayLinear: 2.0e5,        // N per (m/s)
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
      Calm:            { windKn: 4,  windFromDeg: 50, currentKn: 0.2, currentToDeg: 225, waveHs: 0.3, waveFromDeg: 50, gusts: false },
      Moderate:        { windKn: 15, windFromDeg: 50, currentKn: 0.7, currentToDeg: 225, waveHs: 1.5, waveFromDeg: 45, gusts: true },
      Rough:           { windKn: 30, windFromDeg: 50, currentKn: 1.5, currentToDeg: 225, waveHs: 3.0, waveFromDeg: 45, gusts: true },
      'North Sea storm': { windKn: 50, windFromDeg: 50, currentKn: 2.0, currentToDeg: 225, waveHs: 6.0, waveFromDeg: 40, gusts: true },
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
    gustMax: 0.30,            // gusts up to +30 % of the mean wind
    gustMin: -0.15,           // and lulls down to -15 %
    gustTimeMin: 5,           // s, a gust lasts 5 ...
    gustTimeMax: 20,          // ... to 20 s
    gustDirectionDeg: 6,      // deg, the wind direction also wanders this much in gusts
  },

  // Current: the hull's water resistance (config.physics damping) acts on the speed
  // THROUGH THE WATER, so a current pushes the ship by the same formula.
  //   quadratic part = 0.5 x water density x C x area:
  //   sway  0.5 x 1025 x 1.00 x 480 m2 = 2.46e5  (physics.swayQuadratic)
  //   surge 0.5 x 1025 x 0.18 x 110 m2 = 1.01e4  (physics.surgeQuadratic)
  current: {
    sideArea: 480,            // m2, underwater side area (80 m x 6 m)
    frontalArea: 110,         // m2, underwater frontal area (18 m x 6 m)
  },

  // Waves: a few long-crested wave trains around the main direction (the same ones drawn on the sea)
  waves: {
    components: 5,            // number of wave trains added together
    spreadDeg: 25,            // deg, directions spread either side of the main direction
    periodFactor: 4.2,        // s, peak period Tp = 4.2 x sqrt(Hs)   (3 m -> 7.3 s, 6 m -> 10.3 s, GUESS)
    // Slow wave drift force = (1/16) x rho x g x Hs^2 x length x coefficient (GUESS coefficients)
    driftSurge: 0.15,         // x beam (18 m) for head/following seas
    driftSway: 0.15,          // x length (80 m) for beam seas
    driftYaw: 0.02,           // x length^2 for the yaw moment
    driftSlowVary: 0.35,      // the drift force wanders +/- 35 % over about a minute
    fadeRadius: 1500,         // m, waves fade out beyond this distance from the ship (sea mesh is coarser there)
  },

  // How the hull moves in waves: each motion is a spring-mass system driven by the waves
  shipMotion: {
    heavePeriod: 6.0, heaveDamping: 0.35,  // s, natural period; damping ratio
    pitchPeriod: 6.0, pitchDamping: 0.30,
    rollPeriod: 9.0,  rollDamping: 0.18,   // roll: long period, lightly damped (ships roll the most)
    maxRollDeg: 25, maxPitchDeg: 10,       // safety limits for the picture
  },

  // ---------- Sun and sky ----------
  sun: {
    elevationDeg: 14,         // deg above horizon (low sun = long golden reflections)
    azimuthDeg: 200,          // deg, bearing of the sun, clockwise from North
    lightIntensity: 2.2,      // strength of the direct sunlight on objects
    shadowMapSize: 2048,      // px, shadow detail (lower to 1024 on a weak GPU)
    shadowArea: 60,           // m, half-size of the square around the ship where shadows are drawn
  },
  sky: {
    turbidity: 8,             // haze in the air (2 = very clear, 20 = very hazy)
    rayleigh: 1.6,            // blue scattering of the sky
    mieCoefficient: 0.005,    // size of the bright glow around the sun
    mieDirectionalG: 0.8,     // how tight that glow is
    size: 15000,              // m, size of the sky dome box
  },

  // ---------- Sea surface (Three.js Water) ----------
  sea: {
    size: 12000,              // m, width of the sea plane (edge is hidden by fog)
    reflectionTextureSize: 512, // px, reflection image size (raise to 1024 on a strong GPU)
    waterColour: 0x002a3d,    // deep-sea blue-green
    sunColour: 0xfff2dd,      // colour of the sun glitter
    distortionScale: 3.7,     // how much the ripples bend the reflection
    rippleScale: 3.0,         // bigger = smaller ripples (the "size" uniform of Water)
    rippleSpeed: 0.6,         // how fast the ripple pattern moves
    normalMapSize: 256,       // px, size of the ripple texture made in code
    normalMapWaves: 70,       // number of little waves mixed into that texture
  },

  // ---------- Realistic Ocean (src/scene/ocean/) ----------
  ocean: {
    maxPhysicsWaves: 8,         // max physics trains passed from environment.js (uses 5)
    maxChopWaves: 8,            // max visual-only short wind-chop trains
    gerstnerSteepnessCap: 0.8,  // safety cap: sum(Q * k * a) <= 0.8 so crests never loop over
    gerstnerQ: 0.55,            // base steepness share per physics train (0 = pure sine, 0.8 = sharp) // GUESS
    chopMaxAmp: 0.4,            // m, hard cap on total chop height (also capped at 0.1 * Hs)
    chopMinWindMs: 1.5,         // m/s, no wind chop below this speed // GUESS
    chopFullWindMs: 18.0,       // m/s, chop reaches full strength here // GUESS
    chopSpreadDeg: 38,          // deg, directional spread of chop waves around the wind // GUESS
    normalMapSize: 256,         // px, procedural ripple normal map resolution
    normalMapWaves: 70,         // sine ripples mixed into the base normal map
    detailScaleA: 0.045,        // 1/m, coarse drifting ripple layer // GUESS
    detailScaleB: 0.13,         // 1/m, medium drifting ripple layer // GUESS
    detailScaleC: 0.34,         // 1/m, fine sun-sparkle ripple layer // GUESS
    detailFadeDist: 1800,       // m, distance where fine normal maps fade out to hide tiling // GUESS
    subsurfaceStrength: 0.42,   // strength of turquoise light shining through thin crests // GUESS
    sunSpecPower: 220,          // sharpness of the sun glitter highlight // GUESS
    sunSpecIntensity: 2.4,      // brightness of sun glitter sparkles // GUESS
    fresnelBias: 0.02,          // Schlick Fresnel F0 for seawater (IOR 1.333)
    fresnelPower: 5.0,          // Schlick Fresnel exponent
    reflectionMix: 0.72,        // max planar reflection blend on High quality // GUESS
    reflectionDistort: 0.045,   // UV distortion of planar reflection by wave normals // GUESS
    outerRadius: 6000,          // m, flat outer horizon skirt extending into fog
    // Foam and white horses (Gemini Reply 2)
    foamBeaufortMinMs: 3.5,     // m/s, wind speed where whitecaps begin to appear // GUESS
    foamBeaufortFullMs: 17.5,   // m/s, Bft 7+ full breaking sea state // GUESS
    foamJacobianThresh: 0.72,   // Jacobian below this marks folding/breaking crests // GUESS
    foamCrestRatio: 1.15,       // crest height / Hs*0.25 ratio for secondary whitecaps // GUESS
    foamDecayRate: 0.14,        // 1/s, ~7 s decay rate after crest breaks (5-10 s range) // GUESS
    foamAdvectScale: 0.45,      // m/s scale for foam drift with wind + current // GUESS
    foamStreakMinMs: 13.9,      // m/s, Bft 7 threshold for long wind-aligned streaks
    foamStreakStrength: 0.78,   // max intensity of storm foam streaks // GUESS
    foamCellScaleA: 0.16,       // 1/m, coarse cellular foam tiling // GUESS
    foamCellScaleB: 0.52,       // 1/m, fine lacy bubble foam tiling // GUESS
    foamFlashBoost: 0.9,        // lightning flash lift on foam brightness // GUESS
    // Hull-water interaction (Reply 3)
    hullFoamWidth: 2.6,         // m, base contact foam band width around waterline (Claude: 1.4 was hidden under the flare) // GUESS
    hullFoamStrength: 0.72,     // strength of churned waterline foam // GUESS
    hullSlapRadius: 6.0,        // m, spread radius of hull-slap foam patches (4-8 m) // GUESS
    hullSlapStrength: 0.55,     // intensity of hull-slap foam // GUESS
    bowWaveMinSpeedMs: 0.5,     // m/s, relative water speed threshold for bow V-wave
    bowWaveStrength: 0.85,      // intensity of bow wave at transit speed // GUESS
    wakeHistoryCount: 64,       // samples in stern wake ring buffer (~60 s of track)
    wakeSampleInterval: 0.95,   // s, seconds between stern ring-buffer samples // GUESS
    wakeTrailLength: 150.0,     // m, decay distance of turbulent stern foam trail
    wakeKelvinStrength: 0.32,   // subtle Kelvin arm strength (avoids doubling propWash.js) // GUESS
    wakeTrailStrength: 0.28,    // subtle stern trail strength (avoids doubling propWash.js) // GUESS
    cargoDeckClipY: 2.0,        // m, cargo deck height for below-deck hull clipping // GUESS
    // Spray and splash particle pools (Reply 4)
    splash: {
      bowSlamPool: { Low: 220, Medium: 520, High: 1050 },     // max bow slam/mist particles // GUESS
      sideSplashPool: { Low: 140, Medium: 340, High: 700 },   // max hull-side splash particles // GUESS
      sternSplashPool: { Low: 80, Medium: 200, High: 420 },   // max transom/stern roller splash particles // GUESS
      spindriftPool: { Low: 180, Medium: 450, High: 950 },    // max Bft 8+ spindrift particles // GUESS
      sideStations: 12,                                       // waterline check points per hull side
      bowRiseThresholdMs: 1.6,                                // m/s, bow slam trigger (matches spray.js)
      bowMaxGapToDeck: 3.5,                                   // m, crest proximity to forecastle deck
      sideRiseThresholdMs: 1.1,                               // m/s, hull-side wave rise trigger // GUESS
      sternDeckHeight: 2.0,                                   // m, cargo deck height at transom
      sternTriggerHs: 2.4,                                    // m, rough/storm transom splash onset // GUESS
      spindriftMinWindMs: 17.0,                               // m/s, Bft 8+ spindrift onset
      spindriftMaxCameraDist: 300.0,                          // m, camera-relative spindrift cap
      gravity: 9.81,                                          // m/s^2, downward acceleration
      windDrag: 0.45,                                         // 1/s, downwind acceleration coupling // GUESS
      dayColor: 0xeef6fa,                                     // day droplet tint
      nightColor: 0x3b4854,                                   // night droplet tint (no glow) // GUESS
    },
    // Sharp lacy foam & live quality budgets (Reply 5)
    foamLaceEdgeLow: 0.30,      // lower smoothstep edge for crisper foam break-up (Claude: 0.42 removed almost all foam) // GUESS
    foamLaceEdgeHigh: 0.48,     // upper smoothstep edge (narrower band = sharper edges) // GUESS
    foamStreakEdgeLow: 0.40,    // Bft 7+ wind-streak threshold low edge // GUESS
    foamStreakEdgeHigh: 0.62,   // Bft 7+ wind-streak threshold high edge // GUESS
    foamBrightnessScale: 0.94,  // keeps foam crisp without brightening above ambient // GUESS
    quality: {
      Low: {
        rings: [
          { radius: 64,   step: 2.0 },
          { radius: 256,  step: 8.0 },
          { radius: 1500, step: 32.0 },
        ],
        chopCount: 4,
        reflection: false,
        reflectionSize: 256,
        detailLayers: 2,
        foamDetailScale: 0.75,
        splashBudget: 620,
      },
      Medium: {
        rings: [
          { radius: 64,   step: 1.0 },
          { radius: 256,  step: 4.0 },
          { radius: 1500, step: 16.0 },
        ],
        chopCount: 6,
        reflection: false,
        reflectionSize: 256,
        detailLayers: 3,
        foamDetailScale: 1.0,
        splashBudget: 1460,
      },
      High: {
        rings: [
          { radius: 64,   step: 0.5 },
          { radius: 128,  step: 1.0 },
          { radius: 384,  step: 4.0 },
          { radius: 1500, step: 16.0 },
        ],
        chopCount: 8,
        reflection: true,
        reflectionSize: 512,
        detailLayers: 3,
        foamDetailScale: 1.25,
        splashBudget: 3120,
      },
    },
  },

  // ---------- Gas flare flame on the platform (src/scene/flareFlame.js), visual only ----------
  flare: {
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

  // ---------- Fog ----------
  fog: {
    colour: 0xaebfcc,         // hazy grey-blue at the horizon
    near: 900,                // m, fog starts
    far: 5500,                // m, fully foggy (hides the edge of the sea plane)
  },
  underwater: {
    colour: 0x0b4a5c,         // blue-green water colour seen from below
    near: 0.5,                // m, underwater fog starts
    far: 75,                  // m, visibility underwater (GUESS: fairly clear open water)
    surfaceColour: 0x6fc2d6,  // colour of the surface seen from below
    surfaceOpacity: 0.75,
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
  cameras: {
    fov: 55,                  // deg, vertical field of view
    near: 0.3,                // m, nearest visible distance
    far: 20000,               // m, farthest visible distance
    orbit: { forward: -110, starboard: 90, up: 55, minDistance: 25, maxDistance: 1500 },
    bridge: { forward: 27.4, starboard: 0, up: 15.0, lookAhead: 300 }, // eye behind the forward bridge console
    bridgeAft: { forward: 9.8, starboard: 0, up: 15.3, lookAtForward: -12, lookAtUp: 0 }, // DPO at the aft DP console, looking down over the cargo deck
    dpConsole: { forward: 9.95, starboard: 0, up: 14.7, lookForward: 8.7, lookStarboard: 0, lookUp: 14.3 }, // behind the DP chair, looking at the live DP screens
    topDown: { height: 280 },
    sternQuarter: { forward: -75, starboard: 45, up: 22 },
    platform: { up: 39, outsideDeck: 1, lookAtUp: 3 },  // camera at the South edge of the top deck, looking at the ship
    underwater: { forward: -55, starboard: 28, up: -12, lookAtUp: -5 },
    // Level 4 close-ups (underwater). look* = the ship point the camera looks at.
    sternThrusters: { forward: -52, starboard: 12, up: -5.5, lookForward: -36, lookStarboard: 0, lookUp: -4.2 },
    bowThrusters: { forward: 34, starboard: 16, up: -2.5, lookForward: 28.5, lookStarboard: 7, lookUp: -3.8 },
  },

};
