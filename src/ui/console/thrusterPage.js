// =============================================================
// thrusterPage.js — DP console THRUSTERS page (Level 10).
// One dial per thruster, coloured by switchboard (bus A blue, bus B amber):
//   azimuth dial: solid needle = ACTUAL angle, dashed needle = COMMANDED angle,
//                 the arc round the rim = actual thrust %, thin tick = commanded %
//   tunnel gauge: bar left (port) or right (starboard) = actual thrust %, tick = commanded
// Total power % = each thruster's power share. Power grows faster than thrust
// (about thrust^1.5 for a propeller), so 50 % thrust needs only about 35 % power.
// MANUAL LEVERS mode shows a lever per thruster here: thrust %, and angle for the pods.
// =============================================================

import { CONFIG } from '../../config.js';

const BUS_COLOUR = { A: '#4fc3f7', B: '#ffb74d' };

export function createThrusterPage(container, { model }) {
  container.innerHTML = `
    <div class="tp-grid"></div>
    <div class="tp-power"></div>
    <div class="tp-levers" hidden>
      <div class="pp-head">MANUAL LEVERS</div>
      <div class="tp-lever-list"></div>
    </div>`;
  const grid = container.querySelector('.tp-grid');
  const power = container.querySelector('.tp-power');
  const leverBox = container.querySelector('.tp-levers');

  // One small canvas per thruster
  const dials = model.list.map((t) => {
    const cell = document.createElement('div');
    cell.className = 'tp-cell';
    cell.innerHTML = `<div class="tp-name" style="color:${BUS_COLOUR[t.bus]}">${t.label} <span>bus ${t.bus}</span></div><canvas></canvas><div class="tp-val"></div><div class="tp-st"></div>`;
    grid.appendChild(cell);
    return { t, canvas: cell.querySelector('canvas'), val: cell.querySelector('.tp-val'), st: cell.querySelector('.tp-st'), cell };
  });

  // Manual levers (values the main loop sends straight to the thrusters in MANUAL mode)
  const levers = {};
  for (const t of model.list) {
    const row = document.createElement('div');
    row.className = 'tp-lever';
    const isAz = t.type === 'azimuth';
    row.innerHTML = `<span class="tp-lname">${t.label}</span>
      <label>thrust <b>0 %</b><input type="range" min="${isAz ? 0 : -100}" max="100" value="0" data-k="thrust"></label>
      ${isAz ? '<label>angle <b>0°</b><input type="range" min="0" max="359" value="0" data-k="angle"></label>' : ''}`;
    container.querySelector('.tp-lever-list').appendChild(row);
    const lv = { thrust: 0, angle: 0 };
    row.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('keydown', (e) => e.stopPropagation());
      inp.addEventListener('input', () => {
        lv[inp.dataset.k] = Number(inp.value);
        inp.previousElementSibling.textContent = inp.dataset.k === 'thrust' ? `${inp.value} %` : `${inp.value}°`;
      });
    });
    levers[t.name] = lv;
  }

  function drawDial(d) {
    const { t, canvas } = d;
    const size = Math.max(90, Math.min(150, (grid.clientWidth / 2) - 16));
    const k = devicePixelRatio;
    if (canvas.width !== size * k) { canvas.width = canvas.height = size * k; canvas.style.width = canvas.style.height = `${size}px`; }
    const g = canvas.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, size, size);
    const c = size / 2, R = c - 8, col = BUS_COLOUR[t.bus];
    const pct = Math.abs(t.thrust) / t.maxThrust, cmdPct = Math.min(1, Math.abs(t.cmdThrust) / t.maxThrust);
    g.lineWidth = 1;

    if (t.type === 'azimuth') {
      g.strokeStyle = '#1d3a4c'; g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.stroke();
      for (let a = 0; a < 360; a += 30) {           // tick marks every 30 deg (0 = ahead, up)
        const r = (a * Math.PI) / 180;
        g.beginPath(); g.moveTo(c + Math.sin(r) * (R - 5), c - Math.cos(r) * (R - 5)); g.lineTo(c + Math.sin(r) * R, c - Math.cos(r) * R); g.stroke();
      }
      // forbidden zone (grey wedge)
      if (t.forbiddenCentre !== null) {
        const z = CONFIG.allocation.forbiddenZoneHalfDeg;
        const a0 = ((t.forbiddenCentre - z - 90) * Math.PI) / 180, a1 = ((t.forbiddenCentre + z - 90) * Math.PI) / 180;
        g.fillStyle = 'rgba(255, 82, 82, 0.15)'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, R, a0, a1); g.closePath(); g.fill();
      }
      // thrust arc round the rim (from 12 o'clock, clockwise)
      g.strokeStyle = col; g.lineWidth = 5;
      g.beginPath(); g.arc(c, c, R - 2, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2); g.stroke();
      // commanded thrust tick
      const ca = -Math.PI / 2 + cmdPct * Math.PI * 2;
      g.strokeStyle = '#fff'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(c + Math.cos(ca) * (R - 8), c + Math.sin(ca) * (R - 8)); g.lineTo(c + Math.cos(ca) * (R + 3), c + Math.sin(ca) * (R + 3)); g.stroke();
      // needles: commanded (dashed) and actual (solid) = direction of THRUST
      const needle = (deg, dashed, width, colour) => {
        const r = (deg * Math.PI) / 180;
        g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dashed ? [4, 3] : []);
        g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(r) * (R - 10), c - Math.cos(r) * (R - 10)); g.stroke();
        g.setLineDash([]);
      };
      needle(t.cmdAngle, true, 1.5, '#cfe9ff');
      needle(t.angle, false, 3, col);
      g.fillStyle = col; g.beginPath(); g.arc(c, c, 4, 0, Math.PI * 2); g.fill();
      d.val.innerHTML = `<b>${(pct * 100).toFixed(0)} %</b> · ${Math.round(t.angle).toString().padStart(3, '0')}° `
        + `<span>(cmd ${(cmdPct * 100).toFixed(0)} % · ${Math.round(t.cmdAngle).toString().padStart(3, '0')}°)</span>`;
    } else {
      // tunnel: horizontal gauge, centre = zero, left = port, right = starboard
      const y = c, half = R;
      g.strokeStyle = '#1d3a4c'; g.lineWidth = 1; g.strokeRect(c - half, y - 9, half * 2, 18);
      g.beginPath(); g.moveTo(c, y - 14); g.lineTo(c, y + 14); g.stroke();
      const sgn = Math.sign(t.thrust) || 1;
      g.fillStyle = col; g.fillRect(c, y - 8, sgn * pct * half, 16);
      const cx = c + Math.sign(t.cmdThrust || 1) * cmdPct * half;
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, y - 13); g.lineTo(cx, y + 13); g.stroke();
      g.fillStyle = '#7fa9c9'; g.font = '13px Consolas, monospace';
      g.fillText('PORT', c - half, y + 28); g.fillText('STBD', c + half - 26, y + 28);
      // little ship outline to show where the tunnel is
      g.strokeStyle = '#2e5468'; g.beginPath(); g.moveTo(c, y - 40); g.lineTo(c + 12, y - 22); g.lineTo(c - 12, y - 22); g.closePath(); g.stroke();
      d.val.innerHTML = `<b>${(pct * 100).toFixed(0)} %</b> ${t.thrust > 0.5 ? '▶ stbd' : t.thrust < -0.5 ? '◀ port' : ''} `
        + `<span>(cmd ${(Math.sign(t.cmdThrust) * cmdPct * 100).toFixed(0)} %)</span>`;
    }
    d.cell.classList.toggle('failed', !t.available);
    // Level 11: TRIPPED / NO POWER / LIMITED (power management cut it back)
    d.st.textContent = t.status === 'OK' ? '' : t.status === 'LIMITED' ? `POWER LIMITED ${(t.powerLimit * 100).toFixed(0)} %` : t.status;
    d.st.className = `tp-st ${t.status === 'LIMITED' ? 'warn' : 'alarm'}`;
  }

  let timer = 0;
  function update(dt, visible, operatorMode) {
    leverBox.hidden = operatorMode !== 'MANUAL';
    if (!visible) return;
    timer += dt;
    if (timer < 0.1) return;
    timer = 0;
    for (const d of dials) drawDial(d);
    // total power: sum of each thruster's power x (thrust share)^1.5
    const P = CONFIG.thrusterPowerKw;
    let used = 0, max = 0;
    for (const t of model.list) {
      max += P[t.name];
      used += P[t.name] * Math.pow(Math.abs(t.thrust) / t.maxThrust, 1.5);
    }
    const pc = (used / max) * 100;
    power.innerHTML = `TOTAL THRUSTER POWER <b class="${pc > 80 ? 'alarm' : pc > 60 ? 'warn' : 'ok'}">${pc.toFixed(0)} %</b> `
      + `<span>(${(used / 1000).toFixed(2)} of ${(max / 1000).toFixed(1)} MW)</span>`
      + `<div class="tp-pbar"><div style="width:${Math.min(100, pc).toFixed(1)}%"></div></div>`;
  }

  // Manual lever values: thrust in kN (signed for tunnels) and angle
  function leverCommands() {
    return model.list.map((t) => ({ t, thrust: (levers[t.name].thrust / 100) * t.maxThrust, angle: levers[t.name].angle }));
  }

  return { update, leverCommands };
}
