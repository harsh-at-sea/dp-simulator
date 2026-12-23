// =============================================================
// navigation.js — the DP system's "eyes" (Level 8), run at 10 Hz:
//   sensor readings -> voting (gyros, wind, MRU) -> position references
//   (convert + check + weight) -> Kalman filter -> estimated state.
// Nothing here reads the true physics state: only sensors.js does that.
// The DP controller (Level 9) uses nav.estimate() and nav.wind().
// reset() starts the filter again (used when the ship is moved by hand: R key, test mode).
// =============================================================

import { createVoting } from './voting.js';
import { createReferences } from './references.js';
import { createEstimator } from './estimator.js';

export function createNavigation(sensors) {
  const nav = {
    voting: null, references: null, estimator: null,
    // actuators = { thrust: what the thrusters report back }
    update(dt, t, actuators = {}) {
      const voted = nav.voting.update(t);
      const est = nav.estimator.out.mode === 'STARTING' ? null : nav.estimator.out;   // no estimate until the first fix
      const accepted = nav.references.update(t, voted, est);
      nav.estimator.update(dt, t, accepted, voted.heading.value, { ...actuators, wind: voted.wind, heave: voted.mru.heave });
      return nav.estimator.out;
    },
    estimate: () => nav.estimator.out,      // { north, east, headingDeg, u, v, rDegS, sigmaPos, valid, mode, ... }
    wind: () => nav.voting.out.wind,        // relative wind { speedKn, fromDeg (off the bow), status }
    reset() {
      const was = nav.references ? nav.references.list().map((r) => [r.name, r.enabled]) : [];
      nav.voting = createVoting(sensors);
      nav.references = createReferences(sensors);
      for (const [name, on] of was) nav.references.setEnabled(name, on);   // keep the DPO's on/off choices
      nav.estimator = createEstimator();
    },
  };
  nav.reset();
  return nav;
}
