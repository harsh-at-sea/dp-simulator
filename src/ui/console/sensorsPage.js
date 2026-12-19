// =============================================================
// sensorsPage.js — DP console SENSORS page (Level 10).
//   Position references: status, weight %, distance from the estimate, and an
//     ENABLE / DISABLE button (a DPO takes a reference out when it is being
//     serviced, or when it is suspect).
//   Taut wire: Lower / Raise.
//   Heading, wind and motion sensors: reading and voting status.
// Green = in use, red = rejected / failed, grey = not available.
// =============================================================

import { CONFIG } from '../../config.js';

export function createSensorsPage(container, { nav, sensors, tautWire }) {
  container.innerHTML = `
    <div class="pp-head">POSITION REFERENCES</div>
    <table class="sp2-table sp2-refs"><thead><tr><th>Reference</th><th>Status</th><th>Weight</th><th>Δ est.</th><th></th></tr></thead><tbody></tbody></table>
    <div class="pp-row"><button data-tw="lower">Lower taut wire</button><button data-tw="raise">Raise taut wire</button></div>
    <div class="sp2-est"></div>
    <div class="pp-head">HEADING · WIND · MOTION</div>
    <table class="sp2-table sp2-others"><tbody></tbody></table>
    <label class="sp2-check"><input type="checkbox"> MRU correction of antenna positions</label>
    <details class="sp2-instructor"><summary>Instructor: true vs estimate, sensor fault menus</summary><div class="sp2-instr-slot"></div></details>`;

  const refBody = container.querySelector('.sp2-refs tbody');
  const rows = {};
  for (const r of nav.references.list()) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="sp2-name">${r.label}</td><td class="sp2-st"></td><td class="sp2-w"></td><td class="sp2-d"></td><td><button class="sp2-btn"></button></td>`;
    refBody.appendChild(tr);
    const btn = tr.querySelector('button');
    btn.addEventListener('click', () => {
      const ref = nav.references.refs[r.name];
      nav.references.setEnabled(r.name, !ref.enabled);
    });
    rows[r.name] = { tr, st: tr.querySelector('.sp2-st'), w: tr.querySelector('.sp2-w'), d: tr.querySelector('.sp2-d'), btn };
  }
  container.querySelector('[data-tw="lower"]').addEventListener('click', () => tautWire.lower());
  container.querySelector('[data-tw="raise"]').addEventListener('click', () => tautWire.raise());
  const mru = container.querySelector('.sp2-check input');
  mru.checked = CONFIG.references.useMruCorrection;
  mru.addEventListener('change', () => { CONFIG.references.useMruCorrection = mru.checked; });

  const cls = (st) => (st === 'OK' ? 'ok' : ['NO DATA', 'STOWED', 'WAITING', 'DISABLED'].includes(st) ? 'dim' : 'alarm');

  let timer = 0;
  function update(dt, visible) {
    if (!visible) return;
    timer += dt;
    if (timer < 0.2) return;
    timer = 0;
    const est = nav.estimate();
    for (const r of nav.references.list()) {
      const row = rows[r.name];
      let st = r.status;
      if (r.name === 'tautwire' && st === 'STOWED') {
        const s = tautWire.status();
        st = s.lowering ? 'LOWERING' : s.raising ? 'RAISING' : 'STOWED';
      }
      row.st.textContent = st;
      row.st.className = 'sp2-st ' + cls(r.status);
      row.w.textContent = r.accepted ? `${(r.weight * 100).toFixed(0)} %` : '—';
      row.d.textContent = r.pos && est.mode !== 'STARTING' ? `${Math.hypot(r.pos.north - est.north, r.pos.east - est.east).toFixed(1)} m` : '—';
      row.btn.textContent = r.enabled ? 'Disable' : 'Enable';
      row.btn.classList.toggle('on', !r.enabled);
    }
    container.querySelector('.sp2-est').innerHTML =
      `Estimator: <b class="${est.mode === 'REFERENCES' ? 'ok' : est.mode === 'POSITION LOST' ? 'alarm' : 'warn'}">${est.mode}</b>`
      + ` · ${est.refsUsed} reference(s) · ±${est.sigmaPos.toFixed(2)} m`;

    const v = nav.voting.out;
    const line = (name, text) => { const st = v.sensorStatus[name] || 'NO DATA'; return `<tr><td>${sensors.byName[name].label}</td><td>${text}</td><td class="${cls(st)}">${st}</td></tr>`; };
    const rd = (n) => sensors.byName[n].reading;
    const deg = (x) => `${x.toFixed(2)}°`;
    container.querySelector('.sp2-others tbody').innerHTML =
      ['gyro1', 'gyro2', 'gyro3'].map((n) => line(n, rd(n) ? deg(rd(n).headingDeg) : '—')).join('')
      + `<tr class="sp2-vote"><td>Heading used</td><td>${v.heading.value === null ? '—' : deg(v.heading.value)}</td><td>${v.heading.status}</td></tr>`
      + ['anemo1', 'anemo2'].map((n) => line(n, rd(n) ? `${rd(n).speedKn.toFixed(1)} kn ${Math.round(rd(n).fromDeg)}°` : '—')).join('')
      + ['mru1', 'mru2'].map((n) => line(n, rd(n) ? `R ${rd(n).rollDeg.toFixed(1)}° P ${rd(n).pitchDeg.toFixed(1)}°` : '—')).join('');
  }

  return { update };
}
