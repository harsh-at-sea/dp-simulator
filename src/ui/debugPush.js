// =============================================================
// debugPush.js — drive the ship by hand with the keyboard.
//   Arrow Up / Down     : demand 300 kN ahead / astern
//   Arrow Left / Right  : demand 300 kN to port / starboard
//   Q / E               : demand a turn to port / starboard (10,800 kN·m)
//   R                   : reset the ship to the origin, stopped
// Keys work while held down. From Level 6 this is only a DEMAND: it goes
// through thrust allocation, and the thrusters do the pushing. Level 9's
// DP controller will make the same kind of demand automatically.
// =============================================================

import { CONFIG } from '../config.js';

export function createDebugPush(onReset) {
  const held = new Set();
  const keys = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e'];

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (keys.includes(k)) {
      held.add(k);
      e.preventDefault();                 // stop arrow keys scrolling the page
    }
    if (k === 'r' && !e.repeat) onReset();
  });
  window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => held.clear());   // let go of everything if the window loses focus

  // Current demand in kN and kN·m: { X, Y, N }
  function demand() {
    const F = CONFIG.debugPush.force, M = CONFIG.debugPush.turnMoment;
    let X = 0, Y = 0, N = 0;
    if (held.has('arrowup')) X += F;
    if (held.has('arrowdown')) X -= F;
    if (held.has('arrowright')) Y += F;
    if (held.has('arrowleft')) Y -= F;
    if (held.has('e')) N += M;
    if (held.has('q')) N -= M;
    return { X, Y, N };
  }

  return { demand };
}
