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
// =============================================================

import { CONFIG } from '../config.js';

export function createPower(model) {
  const P = CONFIG.power, TP = CONFIG.thrusterPowerKw;

  const gens = Object.entries(P.generators).map(([name, g]) => ({ name, bus: g.bus, ratingKw: g.ratingKw, online: true, loadKw: 0 }));
  const buses = {
    A: { name: 'A', blackout: false, alive: true, loadKw: 0, availableKw: 0, loadPercent: 0, limit: 1 },
    B: { name: 'B', blackout: false, alive: true, loadKw: 0, availableKw: 0, loadPercent: 0, limit: 1 },
  };
  const state = { busTieClosed: P.busTieClosedAtStart, buses, gens };

  // Power a thruster draws at its present thrust (kW)
  const drawKw = (t) => TP[t.name] * Math.pow(Math.min(1, Math.abs(t.thrust) / t.maxThrust), 1.5);

  function update() {
    // 1. Which buses are alive? With the tie closed, a blackout on either bus kills both.
    const anyBlackout = buses.A.blackout || buses.B.blackout;
    for (const b of Object.values(buses)) {
      const dead = state.busTieClosed ? anyBlackout : b.blackout;
      const gensOnline = gens.filter((g) => g.online && (state.busTieClosed || g.bus === b.name));
      b.alive = !dead && gensOnline.length > 0;
    }

    // 2. Thruster availability and status
    for (const t of model.list) {
      t.available = !t.tripped && buses[t.bus].alive;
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
      t.status = t.tripped ? 'TRIPPED' : !buses[t.bus].alive ? 'NO POWER' : t.powerLimit < 0.999 ? 'LIMITED' : 'OK';
    }
  }

  // ---------- Operator / drill actions ----------
  const setBusTie = (closed) => { state.busTieClosed = closed; };
  const setBlackout = (bus, on) => { buses[bus].blackout = on; };
  const setGenerator = (name, online) => { const g = gens.find((x) => x.name === name); if (g) g.online = online; };
  function reset() {
    for (const b of Object.values(buses)) b.blackout = false;
    for (const g of gens) g.online = true;
    state.busTieClosed = P.busTieClosedAtStart;
  }

  return { state, update, setBusTie, setBlackout, setGenerator, reset, drawKw };
}
