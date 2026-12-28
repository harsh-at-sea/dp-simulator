// =============================================================
// consequence.js — consequence analysis, the DP-2 check (Level 11).
//
// The question, asked every few seconds:
//   "If the WORST SINGLE FAILURE happened right now, could the thrusters that
//    are left still hold the ship against the present weather?"
//
// 1. WEATHER FORCE: the DP cannot measure current or wave drift, but in steady
//    station keeping the thrusters push exactly against the weather. So the
//    DP's own average demand (X ahead, Y sideways, N turn, filtered over 30 s)
//    is its best estimate of the weather force. Add a 10 % margin for gusts.
// 2. FAILURE CASES: for this ship the worst single failures are the loss of a
//    whole switchboard:
//      lose bus A -> bow tunnel 1 + port azimuth gone
//      lose bus B -> bow tunnel 2 + starboard azimuth gone
//    With the bus tie CLOSED a fault on one bus blacks out both, so that case
//    leaves no thrusters at all. Thrusters already tripped stay out too.
// 3. TEST: run the same thrust allocation on a COPY of the thrusters with the
//    failed ones removed, and see how much of the needed force they can give.
//    If any axis gets less than 98 % (and is short by more than 10 kN, or
//    400 kN·m for turning), that failure would cause a DRIFT-OFF.
// 4. RESULT: OK (green) or FAILED (red) with the failure that would do it.
// 5. DOES SHE KNOW WHERE SHE IS? Thrusters are no use without a position. With no
//    reference in use the answer is NO POSITION (red). With only one or two the
//    thruster answer stands, but the class is not met: REFERENCES (yellow). DP-2
//    work normally needs three references in use.
// Only meaningful in AUTO POSITION; otherwise the check is idle.
// =============================================================

import { CONFIG } from '../config.js';
import { createAllocator } from '../sim/allocation.js';

const AXIS = { X: 'ahead/astern', Y: 'sideways', N: 'turning' };

export function createConsequence({ model, power, dp, nav, log }) {
  const C = CONFIG.consequence;
  const avg = { X: 0, Y: 0, N: 0 };
  let timer = 0, started = false;
  const result = { status: 'IDLE', text: 'Consequence analysis runs in AUTO POSITION', cases: [], force: { ...avg } };

  // Copy of the thrusters with some removed, for a "what if" allocation
  function survivors(lostBuses) {
    const list = model.list.map((t) => ({ ...t, available: t.available && !lostBuses.includes(t.bus) }));
    return { list, byName: Object.fromEntries(list.map((t) => [t.name, t])) };
  }

  function check(need) {
    const tie = power.state.busTieClosed;
    const cases = ['A', 'B'].map((bus) => {
      const lost = tie ? ['A', 'B'] : [bus];
      const copy = survivors(lost);
      const left = copy.list.filter((t) => t.available);
      const r = left.length ? createAllocator(copy).allocate(need) : { percent: { X: 0, Y: 0, N: 0 }, achieved: { X: 0, Y: 0, N: 0 } };
      // Is an axis short? Below 98 % AND missing more than the small tolerance
      const short = (a) => {
        const missing = Math.abs(need[a]) - r.achieved[a] * Math.sign(need[a] || 1);
        return r.percent[a] < C.passPercent && missing > (a === 'N' ? C.toleranceKnm : C.toleranceKn);
      };
      const shortAxes = ['X', 'Y', 'N'].filter(short);
      const worstAxis = shortAxes.length ? shortAxes.reduce((a, b) => (r.percent[a] <= r.percent[b] ? a : b)) : 'X';
      return {
        name: `Loss of bus ${bus}${tie ? ' (bus tie closed: total blackout)' : ''}`,
        left: left.map((t) => t.label),
        percent: r.percent,
        worstAxis,
        ok: shortAxes.length === 0,
      };
    });
    return cases;
  }

  function say(status, text) {
    const before = result.status; result.status = status; result.text = text;
    if (before !== status) log.add('CA', `Consequence analysis ${status}: ${text}`);
  }

  // Called by the DP at 10 Hz
  function update(dt) {
    if (dp.state.mode !== 'POSITION') {
      started = false;
      if (result.status !== 'IDLE') { result.status = 'IDLE'; result.text = 'Consequence analysis runs in AUTO POSITION'; result.cases = []; }
      return result;
    }
    const est = nav.estimate(), refs = nav.references.list().filter((r) => r.weight > 0).length;
    // 5. Known at once, no need to wait for the next check
    if (est.mode === 'DEAD RECKONING' || est.mode === 'POSITION LOST') {
      say('NO POSITION', est.mode === 'POSITION LOST' ? 'Not DP-2: position is lost, she is not being held' : 'Not DP-2: no position reference, she is held on the ship model only');
      result.cases = []; timer = 10; return result;      // the weather average from before is kept; first check 10 s after position is back
    }
    // 1. Average DP demand = estimated weather force (start from the present demand)
    const d = dp.state.demand;
    const k = started ? 1 - Math.exp(-dt / C.forceFilterSeconds) : 1;
    started = true;
    for (const a of ['X', 'Y', 'N']) avg[a] += (d[a] - avg[a]) * k;

    timer -= dt;
    if (timer > 0) return result;
    timer = C.everySeconds;

    const m = 1 + C.marginPercent / 100;
    const need = { X: avg.X * m, Y: avg.Y * m, N: avg.N * m };
    result.force = { ...need };
    result.cases = check(need);
    const bad = result.cases.filter((c) => !c.ok);
    if (bad.length === 0) {
      if (refs < C.minReferences) say('REFERENCES', `Not DP-2: only ${refs} position reference${refs === 1 ? '' : 's'} in use, ${C.minReferences} needed`);
      else say('OK', 'DP-2 OK: the ship can hold position after the loss of either bus');
    } else {
      const w = bad.reduce((a, b) => (a.percent[a.worstAxis] <= b.percent[b.worstAxis] ? a : b));
      say('FAILED', `${w.name} would cause drift-off, only ${w.percent[w.worstAxis].toFixed(0)} % of the ${AXIS[w.worstAxis]} force left`);
    }
    return result;
  }

  return { update, result };
}
