// =============================================================
// screen.js — everything on the 3D view that is not 3D.
//
//   top buttons: demonstration, instructor, guides, big picture, full
//                screen, second window (console.html, for a second monitor)
//   bottom line: camera views, and at the right how fast time runs (1x, 3x, 5x)
//   instructor : weather, daylight, failures, push, reset. On a real
//                ship nobody has these buttons, so they are kept away
//                from the control panel.
//   click on the sea (in Auto position) = "go there?"
// =============================================================
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createDemonstration } from './demonstration.js';

const VIEWS = [[0, 'Around'], [3, 'Stern'], [4, 'From the rig'], [1, 'Bridge'], [9, 'DP desk'], [6, 'Aft deck'], [2, 'Above'], [7, 'Stern thrusters'], [8, 'Bow thrusters']];
const el = (tag, cls, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };

export function createScreen({ link, cams, sky, setQuality, quality, canvas, guides }) {
  const body = document.body, win = document.getElementById('window'), views = el('nav', 'bar'), right = el('div', 'top'), hint = el('div', 'go'); hint.hidden = true; win.append(views, right); body.append(hint);
  const vb = VIEWS.map(([n, t]) => { const b = el('button', '', t); b.onclick = () => { cams.setView(n); markView(); }; views.append(b); return [n, b]; });
  const markView = () => vb.forEach(([n, b]) => b.classList.toggle('on', cams.getView() === n)); markView();
  const add = (t, fn) => { const b = el('button', '', t); b.onclick = () => fn(b); right.append(b); return b; };

  // ---------- Instructor drawer ----------
  const dr = el('aside', 'drawer'); dr.hidden = true; win.append(dr);
  const rows = []; const section = (t) => { const s = el('section'); s.append(el('h2', '', t)); dr.append(s); return s; };
  const choice = (sec, label, act, on) => { const b = el('button', 'opt', label); b.onclick = () => act(b); sec.append(b); rows.push([b, on]); return b; };
  const W = section('Weather');
  const same = (a, b) => ['windKn', 'waveHs', 'currentKn', 'windFromDeg'].every((k) => Math.abs(a[k] - b[k]) < 0.01);
  for (const [n, p] of Object.entries(CONFIG.weather.presets)) choice(W, `${n}, ${p.windKn} kn`, () => link.send('preset', n), (s) => same(s.env.settings, p));
  const slide = (label, key, min, max, step, unit) => { const l = el('label', 'slide'), t = el('span', '', label), v = el('b'), i = document.createElement('input'); i.type = 'range'; Object.assign(i, { min, max, step }); i.oninput = () => { link.send('weather', { [key]: Number(i.value), ...(key === 'windFromDeg' ? { waveFromDeg: Number(i.value) } : {}) }); v.textContent = `${i.value} ${unit}`; }; l.append(t, v, i); W.append(l); rows.push([l, (s) => { if (document.activeElement !== i) { i.value = s.env.settings[key]; v.textContent = `${Math.round(s.env.settings[key] * 10) / 10} ${unit}`; } return false; }]); };
  slide('Wind', 'windKn', 0, 60, 1, 'kn'); slide('Wind and waves from', 'windFromDeg', 0, 359, 5, '°'); slide('Wave height', 'waveHs', 0, 7, 0.1, 'm'); slide('Current', 'currentKn', 0, 3, 0.1, 'kn'); slide('Current sets to', 'currentToDeg', 0, 359, 5, '°');
  const T = section('Daylight'); for (const n of ['Day', 'Dusk', 'Night']) choice(T, n, () => sky.setTime(n), () => sky.state.time === n);
  const F = section('Failures'), flip = (label, kind, key, ...args) => choice(F, label, () => link.send('fail', kind, ...args, !(link.state().failures[key])), (s) => !!s.failures[key]);
  flip('Bow tunnel 1 trips', 'tripThruster', 'trip_bowTunnel1', 'bowTunnel1'); flip('Starboard azimuth trips', 'tripThruster', 'trip_sternAzimuthStbd', 'sternAzimuthStbd'); flip('Port azimuth runs away', 'driveOff', 'driveOff'); flip('Trip port azimuth', 'tripThruster', 'trip_sternAzimuthPort', 'sternAzimuthPort');
  flip('Blackout, bus A', 'blackout', 'blackout_A', 'A'); flip('Blackout, bus B', 'blackout', 'blackout_B', 'B'); flip('Satellites lost', 'gnssOutage', 'gnssOutage'); flip('Lasers lost in fog', 'laserVisibility', 'laserVisibility'); flip('HPR lost', 'hprLost', 'hprLost'); flip('CyScan drifts', 'cyscanDrift', 'cyscanDrift'); flip('DGPS 1 drifts', 'dgps1Drift', 'dgps1Drift'); flip('All references lost', 'allRefsLost', 'allRefsLost'); flip('Gyro 2 freezes', 'gyro2Freeze', 'gyro2Freeze'); flip('Wind sensor 1 dead', 'wind1Zero', 'wind1Zero'); flip('MRU 2 freezes', 'mru2Freeze', 'mru2Freeze');
  const X = section('Ship'); choice(X, 'Push her sideways', () => link.send('push', Math.random() < 0.5 ? -1 : 1), () => false); choice(X, 'Clear all failures', () => link.send('clearFailures'), () => false); choice(X, 'Start again', () => link.send('reset'), () => false);
  const Z = section('Picture quality'); for (const n of ['Low', 'Medium', 'High']) choice(Z, n, () => setQuality(n), () => quality() === n); const fpsText = el('p', 'fps'); Z.append(fpsText);

  // ---------- Buttons over the picture ----------
  const demoB = add('Demonstration', () => demo.toggle()), instB = add('Instructor', () => { dr.hidden = !dr.hidden; instB.classList.toggle('on', !dr.hidden); });
  const guideB = add('Guides', () => guideB.classList.toggle('on', guides.toggle())); guideB.classList.toggle('on', guides.on); guideB.title = 'Compass ring, laser beams and thruster jets';
  const bigB = add('Big picture', () => bigB.classList.toggle('on', body.classList.toggle('big')));
  add('Full screen', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()));
  add('Second window', () => window.open('console.html', '_blank', 'noopener,width=1600,height=900')).title = 'The control panel for a second monitor';      // noopener: own process, stays quick even if the 3D is heavy

  // ---------- Sim speed: time runs 1, 3 or 5 times faster. The physics steps stay the same size, there are just more of them ----------
  const pace = el('div', 'pace'), paceB = [1, 3, 5].map((x) => { const b = el('button', '', `${x}x`); b.title = x === 1 ? 'Real time' : `Time runs ${x} times faster`; b.onclick = () => link.send('speed', x); pace.append(b); return [x, b]; }); pace.prepend(el('span', '', 'Sim speed')); win.append(pace);

  // ---------- Click on the sea = proposed position ----------
  const ray = new THREE.Raycaster(), sea = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p = new THREE.Vector3(); let down = null, asked = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const s = link.state(); if (!s || s.mode !== 'AUTO' || demo.running()) return;
    const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 }, cams.camera); if (!ray.ray.intersectPlane(sea, p)) return;
    const n = -p.z, east = p.x, d = Math.hypot(n - s.est.north, east - s.est.east), P = CONFIG.platform, rig = Math.hypot(Math.max(0, Math.abs(n - P.north) - P.deckNorthSouth / 2), Math.max(0, Math.abs(east - P.east) - P.deckEastWest / 2)); if (d > 600) return;
    asked = { n, east }; hint.replaceChildren(el('span', '', rig < 45 ? `Too close to the rig, ${rig.toFixed(0)} m. Pick another spot.` : `Move the ship ${d.toFixed(0)} m to here?`)); hint.style.left = `${Math.min(e.clientX, innerWidth - 300)}px`; hint.style.top = `${Math.min(e.clientY, innerHeight - 110)}px`; hint.hidden = false;
    if (rig >= 45) { const g = el('button', 'yes', 'Go'); g.onclick = () => { link.send('setpoint', asked.n, asked.east); hint.hidden = true; }; hint.append(g); } const x = el('button', '', 'Cancel'); x.onclick = () => { hint.hidden = true; }; hint.append(x);
  });

  const demo = createDemonstration({ link, cams, sky, host: win, onChange: (on) => { demoB.classList.toggle('on', on); demoB.textContent = on ? 'Stop demonstration' : 'Demonstration'; markView(); }, onView: markView });

  // ---------- Opening page ----------
  const start = el('div', 'start'); start.innerHTML = '<h1>MV AEMA</h1><p>An 80 m supply ship holds her position beside a rig with no anchor, only her own thrusters. Everything you see is worked out live: the waves, the wind, the forces on the hull, and the DP computer that answers them.</p><div class="load">Building the ship and the sea</div>'; body.append(start); body.classList.add('starting');
  const leave = () => { start.remove(); body.classList.remove('starting'); };
  function ready() { const L = start.querySelector('.load'); if (!L) return; L.className = 'choose'; L.textContent = ''; const a = el('button', 'yes', 'Watch the demonstration'), b = el('button', '', 'Take the controls'); a.onclick = () => { leave(); demo.toggle(); }; b.onclick = leave; L.append(a, b); }

  addEventListener('keydown', (e) => { if (e.key === 'Escape') { hint.hidden = true; dr.hidden = true; instB.classList.remove('on'); } if (e.key === 'c' && e.target.tagName !== 'INPUT') { const i = VIEWS.findIndex(([n]) => n === cams.getView()); cams.setView(VIEWS[(i + 1) % VIEWS.length][0]); markView(); } });
  let k = 0;
  return { ready, update(s, fps) { demo.update(s); if (++k % 10 === 0) paceB.forEach(([x, b]) => b.classList.toggle('on', s.speed === x)); if (k % 15 || dr.hidden) return; rows.forEach(([b, on]) => b.classList.toggle('on', !!on(s))); fpsText.textContent = `${Math.round(fps)} pictures a second`; } };
}
