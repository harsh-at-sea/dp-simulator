// =============================================================
// alarmHelp.js — for every alarm: what it MEANS and what to DO.
//
// Only words live here. The alarms themselves are raised in dp/alarms.js,
// each with an id such as 'posAlarm' or 'trip_bowTunnel1'. For ids with a
// name behind the underscore, the part in front is looked up ('trip').
// The advice is simplified for training. On a real ship the vessel's own
// DP manual and decision table (ASOG) come first.
// =============================================================
const HELP = {
  posAlarm: ['She is outside the red circle around her spot.', 'Look why: weather, a thruster, or a wrong reference? Stop the work. If she does not come back, take the joystick and move away from the rig.'],
  posWarn: ['She is outside the yellow circle, but still inside the red one.', 'Watch the trend. Check thrusters, wind and references before it becomes an alarm.'],
  hdgAlarm: ['The bow has swung too far from the ordered heading.', 'Check the bow tunnels and the gyros. Turn the bow into the weather if the wind is too strong from the side.'],
  hdgWarn: ['The bow is a few degrees off the ordered heading.', 'Watch it. Check whether the thrusters are near their limit.'],
  trip: ['This thruster has stopped. The others are doing its share.', 'Stop the work. Check that she still holds, and read the consequence analysis: one more failure may be too much.'],
  follow: ['The DP orders one thing and this thruster does another. It may be pushing her off position: a drive-off.', 'Take that thruster out at once: Thrust page, Take out. The motor stops and the others hold her.'],
  blackout: ['This switchboard has no power, so every thruster on it has stopped.', 'Stop the work. The other switchboard must hold her now. Keep the bus tie open until the fault is known.'],
  load: ['The generators on this side are working close to their limit.', 'Start another generator on the Power page, or turn the bow into the weather to need less thrust.'],
  limit: ['There is not enough power, so the DP holds these thrusters below full thrust. That prevents a blackout.', 'Start a stopped generator on the Power page, or reduce the need for thrust: turn the bow into the weather.'],
  gen: ['This generator has stopped. Its switchboard has less power left.', 'Start another one on the Power page if one is stopped. Find out why this one tripped.'],
  ref: ['The DP compared this position reference with the others and does not trust it. It is not used.', 'Check it on the Sensors page. If it stays wrong, switch it off. Make sure three others are in use.'],
  refsFew: ['She holds position, but DP class 2 work normally needs three position references. If one more goes wrong the DP may not know which to believe.', 'Bring another reference back. Do not start work close to the rig until you have three.'],
  oneRef: ['Only one position reference is left. If it is wrong, nobody will notice.', 'Stop the work, bring another reference back, and be ready to move away.'],
  deadReck: ['No position reference is left. The DP guesses where she is from its model of the ship. That is only good for a short time.', 'Stop the work now. Bring a reference back within a minute, or take the joystick.'],
  posLost: ['The DP no longer knows where she is and has stopped holding position. She is drifting.', 'Take the joystick and use your eyes and the radar. Move away from the rig.'],
  posBack: ['References are back, but she drifted while they were gone. The DP stopped her here. It does not drive back by itself, because something may be in the way.', 'Look around first. Then choose: go back to the old spot, or stay here.'],
  dpcOne: ['One of the two DP computers failed. The other got the same readings all the time and took over without a bump. But there is no spare left.', 'Stop the work and move to a safe place. The next computer failure would leave her without DP.'],
  dpcBoth: ['No DP computer is left. The thrusters have stopped and she drifts.', 'Take the Joystick or the Levers at once and move away from the rig.'],
  refused: ['The DP did not follow this order, because her hull would come too close to the rig. She holds what she had.', 'Order a smaller move, or move away from the rig first and then turn. The next good order, or Stop, clears this message.'],
  steadyStop: ['The DP ended the steady speed because she was coming too close to the rig.', 'Check the distance and order a new position or course. Pressing Stop clears this message.'],
  rovStop: ['The ship no longer follows the ROV. She holds the place where she is.', 'Read the reason. When it is solved, press Follow ROV again. Pressing Stop or Follow ROV clears this message.'],
  gyroVote: ['The gyros do not agree and the DP cannot tell which one is right.', 'Compare them with the magnetic compass. Watch the heading closely.'],
  gyro: ['This gyro was outvoted by the other two. It is not used.', 'She is still safe with two. Have the gyro checked: with only two left, the next fault cannot be outvoted.'],
  windVote: ['The wind sensors do not agree.', 'Look for a sensor in the shelter of the mast or the rig, and compare with the wind you see.'],
  mruVote: ['The motion sensors do not agree about roll and pitch.', 'Watch the position references: their readings are corrected with roll and pitch.'],
  vote: ['This sensor was outvoted by the other two. It is not used.', 'No danger yet. Have it checked, because now only two are left.'],
  ca: ['She holds now. But if the worst single failure happened, the thrusters left could not hold her in this weather.', 'Make her safe before anything fails: turn the bow into the weather, or move away from the rig.'],
};
export function alarmHelp(id) { const h = HELP[id] || HELP[id.split('_')[0]]; return h ? { means: h[0], todo: h[1] } : null; }
