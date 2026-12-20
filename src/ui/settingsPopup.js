// =============================================================
// settingsPopup.js — the ⚙ Settings pop-up (Level 12): quality, time of day,
// and one switch per visual effect. It only calls graphics.js.
// =============================================================

const EFFECT_NAMES = {
  stormSky: 'Storm sky and clouds', rain: 'Rain (splashes, wet deck)', bowSpray: 'Spray and hull splash', spindrift: 'Wind-blown spray (gale)',
  navLights: 'Navigation and RAM lights', deckLights: 'Deck, window and platform lights', dpAlertLights: 'DP alert lamps (bridge roof)',
  smoothCamera: 'Smooth camera moves', idleOrbit: 'Slow orbit when idle (Visitor)', propWash: 'Prop wash',
  greenWater: 'Green water on the aft deck', cameraRoll: 'Camera rolls with the ship', lightning: 'Lightning in a storm',
};

export function createSettingsPopup(graphics, getFps) {
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.hidden = true;
  modal.innerHTML = `
    <div class="modal-box settings-box">
      <button class="modal-x" title="Close">×</button>
      <h2>Settings</h2>
      <div class="st-row"><span>Quality</span>${['Low', 'Medium', 'High'].map((q) => `<button data-q="${q}">${q}</button>`).join('')}</div>
      <div class="st-row"><span>Time of day</span>${['Day', 'Dusk', 'Night'].map((t) => `<button data-t="${t}">${t}</button>`).join('')}</div>
      <div class="st-effects">${Object.entries(EFFECT_NAMES).map(([k, n]) => `<label><input type="checkbox" data-e="${k}"> ${n}</label>`).join('')}</div>
      <p class="help-dim st-fps"></p>
      <p class="help-dim">Low = no shadows, fewer raindrops and no real floodlights: use it if the picture stutters.</p>
    </div>`;
  document.body.appendChild(modal);
  const close = () => { modal.hidden = true; };
  modal.querySelector('.modal-x').addEventListener('click', close);
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) close(); });
  modal.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { graphics.setQuality(b.dataset.q); refresh(); }));
  modal.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { graphics.setTime(b.dataset.t); refresh(); }));
  modal.querySelectorAll('[data-e]').forEach((c) => c.addEventListener('change', () => graphics.setEffect(c.dataset.e, c.checked)));

  function refresh() {
    const s = graphics.state;
    modal.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === s.quality));
    modal.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === s.time));
    modal.querySelectorAll('[data-e]').forEach((c) => { c.checked = s.effects[c.dataset.e]; });
  }
  refresh();

  let timer = 0;
  function update(dt) {
    if (modal.hidden) return;
    timer -= dt;
    if (timer > 0) return;
    timer = 0.5;
    modal.querySelector('.st-fps').textContent = `Now: ${getFps().toFixed(0)} frames per second (aim: 60).`;
  }

  return { toggle: () => { refresh(); modal.hidden = !modal.hidden; }, close, isOpen: () => !modal.hidden, update };
}
