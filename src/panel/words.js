// =============================================================
// words.js — one plain sentence: what is the DP doing right now?
//
// "The weather pushes her astern and to port with 12 tonnes. The thrusters
//  push back ahead and to starboard." For visitors who never saw a DP ship.
// The weather force is not measured on any ship. When she keeps still, the
// thrusters push exactly as hard as the weather, so we read it from them.
// =============================================================
import { deg3 } from './parts.js';

const G = 9.81, clock = (t) => (t < 60 ? `${Math.max(5, Math.ceil(t / 5) * 5)} seconds` : `${Math.floor(t / 60)} min ${String(Math.floor((t % 60) / 10) * 10).padStart(2, '0')} s`);
// (ahead, starboard) -> "ahead and to starboard"
export function direction(x, y) {
  const m = Math.hypot(x, y) || 1, a = x / m, b = y / m, fore = Math.abs(a) > 0.35 ? (a > 0 ? 'ahead' : 'astern') : '', side = Math.abs(b) > 0.35 ? (b > 0 ? 'to starboard' : 'to port') : '';
  return [fore, side].filter(Boolean).join(' and ');
}

export function createWords() {
  let X = 0, Y = 0, last = 0;
  return (s) => {
    const dt = Math.max(0, Math.min(1, s.t - last)), k = last ? 1 - Math.exp(-dt / 8) : 1; last = s.t; X += (s.thrust.X - X) * k; Y += (s.thrust.Y - Y) * k;       // average over about 8 s, or the words would flicker
    const e = s.est, h = (e.headingDeg * Math.PI) / 180, tonnes = Math.hypot(X, Y) / G, dead = s.power.buses.filter((b) => !b.alive).map((b) => b.name), out = s.thrusters.filter((t) => !['OK', 'LIMITED'].includes(t.status)).length;
    if (e.mode === 'POSITION LOST') return 'The DP has lost its position. Nobody is holding the ship: take the joystick.';
    if (s.mode === 'STANDBY') return `DP is off and the thrusters are stopped. ${e.speedKn > 0.08 ? `Wind and current are carrying her ${direction(e.u, e.v)} at ${e.speedKn.toFixed(1)} knots.` : 'Soon the wind and current will carry her away.'}`;
    if (s.mode === 'MANUAL') return 'You control each thruster yourself. Drag the needle on a gauge. Try to keep her still: it is hard.';
    if (s.mode === 'JOYSTICK') return `You are steering. The DP shares your joystick order between the ${4 - out} thrusters.`;
    if (s.mode === 'JS_HDG') return `You push her with the joystick. The DP holds the heading at ${deg3(s.dp.setpoint.headingDeg)}°.`;
    const go = Math.hypot(s.dp.setpoint.north - s.dp.target.north, s.dp.setpoint.east - s.dp.target.east), turn = Math.abs(((s.dp.setpoint.headingDeg - e.headingDeg + 540) % 360) - 180);
    if (s.dp.oldSpot) return 'Her position is back. The DP stopped her where she is now and waits for your order: go back, or stay? See the Alarms page.';
    const off = s.dp.error.dist, hurt = dead.length ? `Switchboard ${dead.join(' and ')} is dead. ` : out ? `${out} ${out > 1 ? 'thrusters are' : 'thruster is'} out. ` : '';
    if (off > s.radii.alarm) return `${hurt}She is ${off.toFixed(0)} m off her spot and ${e.speedKn > 0.15 && s.dp.error.dist > 8 ? 'the thrusters are fighting to bring her back.' : 'coming back.'}`;
    if (s.dp.steady.speed) return `Going ahead at a steady ${(s.dp.steady.speed / 0.5144).toFixed(1)} knots. She stops by herself before the rig, or press Speed to stop her.`;
    if (s.dp.steady.rot) return `Turning steadily to ${s.dp.steady.rot > 0 ? 'starboard' : 'port'} on her spot. Press Turn to stop.`;
    if (go > 1) return `${s.rov.following ? 'Following the ROV' : 'Moving to the new position'}: ${go.toFixed(0)} m to go, about ${clock(s.dp.toGo.seconds)} left.`;
    if (turn > 3 && !s.dp.vane) return `Turning to ${deg3(s.dp.setpoint.headingDeg)}°, about ${clock(s.dp.toGo.seconds)} left, and holding her position at the same time.`;
    if (e.mode === 'DEAD RECKONING') return `No position reference left. The DP is guessing her position from its model of the ship, for ${Math.max(0, 60 - e.drSeconds).toFixed(0)} s more.`;
    if (s.rov.following) return `${hurt}Following the ROV. She stands still until it leaves its ${s.rov.radius} m circle.`;
    if (tonnes < 1.2) return `${hurt}Hardly any weather. The thrusters only need small touches to hold her.`;
    return `${hurt}The weather pushes her ${direction(-X, -Y)} with ${tonnes.toFixed(0)} tonnes. The thrusters push back ${direction(X, Y)}, so she stays.`;
  };
}
