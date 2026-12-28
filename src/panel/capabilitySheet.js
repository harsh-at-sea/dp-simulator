// =============================================================
// capabilitySheet.js — the DP capability plot and table of MV AEMA, laid out
// like the paper sheet kept on the bridge.
//
//   plot  : 0 at the top = wind from right ahead. The further out the line, the
//           stronger the wind she can hold from that side.
//   table : the same numbers, every 15 degrees.
// The operator picks the current (0, 1 or 2 knots). "Try a wind" turns every
// box red where she could NOT hold that wind. All numbers come from
// dp/capability.js. Print and Save make copies.
// =============================================================
import { capabilityTable, CASES, DIRECTIONS, MAX_WIND, waveForWind, beaufort } from '../dp/capability.js';
import { createThrusterModel } from '../sim/thrusterModel.js';
import { el, circle, line, text } from './parts.js';
import { click } from './sound.js';

const COLOUR = { intact: '#157a3c', tunnel: '#1f6fb5', azimuth: '#8a4bb0', busA: '#d07a00', busB: '#b5402a', worst: '#111' }, STEP = 360 / DIRECTIONS;
const SIDE = { 0: 'bow', 90: 'starboard beam', 180: 'stern', 270: 'port beam' }, show = (v) => (v >= MAX_WIND ? '100+' : v < 1 ? '0' : String(Math.floor(v)));

export function createCapabilitySheet({ link }) {
  const veil = el('div', 'veil'), page = el('article', 'sheet'); veil.hidden = true; veil.append(page); document.body.append(veil);
  let current = 1, data = {}, tryKn = 25, hover = -1, live = null; const get = () => (data[current] ||= capabilityTable(createThrusterModel().list, current).cases);
  page.innerHTML = `<header><div><h1>DP capability, MV AEMA</h1><p>80 m platform supply vessel, 4 thrusters, DP class 2</p></div><div class="acts"><button data-do="print">Print</button><button data-do="save">Save table</button><button data-do="close" class="main">Close</button></div></header>
    <div class="ctl"><span>Current</span><span class="pick">${[0, 1, 2].map((c) => `<button data-c="${c}">${c} kn</button>`).join('')}</span><label>Try a wind of <b></b><input type="range" min="0" max="100" step="1" aria-label="Wind to try, knots"></label></div>
    <div class="cols"><figure><svg viewBox="0 0 560 560"></svg><ul></ul></figure><table></table></div><p class="read"></p><p class="small"></p>`;
  const q = (c) => page.querySelector(c), svg = q('svg'), table = q('table'), slider = q('input'), LINES = [...CASES.map((c) => c.id)];

  function draw() {
    const T = get(), C = 280, R = 232, P = (i, v) => { const a = (i * STEP * Math.PI) / 180, r = (Math.min(v, MAX_WIND) / MAX_WIND) * R; return [C + Math.sin(a) * r, C - Math.cos(a) * r]; };
    let g = `<circle cx="${C}" cy="${C}" r="${R}" fill="#fff"/>`; for (let k = 10; k <= 100; k += 10) g += circle(C, C, (R * k) / 100, 'none', k % 20 ? '#e4e8e9' : '#c3cbce', k === 100 ? 1.6 : 1);
    for (let i = 0; i < DIRECTIONS; i++) { const [x, y] = P(i, 100), l = 1.075, big = i % 6 === 0; g += line(C, C, x, y, i % 2 ? '#eceff0' : '#d3d9db') + text(C + (x - C) * l, C + (y - C) * l, `${i * STEP}°`, big ? 16 : 13, '#333', big ? 'font-weight="700"' : ''); }
    g += circle(C, C, (R * tryKn) / 100, 'none', '#111', 1.6, 'stroke-dasharray="5 5" class="try"');
    g += `<polygon points="${T.worst.map((v, i) => P(i, v).join()).join(' ')}" fill="#157a3c" fill-opacity=".13"/>`;
    for (const id of LINES) g += `<polygon points="${T[id].map((v, i) => P(i, v).map((x) => x.toFixed(1)).join()).join(' ')}" fill="none" stroke="${COLOUR[id]}" stroke-width="${id === 'intact' ? 3.4 : 2}" stroke-linejoin="round"/>`;
    g += `<path d="M${C} ${C - 30}Q${C + 8} ${C - 20} ${C + 7} ${C - 8}V${C + 28}H${C - 7}V${C - 8}Q${C - 8} ${C - 20} ${C} ${C - 30}Z" fill="#fff" stroke="#111" stroke-width="1.6"/>`;
    for (const k of [20, 40, 60, 80, 100]) { const [x, y] = [C + Math.sin(0.13) * ((R * k) / 100), C - Math.cos(0.13) * ((R * k) / 100)]; g += `<text x="${x + 4}" y="${y + 12}" font-size="13" fill="#555" stroke="#fff" stroke-width="3" paint-order="stroke">${k}${k === 100 ? ' kn' : ''}</text>`; }
    if (hover >= 0) { g += line(C, C, ...P(hover, 100), '#111', 1.6); for (const id of LINES) g += circle(...P(hover, T[id][hover]), 4.5, COLOUR[id], '#fff', 1.5); }
    if (live) { const [x, y] = P(live.i, live.kn); g += circle(x, y, 7, '#fff', '#111', 2.4) + `<text x="${x + 11}" y="${y + 5}" font-size="14" font-weight="700" fill="#111" stroke="#fff" stroke-width="4" paint-order="stroke" class="now">wind now</text>`; }
    svg.innerHTML = g; q('ul').innerHTML = CASES.map((c) => `<li><i style="background:${COLOUR[c.id]}"></i>${c.name}</li>`).join('') + '<li><i class="area"></i>Safe area: she holds even after the worst single failure</li>';
  }
  function fill() {
    const T = get(), cols = [...CASES.map((c) => [c.id, c.short]), ['worst', 'Worst failure']];
    table.innerHTML = `<thead><tr><th>Wind from${cols.map(([id, n]) => `<th><i style="background:${COLOUR[id]}"></i>${n}`).join('')}</tr></thead><tbody>${Array.from({ length: DIRECTIONS }, (_, i) => `<tr data-i="${i}"${i % 6 ? '' : ' class="q"'}><th>${i * STEP}°${SIDE[i * STEP] ? ` ${SIDE[i * STEP]}` : ''}${cols.map(([id]) => `<td class="${T[id][i] < tryKn ? 'no' : ''}${id === 'worst' ? ' w' : ''}">${show(T[id][i])}`).join('')}</tr>`).join('')}</tbody>`;
    page.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', Number(b.dataset.c) === current)); q('.ctl b').textContent = `${tryKn} kn`; slider.value = tryKn;
    const beam = Math.min(T.intact[6], T.intact[18]), wb = Math.min(...T.worst), dirs = T.worst.filter((v) => v >= tryKn).length;
    q('.read').innerHTML = `<b>How to read it.</b> With ${current ? `${current} knot${current > 1 ? 's' : ''} of current` : 'no current'} and everything working she holds ${show(T.intact[0])} knots on the bow${beam < 1 ? ', but she cannot stay beam-on at all: the current alone is stronger than her thrusters' : ` but only ${show(beam)} knots on the beam`}. That is why the DPO keeps the bow to the weather. ${wb < 1 ? 'After the worst failure there are sides from which she cannot hold any wind.' : `After the worst failure, from the worst side, ${show(wb)} knots is all she can take.`}<span class="tried"> A wind of ${tryKn} knots (Beaufort ${beaufort(tryKn)}) is safe from ${dirs} of the ${DIRECTIONS} directions.</span>`;
    q('.small').textContent = `Limits in knots of steady wind. Wind, waves and current all come from the same side. Waves grow with the wind: ${[20, 30, 40, 50].map((k) => `${k} kn = ${waveForWind(k).toFixed(1)} m`).join(', ')}. 10 % of the force is kept for gusts, groups of big waves count 1.5 times, and the bow may swing 5° either side of the wind. Thrust lost to the current and to waves is taken off. In waves from dead astern the simulated ship wanders more than the plot suggests. These are model values worked out by this simulator, not a class-approved document.`;
  }
  const refresh = () => { fill(); draw(); };
  page.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; click(); if (b.dataset.c) { current = Number(b.dataset.c); refresh(); } if (b.dataset.do === 'close') api.close(); if (b.dataset.do === 'print') window.print(); if (b.dataset.do === 'save') save(); });
  veil.addEventListener('click', (e) => { if (e.target === veil) api.close(); }); slider.oninput = () => { tryKn = Number(slider.value); refresh(); };
  table.addEventListener('pointerover', (e) => { const r = e.target.closest('tr[data-i]'); const i = r ? Number(r.dataset.i) : -1; if (i !== hover) { hover = i; draw(); } }); table.addEventListener('pointerleave', () => { hover = -1; draw(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') api.close(); });
  function save() {
    const T = get(), a = el('a'), head = ['Wind from (deg off the bow)', ...CASES.map((c) => c.name), 'Worst single failure'];
    a.href = URL.createObjectURL(new Blob([[`"MV AEMA, DP capability, wind limit in knots, current ${current} kn (model values). 100 means 100 or more, 0 means she cannot hold at all"`, head.map((h) => `"${h}"`).join(), ...Array.from({ length: DIRECTIONS }, (_, i) => [i * STEP, ...CASES.map((c) => Math.floor(T[c.id][i])), Math.floor(T.worst[i])].join())].join('\r\n')], { type: 'text/csv' })); a.download = `aema-dp-capability-${current}kn.csv`; a.click();
  }
  const api = {
    open() { const s = link.state(); if (s) { tryKn = Math.round(s.vote.wind.speedKn); live = { i: ((s.vote.wind.fromDeg + 360) % 360) / STEP, kn: s.vote.wind.speedKn }; current = Math.min(2, Math.max(0, Math.round(s.env.currentKn))); } refresh(); veil.hidden = false; document.body.classList.add('sheeting'); },
    close() { veil.hidden = true; document.body.classList.remove('sheeting'); },
    update(s) { if (veil.hidden) return; live = { i: ((s.vote.wind.fromDeg + 360) % 360) / STEP, kn: s.vote.wind.speedKn }; },
    choose(c, kn) { current = c; tryKn = kn; live = null; refresh(); },
  };
  return api;
}
