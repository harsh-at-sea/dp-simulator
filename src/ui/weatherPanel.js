// =============================================================
// weatherPanel.js — sliders and presets for the weather (Level 7).
// Shown inside the Weather pop-up (weatherPopup.js). Directions: wind and waves FROM, current TOWARDS.
// =============================================================

import { CONFIG } from '../config.js';

const SLIDERS = [
  { key: 'windKn',       label: 'Wind speed',       min: 0, max: 60,  step: 1,   unit: ' kn' },
  { key: 'windFromDeg',  label: 'Wind from',        min: 0, max: 359, step: 1,   unit: '°' },
  { key: 'currentKn',    label: 'Current speed',    min: 0, max: 3,   step: 0.1, unit: ' kn' },
  { key: 'currentToDeg', label: 'Current sets to',  min: 0, max: 359, step: 1,   unit: '°' },
  { key: 'waveHs',       label: 'Wave height Hs',   min: 0, max: 8,   step: 0.1, unit: ' m' },
  { key: 'waveFromDeg',  label: 'Waves from',       min: 0, max: 359, step: 1,   unit: '°' },
];

export function createWeatherPanel(container, env) {
  container.innerHTML = '<div class="wp-title">WEATHER</div>';

  // Preset buttons
  const presets = document.createElement('div');
  presets.className = 'wp-presets';
  for (const name of Object.keys(CONFIG.weather.presets)) {
    const b = document.createElement('button');
    b.textContent = name;
    b.addEventListener('click', () => { env.applyPreset(name); refresh(); });
    presets.appendChild(b);
  }
  container.appendChild(presets);

  // Sliders
  const inputs = {};
  for (const sl of SLIDERS) {
    const row = document.createElement('label');
    row.className = 'wp-row';
    row.innerHTML = `${sl.label} <span class="wp-val"></span>
      <input type="range" min="${sl.min}" max="${sl.max}" step="${sl.step}">`;
    const input = row.querySelector('input');
    input.addEventListener('keydown', (e) => e.stopPropagation());   // arrow keys move the slider, not the ship
    input.addEventListener('input', () => { env.set({ [sl.key]: Number(input.value) }); refresh(); });
    inputs[sl.key] = { input, val: row.querySelector('.wp-val'), sl };
    container.appendChild(row);
  }

  // Gusts on / off
  const gustRow = document.createElement('label');
  gustRow.className = 'wp-row wp-check';
  gustRow.innerHTML = '<input type="checkbox"> Gusts (up to +30 %, 5-20 s)';
  const gust = gustRow.querySelector('input');
  gust.addEventListener('change', () => env.set({ gusts: gust.checked }));
  container.appendChild(gustRow);

  function refresh() {
    const s = env.settings;
    for (const { input, val, sl } of Object.values(inputs)) {
      if (document.activeElement !== input) input.value = s[sl.key];   // don't fight a slider being dragged
      val.textContent = `${Number(s[sl.key]).toFixed(sl.step < 1 ? 1 : 0)}${sl.unit}`;
    }
    gust.checked = s.gusts;
  }
  refresh();

  // Called every frame: keep the sliders in step if the weather was changed elsewhere (console, demo mode)
  let timer = 0;
  function update() {
    if (container.hidden) return;
    const now = performance.now();
    if (now - timer < 250) return;
    timer = now;
    refresh();
  }

  return { toggle: () => { container.hidden = !container.hidden; }, refresh, update };
}
