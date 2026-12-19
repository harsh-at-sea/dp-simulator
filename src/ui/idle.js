// =============================================================
// idle.js — slow orbit when nobody touches the stand (Level 12).
// In Visitor mode, after a minute with no mouse, touch or key, the camera
// goes to the Overview and circles the ship slowly. Any input stops it.
// Switch: idleOrbit.
// =============================================================

import { CONFIG } from '../config.js';

export function createIdle({ cams, isAllowed }) {
  let idle = 0, orbiting = false;
  const wake = () => {
    idle = 0;
    if (orbiting) { orbiting = false; cams.setAutoRotate(false); }
  };
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart']) window.addEventListener(ev, wake, { passive: true });

  function update(dt) {
    idle += dt;
    if (!orbiting && idle > CONFIG.graphics.idleSeconds && isAllowed()) {
      orbiting = true;
      cams.setView(0);
      cams.setAutoRotate(true);
    }
    if (orbiting && !isAllowed()) wake();
  }
  return { update };
}
