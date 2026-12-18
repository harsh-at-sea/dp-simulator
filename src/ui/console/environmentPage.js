// =============================================================
// environmentPage.js — DP console ENVIRONMENT page (Level 10).
//   WIND     sensors 1 and 2 measure the RELATIVE wind (what blows past the
//            moving ship). TRUE wind = relative wind + the ship's own speed,
//            worked out from the voted wind and the Kalman velocity.
//   CURRENT  the DP cannot measure current. It ESTIMATES it from the controller's
//            integral term: the steady push the DP has learned it needs (apart from
//            the wind, which feed-forward already covers) must be balancing current
//            (and the slow wave drift, which it cannot tell apart). Turning that
//            force back through the hull's water resistance gives a speed.
//   WAVES    not measured by a DP system: shown as the operator's entry (weather panel).
// =============================================================

import { CONFIG } from '../../config.js';

const DEG = Math.PI / 180;
const wrap = (d) => ((d % 360) + 360) % 360;
const deg3 = (d) => Math.round(wrap(d)).toString().padStart(3, '0');

// Speed (m/s) that gives force F (N) through resistance lin * v + quad * v^2
function speedFromForce(F, lin, quad) {
  return quad > 0 ? (-lin + Math.sqrt(lin * lin + 4 * quad * Math.abs(F))) / (2 * quad) : Math.abs(F) / lin;
}

export function createEnvironmentPage(container, { nav, dp, sensors, env }) {
  container.innerHTML = `
    <canvas class="ep-rose"></canvas>
    <div class="ep-legend"><span class="ep-w">■ true wind (from)</span><span class="ep-c">■ current (sets to)</span><span class="ep-s">— ship heading</span></div>
    <table class="ep-table"><tbody></tbody></table>
    <div class="ep-note">The DP measures wind only. Current is estimated from what the DP has to push
      (integral term) and includes slow wave drift. Wave height is the operator's entry.</div>`;
  const canvas = container.querySelector('canvas'), body = container.querySelector('tbody');

  // Work out true wind and the current estimate (DP-side data only)
  function compute() {
    const est = nav.estimate(), w = nav.wind();
    // relative wind: air moving past the ship, coming FROM w.fromDeg off the bow
    const V = w.speedKn * 0.5144, g = w.fromDeg * DEG;
    const airU = -V * Math.cos(g) + est.u, airV = -V * Math.sin(g) + est.v;    // true air velocity, ship axes
    const h = est.headingDeg * DEG;
    const aN = airU * Math.cos(h) - airV * Math.sin(h), aE = airU * Math.sin(h) + airV * Math.cos(h);
    const trueKn = Math.hypot(aN, aE) / 0.5144;
    const trueFrom = wrap(Math.atan2(-aE, -aN) / DEG);

    // current: the weather force = minus what the integral pushes. Ship axes -> North / East.
    const I = dp.state.integral, P = CONFIG.physics;
    const fx = -I.X * 1000, fy = -I.Y * 1000;                                   // N
    const su = Math.sign(fx) * speedFromForce(fx, P.surgeLinear, P.surgeQuadratic);
    const sv = Math.sign(fy) * speedFromForce(fy, P.swayLinear, P.swayQuadratic);
    const cN = su * Math.cos(h) - sv * Math.sin(h), cE = su * Math.sin(h) + sv * Math.cos(h);
    const curKn = Math.hypot(cN, cE) / 0.5144;
    const curTo = wrap(Math.atan2(cE, cN) / DEG);
    return { est, w, trueKn, trueFrom, curKn, curTo, curForce: Math.hypot(fx, fy) / 1000, ff: dp.state.parts.FF };
  }

  function drawRose(d) {
    const size = Math.max(150, Math.min(container.clientWidth - 2, 240));
    const k = devicePixelRatio;
    if (canvas.width !== size * k) { canvas.width = canvas.height = size * k; canvas.style.width = canvas.style.height = `${size}px`; }
    const g = canvas.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = '#050c12'; g.fillRect(0, 0, size, size);
    const c = size / 2, R = c - 16;
    g.strokeStyle = '#1d3a4c'; g.lineWidth = 1;
    g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#4d7890'; g.font = '10px Consolas, monospace';
    for (const [t, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) {
      g.fillText(t, c + Math.sin(a * DEG) * (R + 9) - 3, c - Math.cos(a * DEG) * (R + 9) + 4);
    }
    const arrow = (bearing, len, col, inward) => {   // inward = arrow points to the centre (wind FROM)
      const r = bearing * DEG, ux = Math.sin(r), uy = -Math.cos(r);
      const x0 = inward ? c + ux * R : c, y0 = inward ? c + uy * R : c;
      const x1 = inward ? c + ux * (R - len) : c + ux * len, y1 = inward ? c + uy * (R - len) : c + uy * len;
      g.strokeStyle = g.fillStyle = col; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = dx / L, ny = dy / L;
      g.beginPath(); g.moveTo(x1 + nx * 6, y1 + ny * 6); g.lineTo(x1 - ny * 5, y1 + nx * 5); g.lineTo(x1 + ny * 5, y1 - nx * 5); g.closePath(); g.fill();
    };
    // ship heading
    const hr = d.est.headingDeg * DEG;
    g.strokeStyle = '#e6f5ff'; g.lineWidth = 1.5; g.setLineDash([4, 3]);
    g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(hr) * R * 0.6, c - Math.cos(hr) * R * 0.6); g.stroke(); g.setLineDash([]);
    if (d.trueKn > 0.3) arrow(d.trueFrom, Math.min(R * 0.9, 12 + d.trueKn * 1.2), '#e6f5ff', true);
    if (d.curKn > 0.05) arrow(d.curTo, Math.min(R * 0.9, 12 + d.curKn * 30), '#5cf2a0', false);
  }

  let timer = 0;
  function update(dt, visible) {
    if (!visible) return;
    timer += dt;
    if (timer < 0.25) return;
    timer = 0;
    const d = compute();
    drawRose(d);
    const sw = (n) => { const s = sensors.byName[n]; const st = nav.voting.out.sensorStatus[n] || 'NO DATA';
      return s.reading ? `${s.reading.speedKn.toFixed(1)} kn from ${deg3(s.reading.fromDeg)}° rel. <span class="${st === 'OK' ? 'ok' : 'alarm'}">${st}</span>` : `<span class="alarm">${st}</span>`; };
    const ws = env.settings;
    body.innerHTML =
      `<tr><th colspan="2">WIND</th></tr>`
      + `<tr><td>True wind</td><td><b>${d.trueKn.toFixed(1)} kn from ${deg3(d.trueFrom)}°</b></td></tr>`
      + `<tr><td>Relative (voted)</td><td>${d.w.speedKn.toFixed(1)} kn from ${deg3(d.w.fromDeg)}° off the bow · ${d.w.status}</td></tr>`
      + `<tr><td>Wind sensor 1</td><td>${sw('anemo1')}</td></tr>`
      + `<tr><td>Wind sensor 2</td><td>${sw('anemo2')}</td></tr>`
      + `<tr><td>Wind force (FF)</td><td>${Math.hypot(d.ff.X, d.ff.Y).toFixed(0)} kN answered by feed-forward</td></tr>`
      + `<tr><th colspan="2">CURRENT (estimated)</th></tr>`
      + (dp.state.mode === 'POSITION'
        ? `<tr><td>Current</td><td><b>${d.curKn.toFixed(2)} kn setting to ${deg3(d.curTo)}°</b></td></tr>`
          + `<tr><td>Force on hull</td><td>${d.curForce.toFixed(0)} kN (current + wave drift)</td></tr>`
        : '<tr><td colspan="2" class="dim">Available in AUTO POSITION only (needs the integral term)</td></tr>')
      + `<tr><th colspan="2">WAVES (operator entry)</th></tr>`
      + `<tr><td>Height Hs</td><td>${ws.waveHs.toFixed(1)} m from ${deg3(ws.waveFromDeg)}°</td></tr>`;
  }

  return { update };
}
