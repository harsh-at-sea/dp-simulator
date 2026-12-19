// =============================================================
// caption.js — picks ONE plain-English sentence that says what the ship
// is doing right now and why (Visitor mode). It only reads the state;
// it never changes anything. The first rule that matches wins.
// =============================================================

// s = { dpOn, err, pushing, sincePush, failedLabel, sinceFail, maxThrust, windKn, waveHs,
//       turningDeg, caStatus, drifting }
export function pickCaption(s) {
  if (!s.dpOn) return 'DP is switching on: the computer is reading the GPS, laser and compasses before it takes control.';
  if (s.pushing) return 'A big shove, like a wave or a bump, is pushing the ship sideways. The thrusters push back as hard as they can.';
  if (s.drifting && s.windKn >= 25) return `The weather is stronger than the thrusters from this angle, so the ship is losing its spot (${s.err.toFixed(0)} m). A real DP officer would stop work and move away.`;
  if (s.sincePush < 90 && s.err > 1.5) return `The ship was pushed ${s.err.toFixed(0)} m off its spot. The DP computer is bringing it back slowly and smoothly.`;
  if (s.err > 6) return `The ship is ${s.err.toFixed(0)} m from its spot. The DP computer is bringing it back at a slow, safe speed.`;
  if (s.failedLabel && s.sinceFail < 25) return `${s.failedLabel} has failed. The computer noticed at once and shares its work between the other thrusters.`;
  if (Math.abs(s.turningDeg) > 6) return 'The ship is turning its bow into the weather, because a ship is much easier to hold head-on than side-on.';
  if (s.failedLabel) return `${s.failedLabel} is still out of action, yet the ship holds its spot with the thrusters it has left.`;
  if (s.caStatus === 'FAILED') return 'The ship is holding, but with so little power to spare that one more failure would make it drift. On a real ship that is a warning to stop work.';
  if (s.windKn >= 40) return `Storm: ${s.windKn.toFixed(0)} knot wind and ${s.waveHs.toFixed(0)} m waves. The thrusters are working at up to ${s.maxThrust.toFixed(0)} % to hold the ship within ${Math.max(1, s.err).toFixed(0)} m.`;
  if (s.windKn >= 20) return `Strong wind and waves push the ship. The computer keeps adjusting the thrusters (up to ${s.maxThrust.toFixed(0)} %) to stay on the same spot.`;
  return 'This ship has no anchor down: GPS and a laser measure where it is, and a computer steers the thrusters so it stays on the same spot.';
}
