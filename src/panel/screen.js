// =============================================================
// screen.js — the black screen on the panel and the row of soft keys under it.
// Each page is one function: it builds the page once and gives back a function
// that fills it with the newest snapshot (10 times a second for the plot, 3 for
// the rest).
//   Position, Thrust, Power, Sensors, Capability, Trends, Alarms
// =============================================================
import { el, deg3, hms, line, circle, text } from './parts.js';
import { createPlot, rigDistance, RIG_LIMIT } from './plot.js';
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
    const d = Math.hypot(n - s.est.north, e - s.est.east), brg = Math.atan2(e - s.est.east, n - s.est.north) / D, rig = rigDistance(n, e), min = Math.max(1, Math.round((d / s.dp.speed + 35) / 60)); proposal = { n, e }; plot?.setMark(proposal);
    ask(rig < RIG_LIMIT ? `<p class="bad">Refused: only ${f0(rig)} m from the rig. The limit is ${RIG_LIMIT} m.</p>` : `<p>Move ${f0(d)} m, bearing ${deg3(brg)}°? About ${min} min.${rig < RIG_LIMIT + 25 ? ` <span class="warn">Only ${f0(rig)} m from the rig.</span>` : ''}</p>`, rig < RIG_LIMIT ? [] : [['Go', () => link.send('setpoint', n, e), true]]);
  }

  // ---------- Position ----------
  pages.Position = () => {
    const box = el('div', 'plotbox'), side = el('div', 'side'); page.append(box, side); plot = createPlot(box, { onPick: propose, scale }); if (proposal) plot.setMark(proposal); for (const p of history.track) plot.trail().push(p);
    side.innerHTML = '<label>Off position</label><div class="big off"></div><svg class="eye" viewBox="0 0 110 110"></svg><label>Heading</label><div class="big hdg"></div><label class="wl">Wind</label><div class="big wind"></div><label>Waves</label><div class="big sea"></div>'; const q = (c) => side.querySelector('.' + c), eye = q('eye'), first = side.querySelector('label');
    return (s) => {
      plot.track(s); plot.draw(s); const auto = s.mode === 'AUTO', er = s.dp.error, d = er.dist, A = s.radii.alarm, k = 48 / (A * 1.15);
      first.textContent = auto ? 'Off position' : 'Speed'; q('off').innerHTML = auto ? `${d < 100 ? d.toFixed(1) : f0(d)}<small>m</small>` : `${s.est.speedKn.toFixed(1)}<small>kn</small>`; q('off').className = `big off ${auto ? (d > A ? 'bad' : d > s.radii.warn ? 'warn' : 'ok') : ''}`;
      // bullseye: the two circles again, but large. The dot is the middle of the ship. North is up.
      const n = s.est.north - s.dp.setpoint.north, e = s.est.east - s.dp.setpoint.east, m = Math.min(1, (A * 1.12) / Math.max(0.01, Math.hypot(n, e))); eye.style.visibility = auto ? '' : 'hidden';
      eye.innerHTML = circle(55, 55, A * k, 'none', 'var(--bad)', 2.4) + circle(55, 55, s.radii.warn * k, 'none', 'var(--warn)', 2.2) + line(49, 55, 61, 55, 'var(--set)', 2.2) + line(55, 49, 55, 61, 'var(--set)', 2.2) + `<polyline points="${plot.trail().slice(-60).map(([a, b]) => `${(55 + (b - s.dp.setpoint.east) * k).toFixed(1)},${(55 - (a - s.dp.setpoint.north) * k).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--trail)" stroke-width="1.3"/>` + circle(55 + e * m * k, 55 - n * m * k, 5, d > A ? 'var(--bad)' : d > s.radii.warn ? 'var(--warn)' : 'var(--ok)');
      q('hdg').textContent = `${((s.est.headingDeg + 360) % 360).toFixed(1).padStart(5, '0')}°`; q('wl').textContent = `Wind from ${deg3(s.est.headingDeg + s.vote.wind.fromDeg)}°`; q('wind').innerHTML = `${f0(s.vote.wind.speedKn)}<small>knots</small>`; q('sea').innerHTML = `${f1(s.env.now.waveHs)}<small>m</small>`;
    };
  };

  // ---------- Thrust: what the DP asks for and what each thruster gives ----------
  pages.Thrust = () => { const t = el('div', 'pad'); page.append(t); return (s) => {
    t.innerHTML = `<table><tr><th>Thruster<th>Ordered<th>Gives<th>Lost<th>Power<th>Bus</tr>${s.thrusters.map((q) => `<tr><td>${q.label}<td>${f0(q.cmdThrust)} kN<td>${f0(q.thrust)} kN<td class="${q.loss < 0.7 ? 'warn' : ''}">${f0((1 - q.loss) * 100)}%<td>${f0(q.kw)} kW<td>${q.bus}</tr>`).join('')}</table><h5>How the DP works out the push it needs</h5><table><tr><th><th>To get back<th>To slow down<th>Current<th>Wind<th>Total</tr>${[['X', 'Ahead, kN'], ['Y', 'Starboard, kN'], ['N', 'Turning, kN·m']].map(([a, n]) => `<tr><td>${n}${['P', 'D', 'I', 'FF'].map((p) => `<td>${f0(s.dp.parts[p][a])}`).join('')}<td><b>${f0(s.dp.demand[a])}</b></tr>`).join('')}</table><p class="note">Lost: thrust eaten by the current, by the other pod's jet, or by air sucked down from the surface.</p>`; }; };

  // ---------- Power: the single-line diagram an engineer would draw ----------
  pages.Power = () => {
    const t = el('div', 'pad'), v = el('div'), b = el('button', 'do'), n = el('p', 'note', 'Open is the normal DP-2 setting: a fault on one side cannot reach the other. Closed shares the load, but one fault can black out both sides.'); b.onclick = () => { click(); link.send('busTie', !link.state().power.tie); }; t.append(v, b, n); page.append(t);
    return (s) => { const P = s.power; let g = '';
      P.buses.forEach((u, i) => { const x0 = i ? 278 : 6, c = u.alive ? (i ? '#e2b45c' : '#6cc7ff') : 'var(--bad)'; g += line(x0, 92, x0 + 238, 92, c, 5) + text(x0 + 119, 76, `Switchboard ${u.name}: ${u.alive ? f0(u.loadPercent) + '%' : 'dead'}`, 15, 'var(--text)', 'font-weight="600"');
        P.gens.filter((q) => q.bus === u.name).forEach((q, j) => { const x = x0 + (j ? 200 : 38), k = q.online ? 'var(--text)' : 'var(--bad)'; g += circle(x, 28, 21, 'none', k, 2) + text(x, 23, q.name, 13, k) + text(x, 37, q.online ? f0(q.loadKw) : 'off', 13, k) + line(x, 49, x, q.online ? 90 : 62, k, 2); if (!q.online) g += line(x, 78, x + 11, 64, k, 2) + line(x, 78, x, 90, k, 2); });
        s.thrusters.filter((q) => q.bus === u.name).forEach((q, j) => { const x = x0 + (j ? 178 : 60), ok = q.status === 'OK', k = ok ? 'var(--text)' : 'var(--bad)'; g += line(x, 95, x, 128, k, 2) + `<rect x="${x - 54}" y="128" width="108" height="42" rx="4" fill="none" stroke="${k}" stroke-width="1.6"/>` + text(x, 141, q.label, 13, k) + text(x, 158, ok ? `${f0(q.kw)} kW` : q.status.toLowerCase(), 13, k); }); });
      g += P.tie ? line(244, 92, 278, 92, 'var(--text)', 5) : line(244, 92, 262, 78, 'var(--text)', 3); g += text(261, 108, 'Bus tie', 12, 'var(--dim)'); v.innerHTML = `<svg viewBox="0 0 522 174">${g}</svg>`; b.textContent = P.tie ? 'Open the bus tie' : 'Close the bus tie'; };
  };

  // ---------- Sensors: five position references, and three each of gyro, wind sensor and MRU ----------
  pages.Sensors = () => {
    const t = el('div', 'pad two'); page.append(t); let shape = ''; t.onclick = (e) => { const n = e.target.dataset.ref; if (n) { click(); link.send('reference', n, !link.state().refs.find((r) => r.name === n).enabled); } };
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

  // ---------- Trends: the last ten minutes ----------
  pages.Trends = () => {
    const t = el('div', 'pad trends'); page.append(t); const list = [['Off position, m', 'dist', 0], ['Off heading, °', 'hdg', 1], ['Wind, knots', 'wind', 0], ['Thrust in use, %', 'load', 0]].map(([n, key, signed]) => { const d = el('div', '', '<h5></h5><svg viewBox="0 0 250 118" preserveAspectRatio="none"></svg>'); t.append(d); return [n, key, signed, d.firstChild, d.lastChild]; });
    return (s) => { for (const [n, key, signed, h, v] of list) { const a = history[key], hi = a.reduce((m, x) => Math.max(m, Math.abs(x)), 0.5), top = [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 1000].find((q) => q >= hi) || hi, Y = (x) => (signed ? 59 - (x / top) * 56 : 116 - (x / top) * 112); h.innerHTML = `${n} <b>${a.length ? a.at(-1).toFixed(1) : ''}</b>`; let g = ''; for (let i = 0; i <= 5; i++) g += line(i * 50, 0, i * 50, 118, 'var(--grid)'); g += line(0, Y(0), 250, Y(0), 'var(--dim)'); if (key === 'dist') for (const [r, c] of [[s.radii.warn, 'warn'], [s.radii.alarm, 'bad']]) if (r <= top) g += line(0, Y(r), 250, Y(r), `var(--${c})`); const step = Math.max(1, Math.floor(a.length / 250)), pts = []; for (let i = 0; i < a.length; i += step) pts.push(`${(250 - ((a.length - 1 - i) / 600) * 250).toFixed(1)},${Y(a[i]).toFixed(1)}`); v.innerHTML = `${g}<polyline points="${pts.join(' ')}" fill="none" stroke="var(--ok)" stroke-width="1.8"/><text x="4" y="12" font-size="12" fill="var(--dim)">${top}</text>`; } };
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
  function show(n) { name = n; plot = null; page.replaceChildren(); page.className = 'page pg-' + n.toLowerCase(); fill = pages[n](); page.scrollTop = 0; for (const [k, b] of Object.entries(buttons)) b.classList.toggle('on', k === n); if (link.state()) fill(link.state()); }
  let k = 0;
  return { glass, soft, show, ask, propose, page: () => name, update(s) {
    if (proposal && s.mode !== 'AUTO') { asking.hidden = true; proposal = null; plot?.setMark(null); }
    if (name === 'Position' || k++ % 3 === 0) fill(s);
    buttons.Alarms.classList.toggle('mark', !!s.unacked); buttons.Capability.classList.toggle('mark', !['OK', 'IDLE'].includes(s.ca.status)); buttons.Sensors.classList.toggle('mark', s.refs.some((r) => r.enabled && !r.weight) || Object.values(s.vote.sensors).some((v) => v !== 'OK')); buttons.Power.classList.toggle('mark', s.power.buses.some((b) => !b.alive));
  } };
}
