# MV AEMA DP simulator, version 2

An 80 m supply ship holds position beside a rig, in a web browser.

## ▶ [Open the simulator](https://harsh-at-sea.github.io/dp-simulator/)
**https://harsh-at-sea.github.io/dp-simulator/**

Best on a laptop or PC, in Chrome.

## Run it without internet
Download this folder and double-click **START SIMULATOR.bat**. Chrome opens by itself. Keep the black window open; closing it stops the simulator. Plug the laptop in.
(To work on the code, open this folder in VS Code and use Live Server on `index.html` as before.)
- **Watch the demonstration**: a 4-minute show that runs by itself.
- **Take the controls**: the ship is in the middle, the control panel at the right, the gauges below.
- **Full screen** gives the biggest panel. **Second window** puts the panel on a second monitor. **Big picture** hides the panel.
- **Sim speed** (bottom right of the picture): time runs 1x, 3x or 5x. Use 1x to steer by hand, 3x or 5x to watch a drift or a long move.
- **Guides**: compass ring, laser beams, and green jets that show where each thruster throws its water.
- **Instructor**: weather, daylight, failures. These are kept off the control panel, because no real ship has them.

## How she holds
Press **How she holds** over the picture. Six cards show the DP loop while it runs: sensors, voting, Kalman filter, controller, thrust allocation, and the ship. Click a card and the camera goes to that part. **Walk me through** plays all six. A card turns red when that step has trouble: start a failure in **Instructor** and see where the DP catches it.

## Exercises with a score
**Instructor** (or `instructor.html` on a second screen the student cannot see) starts one of six exercises. Something fails after a while, and the right actions give points: 70 of 100 to pass. The limits are our own (GUESS), not an official test. When it is over, **Watch the replay** plays it again with the failure, the alarms and your actions marked. Names and results stay in that window; *Save as text file* keeps them.

## Replay and sound
**Replay** over the picture plays the last minutes again: ship, waves, panel and all. Change the camera while it runs. **Sound** (bottom right) has three steps; it is made by the browser, there are no sound files.

## The control panel in one minute
1. The line above the gauges says in plain words what the DP is doing now. Green lamp = holding.
2. Mode keys must be pressed **twice** (the first press turns amber). **Standby** = DP off. **Levers** = drag the needles on the gauges, one thruster each. **Joystick** = push the whole ship. **Joystick + heading** = you push, the DP keeps the heading. **Auto position** = the DP holds everything. **Bow to weather** = it also turns the bow into the weather.
3. Move her: the Move keys (10 m), or click on the black screen or on the sea, then **Go**. An order that brings her hull nearer than 25 m to the rig is refused.
4. Keys under the screen: Position, Thrust, Power, Sensors, Capability, Status, Trends, Alarms. A red dot = look here. On the Alarms page, click an alarm to read what it means and what to do.
5. **Capability, Open the plot and table**: the DP capability sheet. A printed copy for three currents is in `docs/`.
6. **Status light** at the top: green, blue, yellow, red. Click it to see the reasons (`src/dp/status.js`). Choose the kind of work (normal, close to the rig, standing by) and change the limits there. They are our own numbers, not a real vessel's ASOG.
7. **Thrust** page: take a thruster out of DP or put it back. **Power** page: stop and start generators (12 s). *Automatic start* brings a stopped generator in when it is needed.
8. The corner keys around **Move** set the step, the speed and the rate of turn. *Steady speed* and *Keep turning* go on until you stop them; she stops by herself before the rig. **Follow ROV**: she follows a small underwater robot, and stands still until it leaves its circle.
Joystick keys: W A S D to push, Q E to turn. A USB gamepad works too.

Sensors: 5 position references (DGPS 1, DGPS 2, Fanbeam, CyScan, HPR), 3 gyros, 3 wind sensors, 3 MRUs. With three of a kind, one bad sensor is outvoted by the other two.

## Who does what
| Part | Files | In one sentence |
|---|---|---|
| Simulator | `src/sim/core.js`, `worker.js` | Runs the ship 50 x a second and the DP 10 x a second, in its own thread |
| Sea as numbers | `src/sim/seaState.js` | JONSWAP wave spectrum. Picture and physics use the same waves |
| Forces | `src/sim/forces.js`, `environment.js` | Wind with gusts, wave drift in groups, current; how the hull answers waves |
| Ship motion | `src/sim/physics.js` | Newton's law with added mass and water resistance (surge, sway, yaw) |
| Thrusters | `src/sim/thrusterModel.js`, `allocation.js` | Ramp, turning, thrust losses; shares the DP's order between four thrusters |
| Sensors | `src/dp/sensors.js`, `voting.js`, `references.js` | The only place that reads the truth; adds noise; throws out bad readings |
| Estimator | `src/dp/estimator.js` | 15-state Kalman filter with wave filter and unknown-force estimate |
| Controller | `src/dp/controller.js` | Spring + brake + unknown force + wind feed-forward; weathervane |
| Safety | `src/dp/consequence.js`, `capability.js`, `alarms.js`, `failures.js` | Could she hold after the worst failure? |
| Control panel | `src/panel/deck.js` | Puts the panel together, sends the keys' orders |
| | `screen.js`, `plot.js` | The black screen and its pages; the position plot |
| | `gauges.js`, `joystick.js`, `words.js` | Gauges and lamps; the stick; the plain-words line |
| | `alarmHelp.js` | For every alarm: what it means and what to do |
| | `capabilitySheet.js` | Capability plot and table, print and save (numbers: `src/dp/capability.js`) |
| Status light | `src/dp/status.js` | Seven lines, the worst one decides the colour |
| Replay | `src/wire/link.js`, `src/view/replay.js` | Keeps a tape of snapshots and plays it in place of the live ones |
| Sound | `src/view/ambience.js` | Sea, wind and thrusters from noise and simple tones |
| Bridge cameras | `src/view/cctv.js` | Two small live pictures over the DP desk |
| Two DP computers | `src/sim/core.js`, `src/dp/failures.js` | One in command, the spare takes over by itself |
| Distance to the rig | `src/utils/rig.js` | Hull to deck edge; used by the DP, the panel and the 3D guides |
| Follow target | `src/sim/rov.js` | The ROV, its watch circle and the steps of the setpoint |
| Exercises | `src/sim/drills.js`, `src/instructor/` | What fails, what gives points; the instructor's window and the student's card |
| How she holds | `src/view/howSheHolds.js` | The DP loop live in six steps, each linked to the ship in the 3D picture |
| Guides | `src/scene/explain.js` | Ring, beams and jets in the 3D picture |
| Link | `src/wire/link.js` | How the windows talk to the simulator |
| Water and sky | `src/world/` | FFT ocean, clouds and light, spray, foam from the thrusters |
| Camera look | `src/render/` | Exposure, contact shadows, glare; paint wear and rust |
| Ship model | `src/model/ship/` | `hullShape.js` + `hull.js` (hull), `bow.js` (white cap, foremast, side windows), `house.js` (deckhouses, stairs), `wheelhouse.js` (bridge outside), `bridgeInterior.js` (bridge inside), `mast.js` (mast, radars, domes) |
| Rig model | `src/scene/platform/` | `jacket.js` (legs), `topsides.js` (three decks), `derricks.js`, `livingQuarters.js`, `yard.js` (standard machines) |
| Parts tools | `src/utils/kit.js` | Plates, rails, ladders, windows, doors that all models are built with |

Every number is in `src/config.js`. **GUESS** marks a model value that is not from a real vessel.
`tools/make_textures.py` and `make_cloud_noise.mjs` made the files in `assets/` (no photos, nothing downloaded).

## Honest limits
- The capability sheet uses this simulator's own forces, keeps 10 % for gusts and counts groups of big waves 1.5 times. `test/capabilityCheck.mjs` tests it on the simulated ship: a little inside the limit she stays within about 5 m, from every side. It is not a class-approved document.
- The guides (ring, beams, jets) do not exist on a real ship. The "tonnes of weather" is read from the thrusters, which is right while she keeps still.
- The ship is 80 m at the waterline and about 82 m over the raked bow.
- She carries two masthead lights, but closer together than COLREG Annex I asks for an 80 m ship; the main mast stands forward to keep the cargo deck clear.
- Four-quadrant propeller curves, shallow-water effects and wave shadow behind the rig are not modelled.
- Roll, pitch and heave come from the wave slope averaged over the hull, not from a full seakeeping code.
- The water does not wrap round the hull; hull foam and spray are visual.

Three.js 0.160.0 (MIT licence) and the Barlow typeface (SIL Open Font Licence) are in `vendor/`.
