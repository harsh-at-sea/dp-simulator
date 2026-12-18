// =============================================================
// thrusterBars.js — one bar per thruster showing its load (Level 6).
//   bar length  = ACTUAL thrust as % of its maximum
//   thin marker = COMMANDED thrust (the bar grows towards it at 20 %/s)
//   angle       = azimuth actual / commanded angle (deg, direction of thrust)
//   tunnels     = arrow showing which way they push (▶ stbd, ◀ port)
// Below: the demand (X, Y, N) and how much of it allocation achieved.
// Key P shows / hides it.
// =============================================================

import { CONFIG } from '../config.js';

export function createThrusterBars(container, model, allocator) {
  container.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'tb-title';
  title.textContent = 'THRUSTERS (key P)';
  container.appendChild(title);

  const rows = model.list.map((t) => {
    const row = document.createElement('div');
    row.className = 'tb-row';
    row.innerHTML = `
      <div class="tb-head"><span class="tb-name">${t.label}</span><span class="tb-bus">bus ${t.bus}</span><span class="tb-val"></span></div>
      <div class="tb-bar"><div class="tb-fill"></div><div class="tb-cmd"></div></div>
      <div class="tb-sub"></div>`;
    container.appendChild(row);
    return {
      t, row,
      val: row.querySelector('.tb-val'), fill: row.querySelector('.tb-fill'),
      cmd: row.querySelector('.tb-cmd'), sub: row.querySelector('.tb-sub'),
    };
  });

  const alloc = document.createElement('div');
  alloc.className = 'tb-alloc';
  container.appendChild(alloc);

  container.hidden = !CONFIG.thrusterBarsVisible;

  let timer = 0;
  function update() {
    if (container.hidden) return;
    const now = performance.now();
    if (now - timer < 100) return;               // 10 times a second is plenty
    timer = now;

    for (const r of rows) {
      const t = r.t;
      const pct = (Math.abs(t.thrust) / t.maxThrust) * 100;
      const cmdPct = (Math.abs(t.cmdThrust) / t.maxThrust) * 100;
      r.fill.style.width = `${pct.toFixed(1)}%`;
      r.fill.classList.toggle('high', pct > 90);
      r.cmd.style.left = `${Math.min(100, cmdPct).toFixed(1)}%`;
      r.val.textContent = `${pct.toFixed(0)} %`;
      r.row.classList.toggle('failed', !t.available);
      if (!t.available) r.sub.textContent = 'NOT AVAILABLE';
      else if (t.type === 'tunnel') {
        r.sub.textContent = Math.abs(t.thrust) < 0.5 ? '—' : `${t.thrust > 0 ? '▶ to stbd' : '◀ to port'}  ${Math.abs(t.thrust).toFixed(0)} kN`;
      } else {
        r.sub.textContent = `${Math.round(t.angle).toString().padStart(3, '0')}° (cmd ${Math.round(t.cmdAngle).toString().padStart(3, '0')}°)  ${t.thrust.toFixed(0)} kN`;
      }
    }

    const a = allocator.result();
    const d = a.demand, p = a.percent;
    alloc.innerHTML =
      `<div>Demand X ${d.X.toFixed(0)} kN  Y ${d.Y.toFixed(0)} kN  N ${d.N.toFixed(0)} kN·m</div>` +
      `<div class="${Math.min(p.X, p.Y, p.N) < 99 ? 'short' : ''}">Achieved ${p.X.toFixed(0)} / ${p.Y.toFixed(0)} / ${p.N.toFixed(0)} %</div>`;
  }

  return { update, toggle: () => { container.hidden = !container.hidden; } };
}
