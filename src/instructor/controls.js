// =============================================================
// controls.js — the instructor's buttons: weather, failures, push, start again.
// Used twice: in the drawer over the ship window, and on the instructor screen
// (instructor.html). Real ships have no such buttons, so they never stand on
// the DP panel.
// =============================================================
import { CONFIG } from '../config.js';
import { DRILLS } from '../sim/drills.js';

const el = (tag, cls, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const same = (a, b) => ['windKn', 'waveHs', 'currentKn', 'windFromDeg'].every((k) => Math.abs(a[k] - b[k]) < 0.01);

export function createControls({ link, root }) {
  const rows = [], sliders = [];
  const section = (t, into = root) => { const s = el('section'); s.append(el('h2', '', t)); into.append(s); return s; };
  const choice = (sec, label, act, on = () => false) => { const b = el('button', 'opt', label); b.onclick = () => act(b); sec.append(b); rows.push([b, on]); return b; };
  function weather(into) {
    const W = section('Weather', into); for (const [n, p] of Object.entries(CONFIG.weather.presets)) choice(W, `${n}, ${p.windKn} kn`, () => link.send('preset', n), (s) => same(s.env.settings, p));
    for (const [label, key, min, max, step, unit] of [['Wind', 'windKn', 0, 60, 1, 'kn'], ['Wind and waves from', 'windFromDeg', 0, 359, 5, '°'], ['Wave height', 'waveHs', 0, 7, 0.1, 'm'], ['Current', 'currentKn', 0, 3, 0.1, 'kn'], ['Current sets to', 'currentToDeg', 0, 359, 5, '°']]) {
      const l = el('label', 'slide'), t = el('span', '', label), v = el('b'), i = document.createElement('input'); i.type = 'range'; Object.assign(i, { min, max, step }); i.oninput = () => { link.send('weather', { [key]: Number(i.value), ...(key === 'windFromDeg' ? { waveFromDeg: Number(i.value) } : {}) }); v.textContent = `${i.value} ${unit}`; }; l.append(t, v, i); W.append(l);
      sliders.push((s) => { if (document.activeElement === i) return; i.value = s.env.settings[key]; v.textContent = `${Number(s.env.settings[key]).toFixed(step < 1 ? 1 : 0)} ${unit}`; }); }
  }
  function failures(into) {
    const F = section('Failures', into), flip = (label, kind, key, ...args) => choice(F, label, () => link.send('fail', kind, ...args, !(link.state().failures[key])), (s) => !!s.failures[key]);
    flip('Bow tunnel 1 trips', 'tripThruster', 'trip_bowTunnel1', 'bowTunnel1'); flip('Starboard azimuth trips', 'tripThruster', 'trip_sternAzimuthStbd', 'sternAzimuthStbd'); flip('Port azimuth trips', 'tripThruster', 'trip_sternAzimuthPort', 'sternAzimuthPort'); flip('Port azimuth runs away', 'driveOff', 'driveOff');
    flip('Generator G1 trips', 'tripGenerator', 'gen_G1', 'G1'); flip('Generator G4 trips', 'tripGenerator', 'gen_G4', 'G4'); flip('Blackout, bus A', 'blackout', 'blackout_A', 'A'); flip('Blackout, bus B', 'blackout', 'blackout_B', 'B');
    flip('Satellites lost', 'gnssOutage', 'gnssOutage'); flip('Lasers lost in fog', 'laserVisibility', 'laserVisibility'); flip('HPR lost', 'hprLost', 'hprLost'); flip('CyScan drifts', 'cyscanDrift', 'cyscanDrift'); flip('DGPS 1 drifts', 'dgps1Drift', 'dgps1Drift'); flip('All references lost', 'allRefsLost', 'allRefsLost');
    flip('Gyro 2 freezes', 'gyro2Freeze', 'gyro2Freeze'); flip('Wind sensor 1 reads 0', 'wind1Zero', 'wind1Zero'); flip('DP computer A fails', 'computerFault', 'dpc_A', 'A'); flip('DP computer B fails', 'computerFault', 'dpc_B', 'B'); flip('MRU 2 freezes', 'mru2Freeze', 'mru2Freeze');
  }
  function shipSection(into) { const X = section('Ship', into); choice(X, 'Push her sideways', () => link.send('push', Math.random() < 0.5 ? -1 : 1)); choice(X, 'Clear all failures', () => link.send('clearFailures')); choice(X, 'Start again', () => link.send('reset')); }
  function exercises(into, who = () => '') { const E = section('Exercises with a score', into); for (const d of DRILLS) choice(E, d.name, () => link.send('drill', d.id, who()), (s) => s.drill.running?.id === d.id); return E; }
  return { section, choice, weather, failures, shipSection, exercises, update(s) { rows.forEach(([b, on]) => b.classList.toggle('on', !!on(s))); sliders.forEach((f) => f(s)); } };
}
