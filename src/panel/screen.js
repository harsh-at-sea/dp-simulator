// =============================================================
// screen.js — the black screen on the panel and the row of soft keys under it.
// Each page is one function: it builds the page once and gives back a function
// that fills it with the newest snapshot (10 times a second for the plot, 3 for
// the rest).
//   Position, Thrust, Power, Sensors, Capability, Status, Trends, Alarms
// =============================================================
import { el, deg3, hms, line, circle, text } from './parts.js';
import { createPlot } from './plot.js';
import { rigDistance, RIG_LIMIT } from '../utils/rig.js';
import { CONFIG } from '../config.js';
import { click } from './sound.js';
import { alarmHelp } from './alarmHelp.js';

const f0 = (x) => (Number.isFinite(x) ? Math.round(x).toString() : '–'), f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '–'), D = Math.PI / 180;
const REF_KIND = { dgps1: 'Satellite', dgps2: 'Satellite', fanbeam: 'Laser', cyscan: 'Laser', hpr: 'Sound' };

export function createScreen({ link, events, history, scale, openSheet }) {
  const glass = el('div', 'lcd'), page = el('div', 'page'), asking = el('div', 'ask'), soft = el('div', 'soft'); asking.hidden = true; glass.append(page, asking);
  const pages = {}; let name = '', fill = null, proposal = null, plot = null;

  // ---------- A new position is always proposed, checked against the rig, and only then ordered ----------
  function ask(html, buttons) { asking.innerHTML = html; for (const [t, fn, main] of [...buttons, [buttons.length ? 'Cancel' : 'Close', () => {}]]) { const b = el('button', main ? 'main' : '', t); b.onclick = () => { fn(); asking.hidden = true; proposal = null; plot?.setMark(null); }; asking.append(b); } asking.hidden = false; }
  function propose(n, e) {
    const s = link.state(); if (!s) return; if (s.mode !== 'AUTO') { ask('<p>Press <b>Auto position</b> twice first. Then click where the ship should go.</p>', []); return; }
    const d = Math.hypot(n - s.est.north, e - s.est.east), brg = Math.atan2(e - s.est.east, n - s.est.north) / D, rig = rigDistance(n, e, s.dp.setpoint.headingDeg), min = Math.max(1, Math.round((d / s.dp.speed + 35) / 60)); proposal = { n, e }; plot?.setMark(proposal);
    ask(rig < RIG_LIMIT ? `<p class="bad">Refused: her hull would be ${f0(rig)} m from the rig. The limit is ${RIG_LIMIT} m.</p>` : `<p>Move ${f0(d)} m, bearing ${deg3(brg)}°? About ${min} min.${rig < RIG_LIMIT + 25 ? ` <span class="warn">Only ${f0(rig)} m from the rig.</span>` : ''}</p>`, rig < RIG_LIMIT ? [] : [['Go', () => link.send('setpoint', n, e), true]]);
  }

  // ---------- Position ----------
  pages.Position = () => {
    const box = el('div', 'plotbox'), side = el('div', 'side'); page.append(box, side); plot = createPlot(box, { onPick: propose, scale }); if (proposal) plot.setMark(proposal); for (const p of history.track) plot.trail().push(p);
    side.innerHTML = '<label>Off position</label><div class="big off"></div><svg class="eye" viewBox="0 0 110 110"></svg><label>Heading</label><div class="big hdg"></div><label class="wl">Wind</label><div class="big wind"></div><label>Waves</label><div class="big sea"></div>'; const q = (c) => side.querySelector('.' + c), eye = q('eye'), first = side.querySelector('label');
    return (s) => {
      plot.track(s); plot.draw(s); const auto = s.mode === 'AUTO', er = s.dp.error, d = er.dist, A = s.radii.alarm, k = 48 / (A * 1.15);
      first.textContent = auto ? (s.dp.toGo.metres > 1 ? `Off, ${f0(s.dp.toGo.metres)} m to go` : 'Off position') : 'Speed'; q('off').innerHTML = auto ? `${d < 100 ? d.toFixed(1) : f0(d)}<small>m</small>` : `${s.est.speedKn.toFixed(1)}<small>kn</small>`; q('off').className = `big off ${auto ? (d > A ? 'bad' : d > s.radii.warn ? 'warn' : 'ok') : ''}`;
      // bullseye: the two circles again, but large. The dot is the middle of the ship. North is up.
      const n = s.est.north - s.dp.setpoint.north, e = s.est.east - s.dp.setpoint.east, m = Math.min(1, (A * 1.12) / Math.max(0.01, Math.hypot(n, e))); eye.style.visibility = auto ? '' : 'hidden';
      eye.innerHTML = circle(55, 55, A * k, 'none', 'var(--bad)', 2.4) + circle(55, 55, s.radii.warn * k, 'none', 'var(--warn)', 2.2) + line(49, 55, 61, 55, 'var(--set)', 2.2) + line(55, 49, 55, 61, 'var(--set)', 2.2) + `<polyline points="${plot.trail().slice(-60).map(([a, b]) => `${(55 + (b - s.dp.setpoint.east) * k).toFixed(1)},${(55 - (a - s.dp.setpoint.north) * k).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--trail)" stroke-width="1.3"/>` + circle(55 + e * m * k, 55 - n * m * k, 5, d > A ? 'var(--bad)' : d > s.radii.warn ? 'var(--warn)' : 'var(--ok)');
      q('hdg').textContent = `${((s.est.headingDeg + 360) % 360).toFixed(1).padStart(5, '0')}°`; q('wl').textContent = `Wind from ${deg3(s.est.headingDeg + s.vote.wind.fromDeg)}°`; q('wind').innerHTML = `${f0(s.vote.wind.speedKn)}<small>knots</small>`; q('sea').innerHTML = `${f1(s.env.now.waveHs)}<small>m</small>`;
    };
  };

  // ---------- Thrust: what the DP asks for and what each thruster gives ----------
  pages.Thrust = () => {
    const t = el('div', 'pad'), v = el('div'), acts = el('div', 'acts4'); t.append(acts, v); page.append(t);
    let B = [];
    const build = () => {
      B = link.state().thrusters.map((q) => { const b = el('button', 'do'); acts.append(b); return [q.name, b]; });
      for (const [n, b] of B) b.onclick = () => { click(); const q = link.state().thrusters.find((x) => x.name === n); if (!q.selected) { link.send('select', n, true); return; } const left = link.state().thrusters.filter((x) => x.status === 'OK' && x.name !== n).length; ask(`<p>Stop ${q.label} and take it out of DP? ${left} thruster${left === 1 ? '' : 's'} left to hold her.</p>`, [['Take out', () => link.send('select', n, false), true]]); };
    };
    return (s) => {
      if (!B.length) build();
      B.forEach(([n, b]) => { const q = s.thrusters.find((x) => x.name === n), w = `${q.selected ? 'Take out' : 'Put in DP'}<small>${q.label}</small>`; if (b.innerHTML !== w) b.innerHTML = w; b.classList.toggle('off', !q.selected); });
      v.innerHTML = `<table><tr><th>Thruster<th>Ordered<th>Gives<th>Lost<th>Power<th>State</tr>${s.thrusters.map((q) => `<tr><td>${q.label}<td>${f0(q.cmdThrust)} kN<td>${f0(q.thrust)} kN<td class="${q.loss < 0.7 ? 'warn' : ''}">${f0((1 - q.loss) * 100)}%<td>${f0(q.kw)} kW<td class="${q.status === 'OK' ? 'ok' : q.status === 'LIMITED' || q.status === 'NOT IN DP' ? 'warn' : 'bad'}">${q.status === 'OK' ? 'in DP' : q.status.toLowerCase().replace(' dp', ' DP')}</tr>`).join('')}</table><h5>How the DP works out the push it needs</h5><table><tr><th><th>To get back<th>To slow down<th>Current<th>Wind<th>Total</tr>${[['X', 'Ahead, kN'], ['Y', 'Starboard, kN'], ['N', 'Turning, kN·m']].map(([a, n]) => `<tr><td>${n}${['P', 'D', 'I', 'FF'].map((p) => `<td>${f0(s.dp.parts[p][a])}`).join('')}<td><b>${f0(s.dp.demand[a])}</b></tr>`).join('')}</table>`; }; };

  // ---------- Power: the single-line diagram an engineer would draw ----------
  pages.Power = () => {
    const t = el('div', 'pad'), v = el('div'), acts = el('div', 'acts4'), row = el('div', 'acts2'), b = el('button', 'do'), au = el('button', 'do'), n = el('p', 'note', 'Bus tie open is the normal DP-2 setting: a fault on one side cannot reach the other. Automatic start brings a stopped generator in when the load is high, another one trips, or its side goes dead.'); b.onclick = () => { click(); link.send('busTie', !link.state().power.tie); }; row.append(au, b); t.append(v, acts, row, n); page.append(t);
    au.onclick = () => { click(); link.send('standby', !link.state().power.standby); };
    const G = ['G1', 'G2', 'G3', 'G4'].map((name) => { const q = el('button', 'do'); acts.append(q); q.onclick = () => { click(); const P = link.state().power, x = P.gens.find((y) => y.name === name); if (x.state === 'STOPPED') { link.send('generator', name, true); return; }
      const alone = P.gens.filter((y) => y.online && y.name !== name && (P.tie || y.bus === x.bus)).length, lost = link.state().thrusters.filter((y) => P.tie || y.bus === x.bus).map((y) => y.label).join(' and '); ask(alone ? `<p>Stop ${name}? Switchboard ${x.bus} has ${alone} generator${alone > 1 ? 's' : ''} left, so less thrust.</p>` : `<p class="bad">Stop ${name}? Switchboard ${x.bus} goes dead and ${lost} stop.</p>`, [['Stop it', () => link.send('generator', name, false), true]]); }; return [name, q]; });
    return (s) => { const P = s.power; let g = '';
      P.buses.forEach((u, i) => { const x0 = i ? 278 : 6, c = u.alive ? (i ? '#e2b45c' : '#6cc7ff') : 'var(--bad)'; g += line(x0, 92, x0 + 238, 92, c, 5) + text(x0 + 119, 76, `Switchboard ${u.name}: ${u.alive ? f0(u.loadPercent) + '%' : 'dead'}`, 15, 'var(--text)', 'font-weight="600"');
        P.gens.filter((q) => q.bus === u.name).forEach((q, j) => { const x = x0 + (j ? 200 : 38), k = q.online ? 'var(--text)' : q.state === 'FAILED' ? 'var(--bad)' : q.state === 'STARTING' ? 'var(--warn)' : 'var(--dim)'; g += circle(x, 28, 21, 'none', k, 2) + text(x, 23, q.name, 13, k) + text(x, 37, q.online ? f0(q.loadKw) : q.state === 'STARTING' ? `${Math.ceil(q.startsIn)} s` : q.state === 'FAILED' ? 'trip' : 'ready', 13, k) + line(x, 49, x, q.online ? 90 : 62, k, 2); if (!q.online) g += line(x, 78, x + 11, 64, k, 2) + line(x, 78, x, 90, k, 2); });
        s.thrusters.filter((q) => q.bus === u.name).forEach((q, j) => { const x = x0 + (j ? 178 : 60), ok = q.status === 'OK', k = ok ? 'var(--text)' : ['LIMITED', 'NOT IN DP'].includes(q.status) ? 'var(--warn)' : 'var(--bad)'; g += line(x, 95, x, 128, k, 2) + `<rect x="${x - 54}" y="128" width="108" height="42" rx="4" fill="none" stroke="${k}" stroke-width="1.6"/>` + text(x, 141, q.label, 13, k) + text(x, 158, ok ? `${f0(q.kw)} kW` : q.status.toLowerCase().replace(' dp', ' DP'), 13, k); }); });
      g += P.tie ? line(244, 92, 278, 92, 'var(--text)', 5) : line(244, 92, 262, 78, 'var(--text)', 3); g += text(261, 108, 'Bus tie', 12, 'var(--dim)'); v.innerHTML = `<svg viewBox="0 0 522 174">${g}</svg>`; b.textContent = P.tie ? 'Open the bus tie' : 'Close the bus tie'; au.textContent = `Automatic start: ${P.standby ? 'on' : 'off'}`; au.classList.toggle('off', !P.standby);
      for (const [name, q] of G) { const x = P.gens.find((y) => y.name === name), w = { RUNNING: `Stop ${name}`, STARTING: `${name} starting`, STOPPED: `Start ${name}`, FAILED: `${name} tripped` }[x.state]; if (q.textContent !== w) q.textContent = w; q.disabled = ['STARTING', 'FAILED'].includes(x.state); q.classList.toggle('off', x.state === 'STOPPED'); } };
  };

  // ---------- Sensors: five position references, and three each of gyro, wind sensor and MRU ----------
  // Tests: why a position reference is used or not. The same tests the DP makes, ten times a second (dp/references.js)
  const TESTS = [['data', 'Data', 's old'], ['frozen', 'Frozen', 's the same'], ['jump', 'Jump', ''], ['middle', 'Middle', 'm'], ['model', 'Model', 'm']];
  const WHYBAD = { data: () => 'sends nothing new', frozen: (q) => `has sent the same reading for ${q.value.toFixed(0)} s`, jump: (q) => `jumped more than ${q.limit} m. It stays out for 10 s`, middle: (q) => `is ${q.value.toFixed(1)} m from the middle of the others. The limit is ${q.limit} m`, model: (q) => `is ${q.value.toFixed(1)} m from where the ship model puts her. The limit is ${q.limit} m` };
  let sensorTab = 'Now'; const tabs = (t) => { const pick = el('div', 'pick2'); for (const n of ['Now', 'Tests']) { const b = el('button', n === sensorTab ? 'on' : '', n); b.onclick = () => { click(); sensorTab = n; show('Sensors'); }; pick.append(b); } t.append(pick); };
  function testPage() {
    const t = el('div', 'pad'), v = el('div'); tabs(t); t.append(v); page.append(t);
    return (s) => { const bad = s.refs.filter((r) => r.enabled).flatMap((r) => TESTS.filter(([k]) => r.tests?.[k].state === 'bad').slice(0, 1).map(([k]) => `<b class="bad">${r.label}</b> ${WHYBAD[k](r.tests[k])}.`));
      v.innerHTML = `<table class="tests"><tr><th>Reference${TESTS.map(([, n]) => `<th>${n}`).join('')}<th>Share</tr>${s.refs.map((r) => `<tr><td>${r.label}${TESTS.map(([k, , u]) => { const q = r.tests?.[k]; return !q || q.state === 'idle' ? '<td class="dim">–' : `<td class="${q.state === 'ok' ? 'ok' : 'bad'}"><i class="led ${q.state === 'ok' ? 'g' : 'r'}"></i>${q.value === null || k === 'jump' ? (q.state === 'ok' ? 'none' : 'yes') : `${q.value.toFixed(1)} ${u[0]}`}`; }).join('')}<td>${f0(r.weight * 100)}%</tr>`).join('')}</table><p class="note">${bad.length ? bad.join(' ') : 'All pass. A reference that fails one test is not used until it passes again.'}</p><p class="note"><b>Data</b> is it sending. <b>Frozen</b> does it repeat itself. <b>Jump</b> did it leap. <b>Middle</b> how far from the middle of the others. <b>Model</b> how far from the ship model, used when fewer than three are left.</p>`; };
  }
  pages.Sensors = () => {
    if (sensorTab === 'Tests') return testPage();
    const o = el('div', 'pad'), t = el('div', 'two'); tabs(o); o.append(t); page.append(o); let shape = ''; t.onclick = (e) => { const n = e.target.dataset.ref; if (n) { click(); link.send('reference', n, !link.state().refs.find((r) => r.name === n).enabled); } };
    return (s) => {
      const st = s.vote.sensors, R = (n) => s.sensors.find((q) => q.name === n)?.reading, key = s.refs.map((r) => r.enabled).join(); if (key !== shape) { shape = key; t.innerHTML = `<div><h5>Where is she?</h5><table class="refs">${s.refs.map((r) => `<tr id="r_${r.name}"><td><i class="led"></i>${r.label}<small>${REF_KIND[r.name]}</small><td><td><button data-ref="${r.name}">${r.enabled ? 'Remove' : 'Use'}</button></tr>`).join('')}</table><p class="note rs"></p></div><div class="votes"></div>`; }
      for (const r of s.refs) { const c = t.querySelector('#r_' + r.name), off = r.pos ? Math.hypot(r.pos.north - s.est.north - s.est.wave.north, r.pos.east - s.est.east - s.est.wave.east) : NaN; c.querySelector('.led').className = `led ${!r.enabled ? '' : r.weight > 0 ? 'g' : 'r'}`; c.cells[1].textContent = !r.enabled ? 'removed' : r.weight > 0 ? `${f1(off)} m` : r.status.toLowerCase(); }
      const used = s.refs.filter((r) => r.weight > 0), kinds = new Set(used.map((r) => REF_KIND[r.name])).size, ok = used.length >= 3 && kinds >= 2; t.querySelector('.rs').innerHTML = `<b class="${ok ? 'ok' : 'bad'}">${used.length} in use, ${kinds} different kind${kinds === 1 ? '' : 's'}.</b> DP-2 needs three, of at least two kinds. The metres show how far each one is from the DP\'s own answer.`;
      const V = (title, n, read, word) => `<h5>${title}</h5><table>${[1, 2, 3].map((i) => `<tr><td><i class="led ${st[n + i] === 'OK' ? 'g' : 'r'}"></i>${word} ${i}<td>${st[n + i] === 'OK' || R(n + i) ? read(R(n + i) || {}) : '–'}${st[n + i] === 'OK' ? '' : ` <b class="bad">${(st[n + i] || '').toLowerCase()}</b>`}</tr>`).join('')}</table>`;
      t.querySelector('.votes').innerHTML = V('Where does she point?', 'gyro', (r) => `${f1(Math.round(r.headingDeg * 10 + 3600) % 3600 / 10)}°`, 'Gyro') + V('Wind over the deck', 'anemo', (r) => `${f0(r.speedKn)} kn, ${deg3(r.fromDeg)}°`, 'Wind sensor') + V('Roll and pitch', 'mru', (r) => `${f1(r.rollDeg)}°, ${f1(r.pitchDeg)}°`, 'MRU') + '<p class="note">Two out of three: one wrong sensor is outvoted by the other two.</p>';
    };
  };

  // ---------- Capability, live ----------
  pages.Capability = () => {
    const t = el('div', 'pad cap'), v = el('div'), r = el('div'), b = el('button', 'do', 'Open the plot and table'); b.onclick = () => { click(); openSheet(); }; const w = el('div'); r.append(w, b); t.append(v, r); page.append(t);
    return (s) => {
      const C = 160, k = 1.42, top = 100, N = s.cap.intact.length, poly = (a, c, fill) => `<polygon points="${a.map((x, i) => `${(C + Math.sin((i / N) * 2 * Math.PI) * Math.min(top, x) * k).toFixed(1)},${(C - Math.cos((i / N) * 2 * Math.PI) * Math.min(top, x) * k).toFixed(1)}`).join(' ')}" fill="${fill ? c : 'none'}" fill-opacity=".14" stroke="${c}" stroke-width="2.4"/>`;
      let g = ''; for (const q of [25, 50, 75, 100]) g += circle(C, C, q * k, 'none', 'var(--grid)') + text(C + 13, C - q * k + 8, q, 12, 'var(--dim)'); g += poly(s.cap.intact, 'var(--ok)') + poly(s.cap.failed, 'var(--warn)', true) + `<path d="M${C} ${C - 24}L${C + 5} ${C - 15}V${C + 22}H${C - 5}V${C - 15}Z" fill="none" stroke="var(--text)" stroke-width="1.4"/>`;
      const a = s.vote.wind.fromDeg * D, kn = s.vote.wind.speedKn; g += circle(C + Math.sin(a) * kn * k, C - Math.cos(a) * kn * k, 6, '#fff'); v.innerHTML = `<svg viewBox="0 0 320 320">${g}</svg>`; const i = Math.round(((s.vote.wind.fromDeg % 360) / 360) * N) % N, ok = kn < s.cap.failed[i];
      w.innerHTML = `<label>Wind now</label><div class="big">${f0(kn)}<small>knots</small></div><label><i class="led g"></i>All working, she holds</label><div class="big">${f0(s.cap.intact[i])}<small>knots</small></div><label><i class="led a"></i>One switchboard lost</label><div class="big ${ok ? '' : 'bad'}">${f0(s.cap.failed[i])}<small>knots</small></div>${s.ca.status === 'OK' || s.ca.status === 'IDLE' ? `<p class="note ${ok ? '' : 'bad'}">${ok ? 'The white dot is inside the amber line: safe even after a failure.' : 'The white dot is outside the amber line. Turn the bow into the weather.'}</p>` : `<p class="note bad">${s.ca.text}.</p>`}`;
    };
  };

  // ---------- Status: the traffic light (dp/status.js). The worst line decides ----------
  const MEANS = { GREEN: 'All normal. Work.', BLUE: 'Something changed, but she is safe. Stop, look and talk.', YELLOW: 'One more failure may be too much. Make the work safe and get ready to leave.', RED: 'Do not trust her to hold. Stop now and move away.', OFF: 'The light works in Auto position only.' };
  const LIMITS = [['warn', 'Off position, yellow', ' m'], ['alarm', 'Off position, red', ' m'], ['hdgWarn', 'Off heading, yellow', '°'], ['hdgAlarm', 'Off heading, red', '°'], ['refs', 'References that must be in use', '']];
  let editing = false;
  pages.Status = () => {
    const t = el('div', 'pad'), pick = el('div', 'pick2'), v = el('div'); t.append(pick, v); page.append(t);
    const acts = Object.keys(CONFIG.status.activities).map((n) => { const b = el('button', '', n); b.onclick = () => { click(); link.send('activity', n); }; pick.append(b); return [n, b]; }), ed = el('button', 'right', 'Change limits'); ed.onclick = () => { click(); editing = !editing; show('Status'); }; ed.classList.toggle('on', editing); pick.append(ed);
    let cells = null; if (editing) { v.innerHTML = `<table class="lim">${LIMITS.map(([k, n]) => `<tr><td>${n}<td><button data-k="${k}" data-d="0" aria-label="${n}, less">−</button><b></b><button data-k="${k}" data-d="1" aria-label="${n}, more">+</button></tr>`).join('')}</table><p class="note">These limits drive the light and the alarms. Choosing a kind of work again puts its own numbers back. They are training values, not a real vessel's ASOG.</p>`; cells = [...v.querySelectorAll('b')]; v.onclick = (e) => { const k = e.target.dataset.k; if (k) { click(); link.send('limit', k, e.target.dataset.d === '1'); } }; }
    return (s) => { const q = s.status; acts.forEach(([n, b]) => b.classList.toggle('on', n === q.activity)); if (cells) { cells.forEach((c, i) => { c.textContent = `${s.radii[LIMITS[i][0]]}${LIMITS[i][2]}`; }); return; }
      v.innerHTML = `<div class="stat s${q.level}"><b>${q.level === 'OFF' ? 'Off' : q.level[0] + q.level.slice(1).toLowerCase()}</b><span>${MEANS[q.level]}</span></div><table>${q.rows.map((r) => `<tr><td><i class="lamp s${['GREEN', 'BLUE', 'YELLOW', 'RED'][r.level]}"></i>${r.name}<td>${r.value}<td>${r.level ? r.why : ''}</tr>`).join('')}</table>`; };
  };

  // ---------- Trends: the last ten minutes, of the ship and of the sensors ----------
  const LINES = ['#62e884', '#ffbf3d', '#4cc3ff', '#c58bff', '#ff8f6b'], RN = ['DGPS1', 'DGPS2', 'Fanb.', 'CyScan', 'HPR'], T3 = ['1', '2', '3'];
  const SETS = { Ship: [['Off position, m', ['dist'], 0], ['Off heading, °', ['hdg'], 1], ['Wind, knots', ['wind'], 0], ['Thrust in use, %', ['load'], 0]],
    Sensors: [['References: metres from the DP', [0, 1, 2, 3, 4].map((i) => 'ref' + i), 0, RN], ['References: share, %', [0, 1, 2, 3, 4].map((i) => 'share' + i), 0, RN], ['Gyros: difference, °', [0, 1, 2].map((i) => 'gyro' + i), 1, T3], ['Wind sensors, knots', [0, 1, 2].map((i) => 'anemo' + i), 0, T3]] };
  let trendSet = 'Ship';
  pages.Trends = () => {
    const t = el('div', 'pad tr'), pick = el('div', 'pick2'), grid = el('div', 'trends'); t.append(pick, grid); page.append(t);
    for (const n of Object.keys(SETS)) { const b = el('button', n === trendSet ? 'on' : '', n); b.onclick = () => { click(); trendSet = n; show('Trends'); }; pick.append(b); }
    const list = SETS[trendSet].map(([n, keys, signed, names]) => { const d = el('div', '', `<h5></h5><svg viewBox="0 0 250 100" preserveAspectRatio="none"></svg>${names ? `<p class="key">${names.map((x, i) => `<i style="background:${LINES[i]}"></i>${x}`).join(' ')}</p>` : ''}`); grid.append(d); return [n, keys, signed, d.firstChild, d.querySelector('svg')]; });
    return (s) => { for (const [n, keys, signed, h, v] of list) {
      const all = keys.map((k) => history[k] || []), hi = all.reduce((m, a) => a.reduce((q, x) => Math.max(q, Math.abs(x ?? 0)), m), 0.25), top = [0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 1000].find((q) => q >= hi) || hi, Y = (x) => Math.max(2, Math.min(98, signed ? 50 - (x / top) * 48 : 98 - (x / top) * 96));
      h.innerHTML = keys.length === 1 ? `${n} <b>${all[0].length ? all[0].at(-1).toFixed(1) : ''}</b>` : n; let g = ''; for (let i = 0; i <= 5; i++) g += line(i * 50, 0, i * 50, 100, 'var(--grid)'); g += line(0, Y(0), 250, Y(0), 'var(--dim)');
      if (keys[0] === 'dist') for (const [r, c] of [[s.radii.warn, 'warn'], [s.radii.alarm, 'bad']]) if (r <= top) g += line(0, Y(r), 250, Y(r), `var(--${c})`);
      all.forEach((a, k) => { const step = Math.max(1, Math.floor(a.length / 250)); let d = '', pen = false; for (let i = 0; i < a.length; i += step) { if (a[i] === null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${(250 - ((a.length - 1 - i) / 600) * 250).toFixed(1)} ${Y(a[i]).toFixed(1)}`; pen = true; } g += `<path d="${d}" fill="none" stroke="${LINES[k]}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`; });
      v.innerHTML = `${g}<text x="4" y="11" font-size="10" fill="var(--dim)">${top}</text>`; } };
  };

  // ---------- Alarms and event log ----------
  pages.Alarms = () => {
    const t = el('div', 'pad'), a = el('div'), h = el('h5', '', 'Event log'), b = el('button', 'do small', 'Save as text file'), l = el('div', 'log'); h.append(b); t.append(a, h, l); page.append(t); let shown = -1;
    b.onclick = () => { const x = el('a'); x.href = URL.createObjectURL(new Blob([`DP event log, MV AEMA (simulator)\r\nSaved ${new Date().toLocaleString('en-GB')}\r\n\r\n${events.map((e) => `${hms(e.sim)}  ${e.kind.padEnd(8)} ${e.text}`).join('\r\n')}`], { type: 'text/plain' })); x.download = 'dp-event-log.txt'; x.click(); };
    // Click an alarm: what does it mean, and what should the operator do?
    let openId = null, drawn = '';
    a.onclick = (e) => { const r = e.target.closest('tr[data-id]'); if (e.target.dataset.back) { link.send('answerReturn', e.target.dataset.back === 'yes'); click(); } else if (r) { click(); openId = openId === r.dataset.id ? '' : r.dataset.id; drawn = ''; if (link.state()) fill(link.state()); } };
    return (s) => {
      const first = s.alarms.find((q) => q.active && q.level === 'alarm') || s.alarms.find((q) => q.active) || s.alarms[0], show1 = openId !== null && (openId === '' || s.alarms.some((q) => q.id === openId)) ? openId : first?.id;
      const html = s.alarms.length ? `<table class="al">${s.alarms.map((q) => { const h = q.id === show1 && alarmHelp(q.id); return `<tr data-id="${q.id}"><td>${hms(q.time)}<td class="${q.active ? (q.level === 'alarm' ? 'bad' : 'warn') : 'dim'}">${q.text}${q.active ? '' : ' (over)'}<td>${q.acked ? 'seen' : 'new'}</tr>${h ? `<tr class="help"><td><td colspan="2"><b>Meaning</b> ${h.means}<br><b>Do</b> ${h.todo}${q.id === 'posBack' && q.active ? '<br><button class="do" data-back="yes">Go back</button> <button class="do" data-back="no">Stay here</button>' : ''}</tr>` : ''}`; }).join('')}</table>` : '<p class="ok">No alarms.</p>';
      if (html !== drawn) { drawn = html; a.innerHTML = html; }
      if (events.length !== shown) { shown = events.length; l.textContent = events.slice(-200).reverse().map((e) => `${hms(e.sim)}  ${e.text}`).join('\n'); } };
  };

  const buttons = Object.fromEntries(Object.keys(pages).map((n) => { const b = el('button', '', n); b.onclick = () => { click(); show(n); }; soft.append(b); return [n, b]; }));
  function show(n) { asking.hidden = true; name = n; plot = null; page.replaceChildren(); page.className = 'page pg-' + n.toLowerCase(); fill = pages[n](); page.scrollTop = 0; for (const [k, b] of Object.entries(buttons)) b.classList.toggle('on', k === n); if (link.state()) fill(link.state()); }
  let k = 0;
  return { glass, soft, show, ask, propose, page: () => name, update(s) {
    if (s.replay) asking.hidden = true;
    if (proposal && s.mode !== 'AUTO') { asking.hidden = true; proposal = null; plot?.setMark(null); }
    if (name === 'Position' || k++ % 3 === 0) fill(s);
    buttons.Alarms.classList.toggle('mark', !!s.unacked); buttons.Capability.classList.toggle('mark', !['OK', 'IDLE'].includes(s.ca.status)); buttons.Sensors.classList.toggle('mark', s.refs.some((r) => r.enabled && !r.weight) || Object.values(s.vote.sensors).some((v) => v !== 'OK')); buttons.Power.classList.toggle('mark', s.power.buses.some((b) => !b.alive));
  } };
}
