// =============================================================
// voting.js — choosing which heading, wind and motion sensors to
// believe (Level 8). Works only from sensor READINGS.
//
// GYROS (2-out-of-3): each gyro is compared with the other two.
//   A gyro that agrees (within 1 deg) with at least one other is accepted.
//   A gyro that disagrees with BOTH others is rejected: two good gyros
//   outvote one bad one. The heading used is the average of the accepted ones.
//   With only two left, if they disagree we cannot tell which is wrong:
//   both stay in, the one nearer the last good heading is used, and the
//   status warns "DISAGREE".
// WIND (3 sensors) and MRU (3 sensors): the same rule since 23 Dec 2026.
//   Three good ones: the average. One that disagrees with both others is
//   outvoted (REJECTED). With only two left that disagree, the one nearer
//   the last good value is used and the status warns "DISAGREE".
//   This is why DP class 2 ships carry three: with two you can see THAT one
//   is wrong, with three you can see WHICH one.
// FROZEN: a sensor whose reading has not changed at all for 4 s is rejected
//   (real sensors always have a little noise).
// =============================================================

import { CONFIG } from '../config.js';
import { angleDiff } from './geometry.js';
import { wrap360, DEG2RAD, RAD2DEG } from '../utils/units.js';

const R = CONFIG.references;

// Remembers when each sensor's value last changed (for the FROZEN check)
function frozenTracker() {
  const last = {};
  return (s, t) => {
    const key = JSON.stringify(s.reading);
    const m = last[s.name];
    if (!m || m.key !== key) { last[s.name] = { key, since: t }; return false; }
    return t - m.since > R.frozenSeconds;
  };
}

// Average of angles (deg) done with vectors, so 359 and 1 average to 0, not 180
function meanAngle(list) {
  let x = 0, y = 0;
  for (const a of list) { x += Math.cos(a * DEG2RAD); y += Math.sin(a * DEG2RAD); }
  return wrap360(Math.atan2(y, x) * RAD2DEG);
}

export function createVoting(sensors) {
  const isFrozen = frozenTracker();
  const out = {
    heading: { value: null, status: 'NO GYRO', used: [] },
    wind: { speedKn: 0, fromDeg: 0, status: 'NO WIND', used: [] },
    mru: { rollDeg: 0, pitchDeg: 0, heave: 0, status: 'NO MRU', used: [] },
    sensorStatus: {},                      // name -> 'OK' / 'REJECTED' / 'FROZEN' / 'NO DATA' / 'STANDBY'
  };

  // ---------- Gyros: 2-out-of-3 ----------
  function voteGyros(t) {
    const g = ['gyro1', 'gyro2', 'gyro3'].map((n) => sensors.byName[n]);
    const live = [];
    for (const s of g) {
      if (!s.reading) out.sensorStatus[s.name] = 'NO DATA';
      else if (isFrozen(s, t)) out.sensorStatus[s.name] = 'FROZEN';
      else live.push(s);
    }
    const h = (s) => s.reading.headingDeg;
    let accepted = [];
    let status = 'OK';
    if (live.length === 3) {
      accepted = live.filter((s) => live.some((o) => o !== s && Math.abs(angleDiff(h(s), h(o))) <= R.gyroLimitDeg));
      if (accepted.length === 0) { accepted = live; status = 'ALL DISAGREE'; }
      else if (accepted.length < 3) status = '2 of 3';
    } else if (live.length === 2) {
      if (Math.abs(angleDiff(h(live[0]), h(live[1]))) <= R.gyroLimitDeg) { accepted = live; status = 'ONLY 2'; }
      else {
        // cannot tell which is wrong: use the one nearer the last voted heading
        const ref = out.heading.value ?? h(live[0]);
        accepted = [live.reduce((a, b) => (Math.abs(angleDiff(h(a), ref)) <= Math.abs(angleDiff(h(b), ref)) ? a : b))];
        status = 'DISAGREE';
      }
    } else if (live.length === 1) { accepted = live; status = 'ONLY 1'; }
    for (const s of live) out.sensorStatus[s.name] = accepted.includes(s) ? 'OK' : 'REJECTED';
    out.heading = {
      value: accepted.length ? meanAngle(accepted.map(h)) : null,
      status: accepted.length ? status : 'NO GYRO',
      used: accepted.map((s) => s.name),
    };
  }

  // ---------- Two out of three (wind and MRU) ----------
  function voteThree(names, t, agree, average, distanceToLast) {
    const live = [];
    for (const s of names.map((n) => sensors.byName[n])) {
      if (!s.reading) out.sensorStatus[s.name] = 'NO DATA';
      else if (isFrozen(s, t)) out.sensorStatus[s.name] = 'FROZEN';
      else live.push(s);
    }
    const nearest = () => [live.reduce((a, b) => (distanceToLast(a.reading) <= distanceToLast(b.reading) ? a : b))];
    let used = live, status = 'OK';
    if (live.length === 3) {
      used = live.filter((s) => live.some((o) => o !== s && agree(s.reading, o.reading)));
      if (!used.length) { used = nearest(); status = 'DISAGREE'; } else if (used.length < 3) status = '2 of 3';
    } else if (live.length === 2) {
      if (agree(live[0].reading, live[1].reading)) status = 'ONLY 2'; else { used = nearest(); status = 'DISAGREE'; }
    } else if (live.length === 1) status = 'ONLY 1';
    for (const s of live) out.sensorStatus[s.name] = used.includes(s) ? 'OK' : 'REJECTED';
    return { used, status, value: used.length ? average(used.map((s) => s.reading)) : null };
  }

  function voteWind(t) {
    const last = out.wind;
    const r = voteThree(['anemo1', 'anemo2', 'anemo3'], t,
      (a, b) => Math.abs(a.speedKn - b.speedKn) <= R.windLimitKn && Math.abs(angleDiff(a.fromDeg, b.fromDeg)) <= R.windLimitDeg,
      (rs) => ({ speedKn: rs.reduce((s, x) => s + x.speedKn, 0) / rs.length, fromDeg: meanAngle(rs.map((x) => x.fromDeg)) }),
      (x) => Math.abs(x.speedKn - last.speedKn) + Math.abs(angleDiff(x.fromDeg, last.fromDeg)) / 4);
    out.wind = r.value ? { ...r.value, status: r.status, used: r.used.map((s) => s.name) } : { speedKn: 0, fromDeg: 0, status: 'NO WIND', used: [] };
  }

  function voteMru(t) {
    const last = out.mru;
    const r = voteThree(['mru1', 'mru2', 'mru3'], t,
      (a, b) => Math.abs(a.rollDeg - b.rollDeg) <= R.mruLimitDeg && Math.abs(a.pitchDeg - b.pitchDeg) <= R.mruLimitDeg,
      (rs) => ({ rollDeg: rs.reduce((s, x) => s + x.rollDeg, 0) / rs.length, pitchDeg: rs.reduce((s, x) => s + x.pitchDeg, 0) / rs.length, heave: rs.reduce((s, x) => s + x.heave, 0) / rs.length }),
      (x) => Math.abs(x.rollDeg - last.rollDeg) + Math.abs(x.pitchDeg - last.pitchDeg));
    out.mru = r.value ? { ...r.value, status: r.status, used: r.used.map((s) => s.name) } : { rollDeg: 0, pitchDeg: 0, heave: 0, status: 'NO MRU', used: [] };
  }

  // Called by the DP at 10 Hz
  function update(t) {
    voteGyros(t);
    voteWind(t);
    voteMru(t);
    return out;
  }

  return { update, out };
}
