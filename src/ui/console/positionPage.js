// =============================================================
// positionPage.js — DP console POSITION page (Level 10).
// A top-down plot, North up, centred on the setpoint:
//   - range rings (zoom with − / +)
//   - yellow WARNING circle and red ALARM circle (default 3 m and 5 m, adjustable)
//   - the ship outline to scale (80 x 18 m) at the ESTIMATED position and heading
//   - a 10-minute footprint: one dot per second of where the ship has been
//   - a dot for each position reference (D1, D2, FB, TW): green used, red rejected
//   - the setpoint cross and setpoint heading line
// Below: errors, setpoint controls (move, turn, head into weather), gains and the test.
// Everything here comes from the DP's own estimate, not the physics truth.
// =============================================================

import { CONFIG } from '../../config.js';

const SHIP = [[40, 0], [33, 6.5], [25, 9], [-40, 9], [-40, -9], [25, -9], [33, -6.5]];   // ship outline, m (x fwd, y stbd)
const REF_TAG = { dgps1: 'D1', dgps2: 'D2', fanbeam: 'FB', cyscan: 'CY', hpr: 'HP' };

export function createPositionPage(container, { dp, nav, runTest }) {
  const C = CONFIG.console, DC = CONFIG.dpController;
  let range = C.startRange;
  let warn = C.warningRadius, alarm = C.alarmRadius;
  container.innerHTML = `
    <canvas class="pp-plot"></canvas>
    <div class="pp-tools">
      <span>Range <button data-r="-1">−</button><b class="pp-range"></b><button data-r="1">+</button></span>
      <span class="pp-warn">Warn <button data-w="-0.5">−</button><b class="pp-wv"></b><button data-w="0.5">+</button></span>
      <span class="pp-alarm">Alarm <button data-a="-0.5">−</button><b class="pp-av"></b><button data-a="0.5">+</button></span>
    </div>
    <table class="pp-read"><tbody></tbody></table>
    <div class="pp-head">SETPOINT</div>
    <div class="pp-row">
      <button data-move="N">▲ N</button><button data-move="S">▼ S</button><button data-move="W">◀ W</button><button data-move="E">▶ E</button>
      <button data-turn="-1">⟲ ${DC.stepDeg}°</button><button data-turn="1">⟳ ${DC.stepDeg}°</button>
    </div>
    <div class="pp-row"><button data-k="weather">Head into weather</button></div>
    <div class="pp-head">GAIN</div>
    <div class="pp-row">${Object.keys(DC.gainSets).map((g) => `<button data-gain="${g}">${g}</button>`).join('')}</div>
    <div class="pp-row"><button data-k="test">Run 5-min Rough test</button></div>
    <div class="pp-msg"></div>
    <div class="pp-hint">In AUTO POSITION, click on the water in the 3D view to place the setpoint.</div>`;

  const canvas = container.querySelector('canvas');
  const g = canvas.getContext('2d');
  const msg = container.querySelector('.pp-msg');
  const readBody = container.querySelector('.pp-read tbody');

  // ---------- Buttons ----------
  const ranges = C.plotRanges;
  container.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => {
    const i = Math.max(0, Math.min(ranges.length - 1, ranges.indexOf(range) + Number(b.dataset.r)));
    range = ranges[i];
  }));
  container.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => {
    warn = Math.max(0.5, Math.min(alarm - 0.5, warn + Number(b.dataset.w)));
  }));
  container.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
    alarm = Math.max(warn + 0.5, Math.min(50, alarm + Number(b.dataset.a)));
  }));
  const step = DC.stepMetres;
  const moves = { N: [step, 0], S: [-step, 0], E: [0, step], W: [0, -step] };
  container.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => dp.moveSetpoint(...moves[b.dataset.move])));
  container.querySelectorAll('[data-turn]').forEach((b) => b.addEventListener('click', () => dp.turnSetpoint(Number(b.dataset.turn) * DC.stepDeg)));
  container.querySelectorAll('[data-gain]').forEach((b) => b.addEventListener('click', () => dp.setGains(b.dataset.gain)));
  container.querySelector('[data-k="weather"]').addEventListener('click', () => {
    const h = dp.headIntoWeather();
    msg.textContent = h === null ? 'Not enough weather force yet: DP must hold for a while first.'
      : `Heading setpoint ${h.toFixed(0)}°. Press again in about a minute to fine-tune.`;
  });
  container.querySelector('[data-k="test"]').addEventListener('click', () => {
    msg.textContent = 'Running 5 minutes of Rough weather...';
    setTimeout(() => { msg.textContent = runTest(); }, 30);
  });

  // ---------- Footprint: one estimated position per second for 10 minutes ----------
  const footprint = [];
  let fpTimer = 0;

  // ---------- Drawing ----------
  function draw() {
    const W = container.clientWidth - 2;
    const size = Math.max(160, Math.min(W, 360));
    if (canvas.width !== size * devicePixelRatio) {
      canvas.width = canvas.height = size * devicePixelRatio;
      canvas.style.width = canvas.style.height = `${size}px`;
    }
    const k = devicePixelRatio;
    g.setTransform(k, 0, 0, k, 0, 0);
    const c = size / 2, R = c - 14, ppm = R / range;     // pixels per metre
    const est = nav.estimate(), s = dp.state;
    const centre = s.mode !== 'OFF' ? s.setpoint : est;   // DP off: centre on the ship
    // North / East (m) -> canvas x, y (North up)
    const X = (east) => c + (east - centre.east) * ppm;
    const Y = (north) => c - (north - centre.north) * ppm;

    g.fillStyle = '#050c12'; g.fillRect(0, 0, size, size);
    // range rings + labels
    g.strokeStyle = '#1d3a4c'; g.fillStyle = '#4d7890'; g.font = '13px Consolas, monospace'; g.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      g.beginPath(); g.arc(c, c, (R * i) / 4, 0, Math.PI * 2); g.stroke();
      g.fillText(`${(range * i) / 4} m`, c + 3, c - (R * i) / 4 + 11);
    }
    g.beginPath(); g.moveTo(c, c - R); g.lineTo(c, c + R); g.moveTo(c - R, c); g.lineTo(c + R, c); g.stroke();
    g.fillStyle = '#8fd3ff'; g.font = 'bold 15px Consolas, monospace'; g.fillText('N', c - 5, 14);

    if (s.mode !== 'OFF') {
      // warning and alarm circles around the setpoint
      const ring = (r, col) => { g.strokeStyle = col; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.setpoint.east), Y(s.setpoint.north), r * ppm, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); };
      ring(warn, '#ffd34d'); ring(alarm, '#ff5252');
      // setpoint cross and its heading
      const sx = X(s.setpoint.east), sy = Y(s.setpoint.north), hr = (s.setpoint.headingDeg * Math.PI) / 180;
      g.strokeStyle = '#4fe3ff'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(sx - 7, sy); g.lineTo(sx + 7, sy); g.moveTo(sx, sy - 7); g.lineTo(sx, sy + 7); g.stroke();
      g.setLineDash([3, 3]); g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.sin(hr) * R * 0.9, sy - Math.cos(hr) * R * 0.9); g.stroke(); g.setLineDash([]);
    }

    // footprint (older = fainter)
    footprint.forEach((p, i) => {
      g.fillStyle = `rgba(143, 211, 255, ${0.15 + 0.6 * (i / footprint.length)})`;
      g.fillRect(X(p.east) - 1, Y(p.north) - 1, 2, 2);
    });

    // ship outline to scale
    const h = (est.headingDeg * Math.PI) / 180, ch = Math.cos(h), sh = Math.sin(h);
    g.beginPath();
    SHIP.forEach(([x, y], i) => {
      const n = est.north + x * ch - y * sh, e = est.east + x * sh + y * ch;
      if (i === 0) g.moveTo(X(e), Y(n)); else g.lineTo(X(e), Y(n));
    });
    g.closePath();
    g.fillStyle = 'rgba(230, 245, 255, 0.12)'; g.fill();
    g.strokeStyle = '#e6f5ff'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#e6f5ff'; g.beginPath(); g.arc(X(est.east), Y(est.north), 2.5, 0, Math.PI * 2); g.fill();

    // position reference dots
    g.font = 'bold 13px Consolas, monospace';
    for (const r of nav.references.list()) {
      if (!r.pos) continue;
      const col = r.accepted ? '#7dffb0' : '#ff6b6b';
      const x = X(r.pos.east), y = Y(r.pos.north);
      g.fillStyle = col; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill();
      g.fillText(REF_TAG[r.name], x + 5, y - 4);
    }

    // range note when the ship is off the plot
    const dist = Math.hypot(est.north - centre.north, est.east - centre.east);
    if (dist > range) { g.fillStyle = '#ffb74d'; g.font = 'bold 14px Consolas, monospace'; g.fillText(`Ship ${dist.toFixed(0)} m away: zoom out`, 8, size - 8); }
  }

  function readout() {
    const est = nav.estimate(), s = dp.state;
    const f1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
    const deg = (d) => Math.round(((d % 360) + 360) % 360).toString().padStart(3, '0');
    const dist = s.mode !== 'OFF' ? s.error.dist : 0;
    const zone = s.mode === 'OFF' ? '' : dist > alarm ? 'alarm' : dist > warn ? 'warn' : 'ok';
    container.querySelector('.pp-range').textContent = ` ${range} m `;
    container.querySelector('.pp-wv').textContent = ` ${warn.toFixed(1)} m `;
    container.querySelector('.pp-av').textContent = ` ${alarm.toFixed(1)} m `;
    container.querySelectorAll('[data-gain]').forEach((b) => b.classList.toggle('on', b.dataset.gain === dp.gains().name));
    readBody.innerHTML =
      `<tr><td>Position error</td><td class="${zone}">${s.mode === 'OFF' ? '—' : `${dist.toFixed(1)} m`}</td>`
      + `<td>Heading</td><td>${deg(est.headingDeg)}° ${s.mode === 'OFF' ? '' : `(${f1(s.error.headingDeg)}°)`}</td></tr>`
      + `<tr><td>Setpoint</td><td colspan="3">${f1(s.setpoint.north)} N ${f1(s.setpoint.east)} E · ${deg(s.setpoint.headingDeg)}°</td></tr>`
      + `<tr><td>Speed</td><td>${est.speedKn.toFixed(2)} kn</td><td>Estimate</td><td>±${est.sigmaPos.toFixed(2)} m</td></tr>`;
  }

  let t = 0;
  function update(dt, visible) {
    // the footprint keeps recording even when another page is shown
    fpTimer += dt;
    if (fpTimer >= C.footprintEvery) {
      fpTimer = 0;
      const e = nav.estimate();
      if (e.mode !== 'STARTING') footprint.push({ north: e.north, east: e.east });
      if (footprint.length > (C.footprintMinutes * 60) / C.footprintEvery) footprint.shift();
    }
    if (!visible) return;
    t += dt;
    if (t < 0.1) return;        // redraw 10 times a second
    t = 0;
    draw();
    readout();
  }

  return { update, clearFootprint: () => { footprint.length = 0; }, radii: () => ({ warn, alarm }) };
}
