# DP-2 PSV Simulator

A 3D dynamic positioning (DP-2) simulator of an 80 m platform supply vessel, running in the web browser.
Built by Harsh Shukla (Diploma in Nautical Science, Anglo-Eastern Maritime Academy) for **Transtech 2027**.

**Live:** https://harsh-at-sea.github.io/dp-simulator/

## What it does
- 3D ship, offshore platform, sea, sky and underwater view (Three.js 0.160)
- 4 working thrusters: 2 bow tunnels + 2 stern azimuth pods, with prop wash
- Ship physics in surge, sway and yaw (fixed 50 Hz step)
- Thrust allocation (weighted pseudo-inverse with limits and forbidden zones)
- Wind, gusts, current and waves with presets (Calm to North Sea storm)
- DP sensors: 2 DGPS, Fanbeam, taut wire, 3 gyros (2-out-of-3 voting), 2 wind sensors, 2 MRUs, Kalman filter
- DP controller: PID per axis with wind feed-forward, AUTO HDG / AUTO POS, gain sets, setpoint moves, head into weather, 5-min Rough test
- Operator console (right third of the screen): Position plot, Thrusters, Environment and Sensors pages;
  modes Manual levers / Joystick / Joystick auto heading / Auto position; on-screen joystick, keyboard and USB gamepad
- Power plant: 4 generators, bus A / bus B, bus tie breaker, load % and power limitation
- Drills: thruster trips, bus blackout, generator trips, sensor faults, all references lost, drive-off
- Alarms (flashing, ACK, sound with mute), consequence analysis (the DP-2 worst-single-failure check), downloadable event log
- Coming next: screen and controls redesign, then the Transtech polish (offline, demo and visitor modes)

## Keys
`0-8` cameras · `W A S D` / arrows joystick · `Q`/`E` twist · `V` weather · `L` labels · `C` cargo · `T` taut wire ·
`K` sensor debug · `P` thrust bars · `H` old HUD · `R` reset

## Run it locally
Open the folder in VS Code and start **Live Server** on `index.html` (it must be served over http, not opened as a file).

All numbers are model values (see `src/config.js`), not data from a real vessel.
