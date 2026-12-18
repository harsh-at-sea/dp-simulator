// =============================================================
// dpPanel.js — DP control panel (Level 9). Key D shows / hides it.
//   Mode:     DP OFF · AUTO HEADING · AUTO POSITION
//   Gains:    Relaxed · Normal · Tight
//   Setpoint: move 10 m N / S / E / W, turn 10 deg, Head into weather,
//             or click on the water (AUTO POSITION) to place it there
//   Readout:  position / heading error, demand to allocation, P / I / D / wind parts
//   Test:     5-minute Rough-weather test, prints the largest errors
// Level 10 turns this into the proper operator console with a joystick.
// =============================================================

import { CONFIG } from '../config.js';

export function createDpPanel(container, dp, nav, allocator, runTest) {
  const C = CONFIG.dpController;
  container.innerHTML = `
    <div class="dp-title">DP CONTROL (key D)</div>
    <div class="dp-row dp-modes">
      <button data-mode="OFF">DP OFF</button><button data-mode="HEADING">AUTO HDG</button><button data-mode="POSITION">AUTO POS</button>
    </div>
    <div class="dp-row dp-gains">${Object.keys(C.gainSets).map((g) => `<button data-gain="${g}">${g}</button>`).join('')}</div>
    <div class="dp-sp"></div>
    <div class="dp-row dp-move">
      <button data-move="N">▲ N</button><button data-move="S">▼ S</button><button data-move="W">◀ W</button><button data-move="E">▶ E</button>
      <button data-turn="-1">⟲ ${C.stepDeg}°</button><button data-turn="1">⟳ ${C.stepDeg}°</button>
    </div>
    <div class="dp-row"><button data-k="weather" class="dp-wide">Head into weather</button></div>
    <div class="dp-read"></div>
    <div class="dp-row"><button data-k="test" class="dp-wide">Run 5-min Rough test</button></div>
    <div class="dp-test"></div>
    <div class="dp-hint">AUTO POS: click on the water to place the setpoint</div>`;

  const est = () => nav.estimate();
  container.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => dp.setMode(b.dataset.mode, est())));
  container.querySelectorAll('[data-gain]').forEach((b) => b.addEventListener('click', () => dp.setGains(b.dataset.gain)));
  const step = C.stepMetres;
  const moves = { N: [step, 0], S: [-step, 0], E: [0, step], W: [0, -step] };
  container.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => dp.moveSetpoint(...moves[b.dataset.move])));
  container.querySelectorAll('[data-turn]').forEach((b) => b.addEventListener('click', () => dp.turnSetpoint(Number(b.dataset.turn) * C.stepDeg)));
  const testOut = container.querySelector('.dp-test');
  container.querySelector('[data-k="weather"]').addEventListener('click', () => {
    const h = dp.headIntoWeather();
    testOut.textContent = h === null ? 'Head into weather: not enough weather force yet (DP must be on for a while).'
      : `Heading setpoint ${h.toFixed(0)}°. Press again in about a minute to fine-tune.`;
  });
  container.querySelector('[data-k="test"]').addEventListener('click', () => {
    testOut.textContent = 'Running 5 minutes of Rough weather...';
    setTimeout(() => { testOut.innerHTML = runTest(); }, 30);   // let the text appear first
  });
  container.querySelectorAll('button').forEach((b) => b.addEventListener('keydown', (e) => e.stopPropagation()));

  const sp = container.querySelector('.dp-sp'), rd = container.querySelector('.dp-read');
  const f0 = (x) => x.toFixed(0), f1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
  const deg = (d) => Math.round(d).toString().padStart(3, '0');
  let timer = 0;
  function update() {
    if (container.hidden) return;
    const now = performance.now();
    if (now - timer < 150) return;
    timer = now;
    const s = dp.state, g = dp.gains().name;
    container.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === s.mode));
    container.querySelectorAll('[data-gain]').forEach((b) => b.classList.toggle('on', b.dataset.gain === g));
    sp.innerHTML = `Setpoint <b>${f1(s.setpoint.north)} N ${f1(s.setpoint.east)} E · ${deg(s.setpoint.headingDeg)}°</b>`
      + (s.mode !== 'OFF' ? `<br>Moving to ${f1(s.target.north)} N ${f1(s.target.east)} E · ${deg(s.target.headingDeg)}°` : '');
    if (s.mode === 'OFF') { rd.innerHTML = '<span class="dp-off">DP is off: arrows / Q / E drive the thrusters by hand</span>'; return; }
    const p = s.parts, a = allocator.result().percent, e = est();
    const short = Math.min(a.X, a.Y, a.N) < 98;
    rd.innerHTML =
      `Error <b>${s.error.dist.toFixed(1)} m</b> (ahead ${f1(s.error.ahead)}, stbd ${f1(s.error.stbd)}) · heading <b>${f1(s.error.headingDeg)}°</b><br>`
      + `Demand X ${f0(s.demand.X)} Y ${f0(s.demand.Y)} kN · N ${f0(s.demand.N)} kN·m `
      + `<span class="${short ? 'dp-warn' : ''}">(${short ? 'LIMIT ' : ''}${f0(Math.min(a.X, a.Y, a.N))} %)</span><br>`
      + `<span class="dp-parts">P ${f0(p.P.X)}/${f0(p.P.Y)} · I ${f0(p.I.X)}/${f0(p.I.Y)} · D ${f0(p.D.X)}/${f0(p.D.Y)} · wind ${f0(p.FF.X)}/${f0(p.FF.Y)} kN</span>`
      + (s.mode === 'HEADING' ? '<br><span class="dp-off">AUTO HDG: arrows still push ahead / sideways</span>' : '')
      + (e.mode !== 'REFERENCES' ? `<br><span class="dp-warn">${e.mode}</span>` : '');
  }

  container.hidden = !CONFIG.dpPanelVisible;
  return { update, toggle: () => { container.hidden = !container.hidden; } };
}
