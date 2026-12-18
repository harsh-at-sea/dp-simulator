// =============================================================
// thrusterPanel.js — debug panel to drive the thrusters by hand (Level 4).
// One row per thruster: an rpm slider, and an angle slider for the
// azimuths showing the commanded and the actual pod angle.
// Key P shows / hides it. From Level 6 the DP system sends the same
// commands through setThrusterVisual; this panel is only for testing.
// =============================================================

import { CONFIG } from '../config.js';

export function createThrusterPanel(container, thrusters) {
  container.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'tp-title';
  title.textContent = 'THRUSTERS (test panel, key P)';
  container.appendChild(title);

  const rows = [];
  for (const name of thrusters.names) {
    const cfg = CONFIG.thrusters[name];
    const isAz = name.startsWith('sternAzimuth');
    const row = document.createElement('div');
    row.className = 'tp-row';
    row.innerHTML = `
      <div class="tp-name">${cfg.label}</div>
      <label>rpm <span class="tp-val" data-v="rpm">0 %</span>
        <input type="range" data-k="rpm" min="${isAz ? 0 : -100}" max="100" step="1" value="0"></label>
      ${isAz ? `<label>angle <span class="tp-val" data-v="ang">0° / 0°</span><span class="tp-hint">cmd / actual</span>
        <input type="range" data-k="ang" min="0" max="359" step="1" value="0"></label>` : '<div class="tp-note">+ = bow to stbd, − = bow to port</div>'}`;
    container.appendChild(row);

    const rpm = row.querySelector('[data-k="rpm"]');
    const ang = row.querySelector('[data-k="ang"]');
    // Sliders must not trigger the camera / label keys while you use the arrow keys on them
    for (const el of [rpm, ang]) if (el) el.addEventListener('keydown', (e) => e.stopPropagation());
    rpm.addEventListener('input', () => thrusters.setThrusterVisual(name, { rpmPercent: Number(rpm.value) }));
    if (ang) ang.addEventListener('input', () => thrusters.setThrusterVisual(name, { angleDeg: Number(ang.value) }));
    rows.push({ name, rpm, ang, rpmText: row.querySelector('[data-v="rpm"]'), angText: row.querySelector('[data-v="ang"]') });
  }

  const stop = document.createElement('button');
  stop.textContent = 'All stop';
  stop.addEventListener('click', () => {
    for (const r of rows) { r.rpm.value = 0; thrusters.setThrusterVisual(r.name, { rpmPercent: 0 }); }
  });
  container.appendChild(stop);

  container.hidden = !CONFIG.thrusterPanelVisible;

  // Refresh the numbers (actual pod angle lags the slider because of the slew rate)
  function update() {
    if (container.hidden) return;
    for (const r of rows) {
      const s = thrusters.getThrusterVisual(r.name);
      // Keep the sliders in step when commands come from elsewhere (console now, DP from Level 6)
      if (document.activeElement !== r.rpm) r.rpm.value = s.rpmPercent;
      if (r.ang && document.activeElement !== r.ang) r.ang.value = Math.round(s.targetAngleDeg);
      r.rpmText.textContent = `${Math.round(s.rpmPercent)} %`;
      if (r.angText) r.angText.textContent = `${Math.round(s.targetAngleDeg)}° / ${Math.round(s.angleDeg)}°`;
    }
  }

  return { update, toggle: () => { container.hidden = !container.hidden; } };
}
