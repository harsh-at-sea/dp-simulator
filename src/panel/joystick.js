// =============================================================
// joystick.js — the joystick: drag the knob to push the ship, drag the outer
// ring to turn her. Also W A S D with Q and E, or a USB gamepad.
// It sends three numbers from -1 to 1: ahead, starboard, turn. The DP
// computer turns them into forces and shares them between the thrusters.
// =============================================================
import { el, circle, ticks, arcPath, pol } from './parts.js';

export function createJoystick({ link }) {
  const box = el('div', 'stick'), C = 100, R = 42;                                   // drawing units; R = how far the knob travels
  let rings = ''; for (const r of [62, 54, 46, 38]) rings += circle(C, C, r, 'none', '#0b0c0d', 4) + circle(C - 1, C - 1.5, r, 'none', '#565d61', 1);
  box.innerHTML = `<svg viewBox="0 0 200 200" role="img" aria-label="Joystick"><defs><linearGradient id="jr" x2=".6" y2="1"><stop offset="0" stop-color="#f4f6f4"/><stop offset="1" stop-color="#7c8482"/></linearGradient><radialGradient id="jb" cx=".4" cy=".35"><stop offset="0" stop-color="#50575b"/><stop offset="1" stop-color="#17191b"/></radialGradient><radialGradient id="jk" cx=".36" cy=".28"><stop offset="0" stop-color="#8a9296"/><stop offset=".45" stop-color="#2f3437"/><stop offset="1" stop-color="#0b0c0d"/></radialGradient></defs>
    ${circle(C, C, 98, 'url(#jr)', '#6d7472')}${circle(C, C, 87, '#1a1d1f')}${ticks(C, C, 84, 7, 15, '#aeb5b3', 1.6)}<path class="turn" fill="none" stroke="#ffb52e" stroke-width="7" stroke-linecap="round"/>${circle(C, C, 71, 'url(#jb)', '#000', 1.5)}
    <g class="bellows">${rings}</g><line class="shaft" x1="100" y1="100" x2="100" y2="100" stroke="#3a4043" stroke-width="17" stroke-linecap="round"/><g class="knob">${circle(0, 7, 31, '#000', 'none', 0, 'opacity=".45"')}${circle(0, 0, 30, 'url(#jk)', '#050606')}${circle(0, 0, 20, 'none', '#ffffff22', 1.5)}<line y1="-29" y2="-17" stroke="#ffb52e" stroke-width="4" stroke-linecap="round"/></g></svg>`;
  const svg = box.firstChild, knob = svg.querySelector('.knob'), shaft = svg.querySelector('.shaft'), bellows = svg.querySelector('.bellows'), turn = svg.querySelector('.turn'), st = { x: 0, y: 0, n: 0 }, held = new Set(); let drag = null, sent = '';

  const where = (e) => { const r = svg.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 200 - C, ((e.clientY - r.top) / r.height) * 200 - C]; };
  svg.onpointerdown = (e) => { svg.setPointerCapture(e.pointerId); const [a, b] = where(e); drag = Math.hypot(a, b) > 73 ? 'ring' : 'knob'; svg.onpointermove(e); };
  svg.onpointermove = (e) => {
    if (!drag) return; const [a, b] = where(e);
    if (drag === 'knob') { const m = Math.max(R, Math.hypot(a, b)), soft = (v) => (Math.abs(v) < 0.08 ? 0 : v); st.y = soft(a / m); st.x = soft(-b / m); }
    else st.n = Math.max(-1, Math.min(1, Math.atan2(a, -b) / 1.6));
  };
  svg.onpointerup = svg.onpointercancel = () => { drag = null; st.x = st.y = st.n = 0; };                       // let go = spring back to the middle
  addEventListener('keydown', (e) => { if (!/INPUT|SELECT/.test(e.target.tagName)) held.add(e.key.toLowerCase()); }); addEventListener('keyup', (e) => held.delete(e.key.toLowerCase())); addEventListener('blur', () => held.clear());

  let last = performance.now();
  setInterval(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; const on = (...k) => k.some((q) => held.has(q)), axis = (p, m) => (p ? 1 : 0) - (m ? 1 : 0);
    if (!drag) for (const [k, v] of [['x', axis(on('w', 'arrowup'), on('s', 'arrowdown'))], ['y', axis(on('d', 'arrowright'), on('a', 'arrowleft'))], ['n', axis(on('e'), on('q'))]]) st[k] += Math.max(-2 * dt, Math.min(2 * dt, v - st[k]));
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean); if (pad) { const z = (v) => (Math.abs(v || 0) < 0.12 ? 0 : v); if (z(pad.axes[0]) || z(pad.axes[1]) || z(pad.axes[2])) { st.y = z(pad.axes[0]); st.x = -z(pad.axes[1]); st.n = z(pad.axes[2]); } }
    const m = [st.x, st.y, st.n].map((v) => Math.round(v * 100) / 100), code = m.join(); if (code === sent) return; sent = code; link.send('stick', ...m);
    const x = m[1] * R, y = -m[0] * R; knob.setAttribute('transform', `translate(${C + x} ${C + y})`); shaft.setAttribute('x2', C + x); shaft.setAttribute('y2', C + y); bellows.setAttribute('transform', `translate(${x * 0.18} ${y * 0.18})`);
    turn.setAttribute('d', arcPath(C, C, 79, m[2] * 92 - 13, m[2] * 92 + 13));
  }, 25);
  return { box, update: (s) => box.classList.toggle('idle', !['JOYSTICK', 'JS_HDG'].includes(s.mode)) };
}
