// =============================================================
// drills.js — exercises with a score.
//
// The instructor starts one. The ship is put back, holds position, and after a
// while something fails (the student does not know what or when). A list of
// CHECKS gives points for the right actions:
//   by   : do this within so many seconds after the failure
//   keep : never let this happen until the exercise ends
// 100 points in all, 70 to pass. The checks only look at what the student did and
// what the ship did. The numbers are our own simple training limits (GUESS), not
// an official test.
// =============================================================
import { wrap180 } from '../utils/units.js';
import { CONFIG } from '../config.js';

const m = (x) => x.toFixed(1);
// c = what the checks may look at: see look() in createDrills
export const DRILLS = [
  { id: 'move', name: 'Move the ship', weather: 'Moderate', failAfter: 0, seconds: 330, brief: 'Move her 20 m astern and turn her to heading 030°. Do it in Auto position, without an alarm.',
    checks: [{ by: 60, points: 20, text: 'New position ordered', test: (c) => c.spotMoved > 10 }, { by: 90, points: 20, text: 'Heading 030° ordered', test: (c) => Math.abs(wrap180(c.dp.setpoint.headingDeg - 30)) < 1.5 },
      { by: 300, points: 30, text: 'She stands within 2 m of a spot 20 m astern, heading 030°', test: (c) => Math.abs(c.astern - 20) < 2 && Math.abs(c.abeam) < 2 && Math.abs(wrap180(c.heading - 30)) < 2 }, { keep: true, points: 30, text: 'No position or heading alarm', test: (c) => !c.has('posAlarm') && !c.has('hdgAlarm') }] },
  { id: 'reference', name: 'A position reference goes wrong', weather: 'Moderate', failAfter: 35, seconds: 180, brief: 'Hold her on this spot. Watch the instruments and act when something is wrong.', start: (f) => f.dgps1Drift(true),
    checks: [{ by: 75, points: 30, text: 'Alarm acknowledged', test: (c) => c.ackedAll }, { by: 120, points: 40, text: 'DGPS 1 switched off', test: (c) => !c.ref('dgps1').enabled }, { keep: true, points: 15, text: 'No healthy reference switched off', test: (c) => ['dgps2', 'fanbeam', 'cyscan', 'hpr'].every((n) => c.ref(n).enabled) }, { keep: true, points: 15, text: 'Never more than 3 m off', test: (c) => c.off < 3 }] },
  { id: 'runaway', name: 'A thruster runs away', weather: 'Moderate', failAfter: 35, seconds: 150, brief: 'Hold her on this spot. Watch the instruments and act when something is wrong.', start: (f) => f.driveOff(true),
    checks: [{ by: 50, points: 50, text: 'Port azimuth taken out of DP', test: (c) => !c.thruster('sternAzimuthPort').selected }, { by: 80, points: 15, text: 'Alarms acknowledged', test: (c) => c.ackedAll }, { keep: true, points: 15, text: 'No healthy thruster taken out', test: (c) => ['bowTunnel1', 'bowTunnel2', 'sternAzimuthStbd'].every((n) => c.thruster(n).selected) }, { keep: true, points: 20, text: 'Never more than 15 m off', test: (c) => c.off < 15 }] },
  { id: 'power', name: 'A switchboard goes dead', weather: 'Moderate', failAfter: 35, seconds: 150, brief: 'Generator G3 is stopped to save fuel, and automatic start is switched off. Hold her on this spot and act when something is wrong.', prepare: (x) => { x.power.stop('G3'); x.power.state.standbyStart = false; }, start: (f) => f.tripGenerator('G4', true),
    checks: [{ by: 45, points: 45, text: 'Generator G3 started', test: (c) => c.gen('G3').online || c.gen('G3').state === 'STARTING' }, { by: 80, points: 15, text: 'Alarms acknowledged', test: (c) => c.ackedAll }, { by: 90, points: 20, text: 'Switchboard B alive again', test: (c) => c.power.buses.B.alive }, { keep: true, points: 20, text: 'Never more than 4 m off, bus tie left open', test: (c) => c.off < 4 && !c.power.busTieClosed }] },
  { id: 'blackout', name: 'Half the ship in rough weather', weather: 'Rough', failAfter: 40, seconds: 260, brief: 'Rough weather. Hold her on this spot and act when something is wrong.', start: (f) => f.blackout('A', true),
    checks: [{ by: 45, points: 20, text: 'Alarms acknowledged', test: (c) => c.ackedAll }, { by: 60, points: 45, text: 'Bow ordered into the weather', test: (c) => c.dp.vane || Math.abs(wrap180(c.dp.setpoint.headingDeg - c.windFrom)) < 12 }, { by: 240, points: 20, text: 'Bow within 15° of the wind', test: (c) => Math.abs(wrap180(c.heading - c.windFrom)) < 15 }, { keep: true, points: 15, text: 'Never more than 15 m off, bus tie left open', test: (c) => c.off < 15 && !c.power.busTieClosed }] },
  { id: 'lost', name: 'All position references lost', weather: 'Moderate', failAfter: 35, seconds: 260, brief: 'Hold her on this spot. Something will fail and come back later. Finish with the ship safe in Auto position.', start: (f) => f.allRefsLost(true), later: [110, (f) => f.allRefsLost(false)],
    checks: [{ by: 60, points: 35, text: 'Joystick taken before the position was lost', test: (c) => c.mode === 'JOYSTICK' || c.mode === 'JS_HDG' }, { by: 60, points: 10, text: 'Alarms acknowledged', test: (c) => c.ackedAll }, { by: 230, after: 112, points: 30, text: 'Back in Auto position when the references returned', test: (c) => c.mode === 'AUTO' && c.est.valid }, { keep: true, points: 25, text: 'Never more than 40 m from the start, or hull nearer than 25 m to the rig', test: (c) => c.fromStart < 40 && c.rig > 25 }] },
];
export const PASS = 70;

export function createDrills({ sim, log }) {
  let run = null, lastResult = null;
  const { power, failures, alarms, nav, dp, thr, env, physics, rigDistance } = sim;

  function look() {
    const ship = physics.state, est = nav.estimate(), dn = ship.north - run.spot.north, de = ship.east - run.spot.east, h = (run.spot.headingDeg * Math.PI) / 180, sn = dp.state.setpoint.north - run.spot.north, se = dp.state.setpoint.east - run.spot.east;
    return { mode: sim.mode(), dp: dp.state, est, heading: ship.headingDeg, off: sim.mode() === 'AUTO' ? dp.state.error.dist : Math.hypot(dn, de), fromStart: Math.hypot(dn, de), astern: -(dn * Math.cos(h) + de * Math.sin(h)), abeam: -dn * Math.sin(h) + de * Math.cos(h), spotMoved: Math.hypot(sn, se), rig: rigDistance(ship.north, ship.east, ship.headingDeg), windFrom: env.now.windFromDeg,
      power: power.state, has: (id) => alarms.list.some((a) => a.id === id && a.time >= run.t0), ackedAll: run.raised && alarms.list.every((a) => a.acked), ref: (n) => nav.references.list().find((r) => r.name === n), thruster: (n) => thr.byName[n], gen: (n) => power.state.gens.find((g) => g.name === n) };
  }
  function start(id, student = '') {
    const d = DRILLS.find((q) => q.id === id); if (!d) return;
    stop(false); sim.reset(); env.applyPreset(d.weather, true); d.prepare?.(sim); sim.settle(); alarms.clear();
    const t0 = sim.time(), s = dp.state.setpoint;
    run = { d, student: String(student).slice(0, 40), t0, failAt: t0 + (d.failAfter ? d.failAfter + Math.random() * 15 : 0), failed: !d.failAfter, laterDone: !d.later, spot: { ...s }, checks: d.checks.map((c) => ({ text: c.text, points: c.points, state: 'open', at: null })), maxOff: 0 }; lastResult = null;
    log.add('DRILL', `EXERCISE "${d.name}"${run.student ? ` for ${run.student}` : ''}`);
  }
  function finish() {
    const score = run.checks.reduce((n, c) => n + (c.state === 'done' ? c.points : 0), 0);
    lastResult = { startT: run.t0, failT: run.d.failAfter ? run.failAt : null, endT: sim.time(), id: run.d.id, name: run.d.name, student: run.student, score, pass: score >= PASS, maxOff: run.maxOff, checks: run.checks, wall: Date.now() };
    log.add('DRILL', `EXERCISE ENDED: ${score} of 100, ${score >= PASS ? 'passed' : 'not passed'}`); run = null; failures.resetAll();
  }
  function stop(say = true) { if (run && say) log.add('DRILL', 'EXERCISE STOPPED by the instructor'); if (run) failures.resetAll(); run = null; lastResult = null; }

  // 10 x a second
  function update() {
    if (!run) return; const t = sim.time(), d = run.d;
    if (!run.failed && t >= run.failAt) { run.failed = true; run.failAt = t; d.start(failures); }
    if (run.failed && !run.laterDone && t - run.failAt >= d.later[0]) { run.laterDone = true; d.later[1](failures); }
    if (run.failed && alarms.list.some((a) => a.time >= run.failAt)) run.raised = true;
    const c = look(), since = t - run.failAt; run.maxOff = Math.max(run.maxOff, c.fromStart);
    if (run.failed) d.checks.forEach((q, i) => { const r = run.checks[i]; if (r.state !== 'open') return;
      if (q.keep) { if (!q.test(c)) { r.state = 'missed'; r.at = since; } } else if (since >= (q.after || 0) && q.test(c)) { r.state = 'done'; r.at = since; } else if (since > q.by) { r.state = 'missed'; r.at = null; } });
    const waiting = d.checks.some((q, i) => !q.keep && run.checks[i].state === 'open');
    if (run.failed && !waiting) run.quiet = (run.quiet ?? t);                                          // all done: 20 more seconds, to see whether she really holds
    if (since > d.seconds || (run.quiet && t - run.quiet > 20 && run.laterDone)) { d.checks.forEach((q, i) => { if (q.keep && run.checks[i].state === 'open') run.checks[i].state = 'done'; }); finish(); }
  }
  const view = () => ({ running: run ? { id: run.d.id, name: run.d.name, brief: run.d.brief, student: run.student, seconds: sim.time() - run.t0, failed: run.failed && run.d.failAfter > 0, checks: run.checks.map((c) => ({ ...c })), maxOff: run.maxOff } : null, result: lastResult });
  return { start, stop, update, view, closeResult: () => { lastResult = null; } };
}
