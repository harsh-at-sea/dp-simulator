// =============================================================
// console.js — the DP operator console (Level 10, extended in Level 11):
// the right third of the screen.
//
//  ┌──────────────────────────────┐
//  │ DP-2 · PSV   CA: OK   clock   │  CA = consequence analysis (DP-2 check)
//  │ MODE BAR: Manual levers ·     │  big buttons: who is in charge of the thrusters
//  │ Joystick · Joystick + auto    │
//  │ heading · Auto position       │
//  ├──────────────────────────────┤
//  │ TABS: Position · Thrusters ·  │
//  │ Power · Weather · Sensors ·   │
//  │ Alarms · Drills               │
//  ├──────────────────────────────┤
//  │ PAGE (one file per page)      │
//  ├──────────────────────────────┤
//  │ JOYSTICK + twist knob         │
//  ├──────────────────────────────┤
//  │ ALARM BAR  (ACK · MUTE · LOG) │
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
import { createPowerPage } from './powerPage.js';
import { createEnvironmentPage } from './environmentPage.js';
import { createSensorsPage } from './sensorsPage.js';
import { createAlarmsPage } from './alarmsPage.js';
import { createDrillsPage } from './drillsPage.js';
import { createJoystick } from './joystick.js';
import { createAlarmBar } from './alarmBar.js';
import { CONFIG } from '../../config.js';

// Console width from config.js. Set when this file loads, before the 3D view measures itself.
document.documentElement.style.setProperty('--console-w', `${CONFIG.console.widthPercent}vw`);

const MODES = [
  { key: 'MANUAL', label: 'MANUAL<br>LEVERS', dp: 'OFF', name: 'Manual levers' },
  { key: 'JOYSTICK', label: 'JOYSTICK', dp: 'OFF', name: 'Joystick' },
  { key: 'JS_HDG', label: 'JOYSTICK<br>AUTO HDG', dp: 'HEADING', name: 'Joystick with auto heading' },
  { key: 'AUTO', label: 'AUTO<br>POSITION', dp: 'POSITION', name: 'Auto position' },
];
// page key -> tab label
const PAGES = { Position: 'Position', Thrusters: 'Thrusters', Power: 'Power', Environment: 'Weather', Sensors: 'Sensors', Alarms: 'Alarms', Drills: 'Drills' };

export function createConsole(root, deps) {
  root.innerHTML = `
    <div class="cs-top">
      <div class="cs-brand">DP-2 · PSV <span class="cs-ca"></span><span class="cs-clock"></span></div>
      <div class="cs-modes">${MODES.map((m) => `<button data-mode="${m.key}">${m.label}</button>`).join('')}</div>
    </div>
    <div class="cs-tabs">${Object.entries(PAGES).map(([k, l]) => `<button data-page="${k}">${l}</button>`).join('')}</div>
    <div class="cs-pages">${Object.keys(PAGES).map((p) => `<div class="cs-page" data-page="${p}"></div>`).join('')}</div>
    <div class="cs-joystick"></div>
    <div class="cs-alarms"></div>`;

  const page = (name) => root.querySelector(`.cs-page[data-page="${name}"]`);
  const pages = {
    Position: createPositionPage(page('Position'), deps),
    Thrusters: createThrusterPage(page('Thrusters'), deps),
    Power: createPowerPage(page('Power'), deps),
    Environment: createEnvironmentPage(page('Environment'), deps),
    Sensors: createSensorsPage(page('Sensors'), deps),
    Alarms: createAlarmsPage(page('Alarms'), deps),
    Drills: createDrillsPage(page('Drills'), deps),
  };
  const joystick = createJoystick(root.querySelector('.cs-joystick'));

  // ---------- Tabs ----------
  let current = 'Position';
  function showPage(name) {
    current = name;
    root.querySelectorAll('.cs-page').forEach((el) => { el.hidden = el.dataset.page !== name; });
    root.querySelectorAll('.cs-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.page === name));
  }
  root.querySelectorAll('.cs-tabs button').forEach((b) => b.addEventListener('click', () => showPage(b.dataset.page)));
  showPage('Position');

  const alarmBar = createAlarmBar(root.querySelector('.cs-alarms'), { ...deps, openAlarms: () => showPage('Alarms') });

  // ---------- Operator modes ----------
  let mode = 'JOYSTICK';
  function setMode(key) {
    const m = MODES.find((x) => x.key === key);
    if (!m) return;
    if (key !== mode) deps.events.add('MODE', `Mode: ${m.name}`);
    mode = key;
    deps.dp.setMode(m.dp, deps.nav.estimate());     // DP takes the present position / heading (no jerk)
    if (key === 'MANUAL') showPage('Thrusters');    // the levers are on the Thrusters page
  }
  root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  // Buttons must not pass keys (like W A S D) on as joystick moves
  root.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') e.stopPropagation(); });

  // Visitor mode: no alarm sound (the status strip shows the state instead)
  let quiet = false;

  // ---------- Every frame ----------
  const clock = root.querySelector('.cs-clock'), caBadge = root.querySelector('.cs-ca');
  function update(dt, simTime) {
    // if something else switched DP off (R key, test mode), follow it
    if (deps.dp.state.mode === 'OFF' && (mode === 'AUTO' || mode === 'JS_HDG')) {
      mode = 'JOYSTICK';
      deps.events.add('MODE', 'DP switched off: Joystick');
    }
    root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    joystick.update(dt);
    // the stick only drives the ship in JOYSTICK and JOYSTICK AUTO HDG (twist only in JOYSTICK)
    root.querySelector('.cs-joystick').classList.toggle('off', mode === 'MANUAL' || mode === 'AUTO');
    root.querySelector('.js-twist').classList.toggle('off', mode !== 'JOYSTICK');
    for (const [name, p] of Object.entries(pages)) p.update(dt, name === current, mode);
    alarmBar.update(dt);
    deps.sound.update(dt, quiet ? null : deps.alarms.unackedLevel());

    const ca = deps.consequence.result.status;
    caBadge.textContent = ca === 'IDLE' ? 'CA: —' : `CA: ${ca}`;
    caBadge.className = `cs-ca ${ca === 'OK' ? 'ok' : ca === 'FAILED' ? 'alarm flash' : 'dim'}`;
    const t = Math.floor(simTime);
    clock.textContent = `${String(Math.floor(t / 3600)).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }

  return {
    update, setMode, mode: () => mode, joystick,
    leverCommands: () => pages.Thrusters.leverCommands(),
    clearFootprint: () => pages.Position.clearFootprint(),
    radii: () => pages.Position.radii(),
    setQuiet: (q) => { quiet = q; },
    showPage,                                        // Level 12: the demo opens the page it talks about
    instructorSlot: root.querySelector('.sp2-instr-slot'),
  };
}
