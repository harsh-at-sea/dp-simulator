// =============================================================
// sensorPanel.js — debug panel for the DP sensors (Level 8). Key S.
//   Top: TRUE position (from the physics) beside the ESTIMATE (Kalman),
//        and the difference: this is how good the DP's "eyes" are.
//   Then every sensor: its reading, its weight, its status
//        (green = used, red = rejected, grey = not available),
//        and a test-fault menu (ok / frozen / jump / drift / off).
//   Taut wire Lower / Raise buttons, and an MRU-correction switch.
// The panel is the only place where truth and estimate meet; the DP
// itself never sees the truth.
// =============================================================

import { CONFIG } from '../config.js';
import { angleDiff } from '../dp/geometry.js';

const FAULTS = ['ok', 'frozen', 'jump', 'drift', 'off', 'zero'];   // zero = wind sensor reads 0 kn (Level 11)

export function createSensorPanel(container, sensors, nav, tautWireControls) {
  container.innerHTML = `
    <div class="sp-title">TRUE vs ESTIMATE (instructor view: the DP itself never sees the TRUE column)</div>
    <table class="sp-truth"><tbody></tbody></table>
    <div class="sp-mode"></div>
    <div class="sp-head">Position references</div>
    <table class="sp-table sp-refs"><tbody></tbody></table>
    <div class="sp-buttons">
      <button data-tw="lower">Lower taut wire</button><button data-tw="raise">Raise taut wire</button>
    </div>
    <div class="sp-head">Gyros <span class="sp-vote" data-v="gyro"></span></div>
    <table class="sp-table sp-gyros"><tbody></tbody></table>
    <div class="sp-head">Wind <span class="sp-vote" data-v="wind"></span> · MRU <span class="sp-vote" data-v="mru"></span></div>
    <table class="sp-table sp-other"><tbody></tbody></table>
    <label class="sp-check"><input type="checkbox" data-k="mru"> Correct antennas for roll / pitch (MRU)</label>`;

  // Rows for every sensor
  const rowsFor = (tbody, names) => names.map((n) => {
    const s = sensors.byName[n];
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="sp-name">${s.label}</td><td class="sp-read"></td><td class="sp-w"></td><td class="sp-st"></td>
      <td><select>${FAULTS.map((f) => `<option>${f}</option>`).join('')}</select></td>`;
    const sel = tr.querySelector('select');
    sel.addEventListener('change', () => sensors.setFault(n, sel.value));
    sel.addEventListener('keydown', (e) => e.stopPropagation());
    tbody.appendChild(tr);
    return { n, tr, sel, read: tr.querySelector('.sp-read'), w: tr.querySelector('.sp-w'), st: tr.querySelector('.sp-st') };
  });
  const refRows = rowsFor(container.querySelector('.sp-refs tbody'), ['dgps1', 'dgps2', 'fanbeam', 'tautwire']);
  const gyroRows = rowsFor(container.querySelector('.sp-gyros tbody'), ['gyro1', 'gyro2', 'gyro3']);
  const otherRows = rowsFor(container.querySelector('.sp-other tbody'), ['anemo1', 'anemo2', 'mru1', 'mru2']);
  const truthBody = container.querySelector('.sp-truth tbody');
  const modeEl = container.querySelector('.sp-mode');

  container.querySelector('[data-tw="lower"]').addEventListener('click', () => tautWireControls.lower());
  container.querySelector('[data-tw="raise"]').addEventListener('click', () => tautWireControls.raise());
  const mruBox = container.querySelector('[data-k="mru"]');
  mruBox.checked = CONFIG.references.useMruCorrection;
  mruBox.addEventListener('change', () => { CONFIG.references.useMruCorrection = mruBox.checked; });

  const cls = (status) => (status === 'OK' ? 'ok' : ['NO DATA', 'STOWED', 'WAITING'].includes(status) ? 'off' : 'bad');
  const f1 = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
  const f2 = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2);

  let timer = 0;
  // truth = the physics state (only for this comparison)
  function update(truth) {
    if (container.hidden) return;
    const now = performance.now();
    if (now - timer < 200) return;
    timer = now;

    const est = nav.estimate();
    const dN = est.north - truth.north, dE = est.east - truth.east;
    truthBody.innerHTML =
      `<tr><th></th><th>TRUE</th><th>ESTIMATE</th><th>ERROR</th></tr>` +
      `<tr><td>North m</td><td>${f2(truth.north)}</td><td>${f2(est.north)}</td><td>${f2(dN)}</td></tr>` +
      `<tr><td>East m</td><td>${f2(truth.east)}</td><td>${f2(est.east)}</td><td>${f2(dE)}</td></tr>` +
      `<tr><td>Heading °</td><td>${truth.headingDeg.toFixed(2)}</td><td>${est.headingDeg.toFixed(2)}</td><td>${f2(angleDiff(est.headingDeg, truth.headingDeg))}</td></tr>` +
      `<tr><td>Speed kn</td><td>${(Math.hypot(truth.u, truth.v) / 0.5144).toFixed(2)}</td><td>${est.speedKn.toFixed(2)}</td><td></td></tr>`;
    const lost = est.mode === 'POSITION LOST', dr = est.mode === 'DEAD RECKONING';
    modeEl.className = 'sp-mode ' + (lost ? 'bad' : dr ? 'warn' : 'ok');
    modeEl.textContent = `${est.mode}${dr ? ` ${est.drSeconds.toFixed(0)} s / ${CONFIG.estimator.deadReckoningSeconds} s` : ''} · `
      + `trust ±${est.sigmaPos.toFixed(2)} m, ±${est.sigmaHeadingDeg.toFixed(2)}° · refs ${est.refsUsed}`;

    // Keep the fault menus in step (a fault may also be set from the console)
    for (const r of [...refRows, ...gyroRows, ...otherRows]) {
      if (document.activeElement !== r.sel) r.sel.value = sensors.byName[r.n].fault;
    }

    // Position references
    for (const r of refRows) {
      const ref = nav.references.refs[r.n], s = sensors.byName[r.n];
      const st = ref.status;
      r.tr.className = cls(st);
      r.read.textContent = ref.pos && s.reading ? `${f1(ref.pos.north)} N ${f1(ref.pos.east)} E` : '—';
      r.w.textContent = ref.accepted ? `${(ref.weight * 100).toFixed(0)} %` : '';
      r.st.textContent = st;
    }
    // Gyros, wind, MRU
    const vs = nav.voting.out.sensorStatus;
    const show = (rows, fmt) => rows.forEach((r) => {
      const s = sensors.byName[r.n], st = vs[r.n] || 'NO DATA';
      r.tr.className = cls(st);
      r.read.textContent = s.reading ? fmt(s.reading) : '—';
      r.st.textContent = st;
    });
    show(gyroRows, (x) => `${x.headingDeg.toFixed(2)}°`);
    show(otherRows, (x) => ('speedKn' in x ? `${x.speedKn.toFixed(1)} kn ${x.fromDeg.toFixed(0)}°` : `R ${f1(x.rollDeg)}° P ${f1(x.pitchDeg)}°`));
    const v = nav.voting.out;
    container.querySelector('[data-v="gyro"]').textContent = v.heading.value === null ? 'NO HEADING' : `${v.heading.value.toFixed(2)}° (${v.heading.status})`;
    container.querySelector('[data-v="wind"]').textContent = `${v.wind.speedKn.toFixed(1)} kn ${v.wind.fromDeg.toFixed(0)}° (${v.wind.status})`;
    container.querySelector('[data-v="mru"]').textContent = `${v.mru.status}`;
  }

  container.hidden = !CONFIG.sensorPanelVisible;
  return { update, toggle: () => { container.hidden = !container.hidden; } };
}
