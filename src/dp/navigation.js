// =============================================================
// navigation.js — the DP system's "eyes" (Level 8), run at 10 Hz:
//   sensor readings -> voting (gyros, wind, MRU) -> position references
//   (convert + check + weight) -> Kalman filter -> estimated state.
// Nothing here reads the true physics state: only sensors.js does that.
// Level 9's DP controller will use navigation.estimate() and .wind().
// =============================================================

import { createVoting } from './voting.js';
import { createReferences } from './references.js';
import { createEstimator } from './estimator.js';

export function createNavigation(sensors) {
  const voting = createVoting(sensors);
  const references = createReferences(sensors);
  const estimator = createEstimator();

  function update(dt, t) {
    const voted = voting.update(t);
    const est = estimator.out.mode === 'STARTING' ? null : estimator.out;   // no estimate until the first fix
    const accepted = references.update(t, voted, est);
    estimator.update(dt, t, accepted, voted.heading.value);
    return estimator.out;
  }

  return {
    update, voting, references, estimator,
    estimate: () => estimator.out,          // { north, east, headingDeg, u, v, rDegS, sigmaPos, valid, mode, ... }
    wind: () => voting.out.wind,            // relative wind { speedKn, fromDeg (off the bow), status }
  };
}
