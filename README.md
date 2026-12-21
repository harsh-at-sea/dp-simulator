# DP-2 Simulator — Platform Supply Vessel

A 3D dynamic positioning (DP-2) simulator of an 80 m platform supply vessel that runs in a web browser.
The ship floats in a sea with live weather next to an offshore platform. With DP on, it holds its
position and heading using only its own thrusters, the way a real DP system does: sensors measure
position and heading, the DP controller compares them with the setpoint, and thrust allocation
commands the thrusters.

Built by **Harsh Shukla**, Diploma in Nautical Science cadet, **Anglo-Eastern Maritime Academy**,
for **Transtech 2027**.

> **Model values, not a real vessel's data.** Every number lives in `src/config.js` with a comment;
> numbers marked GUESS are estimates for a typical ship of this size.

---

## How to run it

The simulator is plain HTML and JavaScript modules. It must be opened through a small web server,
because browsers do not load JavaScript modules from a `file:///` address.

**On the stand laptop (works with no internet):**
1. Open the `dp-simulator` folder in **VS Code**.
2. Click **Go Live** (Live Server extension) at the bottom right. Chrome opens `http://127.0.0.1:5500`.
3. To check it is really offline: turn Wi-Fi off and press **Ctrl+Shift+R**. It must still load.

Three.js (version 0.160.0) is included in `vendor/three/`, so nothing is downloaded from the internet.

**Online:** https://harsh-at-sea.github.io/dp-simulator/

**Settings for the event:** ⚙ Settings → Quality. Start with **Medium**. If the picture stutters,
choose **Low**. The laptop remembers the choice. Plug the laptop in to its charger and use its
"Best performance" power mode: on battery or silent mode it may run at half speed.

---

## Controls

The page opens on a **title screen**: START (Visitor mode), Watch the demo, or Operator mode.
The first click there also allows the alarm sound (browsers block sound until you click).

### Top bar (both modes)
| Control | What it does |
|---|---|
| VISITOR / OPERATOR | Simple screen for visitors, or the full DP console |
| View buttons | Camera position (Visitor: 4 views, Operator: 9). Views glide into each other |
| ▶ Demo | A 3½-minute story that runs by itself; any key or click stops it |
| Weather ▾ | Presets (Calm, Moderate, Rough, North Sea storm) and sliders |
| ⚙ Settings | Quality Low / Medium / High, Day / Dusk / Night, one switch per effect |
| Labels / Cargo | Name tags on the DP equipment / deck cargo (Operator) |
| ? Help | Every control on one screen |

### Visitor mode
| Button | What happens |
|---|---|
| MAKE IT STORMY | Calm → Moderate → Rough → Storm → Calm. The ship keeps its bow into the wind |
| FAIL A THRUSTER | One thruster stops (press again to repair); the DP shares out its work |
| PUSH THE SHIP | A sideways shove; the DP brings the ship back |
| RESET | Ship back to the start, Moderate weather, DP on |

A status strip shows DP on/off, distance from the setpoint, wind and the DP-2 safety check.
The caption at the bottom explains in one sentence what is happening. After a minute with no
input the camera circles the ship slowly.

### Operator mode
| Part | What it does |
|---|---|
| Mode buttons | Manual levers · Joystick · Joystick + auto heading · Auto position |
| Position tab | Plot centred on the setpoint, warning / alarm circles, footprint, setpoint buttons, Head into weather, gains, 5-minute test |
| Thrusters tab | Dial per thruster (commanded vs actual), bus colours, total power, manual levers |
| Power tab | Consequence analysis, generators, bus A / bus B, bus tie breaker |
| Weather tab | True and relative wind, estimated current, wave height |
| Sensors tab | References with weight and status (enable / disable), gyros, wind, MRUs; instructor box (true vs estimate, sensor faults) |
| Alarms tab | Alarm list (click to acknowledge), event log, download the log |
| Drills tab | Trip thrusters, bus blackouts, generator trips, sensor faults, drive-off, reset |
| Alarm bar | Newest alarm (flashes until ACK), ACK · MUTE · LOG |
| Click on the water | New setpoint (Auto position) |

### Keys
| Key | What it does |
|---|---|
| W A S D or arrows | Joystick: ahead, astern, port, starboard |
| Q / E | Joystick twist: bow to port / starboard |
| C | Next camera view |
| ? | Help |
| Esc | Close a pop-up |

A USB game controller also works as the joystick. Old test keys (0–8, L, T, K, V, R) work
only with `ui.debugKeys: true` in `src/config.js`.

---

## The ship (model values)

- 80 m PSV, beam 18 m, draught 6 m, 5,000 t (the 3D hull floats at 6,725 t; `physics.useHullDisplacement` switches).
- 4 thrusters: bow tunnel 1 and 2 (110 kN each), port and starboard stern azimuths (300 kN each). No retractable azimuth.
- Power: 4 generators (1,800 kW each, GUESS). Bus A: bow tunnel 1 + port azimuth. Bus B: bow tunnel 2 + starboard azimuth. Bus tie open at start.
- DP position references (5, three different principles): 2 DGPS (satellite), Fanbeam + CyScan (laser), HPR (underwater sound, transponder on the seabed). The taut wire was removed on 21 Dec 2026.
- Other DP sensors: 3 gyros, 2 wind sensors, 2 MRUs (radars are 3D parts only).

## How it works (the chain)

```
weather ──► physics (50 Hz) ──► sensors (noise, faults) ──► voting + reference checks
                 ▲                                                   │
                 │                                          Kalman filter (estimate)
           thrusters (ramp, slew)                                    │
                 ▲                                         DP controller (10 Hz, PID + wind feed-forward)
           power plant (buses)                                       │
                 ▲────────────── thrust allocation ◄─────────────────┘
consequence analysis, alarms and the event log watch all of it.
```

The DP side never reads the "true" position: only `src/dp/sensors.js` does, to make the readings.

---

## What each file does

### `src/`
| File | Purpose |
|---|---|
| `main.js` | Builds everything and runs the loop: physics 50 Hz, DP 10 Hz, drawing at screen rate |
| `config.js` | Every number in the simulator, with a comment (GUESS = estimated) |

### `src/sim` — the "real world"
| File | Purpose |
|---|---|
| `physics.js` | Ship motion in surge, sway and yaw (mass, added mass, water resistance) |
| `thrusterModel.js` | Each thruster as a machine: thrust ramp, pod turning, forbidden zones, trips |
| `allocation.js` | Shares the DP's demand (X, Y, N) out between the thrusters |
| `environment.js` | Wind and gusts, current, waves, wave drift, heave / roll / pitch |
| `power.js` | Generators, bus A / B, bus tie, load %, power limitation |
| `disturbance.js` | "Push the ship": a short sideways shove |

### `src/dp` — the DP system
| File | Purpose |
|---|---|
| `sensors.js` | Turns the truth into sensor readings with noise, offsets and test faults |
| `voting.js` | Gyros 2-out-of-3, wind and MRU pairs |
| `references.js` | Position references: convert, check (frozen, jump, median), weigh |
| `estimator.js` | Kalman filter: best estimate of position, speed and heading; dead reckoning |
| `navigation.js` | Runs sensors → voting → references → Kalman at 10 Hz |
| `geometry.js` | Lever arms with heading, roll and pitch; angle helpers |
| `controller.js` | PID with wind feed-forward, setpoint walking, head into weather |
| `failures.js` | Drills (the DP is never told) |
| `alarms.js` | Alarm checks, raise / clear / acknowledge |
| `consequence.js` | DP-2 check: could the ship hold after losing bus A or bus B? |
| `eventLog.js` | Event log and download |

### `src/model` — the 3D ship (MV AEMA, Damen PSV 5000 look, 80 m x 18 m)
| File | Purpose |
|---|---|
| `vessel.js` | Puts MV AEMA together from `ship/`, gives the rest of the simulator one API, and moves it |
| `ship/hullShape.js`, `ship/hull.js`, `ship/hullFittings.js`, `ship/hullPaint.js` | Hull lines, lofted shell, bulbous bow, tunnel openings, fenders, stern roller, paint and marks |
| `ship/superstructure.js`, `ship/accommodation*.js`, `ship/bridge*.js` | Deckhouse, accommodation, enclosed bridge with wings |
| `ship/bridgeInterior.js`, `ship/bridgeScreens.js` | DP operator stations, conning console, chairs; the live DP, radar and ECDIS screens |
| `ship/monkeyIsland.js`, `ship/mastTower.js` | Mast, radars, DGPS, wind sensors, Fanbeam, VSAT, navigation lights |
| `ship/thrusters.js`, `propeller.js` | 2 bow tunnels + 2 azimuth pods with twisted propeller blades |
| `ship/deckOutfit.js`, `ship/subseaCrane.js`, `ship/rescueBoat.js`, `ship/rescueDavit.js` | Crash rails, deck cargo, 100 t subsea crane, rescue boat and davit |
| `dpEquipment.js` | Gyro / MRU / thruster markers (Level 3). CyScan and HPR pole are built in `vessel.js` |
| Older Level 2/3 files (`hull.js`, `superstructure.js`, `mast.js`, `deckEquipment.js`, `thrusters.js`, `parts.js`, `hullShape.js`) | The first ship; `hullShape.js` and `parts.js` are still used by the taut wire and lights |

### `src/scene` — the world around the ship
| File | Purpose |
|---|---|
| `renderer.js`, `cameras.js` | Renderer, 10 camera views (incl. DP screens), smooth moves, idle orbit |
| `sky.js`, `underwater.js` | Sky and sun, underwater look |
| `ocean/*.js` | Realistic sea: waves (same as the physics), foam, white horses, hull foam, wake, spray. See `tools/ocean-for-judges.md` |
| `atmosphere.js` | Day / dusk / night, storm sky, haze and clouds |
| `rain.js` | Rain streaks |
| `deckWater.js` | Wet deck and rain splashes, green water washing over the aft deck |
| `lightning.js` | Lightning flashes in a storm |
| `shipLights.js`, `platformLights.js` | Navigation, deck and DP alert lights; platform lights |
| `propWash.js` | Bubbles and wake behind the thrusters |
| `graphics.js` | Quality setting and the on/off switch of every effect |
| `platform.js`, `platform/*.js` | The offshore platform (one file per part) |
| `buoy.js`, `seabed.js`, `fanbeamTarget.js`, `refTargets.js` (CyScan target, HPR transponder), `trail.js`, `weatherArrows.js`, `setpointMarker.js` | Smaller scene parts |

### `src/ui` — screens and controls
| File | Purpose |
|---|---|
| `topBar.js`, `startScreen.js`, `helpOverlay.js`, `settingsPopup.js`, `weatherPopup.js` | Top bar and pop-ups |
| `visitor/visitorScreen.js`, `visitor/caption.js` | Visitor mode and its plain-English caption |
| `demo.js`, `idle.js` | Demo story; slow orbit when idle |
| `console/*.js` | Operator console: one file per page, joystick, alarm bar |
| `alarmSound.js`, `labels.js`, `weatherPanel.js`, `sensorPanel.js` | Alarm beeps, 3D name tags, weather sliders, true-vs-estimate panel |
| `bridgeScreenFeed.js` | Live DP data for the screens on the 3D bridge |

### Other folders
- `vendor/three/` — Three.js 0.160.0 (MIT licence), for offline use.
- `tools/` — model viewers (`model-viewer.html`, `ship-viewer.html`, `ship-fit.html`) and the prompts given to Gemini for the platform, ship parts and ocean.

---

## What is simplified

- **Model values.** The ship is a typical 80 m PSV, not a real vessel; many numbers are estimates (GUESS in `config.js`).
- **3 degrees of freedom for DP.** The DP physics moves the ship in surge, sway and yaw only. Heave, roll and pitch are drawn from simple spring models; they move the antennas (so the MRU correction matters) but do not change the forces.
- **Forces are simple formulas.** Wind uses standard coefficient shapes; wave drift is one formula; the current acts through the hull's water resistance. No hydrodynamic database, no thruster–hull or thruster–thruster interaction (except the forbidden zones), no shallow-water effects.
- **Thrusters** respond with a fixed ramp and turning rate; power is thrust^1.5. No propeller ventilation in waves.
- **Sensors** have noise, slow wander and simple faults. No satellite geometry, no DGPS correction age, no taut-wire catenary.
- **DP controller** is a PID with wind feed-forward and a Kalman filter for position only, simpler than the model-based observers in commercial systems.
- **Consequence analysis** checks only the loss of bus A or bus B, using the DP's own average thrust as the weather force.
- **Power plant** is a load sum: no generator dynamics, no blackout recovery sequence, no protection relays.
- **Graphics** are for the look only: rain, spray, green water, lightning, lights and clouds do not affect the simulation (the weight of water on deck is not added).
