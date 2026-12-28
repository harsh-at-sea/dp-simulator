// =============================================================
// failures.js — the drills (Level 11): failures an instructor can inject.
// Each drill only BREAKS something in the "real" ship (thrusters, power,
// sensors). It never tells the DP what happened: the DP must find out by
// itself, through voting, reference checks, power status and alarms —
// exactly as on a real vessel.
//
//   Trip a thruster          the thruster stops (its breaker opens)
//   Blackout bus A / B       that switchboard goes dead: its thrusters stop
//   Trip a generator         one generator stops: its bus has less power
//   DGPS 1 drifts            its position slowly walks away (should be voted out)
//   Gyro 2 freezes           it repeats the same heading (should be voted out)
//   Wind sensor 1 reads 0    a dead anemometer (the other two outvote it)
//   MRU 2 freezes            it repeats the same roll and pitch (outvoted)
//   All references lost      DGPS 1 + 2, Fanbeam, CyScan and HPR give nothing
//   Satellite outage         both DGPS lost at once (one cause: GNSS / correction signal)
//   Bad visibility           both lasers (Fanbeam + CyScan) lost: fog, heavy rain, something in the way
//   HPR lost                 the acoustic reference stops (thruster noise / air under the hull)
//   Drive-off                port azimuth stuck at full thrust at its present angle
//   DP computer A / B fails  the other one takes over; with both gone there is no DP at all
//   Reset all                everything back to normal
// =============================================================

export function createFailures({ model, power, sensors, computers, log }) {
  const active = {};                       // drill name -> true while it is on
  const REFS = ['dgps1', 'dgps2', 'fanbeam', 'cyscan', 'hpr'];

  const set = (key, on, text) => {
    if (!!active[key] === on) return;
    active[key] = on;
    log.add('DRILL', `${on ? 'START' : 'END  '} ${text}`);
  };

  function tripThruster(name, on) {
    const t = model.byName[name];
    t.tripped = on;
    if (!on && t.stuck) { t.stuck = null; active.driveOff = false; }   // resetting a tripped drive-off thruster clears it
    set(`trip_${name}`, on, `${t.label} ${on ? 'tripped' : 'reset'}`);
  }
  function blackout(bus, on) {
    power.setBlackout(bus, on);
    set(`blackout_${bus}`, on, `Blackout of bus ${bus}${on && power.state.busTieClosed ? ' (bus tie CLOSED: whole switchboard)' : ''}`);
  }
  function tripGenerator(name, on) {
    power.setGenerator(name, !on);
    set(`gen_${name}`, on, `Generator ${name} ${on ? 'tripped' : 'back online'}`);
  }
  function sensorFault(key, name, fault, on, text) {
    sensors.setFault(name, on ? fault : 'ok');
    set(key, on, text);
  }
  const dgps1Drift = (on) => sensorFault('dgps1Drift', 'dgps1', 'drift', on, 'DGPS 1 drifting slowly');
  const gyro2Freeze = (on) => sensorFault('gyro2Freeze', 'gyro2', 'frozen', on, 'Gyro 2 frozen');
  const wind1Zero = (on) => sensorFault('wind1Zero', 'anemo1', 'zero', on, 'Wind sensor 1 reading zero');
  const mru2Freeze = (on) => sensorFault('mru2Freeze', 'mru2', 'frozen', on, 'MRU 2 frozen');
  function allRefsLost(on) {
    for (const n of REFS) sensors.setFault(n, on ? 'off' : 'ok');
    set('allRefsLost', on, 'All position references lost');
  }
  function gnssOutage(on) {
    for (const n of ['dgps1', 'dgps2']) sensors.setFault(n, on ? 'off' : 'ok');
    set('gnssOutage', on, 'Satellite outage: DGPS 1 and DGPS 2 lost');
  }
  function laserVisibility(on) {
    for (const n of ['fanbeam', 'cyscan']) sensors.setFault(n, on ? 'off' : 'ok');
    set('laserVisibility', on, 'Bad visibility: Fanbeam and CyScan lost');
  }
  const hprLost = (on) => sensorFault('hprLost', 'hpr', 'off', on, 'HPR lost (acoustic noise)');
  const cyscanDrift = (on) => sensorFault('cyscanDrift', 'cyscan', 'drift', on, 'CyScan drifting (wrong target)');
  function driveOff(on) {
    const t = model.byName.sternAzimuthPort;
    t.stuck = on ? { angle: t.angle } : null;
    set('driveOff', on, on ? `Drive-off: ${t.label} stuck at full thrust, ${Math.round(t.angle)}°` : `Drive-off cleared (${t.label})`);
  }

  function computerFault(name, on) { computers[name] = on ? 'FAILED' : 'OK'; set(`dpc_${name}`, on, `DP computer ${name} ${on ? 'failed' : 'running again'}`); }

  function resetAll() {
    computers.A = computers.B = 'OK';
    for (const t of model.list) { t.tripped = false; t.stuck = null; }
    power.clearFaults();                                                // what the OPERATOR stopped stays stopped
    for (const s of sensors.list) sensors.setFault(s.name, 'ok');
    for (const k of Object.keys(active)) active[k] = false;
    log.add('DRILL', 'RESET ALL: thrusters, power and sensors back to normal');
  }

  return { active, tripThruster, blackout, tripGenerator, dgps1Drift, gyro2Freeze, wind1Zero, mru2Freeze, allRefsLost, gnssOutage, laserVisibility, hprLost, cyscanDrift, driveOff, computerFault, resetAll };
}
