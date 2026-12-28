// =============================================================
// power.js — the ship's power plant (Level 11). No 3D or UI code.
//
//   G1 G2            G3 G4          4 diesel generators
//     │ │              │ │
//   ══BUS A══[ tie ]══BUS B══        2 switchboards, joined by the bus tie breaker
//     │   │            │   │
//    BT1 AZ-P         BT2 AZ-S       thrusters (+ hotel load on each bus)
//
// BUS TIE OPEN (split, the usual DP-2 set-up): each bus runs on its own two
//   generators. A fault on one bus cannot reach the other.
// BUS TIE CLOSED: the two buses share all four generators, but a short circuit
//   or blackout on one bus takes the whole switchboard down with it (this model
//   has no fast protection to split the buses in time).
//
// Each 0.02 s step:
//   1. A bus is DEAD if it was blacked out (drill) or none of its generators runs.
//   2. Each thruster is available only if it is not tripped and its bus is alive.
//   3. POWER LIMIT: if all thrusters on a bus ran flat out, would the online
//      generators cope? Thruster power grows with thrust^1.5, so if the bus has
//      only a share S of the power needed, each thruster is limited to S^(2/3)
//      of its maximum thrust (e.g. half the power -> 63 % thrust). Real DP power
//      management does this so an overloaded bus does not black out.
//   4. LOAD % = (hotel load + power the thrusters draw now) / online generator power.
//
// GENERATORS: RUNNING, STOPPED (by the operator, ready), STARTING (12 s) or
//   FAILED (tripped). With STANDBY START on, a stopped generator starts by itself
//   when the load is high, when another one on its side trips, or when its
//   switchboard is dead. That last case is called blackout recovery.
// =============================================================

import { CONFIG } from '../config.js';

export function createPower(model, log = { add() {} }) {
  const P = CONFIG.power, TP = CONFIG.thrusterPowerKw;

  const gens = Object.entries(P.generators).map(([name, g]) => ({ name, bus: g.bus, ratingKw: g.ratingKw, state: 'RUNNING', online: true, startsIn: 0, loadKw: 0 }));
  const buses = {
    A: { name: 'A', blackout: false, alive: true, loadKw: 0, availableKw: 0, loadPercent: 0, limit: 1 },
    B: { name: 'B', blackout: false, alive: true, loadKw: 0, availableKw: 0, loadPercent: 0, limit: 1 },
  };
  const state = { busTieClosed: P.busTieClosedAtStart, standbyStart: P.standbyStartAtStart, buses, gens }, highLoad = { A: 0, B: 0 };

  // Power a thruster draws at its present thrust (kW)
  const drawKw = (t) => TP[t.name] * Math.pow(Math.min(1, Math.abs(t.thrust) / t.maxThrust), 1.5);

  const put = (g, st) => { g.state = st; g.online = st === 'RUNNING'; };
  const mates = (bus) => gens.filter((g) => state.busTieClosed || g.bus === bus);
  function start(name) { const g = gens.find((x) => x.name === name); if (g?.state !== 'STOPPED') return false; put(g, 'STARTING'); g.startsIn = P.startSeconds; log.add('POWER', `Generator ${name} starting`); return true; }
  function stop(name) { const g = gens.find((x) => x.name === name); if (!g || !['RUNNING', 'STARTING'].includes(g.state)) return false; put(g, 'STOPPED'); log.add('POWER', `Generator ${name} stopped by the operator`); return true; }
  // Start one stopped generator on this side, unless one is already coming
  function callStandby(bus, why) { const L = mates(bus); if (!state.standbyStart || L.some((g) => g.state === 'STARTING')) return; const g = L.find((x) => x.state === 'STOPPED'); if (g) { log.add('POWER', `Automatic start: ${why}`); start(g.name); } }

  function update(dt = 0) {
    for (const g of gens) if (g.state === 'STARTING' && (g.startsIn -= dt) <= 0) { put(g, 'RUNNING'); log.add('POWER', `Generator ${g.name} running and connected`); }
    for (const b of Object.values(buses)) {
      if (b.blackout) continue;
      highLoad[b.name] = b.alive && b.loadPercent > P.warnLoadPercent ? highLoad[b.name] + dt : 0;
      if (highLoad[b.name] > P.standbyAfterSeconds) { highLoad[b.name] = 0; callStandby(b.name, `load on bus ${b.name} is high`); }
      if (!b.alive) callStandby(b.name, `bus ${b.name} is dead`);
    }
    // 1. Which buses are alive? With the tie closed, a blackout on either bus kills both.
    const anyBlackout = buses.A.blackout || buses.B.blackout;
    for (const b of Object.values(buses)) {
      const dead = state.busTieClosed ? anyBlackout : b.blackout;
      const gensOnline = gens.filter((g) => g.online && (state.busTieClosed || g.bus === b.name));
      b.alive = !dead && gensOnline.length > 0;
    }

    // 2. Thruster availability and status
    for (const t of model.list) {
      t.available = !t.tripped && t.selected && buses[t.bus].alive;
    }

    // 3 + 4. Power available, limits and load, per island (one shared island if the tie is closed)
    const islands = state.busTieClosed ? [['A', 'B']] : [['A'], ['B']];
    for (const names of islands) {
      const alive = names.every((n) => buses[n].alive);
      const availableKw = alive ? gens.filter((g) => g.online && names.includes(g.bus)).reduce((s, g) => s + g.ratingKw, 0) : 0;
      const hotel = names.reduce((s, n) => s + P.hotelLoadKw[n], 0);
      const thr = model.list.filter((t) => names.includes(t.bus));
      const fullKw = thr.reduce((s, t) => s + TP[t.name], 0);            // all thrusters flat out
      const budget = Math.max(0, availableKw - hotel);
      const limit = !alive ? 0 : budget >= fullKw ? 1 : Math.pow(budget / fullKw, 2 / 3);
      const loadKw = alive ? hotel + thr.reduce((s, t) => s + drawKw(t), 0) : 0;
      for (const n of names) {
        const b = buses[n];
        b.availableKw = availableKw;       // with the tie closed both show the shared plant
        b.limit = limit;
        b.loadKw = loadKw;
        b.loadPercent = availableKw > 0 ? (loadKw / availableKw) * 100 : 0;
      }
      // generators share the load equally
      const running = gens.filter((g) => g.online && names.includes(g.bus));
      for (const g of gens.filter((x) => names.includes(x.bus))) g.loadKw = alive && g.online ? loadKw / running.length : 0;
      for (const t of thr) t.powerLimit = limit;
    }
    for (const t of model.list) {
      t.status = t.tripped ? 'TRIPPED' : !buses[t.bus].alive ? 'NO POWER' : !t.selected ? 'NOT IN DP' : t.powerLimit < 0.999 ? 'LIMITED' : 'OK';
    }
  }

  // ---------- Operator / drill actions ----------
  const setBusTie = (closed) => { state.busTieClosed = closed; };
  const setBlackout = (bus, on) => { buses[bus].blackout = on; };
  const setGenerator = (name, online) => { const g = gens.find((x) => x.name === name); if (!g) return; if (!online) { put(g, 'FAILED'); callStandby(g.bus, `generator ${name} tripped`); } else if (g.state === 'FAILED') put(g, 'RUNNING'); };
  function clearFaults() { for (const b of Object.values(buses)) b.blackout = false; for (const g of gens) if (g.state === 'FAILED') put(g, 'RUNNING'); }
  function reset() { clearFaults(); for (const g of gens) put(g, 'RUNNING'); state.busTieClosed = P.busTieClosedAtStart; state.standbyStart = P.standbyStartAtStart; }

  return { state, update, setBusTie, setBlackout, setGenerator, start, stop, clearFaults, reset, drawKw };
}
