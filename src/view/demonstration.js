// =============================================================
// demonstration.js — a 4-minute show that runs by itself.
//
// A list of scenes. Each has a camera, a text, orders to the simulator,
// and a time or a condition to wait for. Nothing is faked: it presses the
// same buttons a visitor could press, and the ship does what she does.
// =============================================================
const N = (s, n) => s.thrusters.find((t) => t.name === n);
const SCENES = [
  { view: 0, secs: 16, do: (L, sky) => { L.send('reset'); sky.setTime('Day'); L.send('preset', 'Moderate', true); setTimeout(() => L.send('mode', 'AUTO'), 7000); }, text: 'This is MV AEMA, delivering cargo to a rig. She has no anchor down and no ropes to the rig. A few metres of drift here could mean a collision.' },
  { view: 7, secs: 17, text: (s) => `Under the stern two propellers turn in any direction. Port is pushing ${Math.round(N(s, 'sternAzimuthPort').thrust)} kN, starboard ${Math.round(N(s, 'sternAzimuthStbd').thrust)} kN. Two more propellers sit in tunnels through the bow.` },
  { view: 9, secs: 18, text: (s) => `The DP computer knows where she is from five position references: two satellite receivers, two lasers aimed at the rig, and a sound beacon on the seabed. Right now ${s.refs.filter((r) => r.weight > 0).length} agree, and she is ${s.dp.error.dist.toFixed(1)} m from her spot.` },
  { view: 3, secs: 24, do: (L) => { L.send('preset', 'Rough'); L.send('vane', true); }, text: (s) => `Now the weather gets worse: ${Math.round(s.env.windKn)} knots of wind, waves of ${s.env.now.waveHs.toFixed(1)} m. The DP lets the bow look for the weather, because a ship is far easier to hold head-on.` },
  { view: 4, secs: 22, text: (s) => `Seen from the rig. She rolls and heaves with every wave, and no thruster can stop that. The DP filters the wave movement out and holds only against the slow drift. Off position: ${s.dp.error.dist.toFixed(1)} m.` },
  { view: 0, secs: 26, do: (L) => L.send('push', 1), text: (s) => `Something shoves her sideways with 150 tonnes. Off position: ${s.dp.error.dist.toFixed(1)} m. Watch the thrusters answer and bring her back.` },
  { view: 0, secs: 26, do: (L) => L.send('fail', 'blackout', 'A', true), text: (s) => `One switchboard goes dark: half the generators and half the thrusters are gone. This is what DP class 2 means. She must hold on what is left. Off position: ${s.dp.error.dist.toFixed(1)} m.` },
  { view: 1, secs: 20, do: (L) => { L.send('clearFailures'); L.send('fail', 'gnssOutage', true); }, text: (s) => `Power is back. Now the satellites fail. The lasers and the sound beacon carry on alone: ${s.refs.filter((r) => r.weight > 0).length} references left, off position ${s.dp.error.dist.toFixed(1)} m.` },
  { view: 0, secs: 24, do: (L) => { L.send('clearFailures'); L.send('mode', 'STANDBY'); L.send('speed', 5); }, text: (s) => `And without DP? We switch it off, and let time run five times faster. She drifts at ${s.est.speedKn.toFixed(1)} knots, already ${Math.hypot(s.est.north - s.dp.setpoint.north, s.est.east - s.dp.setpoint.east).toFixed(0)} m from her spot.` },
  { view: 0, secs: 14, do: (L) => { L.send('speed', 1); L.send('mode', 'AUTO'); }, text: () => 'DP on again. She stops and holds where she is. Now try it yourself on the panel at the right.' },
];

export function createDemonstration({ link, cams, sky, host, onChange, onView }) {
  const cap = document.createElement('div'); cap.className = 'caption'; cap.hidden = true; host.append(cap);
  let i = -1, left = 0, last = 0, words = '';
  function go(n) { i = n; const c = SCENES[n]; if (!c) { stop(); return; } left = c.secs; cams.setView(c.view); onView(); c.do?.(link, sky); }
  function stop() { i = -1; link.send('speed', 1); cap.hidden = true; onChange(false); }
  return {
    running: () => i >= 0,
    toggle() { if (i >= 0) { link.send('clearFailures'); stop(); } else { cap.hidden = false; onChange(true); last = 0; go(0); } },
    update(s) {
      if (i < 0) return; const now = performance.now(), dt = last ? Math.min(0.5, (now - last) / 1000) : 0; last = now; left -= dt;
      const t = SCENES[i].text, w = typeof t === 'function' ? t(s) : t; if (w !== words && (typeof t !== 'function' || now - (cap.stamp || 0) > 400 || cap.scene !== i)) { words = cap.textContent = w; cap.stamp = now; cap.scene = i; }
      if (left <= 0) go(i + 1);
    },
  };
}
