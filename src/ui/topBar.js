// =============================================================
// topBar.js — the bar across the top of the screen (screen redesign).
//   [ VISITOR | OPERATOR ]  Views: [..][..][..]   [▶ Demo] [Weather] [⚙] [Labels] [Cargo] [? Help]
// Visitor mode shows 4 simple views; Operator mode shows all 9, plus
// Labels and Cargo. Everything here works with the mouse alone.
// =============================================================

import { CONFIG } from '../config.js';
import { VIEW_NAMES } from '../scene/cameras.js';

// Button names: plain ones for visitors, short ones for the 9 operator views (the full name shows on hover)
const VISITOR_NAMES = ['Overview', 'Bridge', 'Top-down', 'Stern quarter', 'Platform', 'Underwater', 'Aft DP', 'Thrusters', 'Bow thrusters', 'DP screens'];
const OPERATOR_NAMES = ['Orbit', 'Bridge', 'Top', 'Quarter', 'Platform', 'Under', 'Aft DP', 'Stern thr.', 'Bow thr.', 'DP screens'];

export function createTopBar(root, { cams, onMode, weather, help, labels, toggleCargo, settings, demo }) {
  root.innerHTML = `
    <div class="tb-modes"><button data-m="VISITOR">VISITOR</button><button data-m="OPERATOR">OPERATOR</button></div>
    <div class="tb-views"><span class="tb-label">View</span>${VIEW_NAMES.map((n, i) => `<button data-v="${i}" title="${n}"></button>`).join('')}</div>
    <div class="tb-right">
      <button data-k="demo" class="tb-demo">▶ Demo</button>
      <button data-k="weather">Weather ▾</button>
      <button data-k="settings" title="Settings: quality, time of day, effects">⚙<span class="tb-txt"> Settings</span></button>
      <button data-k="labels" class="tb-op">Labels</button>
      <button data-k="cargo" class="tb-op">Cargo</button>
      <button data-k="help" title="Help: every control">?<span class="tb-txt"> Help</span></button>
    </div>`;

  let mode = CONFIG.ui.startMode;
  root.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => onMode(b.dataset.m)));
  root.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => cams.setView(Number(b.dataset.v))));
  root.querySelector('[data-k="weather"]').addEventListener('click', () => weather.toggle());
  root.querySelector('[data-k="labels"]').addEventListener('click', () => labels.toggle());
  root.querySelector('[data-k="cargo"]').addEventListener('click', () => toggleCargo());
  root.querySelector('[data-k="help"]').addEventListener('click', () => help.toggle());
  root.querySelector('[data-k="settings"]').addEventListener('click', () => settings.toggle());
  root.querySelector('[data-k="demo"]').addEventListener('click', () => demo.start());

  // Which views are offered in this mode
  const views = () => (mode === 'VISITOR' ? CONFIG.ui.visitorViews : VIEW_NAMES.map((_, i) => i));

  function setMode(m) {
    mode = m;
    const allowed = views();
    const names = m === 'VISITOR' ? VISITOR_NAMES : OPERATOR_NAMES;
    root.querySelectorAll('[data-v]').forEach((b) => {
      b.hidden = !allowed.includes(Number(b.dataset.v));
      b.textContent = names[Number(b.dataset.v)];
    });
    root.querySelectorAll('.tb-op').forEach((b) => { b.hidden = m === 'VISITOR'; });
    if (!allowed.includes(cams.getView())) cams.setView(allowed[0]);
  }

  // The C key: next view in this mode
  function nextView() {
    const v = views(), i = v.indexOf(cams.getView());
    cams.setView(v[(i + 1) % v.length]);
  }

  function update() {
    root.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
    const view = cams.getView();
    root.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === view));
    root.querySelector('[data-k="labels"]').classList.toggle('on', labels.isVisible());
    root.querySelector('[data-k="weather"]').classList.toggle('on', weather.isOpen());
    root.querySelector('[data-k="help"]').classList.toggle('on', help.isOpen());
    root.querySelector('[data-k="settings"]').classList.toggle('on', settings.isOpen());
    root.querySelector('[data-k="demo"]').classList.toggle('on', demo.running());
  }

  return { setMode, nextView, update };
}
