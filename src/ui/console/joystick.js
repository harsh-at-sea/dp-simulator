// =============================================================
// joystick.js — the DP joystick (Level 10).
// Three ways to move it, all giving the same three numbers from -1 to +1:
//   surge (+ ahead), sway (+ to starboard), yaw (+ turn to starboard)
//   1. ON SCREEN: drag the stick knob (ahead / astern / port / starboard),
//      and turn the twist knob for yaw. Let go and they spring back to centre.
//   2. KEYBOARD: W / S ahead / astern, A / D port / starboard, Q / E turn
//      (arrow keys too). Held keys move the stick smoothly to full, not in a jump.
//   3. GAMEPAD (USB, through the browser Gamepad API): left stick = surge / sway,
//      right stick left-right = yaw. Works as soon as one is plugged in and a
//      button is pressed (browsers only show a gamepad after a button press).
// The numbers become a demand: surge x 600 kN, sway x 450 kN, yaw x 12,000 kN·m.
// =============================================================

import { CONFIG } from '../../config.js';

export function createJoystick(container) {
  const J = CONFIG.joystick;
  container.innerHTML = `
    <div class="js-pad"><div class="js-cross"></div><div class="js-knob"></div></div>
    <div class="js-side">
      <div class="js-twist"><div class="js-twist-mark"></div></div>
      <div class="js-label">TWIST (yaw)</div>
      <div class="js-read"></div>
      <div class="js-pad-state"></div>
    </div>`;
  const pad = container.querySelector('.js-pad'), knob = container.querySelector('.js-knob');
  const twist = container.querySelector('.js-twist'), mark = container.querySelector('.js-twist-mark');
  const read = container.querySelector('.js-read'), padState = container.querySelector('.js-pad-state');

  const mouse = { surge: 0, sway: 0, yaw: 0 };       // from dragging on screen
  const keys = { surge: 0, sway: 0, yaw: 0 };        // from the keyboard (eased)
  const out = { surge: 0, sway: 0, yaw: 0, source: 'none' };
  const held = new Set();

  // ---------- On-screen stick ----------
  function dragStick(e) {
    const r = pad.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * 2 - 1;
    let y = ((e.clientY - r.top) / r.height) * 2 - 1;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    mouse.sway = x;          // right = starboard
    mouse.surge = -y;        // up = ahead
  }
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); dragStick(e); pad.classList.add('active'); });
  pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) dragStick(e); });
  pad.addEventListener('pointerup', () => { mouse.surge = mouse.sway = 0; pad.classList.remove('active'); });

  // ---------- Twist knob (drag left / right) ----------
  let twistStart = null;
  twist.addEventListener('pointerdown', (e) => { twist.setPointerCapture(e.pointerId); twistStart = e.clientX; });
  twist.addEventListener('pointermove', (e) => {
    if (twistStart === null) return;
    mouse.yaw = Math.max(-1, Math.min(1, (e.clientX - twistStart) / 60));
  });
  twist.addEventListener('pointerup', () => { twistStart = null; mouse.yaw = 0; });

  // ---------- Keyboard ----------
  const KEYMAP = { w: 'surge+', arrowup: 'surge+', s: 'surge-', arrowdown: 'surge-',
    d: 'sway+', arrowright: 'sway+', a: 'sway-', arrowleft: 'sway-', e: 'yaw+', q: 'yaw-' };
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.ctrlKey || e.altKey || e.metaKey) return;   // sliders, browser shortcuts
    const k = e.key.toLowerCase();
    if (KEYMAP[k]) { held.add(KEYMAP[k]); if (k.startsWith('arrow')) e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { const k = KEYMAP[e.key.toLowerCase()]; if (k) held.delete(k); });
  window.addEventListener('blur', () => held.clear());

  // ---------- Gamepad ----------
  const dz = (v) => (Math.abs(v) < J.deadzone ? 0 : (v - Math.sign(v) * J.deadzone) / (1 - J.deadzone));
  function readGamepad() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    if (!pads.length) return null;
    const g = pads[0];
    return { surge: -dz(g.axes[1] || 0), sway: dz(g.axes[0] || 0), yaw: dz(g.axes[2] || 0), id: g.id };
  }

  // Called every frame
  function update(dt) {
    // keyboard: ease each axis towards its target
    for (const axis of ['surge', 'sway', 'yaw']) {
      const target = (held.has(axis + '+') ? 1 : 0) - (held.has(axis + '-') ? 1 : 0);
      const step = J.keyRate * dt;
      keys[axis] += Math.max(-step, Math.min(step, target - keys[axis]));
    }
    const gp = readGamepad();
    // Whichever is being used wins: screen drag, then gamepad, then keyboard
    const pick = (axis) => {
      if (mouse[axis] !== 0) return mouse[axis];
      if (gp && gp[axis] !== 0) return gp[axis];
      return keys[axis];
    };
    out.surge = pick('surge'); out.sway = pick('sway'); out.yaw = pick('yaw');
    out.source = mouse.surge || mouse.sway || mouse.yaw ? 'screen' : gp && (gp.surge || gp.sway || gp.yaw) ? 'gamepad' : held.size ? 'keyboard' : 'none';

    // draw
    knob.style.left = `${50 + out.sway * 40}%`;
    knob.style.top = `${50 - out.surge * 40}%`;
    mark.style.transform = `rotate(${out.yaw * 120}deg)`;
    read.innerHTML = `Surge ${(out.surge * 100).toFixed(0)} %<br>Sway ${(out.sway * 100).toFixed(0)} %<br>Yaw ${(out.yaw * 100).toFixed(0)} %`;
    padState.textContent = gp ? `Gamepad: ${gp.id.slice(0, 28)}` : 'No gamepad (plug in + press a button)';
  }

  // Demand for allocation (kN, kN, kN·m)
  function demand() {
    return { X: out.surge * J.maxSurge, Y: out.sway * J.maxSway, N: out.yaw * J.maxYaw };
  }

  return { update, demand, out };
}
