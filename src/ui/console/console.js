// =============================================================
// console.js — the DP operator console (Level 10): the right third of the screen.
//
//  ┌──────────────────────────────┐
//  │ MODE BAR: Manual levers ·     │  big buttons: who is in charge of the thrusters
//  │ Joystick · Joystick + auto    │
//  │ heading · Auto position       │
//  ├──────────────────────────────┤
//  │ TABS: Position · Thrusters ·  │
//  │ Environment · Sensors         │
//  ├──────────────────────────────┤
//  │ PAGE (one file per page)      │
//  ├──────────────────────────────┤
//  │ JOYSTICK + twist knob         │
//  ├──────────────────────────────┤
//  │ ALARM BAR                     │
//  └──────────────────────────────┘
//
// OPERATOR MODES and who drives the thrusters:
//   MANUAL   each thruster from its own lever (Thrusters page); no allocation
//   JOYSTICK the joystick asks for ahead / sideways / turn; allocation shares it out
//   JS_HDG   joystick for ahead / sideways, the DP holds the heading
//   AUTO     the DP holds position and heading
// =============================================================

import { createPositionPage } from './positionPage.js';
import { createThrusterPage } from './thrusterPage.js';
import { createEnvironmentPage } from './environmentPage.js';
import { createSensorsPage } from './sensorsPage.js';
import { createJoystick } from './joystick.js';
import { createAlarmBar } from './alarmBar.js';
import { CONFIG } from '../../config.js';

// Console width from config.js. Set when this file loads, before the 3D view measures itself.
document.documentElement.style.setProperty('--console-w', `${CONFIG.console.widthPercent}vw`);

const MODES = [
  { key: 'MANUAL', label: 'MANUAL<br>LEVERS', dp: 'OFF' },
  { key: 'JOYSTICK', label: 'JOYSTICK', dp: 'OFF' },
  { key: 'JS_HDG', label: 'JOYSTICK<br>AUTO HDG', dp: 'HEADING' },
  { key: 'AUTO', label: 'AUTO<br>POSITION', dp: 'POSITION' },
];
const PAGES = ['Position', 'Thrusters', 'Environment', 'Sensors'];

export function createConsole(root, deps) {
  root.innerHTML = `
    <div class="cs-top">
      <div class="cs-brand">DP-2 · PSV <span class="cs-clock"></span></div>
      <div class="cs-modes">${MODES.map((m) => `<button data-mode="${m.key}">${m.label}</button>`).join('')}</div>
    </div>
    <div class="cs-tabs">${PAGES.map((p) => `<button data-page="${p}">${p}</button>`).join('')}</div>
    <div class="cs-pages">${PAGES.map((p) => `<div class="cs-page" data-page="${p}"></div>`).join('')}</div>
    <div class="cs-joystick"></div>
    <div class="cs-alarms"></div>`;

  const page = (name) => root.querySelector(`.cs-page[data-page="${name}"]`);
  const pages = {
    Position: createPositionPage(page('Position'), deps),
    Thrusters: createThrusterPage(page('Thrusters'), deps),
    Environment: createEnvironmentPage(page('Environment'), deps),
    Sensors: createSensorsPage(page('Sensors'), deps),
  };
  const joystick = createJoystick(root.querySelector('.cs-joystick'));
  const alarms = createAlarmBar(root.querySelector('.cs-alarms'));

  // ---------- Tabs ----------
  let current = 'Position';
  function showPage(name) {
    current = name;
    root.querySelectorAll('.cs-page').forEach((el) => { el.hidden = el.dataset.page !== name; });
    root.querySelectorAll('[data-page]').forEach((b) => { if (b.tagName === 'BUTTON') b.classList.toggle('on', b.dataset.page === name); });
  }
  root.querySelectorAll('button[data-page]').forEach((b) => b.addEventListener('click', () => showPage(b.dataset.page)));
  showPage('Position');

  // ---------- Operator modes ----------
  let mode = 'JOYSTICK';
  function setMode(key) {
    const m = MODES.find((x) => x.key === key);
    if (!m) return;
    mode = key;
    deps.dp.setMode(m.dp, deps.nav.estimate());     // DP takes the present position / heading (no jerk)
    if (key === 'MANUAL') showPage('Thrusters');    // the levers are on the Thrusters page
  }
  root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  // Buttons must not pass keys (like W A S D) on as joystick moves
  root.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') e.stopPropagation(); });

  // ---------- Every frame ----------
  const clock = root.querySelector('.cs-clock');
  function update(dt, simTime) {
    // if something else switched DP off (R key, test mode), follow it
    if (deps.dp.state.mode === 'OFF' && (mode === 'AUTO' || mode === 'JS_HDG')) mode = 'JOYSTICK';
    root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    joystick.update(dt);
    // the stick only drives the ship in JOYSTICK and JOYSTICK AUTO HDG (twist only in JOYSTICK)
    root.querySelector('.cs-joystick').classList.toggle('off', mode === 'MANUAL' || mode === 'AUTO');
    root.querySelector('.js-twist').classList.toggle('off', mode !== 'JOYSTICK');
    for (const [name, p] of Object.entries(pages)) p.update(dt, name === current, mode);
    const t = Math.floor(simTime);
    clock.textContent = `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }

  return {
    update, setMode, mode: () => mode, joystick, alarms,
    leverCommands: () => pages.Thrusters.leverCommands(),
    clearFootprint: () => pages.Position.clearFootprint(),
  };
}
