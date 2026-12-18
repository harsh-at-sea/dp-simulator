// =============================================================
// hud.js — small on-screen readout.
// Shows the ship position (North/East from origin, metres), heading,
// the ship's own speeds u (surge), v (sway), r (rate of turn), total
// speed in knots, the push being applied, which camera view is active,
// the frame rate (FPS) and how many physics steps ran per second (50).
// =============================================================

import { CONFIG } from '../config.js';
import { wrap360 } from '../utils/units.js';

export function createHud(element) {
  let timer = 0;
  let frames = 0;
  let physicsSteps = 0;
  let fps = 0;
  let physicsRate = 0;
  let fpsTimer = 0;

  // Count how many frames / physics steps happen each second
  function countFrame(dt, stepsThisFrame) {
    frames++;
    physicsSteps += stepsThisFrame;
    fpsTimer += dt;
    if (fpsTimer >= 1) {
      fps = frames / fpsTimer;
      physicsRate = physicsSteps / fpsTimer;
      frames = 0;
      physicsSteps = 0;
      fpsTimer = 0;
    }
  }

  // +12.3 / -4.0 style numbers
  const signed = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1);
  const signed2 = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2);

  // Weather lines: wind / current / waves and the total weather force on the hull
  function weatherRows(env, motion) {
    const s = env.settings, r = env.readout();
    const fx = r.total.X + (motion ? motion.current.X : 0);
    const fy = r.total.Y + (motion ? motion.current.Y : 0);
    const deg = (d) => Math.round(d).toString().padStart(3, '0');
    return row('Wind', `${r.windNowKn.toFixed(0)} kn from ${deg(s.windFromDeg)}°`) +
      row('Current', `${s.currentKn.toFixed(1)} kn to ${deg(s.currentToDeg)}°`) +
      row('Waves', `${s.waveHs.toFixed(1)} m from ${deg(s.waveFromDeg)}°`) +
      row('Env force', `${Math.hypot(fx, fy).toFixed(0)} kN`) +
      row('Roll / pitch', `${env.motion.roll.toFixed(1)}° / ${env.motion.pitch.toFixed(1)}°`) +
      `<div class="sep"></div>`;
  }

  function row(label, value) {
    return `<div class="row"><span class="label">${label}</span><span class="value">${value}</span></div>`;
  }

  // Called every frame; only redraws a few times a second (cheap)
  // motion = physics.readout(): { uKn, vKn, rDegMin, speedKn, forces: { X, Y, N } (total applied) }
  // env = environment.js (Level 7): weather settings and forces
  function update(dt, stepsThisFrame, ship, viewName, motion, env) {
    countFrame(dt, stepsThisFrame);
    timer += dt;
    if (timer < 1 / CONFIG.hud.updateHz) return;
    timer = 0;

    element.innerHTML =
      `<div class="title">${CONFIG.vessel.name}</div>` +
      row('North', `${signed(ship.north)} m`) +
      row('East', `${signed(ship.east)} m`) +
      row('Heading', `${wrap360(ship.headingDeg).toFixed(1).padStart(5, '0')}°`) +
      (motion
        ? `<div class="sep"></div>` +
          row('Speed', `${motion.speedKn.toFixed(2)} kn`) +
          row('u surge', `${signed2(motion.uKn)} kn`) +
          row('v sway', `${signed2(motion.vKn)} kn`) +
          row('r turn', `${signed2(motion.rDegMin)} °/min`) +
          row('Force X/Y', `${motion.forces.X.toFixed(0)} / ${motion.forces.Y.toFixed(0)} kN`) +
          `<div class="sep"></div>`
        : '') +
      (env ? weatherRows(env, motion) : '') +
      row('View', viewName) +
      row('FPS', fps.toFixed(0)) +
      row('Physics', `${physicsRate.toFixed(0)} Hz`);
  }

  return { update };
}
