// =============================================================
// alarms.js — the DP alarm system (Level 11). No drawing or sound here.
//
// Every DP cycle (10 Hz) each CHECK below looks at what the DP knows
// (its estimate, sensor voting, thruster and power status, consequence
// analysis) and says "my condition is on" or "off".
//
//   on for 2 s (or at once for trips)  -> alarm RAISED: time, text, level,
//                                         flashing + sound until acknowledged
//   operator presses ACK               -> stops flashing and sounding
//   condition goes off                 -> CLEARED; it leaves the list once acknowledged
//
// Levels: 'alarm' (red, act now) and 'warning' (yellow, look at it).
// Position and heading alarms clear only below 90 % of their limit, so an
// error sitting right on the line does not flicker on and off.
// While the DP is DELIBERATELY turning or moving to a new setpoint (and for
// 40 s after), the ship lags a little behind the moving target on purpose, so
// those two limits are 3 x wider (fix, Level 12: they used to alarm during
// every planned heading change).
// Everything is written to the event log.
// =============================================================

import { CONFIG } from '../config.js';
import { clock } from './eventLog.js';
import { wrap180 } from '../utils/units.js';

const REJECTED = ['FROZEN', 'JUMP', 'MEDIAN', 'DISAGREES', 'OUT OF RANGE', 'OLD DATA'];
const WHY = { MEDIAN: 'too far from the middle of the others', DISAGREES: 'the others do not agree with it', JUMP: 'its position jumped', FROZEN: 'its reading is stuck', 'OLD DATA': 'its data is old' };

export function createAlarms({ dp, nav, model, power, consequence, getRadii, log, getSimTime, rov, computers, notes }) {
  const A = CONFIG.alarms, F = CONFIG.failures, P = CONFIG.power;
  const list = [];                         // alarms shown: { id, level, text, time, active, acked }
  const pending = {};                      // id -> seconds the condition has been on
  const follow = {};                       // thruster name -> { secs, lastAngle }
  let manoeuvreTimer = 0;                  // s left of the relaxed limits after a planned move

  // ---------- The checks: each returns { id, level, text, delay } entries that are ON now ----------
  function checks(dt) {
    const on = [];
    const add = (id, level, text, delay = A.delaySeconds) => on.push({ id, level, text, delay });
    const isOn = (id) => list.some((a) => a.id === id && a.active);
    const est = nav.estimate();
    const s = dp.state;
    const starting = est.mode === 'STARTING' || getSimTime() < 5;

    // Planned manoeuvre in progress? (target still walking or turning towards the setpoint)
    const moving = s.mode !== 'OFF' && (!!s.steady.speed || !!s.steady.rot || Math.abs(wrap180(s.setpoint.headingDeg - s.target.headingDeg)) > 0.5
      || Math.hypot(s.setpoint.north - s.target.north, s.setpoint.east - s.target.east) > 0.5);
    manoeuvreTimer = moving ? A.manoeuvreSettleSeconds : Math.max(0, manoeuvreTimer - dt);
    const relax = manoeuvreTimer > 0 ? A.manoeuvreFactor : 1;

    // Position: warning circle and alarm circle (AUTO POSITION only)
    if (s.mode === 'POSITION' && est.valid) {
      const r = getRadii(), warn = r.warn * relax, alarm = r.alarm * relax;
      const d = s.error.dist;
      if (d > alarm || (isOn('posAlarm') && d > alarm * A.clearFraction)) add('posAlarm', 'alarm', `Off position ${d.toFixed(1)} m, alarm limit ${alarm} m`);
      else if (d > warn || (isOn('posWarn') && d > warn * A.clearFraction)) add('posWarn', 'warning', `Off position ${d.toFixed(1)} m, warning limit ${warn} m`);
    }
    // Heading deviation (whenever the DP holds heading)
    if (s.mode !== 'OFF') {
      const e = Math.abs(s.error.headingDeg);
      const L = getRadii(), hA = L.hdgAlarm * relax, hW = L.hdgWarn * relax;
      if (e > hA || (isOn('hdgAlarm') && e > hA * A.clearFraction)) add('hdgAlarm', 'alarm', `Off heading ${e.toFixed(1)}°, alarm limit ${hA}°`);
      else if (e > hW || (isOn('hdgWarn') && e > hW * A.clearFraction)) add('hdgWarn', 'warning', `Off heading ${e.toFixed(1)}°, warning limit ${hW}°`);
    }

    // Thrusters: trip, and "not following command" (how a DP notices a drive-off)
    for (const t of model.list) {
      if (t.tripped) add(`trip_${t.name}`, 'alarm', `${t.label} TRIPPED`, 0);
      const f = follow[t.name] || (follow[t.name] = { secs: 0, lastAngle: t.angle });
      const turning = Math.abs(wrap180(t.angle - f.lastAngle)) > 0.2;     // pod still swinging to its command: give it time
      f.lastAngle = t.angle;
      const thrustErr = Math.abs(t.cmdThrust - t.thrust) / t.maxThrust * 100;
      const angleErr = t.type === 'azimuth' && Math.abs(t.cmdThrust) > 0.05 * t.maxThrust ? Math.abs(wrap180(t.cmdAngle - t.angle)) : 0;
      const bad = t.available && !turning && (thrustErr > F.followErrorThrust || angleErr > F.followErrorAngleDeg);
      f.secs = bad ? f.secs + dt : 0;
      if (f.secs > F.followErrorSeconds) add(`follow_${t.name}`, 'alarm', `${t.label} NOT FOLLOWING COMMAND: actual ${Math.round(t.thrust / t.maxThrust * 100)} %${t.type === 'azimuth' ? ` at ${Math.round(t.angle)}°` : ''}, `
        + `command ${Math.round(t.cmdThrust / t.maxThrust * 100)} %${t.type === 'azimuth' ? ` at ${Math.round(t.cmdAngle)}°` : ''}: possible drive-off, trip it`, 0);
    }

    // Power: blackout, generators, load above 80 %, power limitation
    const ps = power.state;
    for (const b of Object.values(ps.buses)) {
      if (!b.alive) {
        const lost = model.list.filter((t) => t.bus === b.name).map((t) => t.label).join(', ');
        add(`blackout_${b.name}`, 'alarm', `BUS ${b.name} BLACKOUT: ${lost} lost`, 0);
        continue;
      }
      if (b.loadPercent > P.warnLoadPercent) add(`load_${b.name}`, 'warning', `Bus ${b.name} load ${b.loadPercent.toFixed(0)} % (above ${P.warnLoadPercent} %)`);
      if (b.limit < 0.999) add(`limit_${b.name}`, 'warning', `Bus ${b.name} short of power: its thrusters limited to ${(b.limit * 100).toFixed(0)} %`, 0);
    }
    for (const g of ps.gens) if (g.state === 'FAILED') add(`gen_${g.name}`, 'warning', `Generator ${g.name} (bus ${g.bus}) tripped`, 0);

    // Position references
    if (!starting) {
      for (const r of nav.references.list()) {
        if (r.enabled && REJECTED.includes(r.status)) add(`ref_${r.name}`, 'warning', `${r.label} rejected: ${WHY[r.status] || r.status.toLowerCase()}`);
      }
      if (est.mode === 'POSITION LOST') add('posLost', 'alarm', 'POSITION LOST: no position reference for ' + CONFIG.estimator.deadReckoningSeconds + ' s', 0);
      else if (est.mode === 'DEAD RECKONING') add('deadReck', 'alarm', 'ALL POSITION REFERENCES LOST: DP is running on its ship model', 0);
      else if (est.refsUsed === 1) add('oneRef', 'alarm', 'Only ONE position reference left: no cross-check');

      // Gyros, wind sensors, MRUs
      const v = nav.voting.out;
      if (['DISAGREE', 'ALL DISAGREE'].includes(v.heading.status)) add('gyroVote', 'alarm', `Gyro disagreement: cannot vote (${v.heading.status})`);
      for (const n of ['gyro1', 'gyro2', 'gyro3']) {
        const st = v.sensorStatus[n];
        if (st === 'REJECTED' || st === 'FROZEN') add(`gyro_${n}`, 'warning', `Gyro ${n.slice(-1)} ${st}: heading from the others`);
      }
      if (v.wind.status === 'DISAGREE') add('windVote', 'warning', `Wind sensors disagree: using ${v.wind.used.map((x) => 'sensor ' + x.slice(-1)).join(', ')}`);
      if (v.mru.status === 'DISAGREE') add('mruVote', 'warning', 'MRUs disagree');
      for (const [n, what] of [['anemo1', 'Wind sensor 1'], ['anemo2', 'Wind sensor 2'], ['anemo3', 'Wind sensor 3'], ['mru1', 'MRU 1'], ['mru2', 'MRU 2'], ['mru3', 'MRU 3']]) {
        const st = v.sensorStatus[n]; if (st === 'REJECTED' || st === 'FROZEN') add(`vote_${n}`, 'warning', `${what} ${st}: outvoted, not used`);
      }
    }

    if (computers) {
      const lost = ['A', 'B'].filter((n) => computers[n] !== 'OK');
      if (lost.length === 2) add('dpcBoth', 'alarm', 'BOTH DP COMPUTERS FAILED: nobody is holding the ship', 0);
      else if (lost.length) add('dpcOne', 'alarm', `DP computer ${lost[0]} failed: ${lost[0] === 'A' ? 'B' : 'A'} is in command, no spare`, 0);
    }
    if (notes?.steadyStop) add('steadyStop', 'warning', notes.steadyStop, 0);
    if (notes?.refused) add('refused', 'warning', notes.refused, 0);
    if (rov?.state.stopped) add('rovStop', 'warning', `Follow stopped: ${rov.state.stopped}`, 0);

    // Consequence analysis
    if (consequence.result.status === 'REFERENCES' && est.refsUsed > 1) add('refsFew', 'warning', consequence.result.text);
    if (s.oldSpot) add('posBack', 'warning', `Position is back. Holding here, ${Math.hypot(s.oldSpot.north - s.setpoint.north, s.oldSpot.east - s.setpoint.east).toFixed(0)} m from the old spot. Go back or stay?`, CONFIG.dpController.returnSettleSeconds);
    if (consequence.result.status === 'FAILED') add('ca', 'alarm', `Consequence analysis: ${consequence.result.text}`, 0);
    return on;
  }

  // ---------- Raise / clear ----------
  function update(dt) {
    const now = getSimTime();
    const on = checks(dt);
    const onIds = new Set(on.map((c) => c.id));
    for (const c of on) {
      pending[c.id] = (pending[c.id] || 0) + dt;
      if (pending[c.id] < c.delay) continue;
      const a = list.find((x) => x.id === c.id);
      if (a && a.active) { a.text = c.text; continue; }       // still on: keep the numbers fresh
      if (a) { a.active = true; a.acked = false; a.time = now; a.text = c.text; a.level = c.level; }
      else list.unshift({ id: c.id, level: c.level, text: c.text, time: now, active: true, acked: false });
      log.add(c.level === 'alarm' ? 'ALARM' : 'WARNING', c.text);
    }
    for (const id of Object.keys(pending)) if (!onIds.has(id)) delete pending[id];
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      if (a.active && !onIds.has(a.id)) {
        a.active = false;
        log.add('CLEARED', a.text);
        if (a.acked) list.splice(i, 1);
      }
    }
  }

  function ack(id) {
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      if ((id && a.id !== id) || a.acked) continue;
      a.acked = true;
      log.add('ACK', a.text);
      if (!a.active) list.splice(i, 1);
    }
  }

  // Highest level that is not yet acknowledged (drives the flashing and the sound)
  const unackedLevel = () => (list.some((a) => !a.acked && a.level === 'alarm') ? 'alarm' : list.some((a) => !a.acked) ? 'warning' : null);
  const timeText = (a) => clock(a.time);

  return { list, clear: () => { list.length = 0; for (const k of Object.keys(pending)) delete pending[k]; }, update, ack, ackAll: () => ack(null), unackedLevel, timeText };
}
