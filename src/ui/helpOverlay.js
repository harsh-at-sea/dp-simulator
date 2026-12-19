// =============================================================
// helpOverlay.js — the ? key / Help button: one screen listing every control.
// =============================================================

export function createHelpOverlay() {
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.hidden = true;
  modal.innerHTML = `
    <div class="modal-box help-box">
      <button class="modal-x" title="Close">×</button>
      <h2>Controls</h2>
      <div class="help-cols">
        <div>
          <h3>Top bar (both modes)</h3>
          <table>
            <tr><td><b>VISITOR / OPERATOR</b></td><td>Simple screen for visitors, or the full DP console</td></tr>
            <tr><td><b>View buttons</b></td><td>Camera position. In Overview, drag to turn, wheel to zoom</td></tr>
            <tr><td><b>Weather ▾</b></td><td>Presets (applies and closes) and fine-tune sliders</td></tr>
            <tr><td><b>Labels</b> / <b>Cargo</b></td><td>Name tags on the DP equipment / deck cargo on or off (Operator)</td></tr>
            <tr><td><b>▶ Demo</b></td><td>A 3.5-minute story that runs by itself; any key or click stops it</td></tr>
            <tr><td><b>⚙ Settings</b></td><td>Quality (Low / Medium / High), Day / Dusk / Night, each effect on or off</td></tr>
          </table>
          <h3>Visitor mode</h3>
          <table>
            <tr><td><b>Make it stormy</b></td><td>Calm → Moderate → Rough → Storm → Calm</td></tr>
            <tr><td><b>Fail a thruster</b></td><td>One thruster stops; press again to repair it</td></tr>
            <tr><td><b>Push the ship</b></td><td>A sideways shove; the DP brings the ship back</td></tr>
            <tr><td><b>Reset</b></td><td>Ship back to the start, Moderate weather, DP on</td></tr>
          </table>
        </div>
        <div>
          <h3>Operator mode (console on the right)</h3>
          <table>
            <tr><td><b>Mode buttons</b></td><td>Manual levers · Joystick · Joystick + auto heading · Auto position</td></tr>
            <tr><td><b>Tabs</b></td><td>Position · Thrusters · Power · Weather · Sensors · Alarms · Drills</td></tr>
            <tr><td><b>Click on the water</b></td><td>New setpoint (Auto position)</td></tr>
            <tr><td><b>Alarm bar</b></td><td>ACK · MUTE · LOG (download the event log)</td></tr>
          </table>
          <h3>Keys</h3>
          <table>
            <tr><td><b>W A S D</b> / arrows</td><td>Joystick: ahead, astern, port, starboard</td></tr>
            <tr><td><b>Q / E</b></td><td>Joystick twist: bow to port / starboard</td></tr>
            <tr><td><b>C</b></td><td>Next camera view</td></tr>
            <tr><td><b>?</b></td><td>This help</td></tr>
            <tr><td><b>Esc</b></td><td>Close Help or the Weather pop-up</td></tr>
          </table>
          <p class="help-dim">A USB game controller also works as the joystick (left stick + right stick sideways).
            Old test keys (0-8, L, T, K, P, H, V, R) work only with <code>ui.debugKeys: true</code> in config.js.</p>
          <p class="help-dim help-fps"></p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const close = () => { modal.hidden = true; };
  modal.querySelector('.modal-x').addEventListener('click', close);
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) close(); });
  const fpsEl = modal.querySelector('.help-fps');

  return {
    toggle: () => { modal.hidden = !modal.hidden; },
    close,
    isOpen: () => !modal.hidden,
    setFps: (fps) => { if (!modal.hidden) fpsEl.textContent = `Screen: ${fps.toFixed(0)} frames per second.`; },
  };
}
