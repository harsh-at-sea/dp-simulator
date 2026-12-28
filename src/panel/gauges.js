// =============================================================
// gauges.js — the metal strip under the picture:
//   a line of plain words, four thruster gauges, power, sensor lamps.
//
// How to read a gauge:
//   tunnel   the needle leans to the side it pushes the BOW to
//   azimuth  the green needle points where that pod pushes the ship,
//            longer = harder. The amber mark is what the DP ordered.
// In "Levers" the same gauges are the levers: drag the needle.
// =============================================================
import { el, circle, line, text, ticks, arcPath, pol } from './parts.js';
import { createWords } from './words.js';
import { rigDistance, RIG_LIMIT } from '../utils/rig.js';

const NAME = { bowTunnel1: 'Bow tunnel 1', bowTunnel2: 'Bow tunnel 2', sternAzimuthPort: 'Azimuth port', sternAzimuthStbd: 'Azimuth starboard' };
const HULL = [[42, 0], [40, 2.6], [36, 5.2], [30, 7.4], [22, 8.8], [14, 9], [-28, 9], [-40, 7.8], [-40, -7.8], [-28, -9], [14, -9], [22, -8.8], [30, -7.4], [36, -5.2], [40, -2.6]];
const GREEN = '#5ce27c', AMBER = '#ffb52e', RED = '#ff5b45';

export function createStrip(root, { link, open }) {
  const words = createWords(), says = el('p', 'says', '<i></i><span></span>'), row = el('div', 'dials'); root.append(says, row);
  const defs = '<defs><linearGradient id="gz" x2=".5" y2="1"><stop offset="0" stop-color="#fbfcfb"/><stop offset="1" stop-color="#737b79"/></linearGradient><radialGradient id="gf" cy=".35"><stop offset="0" stop-color="#20272a"/><stop offset="1" stop-color="#090b0c"/></radialGradient><linearGradient id="gg" x2=".4" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>';
  const bezel = defs + circle(100, 100, 98, 'url(#gz)', '#5d6462') + circle(100, 100, 87, 'url(#gf)', '#000', 2), glass = '<path d="M18 96A82 82 0 0 1 182 96Q100 64 18 96Z" fill="url(#gg)" pointer-events="none"/>';

  function dial(name, azimuth) {
    const d = el('div', 'dial'); let g = bezel;
    if (azimuth) g += '<path class="no" fill="#ffffff0d"/>' + ticks(100, 100, 83, 6, 10, '#8d9694', 1.4) + ticks(100, 100, 83, 12, 30, '#eef1ef', 2.4) + `<path d="M${HULL.map(([a, b]) => `${100 + b * 1.15} ${100 - a * 1.15}`).join('L')}Z" fill="#ffffff10" stroke="#7d8684"/>` + `<path class="need" d="M0 -1L8 0L0 10L-8 0Z" fill="${GREEN}"/>` + circle(100, 100, 6, '#d5dad8');
    else g += `<path d="${arcPath(100, 122, 66, -90, 90)}" fill="none" stroke="#343d3a" stroke-width="13"/><path class="fill" fill="none" stroke="${GREEN}" stroke-width="13"/>` + ticks(100, 122, 57, 8, 45, '#eef1ef', 2.2, -90, 91) + `<path class="need" d="M100 58L104 122L96 122Z" fill="#f2f4f2"/>` + circle(100, 122, 7, '#d5dad8') + text(50, 137, 'Port', 14, '#aab3b0') + text(150, 137, 'Stbd', 14, '#aab3b0');
    g += `<path class="want" fill="none" stroke="${AMBER}" stroke-width="8"/>` + `<text class="num" x="100" y="${azimuth ? 153 : 157}" font-size="25" font-weight="600" fill="#fff" text-anchor="middle" dominant-baseline="central"></text>` + glass;
    d.innerHTML = `<svg viewBox="0 0 200 200">${g}</svg><b>${NAME[name]}</b>`; row.append(d);
    const q = (c) => d.querySelector('.' + c), need = q('need'), fill = q('fill'), want = q('want'), num = q('num'), no = q('no'), svg = d.firstChild; let grab = false;
    // the gauge as a lever
    const go = (e) => { const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 200 - 100, y = ((e.clientY - r.top) / r.height) * 200 - (azimuth ? 100 : 122); if (azimuth) link.send('lever', name, Math.round(Math.max(0, Math.min(1, (Math.hypot(x, y) - 14) / 62)) * 100), Math.round((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360); else { const a = (Math.atan2(x, -Math.min(0, y)) * 180) / Math.PI, p = Math.round(a / 0.9); link.send('lever', name, Math.abs(p) < 5 ? 0 : Math.max(-100, Math.min(100, p)), 0); } };
    svg.onpointerdown = (e) => { if (link.state()?.mode !== 'MANUAL') return; grab = true; svg.setPointerCapture(e.pointerId); go(e); }; svg.onpointermove = (e) => grab && go(e); svg.onpointerup = svg.onpointercancel = () => { grab = false; };
    return (t, manual) => {
      const p = t.thrust / t.max, c = t.cmdThrust / t.max, bad = ['TRIPPED', 'NO POWER', 'NOT IN DP'].includes(t.status), word = { TRIPPED: 'Tripped', 'NO POWER': 'No power', 'NOT IN DP': 'Not in DP' }[t.status]; d.classList.toggle('bad', bad); svg.style.cursor = manual ? 'grab' : '';
      num.textContent = bad ? word : `${Math.round(Math.abs(p) * 100)}%`; num.setAttribute('fill', bad ? RED : '#fff'); num.setAttribute('font-size', bad ? 19 : 25);
      if (azimuth) { const L = 12 + Math.abs(p) * 66; need.setAttribute('d', `M0 ${-L}L9 0L0 12L-9 0Z`); need.setAttribute('transform', `translate(100 100) rotate(${t.angle})`); need.setAttribute('fill', bad ? RED : GREEN); want.setAttribute('d', arcPath(100, 100, 75, t.cmdAngle - 5, t.cmdAngle + 5)); no.setAttribute('d', t.forbidden === null ? '' : `${arcPath(100, 100, 84, t.forbidden - 20, t.forbidden + 20)}L100 100Z`); }
      else { fill.setAttribute('d', arcPath(100, 122, 66, 0, p * 90)); fill.setAttribute('stroke', bad ? RED : GREEN); need.setAttribute('transform', `rotate(${p * 90} 100 122)`); want.setAttribute('d', arcPath(100, 122, 79, c * 90 - 4, c * 90 + 4)); }
    };
  }
  const dials = { bowTunnel1: dial('bowTunnel1', false), bowTunnel2: dial('bowTunnel2', false), sternAzimuthPort: dial('sternAzimuthPort', true), sternAzimuthStbd: dial('sternAzimuthStbd', true) };

  // ---------- Power ----------
  const pw = el('button', 'power', '<h4>Power in use</h4>'); pw.title = 'Open the power page'; pw.onclick = () => open('Power'); row.append(pw);
  const bars = ['A', 'B'].map((b) => { const d = el('div', 'bar-row', `<b>${b}</b><span class="cells">${'<i></i>'.repeat(12)}</span><em></em>`); pw.append(d); return [d, [...d.querySelectorAll('i')], d.querySelector('em')]; }), tie = el('p', 'tie'); pw.append(tie);

  // ---------- Sensor lamps: green = in use, red = rejected or lost, dark = switched off ----------
  const se = el('button', 'lamps'); se.title = 'Open the sensor page'; se.onclick = () => open('Sensors'); row.append(se);
  const L = {}, lamp = (n, t) => { const i = `<i id="lamp_${n}"></i>`; L[n] = null; return t ? `<span>${i}${t}</span>` : i; };
  se.innerHTML = `<div><h4>Position</h4>${lamp('dgps1', 'DGPS 1')}${lamp('dgps2', 'DGPS 2')}${lamp('fanbeam', 'Fanbeam')}${lamp('cyscan', 'CyScan')}${lamp('hpr', 'HPR')}</div><div>${[['Heading', 'gyro', 'Gyro'], ['Wind', 'anemo', 'Wind sensor'], ['Motion', 'mru', 'MRU']].map(([t, n, full]) => `<h4>${t}</h4><p title="${full} 1, 2, 3">${[1, 2, 3].map((i) => lamp(n + i)).join('')}</p>`).join('')}</div>`;
  for (const n of Object.keys(L)) L[n] = se.querySelector('#lamp_' + n);

  let k = 0;
  return { update(s) {
    for (const t of s.thrusters) dials[t.name](t, s.mode === 'MANUAL');
    if (k++ % 4) return;                                                  // the rest changes slowly
    s.power.buses.forEach((b, i) => { const [d, cells, em] = bars[i], p = b.alive ? b.loadPercent : 0; d.classList.toggle('dead', !b.alive); cells.forEach((c, j) => { c.className = b.alive && p > j * 8.33 ? (j > 9 ? 'r' : j > 7 ? 'a' : 'g') : ''; }); em.textContent = b.alive ? `${Math.round(p)}%` : 'Dead'; });
    tie.textContent = s.power.tie ? 'Bus tie closed' : 'Bus tie open';
    for (const r of s.refs) L[r.name].className = !r.enabled ? '' : r.weight > 0 ? 'g' : 'r'; for (const [n, v] of Object.entries(s.vote.sensors)) if (L[n]) L[n].className = v === 'OK' ? 'g' : 'r';
    const rig = rigDistance(s.est.north, s.est.east, s.est.headingDeg), close = rig < RIG_LIMIT - 5, w = close ? `Danger: her hull is only ${rig.toFixed(0)} m from the rig. Move her away.` : words(s), off = s.dp.error.dist, hurt = s.thrusters.some((t) => ['TRIPPED', 'NO POWER', 'NOT IN DP'].includes(t.status)) || s.ca.status === 'FAILED';
    says.firstChild.className = s.mode === 'STANDBY' && !close ? '' : close || s.est.mode === 'POSITION LOST' || (s.mode === 'AUTO' && off > s.radii.alarm) ? 'r' : hurt || s.est.mode === 'DEAD RECKONING' || (s.mode === 'AUTO' && off > s.radii.warn) ? 'a' : 'g';
    if (k % 12 === 1) says.lastChild.textContent = w;
  } };
}
