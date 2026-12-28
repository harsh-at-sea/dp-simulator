// =============================================================
// screen.js — everything on the 3D view that is not 3D.
//
//   top buttons: how she holds (howSheHolds.js), demonstration, instructor, guides, big picture, full
//                screen, second window (console.html, for a second monitor)
//   bottom line: camera views, and at the right how fast time runs (1x, 3x, 5x)
//   instructor : weather, daylight, failures, push, reset. On a real
//                ship nobody has these buttons, so they are kept away
//                from the control panel.
//   click on the sea (in Auto position) = "go there?"
// =============================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { rigDistance, RIG_LIMIT } from '../utils/rig.js';
import { createDemonstration } from './demonstration.js';
import { createHowSheHolds } from './howSheHolds.js';
import { createControls } from '../instructor/controls.js';
import { createReplay } from './replay.js';
import { createDrillCard } from '../instructor/drillCard.js';

const VIEWS = [[0, 'Around'], [3, 'Stern'], [4, 'Rig'], [1, 'Bridge'], [9, 'DP desk'], [6, 'Aft deck'], [12, 'Port wing'], [13, 'Starboard wing'], [2, 'Above'], [7, 'Stern thrusters'], [8, 'Bow thrusters']];
const el = (tag, cls, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };

export function createScreen({ link, cams, sky, setQuality, quality, canvas, guides, ship }) {
  const body = document.body, win = document.getElementById('window'), views = el('nav', 'bar'), right = el('div', 'top'), hint = el('div', 'go'); hint.hidden = true; win.append(views, right); body.append(hint);
  const vb = VIEWS.map(([n, t]) => { const b = el('button', '', t); b.onclick = () => { cams.setView(n); markView(); }; views.append(b); return [n, b]; });
  const markView = () => vb.forEach(([n, b]) => b.classList.toggle('on', cams.getView() === n)); markView();
  const add = (t, fn) => { const b = el('button', '', t); b.onclick = () => fn(b); right.append(b); return b; };

  // ---------- Instructor drawer ----------
  const dr = el('aside', 'drawer'); dr.hidden = true; win.append(dr);
  const ctl = createControls({ link, root: dr }), { section, choice } = ctl; ctl.exercises(dr); ctl.weather(dr);
  const T = section('Daylight'); for (const n of ['Day', 'Dusk', 'Night']) choice(T, n, () => sky.setTime(n), () => sky.state.time === n);
  ctl.failures(dr); ctl.shipSection(dr);
  choice(section('Second screen'), 'Open the instructor screen', () => window.open('instructor.html', '_blank', 'noopener,width=1500,height=900'));
  const Z = section('Picture quality'); for (const n of ['Low', 'Medium', 'High']) choice(Z, n, () => setQuality(n), () => quality() === n); const fpsText = el('p', 'fps'); Z.append(fpsText);

  // ---------- Buttons over the picture ----------
  const howB = add('How she holds', () => { if (demo.running()) demo.toggle(); how.toggle(); }); howB.title = 'The DP loop, live, in six steps';
  const demoB = add('Demonstration', () => { how.toggle(false); demo.toggle(); }), instB = add('Instructor', () => { dr.hidden = !dr.hidden; instB.classList.toggle('on', !dr.hidden); });
  const guideB = add('Guides', () => guideB.classList.toggle('on', guides.toggle())); guideB.classList.toggle('on', guides.on); guideB.title = 'Compass ring, laser beams and thruster jets';
  const bigB = add('Big picture', () => bigB.classList.toggle('on', body.classList.toggle('big')));
  add('Full screen', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()));
  add('Second window', () => window.open('console.html', '_blank', 'noopener,width=1600,height=900')).title = 'The control panel for a second monitor';      // noopener: own process, stays quick even if the 3D is heavy

  // ---------- Sim speed: time runs 1, 3 or 5 times faster. The physics steps stay the same size, there are just more of them ----------
  const pace = el('div', 'pace'), paceB = [1, 3, 5].map((x) => { const b = el('button', '', `${x}x`); b.title = x === 1 ? 'Real time' : `Time runs ${x} times faster`; b.onclick = () => link.send('speed', x); pace.append(b); return [x, b]; }); pace.prepend(el('span', '', 'Sim speed')); win.append(pace); const soundB = el('button', 'snd'); soundB.title = 'Sea, wind and thruster sound'; pace.prepend(soundB);
  const sound = (a) => { const show = () => { soundB.textContent = `Sound ${a.level}`; }; soundB.onclick = () => { a.next(); show(); }; show(); };

  // ---------- Click on the sea = proposed position ----------
  const ray = new THREE.Raycaster(), sea = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p = new THREE.Vector3(); let down = null, asked = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const s = link.state(); if (!s || s.mode !== 'AUTO' || s.replay || demo.running()) return;
    const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, cams.camera); if (!ray.ray.intersectPlane(sea, p)) return;
    const n = -p.z, east = p.x, d = Math.hypot(n - s.est.north, east - s.est.east), rig = rigDistance(n, east, s.dp.setpoint.headingDeg); if (d > 600) return;
    asked = { n, east }; hint.replaceChildren(el('span', '', rig < RIG_LIMIT ? `Too close: her hull would be ${rig.toFixed(0)} m from the rig. Pick another spot.` : `Move the ship ${d.toFixed(0)} m to here?`)); hint.style.left = `${Math.min(e.clientX, innerWidth - 300)}px`; hint.style.top = `${Math.min(e.clientY, innerHeight - 110)}px`; hint.hidden = false;
    if (rig >= RIG_LIMIT) { const g = el('button', 'yes', 'Go'); g.onclick = () => { link.send('setpoint', asked.n, asked.east); hint.hidden = true; }; hint.append(g); } const x = el('button', '', 'Cancel'); x.onclick = () => { hint.hidden = true; }; hint.append(x);
  });

  const demo = createDemonstration({ link, cams, sky, host: win, onChange: (on) => { demoB.classList.toggle('on', on); demoB.textContent = on ? 'Stop demonstration' : 'Demonstration'; markView(); }, onView: markView });

  const how = createHowSheHolds({ link, cams, ship, host: win, onChange: (on) => { howB.classList.toggle('on', on); markView(); } });

  const repB = add('Replay', () => (replay.on ? replay.close() : replay.open())); repB.title = 'Watch the last minutes again'; right.insertBefore(repB, instB);
  const replay = createReplay({ link, host: win, onChange: (on) => { repB.classList.toggle('on', on); hint.hidden = true; if (on && demo.running()) demo.toggle(); } });
  const card = createDrillCard({ link, host: win, onReplay: (r) => replay.open(r) });

  // ---------- Opening page ----------
  const start = el('div', 'start'); start.innerHTML = '<h1>MV AEMA</h1><p>An 80 m supply ship holds her position beside a rig with no anchor, only her own thrusters. Everything you see is worked out live: the waves, the wind, the forces on the hull, and the DP computer that answers them.</p><div class="load">Building the ship and the sea</div>'; body.append(start); body.classList.add('starting');
  const leave = () => { start.remove(); body.classList.remove('starting'); };
  function ready() { const L = start.querySelector('.load'); if (!L) return; L.className = 'choose'; L.textContent = ''; const a = el('button', 'yes', 'Watch the demonstration'), b = el('button', '', 'Take the controls'); a.onclick = () => { leave(); demo.toggle(); }; b.onclick = leave; L.append(a, b); }

  addEventListener('keydown', (e) => { if (e.key === 'Escape') { replay.close(); how.toggle(false); hint.hidden = true; dr.hidden = true; instB.classList.remove('on'); } if (e.key === 'c' && !how.open && e.target.tagName !== 'INPUT') { const i = VIEWS.findIndex(([n]) => n === cams.getView()); cams.setView(VIEWS[(i + 1) % VIEWS.length][0]); markView(); } });
  let k = 0;
  return { ready, sound, update(s, fps) { demo.update(s); how.update(s); replay.update(s); if (k % 6 === 0) card.update(s); if ((s.drill.running || s.replay) && !dr.hidden) { dr.hidden = true; instB.classList.remove('on'); } instB.disabled = !!(s.drill.running || s.replay); demoB.disabled = !!s.replay; if (++k % 10 === 0) paceB.forEach(([x, b]) => b.classList.toggle('on', s.speed === x)); if (k % 15 || dr.hidden) return; ctl.update(s); fpsText.textContent = `${Math.round(fps)} pictures a second`; } };
}
