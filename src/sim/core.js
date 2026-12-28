// =============================================================
// core.js — the whole simulator without any graphics.
//
//   50 x a second : thrusters, weather and the ship's motion (truth)
//   10 x a second : the DP computer: sensors -> voting -> references ->
//                   Kalman filter -> controller -> thrust allocation
//
// It runs in its own thread (worker.js), like a real DP computer in its
// cabinet. The 3D view and the DP console are only windows on it: they
// send COMMANDS in, and get a SNAPSHOT back 30 times a second.
// =============================================================

import { CONFIG } from '../config.js';
import { createVesselPhysics } from './physics.js';
import { createThrusterModel } from './thrusterModel.js';
import { createAllocator } from './allocation.js';
import { createEnvironment } from './environment.js';
import { createPower } from './power.js';
import { createDisturbance } from './disturbance.js';
import { createSensors } from '../dp/sensors.js';
import { createNavigation } from '../dp/navigation.js';
import { createDpController } from '../dp/controller.js';
import { createFailures } from '../dp/failures.js';
import { createConsequence } from '../dp/consequence.js';
import { createCapability } from '../dp/capability.js';
import { createAlarms } from '../dp/alarms.js';
import { createStatus } from '../dp/status.js';
import { createRov } from './rov.js';
import { rigDistance, rigDistanceInTurn, RIG_LIMIT } from '../utils/rig.js';
import { createDrills } from './drills.js';
import { createEventLog } from '../dp/eventLog.js';
import { DEG2RAD, wrap360, wrap180 } from '../utils/units.js';

export const PHYSICS_DT = 1 / CONFIG.sim.physicsHz;
const STEPS_PER_DP = Math.round(CONFIG.sim.physicsHz / CONFIG.sim.dpHz);

export function createSimulator() {
  let t = 0, steps = 0, mode = 'STANDBY', activity = CONFIG.status.start, radii = { ...CONFIG.status.activities[activity] };      // radii = the limits of the present work
  const computers = { A: 'OK', B: 'OK', inCommand: 'A' }, notes = { steadyStop: '', refused: '' };                        // two DP computers get the same readings; one is in command
  const physics = createVesselPhysics(), ship = physics.state, thr = createThrusterModel(), alloc = createAllocator(thr);
  const env = createEnvironment(), sensors = createSensors(), nav = createNavigation(sensors), dp = createDpController();
  const events = createEventLog(() => t), power = createPower(thr, events), failures = createFailures({ model: thr, power, sensors, computers, log: events });
  const consequence = createConsequence({ model: thr, power, dp, nav, log: events }), capability = createCapability(thr), push = createDisturbance(), rov = createRov();
  const alarms = createAlarms({ dp, nav, model: thr, power, consequence, log: events, getSimTime: () => t, getRadii: () => radii, rov, computers, notes });
  const status = createStatus({ dp, nav, model: thr, power, alarms, consequence, capability, computers, getLimits: () => radii, log: events });
  const stick = { x: 0, y: 0, n: 0 }, levers = Object.fromEntries(thr.list.map((q) => [q.name, { thrust: 0, angle: 0 }]));
  const pose = { north: 0, east: 0, headingDeg: 0, u: 0, v: 0, r: 0 };            // where the ship really is, wave movement included
  events.add('INFO', 'Simulator started');

  function dpCycle(dt) {
    const est = nav.update(dt, t, { thrust: thr.forces(false) });                  // only readings go in here, never the truth
    const auto = dp.update(dt, est, nav.wind());
    const J = CONFIG.joystick, js = { X: stick.x * J.maxSurge, Y: stick.y * J.maxSway, N: stick.n * J.maxYaw };
    if (mode === 'MANUAL') for (const q of thr.list) { q.cmdThrust = (levers[q.name].thrust / 100) * q.maxThrust; q.cmdAngle = levers[q.name].angle; }
    else if (mode === 'STANDBY') for (const q of thr.list) q.cmdThrust = 0;
    else alloc.allocate(mode === 'JOYSTICK' ? js : mode === 'JS_HDG' ? { X: js.X, Y: js.Y, N: auto.N } : auto);
    // the spare DP computer takes over by itself. It got the same readings all the time, so the ship feels nothing
    if (computers[computers.inCommand] !== 'OK') {
      const other = computers.inCommand === 'A' ? 'B' : 'A';
      if (computers[other] === 'OK') { computers.inCommand = other; events.add('DP', `DP computer ${other} has taken over`); }
      else if (mode === 'AUTO' || mode === 'JS_HDG') setMode('STANDBY');
    }
    // steady speed: stop in time before the rig
    if (dp.state.steady.speed) {
      const p = dp.stopsAt(), q = dp.state.target, d = rigDistance(p.north, p.east, q.headingDeg);
      if (d < RIG_LIMIT + 2 && d < rigDistance(q.north, q.east, q.headingDeg)) { dp.setSteadySpeed(0); notes.steadyStop = `Steady speed stopped: the rig is ahead`; events.add('MODE', notes.steadyStop); }
    }
    // follow target: the setpoint takes a step when the ROV leaves its circle
    if (rov.state.following && mode !== 'AUTO') rov.stop();
    if (rov.state.following && !est.valid) rov.stop('the ship has lost her own position');
    const jump = rov.follow(dt, !!sensors.byName.hpr.reading, dp.state.setpoint); if (jump) dp.moveSetpoint(jump.north, jump.east);
    consequence.update(dt); alarms.update(dt);
    if (steps % (STEPS_PER_DP * 5) === 0) status.update();
    drills.update();
    if (steps % (STEPS_PER_DP * 2) === 0) capability.update(est.current.speedKn);
  }

  function shipPointElevation(q) {                                                // water above a propeller shaft
    const h = ship.headingDeg * DEG2RAD, n = pose.north + q.x * Math.cos(h) - q.y * Math.sin(h), e = pose.east + q.x * Math.sin(h) + q.y * Math.cos(h);
    const lift = env.motion.heave + q.x * env.motion.pitch * DEG2RAD - q.y * env.motion.roll * DEG2RAD;
    return q.z + env.elevation(e, -n, t) - lift;
  }

  function step() {
    const dt = PHYSICS_DT;
    if (steps % STEPS_PER_DP === 0) dpCycle(dt * STEPS_PER_DP);
    steps++;
    power.update(dt); rov.step(dt); thr.update(dt);
    const w = env.waterVelocity(), h = ship.headingDeg * DEG2RAD, c = Math.cos(h), s = Math.sin(h);
    if (steps % 5 === 0) thr.updateLosses({ u: ship.u - w.north * c - w.east * s, v: ship.v + w.north * s - w.east * c }, shipPointElevation);
    const f = thr.forces(), e = env.update(dt, ship, t), p = push.update(dt);
    physics.setWaterVelocity(w.north, w.east);
    physics.applyForces(f.X + e.X + p.X, f.Y + e.Y + p.Y, f.N + e.N + p.N);
    physics.step(dt);
    const wv = env.wave;
    Object.assign(pose, { north: ship.north + wv.surge * c - wv.sway * s, east: ship.east + wv.surge * s + wv.sway * c, headingDeg: wrap360(ship.headingDeg + wv.yawDeg), u: ship.u, v: ship.v, r: ship.r });
    const r = env.readout();
    let used = 0, max = 0; for (const q of thr.list) { used += Math.abs(q.thrust); max += q.maxThrust; }
    sensors.update(dt, { ship: pose, motion: env.motion, relWindKn: r.relWindKn, relWindFromDeg: r.relWindFromDeg, hs: env.now.waveHs, thrustLoad: used / max }, t);
    t += dt;
  }

  const MODE_NAME = { STANDBY: 'Standby', MANUAL: 'Manual levers', JOYSTICK: 'Joystick', JS_HDG: 'Joystick, auto heading', AUTO: 'Auto position' };
  function setMode(m) {
    if (!MODE_NAME[m] || m === mode) return { ok: true };
    const est = nav.estimate();
    if ((m === 'AUTO' || m === 'JS_HDG') && computers.A !== 'OK' && computers.B !== 'OK') { events.add('INFO', `${MODE_NAME[m]} refused: no DP computer`); return { ok: false }; }
    if ((m === 'AUTO' && !est.valid) || (m === 'JS_HDG' && !est.headingValid)) { events.add('INFO', `${MODE_NAME[m]} refused: no valid position or heading`); return { ok: false }; }
    if (m === 'MANUAL') for (const q of thr.list) levers[q.name] = { thrust: Math.round((q.cmdThrust / q.maxThrust) * 100), angle: Math.round(q.angle) };   // levers start where the thrusters are
    if (mode === 'JS_HDG' && m === 'AUTO') { /* heading setpoint is kept */ }
    dp.setMode(m === 'AUTO' ? 'POSITION' : m === 'JS_HDG' ? 'HEADING' : 'OFF', est);
    mode = m; events.add('MODE', MODE_NAME[m]); return { ok: true };
  }
  function reset() {
    physics.reset(); Object.assign(pose, ship); setMode('STANDBY'); sensors.clearReadings(); nav.reset(); failures.resetAll(); power.reset(); rov.recall(); notes.steadyStop = notes.refused = ''; activity = CONFIG.status.start; radii = { ...CONFIG.status.activities[activity] }; dp.setMoveLimits(CONFIG.dpController.setpointSpeed, CONFIG.dpController.setpointTurnRate); for (const r of nav.references.list()) nav.references.setEnabled(r.name, true); Object.assign(stick, { x: 0, y: 0, n: 0 });
    for (const q of thr.list) { q.thrust = 0; q.selected = true; }
    events.add('INFO', 'Ship put back at the start position');
  }

  // Exercises with a score. settle: hold position for 40 s before the clock starts
  const drills = createDrills({ log: events, sim: { power, failures, alarms, nav, dp, thr, env, physics, rigDistance, mode: () => mode, time: () => t, reset, settle() { for (let i = 0; i < 100; i++) step(); setMode('AUTO'); for (let i = 0; i < 2000; i++) step(); } } });

  // The last guard: an order that brings the HULL inside the limit round the rig is refused, unless it takes her further away than now
  function tooClose(n, e, heading) {
    const q = dp.state.target, d = Math.min(rigDistance(n, e, heading), rigDistanceInTurn(q.north, q.east, q.headingDeg, heading)); if (d >= RIG_LIMIT || rigDistance(n, e, heading) > rigDistance(q.north, q.east, q.headingDeg)) { notes.refused = ''; return false; }
    notes.refused = `Order refused: her hull would be ${d.toFixed(0)} m from the rig, the limit is ${RIG_LIMIT} m`; events.add('MODE', notes.refused); return true;
  }

  // Everything a window may ask for. Each one is also a line in the event log where it matters.
  const commands = {
    mode: (m) => setMode(m), stick: (x, y, n) => Object.assign(stick, { x, y, n }),
    lever: (name, thrust, angle) => { if (levers[name]) Object.assign(levers[name], { thrust, angle }); },
    steadySpeed: (v) => { rov.stop(); notes.steadyStop = ''; dp.setSteadySpeed(v); events.add('MODE', v ? `Steady speed ahead ${(v / 0.5144).toFixed(1)} kn` : 'Steady speed off, stopping'); },
    steadyTurn: (r) => { if (r && [0, 45, 90, 135, 180, 225, 270, 315].some((h) => rigDistance(dp.state.setpoint.north, dp.state.setpoint.east, h) < RIG_LIMIT)) { notes.refused = 'Steady turn refused: too close to the rig to turn freely'; events.add('MODE', notes.refused); return; } notes.refused = ''; dp.setSteadyTurn(r); events.add('MODE', r ? `Steady turn to ${r > 0 ? 'starboard' : 'port'}, ${Math.round(Math.abs(r) * 60)}° a minute` : 'Steady turn off'); },
    activity: (name) => { if (CONFIG.status.activities[name]) { activity = name; radii = { ...CONFIG.status.activities[name] }; events.add('STATUS', `Work: ${name}`); } },
    limit: (key, up) => { const S = CONFIG.status, r = S.range[key]; if (!r) return; radii[key] = Math.max(r[0], Math.min(r[1], radii[key] + (up ? 1 : -1) * S.steps[key])); if (key === 'warn' || key === 'hdgWarn') { const a = key === 'warn' ? 'alarm' : 'hdgAlarm'; radii[a] = Math.max(radii[a], radii[key] + 0.5); } if (key === 'alarm' || key === 'hdgAlarm') { const w = key === 'alarm' ? 'warn' : 'hdgWarn'; radii[w] = Math.min(radii[w], radii[key] - 0.5); } },
    setpoint: (n, e) => { if (tooClose(n, e, dp.state.setpoint.headingDeg)) return; rov.stop(); notes.steadyStop = ''; dp.setSetpoint(n, e); events.add('MODE', `Position setpoint ${n.toFixed(1)} N ${e.toFixed(1)} E`); },
    move: (ahead, stbd) => { const h = dp.state.target.headingDeg * DEG2RAD; dp.moveSetpoint(ahead * Math.cos(h) - stbd * Math.sin(h), ahead * Math.sin(h) + stbd * Math.cos(h)); events.add('MODE', `Move: ${ahead} m ahead, ${stbd} m to starboard`); },
    answerReturn: (goBack) => { if (dp.answerReturn(goBack)) events.add('MODE', goBack ? 'Going back to the old spot' : 'Staying here: this is the new setpoint'); },   // after POSITION LOST
    hold: () => { rov.stop(); notes.steadyStop = notes.refused = ''; const e = nav.estimate(); dp.setSetpoint(e.north, e.east); dp.setHeading(e.headingDeg); events.add('MODE', 'Present position and heading taken as setpoint'); },
    heading: (d) => { if (mode === 'AUTO' && tooClose(dp.state.setpoint.north, dp.state.setpoint.east, d)) return; dp.setHeading(d); events.add('MODE', `Heading setpoint ${String(Math.round(wrap360(d))).padStart(3, '0')}°`); },
    vane: (on) => { if (on && [0, 45, 90, 135, 180, 225, 270, 315].some((h) => rigDistance(dp.state.setpoint.north, dp.state.setpoint.east, h) < RIG_LIMIT)) { notes.refused = 'Bow to weather refused: too close to the rig to turn freely'; events.add('MODE', notes.refused); return; } notes.refused = ''; dp.setVane(on); events.add('MODE', on ? 'Auto weathervane on' : 'Auto weathervane off'); },
    limits: (speed, turn) => { dp.setMoveLimits(speed, turn); events.add('MODE', speed ? `Move speed ${(speed / 0.5144).toFixed(1)} kn` : `Turn rate ${Math.round(turn * 60)}° a minute`); }, gains: (g) => { dp.setGains(g); events.add('MODE', `Gain ${g}`); },
    reference: (name, on) => { nav.references.setEnabled(name, on); events.add('MODE', `${sensors.byName[name].label} ${on ? 'enabled' : 'disabled'}`); },
    ack: (id) => (id ? alarms.ack(id) : alarms.ackAll()), busTie: (on) => { power.setBusTie(on); events.add('POWER', `Bus tie ${on ? 'CLOSED' : 'OPEN'}`); },
    generator: (name, run) => (run ? power.start(name) : power.stop(name)), standby: (on) => { power.state.standbyStart = on; events.add('POWER', `Automatic generator start ${on ? 'ON' : 'OFF'}`); },
    select: (name, on) => { const q = thr.byName[name]; if (q && q.selected !== on) { q.selected = on; events.add('THRUST', `${q.label} ${on ? 'put in DP' : 'taken out of DP'} by the operator`); } },
    follow: (on) => { if (on) { if (mode !== 'AUTO') return; rov.launch({ north: dp.state.setpoint.north, east: dp.state.setpoint.east }); rov.start(); events.add('MODE', 'Follow target: ROV'); } else { rov.stop(); events.add('MODE', 'Follow target off'); } }, recallRov: () => rov.recall(),
    drill: (id, student) => drills.start(id, student), stopDrill: () => drills.stop(), closeDrill: () => drills.closeResult(),
    weather: (v) => env.set(v), preset: (name, atOnce) => { env.applyPreset(name, atOnce); events.add('INFO', `Weather: ${name}`); },
    fail: (kind, ...a) => failures[kind]?.(...a), clearFailures: () => failures.resetAll(), push: (side) => { push.push(side); events.add('DRILL', 'Ship pushed sideways'); }, reset,
  };
  function command(name, ...args) { return commands[name] ? commands[name](...args) : undefined; }

  // ---------- Snapshot: plain numbers and texts only, so it can be sent to other windows ----------
  let sentEvents = 0;
  function snapshot() {
    const e = nav.estimate(), s = dp.state, v = nav.voting.out, r = env.readout();
    const f = thr.forces(false);
    return {
      t, mode, true: { ...pose }, motion: { heave: env.motion.heave, roll: env.motion.roll, pitch: env.motion.pitch },
      est: { ...e, bias: { ...e.bias }, wave: { ...e.wave }, current: { ...e.current } },
      dp: { vane: s.vane, setpoint: { ...s.setpoint }, target: { ...s.target }, oldSpot: s.oldSpot ? { ...s.oldSpot } : null, error: { ...s.error }, demand: { ...s.demand }, parts: s.parts, gain: dp.gains().name, toGo: { metres: Math.hypot(s.setpoint.north - s.target.north, s.setpoint.east - s.target.east), seconds: dp.timeToGo() }, speed: s.moveSpeed, turn: s.turnRate, steady: { ...s.steady }, alloc: { ...alloc.result().percent } },
      thrust: f, force: { wind: { ...env.force().wind }, waves: { ...env.force().waves }, water: { ...physics.hydro() }, thrust: thr.forces() },      // the TRUE forces, only for the "How she holds" page
      stick: { ...stick }, radii: { ...radii },
      thrusters: thr.list.map((q) => { const vis = thr.visualFor(q); return { name: q.name, label: q.label, type: q.type, bus: q.bus, max: q.maxThrust, thrust: q.thrust, angle: q.angle, cmdThrust: q.cmdThrust, cmdAngle: q.cmdAngle, rpm: vis.rpmPercent, loss: q.loss, status: q.status, selected: q.selected, tripped: q.tripped, kw: power.drawKw(q), lever: { ...levers[q.name] }, forbidden: q.forbiddenCentre }; }),
      computers: { ...computers }, status: { activity, level: status.result.level, reason: status.result.reason, rows: status.result.rows.map((q) => ({ ...q })) }, rov: { ...rov.state, route: undefined }, drill: drills.view(),
      power: { standby: power.state.standbyStart, tie: power.state.busTieClosed, buses: Object.values(power.state.buses).map((b) => ({ ...b })), gens: power.state.gens.map((g) => ({ ...g })) },
      refs: nav.references.list().map((q) => ({ name: q.name, label: q.label, status: q.status, weight: q.weight, enabled: q.enabled, pos: q.pos ? { ...q.pos } : null, sigma: Math.sqrt(q.variance), tests: q.tests })),
      vote: { heading: { ...v.heading }, wind: { ...v.wind }, mru: { ...v.mru }, sensors: { ...v.sensorStatus } },
      sensors: sensors.list.map((q) => ({ name: q.name, label: q.label, kind: q.kind, reading: q.reading ? { ...q.reading } : null })),
      env: { settings: { ...env.settings }, now: { ...env.now }, windKn: r.windNowKn, windFromDeg: r.windNowFromDeg, relWindKn: r.relWindKn, relWindFromDeg: r.relWindFromDeg, currentKn: r.currentNowKn, sea: env.sea(), wave: { ...env.wave } },
      ca: { status: consequence.result.status, text: consequence.result.text, cases: consequence.result.cases }, cap: capability.result,
      alarms: alarms.list.map((a) => ({ id: a.id, level: a.level, text: a.text, time: a.time, active: a.active, acked: a.acked })), unacked: alarms.unackedLevel(),
      failures: { ...failures.active },
    };
  }
  const newEvents = () => { const list = events.entries.slice(sentEvents).map((q) => ({ sim: q.sim, wall: q.wall.getTime(), kind: q.kind, text: q.text })); sentEvents = events.entries.length; return list; };
  const allEvents = () => events.entries.map((q) => ({ sim: q.sim, wall: q.wall.getTime(), kind: q.kind, text: q.text }));
  return { step, command, snapshot, newEvents, allEvents, time: () => t, parts: { physics, thr, env, nav, dp, sensors, power, failures, consequence, alarms, capability, rov, drills, status } };
}
