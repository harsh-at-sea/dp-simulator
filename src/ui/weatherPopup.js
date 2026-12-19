// =============================================================
// weatherPopup.js — the Weather button's pop-up (screen redesign).
// Holds the Level 7 weather panel (presets + sliders, weatherPanel.js,
// unchanged). Picking a preset applies it and closes the pop-up; moving a
// slider keeps it open. Close with ×, Esc, or a click outside the box.
// =============================================================

export function createWeatherPopup(panelEl, events, env) {
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.hidden = true;
  modal.innerHTML = '<div class="modal-box weather-box"><button class="modal-x" title="Close">×</button></div>';
  document.body.appendChild(modal);
  const box = modal.querySelector('.modal-box');
  box.appendChild(panelEl);              // the existing weather panel moves into the pop-up
  panelEl.hidden = false;

  const close = () => { modal.hidden = true; };
  modal.querySelector('.modal-x').addEventListener('click', close);
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) close(); });   // click outside the box
  // A preset button: the panel applies it; we log it and close
  panelEl.addEventListener('click', (e) => {
    const b = e.target.closest('.wp-presets button');
    if (!b) return;
    events.add('INFO', `Weather preset: ${b.textContent} (wind ${env.settings.windKn} kn, waves ${env.settings.waveHs} m)`);
    close();
  });

  return {
    toggle: () => { modal.hidden = !modal.hidden; },
    close,
    isOpen: () => !modal.hidden,
  };
}
