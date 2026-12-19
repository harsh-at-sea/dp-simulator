// =============================================================
// disturbance.js — "Push the ship" (screen redesign, 19 Dec 2026).
// A one-off sideways shove, like a big wave or a bump from another vessel.
// It adds a force (ship axes, kN) for a few seconds, rising and falling
// smoothly (sine shape), on top of thrusters, wind and waves. The DP is not
// told: it simply sees the ship move and pushes it back.
// =============================================================

import { CONFIG } from '../config.js';

export function createDisturbance() {
  const D = CONFIG.disturbance;
  let timer = 0, side = 1;           // side +1 = pushed to starboard, -1 = to port

  // Start a push. sideSign: +1 towards starboard, -1 towards port
  function push(sideSign) { side = sideSign; timer = D.pushSeconds; }

  // Called every physics step: returns the extra force { X, Y, N } in kN / kN·m
  function update(dt) {
    if (timer <= 0) return { X: 0, Y: 0, N: 0 };
    timer = Math.max(0, timer - dt);
    const shape = Math.sin(Math.PI * (1 - timer / D.pushSeconds));   // 0 -> 1 -> 0
    return { X: 0, Y: side * D.pushKn * shape, N: 0 };
  }

  return { push, update, active: () => timer > 0 };
}
