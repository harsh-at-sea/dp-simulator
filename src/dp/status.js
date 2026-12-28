// =============================================================
// status.js — the traffic light of the DP operation.
//
// Offshore crews agree BEFORE a job what they will do when something goes
// wrong, and write it in a table (ASOG: Activity Specific Operating Guidelines).
// Each line of the table is green, blue, yellow or red. The worst line decides:
//
//   GREEN   all normal: work
//   BLUE    something changed, she is still safe: stop, look, talk
//   YELLOW  one more failure may be too much: make the work safe, get ready to leave
//   RED     she cannot be trusted to hold: stop now and move away
//
// This file only reads what the DP already knows (alarms, references,
// thrusters, power, consequence analysis). There is one table of limits for each
// kind of work (config.js, status.activities) and the operator can change them.
// They are our own simple numbers (GUESS), not a real vessel's ASOG.
// =============================================================
import { CONFIG } from '../config.js';

export const LEVELS = ['GREEN', 'BLUE', 'YELLOW', 'RED'];
const KIND = { dgps1: 'satellite', dgps2: 'satellite', fanbeam: 'laser', cyscan: 'laser', hpr: 'sound' };

export function createStatus({ dp, nav, model, power, alarms, consequence, capability, computers, getLimits, log }) {
  const out = { level: 'OFF', rows: [], reason: '' }; let waiting = 0;                 // half seconds a new level has been waiting
  function update() {
    const before = out.level, L = getLimits();
    if (dp.state.mode !== 'POSITION') { out.level = 'OFF'; out.rows = []; out.reason = ''; if (before !== 'OFF') log.add('STATUS', 'Status light off: not in Auto position'); return; }
    const on = (id) => alarms.list.some((a) => a.active && a.id === id), est = nav.estimate(), rows = [], row = (name, value, level, why = '') => rows.push({ name, value, level, why });

    const d = dp.state.error.dist, e = Math.abs(dp.state.error.headingDeg);
    row('Position', est.valid ? `${d.toFixed(1)} m off` : 'lost', !est.valid || on('posAlarm') ? 3 : on('posWarn') ? 2 : 0, !est.valid ? 'position is lost' : 'she is off her spot');
    row('Heading', `${e.toFixed(1)}° off`, on('hdgAlarm') ? 3 : on('hdgWarn') ? 2 : 0, 'bow off heading');

    const all = nav.references.list(), used = all.filter((r) => r.weight > 0), kinds = new Set(used.map((r) => KIND[r.name])).size;
    row('References', `${used.length} in use, ${kinds} kind${kinds === 1 ? '' : 's'}`, used.length < 2 ? 3 : used.length < L.refs || kinds < 2 ? 2 : used.length < all.length ? 1 : 0, used.length < 2 ? 'fewer than two left' : `only ${used.length} in use`);

    const out1 = Object.entries(nav.voting.out.sensorStatus).filter(([, v]) => v !== 'OK').length;
    row('Other sensors', out1 ? `${out1} not used` : 'all agree', on('gyroVote') ? 2 : out1 ? 1 : 0, 'a sensor is out');

    const ready = model.list.filter((t) => t.available).length;
    row('Thrusters', `${ready} of ${model.list.length} in DP`, ready < model.list.length ? 2 : 0, `${model.list.length - ready} thruster${model.list.length - ready > 1 ? 's' : ''} out`);

    const buses = Object.values(power.state.buses), dead = buses.filter((b) => !b.alive), load = Math.max(...buses.map((b) => b.loadPercent)), gens = power.state.gens.filter((g) => g.online).length;
    row('Power', dead.length ? `switchboard ${dead.map((b) => b.name).join(', ')} dead` : `${gens} generators, ${load.toFixed(0)}%`, dead.length || (L.tieOpen && power.state.busTieClosed) ? 2 : load > CONFIG.power.warnLoadPercent || power.state.gens.some((g) => g.state === 'FAILED') ? 1 : 0, dead.length ? 'a switchboard is dead' : L.tieOpen && power.state.busTieClosed ? 'bus tie must be open' : 'less spare power');

    const down = ['A', 'B'].filter((n) => computers[n] !== 'OK').length;
    row('DP computers', `${2 - down} of 2, ${computers.inCommand} in command`, down ? 2 : 0, 'no spare computer');

    const wind = nav.wind(), cap = capability.result.failed, i = Math.round(((wind.fromDeg % 360) / 360) * cap.length) % cap.length, limit = cap[i], share = wind.speedKn / Math.max(1, limit), failed = consequence.result.status === 'FAILED';
    row('Worst failure', `wind ${wind.speedKn.toFixed(0)}, limit ${limit.toFixed(0)} kn`, failed ? 2 : share > L.windShare ? 1 : 0, failed ? 'one more: she drifts' : 'wind near the limit');

    const worst = Math.max(...rows.map((r) => r.level)), why = rows.find((r) => r.level === worst);
    // One bad reading must not make the light jump: a change waits 3 s. Red never waits.
    if (LEVELS[worst] === before) waiting = 0; else if (worst !== 3 && before !== 'OFF' && ++waiting < 6) return; waiting = 0;
    out.level = LEVELS[worst]; out.rows = rows; out.reason = worst ? why.why : '';
    if (before !== out.level) log.add('STATUS', `Status ${out.level}${worst ? `: ${why.why}` : ''}`);
  }
  return { update, result: out };
}
